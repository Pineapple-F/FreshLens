/* Validate inventories before restoring. No HTML or executable payload is accepted. */
(function(root){
 'use strict';
 const date=/^\d{4}-\d{2}-\d{2}$/;
 const string=(v,max)=>typeof v==='string'&&v.length<=max;
 function validate(value){
  if(value?.format==='freshlens-backup'){
   if(value.version!==1)throw Error('不支持此备份版本。');
   value=value.inventory;
  }
  if(!value||!Array.isArray(value.items)||!Array.isArray(value.log)||value.items.length>1000||value.log.length>100)throw Error('库存备份格式不正确。');
  const items=value.items.map(o=>{
   if(!o||!Number.isInteger(o.id)||o.id<0||o.id>5||!Number.isInteger(o.n)||o.n<1||o.n>999)throw Error('备份中的品种或数量无效。');
   if(!string(o.place??'',40)||!date.test(o.date)||!string(o.name??'',255))throw Error('备份中的日期或文字字段无效。');
   for(const k of ['due','checked'])if(o[k]&&!date.test(o[k]))throw Error('备份中的复查日期无效。');
   if(o.src&&(!string(o.src,150000)||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(o.src)))throw Error('备份中的缩略图无效。');
   if(o.scores&&(!Array.isArray(o.scores)||![3,4].includes(o.scores.length)||o.scores.some(s=>!Array.isArray(s)||s.length!==6||s.some(v=>!Number.isFinite(v)||v<0||v>1))))throw Error('备份中的模型分数无效。');
   const out={id:o.id,n:o.n,place:o.place??'',date:o.date,due:o.due??'',checked:o.checked??o.date,flag:!!o.flag};
   for(const k of ['name','src','scores'])if(o[k]!=null)out[k]=o[k];
   for(const k of ['scene','photoId','pred'])if(Number.isInteger(o[k])&&o[k]>=0)out[k]=o[k];
   return out;
  });
  if(value.log.some(s=>!string(s,1000)))throw Error('备份中的操作记录无效。');
  const events=value.events??[];
  if(!Array.isArray(events)||events.length>100||events.some(e=>!e||!date.test(e.day)||!Number.isInteger(e.delta)||Math.abs(e.delta)>999000))throw Error('备份中的数量记录无效。');
  return {items,log:[...value.log],events:events.map(e=>({day:e.day,delta:e.delta}))};
 }
 root.FreshStore={validate};
})(typeof window!=='undefined'?window:globalThis);
