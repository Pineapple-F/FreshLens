'use strict'
const $=id=>document.getElementById(id)
const labels=['新鲜苹果','新鲜香蕉','新鲜橙子','腐坏苹果','腐坏香蕉','腐坏橙子']
const models=['三层 CNN','零样本 CLIP','CLIP + LoRA','线性探针'],tags=['cnn','zero','lora','probe']
const modes={clean:'原图',dim:'弱光',bright:'过亮',border:'加框',spots:'斑点',block:'遮挡'}
const {examples,summary,records,overlap}=experiment
const pct=v=>(v*100).toFixed(2)+'%', top1=s=>s.indexOf(Math.max(...s)), pad=n=>String(n).padStart(4,'0')
const pics=n=>window.FRESH_IMAGES?.[n]||'/static/'+n+'.png'
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const group=(keys,fn)=>keys.map(fn).join('')
const active=v=>v?'on':''
const catalogue=[2296,31,1769,1222,426,807,1168,2322,...Object.keys(examples).map(Number).filter(n=>![2296,31,1769,1222,426,807,1168,2322].includes(n))]
const buttons=(list,key,val)=>group(list,(s,i)=>'<button data-'+key+'="'+i+'" class="'+active(i===val)+'">'+s+'</button>')
const table=(head,rows,cl='')=>'<div class="scroll"><table class="'+cl+'"><thead><tr>'+group(head,h=>'<th>'+h+'</th>')+'</tr></thead><tbody>'+group(rows,r=>'<tr>'+group(r,v=>'<td>'+v+'</td>')+'</tr>')+'</tbody></table></div>'
function csv(name,rows){
 const text=rows.map(r=>r.map(x=>'"'+String(x).replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv'}));a.download='FreshLens-'+name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)
}
let timer
function notify(s,persist=false){clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false;if(!persist)timer=setTimeout(()=>$('toast').hidden=true,3400)}
function modal(html){$('detail').innerHTML=html;$('modal').showModal()}
function about(){
 modal('<h2>实验说明</h2><h3>模型及数据</h3><p>六个类别来自 <a href="https://www.kaggle.com/datasets/sriramr/fruits-fresh-and-rotten-for-classification" target="_blank" rel="noopener">Kaggle 水果数据集 ↗</a>。冻结 CLIP ViT-B/32 的编码器，在视觉投影层增加秩为 8 的低秩更新。线性探针仅用于评测对照。</p><h3>分组方式</h3><p>按类别和去除增强前缀后的文件名分组。训练、验证、测试包含 162、39、1,310 组，分别为 1,458、351、2,698 张图片。模型评测中的单次结果使用随机种子 42。</p><h3>操作与限制</h3><p>首页样本来自公开测试集，显示已保存的推理结果。对照模式可拖动分界线，比较输入与 CNN 热力图，或查看扰动前后的图像。单图扰动由浏览器模拟，与批量评测的像素取整可能不同。</p><p>系统对任何输入都会给出六选一结果，分数未经概率校准。多品种同框、非水果和其他品种均超出训练范围。食品安全与剩余保质期无法通过本系统判断。</p><p>库存仅保存在本浏览器。'+(window.FRESH_STATIC?'当前为静态演示。':window.freshPredict?'导入的图片由浏览器本地处理。':'导入图片会发送到当前站点的推理服务。')+'</p>')
}
const readStore=()=>{try{return JSON.parse(localStorage.getItem('fresh.v1'))||{items:[],log:[]}}catch{return {items:[],log:[]}}}
let stock=readStore(),current,variant='clean',view='raw',batch=[],serial=0,busy=false
const sample=n=>({id:n,url:pics(n),name:'TEST / '+pad(n),label:examples[n].label,clean:{scores:examples[n].scores,heat:pics('h'+n)}})
const tips={clean:'',dim:'亮度 × 0.45',bright:'亮度 × 1.60',border:'四周各扩展 15%',spots:'三处褐色椭圆',block:'遮挡中央 16%'}
function selectItem(o){
 if(current?.id)for(let k in modes)if(current[k]?.url)URL.revokeObjectURL(current[k].url)
 current=o;show('clean')
}
function show(k){
 const out=current[k];if(!out)return
 variant=k
 $('serial').textContent=current.name
 $('meta').textContent=current.id?'标注　'+labels[current.label]:'用户导入'
 $('filters').innerHTML=group(Object.keys(modes),key=>'<button data-filter="'+key+'" class="'+active(key===k)+'">'+modes[key]+'</button>')
 changeView(k==='clean'?'raw':'split')
 const pred=out.scores.map(top1),same=new Set(pred).size===1
 $('agreement').className=same?'':'warn';$('agreement').textContent=same?'三模型一致':'预测有分歧'
 $('report').innerHTML=group([2,1,0],i=>{
   let orig=top1(current.clean.scores[i]),p=pred[i],score=out.scores[i][p]
   let diff=score-current.clean.scores[i][p]
   const wrong=current.id?p!==current.label:p!==pred[2]
   return '<div class="pred '+(wrong?'wrong':'')+'"><span>'+models[i]+'</span><b>'+labels[p]+'</b><strong>'+pct(score)+'</strong><div class="track"><span style="width:'+pct(score)+'"></span></div>'+(k==='clean'?'':'<em>原图判为'+labels[orig]+'，当前类别得分变化 '+(diff>0?'+':'')+(diff*100).toFixed(2)+' 个百分点</em>')+'</div>'
 })
 let errors=pred.map((v,i)=>v!==current.label?models[i]:null).filter(Boolean)
 const message=current.id?(errors.length===3?'三个模型均与标注不符。':errors.length?errors.join('、')+' 与标注不符。':'三个模型均与标注相符。'):'无人工标注。请核对品种和外观后入库。'
 $('trace').innerHTML='<div class="readout">'+message+'<p>分数为六类 Softmax 最大值，未经概率校准。</p></div><details><summary>六类得分分布</summary>'+table(['类别',...models.slice(0,3)],labels.map((l,j)=>[l,...out.scores.map(a=>pct(a[j]))]))+'</details>'
 $('entry').disabled=k!=='clean';$('entry').textContent=k==='clean'?'核对入库　＋':'仅原图可入库'
 document.querySelectorAll('[data-sample],[data-batch]').forEach(b=>b.classList.toggle('on',b.dataset.sample?+b.dataset.sample===current.id:batch[+b.dataset.batch]===current))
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
 $('hint').textContent=compare?'左为原图　/　右为'+tips[variant]:paired?'左为输入　/　右为 CNN 热力图':v==='heat'?'CNN 预测响应，非腐坏区域标注':(tips[variant]||(current.id?'公开测试集':'导入样本'))
 document.querySelectorAll('[data-view]').forEach(b=>{
  b.classList.toggle('on',b.dataset.view===v)
  b.disabled=!o.heat&&(b.dataset.view==='heat'||(variant==='clean'&&b.dataset.view==='split'))
  if(b.dataset.view==='raw')b.textContent=variant==='clean'?'原图':'扰动图'
 })
}
$('cut').oninput=e=>$('frame').style.setProperty('--cut',e.target.value+'%')
function strip(){
 const fruit=$('fruitFilter').value,cond=$('caseFilter').value
 let items=catalogue.filter(k=>{
  const x=examples[k],p=x.scores.map(top1),same=new Set(p).size===1
  return (fruit===''||x.label%3===+fruit)&&(!cond||(cond==='diff'?!same:cond==='same'?same:p[2]!==x.label))
 })
 $('num').textContent=items.length+' / '+catalogue.length
 $('strip').innerHTML=group(items,n=>'<button class="'+active(current?.id===n)+'" data-sample="'+n+'"><img loading="lazy" src="'+pics(n)+'" alt=""><span>'+labels[examples[n].label]+'<i>'+pad(n)+'</i></span></button>')||'<p>筛选结果为空。</p>'
 $('strip').scrollLeft=0
}
$('fruitFilter').onchange=$('caseFilter').onchange=strip
async function predict(blob){
 if(window.freshPredict)return window.freshPredict(blob,s=>notify(s,true))
 const form=new FormData();form.append('file',blob,'image.png')
 const r=await fetch('/predict',{method:'POST',body:form})
 if(!r.ok)throw Error((await r.json().catch(()=>null))?.detail||'推理未完成，请检查服务连接。')
 return r.json()
}
async function tweak(k){
 const item=current,stamp=++serial
 if(item[k]){$('toast').hidden=true;return show(k)}
 try{
  notify('正在计算扰动结果…',true)
  const b=await alter(item.url,k)
  const data=item.id?{scores:examples[item.id].variants[k]}:await predict(b)
  if(stamp!==serial)return
  if(current!==item){$('toast').hidden=true;return}
  item[k]={...data,url:URL.createObjectURL(b)};show(k)
 }catch(e){notify(e.message);return}finally{if(stamp===serial&&item[k])$('toast').hidden=true}
}
function batchView(){
 $('queue').hidden=!batch.length
 $('queue').innerHTML='<div class="batchline"><h3>本次导入　'+batch.length+' 张</h3><button data-act="batchExport">下载批量结果 ↓</button></div><div class="batchscroll">'+group(batch,(o,i)=>'<button data-batch="'+i+'" class="'+active(o===current)+'"><img src="'+o.url+'" alt=""><span>'+escapeHTML(o.name)+'</span><small>'+labels[top1(o.clean.scores[2])]+'</small></button>')+'</div>'
}
async function upload(files){
 if(busy||!files.length||window.FRESH_STATIC)return
 if(files.length>12)return notify('每批最多 12 张。')
 const added=[],failed=[]
 busy=$('upload').disabled=true
 try{
  for(const f of files){
   notify('分析中　'+(added.length+failed.length+1)+' / '+files.length,true)
   let url
   try{
    if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>12*1024*1024)throw Error('仅支持 12 MB 内的 JPG、PNG、WebP。')
    const im=new Image();url=im.src=URL.createObjectURL(f);await im.decode()
    if(im.naturalWidth*im.naturalHeight>25000000)throw Error('图片超过 2500 万像素。')
    if(Math.max(im.naturalWidth,im.naturalHeight)>960){
     const scale=960/Math.max(im.naturalWidth,im.naturalHeight)
     const c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*scale);c.height=Math.round(im.naturalHeight*scale)
     c.getContext('2d').drawImage(im,0,0,c.width,c.height)
     URL.revokeObjectURL(url);url=URL.createObjectURL(await new Promise(r=>c.toBlob(r,'image/png')))
    }
    const clean=await predict(Math.max(im.naturalWidth,im.naturalHeight)>960?await(await fetch(url)).blob():f)
    added.push({name:f.name,url,clean})
   }catch(e){if(url)URL.revokeObjectURL(url);failed.push(e.message)}
  }
  if(added.length){
   for(const o of batch){URL.revokeObjectURL(o.url);for(const k in modes)if(o[k]?.url)URL.revokeObjectURL(o[k].url)}
   batch=added;selectItem(added[0]);batchView()
  }
  if(failed.length)notify(failed.length+' 张失败。'+failed[0]);else $('toast').hidden=true
 }finally{busy=$('upload').disabled=false}
}
$('file').onchange=e=>{upload([...e.target.files]);e.target.value=''}
for(const key of ['dragover','dragleave','drop'])$('drop').addEventListener(key,e=>{
 e.preventDefault();if(window.FRESH_STATIC)return
 $('drop').classList.toggle('over',key==='dragover')
 if(key==='drop')upload([...e.dataTransfer.files])
})
function exportScores(items,k){
 csv('scores',[['样本','标注','条件','模型','预测',...labels],...items.flatMap(o=>o[k].scores.map((s,i)=>[o.name,labels[o.label]||'',modes[k],models[i],labels[top1(s)],...s]))])
}

