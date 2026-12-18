// Browser-only ONNX Runtime inference; images never leave this tab.
(() => {
  const ort=window.ort;
  ort.env.wasm.numThreads=1;
  ort.env.wasm.wasmPaths=location.origin+'/runtime/';
  let pending;
  async function load(notify) {
    let finished=0;
    async function join(name,n){const parts=await Promise.all(Array.from({length:n},async (_,i)=>{
      const r=await fetch('/model/'+name+i+'.bin');
      if(!r.ok)throw new Error('模型下载失败，请刷新页面后重试');
      const result=await r.arrayBuffer();
      notify('已加载模型分片 '+(++finished)+' / 29');
      return result;
    }));
    const bytes=new Uint8Array(parts.reduce((n,b)=>n+b.byteLength,0));
    let offset=0;
    for(const p of parts){bytes.set(new Uint8Array(p),offset);offset+=p.byteLength}
    return bytes}
    const [bytes,wasm]=await Promise.all([join('part',26),join('wasm',3)]);ort.env.wasm.wasmBinary=wasm.buffer;notify('正在初始化浏览器推理引擎');
    return ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  }
  function canvas(w,h){
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';
    return ctx;
  }
  function tensor(image,size) {
    const ctx=canvas(size,size);ctx.drawImage(image,0,0,size,size)
    const p=ctx.getImageData(0,0,size,size).data, n=size*size;
    const a=new Float32Array(n*3);
    for(let i=0;i<n;i++) for(let k=0;k<3;k++){
      let v=p[i*4+k]/255;
      if(size===224)v=(v-[.48145466,.4578275,.40821073][k])/[.26862954,.26130258,.27577711][k];
      a[k*n+i]=v;
    }
    return new ort.Tensor('float32',a,[1,3,size,size])
  }
  window.freshPredict=async (blob,notify=()=>{})=>{
    const image=await createImageBitmap(blob)
    try{
      pending??=load(notify).catch(e=>{pending=null;throw e});
      const session=await pending;
      notify('正在计算三个模型的输出')
      const scale=Math.min(1,960/Math.max(image.width,image.height)),w=Math.max(1,Math.round(image.width*scale)),h=Math.max(1,Math.round(image.height*scale))
      const ctx=canvas(w,h);ctx.drawImage(image,0,0,w,h)
      const {scores,cam}=await session.run({small:tensor(ctx.canvas,96),large:tensor(ctx.canvas,224)})
      const c=canvas(24,24),p=c.createImageData(24,24)
      for(let i=0;i<576;i++){const x=cam.data[i];p.data.set([255,220*(1-x),0,196*x],4*i)}
      c.putImageData(p,0,0);ctx.drawImage(c.canvas,0,0,w,h)
      return {scores:[0,1,2].map(i=>Array.from(scores.data.slice(6*i,6*i+6))),heat:ctx.canvas.toDataURL('image/png')}
    }finally{image.close()}
  }
})()
