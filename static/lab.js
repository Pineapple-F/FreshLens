/* FreshLens | benchmark explorer. Reads the published evaluation snapshot;
   changing a view never retrains a model or modifies the model in use. */
(() => {
'use strict'
const methods=['三层 CNN','零样本 CLIP','CLIP + LoRA','线性探针']
const kinds=['新鲜苹果','新鲜香蕉','新鲜橙子','腐坏苹果','腐坏香蕉','腐坏橙子']
const keys=['cnn','zero','lora','probe']
const state={tab:0,baseline:1,case:2326,matrix:2,normalize:false,stress:5,measure:0,score:0,rank:8}
const pc=v=>(100*v).toFixed(2)+'%', pp=v=>(v>0?'+':'')+(100*v).toFixed(2)
const int=n=>n.toLocaleString('en-US')
const path=n=>typeof pics==='function'?pics(n):window.FRESH_IMAGES?.[n]||'/static/'+n+'.png'
const by=id=>document.getElementById('fl-'+id)
const $lab=()=>document.getElementById('lab')
const action=(key,i,text,on=false,ext='')=>`<button type="button" data-fl="${key}" data-flv="${i}" aria-pressed="${on}" ${ext}>${text}</button>`
const picks=(k,items,sel)=>`<div class="fl-picks">${items.map((v,i)=>action(k,i,v,sel===i)).join('')}</div>`
const title=(h,ctl='')=>`<div class="fl-flex"><h2>${h}</h2>${ctl}</div>`
const bar=(v,color='forest')=>`<span class="fl-rail"><i style="--target:${Math.max(0,v*100)}%;background:var(--${color})"></i></span>`
const tabular=(head,rows,cl='')=>`<div class="fl-scroll"><table class="fl-table ${cl}"><thead><tr>${head.map(x=>'<th scope="col">'+x+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((s,i)=>i?'<td>'+s+'</td>':'<th scope="row">'+s+'</th>').join('')+'</tr>').join('')}</tbody></table></div>`
const rows=()=>keys.map(k=>experiment.summary[k].test)
const fmt=(v,unit)=>Math.abs(v)+' '+unit+(v===0?'不变':'')
const cases=[
 [2326,1222,1168,2322],
 [2326,1769,813,2322],
 [],
 [1200,1168,1193,2322]
]
const why=[
 '三层 CNN 从头学习纹理和颜色。微调 CLIP 使用预训练特征，漏报和误报都更少。两条路线的输入分辨率和训练设置也不同。',
 '零样本模型直接匹配六句描述，容易漏掉果皮上的局部变化。我们保留原有的图文编码器，用标注照片训练图像投影层，区分同一品种的两种外观。',
 '',
 '探针直接在冻结的视觉特征上训练分类层，更少漏报。LoRA 保留文本匹配方式，正常图误报更少。两者的六类分数很接近。'
]
function example(){
 const {baseline:b,case:n}=state,r=experiment.records[n],pred=r.slice(2),truth=r[1]
 const answer=i=>`<span class="${pred[i]===truth?'fl-match':'fl-wrong'}">${methods[i]}<b>${kinds[pred[i]]}</b></span>`
 return `<div class="fl-photo"><img src="${path(n)}" alt="${kinds[truth]}，测试样本 ${n}"><button data-fl="inspect" data-flv="${n}">分析原图 ↗</button></div>
 <div class="fl-case-caption"><span>标注 <b>${kinds[truth]}</b></span>${answer(b)}${answer(2)}</div>
 <div class="fl-thumbs">${cases[b].map(i=>action('case',i,`<img src="${path(i)}" alt="测试图 ${i}">`,n===i)).join('')}<span>测试图 ${String(n).padStart(4,'0')}</span></div>`
}
function transitions(b){
 // Status errors count independently of a within-state fruit label mistake.
 return [1,0].map(actual=>{
 const counts=[0,0,0,0]
 for(const row of experiment.records){
 if(Number(row[1]>=3)!==actual)continue
 const old=Number(row[b+2]>=3)===actual,now=Number(row[4]>=3)===actual
 counts[Number(old)*2+Number(now)]++
 }
 return counts
 })
}
function contrast(){
 const all=rows(),b=state.baseline,x=all[b],y=all[2],delta=y.tp-x.tp,err=y.fp-x.fp
 const [miss,falseAlarm]=transitions(b)
 const deltaText=(v,n)=>n+(v>0?'增加':v<0?'减少':'不变')+(v?' '+fmt(v,'张'):'')
 const compare=(method,methodData)=>`<div class="fl-chart-line"><span>${methods[method]}</span>${bar(methodData.macro,method===2?'forest':'dim')}<strong>${pc(methodData.macro)}</strong></div>`
 return `<div class="fl-lead"><div class="fl-find">
 <div class="fl-flex"><div class="fl-label"><strong>我们的方法　CLIP + LoRA</strong><span>选择对比基线</span></div><div class="fl-picks">${[1,0,3].map(i=>action('baseline',i,methods[i],b===i)).join('')}</div></div>
 <h2>${deltaText(-delta,'漏报')}，${deltaText(err,'误报')}</h2><p>${why[b]}</p>
 <div class="fl-bars"><div class="fl-flex"><b>六分类 综合得分</b><span class="fl-delta">${pp(y.macro-x.macro)} 个百分点</span></div>
 ${compare(b,x)}${compare(2,y)}</div>
 <div class="fl-counts"><div>1,534 张腐坏图中的漏报<b>${1534-x.tp} <em>→</em> ${1534-y.tp}</b><small>纠正 ${miss[1]} 张，新增 ${miss[2]} 张</small></div><div>1,164 张新鲜图中的误报<b>${x.fp} <em>→</em> ${y.fp}</b><small>纠正 ${falseAlarm[1]} 张，新增 ${falseAlarm[2]} 张</small></div></div></div>
 <div id="fl-case">${example()}</div></div>`
}
function overview(){
 const stats=rows(),fields=['macro','acc','recall','fpr']
 return `<div id="fl-vs">${contrast()}</div>
 <div class="fl-section">${title('固定测试集上的四种方法','<button data-fl="csv" class="fl-link">导出指标 CSV ↓</button>')}
 ${tabular(['模型','综合得分','准确率','腐坏识别率','正常误报率','漏报 / 张','误报 / 张'],stats.map((m,i)=>[['基线一　','基线二　','我们的方法　','离线对照　'][i]+methods[i],...fields.map(k=>{
 const best=(k==='fpr'?Math.min:Math.max)(...stats.map(z=>z[k]))
 return best===m[k]?'<strong>'+pc(m[k])+'</strong>':pc(m[k])
 }),1534-m.tp,m.fp]),'fl-results')}
 <p>本表为固定种子 42 的单次结果，粗体为各列最优百分比。六分类要求品种和外观同时正确，漏报与误报只看外观。线性探针是额外的离线对照，不参与上传图片的实时分析。</p></div>
 <div id="fl-conf" class="fl-section">${confusion()}</div>`
}
function confusion(){
 const i=state.matrix,cm=rows()[i].cm
 const units=['张数','行占比'],short=['鲜苹果','鲜香蕉','鲜橙子','坏苹果','坏香蕉','坏橙子']
 const misses=cm.slice(3).map(row=>row.slice(0,3).reduce((a,b)=>a+b,0)),total=misses.reduce((a,b)=>a+b,0)
 return `${title('六类预测去向',picks('matrix',state.tab===4?methods.slice(0,3):methods,i))}
 <div class="fl-split"><div><p>行是数据标注，列是模型预测。点击非零数字，查看对应记录。</p>
 ${tabular(['标注 / 预测',...short],cm.map((row,y)=>[kinds[y],...row.map((v,x)=>{
 const f=v/row.reduce((a,b)=>a+b,0),shade=f**.52
 return `<button data-fl="cell" data-flv="${6*y+x}" style="background:rgba(${x===y?'19,73,53':'197,73,18'},${shade});color:${shade>.60?'white':'inherit'}" ${v?'':'disabled'} title="${kinds[y]}判为${kinds[x]}，${v} 张">${state.normalize?(f*100).toFixed(1)+'%':v}</button>`
 })]),'fl-cm')}</div>
 <div class="fl-aside">${picks('normalize',units,+state.normalize)}<h3>漏报分布</h3>
 ${misses.map((v,j)=>`<div class="fl-chart-line"><span>${['苹果','香蕉','橙子'][j]}</span>${bar(v/total,'accent')}<b>${v} 张</b></div>`).join('')}
 <p>${methods[i]} 的 ${total} 张漏报中，${['苹果','香蕉','橙子'][misses.indexOf(Math.max(...misses))]}占 ${pc(Math.max(...misses)/total)}。品种误判但仍判作腐坏的样本不计入这里。</p></div></div>`
}
const deformations=[
 ['clean','原图','未加扰动'],['dim','弱光','亮度乘 0.45'],['bright','过亮','亮度乘 1.60'],['border','深色加框','四周各扩展 15%'],['spots','局部斑点','叠加三处褐色椭圆'],['block','中心遮挡','遮挡中央 16% 的面积'],['bg2','替换背景','浅色背景替换为深绿']
]
const scenes=['从同一批样本出发，逐项观察各模型预测的变化。','弱光下 CNN 将全部正常图判为腐坏。此时腐坏识别率虽然达到 100%，正常误报率也达到 100%。','过亮会抹去表面细节。微调 CLIP 的腐坏识别率下降，说明这批图片里的异常更容易漏掉。','新增深色边框也让画面里的水果相对缩小。该实验同时改变了背景和物体占比。','微调 CLIP 的正常误报从 1 张增加到 6 张。看六类的平均分，很容易错过这类变化。','中心遮挡让微调 CLIP 的腐坏识别率从 96.67% 降至 76.67%。换个角度补拍，可以让更多表面进入画面。','只替换与边缘连通的浅色区域。阈值处理可能误改高光，因此这个实验不能代表所有厨房背景。']
const stressKeys=['macro','recall','fpr'],stressTitles=['综合得分','腐坏识别率','正常误报率']
function stress(){
 const {stress:i,measure:j}=state,k=stressKeys[j],bg=i===6,ref=bg?2:'clean'
 const vals=(idx,col)=>idx===6?experiment.bg[1]:keys.slice(0,3).map(t=>experiment.summary[t].stress[deformations[idx][0]][col])
 const before=bg?experiment.bg[0]:vals(0,k),after=vals(i,k)
 return `<div class="fl-controls">${deformations.map(([id,name],n)=>action('stress',n,'<img alt="" src="'+path(id)+'"><span>'+name+'</span>',i===n)).join('')}</div>
 <div class="fl-stress"><div><div class="fl-photo-pair"><figure><img src="${path(ref)}" alt="基准图"><figcaption>原图</figcaption></figure><figure><img src="${path(deformations[i][0])}" alt="${deformations[i][1]}"><figcaption>${deformations[i][2]}</figcaption></figure></div><p>图片仅演示处理方式。图表汇总同一批 ${bg?312:360} 张图片的预测。</p></div>
 <div>${title(deformations[i][1],bg?'<b>综合得分</b>':picks('measure',stressTitles,j))}
 <div class="fl-legend"><span>原图</span><span>处理后</span><span>变化 / 百分点</span></div>
 ${methods.slice(0,3).map((m,r)=>`<div class="fl-shift"><b>${m}</b><div>${bar(before[r],'dim')}${bar(after[r])}</div><div>${pc(before[r])}<br><b>${pc(after[r])}</b></div><strong>${pp(after[r]-before[r])}</strong></div>`).join('')}
 <p>${scenes[i]}</p></div></div>
 <div class="fl-section">${title('六种条件的横向比较',picks('measure',stressTitles,j))}
 ${tabular(['条件',...methods.slice(0,3)],deformations.slice(0,6).map(([key,name],n)=>[name,...vals(n,k).map(pc)]))}
 <p>六类各抽 60 张，共 360 张。每次只施加一种处理。背景替换另取满足浅色区域条件的 312 张，结果单列。每次改变一种拍摄条件，再比较识别结果。</p></div>`
}
function contamination(){
 const which=state.score,metric=which?'acc':'macro',col=which?5:4
 const o=experiment.overlap,d=o['target_minus_other_delta_'+metric]
 const ordered=[...experiment.trials].sort((a,b)=>a[col]-b[col])
 const y=v=>144-v*2180
 const val=x=>(100*x).toFixed(2)
 return `<div class="fl-lead fl-leak"><div>
 <h2>测试原图的增强版本出现在训练集</h2>
 <p>以这组苹果图为例，原图用于测试，旋转和翻转后的照片出现在训练目录。我们按类别与原始文件名分组，保留 2,698 张测试图，排除训练目录中 9,092 张同源图片。</p>
 <p>每轮取 162 张独立图片，与 162 张来自测试来源的其他版本配对，逐张匹配品种、外观和增强方式。两次训练共用初始化、顺序和验证规则。</p></div>
 <div class="fl-variants">${[31,'rotated','vertical'].map((n,i)=>'<figure><img src="'+path(n)+'" alt=""><figcaption>'+['测试原图','训练图旋转 45°','训练图左右翻转'][i]+'</figcaption></figure>').join('')}</div></div>
 <div class="fl-section">${title('100 次配对实验',picks('score',['综合得分','准确率'],which))}
 ${tabular(['评测范围','独立训练','同源训练','变化 / 百分点','均值差 95% 区间'],['target','other','all'].map((v,i)=>{
 const get=m=>o[v+'_'+m+'_'+metric],chg=get('delta')
 return [['目标 162 组','其余 1,148 组','全部 1,310 组'][i],pc(get('clean').mean),pc(get('overlap').mean),pp(chg.mean),chg.ci95_mean.map(pp).join(' 至 ')]
 }))}
 <p>只有目标组与同源训练图片共享来源。平均而言，目标组的分数增幅比其余组高 <b>${val(d.mean)} 个百分点</b>，95% 区间为 ${d.ci95_mean.map(val).join(' 至 ')} 个百分点。区间只衡量固定数据划分下随机抽样与训练的均值波动。</p>
 <div class="fl-distrib"><h3>${d.positive} 次目标组增幅更高</h3><p>按增幅差从小到大排列。悬停或点选柱子查看单次结果。</p>
 <svg viewBox="0 0 1080 212" aria-label="100 次试验目标组与其余组的增幅差，单位百分点" role="img">
 ${[-.02,0,.02,.04,.06].map(v=>`<path stroke="${v===0?'#6d725f':'#d8dbcf'}" d="M45 ${y(v)}h1010"/><text x="31" y="${y(v)+5}" text-anchor="end">${Math.round(v*100)}</text>`).join('')}
 ${ordered.map((r,i)=>`<g data-fl="trial" data-flv="${r[0]}"><rect x="${47+10*i}" y="${Math.min(y(r[col]),144)}" width="8" height="${Math.max(1,Math.abs(y(r[col])-144))}" fill="var(--${r[col]>0?'forest':'accent'})"/><rect x="${46+10*i}" y="9" width="10" height="190" fill="transparent"/></g>`).join('')}
 <path stroke="#1a2421" stroke-dasharray="5 4" d="M45 ${y(d.mean)}h1010"/><text x="54" y="${y(d.mean)-8}">均值 ${val(d.mean)}</text></svg>
 <div class="fl-trialread" id="fl-trial" aria-live="polite">${trial(100)}</div></div></div>`
}
function trial(seed){
 const t=experiment.trials.find(x=>x[0]===seed)
 return '种子 '+seed+'　目标组 '+t[1]+' 张　增幅差 '+pp(t[state.score?5:4])+' 个百分点'
}
// Results snapshot from results/control_ranks.json, three independent seeds.
const ranks=[[1, 0.9285767321417991, 0.0033777952163606536], [2, 0.9624526439599245, 0.003697456617532671], [3, 0.9596888350765255, 0.003913378660929133], [4, 0.9614231305252803, 0.004113290730159612], [5, 0.9646931216226129, 0.0008305765266447634], [6, 0.959981548068081, 0.005938255762810962], [8, 0.9568126575838619, 0.006179058565799036], [16, 0.9614107509719633, 0.00574880530880116]]
function capacity(){
 const a=experiment.summary.ablation
 const [r,m,s]=ranks.find(t=>t[0]===state.rank),position=v=>260-(v-.92)*4350
 return `<div class="fl-rank">
 <div><h2>只改动模型的一小部分</h2><p>训练图只有 162 组独立来源。我们先固定 CLIP 对图片和六条类别描述的编码，再用两个小矩阵修正匹配分数。中间维度称为秩，决定要学习多少个参数。</p>
 <h3>秩 r = ${r}</h3><div class="fl-counts"><div>新增参数<b>${int(r*1280)}</b></div><div>平均 综合得分<b>${pc(m)}</b></div></div>
 <p>三次训练的标准差为 ${(100*s).toFixed(2)} 个百分点。网页使用预设秩 8、种子 42 的模型，不按测试集最高分重选。</p></div>
 <div><h3>秩与六分类 综合得分</h3><p>圆点为三次训练均值，竖线表示上下一个标准差。</p>
 <svg viewBox="0 0 641 310" role="img" aria-label="八种秩的 综合得分 和标准差">
 ${[.92,.93,.94,.95,.96,.97].map(v=>`<path d="M58 ${position(v)}h579" stroke="var(--line)"/><text x="48" y="${position(v)+5}" text-anchor="end">${Math.round(v*100)}%</text>`).join('')}
 <polyline points="${ranks.map((v,i)=>(87+i*74)+','+position(v[1])).join(' ')}" stroke="var(--forest)" fill="none" stroke-width="2"/>
 ${ranks.map(([v,u,sigma],i)=>`<g transform="translate(${87+74*i},0)" data-fl="rank" data-flv="${v}"><rect fill="transparent" x="-32" y="6" width="64" height="292"/><path d="M0 ${position(u+sigma)}v${8700*sigma}m-6 0h12m-12 ${-8700*sigma}h12" stroke="var(--ink)" stroke-width="1.5"/><circle cy="${position(u)}" r="${v===r?9:5}" fill="var(--${v===r?'accent':'forest'})"/><text y="288" text-anchor="middle">${v}</text></g>`).join('')}</svg>
 ${picks('rankIndex',ranks.map(x=>'r='+x[0]),ranks.findIndex(x=>x[0]===r))}</div></div>
 <div class="fl-section fl-split"><div><h2>增加训练图的收益</h2><p>固定秩 8，按原图来源组抽样，保留每组全部九个版本。</p>
 ${tabular(['来源组','训练图片','平均 综合得分'],['pct10','pct30','pct50','rank8'].map(k=>[a[k][0]/9,int(a[k][0]),pc(a[k][1])]))}</div>
 <div><h2>两种训练方法的比较</h2><p>同样使用冻结的特征，线性探针三次平均为 96.32%，秩 8 的 LoRA 为 95.68%。对固定种子 42 的模型按测试来源配对重抽，探针减 LoRA 的 95% 区间为 −0.97 至 +0.67 个百分点，包含零。</p>
 <p>对六个类别同时加上相同分数，类别排序不变。减去六类均值后，更新矩阵最多有五个独立方向。因此，继续增加秩并不保证分类效果会提高。</p>
 <p>这组实验记录了不同设置的结果，方便比较训练参数多少与识别效果的关系。</p></div></div>`
}
function kaggle(){
 const data=rows().slice(0,3),names=methods.slice(0,3)
 const counts=data[0].cm.map(row=>row.reduce((a,b)=>a+b,0))
 const rotten=counts.slice(3).reduce((a,b)=>a+b,0)
 function compare(columns){
  return tabular(['模型',...columns.map(c=>c[0])],data.map((m,i)=>[names[i],...columns.map(([,get,best=Math.max,format=pc])=>{
   const v=get(m),value=format(v)
   return v===best(...data.map(get))?`<strong class="kaggleBest">${value}</strong>`:value
  })]))
 }
 return `<section class="externalCard">
 <div class="externalHeading"><div><span class="measuredBadge">Kaggle · 官方测试集</span>
 <h2>Fruits Fresh and Rotten for Classification</h2></div>
 <div class="externalCount"><strong>${int(data[0].n)}</strong><span>张测试照片</span></div></div>
 <p>这是项目训练所用数据集的官方测试部分。三种方法使用相同的照片，同时判断水果品种和新鲜度。各列最优值以绿色加粗标出。</p>
 <p class="mobileTableHint">左右滑动表格，查看完整指标 ↔</p>
 ${compare([['准确率 ↑',m=>m.acc],['综合得分（Macro-F1）↑',m=>m.macro],['腐坏识别率 ↑',m=>m.recall],['正常误报率 ↓',m=>m.fpr,Math.min],['漏报 / 张',m=>rotten-m.tp,Math.min,int],['误报 / 张',m=>m.fp,Math.min,int]])}
 <div class="externalClasses">${kinds.map((label,i)=>`<div><span>${label}</span><b>${counts[i]}</b></div>`).join('')}</div>
 <div class="externalFoot"><a href="https://www.kaggle.com/datasets/sriramr/fruits-fresh-and-rotten-for-classification" target="_blank" rel="noopener">数据来源 · Kaggle / sriramr ↗</a></div>
 </section>
 <section class="fl-section"><h2>各类别 F1 分数</h2>
 ${compare(kinds.map((label,i)=>[label,m=>m.f1[i]]))}</section>
 <div id="fl-conf" class="fl-section">${confusion()}</div>
 <section class="fl-section"><h2>测试样图</h2><p>点击照片，查看三种方法的预测详情。</p>
 <div class="householdGallery kaggleSamples">${kinds.map((label,i)=>{
  const n=catalogue.find(id=>experiment.examples[id].label===i)
  return `<figure><a href="#photo/${n}"><img loading="lazy" src="${path(n)}" alt="${label}"><figcaption>${label} · ${n} ↗</figcaption></a></figure>`
 }).join('')}</div></section>`
}
function render(){
 const tabs=['模型对照','拍摄条件','重复照片','训练方法','公开测试集测试','实拍测试']
 if(state.tab===4&&state.matrix===3)state.matrix=2
 $lab().innerHTML=`<div class="fl-head"><div><h1>模型评测</h1><p>${state.tab===5?'实拍照片测试 · 两组照片分别比较':'公开测试集　2,698 张图，1,310 组来源'}</p></div>
 <div class="fl-tabs">${tabs.map((name,i)=>action('tab',i,name,state.tab===i)).join('')}</div></div>
 <div id="fl-body">${[overview,stress,contamination,capacity,kaggle,window.renderExternalStudy][state.tab]()}</div>`
}
function download(){
 const data=[['模型','综合得分','准确率','腐坏识别率','正常误报率','漏报','误报'],...rows().map((m,i)=>[methods[i],m.macro,m.acc,m.recall,m.fpr,1534-m.tp,m.fp])]
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+data.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='FreshLens-evaluation.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)
}
window.showStudy=()=>{
 render()
 $lab().onclick=e=>{
 const b=e.target.closest('[data-fl]');if(!b)return
 const k=b.dataset.fl,n=+b.dataset.flv
 switch(k){
 case 'inspect':window.inspectSample(n);return
 case 'cell':window.openArchive({model:keys[state.matrix],truth:Math.floor(n/6),pred:n%6});return
 case 'csv':download();return
 case 'case':state.case=n;by('case').innerHTML=example();return
 case 'baseline':state.baseline=n;state.case=cases[n][0];by('vs').innerHTML=contrast();return
 case 'normalize':state.normalize=!!n;by('conf').innerHTML=confusion();return
 case 'matrix':state.matrix=n;by('conf').innerHTML=confusion();return
 case 'trial':by('trial').textContent=trial(n);return
 case 'rankIndex':state.rank=ranks[n][0];break
 case 'stress':state.stress=n;if(n===6)state.measure=0;break
 case 'measure':state.measure=n;if(state.stress===6)state.stress=0;break
 default:state[k]=n
 }
 render()
 }
 $lab().onpointerover=e=>{
 const target=e.target.closest('[data-fl="trial"]')
 if(target&&by('trial'))by('trial').textContent=trial(+target.dataset.flv)
 }
}
})()
