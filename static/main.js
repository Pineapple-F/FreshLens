'use strict'
const $=id=>document.getElementById(id)
const labels=['新鲜苹果','新鲜香蕉','新鲜橙子','腐坏苹果','腐坏香蕉','腐坏橙子']
const models=['三层 CNN','零样本 CLIP','CLIP + LoRA','LoRA 改进版','线性探针'],tags=['cnn','zero','lora','domain','probe']
const modes={clean:'原图',dim:'弱光',bright:'过亮',border:'加框',spots:'斑点',block:'遮挡'}
const {examples,summary,overlap}=experiment
// Keep the published study rows intact. Only the archive includes both LoRA variants and the probe.
const records=experiment.records.map(([file,label,cnn,zero,lora,probe],i)=>
 [file,label,cnn,zero,lora,experiment.domainPredictions[i],probe])
const pct=v=>(v*100).toFixed(2)+'%', top1=s=>s.indexOf(Math.max(...s)), pad=n=>String(n).padStart(4,'0')
const pics=n=>window.FRESH_IMAGES?.[n]||'/static/'+n+(/^h?10[0-9]{3}$/.test(String(n))?'.jpg':'.png')
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const group=(keys,fn)=>keys.map(fn).join('')
const active=v=>v?'on':''
const scenes=Object.keys(examples).map(Number).filter(n=>examples[n].url)
const catalogue=[2326,2296,31,1769,1222,426,807,1168,2322,...Object.keys(examples).map(Number).filter(n=>!examples[n].url&&![2326,2296,31,1769,1222,426,807,1168,2322].includes(n))]
const buttons=(list,key,val)=>group(list,(s,i)=>'<button data-'+key+'="'+i+'" class="'+active(i===val)+'">'+s+'</button>')
const table=(head,rows,cl='')=>'<div class="scroll"><table class="'+cl+'"><thead><tr>'+group(head,h=>'<th>'+h+'</th>')+'</tr></thead><tbody>'+group(rows,r=>'<tr>'+group(r,v=>'<td>'+v+'</td>')+'</tr>')+'</tbody></table></div>'
function csv(name,rows){
 const text=rows.map(r=>r.map(x=>'"'+String(x).replace(/^[\u0000-\u0020]*[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv'}));a.download='FreshLens-'+name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)
}
let timer
function notify(s,persist=false){clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false;if(busy&&$('uploadDetail'))$('uploadDetail').textContent=s;if(!persist)timer=setTimeout(()=>$('toast').hidden=true,3400)}
function modal(html){$('detail').innerHTML=html;$('modal').showModal()}
function about(){
 modal('<h2>如何使用鲜知</h2><h3>拍照、核对、入库</h3><p>支持苹果、香蕉和橙子。每张照片拍一种水果，尽量拍全。识别后核对品种、外观和数量，点击确认入库。</p><h3>取出和复查</h3><p>在库存中选择一批水果，可以取出、修改数量，或换张照片重新检查。「我的果篮」的出入记录子页面里可以撤销本次打开页面后的最近操作。</p><h3>查看识别结果</h3><p>页面会比较几个模型的结果。点开详细分数，可以查看各类别的得分；图片对照可以查看模型关注的位置。</p><h3>照片和测试</h3><p>『测试照片』页有 24 张实景照片和 60 张测试样图。点击照片进入独立详情页，只查看模型结果、热力图与扰动效果，不在详情页进行库存操作；自己上传的照片仍在识别结果对比页核对后入库。实拍照片测试使用 Sultana 和 FruitVision 数据，来源链接在测试页中。</p><h3>保存库存</h3><p>库存保存在当前浏览器。可以在「我的果篮」的出入记录中下载备份，再在其他设备恢复。'+(window.FRESH_STATIC?'当前页面用于查看样例。':window.freshPredict?'上传的照片在当前设备处理。':'上传的照片由当前网站的识别服务处理。')+'</p>')
}
const readStore=()=>{try{const value=JSON.parse(localStorage.getItem('fresh.v1'));return value?FreshStore.validate(value):{items:[],log:[],events:[]}}catch{setTimeout(()=>notify('库存数据无法读取，请使用备份恢复。原数据未删除。'),0);return {items:[],log:[],events:[]}}}
let stock=readStore(),current,variant='clean',view='raw',batch=[],serial=0,busy=false
let detailPhoto=null,detailVariant='clean',detailView='raw',detailIds=[],detailSerial=0
const sample=n=>({id:n,url:pics(n),name:examples[n].url?'实景 '+String(n-10000).padStart(2,'0'):'TEST / '+pad(n),scene:examples[n].url?examples[n]:null,label:examples[n].label,clean:{scores:examples[n].scores,heat:pics('h'+n)}})
const tips={clean:'',dim:'亮度 × 0.45',bright:'亮度 × 1.60',border:'四周各扩展 15%',spots:'三处褐色椭圆',block:'遮挡中央 16%'}
function selectItem(o){
 if(current?.id!=null)for(let k in modes)if(current[k]?.url)URL.revokeObjectURL(current[k].url)
 current=o;$('technical').open=false;show('clean')
}
function show(k){
 const out=current[k];if(!out)return
 variant=k
 $('serial').textContent=current.scene?'实景照片':current.id!=null?current.name:'上传照片'
 $('meta').textContent=current.scene?'品种　'+varieties[current.scene.fruit]:current.id!=null?'标注　'+labels[current.label]:'用户导入'
 $('filters').innerHTML=group(Object.keys(modes),key=>'<button data-filter="'+key+'" class="'+active(key===k)+'">'+modes[key]+'</button>')
 changeView(k==='clean'?'raw':'split')
 const pred=out.scores.map(top1),same=new Set(pred).size===1
 $('agreement').className=same?'':'warn';$('agreement').textContent=same?'四者一致':'预测有分歧'
 $('compare').innerHTML=scoreRows(out.scores,k==='clean'?null:current.clean.scores,current.scene||current)
 let errors=pred.map((v,i)=>v!==current.label?models[i]:null).filter(Boolean)
 const message=current.scene?'实景照片没有统一的外观标注。分歧反映模型给出了不同类别。':current.id!=null?(errors.length===4?'四个模型均与标注不符。':errors.length?errors.join('、')+' 与标注不符。':'四个模型均与标注相符。'):'无人工标注。请核对品种和外观后入库。'
 $('trace').innerHTML='<div class="readout">'+message+'<p>分数表示模型对各类别的判断。</p></div><details><summary>六类得分分布</summary>'+table(['类别',...models.slice(0,4)],labels.map((l,j)=>[l,...out.scores.map(a=>pct(a[j]))]))+'</details>'
 displayPrediction(k)

 document.querySelectorAll('[data-batch]').forEach(b=>b.classList.toggle('on',batch[+b.dataset.batch]===current))
}
function changeView(v){
 const o=current[variant],url=o.url||current.url,paired=v==='split',compare=paired&&variant!=='clean'
 if(!o.heat&&v==='heat')return
 view=v
 $('original').src=compare?current.url:url
 const overlay=$('overlay');overlay.hidden=v==='raw'
 if(!overlay.hidden)overlay.src=compare?url:o.heat
 $('cut').hidden=$('handle').hidden=!paired
 $('frame').style.setProperty('--cut',paired?$('cut').value+'%':'0%')
 $('hint').textContent=compare?'左为原图　/　右为'+tips[variant]:paired?'左为输入　/　右为 CNN 热力图':v==='heat'?'模型关注的位置':(tips[variant]||(current.scene?'':current.id!=null?'公开测试集':'导入样本'))
 document.querySelectorAll('[data-view]').forEach(b=>{
  b.classList.toggle('on',b.dataset.view===v)
  b.disabled=!o.heat&&(b.dataset.view==='heat'||(variant==='clean'&&b.dataset.view==='split'))
  if(b.dataset.view==='raw')b.textContent=variant==='clean'?'原图':'扰动图'
 })
}
$('cut').oninput=e=>$('frame').style.setProperty('--cut',e.target.value+'%')
$('detailCut').oninput=e=>$('detailFrame').style.setProperty('--cut',e.target.value+'%')
function disposeDetail(){
 if(!detailPhoto)return
 for(const k in modes)if(detailPhoto[k]?.url)URL.revokeObjectURL(detailPhoto[k].url)
}
function loadDetail(n){
 disposeDetail()
 detailSerial++
 detailPhoto=sample(n);detailVariant='clean';detailView='raw'
 const tech=$('detailTechnical');if(tech)tech.open=true
}
function openPhoto(n,fromList=false){
 n=+n;if(!examples[n])return false
 const full=()=>(examples[n].url?scenes:catalogue).slice()
 if(fromList){
  photoFromList=true;returnY=window.scrollY
  detailIds=photoIds.includes(n)?photoIds.slice():full()
 }else{
  photoFromList=false;returnY=0;detailIds=full()
 }
 loadDetail(n)
 if(location.hash==='#photo/'+n){if($('photo').hidden)navigate();else renderPhotoDetail()}
 else location.hash='photo/'+n
 return true
}
function showPhotoDetail(k){
 if(!detailPhoto||!detailPhoto[k])return
 detailVariant=k;detailView=k==='clean'?'raw':'split';renderPhotoDetail()
}
function renderPhotoDetail(){
 if(!detailPhoto)return
 const p=detailPhoto,o=p[detailVariant]||p.clean
 if(!o)return
 $('photoTitle').textContent=p.name
 $('photoSubhead').textContent=p.scene?p.scene.title+'　·　只读展示模型分析结果':'测试样图 · 标注 '+labels[p.label]+'　·　只读展示模型分析结果'
 $('detailSerial').textContent=p.scene?'实景照片':p.name
 $('detailMeta').textContent=p.scene?'品种　'+varieties[p.scene.fruit]:'标注　'+labels[p.label]
 $('detailFilters').innerHTML=group(Object.keys(modes),key=>'<button data-detail-filter="'+key+'" class="'+active(key===detailVariant)+'">'+modes[key]+'</button>')
 const scores=o.scores,pred=scores.map(top1),same=new Set(pred).size===1
 const agreement=$('detailAgreement');agreement.className=same?'':'warn';agreement.textContent=same?'四者一致':'预测有分歧'
 $('detailResultTitle').textContent='模型预测'
 $('detailCompare').innerHTML=scoreRows(scores,detailVariant==='clean'?null:p.clean.scores,p.scene||p)
 const errors=pred.map((v,i)=>v!==p.label?models[i]:null).filter(Boolean)
 const message=p.scene?(same?'实景照片没有统一的外观标注，模型给出了相同类别。':'实景照片没有统一的外观标注。分歧反映模型给出了不同类别。'):errors.length===4?'四个模型均与标注不符。':errors.length?errors.join('、')+' 与标注不符。':'四个模型均与标注相符。'
 $('detailReport').innerHTML='<p>'+message+(detailVariant==='clean'?'':' 当前为扰动结果。')+'</p>'
 if(p.scene){
  const x=examples[p.id]
  const link=(url,label)=>'<a class="under" href="'+escapeHTML(url)+'" target="_blank" rel="noopener noreferrer">'+escapeHTML(label)+' ↗</a>'
  $('detailCredit').innerHTML='<p>来源：Wikimedia Commons　·　题名《'+escapeHTML(x.title)+'》　·　作者 '+link(x.url,x.author)+'　·　许可 '+link(x.terms,x.license)+'</p>'
 }else $('detailCredit').replaceChildren()
 $('detailTrace').innerHTML='<div class="readout">'+message+'<p>分数表示模型对各类别的判断。</p></div>'+table(['类别',...models.slice(0,4)],labels.map((l,j)=>[l,...scores.map(a=>pct(a[j]))]))
 const idx=detailIds.indexOf(p.id),count=detailIds.length
 $('photoBrowse').hidden=idx<0
 $('photoBrowse').innerHTML=idx<0?'':'<button data-act="photoPrev">← 上一张</button><span>'+(idx+1)+' / '+count+'</span><button data-act="photoNext">下一张 →</button>'
 const hasHeat=!!o.heat
 if(detailView==='heat'&&!hasHeat)detailView='raw'
 if(detailView==='split'&&detailVariant==='clean'&&!hasHeat)detailView='raw'
 changeDetailView(detailView)
}
function changeDetailView(v){
 if(!detailPhoto)return
 const o=detailPhoto[detailVariant];if(!o)return
 const url=o.url||detailPhoto.url,paired=v==='split',compare=paired&&detailVariant!=='clean'
 if(!o.heat&&(v==='heat'||(detailVariant==='clean'&&v==='split')))return
 detailView=v
 $('detailOriginal').src=compare?detailPhoto.url:url
 const overlay=$('detailOverlay');overlay.hidden=v==='raw'
 if(!overlay.hidden)overlay.src=compare?url:o.heat
 $('detailCut').hidden=$('detailHandle').hidden=!paired
 $('detailFrame').style.setProperty('--cut',paired?$('detailCut').value+'%':'0%')
 $('detailHint').textContent=compare?'左为原图　/　右为'+tips[detailVariant]:paired?'左为输入　/　右为 CNN 热力图':v==='heat'?'模型关注的位置':(tips[detailVariant]||(detailPhoto.scene?'':detailPhoto.id!=null?'公开测试集':''))
 document.querySelectorAll('#detailModes [data-detail-view]').forEach(b=>{
  b.classList.toggle('on',b.dataset.detailView===v)
  b.disabled=!o.heat&&(b.dataset.detailView==='heat'||(detailVariant==='clean'&&b.dataset.detailView==='split'))
  if(b.dataset.detailView==='raw')b.textContent=detailVariant==='clean'?'原图':'扰动图'
 })
}
async function tweakDetail(k){
 const item=detailPhoto
 if(!item||!modes[k])return
 if(k==='clean'){showPhotoDetail('clean');return}
 if(item[k]?.url){showPhotoDetail(k);return}
 const stamp=++detailSerial
 try{
  notify('正在计算扰动结果…',true)
  const b=await alter(item.url,k)
  if(stamp!==detailSerial||detailPhoto!==item)return
  item[k]={scores:examples[item.id].variants[k],url:URL.createObjectURL(b)}
  showPhotoDetail(k)
 }catch(e){if(detailPhoto===item)notify(e.message||'无法生成扰动结果。');return}finally{if(stamp===detailSerial&&detailPhoto===item&&item[k])$('toast').hidden=true}
}
function detailExport(){
 if(!detailPhoto?.[detailVariant]?.scores)return
 exportScores([detailPhoto],detailVariant)
}
function detailZoom(){
 const o=detailPhoto?.[detailVariant];if(!o)return
 modal('<img class="zoom" alt="放大图" src="'+(detailView==='heat'?o.heat:o.url||detailPhoto.url)+'">')
}
function stepPhoto(delta){
 if(!detailPhoto||!detailIds.length)return
 const idx=detailIds.indexOf(detailPhoto.id);if(idx<0)return
 const next=detailIds[(idx+delta+detailIds.length)%detailIds.length]
 loadDetail(next)
 if(location.hash==='#photo/'+next)navigate();else location.hash='photo/'+next
}
function photoBack(){
 if(!photoFromList&&detailPhoto){
  const tab=examples[detailPhoto.id]?.url?'fruit':'test'
  if(shelf!==tab){shelf=tab;resetPhotos()}
 }
 if(location.hash==='#photos')navigate();else location.hash='photos'
}
async function predict(blob){
 if(window.freshPredict)return window.freshPredict(blob,s=>notify(s,true))
 const form=new FormData();form.append('file',blob,'image.png')
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),90000)
 let r
 try{r=await fetch('/predict?model=both',{method:'POST',body:form,signal:controller.signal})}
 catch(e){throw Error(e.name==='AbortError'?'识别等待超时，请重试。':'连接中断，请检查识别服务后重试。')}
 finally{clearTimeout(timeout)}
 if(!r.ok)throw Error((await r.json().catch(()=>null))?.detail||'推理未完成，请检查服务连接。')
 const result=await r.json()
 if(result.scores?.length!==4)throw Error('未收到四模型结果，请检查服务版本。')
 return result
}
async function tweak(k){
 const item=current,stamp=++serial
 if(item[k]){$('toast').hidden=true;return show(k)}
 try{
  notify('正在计算扰动结果…',true)
  const b=await alter(item.url,k)
  const data=item.id!=null?{scores:examples[item.id].variants[k]}:await predict(b)
  if(stamp!==serial)return
  if(current!==item){$('toast').hidden=true;return}
  item[k]={...data,url:URL.createObjectURL(b)};show(k)
 }catch(e){notify(e.message);return}finally{if(stamp===serial&&item[k])$('toast').hidden=true}
}
function batchView(){
 $('queue').hidden=batch.length<2
 $('queue').innerHTML='<div class="batchline"><h3>本次导入　'+batch.length+' 张</h3><button data-act="batchExport">下载批量结果 ↓</button></div><div class="batchscroll">'+group(batch,(o,i)=>'<button data-batch="'+i+'" class="'+active(o===current)+'"><img src="'+o.url+'" alt=""><span>'+escapeHTML(o.name)+'</span><small>'+labels[top1(o.clean.scores[3])]+'</small></button>')+'</div>'
}
async function upload(files,append=false){
 if(busy||!files.length||window.FRESH_STATIC)return
 if(files.length>12)return notify('每批最多 12 张。')
 const added=[],failed=[];lastFailedFiles=[]
 clearTimeout(progressTimer)
 busy=$('upload').disabled=true
 document.querySelectorAll('[data-act="upload"]').forEach(b=>b.disabled=true)
 $('uploadProgress').hidden=false;$('retryUpload').hidden=true
 $('dismissUpload').hidden=true
 $('uploadTitle').textContent='正在识别 '+files.length+' 张照片'
 $('uploadMeter').max=files.length;$('uploadMeter').value=0
 try{
  for(const f of files){
   notify('分析中　'+(added.length+failed.length+1)+' / '+files.length,true)
   let url
   try{
    if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>12*1024*1024)throw Error('仅支持 12 MB 内的 JPG、PNG、WebP。')
    const im=new Image();url=im.src=URL.createObjectURL(f)
    try{await im.decode()}catch{throw Error('图片无法读取，请重新选择有效的 JPG、PNG 或 WebP。')}
    if(im.naturalWidth*im.naturalHeight>25000000)throw Error('图片超过 2500 万像素。')
    if(Math.max(im.naturalWidth,im.naturalHeight)>960){
     const scale=960/Math.max(im.naturalWidth,im.naturalHeight)
     const c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*scale);c.height=Math.round(im.naturalHeight*scale)
     c.getContext('2d').drawImage(im,0,0,c.width,c.height)
     URL.revokeObjectURL(url);url=URL.createObjectURL(await new Promise(r=>c.toBlob(r,'image/png')))
    }
    const clean=await predict(Math.max(im.naturalWidth,im.naturalHeight)>960?await(await fetch(url)).blob():f)
    added.push({name:f.name,url,clean})
   }catch(e){if(url)URL.revokeObjectURL(url);failed.push(f.name+'：'+e.message);lastFailedFiles.push(f)}
   $('uploadMeter').value=added.length+failed.length
  }
  if(added.length){
   if(!append)for(const o of batch){URL.revokeObjectURL(o.url);for(const k in modes)if(o[k]?.url)URL.revokeObjectURL(o[k].url)}
   batch=append?[...batch,...added]:added;selectItem(added[0]);batchView();goScan()
  }
  if(failed.length)notify(failed.length+' 张失败。'+failed[0]);else $('toast').hidden=true
  $('uploadTitle').textContent='识别完成：'+added.length+' 张成功'+(failed.length?'，'+failed.length+' 张失败':'')
  $('uploadDetail').textContent=failed[0]||'请核对品种、外观与数量，确认后才会写入库存。'
  $('retryUpload').hidden=!failed.length
  $('dismissUpload').hidden=false
  if(failed.length)$('uploadProgress').scrollIntoView({block:'start'})
  else progressTimer=setTimeout(()=>{if(!busy)$('uploadProgress').hidden=true},8000)
 }finally{busy=$('upload').disabled=false;document.querySelectorAll('[data-act="upload"]').forEach(b=>b.disabled=false)}
}
let lastFailedFiles=[]
let progressTimer
$('file').onchange=e=>{upload([...e.target.files]);e.target.value=''}
for(const host of ['drop','hero'])for(const key of ['dragover','dragleave','drop'])$(host).addEventListener(key,e=>{
 e.preventDefault();if(window.FRESH_STATIC)return
 $(host).classList.toggle('over',key==='dragover')
 if(key==='drop'){if(host==='hero')target=null;upload([...e.dataTransfer.files])}
})
function exportScores(items,k){
 csv('scores',[['样本','标注','条件','模型','预测',...labels],...items.flatMap(o=>o[k].scores.map((s,i)=>[o.name,labels[o.label]||'',modes[k],models[i],labels[top1(s)],...s]))])
}

