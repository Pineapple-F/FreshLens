/* Scene and full-source results are reported separately from the original benchmark. */
window.renderHouseholdStudy=(note='')=>{
 const d=window.FRESH_HOUSEHOLD;
 if(!d)return '';
 const names={cnn:'三层 CNN',zero:'零样本 CLIP',lora:'CLIP + LoRA',domain:'LoRA 改进版'};
 const fruits=['新鲜苹果','新鲜香蕉','新鲜橙子','腐坏苹果','腐坏香蕉','腐坏橙子'];
 const keys=['freshapples','freshbanana','freshoranges','rottenapples','rottenbanana','rottenoranges'];
 const sources={sultana2022:'Sultana 2022',fruitvision2025:'FruitVision 2025'};
 const pc=x=>(100*x).toFixed(2)+'%';
 const table=(methods,label,annotate=false)=>'<p class="mobileTableHint">左右滑动表格，查看完整指标 ↔</p><div class="scroll" tabindex="0" role="region" aria-label="'+label+'"><table><thead><tr><th>模型</th><th>综合得分</th><th>腐坏识别率 ↑</th><th>正常误报率 ↓</th></tr></thead><tbody>'+Object.entries(methods).map(([key,m])=>'<tr><th scope="row">'+names[key]+(annotate&&key==='domain'?'<sup aria-describedby="domainNote">*</sup>':'')+'</th><td>'+pc(m.macro)+'</td><td>'+pc(m.recall)+'</td><td>'+pc(m.fpr)+'</td></tr>').join('')+'</tbody></table></div>';
 return '<section class="externalCard householdCard" aria-labelledby="householdTitle"><div class="externalHeading"><div><span class="measuredBadge">家庭场景</span><h2 id="householdTitle">家庭场景照片测试</h2></div><div class="externalCount"><strong>'+d.n+'</strong><span>张筛选后照片</span></div></div>'+
 '<p>从 Sultana 和 FruitVision 中各选 120 张，以浅色背景的桌面近拍为主，六类水果各 40 张。下面单独统计这组照片的识别结果。</p>'+
 table(d.methods,'家庭场景照片完整测试结果',!!note)+note+
 '<div class="externalClasses">'+keys.map((key,i)=>'<div><span>'+fruits[i]+'</span><b>'+d.counts[key]+'</b></div>').join('')+'</div>'+
 '<details class="householdDetails"><summary>查看两个来源各自的结果</summary>'+Object.entries(d.by_source).map(([source,result])=>'<h3>'+sources[source]+' · '+result.n+' 张</h3>'+table(result.methods,sources[source]+'家庭场景照片测试结果')).join('')+'</details>'+
 '<h3 class="householdSampleTitle">选入的照片示例</h3><div class="householdGallery">'+d.previews.map(p=>'<figure><a href="'+(window.FRESH_IMAGES?.[p.image]||p.image)+'" target="_blank" rel="noopener" aria-label="放大'+fruits[p.label]+'照片"><img src="'+(window.FRESH_IMAGES?.[p.image]||p.image)+'" alt="'+fruits[p.label]+'，浅色背景近拍" loading="lazy" width="240" height="180"></a><figcaption><b>'+fruits[p.label]+'</b><a href="'+p.source.page+'" target="_blank" rel="noopener">'+sources[p.dataset]+' · '+p.source_row+' ↗</a></figcaption></figure>').join('')+'</div>'+
 '<div class="externalFoot"><span>Sultana：CC BY 4.0 · FruitVision：CC BY-NC-ND 4.0</span>'+(!window.FRESH_STATIC?'<a href="/static/household/selection.csv" download="家庭场景照片清单.csv">下载照片清单 ↓</a>':'')+'</div></section>';
};
window.renderExternalStudy=()=>{
 const data=window.FRESH_EXTERNAL||[],names=['三层 CNN','零样本 CLIP','CLIP + LoRA','LoRA 改进版'];
 const titles={sultana2022:'Sultana · 2022',fruitvision2025:'FruitVision · 2025'};
 const fruits=['新鲜苹果','新鲜香蕉','新鲜橙子','腐坏苹果','腐坏香蕉','腐坏橙子'];
 const keys=['freshapples','freshbanana','freshoranges','rottenapples','rottenbanana','rottenoranges'];
 const pc=x=>(100*x).toFixed(2)+'%',esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const d=window.FRESH_DOMAIN
 const source=data.find(item=>item.dataset==='sultana2022')
 const count=role=>Object.values(d.split_counts[role]).reduce((sum,n)=>sum+n,0)
 const adaptation=d&&source?`<div id="domainNote" role="note"><p>* <strong>方法改进</strong>　LoRA 改进版沿用原版权重，冻结 CLIP 图像编码器和文本向量，仅对视觉投影层的秩 ${d.rank} LoRA 参数做二次微调，并加入 L2 正则化，限制参数偏离原版的幅度。</p>
 <p><strong>训练数据</strong>　原版使用 Kaggle 水果照片。改进版新增 <a class="under" href="${esc(source.source.page)}" target="_blank" rel="noopener">Sultana 2022</a> 实拍照片，以适应不同背景和光照。去重后按相似照片分组，${count('train')} 张用于训练，${count('val')} 张用于选择模型，${count('test')} 张只用于测试。FruitVision 未参与训练或选型。</p></div>`:''
 return '<div class="externalIntro"><span class="eyebrow">实拍照片测试</span><h2>换一批照片，还能识别好吗？</h2><p>对比不同来源的照片，看看模型会漏掉多少腐坏水果，又会把多少新鲜水果误判为腐坏。</p></div>'+window.renderHouseholdStudy(adaptation)+
 (!data.length?'<div class="externalEmpty"><h3>测试结果准备中</h3><p>照片测试完成后，这里会显示结果。</p></div>':data.map(d=>{
 const rows=['cnn','zero','lora','domain'].filter(key=>d.methods[key]).map(key=>{const i=['cnn','zero','lora','domain'].indexOf(key),m=d.methods[key];return '<tr><th scope="row">'+names[i]+'</th><td>'+pc(m.macro)+'</td><td>'+pc(m.recall)+'</td><td>'+pc(m.fpr)+'</td><td>'+(d.selection.counts.rottenapples+d.selection.counts.rottenbanana+d.selection.counts.rottenoranges-m.tp)+'</td><td>'+m.fp+'</td></tr>';}).join('');
 return '<section class="externalCard"><div class="externalHeading"><div><span class="measuredBadge">测试结果</span><h2>'+esc(titles[d.dataset]||d.dataset)+'</h2></div><div class="externalCount"><strong>'+d.n.toLocaleString('en')+'</strong><span>张去重后照片</span></div></div><p>'+esc(d.source.license)+' · 苹果、香蕉、橙子 · 使用同一批照片比较</p>'+
 '<p class="mobileTableHint">左右滑动表格，查看完整指标 ↔</p><div class="scroll" tabindex="0" role="region" aria-label="'+esc(titles[d.dataset]||d.dataset)+'完整评测指标，可左右滑动"><table><thead><tr><th>模型</th><th>综合得分</th><th>腐坏识别率 ↑</th><th>正常误报率 ↓</th><th>漏报 / 张</th><th>误报 / 张</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
 '<div class="externalClasses">'+keys.map((k,i)=>'<div><span>'+fruits[i]+'</span><b>'+d.selection.counts[k]+'</b></div>').join('')+'</div><div class="externalFoot"><a href="'+esc(d.source.page)+'" target="_blank" rel="noopener">数据来源与许可 ↗</a><span>去掉重复照片 '+d.selection.exact_pixel_duplicates_removed+' 张</span></div></section>';
 }).join(''))+
 (window.FRESH_DOMAIN?'<section class="externalCard"><span class="measuredBadge">改进前后对比</span><h2 style="margin:12px 0">Sultana 保留测试集 · '+count('test')+' 张</h2><p>上方的 Sultana 全集含有改进版训练用图，因此只列出原三种方法。下表用未参与训练和选型的照片比较四种方法。</p><div class="scroll"><table><thead><tr><th>模型</th><th>综合得分</th><th>腐坏识别率</th><th>正常误报率</th></tr></thead><tbody>'+['cnn','zero','lora','domain'].map((k,i)=>{const m=window.FRESH_DOMAIN.heldout_test[k];return '<tr><th>'+names[i]+'</th><td>'+pc(m.macro)+'</td><td>'+pc(m.recall)+'</td><td>'+pc(m.fpr)+'</td></tr>';}).join('')+'</tbody></table></div><p>按验证集综合得分选用第 '+d.chosen_epoch+' 轮权重。在这组测试照片中，改进版的正常误报率从 '+pc(d.heldout_test.lora.fpr)+' 降至 '+pc(d.heldout_test.domain.fpr)+'，腐坏识别率也从 '+pc(d.heldout_test.lora.recall)+' 降至 '+pc(d.heldout_test.domain.recall)+'。上传后请核对改进版预填的品种和外观。</p></section>':'')+
 '<div class="externalNotes"><h3>这些数字怎么看？</h3><p>综合得分越高，说明六类水果的识别越均衡。腐坏识别率表示坏水果有多少被认出来；正常误报率表示好水果有多少被误判。这里的综合得分对应课程要求的 Macro-F1。</p><p>照片由 Sultana 和 FruitVision 数据集提供。每张照片的记录和识别结果保存在仓库中。</p></div>';
};
