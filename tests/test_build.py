"""A changed model/runtime size must not require editing browser.js."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]


def test_build_generates_arbitrary_chunk_counts(tmp_path):
    weights=tmp_path/'weights';weights.mkdir()
    (weights/'q.onnx').write_bytes(b'x'*(4*1024**2+17))
    runtime=tmp_path/'work/node_modules/onnxruntime-web/dist';runtime.mkdir(parents=True)
    for name in ['ort.wasm.min.js','ort-wasm-simd-threaded.mjs']:(runtime/name).write_text('// fixture',encoding='utf-8')
    (runtime/'ort-wasm-simd-threaded.wasm').write_bytes(b'test-wasm')
    dist=tmp_path/'dist'
    subprocess.run([sys.executable,str(ROOT/'cloud/build.py'),str(weights),str(tmp_path/'work'),str(dist)],check=True)
    manifest=json.loads((dist/'model/manifest.json').read_text())
    assert len(manifest['network']['parts'])==2 and len(manifest['wasm']['parts'])==1
    for group in ['network','wasm']:
        for part in manifest[group]['parts']:
            data=(dist/'model'/part['file']).read_bytes()
            assert len(data)==part['bytes']
            assert hashlib.sha256(data).hexdigest()==part['sha256']
    html=(dist/'index.html').read_text(encoding='utf-8')
    assert 'external-results.js?v=' in html and 'experience.css?v=' in html
