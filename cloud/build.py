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
for kind,path in [('part',weights/'q.onnx'),('wasm',work/'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm')]:
    data=path.read_bytes()
    size=4*1024**2
    for i in range(0,len(data),size):(model/f'{kind}{i//size}.bin').write_bytes(data[i:i+size])
    assert (len(data)+size-1)//size=={'part':26,'wasm':3}[kind]
shutil.copy2(app/'results/summary.json',dist/'summary')
s=(app/'static/index.html').read_text()
for asset in ['style.css','main.js','gallery.js','paper.js','lab.js','lab.css','perturb.js']:
    rev=hashlib.sha256((assets/asset).read_bytes()).hexdigest()[:10]
    s=s.replace('/static/'+asset+'"','/static/'+asset+'?v='+rev+'"')
s=s.replace('</head>','<script src="/runtime/ort.wasm.min.js"></script><script src="/runtime/browser.js"></script></head>')
(dist/'index.html').write_text(s)
(dist/'_headers').write_text('/model/*\n  Cache-Control: public, max-age=86400\n/runtime/*\n  Cache-Control: public, max-age=86400\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n')
