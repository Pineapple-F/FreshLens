"""Small, predeclared LoRA adaptation on grouped Sultana data. Never overwrites published weights."""
import hashlib
import json
import random
from collections import Counter
from pathlib import Path
import time

from core import *
from experiment import logits
from serve import Engine


def grouped_split(records):
    assignments={};groups=[]
    rng=random.Random(2026)
    for label in range(6):
        ids=[i for i,r in enumerate(records) if r['label']==label]
        parent=list(range(len(ids)))
        def root(i):
            while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
            return i
        hashes=[int(records[i]['dhash'],16) for i in ids]
        for i in range(len(ids)):
            for j in range(i):
                if (hashes[i]^hashes[j]).bit_count()<=4:parent[root(i)]=root(j)
        buckets={}
        for j,index in enumerate(ids):buckets.setdefault(root(j),[]).append(index)
        values=list(buckets.values());rng.shuffle(values)
        if len(values)<3:raise ValueError('Not enough groups for an independent split')
        a=max(1,round(len(values)*.6));b=max(1,round(len(values)*.2))
        for position,indices in enumerate(values):
            role='train' if position<a else 'val' if position<a+b else 'test'
            group=f'{label}-{min(indices)}'
            for index in indices:assignments[index]={'split':role,'group':group}
            groups.append({'id':group,'split':role,'n':len(indices),'label':label})
    return assignments,groups


def main():
    torch.manual_seed(2026)
    source=R/'external_data/sultana2022.json'
    spec=json.loads(source.read_text(encoding='utf-8'));records=spec['records']
    assignments,groups=grouped_split(records)
    split=[{**r,**assignments[i]} for i,r in enumerate(records)]
    # Persist roles before computing training outcomes.
    save('domain_split.json',{'seed':2026,'source_sha256':hashlib.sha256(source.read_bytes()).hexdigest(),
                             'grouping':'same class; dHash Hamming <= 4 connected components','groups':groups,'records':split})
    cache=ROOT/'cache';cache.mkdir(exist_ok=True)
    path=cache/'sultana-visual-features.pt'
    fingerprint=hashlib.sha256(source.read_bytes()).hexdigest()
    if path.exists():
        saved=torch.load(path,map_location='cpu',weights_only=True)
    else:saved={}
    if saved.get('manifest_sha256')!=fingerprint:
        encoder=Engine();features=[]
        with torch.inference_mode():
            for offset in range(0,len(records),16):
                images=[]
                for row in records[offset:offset+16]:
                    im=photo(ROOT/row['file']);im.thumbnail((960,960));images.append(prepare(im,224))
                batch=norm(torch.stack(images)).to(D,dtype=next(encoder.vis.parameters()).dtype)
                features.append(encoder.vis(batch).pooler_output.float().cpu())
                print('Features',min(offset+16,len(records)),'/',len(records),flush=True)
        saved={'manifest_sha256':fingerprint,'features':torch.cat(features)}
        torch.save(saved,path)
        del encoder
    x=saved['features'];y=torch.tensor([r['label'] for r in records])
    indices={role:torch.tensor([i for i in range(len(records)) if assignments[i]['split']==role]) for role in ['train','val','test']}
    head=torch.load(M/'head.pt',map_location='cpu',weights_only=True)
    prior=torch.load(M/'lora.pt',map_location='cpu',weights_only=True)
    A=nn.Parameter(prior['A'].clone());B=nn.Parameter(prior['B'].clone())
    optimizer=torch.optim.AdamW([A,B],lr=.0001,weight_decay=.01)
    val=indices['val'];baseline_val=metric(y[val],logits(x[val],head,prior).argmax(1))
    best=baseline_val['macro'];best_adapter={k:v.clone() for k,v in prior.items()};chosen=0;history=[]
    for epoch in range(30):
        losses=[];train=indices['train']
        for ids in train[torch.randperm(len(train))].split(64):
            adapter={'A':A,'B':B}
            loss=F.cross_entropy(logits(x[ids],head,adapter),y[ids])
            loss=loss+.1*((A-prior['A']).square().mean()+(B-prior['B']).square().mean())
            optimizer.zero_grad();loss.backward();optimizer.step();losses.append(loss.item())
        with torch.no_grad():
            score=metric(y[val],logits(x[val],head,{'A':A,'B':B}).argmax(1))
        history.append({'epoch':epoch+1,'loss':float(np.mean(losses)),'val':score})
        if score['macro']>best:
            best=score['macro'];chosen=epoch+1;best_adapter={'A':A.detach().clone(),'B':B.detach().clone()}
        print('Adaptation',epoch+1,'val Macro-F1',round(score['macro'],4),flush=True)
    torch.save(best_adapter,M/'lora-domain.pt')
    with torch.inference_mode():
        adapted=logits(x,head,best_adapter).softmax(1)
    selected_val=metric(y[val],adapted[val].argmax(1))
    eligible=chosen>0 and selected_val['macro']>baseline_val['macro'] and selected_val['fpr']<=baseline_val['fpr']
    reference=json.loads((R/'external_sultana2022.json').read_text(encoding='utf-8'))
    lookup={r['file']:r for r in reference['records']}
    test=indices['test'];test_rows=[records[i] for i in test.tolist()]
    methods={key:metric(y[test],[lookup[r['file']]['pred'][j] for r in test_rows]) for j,key in enumerate(['cnn','zero','lora'])}
    methods['domain']=metric(y[test],adapted[test].argmax(1))
    result={'schema_version':1,'simulated':False,'provenance':'measured local cached-feature training; predeclared docs/ADAPTATION_PROTOCOL.md',
            'seed':2026,'rank':8,'epochs':30,'chosen_epoch':chosen,'learning_rate':.0001,'prior_l2':.1,
            'split_counts':{role:dict(Counter(C[int(y[i])] for i in ids)) for role,ids in indices.items()},
            'baseline_val':baseline_val,'selected_val':selected_val,'eligible_optional_candidate':eligible,
            'heldout_test':methods,'history':history,
            'note':'Only Sultana training split used to update weights. Validation selects epoch; test used only after selection. '
                   'No claim of preserved original Kaggle accuracy or independent physical-fruit identities.',
            'records':[{'file':r['file'],'label':r['label'],'pred':lookup[r['file']]['pred']+[int(adapted[i].argmax())]}
                       for i,r in zip(test.tolist(),test_rows)]}
    save('domain_adaptation.json',result)
    print('Saved optional candidate; eligible:',eligible,'test Macro-F1:',methods['domain']['macro'],flush=True)


if __name__=='__main__':main()