let model=2,normalized=false,stressMetric='macro',page=0,filtered=[],scope={truth:'',pred:'',q:'',kind:''}
const intro=(title,desc,extra='')=>'<div class="intro"><div><h1>'+title+'</h1><p>'+desc+'</p></div>'+extra+'</div>'
function opts(titles,selected){return group(titles,(l,i)=>'<option value="'+i+'" '+(String(i)===String(selected)?'selected':'')+'>'+l+'</option>')}
function archive(){
 $('archive').innerHTML=intro('预测档案','按模型筛查测试集中的漏报与误报。带下划线的样本编号可打开图像和分数。','<button data-act="archiveExport" class="light">导出筛选结果 ↓</button>')+
 '<div class="scope"><label>参考模型<select id="which">'+opts(models,model)+'</select></label><label>标签<select id="truth"><option value="">全部类别</option>'+opts(labels,scope.truth)+'</select></label><label>预测<select id="pred"><option value="">全部类别</option>'+opts(labels,scope.pred)+'</select></label><label>筛选<select id="kind"><option value="">全部记录</option>'+opts(['六分类错判','腐坏漏报','正常误报','模型分歧','有预览图'],scope.kind)+'</select></label><label>检索<input type="search" id="q" value="'+escapeHTML(scope.q)+'" placeholder="样本编号 / 文件名"></label><button data-act="reset">重置</button></div><div id="recordList"></div>'
 for(let key of ['truth','pred','kind','q','which'])$(key).oninput=()=>{page=0;if(key==='which')model=+$('which').value;else scope[key]=$(key).value;renderList()}
 renderList()
}
function renderList(){
 const q=scope.q.toLowerCase().trim()
 filtered=records.map((r,i)=>i).filter(i=>{
  let row=records[i],t=row[1],z=row[2+model],cat=[z!==t,z<3&&t>=3,z>=3&&t<3,new Set(row.slice(2)).size>1,!!examples[i]]
  return (scope.truth===''||t===+scope.truth)&&(scope.pred===''||z===+scope.pred)&&(scope.kind===''||cat[+scope.kind])&&(!q||pad(i).includes(q)||row[0].toLowerCase().includes(q))
 })
 const n=12,max=Math.max(1,Math.ceil(filtered.length/n))
 $('recordList').innerHTML='<div class="pages"><p>'+filtered.length.toLocaleString('en')+' 条匹配结果</p><div class="pickers"><button data-page="-1" aria-label="上一页" '+(page===0?'disabled':'')+'>←</button><span>'+(page+1)+' / '+max+'</span><button aria-label="下一页" data-page="1" '+(page+1>=max?'disabled':'')+'>→</button></div></div>'+
 table(['编号','标注',...models,'文件名'],filtered.slice(n*page,n*page+n).map(i=>{
  let r=records[i]
  return [examples[i]?'<button class="under" data-sample="'+i+'">'+pad(i)+' ↗</button>':pad(i),labels[r[1]],...r.slice(2).map(z=>'<span class="'+(z!==r[1]?'warn':'')+'">'+labels[z]+'</span>'),'<small title="'+escapeHTML(r[0])+'">'+escapeHTML(r[0].split('/').pop())+'</small>']
 }), 'filetable')
}