let model=2,normalized=false,stressMetric='macro',page=0,filtered=[],scope={truth:'',pred:'',q:'',kind:''}
const intro=(title,desc,extra='')=>'<div class="intro"><div><h1>'+title+'</h1><p>'+desc+'</p></div>'+extra+'</div>'
function lab(){
 const metrics=['macro','acc','recall','fpr']
 $('lab').innerHTML=intro('模型评测','公开测试集共 2,698 张，来自 1,310 组。下表使用固定种子 42 选出的模型。','<button class="light" data-act="downloadLab">下载指标 CSV ↓</button>')+
 '<section class="paper">'+table(['方法','Macro-F1','准确率','腐坏召回率','正常误报率','漏报 / 张','误报 / 张'],tags.map((t,i)=>{
  let d=summary[t].test
  return [models[i],...metrics.map(k=>pct(d[k])),1534-d.tp,d.fp]
 }),'metrics')+'<p>品种和状态都匹配才计入六分类正确。召回率与误报率只看状态，分母分别为 1,534 张腐坏图、1,164 张新鲜图。线性探针冻结视觉编码器，仅训练一个六分类线性层。</p></section>'+
 '<div class="pair"><section><h2>六分类混淆矩阵</h2><p>行是真实标签，列是模型预测。点击数字查看原始记录。</p><div id="modelPick" class="chips"></div><div id="matrix"></div></section>'+
 '<section><h2>扰动敏感性</h2><p>固定 360 张样本，每类 60 张。各处理单独施加。</p><div id="metricPick" class="chips"></div><div id="stress"></div></section></div>'+
 '<section class="pair"><div><h2>同源样本的影响</h2><p>每次按相同类别配额分别训练 162 张独立图和 162 张同源图，共比较 100 次。目标组是同源臂训练图对应的测试来源。</p>'+
 table(['评测范围','独立训练','同源训练','差值 / 百分点'],['target','other','all'].map((k,i)=>[['目标组','其余组','全量'][i],pct(overlap[k+'_clean_macro'].mean),pct(overlap[k+'_overlap_macro'].mean),(100*overlap[k+'_delta_macro'].mean).toFixed(2)]))+
 '<p>同源训练对目标组的平均增幅比其余组高 2.07 个百分点。固定该划分，在 100 次配对重复中均值差的 95% 置信区间为 1.81 至 2.33 个百分点。</p></div>'+
 '<div><h2>视觉投影的低秩更新</h2><p>冻结 CLIP 编码器，使用 1,458 张训练图。每项重复三次，报告测试 Macro-F1 均值与标准差。</p>'+
 table(['秩','参数量','均值','标准差 / 百分点'],[2,4,8,16].map(r=>[r,(1280*r).toLocaleString('en'),pct(summary.ablation['rank'+r][1]),(summary.ablation['rank'+r][2]*100).toFixed(2)]))+
 '<p>秩为 8 时，三次均值是 95.68%。样本分析使用其中固定种子 42 的模型。</p></div></section>'
 $('lab').insertAdjacentHTML('beforeend','<section id="trials"></section>')
 renderMatrix();stressChart();trialChart()
}
function trialChart(metric=0){
 const {trials}=experiment,col=metric?5:4,key=metric?'acc':'macro',d=overlap['target_minus_other_delta_'+key]
 const pp=x=>(100*x).toFixed(2)
 const pos=v=>45+(0.06-v)*2000
 const size=1000/trials.length
 $('trials').innerHTML='<div class="headrow"><h2>同源增幅差的分布</h2><div class="chips">'+buttons(['Macro-F1','准确率'],'trial',metric)+'</div></div>'+
  '<p>每根柱对应一次独立抽样，按增幅差排序。纵轴为目标组增幅减去其余组增幅，单位为百分点。'+d.positive+' 次差值为正。</p>'+
  '<div class="scroll"><svg class="dist" viewBox="0 0 1090 255" role="img" aria-label="一百次配对实验的增幅差排序图">'+
   group([-.04,-.02,0,.02,.04,.06],v=>'<path d="M50 '+pos(v)+'h1000" stroke="'+(v===0?'#607066':'#d7dcd8')+'"/><text x="38" y="'+(pos(v)+4)+'" text-anchor="end">'+Math.round(100*v)+'</text>')+
   group([...trials].sort((a,b)=>a[col]-b[col]),(t,i)=>'<rect data-seed="'+t[0]+'" x="'+(50+i*size)+'" y="'+Math.min(pos(0),pos(t[col]))+'" width="'+(size-2)+'" height="'+Math.max(.5,Math.abs(pos(t[col])-pos(0)))+'" fill="'+(t[col]>0?'#205e47':'#d55421')+'"><title>种子 '+t[0]+'，差值 '+pp(t[col])+' 个百分点</title></rect>')+
   '<path d="M50 '+pos(d.mean)+'h1000" stroke="#162a22" stroke-dasharray="5 5"/><text x="55" y="'+(pos(d.mean)-8)+'">均值 '+pp(d.mean)+'</text></svg></div>'+
  '<div class="headrow"><p id="trialread">悬停或点选任意柱查看对应种子与差值。</p><p>条件均值 95% 置信区间　['+d.ci95_mean.map(pp).join(', ')+'] 个百分点</p></div>'
 const show=e=>{
  const rect=e.target.closest('[data-seed]')
  if(!rect)return
  const t=trials.find(x=>x[0]===+rect.dataset.seed)
  $('trialread').textContent='种子 '+t[0]+'　目标组 '+t[1]+' 张　增幅差 '+pp(t[col])+' 个百分点'
 }
 $('trials').onpointerover=$('trials').onclick=show
}

