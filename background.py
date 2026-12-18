"""Proxy intervention: recolor bright neutral pixels connected to the boundary."""
from core import *
from serve import Engine
import sys
def replace_bg(im,color):
    a=np.array(im)
    mask=(a.min(2)>212)&(np.ptp(a,axis=2)<28)
    pad=ImageOps.expand(Image.fromarray(mask.astype('uint8')),border=1,fill=1)
    ImageDraw.floodfill(pad,(0,0),2)
    bg=np.asarray(pad)[1:-1,1:-1]==2
    a[bg]=color
    return Image.fromarray(a),float(bg.mean())
def run(root):
    files=stress(split(root)[2]);net=Engine()
    rows=[];data={}
    for f in files:
        im=photo(f);dark,ratio=replace_bg(im,(41,65,57))
        if ratio<.15:continue
        rows.append((f,im,dark))
    for i,tag in enumerate(['original','green']):
        pred=np.array([net.run(row[i+1],False)['scores'] for row in rows]).argmax(2)
        y=labels([row[0] for row in rows])
        data[tag]={m:metric(y,pred[:,j]) for j,m in enumerate(['cnn','zero','lora'])}
        data[tag]['pred']=pred.tolist()
    data['files']=[str(f.relative_to(root)) for f,_,_ in rows]
    save('background.json',data)
    print(len(rows),[(k,m,round(data[k][m]['macro'],4)) for k in ['original','green'] for m in ['cnn','zero','lora']])
    for i in [2,413,777]:
        replace_bg(photo(split(root)[2][i]),(41,65,57))[0].save(ROOT/'static'/f'bg{i}.png')
if __name__=='__main__':run(Path(sys.argv[1]))
