from core import *
import sys
from concurrent.futures import ThreadPoolExecutor
def images(files,kind='clean'):
    with ThreadPoolExecutor(4) as pool:
        return torch.stack(list(pool.map(lambda f:prepare(change(photo(f),kind),96),files)))

def fit(root):
    torch.manual_seed(SEED)
    tr,va,te,_=split(root)
    x,y=images(tr).to(D).float()/255,labels(tr).to(D)
    vx,vy=images(va).to(D).float()/255,labels(va)
    m=cnn().to(D)
    opt=torch.optim.Adam(m.parameters(),lr=.0001)
    hist=[];best=-1
    @torch.no_grad()
    def predict(x):
        m.eval()
        return torch.cat([m(b).cpu() for b in x.split(48)]).argmax(1)
    for epoch in range(15):
        m.train()
        losses=[];hits=[]
        for idx in torch.randperm(len(y)).split(32):
            b=x[idx]
            if torch.rand(1).item()<.5:b=b.flip(3)
            out=m(b)
            loss=F.cross_entropy(out,y[idx])
            opt.zero_grad();loss.backward();opt.step()
            losses.append(loss.detach());hits.append((out.argmax(1)==y[idx]).detach())
        score=metric(vy,predict(vx))
        hist.append([epoch+1,torch.stack(losses).mean().item(),torch.cat(hits).float().mean().item(),score['acc'],score['macro']])
        print(hist[-1],flush=True)
        if score['macro']>best:
            best=score['macro'];chosen=epoch+1;torch.save(m.state_dict(),M/'cnn.pt')
    m.load_state_dict(torch.load(M/'cnn.pt',map_location=D,weights_only=True))
    def infer(files,k='clean'):return predict(images(files,k).float().to(D)/255)
    p=infer(te)
    rows=stress(te)
    save('cnn.json',dict(chosen=chosen,history=hist,test=metric(labels(te),p),pred=p.tolist(),
         stress={k:metric(labels(rows),infer(rows,k)) for k in KINDS}))
if __name__=='__main__':fit(Path(sys.argv[1]))
