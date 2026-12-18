"""FreshLens: shared image transforms, six classes and metric definitions."""
from pathlib import Path
import random, math, json, csv
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F
from PIL import Image, ImageOps, ImageEnhance, ImageDraw

ROOT=Path(__file__).resolve().parent
R=ROOT/'results'
M=ROOT/'models'
C=['freshapples','freshbanana','freshoranges','rottenapples','rottenbanana','rottenoranges']
ZH=['新鲜苹果','新鲜香蕉','新鲜橙子','腐坏苹果','腐坏香蕉','腐坏橙子']
D='cuda' if torch.cuda.is_available() else 'mps' if torch.backends.mps.is_available() else 'cpu'
torch.set_num_threads(4)
SEED=42

def split(root):
    train,val,test,excluded=[],[],[],[]
    rng=random.Random(SEED)
    for c in C:
        tr,te=[sorted((root/s/c).glob('*.png')) for s in ['train','test']]
        assert tr and te, f'目录缺少 {c}'
        def key(f):return f.name[f.name.index('Screen Shot'):]
        groups=set(map(key,te))
        keep=sorted(set(map(key,tr))-groups)
        rng.shuffle(keep)
        v=set(keep[:round(len(keep)*.2)])
        for f in tr:
            (excluded if key(f) in groups else val if key(f) in v else train).append(f)
        test+=te
    assert len(train+val+test+excluded)==13599
    return train,val,test,excluded

def labels(files):return torch.tensor([C.index(f.parent.name) for f in files])

def photo(x):
    return ImageOps.exif_transpose(Image.open(x)).convert('RGB')

def prepare(im,sz):
    return torch.from_numpy(np.array(im.resize((sz,sz),Image.Resampling.BICUBIC))).permute(2,0,1)

def norm(x):
    x=x.float()/255
    return (x-x.new_tensor([.48145466,.4578275,.40821073])[None,:,None,None])/x.new_tensor([.26862954,.26130258,.27577711])[None,:,None,None]

def cnn():
    layers=[]
    for a,b in [(3,32),(32,64),(64,128)]:
        layers.extend([nn.Conv2d(a,b,3,padding=1),nn.ReLU(),nn.BatchNorm2d(b),nn.MaxPool2d(2)])
    return nn.Sequential(*layers,nn.Flatten(),nn.Linear(128*12*12,256),nn.ReLU(),nn.Dropout(.5),nn.Linear(256,6))

def metric(y,p):
    y,p=np.asarray(y),np.asarray(p)
    cm=np.bincount(6*y+p,minlength=36).reshape(6,6)
    f=2*cm.diagonal()/np.maximum(1,cm.sum(0)+cm.sum(1))
    tp=int(cm[3:,3:].sum());fp=int(cm[:3,3:].sum())
    return dict(n=len(y),acc=float((y==p).mean()),macro=float(f.mean()),recall=tp/max(1,int((y>=3).sum())),
                fpr=fp/max(1,int((y<3).sum())),tp=tp,fp=fp,cm=cm.tolist(),f1=f.tolist())

def save(name,obj):
    (R/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf8')

def stress(test):
    rng=random.Random(SEED)
    return sum([rng.sample([f for f in test if f.parent.name==c],60) for c in C],[])

def change(im,kind):
    if kind=='dim':return ImageEnhance.Brightness(im).enhance(.45)
    if kind=='bright':return ImageEnhance.Brightness(im).enhance(1.6)
    if kind=='border':return ImageOps.expand(im,border=(round(im.width*.15),round(im.height*.15)),fill=(42,67,57))
    if kind=='spots':
        im=im.copy()
        draw=ImageDraw.Draw(im)
        for u,v,s in [(.45,.42,.046),(.57,.56,.075),(.42,.61,.03)]:
            draw.ellipse(((u-s)*im.width,(v-s)*im.height,(u+s)*im.width,(v+s)*im.height),fill=(85,49,28))
    if kind=='block':
        im=im.copy()
        ImageDraw.Draw(im).rectangle((im.width*.3,im.height*.3,im.width*.7,im.height*.7),fill=(128,128,128))
    return im
KINDS=['clean','dim','bright','border','spots','block']
