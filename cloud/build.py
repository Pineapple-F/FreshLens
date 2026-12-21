"""Prepare an isolated deploy directory. Usage: python cloud/build.py EXPORT_DIR WORK_DIR DIST_DIR"""
from pathlib import Path
import sys,shutil,json,hashlib
src=Path(__file__).resolve().parent;app=src.parent
weights,work,dist=map(Path,sys.argv[1:4])
assets=dist/'static';runtime=dist/'runtime';model=dist/'model'
for folder in [assets,runtime,model]:folder.mkdir(exist_ok=True,parents=True)
for path in (app/'static').rglob('*'):
    if path.is_file() and path.name!='index.html' and not path.name.startswith('.'):
        target=assets/path.relative_to(app/'static')
        target.parent.mkdir(exist_ok=True,parents=True);shutil.copy2(path,target)
for name in ['ort.wasm.min.js','ort-wasm-simd-threaded.mjs']:
    shutil.copy2(work/'node_modules/onnxruntime-web/dist'/name,runtime/name)
shutil.copy2(src/'browser.js',runtime/'browser.js')
shutil.copy2(app/'models/CLIP-LICENSE.txt',dist/'CLIP-LICENSE.txt')
shutil.copy2(src/"ONNX-LICENSE.txt",dist/"ONNX-LICENSE.txt")
(runtime/'ort-wasm-simd-threaded.wasm').unlink(missing_ok=True)
manifest={'schema_version':1}
manifest.update(json.loads((weights/'export.json').read_text(encoding='utf-8')) if (weights/'export.json').exists() else {'model_variant':'original'})
for kind,path in [('part',weights/'q.onnx'),('wasm',work/'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm')]:
    data=path.read_bytes()
    size=4*1024**2
    parts=[]
    for i in range(0,len(data),size):
        name=f'{kind}{i//size}.bin';chunk=data[i:i+size]
        (model/name).write_bytes(chunk)
        parts.append(dict(file=name,bytes=len(chunk),sha256=hashlib.sha256(chunk).hexdigest()))
    manifest['network' if kind=='part' else 'wasm']=dict(bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),parts=parts)
manifest['version']=hashlib.sha256(json.dumps(manifest,sort_keys=True).encode()).hexdigest()[:16]
(model/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
shutil.copy2(app/'results/summary.json',dist/'summary')
s=(app/'static/index.html').read_text(encoding='utf-8')
for asset in ['style.css','main.js','gallery.js','domain-results.js','paper.js','lab.js','lab.css','perturb.js','experience.css','experience.js','storage.js','external-panel.js','external-results.js']:
    rev=hashlib.sha256((assets/asset).read_bytes()).hexdigest()[:10]
    s=s.replace('/static/'+asset+'"','/static/'+asset+'?v='+rev+'"')
s=s.replace('</head>','<script src="/runtime/ort.wasm.min.js"></script><script src="/runtime/browser.js"></script></head>')
(dist/'index.html').write_text(s,encoding='utf-8')
(dist/'_headers').write_text('/model/*\n  Cache-Control: public, max-age=86400\n/runtime/*\n  Cache-Control: public, max-age=86400\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n')
