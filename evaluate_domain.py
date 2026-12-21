"""Evaluate the frozen adapter on Kaggle test, stress subsets and shipped photos."""
import argparse
import hashlib
import zlib
from background import replace_bg
from core import C, ZH, KINDS, ROOT, R, M, change, photo, stress, labels, metric, torch, csv, json, Path, np
from serve import Engine
from domain_snapshot import publish

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('root',type=Path,help='Directory containing test/')
    parser.add_argument('--manifest',type=Path,help='Official ZIP directory CSV with file and crc32')
    args=parser.parse_args()
    with (R/'predictions.csv').open(encoding='utf-8-sig') as f:
        ref=list(csv.DictReader(f))
    files=[args.root/r['file'] for r in ref]
    assert len(set(files))==len(files)==2698
    assert all(ZH[C.index(p.parent.name)]==r['label'] for p,r in zip(files,ref))
    if args.manifest:
        with args.manifest.open(encoding='utf-8-sig') as f:
            crc={r['file']:int(r['crc32'],16) for r in csv.DictReader(f) if r['file'].startswith('test/')}
        assert set(crc)=={r['file'] for r in ref}
        for p,r in zip(files,ref):
            if zlib.crc32(p.read_bytes())!=crc[r['file']]:
                raise ValueError(str(p))
    engine=Engine()
    def infer(items):
        out=[]
        for i in range(0,len(items),32):
            images=[change(photo(p),kind) if kind!='green' else replace_bg(photo(p),(41,65,57))[0]
                    for p,kind in items[i:i+32]]
            out.extend(engine.run_batch(images,include_domain=True)[:,3].tolist())
            if i%320==0:print(i,len(items),flush=True)
        return np.asarray(out)
    def scores(paths,pred):
        return dict(metric(labels(paths),pred),pred=pred.tolist())
    assert sorted(args.root.glob('test/*/*.png'),key=lambda p:p.as_posix())==files
    pred=infer([(p,'clean') for p in files]).argmax(1)
    base=dict(zip(files,pred))
    sample=stress(files)
    variants={'clean':scores(sample,np.array([base[p] for p in sample]))}
    for kind in KINDS[1:]:
        print(kind,flush=True)
        variants[kind]=scores(sample,infer([(p,kind) for p in sample]).argmax(1))
    bg=[args.root/Path(p.replace(chr(92),'/')) for p in json.loads((R/'background.json').read_text())['files']]
    assert len(bg)==312 and set(bg)<=set(sample)
    background={'original':scores(bg,np.array([base[p] for p in bg])),
                'green':scores(bg,infer([(p,'green') for p in bg]).argmax(1))}
    ids=set()
    for name in ['examples','gallery_test','gallery']:
        ids.update(json.loads((R/(name+'.json')).read_text(encoding='utf8')))
    assert len(ids)==84
    items=[(ROOT/'static'/(key+('.jpg' if int(key)>=10000 else '.png')),kind)
           for key in sorted(ids) for kind in KINDS]
    outputs=infer(items)
    photos={}
    for (path,kind),v in zip(items,outputs):
        photos.setdefault(path.stem,{})[kind]=v.tolist()
        if kind=='clean' and path.suffix=='.png':
            assert v.argmax()==pred[int(path.stem)]
    payload=dict(weights=hashlib.sha256((M/'lora-domain.pt').read_bytes()).hexdigest(),
                 files=[r['file'] for r in ref],test=scores(files,pred),stress=variants,
                 stress_files=[p.relative_to(args.root).as_posix() for p in sample],
                 background=background,photos=photos)
    (R/'domain_kaggle.json').write_text(json.dumps(payload,indent=2),encoding='utf8')
    publish(payload)
    print('Complete',payload['test']['acc'])

if __name__=='__main__':
    torch.set_num_threads(8)
    main()
