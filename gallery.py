"""Rebuild the supplemental sample scores from shipped photographs and weights.
Optional --dataset fills the selection of ten test images per class from the original PNGs.
"""
from core import *
from serve import Engine
import base64,hashlib,io,argparse
from collections import Counter

assets=ROOT/'static'
def select(dataset,base):
    test=split(dataset)[2]
    rng=random.Random(2326)
    for label in range(6):
        def source(f):return f.name[f.name.index('Screen Shot'):]
        seen={source(Path(row['path'])) for row in base.values() if row['label']==label}
        total=sum(row['label']==label for row in base.values())
        pool=[i for i,p in enumerate(test) if C[label]==p.parent.name and not i in base]
        rng.shuffle(pool)
        for i in sorted(pool,key=lambda i:not test[i].name.startswith('Screen Shot')):
            f=test[i]
            if source(f) in seen:continue
            seen.add(source(f))
            (assets/f'{i}.png').write_bytes(f.read_bytes())
            base[i]=dict(path=str(f.relative_to(dataset)),label=label)
            total+=1
            if total==10:break
    assert Counter(x['label'] for x in base.values())==Counter({i:10 for i in range(6)})
    save('gallery_test.json',{k:v for k,v in base.items() if 'scores' not in v})

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--dataset',type=Path)
    args=ap.parse_args()
    if args.dataset:select(args.dataset,{int(k):v for k,v in json.loads((R/'examples.json').read_text()).items()})
    net=Engine()
    rows={}
    truth=list(csv.DictReader((R/'predictions.csv').open(encoding='utf-8-sig')))
    for file in ['gallery_test','gallery']:
        for key,row in json.loads((R/(file+'.json')).read_text()).items():
            external=file=='gallery'
            path=assets/(key+('.jpg' if external else '.png'))
            if external:assert hashlib.sha256(path.read_bytes()).hexdigest()==row['sha256']
            im=photo(path)
            data=net.run(im)
            heat=base64.b64decode(data['heat'].split(',')[1])
            if external:
                Image.open(io.BytesIO(heat)).save(assets/f'h{key}.jpg',quality=89,optimize=True)
            else:
                assert row['path']==truth[int(key)]['file']
                assert [ZH[np.argmax(x)] for x in data['scores']]==[truth[int(key)][k] for k in ['cnn','zero','lora']]
                (assets/f'h{key}.png').write_bytes(heat)
            rows[key]={**row,'scores':data['scores'],'variants':{k:net.run(change(im,k),cam=False)['scores'] for k in KINDS[1:]}}
            print(key,row.get('title',''),*[ZH[np.argmax(s)] for s in data['scores']],flush=True)
    (assets/'gallery.js').write_text('// Cached sample predictions. External photos are not benchmark records.\nObject.assign(experiment.examples,'+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+');\n')
