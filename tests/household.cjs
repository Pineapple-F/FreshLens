/* Verify scene results, source photos, CSV export and responsive static build. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../cloud/node_modules/playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const base=process.env.FRESHLENS_STATIC_URL||'http://127.0.0.1:8892';
const shots=path.join(root,'docs/screenshots/household');
const measured=JSON.parse(require('node:fs').readFileSync(path.join(root,'results/household_scene.json'),'utf8'));
const pc=x=>(x*100).toFixed(2)+'%';
(async()=>{
 let server,browser;
 const errors=[],layouts=[];
 try{
  if(!process.env.FRESHLENS_STATIC_URL){
   const python=process.env.FRESHLENS_PYTHON||(process.platform==='win32'?path.join(root,'.venv/Scripts/python.exe'):'python3');
   server=spawn(python,['-m','http.server','8892','--bind','127.0.0.1','--directory',path.join(root,'cloud/dist')],{windowsHide:true,stdio:'ignore'});
  }
  let ready=false;
  for(let i=0;i<40;i++){
   try{if((await fetch(base)).ok){ready=true;break;}}catch{}
   await new Promise(resolve=>setTimeout(resolve,150));
  }
  assert(ready,'Static build server did not start');
  const chrome=process.env.FRESHLENS_CHROME||(process.platform==='win32'?path.join(process.env.ProgramFiles||'C:/Program Files','Google/Chrome/Application/chrome.exe'):null);
  browser=await chromium.launch({headless:true,chromiumSandbox:true,...(chrome?{executablePath:chrome}:{channel:'chrome'})});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.status()>=400&&response.url().startsWith(base))errors.push(response.status()+' '+response.url());});
  await fs.mkdir(shots,{recursive:true});
  await page.goto(base+'/#lab',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'实拍测试',exact:true}).click();
  const card=page.locator('.householdCard');
  await card.getByRole('heading',{name:'家庭场景照片测试',exact:true}).waitFor();
  assert.equal(await card.locator('.externalCount strong').innerText(),'240');
  assert.deepEqual(await card.locator('.externalClasses b').allTextContents(),Array(6).fill('40'));
  assert.equal(await card.locator('.householdGallery figure').count(),12);
  const rows=card.locator('table').first().locator('tbody tr');
  assert.equal(await rows.count(),4);
  for(const [i,key] of ['cnn','zero','lora','domain'].entries()){
   const values=await rows.nth(i).locator('td').allTextContents();
   assert.deepEqual(values,['macro','recall','fpr'].map(metric=>pc(measured.methods[key][metric])));
  }
  for(const width of [320,360,390,430,768,1280]){
   await page.setViewportSize({width,height:900});
   for(const open of [false,true]){
    await card.locator('details').evaluate((element,value)=>{element.open=value;},open);
    const layout=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
    layouts.push({width,details_open:open,...layout});
    assert(layout.scroll<=layout.viewport+1,JSON.stringify(layout));
   }
  }
  await card.locator('details').evaluate(element=>{element.open=false;});
  for(const img of await card.locator('img').all()){
   await img.scrollIntoViewIfNeeded();
   await img.evaluate(element=>element.decode());
   assert(await img.evaluate(element=>element.naturalWidth>0));
  }
  const downloadEvent=page.waitForEvent('download');
  await card.getByRole('link',{name:'下载照片清单 ↓'}).click();
  const download=await downloadEvent;
  const csv=await fs.readFile(await download.path(),'utf8');
  assert.equal(csv.trim().split(/\r?\n/).length,241);
  assert(csv.includes('Sultana')||csv.includes('sultana2022'));
  assert(csv.includes('fruitvision2025'));
  await page.setViewportSize({width:1280,height:960});
  await card.screenshot({path:path.join(shots,'01-household-desktop.png')});
  await page.setViewportSize({width:390,height:844});
  await card.screenshot({path:path.join(shots,'02-household-mobile.png')});
  await card.locator('details').evaluate(element=>{element.open=true;});
  await card.locator('details').screenshot({path:path.join(shots,'03-household-sources-mobile.png')});
  const offline=await context.newPage();
  offline.on('pageerror',error=>errors.push('offline: '+error.message));
  await offline.goto(require('node:url').pathToFileURL(path.join(root,'cloud/offline.html')).href+'#lab',{waitUntil:'domcontentloaded'});
  await offline.getByRole('button',{name:'实拍测试',exact:true}).click();
  const offlineCard=offline.locator('.householdCard');
  assert.equal(await offlineCard.locator('img').count(),12);
  for(const img of await offlineCard.locator('img').all()){
   assert((await img.getAttribute('src')).startsWith('data:image/'));
   await img.scrollIntoViewIfNeeded();await img.evaluate(element=>element.decode());
  }
  assert.equal(await offlineCard.getByRole('link',{name:'下载照片清单 ↓'}).count(),0);
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(root,'results/household_acceptance.json'),JSON.stringify({passed:true,browser:await browser.version(),mode:'static build, Chrome touch emulation',layout_checks:layouts.length,layouts,preview_photos_loaded:12,offline_preview_photos_loaded:12,csv_records:240,model_rows_verified:4,errors,screenshots:['01-household-desktop.png','02-household-mobile.png','03-household-sources-mobile.png']},null,2)+'\n');
  console.log('HOUSEHOLD_BROWSER_PASSED',layouts.length,'layout checks; 12 photos; 240 CSV rows; measured scores match.');
 }finally{
  if(browser)await browser.close();
  if(server)server.kill();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
