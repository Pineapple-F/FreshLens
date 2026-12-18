from core import *
import sys,requests,base64
root=Path(sys.argv[1]);te=split(root)[2]
assets=ROOT/'static'
imgs=[31,426,807,1222,1769,2296,1168,2322,1798,1811,1174,2333,2,44,23,413,401,777,1200,1233,1211,1801,1176,2315,2304,2326,1193,1182,813,1816]
record={}
for i in imgs:
    f=te[i];p=assets/f'{i}.png';p.write_bytes(f.read_bytes())
    a=requests.post('http://127.0.0.1:8765/predict',files={'file':p.read_bytes()}).json()
    (assets/f'h{i}.png').write_bytes(base64.b64decode(a['heat'].split(',')[1]))
    record[i]=dict(path=str(f.relative_to(root)),label=C.index(f.parent.name),scores=a['scores'])
    print(i,ZH[record[i]['label']],*[ZH[np.argmax(s)] for s in a['scores']])
save('examples.json',record)
for kind in KINDS:change(photo(te[1222]),kind).save(assets/f'{kind}.png')
for f in root.rglob('*'+te[31].name):
    if f.parent.name==C[0] and f.name.startswith(('rotated_by_45','vertical_flip','saltandpepper')):
        print(f);(assets/f.name.split('_')[0]).with_suffix('.png').write_bytes(f.read_bytes())
