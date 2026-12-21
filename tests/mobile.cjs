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
 assert.deepEqual(await page.locator('nav a').allTextContents(),['我的果篮','测试照片','模型评测','预测档案']);
 assert(await page.locator('#home #pantry').isVisible());assert(await page.locator('#demo').isVisible());
 assert.equal(await page.locator('#home [data-shelf]').count(),0);assert.equal(await page.locator('#home #gallery').count(),0);
 assert.deepEqual((await page.locator('#homeViews button').allTextContents()).map(x=>x.trim()),['果篮库存','出入记录']);
 assert.equal(await page.locator('#homeViews [data-home-tab="stock"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#homeViews [data-home-tab="history"]').getAttribute('aria-pressed'),'false');
 assert(await page.locator('#homeStock').isVisible());assert(await page.locator('#pantry').isVisible());assert(await page.locator('#history').isHidden());
 assert.equal((await page.locator('nav a.on').innerText()).trim(),'我的果篮');
 await page.locator('#homeViews [data-home-tab="history"]').tap();await page.locator('#history').waitFor({state:'visible'});
 assert(await page.locator('#history').isVisible());assert.equal(await page.locator('#homeStock').isVisible(),false);
 assert.equal((await page.locator('nav a.on').innerText()).trim(),'我的果篮');
 assert.equal(await page.locator('#homeViews [data-home-tab="history"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#homeViews [data-home-tab="stock"]').getAttribute('aria-pressed'),'false');
 await page.locator('#homeViews [data-home-tab="stock"]').tap();await page.locator('#homeStock').waitFor({state:'visible'});
 assert(await page.locator('#homeStock').isVisible());assert(await page.locator('#pantry').isVisible());assert(await page.locator('#history').isHidden());
 assert.equal((await page.locator('nav a.on').innerText()).trim(),'我的果篮');
 assert.equal(await page.locator('#homeViews [data-home-tab="stock"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#homeViews [data-home-tab="history"]').getAttribute('aria-pressed'),'false');
 for(const width of [320,360,390,430,768]){
  await page.setViewportSize({width,height:844});
  for(const route of ['home','stock','photos','history','archive','lab','photo/10001','photo/2326']){
   await page.goto(base+'/#'+route);await page.waitForTimeout(120);await checkLayout(route+'-'+width);
  }
 }
 await page.setViewportSize({width:390,height:844});
 await page.goto(base+'/#photos');await page.locator('#photos').waitFor({state:'visible'});
 assert.equal(await page.locator('#home').isVisible(),false);assert.equal(await page.locator('#photos #views button').count(),2);
 assert.deepEqual((await page.locator('#photos #views button').allTextContents()).map(x=>x.replace(/\s+/g,' ').trim()),['果篮照片 24','测试样图 60']);
 assert.equal(await page.locator('#views button[data-shelf="fruit"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#gallery [data-act="bulkAdd"]').count(),0);assert.equal(await page.getByRole('button',{name:/批量入库/}).count(),0);
 assert.equal((await page.locator('.photoSource').innerText()).trim(),'数据来源：Wikimedia Commons 的真实照片');
 await page.locator('#views button[data-shelf="test"]').tap();
 await page.locator('.photoSource').filter({hasText:'Fresh and Rotten Fruits的公开测试集'}).waitFor();
 assert.equal(await page.locator('#views button[data-shelf="test"]').getAttribute('aria-pressed'),'true');
 assert.equal((await page.locator('.photoSource').innerText()).trim(),'数据来源：Fresh and Rotten Fruits的公开测试集');
 assert.equal(await page.locator('#gallery [data-gallery-error]').count(),4);
 const agreed=await page.evaluate(()=>catalogue.filter(i=>new Set(examples[i].scores.map(top1)).size===1).length);
 await page.locator('#gallery [data-gallery-match="2"]').tap();
 assert.equal(await page.locator('#gallery [data-sample]').count(),agreed);
 assert.match(await page.locator('#gallery [data-gallery-match="2"]').innerText(),/四者一致/);
 await page.locator('#gallery [data-gallery-match="0"]').tap();
 await page.locator('#gallery [data-gallery-fruit="0"]').tap();
 await page.waitForTimeout(60);
 assert.equal(await page.locator('#gallery [data-gallery-fruit="0"]').getAttribute('aria-pressed'),'true');
 const targetSample=page.locator('#gallery [data-sample]').nth(3);
 await targetSample.scrollIntoViewIfNeeded();
 const returnY=await page.evaluate(()=>window.scrollY);
 await targetSample.tap();
 await page.waitForURL('**/#photo/*');
 await page.locator('#photo').waitFor({state:'visible'});
 assert.equal(await page.locator('#scan').isVisible(),false);
 assert.match(page.url(),/#photo\/\d+$/);
 assert.equal(await page.locator('#photo #selection,#photo #add,#photo #take,#photo #qty,#photo [data-operation]').count(),0);
 assert.doesNotMatch((await page.locator('#photo button').allTextContents()).join('|'),/入库|取出|复查/);
 assert.equal(await page.locator('#photo #detailCompare .modelRow').count(),4);
 assert.equal(await page.locator('#photo #detailTrace table tbody tr').count(),6);
 assert.deepEqual((await page.locator('#photo #detailModes [data-detail-view]').allTextContents()).map(x=>x.trim()),['原图','关注位置','对照']);
 assert.deepEqual((await page.locator('#photo [data-detail-filter]').allTextContents()).map(x=>x.trim()),['原图','弱光','过亮','加框','斑点','遮挡']);
 assert.match(await page.locator('#photoBrowse span').innerText(),/\/ 20\s*$/);
 await page.locator('#photo #detailModes [data-detail-view="heat"]').tap();
 assert.equal(await page.locator('#photo #detailOverlay').isVisible(),true);
 await page.locator('#photo #detailModes [data-detail-view="split"]').tap();
 assert.equal(await page.locator('#photo #detailCut').isVisible(),true);
 await page.locator('#photo [data-detail-filter="dim"]').tap();
 await page.locator('#photo [data-detail-filter="dim"].on').waitFor();
 await page.locator('#photo #detailModes [data-detail-view="raw"]').filter({hasText:'扰动图'}).waitFor();
 await page.locator('#photo [data-act="photoBack"]').filter({hasText:'← 测试照片'}).tap();
 await page.waitForURL('**/#photos');await page.locator('#photos').waitFor({state:'visible'});
 assert.equal(await page.locator('#views button[data-shelf="test"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#gallery [data-gallery-fruit="0"]').getAttribute('aria-pressed'),'true');
 await page.waitForTimeout(120);
 assert(Math.abs(await page.evaluate(()=>window.scrollY)-returnY)<=2,'photoBack should restore the list scroll position');
 await page.locator('#views button[data-shelf="fruit"]').tap();
 assert.equal(await page.locator('#views button[data-shelf="fruit"]').getAttribute('aria-pressed'),'true');
 await page.goto(base+'/#home');await page.locator('#home').waitFor({state:'visible'});
 await page.goto(base+'/#test');await page.waitForTimeout(80);await page.locator('#photos').waitFor({state:'visible'});
 assert.equal(await page.locator('#views button[data-shelf="test"]').getAttribute('aria-pressed'),'true');
 await page.goto(base+'/#stock');assert(await page.locator('#home').isVisible());assert(await page.locator('#pantry').isVisible());assert(await page.locator('#homeStock').isVisible());assert(await page.locator('#history').isHidden());
 assert.equal(await page.locator('#homeViews [data-home-tab="stock"]').getAttribute('aria-pressed'),'true');
 await page.goto(base+'/#history');await page.locator('#history').waitFor({state:'visible'});assert(await page.locator('#home').isVisible());assert(await page.locator('#homeStock').isHidden());
 assert.equal(await page.locator('#homeViews [data-home-tab="history"]').getAttribute('aria-pressed'),'true');assert.equal((await page.locator('nav a.on').innerText()).trim(),'我的果篮');
 await checkLayout('history-direct-390');
 await page.goto(base+'/#photo/10001');await page.locator('#photo').waitFor({state:'visible'});
 assert.equal((await page.locator('#photoTitle').innerText()).trim(),'实景 01');
 assert.equal(await page.locator('#scan').isVisible(),false);
 assert.equal((await page.locator('nav a.on').innerText()).trim(),'测试照片');
 await page.goto(base+'/#photo/2326');await page.locator('#photo').waitFor({state:'visible'});
 assert.equal((await page.locator('#photoTitle').innerText()).trim(),'TEST / 2326');
 await page.locator('#photoBrowse [data-act="photoNext"]').tap();
 await page.waitForURL('**/#photo/2296');await page.locator('#photoTitle').filter({hasText:'TEST / 2296'}).waitFor();
 await page.locator('#photoBrowse [data-act="photoPrev"]').tap();
 await page.waitForURL('**/#photo/2326');await page.locator('#photoTitle').filter({hasText:'TEST / 2326'}).waitFor();
 await page.goto(base+'/#photo/99999');await page.waitForURL('**/#photos');await page.locator('#photos').waitFor({state:'visible'});
 await page.goto(base+'/#scan');await page.waitForURL('**/#home');assert(await page.locator('#home').isVisible());
 await page.setViewportSize({width:390,height:844});await page.goto(base+'/#lab');
 for(const tab of ['模型对照','拍摄条件','重复照片','训练方法','公开测试集测试']){
  await page.getByRole('button',{name:tab,exact:true}).tap();
  assert.doesNotMatch(await page.locator('#fl-body').innerText(),/改进版/);
 }
 assert.equal(await page.locator('#fl-conf [data-fl="matrix"]').count(),3);
 assert.equal(await page.locator('#lab .externalCard').first().locator('tbody tr').count(),3);
 await page.locator('[data-fl="matrix"][data-flv="2"]').tap();
 assert.equal(await page.locator('#fl-conf [data-fl="cell"]').count(),36);
 for(const width of [320,390,768]){await page.setViewportSize({width,height:844});await checkLayout('kaggle-'+width);}
 await page.locator('#fl-conf [data-fl="cell"][data-flv="18"]').tap();
 await page.waitForURL('**/#archive');
 assert.equal(await page.locator('#which').inputValue(),'2');
 assert.equal(await page.evaluate(()=>filtered.length),46);
 await page.locator('#which').selectOption('3');
 assert.equal(await page.evaluate(()=>filtered.length),163);
 await page.goto(base+'/#lab');
 await page.getByRole('button',{name:'模型对照',exact:true}).tap();
 await page.getByRole('button',{name:'线性探针',exact:true}).last().tap();
 await page.locator('#fl-conf [data-fl="cell"][data-flv="0"]').tap();
 await page.waitForURL('**/#archive');
 assert.equal(await page.locator('#which').inputValue(),'4');
 await page.goto(base+'/#lab');
 await page.getByRole('button',{name:'实拍测试',exact:true}).tap();
 await page.locator('.householdCard').waitFor({state:'visible'});
 assert.equal(await page.locator('#lab table').first().locator('th sup').textContent(),'*');
 assert.equal(await page.locator('#lab table sup').count(),1);
 assert.match(await page.locator('.householdCard .scroll + #domainNote').innerText(),/^\* .*二次微调.*L2 正则化.*Sultana 2022.*714 张用于训练.*236 张用于选择模型.*243 张只用于测试/s);
 for(const width of [320,360,390,430,768]){await page.setViewportSize({width,height:844});await checkLayout('external-'+width);}
 await page.setViewportSize({width:390,height:844});await shot('02-external-390');
 await page.goto(base+'/#home');assert.equal(await page.locator('#modelVersion').count(),0);
 await page.locator('#file').setInputFiles(path.join(root,'static/10001.jpg'));
 await page.waitForURL('**/#scan');await page.locator('#report').filter({hasText:'改进版'}).waitFor();assert.equal((await page.locator('#scan [data-act="back"]').innerText()).trim(),'← 我的果篮');assert.equal(await page.locator('#scan .tray').count(),0);assert.equal(await page.locator('#scan [data-act="samples"]').count(),0);assert.equal(await page.locator('#scan #strip').count(),0);assert.equal(await page.locator('#scan #browse').count(),0);await checkLayout('upload-domain-390');await shot('03-upload-domain-390');
 for(const width of [320,360,390,430,768]){await page.setViewportSize({width,height:844});await checkLayout('upload-form-'+width);assert(Number(await page.locator('#qty').evaluate(e=>getComputedStyle(e).fontSize.replace('px','')))>=16);}
 assert.equal(await page.locator('#compare .modelRow').count(),4);
 assert.equal(await page.evaluate(()=>Number($('kindFruit').value)+3*Number($('condition').value)===top1(current.clean.scores[3])),true);
 await page.setViewportSize({width:390,height:844});await page.locator('#selection').scrollIntoViewIfNeeded();assert.equal((await page.locator('#confirm').innerText()).trim(),'确认入库');await shot('07-confirmation-form-390');
 await page.getByRole('button',{name:'收起提示',exact:true}).tap();assert(await page.locator('#uploadProgress').isHidden());
 await page.locator('#qty').fill('3');await page.locator('#place').fill('移动验收果盘');await page.getByRole('button',{name:'确认入库',exact:true}).tap();
 await page.waitForURL('**/#home');assert.match(await page.locator('#inventory').innerText(),/3 件/);await checkLayout('home-with-data-390');await shot('04-inventory-390');
 await page.locator('#homeViews [data-home-tab="history"]').tap();await page.locator('#history').waitFor({state:'visible'});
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
 await page.goto(base+'/#home');await page.locator('#file').setInputFiles(path.join(root,'static/10002.jpg'));await page.waitForURL('**/#scan');await page.locator('#report').filter({hasText:'改进版'}).waitFor();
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
 await fs.writeFile(path.join(root,'results/mobile_acceptance.json'),JSON.stringify({passed:true,engine:await browser.version(),environment:'Desktop Chromium mobile/touch emulation, not a physical Android or iOS device',viewports:[320,360,390,430,768],flows:['home stock/history subpages and nav highlight','photos tabs, sources, independent detail view, perturbations, filters and scroll return','direct photo routes, invalid photo fallback, prev/next navigation and #scan fallback','four-model upload with domain autofill','confirm intake','take out','JSON backup','restore','reload persistence','CSV export','invalid backup rejection without inventory loss','Chinese invalid image feedback','dismissible and auto-collapsing completion','mixed-batch network failure retry preserves success','mobile capture input processing without camera hardware'],layout,consoleErrors:errors},null,2));
 console.log('MOBILE ACCEPTANCE PASSED',layout.length,'layout checks');
 }catch(error){await shot('failure');await fs.writeFile(path.join(output,'failure.txt'),error.stack);console.error(error);process.exitCode=1;}
 finally{await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
