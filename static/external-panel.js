/* Public external data is distinct from the original benchmark and home captures. */
window.renderExternalStudy=()=>{
 const data=window.FRESH_EXTERNAL||[],names=['三层 CNN','零样本 CLIP','CLIP + LoRA','LoRA 外部适配'];
 const titles={sultana2022:'Sultana · 2022',fruitvision2025:'FruitVision · 2025'};
 const fruits=['新鲜苹果','新鲜香蕉','新鲜橙子','腐坏苹果','腐坏香蕉','腐坏橙子'];
 const keys=['freshapples','freshbanana','freshoranges','rottenapples','rottenbanana','rottenoranges'];
 const pc=x=>(100*x).toFixed(2)+'%',esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 return '<div class="externalIntro"><span class="eyebrow">跨来源检验 / EXTERNAL BENCHMARK</span><h2>换一批照片，还能识别好吗？</h2><p>原始三模型保持权重不变，候选适配版独立标注。两个公开来源分别报告，不与原测试集混合，也不称为家庭自采。</p></div>'+
 (!data.length?'<div class="externalEmpty"><h3>外部评测尚未生成</h3><p>准备公开原图并运行评测脚本后，这里展示实际测量结果，不使用占位分数。</p></div>':data.map(d=>{
 const rows=['cnn','zero','lora','domain'].filter(key=>d.methods[key]).map(key=>{const i=['cnn','zero','lora','domain'].indexOf(key),m=d.methods[key];return '<tr><th scope="row">'+names[i]+'</th><td>'+pc(m.macro)+'</td><td>'+pc(m.recall)+'</td><td>'+pc(m.fpr)+'</td><td>'+(d.selection.counts.rottenapples+d.selection.counts.rottenbanana+d.selection.counts.rottenoranges-m.tp)+'</td><td>'+m.fp+'</td></tr>';}).join('');
 return '<section class="externalCard"><div class="externalHeading"><div><span class="measuredBadge">已实测 · 冻结权重</span><h2>'+esc(titles[d.dataset]||d.dataset)+'</h2></div><div class="externalCount"><strong>'+d.n.toLocaleString('en')+'</strong><span>张去重后照片</span></div></div><p>'+esc(d.source.license)+' · 原始六类子集 · 三种模型使用同一批输入</p>'+
 '<p class="mobileTableHint">左右滑动表格，查看完整指标 ↔</p><div class="scroll" tabindex="0" role="region" aria-label="'+esc(titles[d.dataset]||d.dataset)+'完整评测指标，可左右滑动"><table><thead><tr><th>模型</th><th>Macro-F1</th><th>腐坏召回率 ↑</th><th>正常误报率 ↓</th><th>漏报 / 张</th><th>误报 / 张</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
 '<div class="externalClasses">'+keys.map((k,i)=>'<div><span>'+fruits[i]+'</span><b>'+d.selection.counts[k]+'</b></div>').join('')+'</div><div class="externalFoot"><a href="'+esc(d.source.page)+'" target="_blank" rel="noopener">数据来源与许可 ↗</a><span>精确像素去重移除 '+d.selection.exact_pixel_duplicates_removed+' 张</span></div></section>';
 }).join(''))+
 (window.FRESH_DOMAIN?'<section class="externalCard"><span class="measuredBadge">单独划分 · 验证集选轮次</span><h2 style="margin:12px 0">轻量适配：先划分，再训练</h2><p>Sultana 近重复组按约 60% / 20% / 20% 分为训练、验证、保留测试。冻结视觉编码器，只更新秩 8 投影。下表只使用保留测试部分，不报告适配版在全量训练来源上的总分。</p><div class="scroll"><table><thead><tr><th>模型</th><th>保留测试 Macro-F1</th><th>腐坏召回率</th><th>正常误报率</th></tr></thead><tbody>'+['cnn','zero','lora','domain'].map((k,i)=>{const m=window.FRESH_DOMAIN.heldout_test[k];return '<tr><th>'+names[i]+'</th><td>'+pc(m.macro)+'</td><td>'+pc(m.recall)+'</td><td>'+pc(m.fpr)+'</td></tr>';}).join('')+'</tbody></table></div><p>依据验证集选中第 '+window.FRESH_DOMAIN.chosen_epoch+' 轮。外部适配版可在本机首页切换；原公开测试集表现尚未重新核验，默认仍保留原始版。</p></section>':'')+
 '<div class="externalNotes"><h3>如何读这组结果</h3><p>这些照片来自公开的商店、市场或田间采集。镜像版本、逐图校验值和预测保存在仓库。未提供同一实物的身份编号，因此不能将每张图都视作独立水果；目前也未完成与原 Kaggle 图片的跨来源像素查重。</p><p>当前未采集家庭自摄照片，家庭场景评测仍是本次交付的限制。模型分数未经校准，不能用于判断食用安全、化学处理或剩余保质期。</p></div>';
};
