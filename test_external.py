"""Independent spot checks through the web API. No gold labels or metric pooling."""
from pathlib import Path
import requests,hashlib,json,sys
links={'red':'Red_Apple.jpg','banana':'Banana-Single.jpg','decay':'Rotten,_moldy_and_decaying_oranges.jpg'}
out={}
for n,link in links.items():
    u='https://commons.wikimedia.org/wiki/File:'+link
    data=(Path(sys.argv[1])/(n+'.jpg')).read_bytes()
    r=requests.post('http://127.0.0.1:8765/predict',files={'file':data},timeout=45)
    r.raise_for_status()
    scores=r.json()['scores']
    out[n]={'source':u,'sha256':hashlib.sha256(data).hexdigest(),'scores':scores}
    print(n,[(v.index(max(v)), round(max(v)*100,2)) for v in scores])
(Path(__file__).parent/'results/external.json').write_text(json.dumps(out,indent=2))