function renderMatrix(){
 $('modelPick').innerHTML=buttons(models,'model',model)
 let cm=summary[tags[model]].test.cm
 $('matrix').innerHTML=table(['真实 / 预测','鲜苹果','鲜香蕉','鲜橙子','坏苹果','坏香蕉','坏橙子'],cm.map((r,i)=>[labels[i],...r.map((n,j)=>{
  const share=n/r.reduce((x,y)=>x+y,0),alpha=share**.55
  return '<button data-cell="'+i+'-'+j+'" title="'+labels[i]+' 预测为 '+labels[j]+'，共 '+n+' 张" style="background:rgba('+(i===j?'18,78,57':'215,86,20')+','+alpha+');color:'+(alpha>.65?'white':'inherit')+'">'+(normalized?(share*100).toFixed(1)+'%':n)+'</button>'
 })]),'matrix')+'<button data-act="normalize" class="under">'+(normalized?'显示原始张数':'按行归一化')+'</button>'
}
function stressChart(){
 const keys=['macro','recall','fpr']
 $('metricPick').innerHTML=buttons(['Macro-F1','腐坏召回率','正常误报率'],'metric',keys.indexOf(stressMetric))
 const preview=[['clean','原图'],['dim','弱光'],['bright','过亮'],['border','加框'],['spots','斑点'],['block','遮挡']]
 $('stress').innerHTML=table(['处理',...models.slice(0,3)],preview.map(([k,name])=>[name,...tags.slice(0,3).map(t=>{
  const score=summary[t].stress[k][stressMetric]
  return '<span class="metricval">'+pct(score)+'<i style="width:'+pct(score)+'"></i></span>'
 })]),'stress')+'<p>另对 312 张可提取浅色背景的图像换底色。微调 CLIP 的 Macro-F1 从 '+pct(experiment.bg[0][2])+' 降到 '+pct(experiment.bg[1][2])+'。模拟处理不等同于家庭实拍。</p>'
}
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
function saveStock(next,event){
 next.log.unshift(new Date().toLocaleString('zh-CN')+'　'+event);next.log=next.log.slice(0,100)
 try{localStorage.setItem('fresh.v1',JSON.stringify(next));stock=next;counter();basket();return true}catch{notify('浏览器无法保存，检查站点存储权限或剩余空间。');return false}
}
function counter(){$('count').textContent=stock.items.reduce((s,x)=>s+x.n,0)}
function entry(){
 const item=current,p=top1(item.clean.scores[2])
 modal('<h2>核对入库</h2><div class="inspect"><img alt="" src="'+item.url+'"><div><h3>'+labels[p]+'</h3><p>微调 CLIP 预测</p></div></div><form id="add"><label>人工确认标签<select id="label">'+opts(labels,p)+'</select></label><label>数量（件）<input id="qty" type="number" min="1" max="999" value="1" required></label><label>存放位置<input type="text" id="place" placeholder="可选" maxlength="40"></label><p>记录保存在当前浏览器，含原图缩略图，不会改变模型预测。</p><button class="solid" id="confirm">确认入库</button></form>')
 $('add').onsubmit=async e=>{
  e.preventDefault();$('confirm').disabled=true
  const id=+$('label').value,n=+$('qty').value,place=$('place').value.trim()
  const im=new Image();im.src=item.url;await im.decode()
  const c=document.createElement('canvas'),k=128/Math.max(im.width,im.height);c.width=Math.max(1,im.width*k);c.height=Math.max(1,im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height)
  const next=structuredClone(stock);next.items.unshift({id,n,place,src:c.toDataURL('image/jpeg',.8),date:new Date().toLocaleDateString('zh-CN'),pred:p,name:item.name})
  if(saveStock(next,labels[id]+'　入库 '+n+' 件')){$('modal').close();location.hash='stock'}
  else {$('modal').close()}
 }
}
function basket(){
 $('stock').innerHTML=intro('库存记录','每次人工确认形成一个批次。只在当前浏览器保存，最多保留 100 条变更记录。','<button data-act="stockExport" class="light">导出库存 CSV ↓</button>')+
 '<div class="stats">'+group(['苹果','香蕉','橙子'],(s,i)=>'<span>'+s+'<b>'+stock.items.filter(x=>x.id%3===i).reduce((a,x)=>a+x.n,0)+'</b> 件</span>')+'</div>'+
 (stock.items.length?table(['入库日','原图','模型标签','人工确认','位置','数量（件）','操作'],stock.items.map((o,i)=>[escapeHTML(o.date),'<img class="thumb" alt="" src="'+(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(o.src)?o.src:'')+'">',labels[o.pred]||'—',labels[o.id],escapeHTML(o.place||'—'),'<div class="pickers"><button aria-label="取出一件" data-change="'+i+'/-1">−</button>'+o.n+'<button aria-label="增加一件" data-change="'+i+'/1">＋</button></div>','<button data-change="'+i+'/0" class="warn">移除</button>'])):'<p>当前无记录。<a class="under" href="#home">打开样本分析</a>，核对原图后可入库。</p>')+
 '<h3>最近变更</h3>'+group(stock.log,v=>'<p>'+escapeHTML(v)+'</p>')
}
function adjust(data){
 const [i,delta]=data.split('/').map(Number),next=structuredClone(stock),o=next.items[i],d=delta||-o.n
 modal('<h2>确认'+(d>0?'增加':'取出')+' '+Math.abs(d)+' 件'+labels[o.id]+'？</h2><p>变更后本批次剩余 '+(o.n+d)+' 件。</p><div class="actions"><button data-act="close" class="light">取消</button><button class="solid" id="confirm">确认变更</button></div>')
 $('confirm').onclick=()=>{o.n+=d;if(!o.n)next.items.splice(i,1);saveStock(next,labels[o.id]+'　'+(d>0?'增加 ':'取出 ')+Math.abs(d)+' 件');$('modal').close()}
}