const varieties=['苹果','香蕉','橙子'],photos=[31,426,807,1222,1769,2296],locations=['果盘','冰箱','餐桌','其他']
const day=d=>new Date(d.valueOf()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
const dateString=(ago=0)=>day(new Date(Date.now()-ago*86400000))
const review=o=>o.id>=3||o.flag||!!(o.due&&o.due<=dateString())
const sum=rows=>rows.reduce((s,o)=>s+o.n,0)
const nameOf=o=>varieties[o.id%3]
const stateOf=o=>o.id>=3?'外观异常':o.flag?'待复查':o.due&&o.due<=dateString()?'复查日已到':'外观正常'
const thumbnail=o=>o.scene&&examples[o.scene]?.url?pics(o.scene):/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(o.src)?o.src:pics(photos[o.id])
const online=!window.FRESH_STATIC
let demo=false,scopeBy='fruit',slice=null,onlyReview=false,oldest=false,undo=[],target=null,action='add',storeBase=''
function clearBatch(){
 if(batch.includes(current)){
  current=null;variant='clean';$('selection').replaceChildren()
 }
 for(const file of batch){URL.revokeObjectURL(file.url);for(const k in modes)if(file[k]?.url)URL.revokeObjectURL(file[k].url)}
 batch=[];batchView()
}
function switchDemo(){
 if(busy)return notify('请等待照片处理完成。')
 if(!demo){
  stock=sampleWeek()
 }else stock=readStore()
 clearBatch();demo=!demo;undo=[];clearFilter();historyView();goHome()
}
function clearFilter(){slice=null;onlyReview=false;scopeBy='fruit'}
function totalText(n){return n?'<b>'+n+'</b> 件':'暂无库存'}
function save(next,event,delta=0){
 const when=new Date()
 next.log.unshift(when.toLocaleString('zh-CN')+'　'+event);next.log=next.log.slice(0,100)
 next.events=[{day:day(when),delta},...(next.events||[])].slice(0,100)
 if(!persist(next))return false
 undo.unshift(stock);undo=undo.slice(0,12);stock=next
 if(!$('scan').hidden&&batch.includes(current)){current.saved=true;batchView()}
 clearFilter();basket();historyView();target=null
 if($('modal').open)$('modal').close()
 goHome();notify(event+'　已更新');return true
}
function persist(next){
 if(demo)return true
 try{localStorage.setItem('fresh.v1',JSON.stringify(next));return true}
 catch{notify('未能保存。请检查浏览器的存储空间或权限。');return false}
}
function revert(){
 const previous=undo[0]
 if(!previous||!persist(previous))return
 undo.shift();stock=previous;clearFilter();basket();historyView();notify('已撤销最近一次变更')
}
window.addEventListener('storage',e=>{if(!demo&&e.key==='fresh.v1'){
 stock=readStore();undo=[];clearFilter();if($('modal').open)$('modal').close()
 basket();historyView();location.hash='home';notify('另一页面更新了库存，请重新核对。')
}})
function basket(){
 const all=stock.items,counts=sum(all),flagged=sum(all.filter(review))
 const next=batch.find(o=>!o.saved)
 $('continueBatch')?.remove()
 if(batch.length>1&&next)$('hero').insertAdjacentHTML('afterend','<div id="continueBatch" class="batchline"><b>本批还有 '+batch.filter(o=>!o.saved).length+' 张照片未核对</b><div class="actions"><button data-act="discard">结束本批</button><button class="solid" data-act="resume">继续核对 ↗</button></div></div>')
 $('homebrief').innerHTML=counts?'已登记 '+all.length+' 批，共 '+counts+' 件。'+(flagged?'<button class="under" data-act="goReview">'+flagged+' 件待复查</button>':''):'确认入库后，按批次记录数量和外观。'
 $('demoInfo').hidden=!demo;$('demo').textContent=demo?'退出示例果篮':'体验示例果篮 ↗'
 $('overview').innerHTML='<div class="headrow"><h2>库存分布</h2><div class="switcher"><button class="'+active(scopeBy==='fruit')+'" data-group="fruit">品种</button><button class="'+active(scopeBy==='place')+'" data-group="place">位置</button></div></div><div id="distribution"></div>'
 const names=scopeBy==='fruit'?varieties:[...new Set(all.map(o=>o.place||'未注明'))]
 if(!names.length)names.push(...locations.slice(0,3))
 const colors=scopeBy==='fruit'?['#d54a37','#eac04a','#ef8c25']:['#29624c','#7ca159','#b8924d','#7a8375','#51a899']
 const sizes=names.map(k=>sum(all.filter(o=>(scopeBy==='fruit'?nameOf(o):(o.place||'未注明'))===k)))
 const total=counts||1;let cursor=0
 $('distribution').innerHTML='<div class="pie"><svg viewBox="0 0 220 220" role="img" aria-label="库存占比"><circle fill="none" stroke="#e5e3d9" stroke-width="28" r="91" cx="110" cy="110"/>'+
 group(sizes,(size,i)=>{
  const angle=360*cursor/total,width=100*size/total;cursor+=size
  return size?'<circle data-slice="'+i+'" stroke="'+colors[i%colors.length]+'" fill="none" stroke-width="'+(slice===names[i]?34:28)+'" r="91" cx="110" cy="110" transform="rotate('+(angle-90)+' 110 110)" pathLength="100" stroke-dasharray="'+(width-(size===total?0:Math.min(.55,width*.15)))+' 100" opacity="'+(slice===null||slice===names[i]?1:.28)+'"/>':''
 })+'</svg><button data-act="all" aria-label="显示全部"><strong>'+(slice===null?counts:sizes[names.indexOf(slice)]||0)+'</strong><span>'+escapeHTML(slice??'总计')+' · 件</span></button></div>'+
 '<div class="legend">'+group(sizes,(v,i)=>'<button data-slice="'+i+'" class="'+active(slice===names[i])+'" title="'+escapeHTML(names[i])+'"><i style="background:'+colors[i%colors.length]+'"></i><span>'+escapeHTML(names[i])+'</span><b>'+v+' 件</b><small>'+Math.round(v/total*100)+'%</small></button>')+'</div>'
 $('distribution').querySelectorAll('[data-slice]').forEach(b=>b.onclick=()=>{slice=slice===names[+b.dataset.slice]?null:names[+b.dataset.slice];onlyReview=false;basket()})
 let rows=all.map((o,i)=>[o,i]).filter(([o])=>!onlyReview||review(o)).filter(([o])=>!slice||(scopeBy==='fruit'?nameOf(o):(o.place||'未注明'))===slice)
 if(oldest)rows.reverse()
 const list=group(rows,([o,i])=>'<div class="item"><button data-edit="'+i+'" class="lot"><img src="'+thumbnail(o)+'" alt=""><span><b>'+nameOf(o)+'　'+o.n+' 件</b><small>'+escapeHTML(o.place||'未注明')+'　'+escapeHTML(o.date)+'</small></span></button><span class="'+(review(o)?'flag':'ok')+'">'+stateOf(o)+'</span><button class="quiet" data-edit="'+i+'">复查</button><button class="quiet" data-out="'+i+'">取出</button></div>')
 $('inventory').innerHTML='<div class="headrow"><h2>库存明细</h2><div class="switcher"><button data-act="all" class="'+active(!slice&&!onlyReview)+'">全部 '+all.length+' 批</button><button data-act="review" class="'+active(onlyReview)+'">待复查 '+all.filter(review).length+' 批</button></div></div>'+
 (slice?'<button class="dismiss" data-act="all">'+escapeHTML(slice)+'　×</button>':'')+
 (list||(!all.length?'<div class="empty"><p>还没有确认入库的记录。可拍照或选图，或手动添加。</p><div>'+group(varieties,(n,i)=>'<button data-add="'+i+'"><img alt="" src="'+pics(photos[i])+'">'+n+' ＋</button>')+'</div></div>':'<p class="nothing">此筛选下暂无批次。</p>'))+
 (all.length?'<div class="footrow"><button data-act="sort">'+(oldest?'按最早入库 ↑':'按最近入库 ↓')+'</button><button data-act="undo" '+(undo.length?'':'disabled')+'>撤销上一步</button><a href="#history">查看记录 ↗</a></div>':'')

}
function historyView(){
 const days=Array.from({length:7},(_,i)=>dateString(6-i)),series=days.map(d=>{const ev=(stock.events||[]).filter(r=>r.day===d);return [1,-1].map(t=>ev.reduce((s,r)=>s+Math.max(t*r.delta,0),0))})
 const limit=Math.max(1,...series.flat())
 $('history').innerHTML=intro('出入记录',demo?'当前为示例果篮，退出后恢复个人记录。':'本浏览器最近 100 次变更。建议定期备份，换设备时可恢复。','<div class="actions"><button class="light" data-act="undo" '+(undo.length?'':'disabled')+'>撤销上一步</button><button class="light" data-act="backup">备份 JSON</button><button class="light" data-act="restore">恢复备份</button><button class="solid" data-act="stockExport">导出库存</button></div>')+
 '<div class="historyPanel"><div><div class="headrow"><h2>近七天数量变化</h2><span>件</span></div><div class="flow">'+group(days,(d,i)=>'<div><div>'+group(series[i],(v,j)=>'<span class="p'+j+'" style="height:'+Math.max(1,v/limit*100)+'%"><b>'+v+'</b></span>')+'</div><small>'+d.slice(5).replace('-','/')+'</small></div>')+'</div><div class="flowkey"><i></i>入库<i></i>取出</div><p>按确认数量的增减统计。演示期初库存、仅修改外观和旧版记录不计入增减量。</p></div><div><div class="headrow"><h2>变更明细</h2><button class="under" data-act="logExport">导出明细 ↓</button></div>'+
 (group(stock.log,v=>'<div class="event">'+escapeHTML(v)+'</div>')||'<p class="nothing">暂无变更记录。</p>')+'</div></div>'
}
function displayPrediction(k){
 const r=current[k].scores[3],p=top1(r)
 $('resultTitle').textContent='模型预测'
 const note=current.scene?(current.scene.fruit!==p%3?'图中为'+varieties[current.scene.fruit]+'，LoRA 改进版可能认错了品种。请核对。':'已知品种为'+varieties[current.scene.fruit]+'，外观需自行核对。'):current.id!=null?'测试标注为'+labels[current.label]+'。':'上传图像没有预设标签。'
 $('report').innerHTML='<p>'+note+(k==='clean'?' 表单采用 LoRA 改进版预测，请核对品种和外观后再确认。':' 当前为扰动结果。')+'</p>'
 if(k!=='clean'){
  $('selection').innerHTML='<button class="solid" data-filter="clean">返回原图并核对</button>';return
 }
 action=target!==null?'review':'add'
 $('selection').innerHTML='<div class="operation">'+buttons(['入库','取出','复查'],'operation',['add','out','review'].indexOf(action))+'</div><div id="formPane"></div>'
 formPane()
}
function formPane(){
 let p=top1(current.clean.scores[3]),host=$('formPane')
 $('selection').querySelectorAll('[data-operation]').forEach((b,i)=>{b.classList.toggle('on',['add','out','review'][i]===action);b.disabled=i>0&&!stock.items.length})
 if(action==='add'){renderFields(host,{id:p,n:1,place:'果盘'},null,current);return}
 const suggested=stock.items.findIndex(o=>o.id%3===p%3)
 if(target===null||!stock.items[target])target=Math.max(0,suggested)
 host.innerHTML='<label>选择库存批次<select id="sourceLot">'+opts(stock.items.map(o=>escapeHTML(nameOf(o)+' · '+o.n+' 件 · '+(o.place||'未注明')+' · '+o.date)),target)+'</select></label><div id="lotForm"></div>'
 $('sourceLot').onchange=()=>{target=+$('sourceLot').value;formPane()}
 const existing=stock.items[target]
 if(existing.id%3!==p%3)$('lotForm').insertAdjacentHTML('beforebegin','<p class="warn">所选批次品种与识别结果不同，请核对。</p>')
 if(action==='out')outFields($('lotForm'),target)
 else renderFields($('lotForm'),{...existing,id:p%3===existing.id%3?p:existing.id,flag:false,due:''},target,current)
}
const amount=(n,max=999)=>'<div class="quantity"><button type="button" data-step="-1" aria-label="减少数量">−</button><input type="number" id="qty" required min="1" max="'+max+'" value="'+n+'"><button type="button" data-step="1" aria-label="增加数量">＋</button></div>'
function renderFields(host,o,index,item){
 const update=index!==null,origin=stock
 host.innerHTML='<form id="add"><div class="formline"><label>品种<select id="kindFruit">'+opts(varieties,o.id%3)+'</select></label><label>外观<select id="condition">'+opts(['外观正常','有明显异常','暂不确定'],o.id>=3?1:o.flag?2:0)+'</select></label></div><div class="formline"><div><label for="qty">数量（件）</label>'+amount(o.n)+'</div><label>存放位置<input type="text" id="place" list="places" maxlength="40" value="'+escapeHTML(o.place||'')+'" placeholder="例如冰箱"><datalist id="places">'+group(locations,k=>'<option value="'+k+'">')+'</datalist></label></div><label class="due">下次复查（可选）<input type="date" id="due" value="'+escapeHTML(o.due||'')+'"></label><button class="solid" id="confirm">'+(update?'保存复查记录':'确认入库')+'</button></form>'
 $('add').onsubmit=async e=>{
  e.preventDefault()
  if(origin!==stock)return notify('库存已变更，请重试。')
  $('confirm').disabled=true
  const c=+$('condition').value,id=+$('kindFruit').value+(c===1?3:0),n=+$('qty').value
  const record={...o,id,n,flag:c===2,place:$('place').value.trim(),due:$('due').value,date:update?o.date:dateString(),checked:dateString()}
  if(item){
   const im=new Image();im.src=item.url;await im.decode()
   const canvas=document.createElement('canvas'),k=160/Math.max(im.width,im.height);canvas.width=Math.max(1,im.width*k);canvas.height=Math.max(1,im.height*k)
   canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height)
   delete record.scene;record.photoId=item.id??null;record.scores=item.clean.scores;record.src=canvas.toDataURL('image/jpeg',.82);record.pred=top1(item.clean.scores[3]);record.name=item.name
  }
  if(origin!==stock)return
  const next=structuredClone(stock)
  if(update)next.items[index]=record;else next.items.unshift(record)
  const event=(update?'复查 ':'入库 ')+nameOf(record)+' '+(update&&o.n!==n?o.n+' → ':'')+n+' 件 · '+stateOf(record)
  if(!save(next,event,n-(update?o.n:0))){$('confirm').disabled=false;if($('modal').open)$('modal').close()}
 }
}
function manage(i){
 const o=i===null?{id:0,n:1,place:'果盘'}:stock.items[i]
 modal('<h2>'+(i===null?'手动入库':'复查库存')+'</h2>'+(i===null?'':'<div class="inspect"><img src="'+thumbnail(o)+'" alt=""><div><h3>'+nameOf(o)+' · '+o.n+' 件</h3><p>入库 '+escapeHTML(o.date)+'<br>上次核对 '+escapeHTML(o.checked||o.date)+'</p></div></div><button class="under" data-review="'+i+'">用新照片复查 ↗</button>')+'<div id="manual"></div>')
 const ref=o.scene||o.photoId
 const scores=o.scores||examples[ref]?.scores
 if(scores)$('manual').insertAdjacentHTML('beforebegin','<div class="reviewScores">'+scoreRows(scores)+'</div>')
 renderFields($('manual'),o,i,null)
}
function outFields(host,i){
 const o=stock.items[i],origin=stock
 host.innerHTML='<form id="take"><div class="formline"><div><label for="qty">取出数量</label>'+amount(1,o.n)+'</div><div><button type="button" class="under" id="takeAll">全部取出</button><p id="leftCount"></p></div></div><button class="solid" id="confirm">确认取出</button></form>'
 $('qty').oninput=()=>$('leftCount').textContent='本批次将剩余 '+Math.max(0,o.n-+$('qty').value)+' 件'
 $('takeAll').onclick=()=>{$('qty').value=o.n;$('qty').oninput()};$('qty').oninput()
 $('take').onsubmit=e=>{
  e.preventDefault();if(stock!==origin)return notify('库存已变更，请重试。')
  const n=+$('qty').value,next=structuredClone(stock)
  next.items[i].n-=n;if(!next.items[i].n)next.items.splice(i,1)
  save(next,'取出 '+nameOf(o)+' '+n+' 件 · 剩余 '+(o.n-n)+' 件',-n)
 }
}
function take(i){
 const o=stock.items[i]
 modal('<h2>取出水果</h2><div class="inspect"><img src="'+thumbnail(o)+'" alt=""><div><h3>'+nameOf(o)+' · '+o.n+' 件</h3><p>'+escapeHTML(o.place||'未注明')+'　'+stateOf(o)+'</p></div></div><div id="takeForm"></div>')
 outFields($('takeForm'),i)
}
function goScan(){
 if($('modal').open)$('modal').close()
 $('toast').hidden=true
 if(location.hash==='#scan')navigate();else location.hash='scan'
}
function requestImage(){
 if(!online){notify('离线示例仅提供测试照片浏览。');goPhotos('fruit');return}
 modal('<h2>添加照片</h2><p>拍苹果、香蕉或橙子。每张图只拍一个品种，最多同时选 12 张，单张不超过 12 MB。</p><div class="actions"><button class="solid" data-act="snap">打开相机</button><button class="light" data-act="choose">选择照片</button></div><p>'+(window.freshPredict?'浏览器本地识别。第一次使用需下载模型，可能要等一会儿。':'使用当前站点的推理服务识别。')+'</p>')
}
let feed
function closeFeed(){feed?.getTracks().forEach(track=>track.stop());feed=null}
$('modal').addEventListener('close',()=>{closeFeed();if(!$('modal').open)$('detail').replaceChildren()})
async function snap(){
 if(!navigator.mediaDevices?.getUserMedia||/Android|iPhone|iPad/.test(navigator.userAgent)){$('modal').close();$('camera').click();return}
 $('detail').innerHTML='<h2>拍照</h2><video id="live" muted playsinline autoplay></video><p>请允许浏览器使用相机。</p><div class="actions"><button class="solid" id="shutter" disabled>拍下照片</button><button class="light" data-act="choose">改选文件</button></div>'
 const vid=$('live')
 try{
  let stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false})
  if(!$('modal').open||$('live')!==vid){stream.getTracks().forEach(t=>t.stop());return}
  feed=stream;vid.srcObject=feed;await vid.play()
  if(!$('modal').open||$('live')!==vid)return
  $('shutter').disabled=false;vid.nextSibling.textContent='让水果完整入镜。'
  $('shutter').onclick=()=>{
   const c=document.createElement('canvas');c.width=vid.videoWidth;c.height=vid.videoHeight;c.getContext('2d').drawImage(vid,0,0)
   $('modal').close()
   c.toBlob(b=>upload([new File([b],'相机照片.jpg',{type:'image/jpeg'})]),'image/jpeg',.95)
  }
 }catch{if($('live')===vid)vid.nextSibling.textContent='无法打开相机，请检查权限，或直接选择照片。'}
}
$('camera').onchange=$('file').onchange
window.inspectSample=n=>{target=null;openPhoto(+n)}
window.openArchive=({model:m=2,truth='',pred=''})=>{
 model=typeof m==='string'?tags.indexOf(m):m;scope={truth:String(truth),pred:String(pred),q:'',kind:''};page=0;location.hash='archive'
}
const actions={
 retryUpload:()=>upload([...lastFailedFiles],true),
 dismissUpload:()=>{$('uploadProgress').hidden=true;clearTimeout(progressTimer)},
 credits:showCredits,resetPhotos:()=>{resetPhotos();showGallery()},
 resume:()=>{let n=batch.find(o=>!o.saved);if(n){target=null;selectItem(n);batchView();goScan()}},
 discard:()=>{
  modal('<h2>结束这批识别？</h2><p>尚未核对的临时照片将被移除，已经确认的库存不会改变。</p><div class="actions"><button class="light" data-act="close">取消</button><button class="solid" id="discardConfirm">结束本批</button></div>')
  $('discardConfirm').onclick=()=>{$('modal').close();clearBatch();basket()}
 },
 about,close:()=>$('modal').close(),upload:()=>{if(!$('home').hidden)target=null;requestImage()},
 choose:()=>{$('modal').close();$('file').click()},snap,back:()=>{location.hash='home'},
 photoBack,photoPrev:()=>stepPhoto(-1),photoNext:()=>stepPhoto(1),
 detailZoom,detailExport,
 manual:()=>manage(null),demo:switchDemo,
 all:()=>{slice=null;onlyReview=false;basket()},review:()=>{onlyReview=true;slice=null;basket()},
 goReview:()=>{actions.review();$('inventory').scrollIntoView({block:'center',behavior:'smooth'})},
 sort:()=>{oldest=!oldest;basket()},undo:revert,
 zoom:()=>modal('<img class="zoom" alt="放大图" src="'+(view==='heat'?current[variant].heat:current[variant].url||current.url)+'">'),
 export:()=>exportScores([current],variant),batchExport:()=>exportScores(batch,'clean'),
 reset:()=>{scope={truth:'',pred:'',kind:'',q:''};page=0;archive()},
 stockExport:()=>csv('stock',[['日期','来源','预测','人工确认品种','外观','数量','位置','复查日'],...stock.items.map(x=>[x.date,x.name||'手动',labels[x.pred]||'',nameOf(x),stateOf(x),x.n,x.place||'',x.due||''])]),
 logExport:()=>csv('history',[['变更记录'],...stock.log.map(x=>[x])]),
 archiveExport:()=>csv('predictions',[['编号','文件名','标注',...models],...filtered.map(i=>[pad(i),records[i][0],...records[i].slice(1).map(x=>labels[x])])])
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||b.closest('#lab'))return
 const d=b.dataset
 if(d.act)actions[d.act]?.()
 if(d.homeTab)goHomeTab(d.homeTab)
 if(d.shelf)goPhotos(d.shelf)
 if(d.galleryError!=null){mistake=mistake===+d.galleryError?-1:+d.galleryError;showGallery()}
 if(d.galleryFruit!=null){selectedFruit=+d.galleryFruit;showGallery()}
 if(d.galleryMatch!=null){selectedMatch=+d.galleryMatch;showGallery()}
 if(d.sample){
  if(!b.closest('#modal'))target=null
  openPhoto(+d.sample,!!b.closest('#gallery'))
 }
 if(d.batch){selectItem(batch[+d.batch]);$('drop').scrollIntoView({behavior:'smooth',block:'start'})}
 if(d.view)changeView(d.view)
 if(d.detailView)changeDetailView(d.detailView)
 if(d.filter){tweak(d.filter);$('drop').scrollIntoView({behavior:'smooth',block:'start'})}
 if(d.detailFilter)tweakDetail(d.detailFilter)
 if(d.page){page+=+d.page;renderList()}
 if(d.group){scopeBy=d.group;slice=null;onlyReview=false;basket()}
 if(d.operation){action=['add','out','review'][+d.operation];formPane()}
 if(d.edit)manage(+d.edit)
 if(d.out)take(+d.out)
 if(d.review){target=+d.review;requestImage()}
 if(d.add){manage(null);$('kindFruit').value=d.add}
 if(d.step){if(+d.step===1)$('qty').stepUp();else $('qty').stepDown();$('qty').dispatchEvent(new Event('input'))}
})
function renderHome(){
 document.querySelectorAll('#homeViews button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.homeTab===homeTab)))
 $('homeStock').hidden=homeTab!=='stock'
 $('history').hidden=homeTab!=='history'
 if(homeTab==='history')historyView()
 else basket()
}
function navigate(){
 const id=location.hash.slice(1),match=/^photo\/(\d+)$/.exec(id)
 if(id==='photo'||(id.startsWith('photo/')&&!match)){location.hash='photos';return}
 const route=id==='photos'||id==='test'?'photos':match?'photo':['scan','archive','lab'].includes(id)?id:'home'
 homeTab=id==='history'?'history':'stock'
 const fromPhoto=!$('photo').hidden
 if(route==='photo'&&!examples[+match[1]]){location.hash='photos';return}
 if(route==='scan'&&!current){location.hash='home';return}
 if(route==='photos'&&id==='test'){
  if(shelf!=='test')resetPhotos()
  shelf='test'
 }
 document.querySelectorAll('main').forEach(m=>m.hidden=m.id!==route)
 const navRoute=route==='photo'?'photos':route==='scan'?'home':route
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('on',a.hash==='#'+navRoute))
 if(route!=='scan')$('selection').replaceChildren();else if(!$('selection').children.length)show('clean')
 if(route==='home'){target=null;renderHome()}
 if(route==='photos')renderPhotos()
 if(route==='photo'){
  const n=+match[1]
  if(!detailPhoto||detailPhoto.id!==n){
   if(!fromPhoto||!detailIds.includes(n)){
    detailIds=(examples[n].url?scenes:catalogue).slice();photoFromList=false;returnY=0
   }
   loadDetail(n)
  }
  renderPhotoDetail()
 }
 if(route==='lab')window.showStudy?.()
 if(route==='archive')archive()
 if(route!=='scan'&&!busy&&!lastFailedFiles.length)$('uploadProgress').hidden=true
 if(route==='scan')$('subhead').textContent=(demo?'示例果篮。':'')+'查看识别结果，核对后即可记录库存。'
 const y=route==='photos'&&photoFromList?returnY:0
 if(route!=='photo'){photoFromList=false;returnY=0}
 if(route!=='photo'&&fromPhoto){disposeDetail();detailPhoto=null;detailSerial++}
 window.scrollTo(0,y);requestAnimationFrame(()=>window.scrollTo(0,y))
}
// The example basket is reconstructed from a seven-day ledger in memory.
function sampleWeek(){
 const lots=[
  [10004,0,'冰箱'],[10008,1,'果盘'],[10003,2,'储物柜'],[10019,3,'阳台'],
  [10002,1,'餐桌'],[10006,5,'果盘'],[10001,0,'储物柜'],[10018,2,'冰箱']
 ]
 const steps=[
  [6,0,6],[6,1,5],[5,1,-2],[5,2,6],[4,0,-2],[4,3,1],[4,2,-1],
  [3,4,4],[3,1,-2],[2,5,1],[2,2,-2],[2,4,-1],[1,6,5],[1,0,-1],[1,4,-1],
  [0,7,3],[0,6,-1],[0,2,-1]
 ]
 const rows=[],events=[],log=[]
 for(const [ago,i,delta] of steps){
  const [scene,id,place]=lots[i],date=dateString(ago)
  const row=rows[i]??={id,place,scene,name:examples[scene].title,date,n:0,flag:i===4,due:i===1?dateString():''}
  row.n+=delta
  events.unshift({day:date,delta})
  log.unshift(date+'　'+(delta>0?'入库 ':'取出 ')+nameOf(row)+' '+Math.abs(delta)+' 件 · '+place+' · 本批剩余 '+row.n+' 件')
 }
 return {items:rows.reverse(),events,log}
}
// Preset photographs are available on first visit. Only confirmed lots affect stock.
let shelf='fruit',selectedFruit=-1,selectedMatch=0,mistake=-1,homeTab='stock'
let photoIds=[],returnY=0,photoFromList=false
function goHome(){
 homeTab='stock'
 if(location.hash==='#home')navigate()
 else location.hash='home'
}
function goHomeTab(tab){
 homeTab=tab==='history'?'history':'stock'
 const hash=homeTab==='history'?'history':'home'
 if(location.hash==='#'+hash){if(!$('home').hidden)renderHome();else navigate()}
 else location.hash=hash
}
function goPhotos(tab='fruit'){
 const next=tab==='test'?'test':'fruit'
 if(shelf!==next)resetPhotos()
 shelf=next;photoFromList=false;returnY=0
 if(location.hash==='#photos'){if(!$('photos').hidden)renderPhotos();else navigate()}
 else location.hash='photos'
}
function resetPhotos(){selectedFruit=-1;selectedMatch=0;mistake=-1}
function renderPhotos(){
 document.querySelectorAll('#views button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.shelf===shelf))
 showGallery()
}
const namesShort=models.slice(0,4)
function scoreRows(scores,origin=null,reference=null){
 return group(scores,(_,i)=>{
  const p=top1(scores[i]),v=scores[i][p]
  const diff=origin?v-origin[i][p]:0
  const wrong=reference&&(reference.fruit!=null?reference.fruit!==p%3:reference.label!=null&&reference.label!==p)
  return '<span class="modelRow m'+i+'"><span>'+namesShort[i]+'</span><b'+(wrong?' class="miss"':'')+'>'+labels[p]+'</b><strong>'+pct(v)+'</strong>'+
   '<span class="scoreLine"><i style="width:'+pct(v)+'"></i></span>'+
   (origin?'<em>原图为'+labels[top1(origin[i])]+'，当前类别得分变化 '+(diff>0?'+':'')+(diff*100).toFixed(2)+' 个百分点</em>':'')+'</span>'
 })
}
function showCredits(){
 const link=(url,label)=>'<a class="under" href="'+escapeHTML(url)+'" target="_blank" rel="noopener noreferrer">'+escapeHTML(label)+' ↗</a>'
 modal('<h2>图片许可</h2><p>实景照片来自 Wikimedia Commons。图片经缩放和压缩，热力图及扰动图沿用原图许可。点击作者可查看原图。</p><div class="creditList">'+
 group(scenes,n=>{const x=examples[n];return '<div><img alt="" src="'+pics(n)+'"><span>'+link(x.url,x.author)+'<br>'+link(x.terms,x.license)+'</span></div>'})+'</div>')
}
function showGallery(){
 const test=shelf==='test',base=test?catalogue:scenes
 const info=base.map(n=>{
  const x=examples[n],pred=x.scores.map(top1),fruit=test?x.label%3:x.fruit
  return {n,x,fruit,same:new Set(pred).size===1,correct:pred.map(p=>test?p===x.label:p%3===fruit)}
 })
 const kinds=info.filter(o=>selectedFruit<0||o.fruit===selectedFruit)
 const subset=kinds.filter(o=>selectedMatch===0||(selectedMatch===2)===o.same)
 const items=subset.filter(o=>mistake<0||!o.correct[mistake])
 photoIds=items.map(o=>o.n)
 const tabs=(a,key,v,start=0)=>group(a,(label,i)=>'<button data-'+key+'="'+(i+start)+'" aria-pressed="'+(v===i+start)+'">'+label+'</button>')
 const sameCount=kinds.filter(o=>o.same).length
 const totals=group([0,1,2,3],i=>{
  const hits=subset.filter(o=>o.correct[i]).length
  return '<button data-gallery-error="'+i+'" aria-pressed="'+(mistake===i)+'" title="筛选'+namesShort[i]+(test?'分类':'品种')+'错误"><span>'+namesShort[i]+'</span><b>'+hits+'<small> / '+subset.length+'</small></b><span class="scoreLine"><i style="width:'+(subset.length?100*hits/subset.length:0)+'%"></i></span></button>'
 })
 $('gallery').innerHTML='<div class="sceneTools"><div>'+tabs(['全部','苹果','香蕉','橙子'],'gallery-fruit',selectedFruit,-1)+'</div>'+
 '<div>'+tabs(['所有结果','有分歧 '+(kinds.length-sameCount),'四者一致 '+sameCount],'gallery-match',selectedMatch)+'</div><b aria-live="polite">'+items.length+' 张</b><span class="photoSource">'+(test?'数据来源：<a class="under" href="https://www.kaggle.com/datasets/sriramr/fruits-fresh-and-rotten-for-classification" target="_blank" rel="noopener">Fresh and Rotten Fruits</a>的公开测试集':'数据来源：Wikimedia Commons 的真实照片')+'</span></div>'+
 '<div class="modelTotals"><div><h2>'+(test?'六分类正确数':'品种识别正确数')+'</h2><small>'+(test?'仅统计当前样图':'只核对品种')+'，点击模型看错例'+'</small></div>'+totals+'</div>'+
 (mistake<0?'':'<button data-gallery-error="'+mistake+'" class="dismiss">仅看'+namesShort[mistake]+(test?'分类':'品种')+'错误　×</button>')+
 '<div class="sceneGrid">'+(group(items,({n,x,fruit,same})=>'<article><button data-sample="'+n+'"><span class="scenePhoto"><img src="'+pics(n)+'" loading="lazy" alt="'+(test?'标注为'+labels[x.label]:varieties[fruit])+'"><span class="ribbon '+(same?'match':'')+'">'+(same?'四者一致':'有分歧')+'</span>'+(test?'<span class="truthTag">标注 '+labels[x.label]+'</span>':'')+'</span>'+scoreRows(x.scores,null,x)+'</button></article>')||
 '<div class="noMatch">没有符合条件的照片。<button data-act="resetPhotos" class="under">重置筛选</button></div>')+'</div>'
}

if(!online){
 $('upload').textContent='浏览测试照片'
 document.querySelectorAll('[data-online]').forEach(x=>x.hidden=true)

}
window.onhashchange=navigate
navigate()
