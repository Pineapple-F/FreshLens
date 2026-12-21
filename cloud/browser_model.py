"""Build ONNX for browser inference. Reconstruct Grad-CAM for the predicted CNN class."""
from pathlib import Path
import sys,argparse,json
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from serve import Engine
from core import *
from experiment import logits
from onnxruntime.quantization import quantize_dynamic,QuantType
class Bundle(nn.Module):
 def __init__(self,engine,adapter='original'):
    super().__init__()
    self.cnn=engine.net
    self.vis=engine.vis.float().cpu()
    self.H=engine.head;self.adapters=[engine.get_adapter(v) for v in (('original','domain') if adapter=='both' else (adapter,))]
 def forward(self,small,large):
    f=self.cnn[:11](small)
    u=self.cnn[11:14](f)
    z=self.cnn[14:](u)
    pred=z.argmax(1)
    # The gradient wrt one channel before 2x2 max pooling sums to the sum after
    # pooling. We only need the spatial mean. The selected maximum gets the full gradient.
    grad=self.cnn[16].weight[pred]*(u>0).float()
    grad=(grad@self.cnn[13].weight).reshape(1,128,12,12).sum((2,3),keepdim=True)/576.
    cam=(grad*f).sum(1).relu()
    h=self.vis(large).pooler_output
    scores=torch.cat([z,logits(h,self.H),*(logits(h,self.H,a) for a in self.adapters)]).softmax(1)
    return scores,cam/(cam.max()+1.e-9)
if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('out',type=Path)
 parser.add_argument('--adapter',choices=['original','domain','both'],default='both')
 args=parser.parse_args()
 out=args.out;out.mkdir(exist_ok=True,parents=True)
 net=Bundle(Engine(),args.adapter).eval()
 torch.onnx.export(net,(torch.zeros(1,3,96,96),torch.zeros(1,3,224,224)),out/'model.onnx',input_names=['small','large'],output_names=['scores','cam'],opset_version=17,dynamo=False)
 quantize_dynamic(str(out/'model.onnx'),str(out/'q.onnx'),weight_type=QuantType.QInt8,op_types_to_quantize=['MatMul','Gemm'])
 (out/'export.json').write_text(json.dumps({'model_variant':args.adapter,'quantized':True}),encoding='utf-8')
 b=(out/'q.onnx').read_bytes()
 size=16*1024**2
 for i in range(0,len(b),size):(out/f'part{i//size}.bin').write_bytes(b[i:i+size])
 print('bytes',len(b))
