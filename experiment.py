"""Controlled comparisons on cached, frozen CLIP vision features."""
from core import *
import sys
torch.set_num_threads(2)

def logits(x,head,adapter=None):
    w=head['W']
    if adapter is not None:w=w+adapter['B']@adapter['A'] # alpha = rank
    return head['scale']*F.normalize(F.linear(x,w),dim=1)@head['T'].T

def run(root,cache):
    tr,va,te,ex=split(root)
    load=lambda p:torch.load(p,map_location='cpu',weights_only=True)
    X,V,E=load(cache/'main.pt').split([len(tr),len(va),len(te)])
    extra=load(cache/'excluded.pt')
    Y,L,G=map(labels,[tr,va,te])
    head=load(M/'head.pt')
    Z=load(cache/'stress.pt')
    J=labels(stress(te))
    def predict(x,adapter):return logits(x,head,adapter).argmax(1)
    def train(x,y,r=8,seed=42):
        torch.manual_seed(seed)
        A=nn.Parameter(torch.randn(r,768)*.02)
        B=nn.Parameter(torch.zeros(512,r))
        opt=torch.optim.AdamW([A,B],lr=.001,weight_decay=.01)
        best=-1;history=[]
        for e in range(20):
            losses=[]
            for ids in torch.randperm(len(y)).split(64):
                loss=F.cross_entropy(logits(x[ids],head,dict(A=A,B=B)),y[ids])
                opt.zero_grad();loss.backward();opt.step()
                losses.append(loss.item())
            a=dict(A=A.detach().clone(),B=B.detach().clone())
            m=metric(L,predict(V,a))
            history.append([e+1,float(np.mean(losses)),m['macro']])
            if m['macro']>best:
                best=m['macro'];best_a=a;epoch=e+1
        p=predict(E,best_a)
        return best_a,dict(n_train=len(y),epoch=epoch,val=best,history=history,test=metric(G,p))
    results={}
    def main_eval(tag,a):
        p=predict(E,a)
        results[tag]=dict(test=metric(G,p),pred=p.tolist(),stress={k:metric(J,predict(Z[k],a)) for k in KINDS})
    main_eval('zero',None)
    def groups(files):
        gs={}
        for i,f in enumerate(files):
            gs.setdefault((f.parent.name,f.name[f.name.index('Screen Shot'):]),[]).append(i)
        return gs
    tg=groups(tr);eg=groups(ex)
    for seed in [42,43,44]:
        def trial(tag,x,y,r=8):
            a,res=train(x,y,r,seed)
            results.setdefault(tag,[]).append(res)
            print(seed,tag,len(y),res['epoch'],res['test']['macro'],flush=True)
            return a
        for r in [2,4,8,16]:
            a=trial('rank'+str(r),X,Y,r)
            if seed==42 and r==8:
                torch.save(a,M/'lora.pt');main_eval('lora',a)
        rng=random.Random(seed)
        order=[]
        for c in C:
            g=[v for k,v in tg.items() if k[0]==c]
            rng.shuffle(g);order.append(g)
        for ratio in [.1,.3,.5]:
            ids=[i for g in order for row in g[:max(1,round(len(g)*ratio))] for i in row]
            trial('pct'+str(int(ratio*100)),X[ids],Y[ids])
        # 同样的类别计数，各组抽一张，分别从独立来源和与测试集重叠的来源取样
        good=[rng.choice(row) for row in tg.values()]
        bad=[rng.choice(row) for c,g in zip(C,order) for row in rng.sample([v for k,v in eg.items() if k[0]==c],len(g))]
        trial('clean162',X[good],Y[good])
        trial('overlap162',extra[bad],labels(ex)[bad])
        trial('overlapFull',torch.cat([X,extra]),torch.cat([Y,labels(ex)]))
    save('clip.json',results)
    cnnres=json.loads((R/'cnn.json').read_text())
    allres=dict(cnn=cnnres,zero=results['zero'],lora=results['lora'])
    with (R/'predictions.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f);w.writerow(['file','label',*allres])
        for i,x in enumerate(te):
            w.writerow([x.relative_to(root),ZH[int(G[i])],*[ZH[o['pred'][i]] for o in allres.values()]])
    # Paired group bootstrap, resample source filenames instead of individual variants.
    ids=list(groups(te).values())
    rng=np.random.default_rng(42)
    cms=np.array([np.bincount(6*np.array(G.tolist())[ix]+np.asarray(o['pred'])[ix],minlength=36)
                  for ix in ids for o in allres.values()]).reshape(len(ids),3,6,6)
    bs=[]
    for i in range(2000):
        cm=cms[rng.integers(len(ids),size=len(ids))].sum(0)
        bs.append((2*np.diagonal(cm,axis1=1,axis2=2)/(cm.sum(1)+cm.sum(2))).mean(1))
    b=np.stack(bs)
    ci=lambda x:np.quantile(x,[.025,.975]).tolist()
    summary={tag:{'test':o['test'],'stress':o['stress'],'ci':ci(b[:,j])} for j,(tag,o) in enumerate(allres.items())}
    summary['delta']=dict(vs_zero=ci(b[:,2]-b[:,1]),vs_cnn=ci(b[:,2]-b[:,0]))
    summary['ablation']={tag:[v[0]['n_train'],float(np.mean([a['test']['macro'] for a in v])),float(np.std([a['test']['macro'] for a in v]))] for tag,v in results.items() if isinstance(v,list)}
    save('summary.json',summary)
if __name__=='__main__':run(Path(sys.argv[1]),Path(sys.argv[2]))
