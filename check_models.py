"""Replay the packaged weights directly on the test set, independent of feature caches."""
from core import *
from serve import Engine
from experiment import logits
from concurrent.futures import ThreadPoolExecutor
import sys
@torch.no_grad()
def replay(root):
    engine=Engine()
    with (R/'predictions.csv').open(encoding='utf-8-sig') as f:rows=list(csv.DictReader(f))
    predictions=[]
    def prepare_one(row):
        im=photo(root/row['file'])
        return prepare(im,96),prepare(im,224)
    with ThreadPoolExecutor(4) as pool:
        for j in range(0,len(rows),48):
            a,b=zip(*pool.map(prepare_one,rows[j:j+48]))
            x=norm(torch.stack(b)).to(D,dtype=next(engine.vis.parameters()).dtype)
            h=engine.vis(x).pooler_output.float().cpu()
            ys=[engine.net(torch.stack(a).float()/255),logits(h,engine.head),logits(h,engine.head,engine.adapter)]
            predictions.extend(torch.stack(ys,dim=1).argmax(2).tolist())
    truth=[ZH.index(row['label']) for row in rows]
    for i,model in enumerate(['cnn','zero','lora']):
        p=np.array(predictions)[:,i]
        diff=sum(ZH[int(z)]!=r[model] for z,r in zip(p,rows))
        print(model,'changed predictions:',diff,'macro-F1:',metric(truth,p)['macro'])
if __name__=='__main__':replay(Path(sys.argv[1]))
