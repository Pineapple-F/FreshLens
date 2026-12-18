import io,base64,threading,webbrowser,os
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
        self.vis=CLIPVisionModel.from_pretrained(M/'vision').eval()
        self.vis.to(D)
        if D!='cpu':self.vis.half()
    def run(self,im,cam=True):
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
            out=[y,logits(h,self.head),logits(h,self.head,self.adapter)]
            return dict(scores=[s.softmax(1)[0].tolist() for s in out],heat=encode_image(overlay) if cam else None)

app=FastAPI(docs_url=None,redoc_url=None)
lock=threading.Lock()
engine=None
@app.get('/')
def index():return FileResponse(ROOT/'static/index.html')
@app.get('/summary')
def summary():return FileResponse(R/'summary.json')
@app.post('/predict')
def predict(file:UploadFile):
    global engine
    if file.size and file.size>12*1024**2:raise HTTPException(413,'图片超过 12 MB')
    try:
        raw=Image.open(file.file)
        if raw.width*raw.height>25000000:raise ValueError
        im=ImageOps.exif_transpose(raw).convert('RGB')
        im.thumbnail((960,960))
    except Exception:raise HTTPException(400,'请选择可读取的图片，最多 2500 万像素')
    with lock:
        if engine is None:engine=Engine()
        return engine.run(im)
app.mount('/static',StaticFiles(directory=ROOT/'static'),name='static')
if __name__=='__main__':
    import uvicorn
    port=int(os.getenv('PORT','8765'))
    if os.getenv('OPEN','1')=='1':threading.Timer(1.8,lambda:webbrowser.open(f'http://127.0.0.1:{port}')).start()
    uvicorn.run(app,host='127.0.0.1',port=port)
