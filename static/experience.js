/* Service feedback and recoverable, validated local inventory backups. */
(() => {
 'use strict';
 // Progress remains visible when a successful batch opens the result page.
 $('home').before($('uploadProgress'));
 async function check(){
  const host=$('serviceStatus'),text=host.querySelector('span:nth-child(2)'),retry=$('checkService');
  host.className='readiness';retry.hidden=true;
  if(window.FRESH_STATIC){text.textContent='样例演示 · 使用保存的预测结果';return;}
  if(window.freshPredict){text.textContent='设备内识别 · 首次使用需要加载模型，照片不会上传';return;}
  try{
   const response=await fetch('/health');if(!response.ok)throw Error();
   const info=await response.json();host.classList.toggle('unavailable',!info.can_predict);
   if(!info.domain_available){host.classList.add('unavailable');text.textContent='改进版尚未准备好，请检查模型文件';retry.hidden=false;return;}
   text.textContent=info.can_predict?'识别服务已就绪 · 上传照片即可分析':'识别服务尚未就绪 · 样例仍可浏览，请先准备模型';
   retry.hidden=info.can_predict;
  }catch{host.classList.add('unavailable');text.textContent='暂时无法连接识别服务 · 请检查本地服务后重试';retry.hidden=false;}
 }
 $('checkService').onclick=check;check();
 actions.backup=()=>{
  const data={format:'freshlens-backup',version:1,exported_at:new Date().toISOString(),demo,inventory:stock};
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.href=url;a.download='FreshLens-'+(demo?'demo-':'')+dateString()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);
 };
 actions.restore=()=>{if(demo)return notify('请先退出示例果篮，再恢复个人备份。');$('backupFile').click();};
 $('backupFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
   if(file.size>20*1024*1024)throw Error('备份不能超过 20 MB。');
   const envelope=JSON.parse(await file.text());
   if(envelope.demo)throw Error('示例果篮备份不能替换个人库存。');
   const next=FreshStore.validate(envelope),origin=stock;
   modal('<h2>恢复库存备份</h2><p>备份包含 '+next.items.length+' 批、共 '+sum(next.items)+' 件水果。确认后将替换当前库存，可在本次会话中撤销。</p><div class="actions"><button class="light" data-act="close">取消</button><button class="solid" id="restoreConfirm">确认恢复</button></div>');
   $('restoreConfirm').onclick=()=>{
    if(origin!==stock)return notify('库存已变更，请重新选择备份。');
    if(!persist(next))return;
    undo.unshift(stock);undo=undo.slice(0,12);stock=next;target=null;clearFilter();basket();historyView();$('modal').close();location.hash='stock';notify('备份已恢复，可撤销此操作。');
   };
  }catch(error){notify(error.message||'无法读取这个备份文件。');}
 };
})();
