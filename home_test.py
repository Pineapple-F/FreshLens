from serve import Engine
from core import *
import sys
folder=Path(sys.argv[1])
files=[p for c in C for p in sorted((folder/c).glob('*')) if p.suffix.lower() in ('.jpg','.jpeg','.png','.webp')]
if not files:raise SystemExit('先按照 README 在六个子目录中放入照片。')
net=Engine()
p=np.array([net.run(photo(f),False)['scores'] for f in files]).argmax(2)
y=labels(files)
output={'counts':dict(zip(C,torch.bincount(y,minlength=6).tolist())),'files':[str(f.relative_to(folder)) for f in files],'pred':p.tolist()}
if len(set(y.tolist()))==6:
    output.update({n:metric(y,p[:,j]) for j,n in enumerate(['cnn','zero','lora'])})
else:print('类别不全，仅保存逐图预测。')
save('home.json',output)
