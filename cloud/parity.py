"""Quantized graph check with the same PIL preprocessing as the PyTorch reference."""
import sys,onnxruntime as ort
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from core import *
opts=ort.SessionOptions()
opts.intra_op_num_threads=4
sess=ort.InferenceSession(sys.argv[1],sess_options=opts,providers=['CPUExecutionProvider'])
with (R/'predictions.csv').open(encoding='utf-8-sig') as f:rows=list(csv.DictReader(f))
y=[ZH.index(r['label']) for r in rows];p=[]
for i,r in enumerate(rows):
 im=photo(Path(sys.argv[2])/r['file'])
 x={'small':(prepare(im,96)[None].float()/255).numpy(),'large':norm(prepare(im,224)[None]).numpy()}
 p.append(sess.run(['scores'],x)[0].argmax(1).tolist())
 if i%250==0:print(i,flush=True)
stats={}
methods=['cnn','zero','lora']
if len(p[0])==4:
 domain=json.loads((R/'domain_kaggle.json').read_text(encoding='utf8'))
 assert domain['files']==[r['file'] for r in rows]
 for row,label in zip(rows,domain['test']['pred']):row['domain']=ZH[label]
 methods.append('domain')
for i,k in enumerate(methods):
 pred=np.array(p)[:,i]
 stats[k]=dict(metric=metric(y,pred),n_changed=int(sum(ZH[z]!=r[k] for z,r in zip(pred,rows))))
 print(k,stats[k]['n_changed'],stats[k]['metric']['macro'])
save('onnx_parity_four.json' if len(methods)==4 else 'onnx_parity.json',dict(stats=stats,pred=p))
