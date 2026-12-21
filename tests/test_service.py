import io
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import pytest
from fastapi.testclient import TestClient
from PIL import Image
import serve

client=TestClient(serve.app)


def picture(fmt='PNG',size=(8,8)):
    out=io.BytesIO();Image.new('RGB',size,'orange').save(out,fmt);return out.getvalue()


def test_health_reports_missing_weights_without_loading(monkeypatch,tmp_path):
    monkeypatch.setattr(serve,'MODEL_FILES',[tmp_path/'missing.safetensors'])
    monkeypatch.setattr(serve,'ROOT',tmp_path)
    response=client.get('/health')
    assert response.status_code==200
    assert response.json()['can_predict'] is False


@pytest.mark.parametrize('data',[b'not an image',b'',picture('GIF')])
def test_unreadable_or_unsupported_image_is_rejected(data):
    assert client.post('/predict',files={'file':('bad.png',data,'image/png')}).status_code==400


def test_size_limit_is_enforced():
    response=client.post('/predict',files={'file':('big.png',b'0'*(12*1024**2+1),'image/png')})
    assert response.status_code==413


def test_missing_weights_gives_recoverable_error(monkeypatch,tmp_path):
    monkeypatch.setattr(serve,'MODEL_FILES',[tmp_path/'missing.safetensors'])
    response=client.post('/predict',files={'file':('fruit.png',picture(),'image/png')})
    assert response.status_code==503
    assert 'setup_model.py' in response.json()['detail']


def test_predict_decodes_and_limits_image_before_engine(monkeypatch):
    seen=[]
    class FakeEngine:
        def run(self,im):
            seen.append(im.size)
            return {'scores':[[1,0,0,0,0,0]]*3,'heat':None}
    monkeypatch.setattr(serve,'engine',FakeEngine())
    monkeypatch.setattr(serve,'MODEL_FILES',[])
    response=client.post('/predict',files={'file':('large.png',picture(size=(1800,900)),'image/png')})
    assert response.status_code==200
    assert seen==[(960,480)]
    assert response.json()['backend']=='pytorch'


def test_joint_request(monkeypatch):
    class FakeEngine:
        def run(self,im,variant):
            assert variant=='both'
            return {'scores':[[1,0,0,0,0,0]]*4,'heat':None}
    monkeypatch.setattr(serve,'engine',FakeEngine())
    monkeypatch.setattr(serve,'MODEL_FILES',[])
    monkeypatch.setattr(serve,'domain_available',lambda:True)
    response=client.post('/predict?model=both',files={'file':('fruit.png',picture(),'image/png')})
    assert len(response.json()['scores'])==4
    monkeypatch.setattr(serve,'domain_available',lambda:False)
    assert client.post('/predict?model=both',files={'file':('fruit.png',picture(),'image/png')}).status_code==503


def test_external_manifests_never_claim_home_captures():
    import json
    for path in (serve.R/'external_data').glob('*.json'):
        data=json.loads(path.read_text(encoding='utf-8'))
        assert data['self_captured'] is False
        assert len({r['pixel_sha256'] for r in data['records']})==len(data['records'])
        assert all(r['class'] in serve.C for r in data['records'])
