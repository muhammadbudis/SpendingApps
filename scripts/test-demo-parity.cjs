const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const {chromium}=require('playwright');
const {preview}=require('./preview.cjs');
const server=http.createServer(preview);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 try{
  const ctx=await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Jakarta'});
  const unexpected=[],errors=[];
  await ctx.route('**/*',r=>{const req=r.request(),url=new URL(req.url());if(url.origin===origin&&['GET','HEAD'].includes(req.method())&&!url.pathname.startsWith('/api/'))return r.continue();unexpected.push(req.method()+' '+req.url());return r.abort()});
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/index.html?start=1');
  await p.locator('#wl-skip').waitFor();await p.locator('#wl-skip').click();
  await p.waitForFunction(()=>window.app?.state.startedFree===true);
  const go=async r=>{await p.evaluate(r=>location.hash=r,r);await p.waitForSelector('html[data-route="'+r+'"]')};
  const realNav=await p.locator('#nav .rag-nav-scroll a').evaluateAll(els=>els.map(x=>x.getAttribute('href')));
  for(const r of ['reports','goals','family','calendar','maintenance','couple']){
   await go(r);await p.waitForSelector('#page .empty');
   assert.match(await p.locator('#page .empty p').innerText(),/paket |Available with /);
  }
  for(const r of ['zakat','advisor','integrations']){await go(r);await p.locator('.premium-lock a[href*="demo=1#'+r+'"]').waitFor();}
  await p.evaluate(async()=>{await app.db.putMany([{id:'personal-test-demo-parity',date:'2026-01-01',type:'income',amount:123456,wallet:'Private test',category:'Pemasukan',subcategory:'Gaji',note:'Only local account',createdAt:0,tags:[]}])});
  // Exercise the existing legacy-entitled PNG export in the isolated test only.
  await p.evaluate(async()=>{app.state.startedFree=false;app.state.items=await app.db.getAll();});await go('reports');
  await p.locator('.report-switch button:last-child').click();
  await p.locator('#save-good:enabled').waitFor();
  const [file]=await Promise.all([p.waitForEvent('download'),p.locator('#save-good').click()]);
  assert.equal(file.suggestedFilename(),'ragad-kebaikan.png');
  assert.equal(fs.readFileSync(await file.path()).subarray(1,4).toString(),'PNG');
  await p.goto(origin+'/index.html?demo=1#home');
  await p.locator('#safe-spend-card').waitFor();
  await p.locator('#try-income').waitFor();
  assert.equal(await p.locator('#week-review-open').count(),1,'demo home should match real dashboard');
  const demoNav=await p.locator('#nav .rag-nav-scroll a').evaluateAll(els=>els.map(x=>x.getAttribute('href')));
  assert(realNav.every(href=>demoNav.includes(href)),'every real menu is discoverable');
  for(const [r,tier] of Object.entries({reports:'basic',goals:'basic',family:'premium',calendar:'premium',maintenance:'premium',couple:'premium',automation:'premium',advisor:'premium',integrations:'unavailable',zakat:'premium',data:'preview'})){
   assert.equal(await p.locator('#nav a[href="#'+r+'"] .nav-tier').getAttribute('data-tier'),tier);
  }
  const sampleCount=await p.evaluate(()=>app.state.items.length);
  assert(sampleCount>5);assert.equal(await p.evaluate(()=>app.state.items.some(t=>t.id==='personal-test-demo-parity')),false);
  for(const [r,selector] of [['reports','#export-btn'],['goals','#tb-goal'],['calendar','#event-save'],['maintenance','#maintenance-save'],['couple','#moment-save'],['data','#file'],['advisor','#ta-send']]){
    await go(r);await p.locator('.demo-route-note').first().waitFor();
    if(r==='couple')await p.locator('#moment-form').locator('..').evaluate(el=>el.open=true);
    await p.locator(selector).waitFor({state:'attached'});
    assert.equal(await p.locator(selector).isDisabled(),true,r+' should lock operational controls');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  }
  await go('reports');await p.locator('.report-switch button:last-child').click();await p.locator('#save-good:disabled').waitFor();assert.equal(await p.locator('#share-good').isHidden(),true);
  await go('tx');await p.locator('#tx-inbox-open').click();await p.locator('#tx-telegram-link').waitFor();assert.match(await p.locator('#tx-telegram-link').innerText(),/Belum aktif|Not active/);await p.locator('[data-inbox-close]').click();
  await go('goals');assert.equal(await p.locator('[data-edit]').first().isDisabled(),true);
  await go('family');await p.waitForSelector('.shared-wallet-panel');assert.match(await p.locator('.shared-wallet-panel').innerText(),/Belum aktif|Not active/);
  await go('advisor');await p.locator('.ta-card').first().click();await p.locator('.ta-demo-response').waitFor();assert.match(await p.locator('.ta-demo-response').innerText(),/bukan jawaban AI asli|not a real AI answer/);assert.equal(await p.locator('#ta-coin-btn').isDisabled(),true);
  await go('automation');await p.waitForSelector('.auto-sample input');await p.locator('.auto-sample input').fill('2027-01-01');assert((await p.locator('.auto-sample output').innerText()).length>0);assert.equal(await p.locator('#new-rule').count(),0);
  await go('integrations');await p.waitForSelector('#telegram-settings');assert.equal(await p.locator('#telegram-open').count(),0);assert.match(await p.locator('#telegram-settings').innerText(),/belum dibuka|not open yet/i);
  await go('zakat');assert(await p.locator('[data-charity=mal]').isDisabled());assert(await p.locator('#tracker button').isDisabled());const fitrah=p.locator('#fitrah');await fitrah.locator('..').evaluate(el=>el.open=true);
  await fitrah.locator('#zk-people').fill('3');await fitrah.locator('#zk-rice').fill('2.5');await fitrah.locator('#zk-fitrah').fill('45000');assert.equal(await fitrah.locator('button[type=submit],button:not([type])').last().isDisabled(),true);assert.equal(await fitrah.locator('#zk-reminder').isDisabled(),true);assert.match(await p.locator('.fitrah-preview').innerText(),/Premium/);
  assert.equal(await p.evaluate(()=>app.state.items.length),sampleCount);
  await p.setViewportSize({width:360,height:800});
  await go('home');await p.locator('#menu-btn').click();
  for(const r of ['advisor','automation','data','integrations'])assert.equal(await p.locator('#drawer a[href="#'+r+'"]').count(),1);
  await p.keyboard.press('Escape');
  await p.evaluate(()=>localStorage.setItem('lang','en'));
  await p.goto(origin+'/index.html?demo=1#advisor');await p.reload();
  await p.locator('.demo-route-note').first().waitFor();assert.match(await p.locator('.demo-route-note').first().innerText(),/Premium.*Demo preview/s);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
  await p.goto(origin+'/index.html#reports');await p.waitForSelector('#page .empty');
  assert.equal(await p.evaluate(()=>app.state.items.some(t=>t.id==='personal-test-demo-parity')),true,'real ledger unchanged');
  assert.equal(await p.evaluate(()=>app.state.items.some(t=>t.id.startsWith('demo-'))),false);
  console.log('PASS: real navigation parity, actual dashboard, plan badges, locked preview actions, explicit AI and Telegram status, demo-only sample storage, mobile bilingual and no backend calls.');
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
