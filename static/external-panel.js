/* Public external data is distinct from the original benchmark and home captures. */
window.renderExternalStudy=()=>{
 const data=window.FRESH_EXTERNAL||[],names=['三层 CNN','零样本 CLIP','CLIP + LoRA','LoRA 改进版'];
 const titles={sultana2022:'Sultana · 2022',fruitvision2025:'FruitVision · 2025'};
 const fruits=['新鲜苹果','新鲜香蕉','新鲜橙子','腐坏苹果','腐坏香蕉','腐坏橙子'];
 const keys=['freshapples','freshbanana','freshoranges','rottenapples','rottenbanana','rottenoranges'];
 const pc=x=>(100*x).toFixed(2)+'%',esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 return '<div class="externalIntro"><span class="eyebrow">实拍照片测试</span><h2>换一批照片，还能识别好吗？</h2><p>用两组实拍照片，看看不同模型的识别效果。照片来源和每类数量都列在下面。</p></div>'+
 (!data.length?'<div class="externalEmpty"><h3>测试结果准备中</h3><p>照片测试完成后，这里会显示结果。</p></div>':data.map(d=>{
 const rows=['cnn','zero','lora','domain'].filter(key=>d.methods[key]).map(key=>{const i=['cnn','zero','lora','domain'].indexOf(key),m=d.methods[key];return '<tr><th scope="row">'+names[i]+'</th><td>'+pc(m.macro)+'</td><td>'+pc(m.recall)+'</td><td>'+pc(m.fpr)+'</td><td>'+(d.selection.counts.rottenapples+d.selection.counts.rottenbanana+d.selection.counts.rottenoranges-m.tp)+'</td><td>'+m.fp+'</td></tr>';}).join('');
 return '<section class="externalCard"><div class="externalHeading"><div><span class="measuredBadge">测试结果</span><h2>'+esc(titles[d.dataset]||d.dataset)+'</h2></div><div class="externalCount"><strong>'+d.n.toLocaleString('en')+'</strong><span>张去重后照片</span></div></div><p>'+esc(d.source.license)+' · 苹果、香蕉、橙子 · 使用同一批照片比较</p>'+
 '<p class="mobileTableHint">左右滑动表格，查看完整指标 ↔</p><div class="scroll" tabindex="0" role="region" aria-label="'+esc(titles[d.dataset]||d.dataset)+'完整评测指标，可左右滑动"><table><thead><tr><th>模型</th><th>综合得分</th><th>腐坏识别率 ↑</th><th>正常误报率 ↓</th><th>漏报 / 张</th><th>误报 / 张</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
 '<div class="externalClasses">'+keys.map((k,i)=>'<div><span>'+fruits[i]+'</span><b>'+d.selection.counts[k]+'</b></div>').join('')+'</div><div class="externalFoot"><a href="'+esc(d.source.page)+'" target="_blank" rel="noopener">数据来源与许可 ↗</a><span>去掉重复照片 '+d.selection.exact_pixel_duplicates_removed+' 张</span></div></section>';
 }).join(''))+
 (window.FRESH_DOMAIN?'<section class="externalCard"><span class="measuredBadge">改进前后对比</span><h2 style="margin:12px 0">换一种训练方式，识别效果怎么样？</h2><p>把 Sultana 照片分成三份，分别用来训练、选择版本和测试，比例约为 60%、20%、20%。下面比较的是测试部分的结果。</p><div class="scroll"><table><thead><tr><th>模型</th><th>综合得分</th><th>腐坏识别率</th><th>正常误报率</th></tr></thead><tbody>'+['cnn','zero','lora','domain'].map((k,i)=>{const m=window.FRESH_DOMAIN.heldout_test[k];return '<tr><th>'+names[i]+'</th><td>'+pc(m.macro)+'</td><td>'+pc(m.recall)+'</td><td>'+pc(m.fpr)+'</td></tr>';}).join('')+'</tbody></table></div><p>根据训练检查结果，选中第 '+window.FRESH_DOMAIN.chosen_epoch+' 轮。可以在首页选择原始版或改进版，试试自己上传的照片。</p></section>':'')+
 '<div class="externalNotes"><h3>这些数字怎么看？</h3><p>综合得分越高，说明六类水果的识别越均衡。腐坏识别率表示坏水果有多少被认出来；正常误报率表示好水果有多少被误判。这里的综合得分对应课程要求的 Macro-F1。</p><p>照片由 Sultana 和 FruitVision 数据集提供。每张照片的记录和识别结果保存在仓库中。</p></div>';
};
