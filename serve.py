import io,base64,threading,webbrowser,os,time,logging
from fastapi import FastAPI,HTTPException,UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from transformers import CLIPVisionModel
from core import *
from experiment import logits

def encode_image(im):
    buf=io.BytesIO();im.save(buf,'PNG')
    return 'data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()

class Engine:
    def __init__(self):
        load=lambda n:torch.load(M/n,map_location='cpu',weights_only=True)
        self.net=cnn().eval();self.net.load_state_dict(load('cnn.pt'))
        self.head=load('head.pt');self.adapter=load('lora.pt')
        self.vis=CLIPVisionModel.from_pretrained(M/'vision',local_files_only=True).eval()
        self.vis.to(D)
        if D!='cpu':self.vis.half()
        self.domain_adapter=None
    def get_adapter(self,variant):
        if variant=='original':return self.adapter
        if self.domain_adapter is None:
            self.domain_adapter=torch.load(M/'lora-domain.pt',map_location='cpu',weights_only=True)
        return self.domain_adapter
    def run(self,im,cam=True,variant='original'):
        x=prepare(im,96).unsqueeze(0).float()/255
        fmap=self.net[:11](x)
        y=self.net[11:](fmap)
        if cam:
            grads=torch.autograd.grad(y[0,y.argmax()],fmap)[0]
            heat=(grads.mean((2,3),keepdim=True)*fmap.detach()).sum(1).relu()
            heat=heat/(heat.max()+1e-9)
            pix=F.interpolate(heat[:,None],(im.height,im.width),mode='bilinear',align_corners=False)[0,0].numpy()
            rgba=np.stack([255*np.ones_like(pix),220*(1-pix),np.zeros_like(pix),pix*196],axis=2)
            overlay=Image.alpha_composite(im.convert('RGBA'),Image.fromarray(rgba.astype('uint8'))).convert('RGB')
        with torch.no_grad():
            x=norm(prepare(im,224).unsqueeze(0)).to(D,dtype=next(self.vis.parameters()).dtype)
            h=self.vis(x).pooler_output.float().cpu()
            variants=('original','domain') if variant=='both' else (variant,)
            out=[y,logits(h,self.head),*(logits(h,self.head,self.get_adapter(v)) for v in variants)]
            return dict(scores=[s.softmax(1)[0].tolist() for s in out],heat=encode_image(overlay) if cam else None)

    @torch.inference_mode()
    def run_batch(self,images,include_domain=False):
        """Batch the shared visual encoder once for all three classifiers."""
        small=torch.stack([prepare(im,96) for im in images]).float()/255
        large=norm(torch.stack([prepare(im,224) for im in images]))
        large=large.to(D,dtype=next(self.vis.parameters()).dtype)
        h=self.vis(large).pooler_output.float().cpu()
        outputs=[self.net(small),logits(h,self.head),logits(h,self.head,self.adapter)]
        if include_domain:outputs.append(logits(h,self.head,self.get_adapter('domain')))
        return torch.stack(outputs,dim=1).softmax(2).cpu().numpy()

app=FastAPI(docs_url=None,redoc_url=None)
lock=threading.Lock()
engine=None
MODEL_FILES=[M/'cnn.pt',M/'head.pt',M/'lora.pt',M/'vision/config.json',M/'vision/model.safetensors']

def domain_available():
    try:
        return (M/'lora-domain.pt').exists() and json.loads((R/'domain_adaptation.json').read_text(encoding='utf-8'))['eligible_optional_candidate']
    except (OSError,KeyError,ValueError):return False

@app.get('/health')
def health():
    missing=[str(p.relative_to(ROOT)) for p in MODEL_FILES if not p.exists()]
    return dict(status='ready' if not missing else 'missing_model',can_predict=not missing,
                loaded=engine is not None,device=D,missing=missing,domain_available=domain_available(),
                methods=['cnn','zero','lora','domain'],model_version='clip-vit-b32-projection-r8-seed42')
@app.get('/')
def index():return FileResponse(ROOT/'static/index.html')
@app.get('/summary')
def summary():return FileResponse(R/'summary.json')
@app.post('/predict')
def predict(file:UploadFile,model:str='original'):
    global engine
    if model not in ('original','domain','both'):raise HTTPException(400,'不支持这个识别版本')
    if model!='original' and not domain_available():raise HTTPException(503,'改进版尚未准备好，请检查适配权重。')
    if file.size and file.size>12*1024**2:raise HTTPException(413,'图片超过 12 MB')
    data=file.file.read(12*1024**2+1)
    if len(data)>12*1024**2:raise HTTPException(413,'图片超过 12 MB')
    try:
        with Image.open(io.BytesIO(data)) as raw:
            if raw.format not in ('JPEG','PNG','WEBP'):raise ValueError
            if raw.width*raw.height>25000000:raise ValueError
            im=ImageOps.exif_transpose(raw).convert('RGB')
        im.thumbnail((960,960))
    except Exception:raise HTTPException(400,'请选择可读取的图片，最多 2500 万像素')
    with lock:
        if any(not p.exists() for p in MODEL_FILES):
            raise HTTPException(503,'识别模型尚未准备好。请在项目目录运行 python setup_model.py 后重试。')
        started=time.perf_counter()
        try:
            if engine is None:engine=Engine()
            result=engine.run(im) if model=='original' else engine.run(im,variant=model)
        except Exception:
            logging.exception('FreshLens inference failed')
            raise HTTPException(503,'识别暂时未完成，请稍后重试或检查服务终端。')
        result.update(elapsed_ms=round((time.perf_counter()-started)*1000),
                      backend='pytorch',model_variant=model,model_version='clip-vit-b32-projection-r8-seed42' if model=='original' else 'clip-vit-b32-projection-r8-sultana2026')
        return result
app.mount('/static',StaticFiles(directory=ROOT/'static'),name='static')
if __name__=='__main__':
    import uvicorn
    port=int(os.getenv('PORT','8765'))
    if os.getenv('OPEN','1')=='1':threading.Timer(1.8,lambda:webbrowser.open(f'http://127.0.0.1:{port}')).start()
    uvicorn.run(app,host='127.0.0.1',port=port)
