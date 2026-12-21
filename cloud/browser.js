// Browser-only ONNX Runtime inference; images never leave this tab.
(() => {
  const ort=window.ort;
  ort.env.wasm.numThreads=1;
  ort.env.wasm.wasmPaths=location.origin+'/runtime/';
  let pending;
  async function load(notify) {
    const response=await fetch('/model/manifest.json',{cache:'no-cache'});
    if(!response.ok)throw Error('模型清单暂时无法加载，请重试。');
    const manifest=await response.json();
    if(manifest.schema_version!==1||!manifest.network?.parts||!manifest.wasm?.parts)throw Error('模型资源版本不匹配，请更新部署包。');
    const all=[...manifest.network.parts,...manifest.wasm.parts],total=manifest.network.bytes+manifest.wasm.bytes;
    let loaded=0,cursor=0;
    const cache='caches' in window?await caches.open('freshlens-model-'+manifest.version).catch(()=>null):null,buffers=new Map();
    const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
    async function worker(){
      while(cursor<all.length){
        const part=all[cursor++],url='/model/'+part.file+'?v='+manifest.version;
        let bytes;
        for(let attempt=0;attempt<3;attempt++){
          try{
            const cached=cache?await cache.match(url):null;
            const r=cached||await fetch(url);
            if(!r.ok)throw Error('模型下载中断');
            bytes=await r.arrayBuffer();
            if(bytes.byteLength!==part.bytes||await hash(bytes)!==part.sha256){if(cache)await cache.delete(url);throw Error('模型分片校验失败');}
            if(cache&&!cached)await cache.put(url,new Response(bytes)).catch(()=>{});
            break;
          }catch(error){if(attempt===2)throw Error(error.message+'，请检查网络后重试。');await new Promise(resolve=>setTimeout(resolve,400*(attempt+1)));}
        }
        buffers.set(part.file,bytes);loaded+=bytes.byteLength;
        notify('准备识别模型 '+Math.round(100*loaded/total)+'% · '+(loaded/1048576).toFixed(1)+' / '+(total/1048576).toFixed(1)+' MB');
      }
    }
    await Promise.all(Array.from({length:Math.min(4,all.length)},worker));
    function join(group){const bytes=new Uint8Array(group.bytes);let offset=0;for(const p of group.parts){bytes.set(new Uint8Array(buffers.get(p.file)),offset);offset+=p.bytes;buffers.delete(p.file);}return bytes;}
    const bytes=join(manifest.network),wasm=join(manifest.wasm);ort.env.wasm.wasmBinary=wasm.buffer;notify('正在初始化浏览器推理引擎');
    return {session:await ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'}),model_variant:manifest.model_variant||'original'};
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
      const loaded=await pending,session=loaded.session;
      notify('正在计算四个模型的输出')
      const scale=Math.min(1,960/Math.max(image.width,image.height)),w=Math.max(1,Math.round(image.width*scale)),h=Math.max(1,Math.round(image.height*scale))
      const ctx=canvas(w,h);ctx.drawImage(image,0,0,w,h)
      const {scores,cam}=await session.run({small:tensor(ctx.canvas,96),large:tensor(ctx.canvas,224)})
      const c=canvas(24,24),p=c.createImageData(24,24)
      for(let i=0;i<576;i++){const x=cam.data[i];p.data.set([255,220*(1-x),0,196*x],4*i)}
      c.putImageData(p,0,0);ctx.drawImage(c.canvas,0,0,w,h)
      if(scores.data.length!==24)throw Error('请重新构建四模型浏览器权重')
      return {scores:[0,1,2,3].map(i=>Array.from(scores.data.slice(6*i,6*i+6))),heat:ctx.canvas.toDataURL('image/png'),model_variant:loaded.model_variant}
    }finally{image.close()}
  }
})()
