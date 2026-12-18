from pathlib import Path
import requests,json,hashlib
root=Path(__file__).resolve().parents[1]
out=root/'external'
out.mkdir(exist_ok=True)
items=json.loads((root/'results/external.json').read_text())
for key,url in [('red','thumb/1/15/Red_Apple.jpg/960px-Red_Apple.jpg'),('banana','8/8a/Banana-Single.jpg'),('decay','0/0f/Rotten,_moldy_and_decaying_oranges.jpg')]:
    b=requests.get('https://upload.wikimedia.org/wikipedia/commons/'+url,timeout=40).content
    if hashlib.sha256(b).hexdigest()!=items[key]['sha256']:
        raise ValueError(f'{key} 的文件已变化，请复核 Wikimedia Commons 来源后再测试。')
    (out/(key+'.jpg')).write_bytes(b)