const actions={
 about,entry,close:()=>$('modal').close(),upload:()=>$('file').click(),
 zoom:()=>modal('<img class="zoom" alt="放大图" src="'+(view==='heat'?current[variant].heat:current[variant].url||current.url)+'">'),
 prev:()=>$('strip').scrollBy({left:-$('strip').clientWidth*.85,behavior:'smooth'}),
 next:()=>$('strip').scrollBy({left:$('strip').clientWidth*.85,behavior:'smooth'}),
 export:()=>exportScores([current],variant),batchExport:()=>exportScores(batch,'clean'),
 normalize:()=>{normalized=!normalized;renderMatrix()},
 reset:()=>{scope={truth:'',pred:'',kind:'',q:''};page=0;archive()},
 stockExport:()=>csv('stock',[['日期','来源','预测','确认','数量','位置'],...stock.items.map(x=>[x.date,x.name||'',labels[x.pred]||'',labels[x.id],x.n,x.place||''])]),
 downloadLab:()=>csv('metrics',[['模型','Macro-F1','准确率','腐坏召回率','正常误报率'],...tags.map((t,i)=>[models[i],...['macro','acc','recall','fpr'].map(k=>summary[t].test[k])])]),
 archiveExport:()=>csv('predictions',[['编号','文件名','标注',...models],...filtered.map(i=>[pad(i),records[i][0],...records[i].slice(1).map(x=>labels[x])])])
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return
 const d=b.dataset
 if(d.act)actions[d.act]()
 if(d.sample){selectItem(sample(+d.sample));if(location.hash!=='#home')location.hash='home';if(innerWidth<881)$('drop').scrollIntoView({behavior:'smooth',block:'start'})}
 if(d.batch){selectItem(batch[+d.batch]);if(innerWidth<881)$('drop').scrollIntoView({behavior:'smooth',block:'start'})}
 if(d.view)changeView(d.view)
 if(d.filter)tweak(d.filter)
 if(d.trial)trialChart(+d.trial)
 if(d.model){model=+d.model;renderMatrix()}
 if(d.metric){stressMetric=['macro','recall','fpr'][+d.metric];stressChart()}
 if(d.cell){let [truth,pred]=d.cell.split('-');scope={truth,pred,q:'',kind:''};page=0;location.hash='archive'}
 if(d.page){page+=+d.page;renderList()}
 if(d.change)adjust(d.change)
})
function navigate(){
 let h=location.hash.slice(1),route=['stock','archive','lab'].includes(h)?h:'home'
 document.querySelectorAll('main').forEach(m=>m.hidden=m.id!==route)
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('on',a.hash==='#'+route))
 if(route==='stock')basket()
 if(route==='lab')lab()
 if(route==='archive')archive()
 window.scrollTo(0,0)
}
if(window.FRESH_STATIC){$('upload').hidden=true;$('subhead').textContent='公开测试样本演示，使用已保存的模型输出。每张图对应一种水果。'}
else if(window.freshPredict)$('subhead').textContent='浏览器本地推理。首次导入需下载约 100 MB 模型，图片不离开设备。'
else $('subhead').textContent='苹果、香蕉、橙子六分类。每批可导入 12 张，支持拖放 JPG、PNG、WebP。'
window.onhashchange=navigate;selectItem(sample(2296));strip();counter();navigate()
