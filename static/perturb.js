// Same factors as core.change. Integer coordinates match Pillow's bounding boxes.
async function alter(src,mode){
  const im=new Image(); im.src=src; await im.decode()
  const w=im.naturalWidth,h=im.naturalHeight,dx=mode==='border'?Math.round(.15*w):0,dy=mode==='border'?Math.round(.15*h):0
  const canvas=document.createElement('canvas')
  canvas.width=w+2*dx; canvas.height=h+2*dy
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.fillStyle='#2a4339';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,dx,dy)
  if(mode==='dim'||mode==='bright'){
    const frame=ctx.getImageData(0,0,w,h),factor=mode==='dim'?.45:1.6
    for(let i=0;i<frame.data.length;i++)if(i%4!==3)frame.data[i]=Math.floor(frame.data[i]*factor)
    ctx.putImageData(frame,0,0)
  }
  if(mode==='spots'){
    ctx.fillStyle='#55311c'
    for(let [x,y,s] of [[.45,.42,.046],[.57,.56,.075],[.42,.61,.03]]){
      ctx.beginPath();ctx.ellipse(x*w,y*h,w*s,h*s,0,0,Math.PI*2);ctx.fill()
    }
  }
  if(mode==='block'){
    ctx.fillStyle='#808080';ctx.fillRect(Math.floor(w*.3),Math.floor(h*.3),Math.floor(w*.7)-Math.floor(w*.3)+1,Math.floor(h*.7)-Math.floor(h*.3)+1)
  }
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('无法转换图片')),'image/png'))
}
