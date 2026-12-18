from core import *
from transformers import CLIPModel,CLIPTokenizer
import argparse
from concurrent.futures import ThreadPoolExecutor

@torch.no_grad()
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('data',type=Path)
    parser.add_argument('--base',default='openai/clip-vit-base-patch32')
    parser.add_argument('--cache',type=Path,default=Path('cache'))
    a=parser.parse_args()
    a.cache.mkdir(exist_ok=True)
    tr,va,te,ex=split(a.data)
    print('train, val, test, excluded',*[len(s) for s in [tr,va,te,ex]],D)
    with (R/'split.csv').open('w',newline='',encoding='utf8') as f:
        w=csv.writer(f);w.writerow(['file','split','group'])
        for role,files in zip(['train','val','test','excluded'],[tr,va,te,ex]):
            for x in files:w.writerow([x.relative_to(a.data),role,x.parent.name+'/'+x.name[x.name.index('Screen Shot'):]])
    model=CLIPModel.from_pretrained(a.base).eval()
    tok=CLIPTokenizer.from_pretrained(a.base)
    prompts=['a photo of a '+s+' '+f+'.' for s in ['fresh','rotten'] for f in ['apple','banana','orange']]
    t=F.normalize(model.get_text_features(**tok(prompts,padding=True,return_tensors='pt')),dim=1)
    torch.save(dict(W=model.visual_projection.weight.detach().clone(),T=t,scale=model.logit_scale.detach().exp()),M/'head.pt')
    vision=model.vision_model.to(D).eval()
    if D!='cpu':vision.half()
    def encode(files,kind='clean'):
        def one(f):return prepare(change(photo(f),kind),224)
        out=[]
        with ThreadPoolExecutor(4) as pool:
            for j in range(0,len(files),48):
                b=norm(torch.stack(list(pool.map(one,files[j:j+48])))).to(D,dtype=next(vision.parameters()).dtype)
                out.append(vision(b).pooler_output.float().cpu())
                if j%480==0:print(kind,j,len(files),flush=True)
        return torch.cat(out)
    for tag,files in [('main',tr+va+te),('stress',stress(te)),('excluded',ex)]:
        path=a.cache/(tag+'.pt')
        if path.exists():continue
        data={k:encode(files,k) for k in KINDS} if tag=='stress' else encode(files)
        torch.save(data,path)
if __name__=='__main__':main()
