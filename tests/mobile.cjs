/* Actual Chromium touch/mobile emulation, never modifies production inventory. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../cloud/node_modules/playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const base=process.env.FRESHLENS_URL||'http://127.0.0.1:8765';
const shots=path.join(root,'docs/screenshots/mobile');
const output=path.join(root,'tmp/mobile');
(async()=>{
 await fs.mkdir(shots,{recursive:true});await fs.mkdir(output,{recursive:true});
 const browser=process.env.MOBILE_CDP?await chromium.connectOverCDP(process.env.MOBILE_CDP):await chromium.launch({headless:true,channel:'chrome'});
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',acceptDownloads:true});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const layout=[];
 async function checkLayout(label){
  const m=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,width:document.documentElement.scrollWidth,inner:innerWidth}));
  layout.push({label,...m});assert(m.width<=m.viewport+1,JSON.stringify({label,...m}));
 }
 async function shot(name){await page.screenshot({path:path.join(shots,name+'.png'),fullPage:false});}
 try{
 await page.goto(base);await page.locator('#serviceStatus').filter({hasText:'已就绪'}).waitFor();
 await checkLayout('home-390');await shot('01-home-390');
 for(const width of [320,360,390,430,768]){
  await page.setViewportSize({width,height:844});
  for(const route of ['home','stock','history','archive','lab']){
   await page.goto(base+'/#'+route);await page.waitForTimeout(80);await checkLayout(route+'-'+width);
  }
 }
 await page.setViewportSize({width:390,height:844});await page.goto(base+'/#lab');
 await page.locator('[data-fl="tab"][data-flv="4"]').tap();
 for(const width of [320,360,390,430,768]){await page.setViewportSize({width,height:844});await checkLayout('external-'+width);}
 await page.setViewportSize({width:390,height:844});await shot('02-external-390');
 await page.goto(base+'/#home');await page.locator('#modelChoice').waitFor({state:'visible'});await page.locator('#modelVersion').selectOption('domain');
 await page.locator('#file').setInputFiles(path.join(root,'static/10001.jpg'));
 await page.waitForURL('**/#scan');await page.locator('#report').filter({hasText:'外部适配版'}).waitFor();await checkLayout('upload-domain-390');await shot('03-upload-domain-390');
 for(const width of [320,360,390,430,768]){await page.setViewportSize({width,height:844});await checkLayout('upload-form-'+width);assert(Number(await page.locator('#qty').evaluate(e=>getComputedStyle(e).fontSize.replace('px','')))>=16);}
 await page.setViewportSize({width:390,height:844});await page.locator('#selection').scrollIntoViewIfNeeded();await shot('07-confirmation-form-390');
 await page.getByRole('button',{name:'收起提示',exact:true}).tap();assert(await page.locator('#uploadProgress').isHidden());
 await page.locator('#qty').fill('3');await page.locator('#place').fill('移动验收果盘');await page.getByRole('button',{name:'确认入库',exact:true}).tap();
 await page.waitForURL('**/#stock');assert.match(await page.locator('#inventory').innerText(),/3 件/);await checkLayout('stock-with-data-390');await shot('04-inventory-390');
 await page.getByRole('link',{name:'出入记录',exact:true}).tap();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'备份 JSON',exact:true}).tap();const backup=await download;const backupPath=path.join(output,'backup.json');await backup.saveAs(backupPath);
 const json=JSON.parse(await fs.readFile(backupPath,'utf8'));assert.equal(json.inventory.items[0].n,3);
 await page.goto(base+'/#stock');await page.locator('[data-out]').first().tap();await page.getByRole('button',{name:'确认取出',exact:true}).tap();
 assert.match(await page.locator('#inventory').innerText(),/2 件/);
 await page.goto(base+'/#history');await page.locator('#backupFile').setInputFiles(backupPath);await page.getByRole('button',{name:'确认恢复',exact:true}).tap();await page.waitForURL('**/#stock');assert.match(await page.locator('#inventory').innerText(),/3 件/);
 await page.reload();assert.match(await page.locator('#inventory').innerText(),/3 件/);
 await page.goto(base+'/#history');await checkLayout('history-with-data-390');await shot('05-history-390');
 const csv=page.waitForEvent('download');await page.getByRole('button',{name:'导出库存',exact:true}).tap();await (await csv).saveAs(path.join(output,'stock.csv'));
 await page.locator('#backupFile').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"items":[{"id":99}],"log":[]}')});await page.locator('#toast').filter({hasText:'无效'}).waitFor();
 await page.goto(base+'/#stock');assert.match(await page.locator('#inventory').innerText(),/3 件/);
 await page.goto(base+'/#home');await page.locator('#modelVersion').selectOption('original');await page.locator('#file').setInputFiles(path.join(root,'static/10002.jpg'));await page.waitForURL('**/#scan');await page.locator('#report').filter({hasText:'原始版'}).waitFor();
 await page.goto(base+'/#home');await page.locator('#file').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid image')});await page.locator('#retryUpload').waitFor({state:'visible'});assert.match(await page.locator('#uploadDetail').innerText(),/图片无法读取/);await shot('06-invalid-upload-390');
 await page.getByRole('button',{name:'收起提示',exact:true}).tap();
 // One deliberate transport failure; the retry must retain the successful image.
 let requests=0;
 await page.route('**/predict?*',async route=>{requests++;if(requests===2)await route.abort('failed');else await route.continue();});
 await page.locator('#file').setInputFiles([path.join(root,'static/10001.jpg'),path.join(root,'static/10002.jpg')]);await page.locator('#uploadTitle').filter({hasText:'1 张失败'}).waitFor();
 await page.locator('#retryUpload').tap();await page.locator('#uploadTitle').filter({hasText:'1 张成功'}).waitFor();assert.equal(await page.locator('#queue [data-batch]').count(),2);await page.unroute('**/predict?*');
 await page.locator('#uploadProgress').waitFor({state:'hidden',timeout:12000});
 // Native camera hardware is not emulated: verify the mobile capture input path.
 assert.equal(await page.locator('#camera').getAttribute('capture'),'environment');
 await page.locator('#camera').setInputFiles(path.join(root,'static/10003.jpg'));await page.locator('#uploadTitle').filter({hasText:'1 张成功'}).waitFor();await page.locator('#serial').filter({hasText:'上传照片'}).waitFor();
 await page.setViewportSize({width:844,height:390});await page.goto(base+'/#stock');await checkLayout('landscape-stock');
 assert.deepEqual(errors,[]);
 await fs.writeFile(path.join(root,'results/mobile_acceptance.json'),JSON.stringify({passed:true,engine:await browser.version(),environment:'Desktop Chromium mobile/touch emulation, not a physical Android or iOS device',viewports:[320,360,390,430,768],flows:['domain upload','original upload','confirm intake','take out','JSON backup','restore','reload persistence','CSV export','invalid backup rejection without inventory loss','Chinese invalid image feedback','dismissible and auto-collapsing completion','mixed-batch network failure retry preserves success','mobile capture input processing without camera hardware'],layout,consoleErrors:errors},null,2));
 console.log('MOBILE ACCEPTANCE PASSED',layout.length,'layout checks');
 }catch(error){await shot('failure');await fs.writeFile(path.join(output,'failure.txt'),error.stack);console.error(error);process.exitCode=1;}
 finally{await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
