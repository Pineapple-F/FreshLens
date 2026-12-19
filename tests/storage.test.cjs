const test=require('node:test');
const assert=require('node:assert/strict');
require('../static/storage.js');
const valid=()=>({items:[{id:0,n:3,date:'2026-12-19',place:'果盘'}],log:[]});
test('legacy inventories retain quantities and receive optional defaults',()=>{
 const r=FreshStore.validate(valid());assert.equal(r.items[0].n,3);assert.deepEqual(r.events,[]);
});
test('export envelope round trips without importing arbitrary properties',()=>{
 const input=valid();input.items[0].unexpected='discard';
 const r=FreshStore.validate({format:'freshlens-backup',version:1,inventory:input});
 assert.equal(r.items[0].unexpected,undefined);assert.equal(r.items[0].id,0);
});
for(const n of [0,-1,1000,1.5,Infinity])test('invalid quantity '+n+' is rejected',()=>{
 const input=valid();input.items[0].n=n;assert.throws(()=>FreshStore.validate(input));
});
test('an unsupported backup version cannot replace stock',()=>{
 assert.throws(()=>FreshStore.validate({format:'freshlens-backup',version:99,inventory:valid()}));
});
test('non-image thumbnail and malformed events are rejected',()=>{
 const input=valid();input.items[0].src='javascript:alert(1)';assert.throws(()=>FreshStore.validate(input));
 const other=valid();other.events=[{day:'today',delta:1}];assert.throws(()=>FreshStore.validate(other));
});
