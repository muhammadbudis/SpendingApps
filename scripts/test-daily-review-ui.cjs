// No real financial data: fixture only, synthetic IndexedDB test namespaces.
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs'),{chromium}=require('playwright'),{preview}=require('./preview.cjs');
const server=http.createServer(preview),version=require('../version.json').version;
const td='2026-12-29', yesterday='2026-12-28';
const errors=[],unexpected=[],shots=process.env.RAGAD_DAILY_REVIEW_SHOTS;
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 const setup=async(width,lang)=>{
  const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Jakarta'});
  await ctx.route('**/*',r=>{const q=r.request();if(q.url().startsWith(origin+'/')&&['GET','HEAD'].includes(q.method())&&!q.url().includes('/api/'))return r.continue();unexpected.push(q.url());return r.abort()});
  const p=await ctx.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
  await p.clock.setFixedTime(new Date('2026-12-29T19:00:00+07:00'));
  await p.addInitScript(({version,lang})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{version,lang});
  return {ctx,p};
 };
 const card=p=>p.locator('#daily-review');
 const status=(p,s)=>p.locator('#daily-review-status[data-state="'+s+'"]').waitFor();
 const open=async p=>{await card(p).waitFor();if(await p.locator('#daily-review-details').getAttribute('open')===null)await p.locator('#daily-review-details > summary').click();await p.locator('#daily-review-confirm').waitFor()};
 const more=async p=>{if(await p.locator('#daily-review-more').getAttribute('open')===null)await p.locator('#daily-review-more summary').click()};
 const mark=async p=>{assert.equal(await p.locator('.daily-review-check input').count(),0);assert(await p.locator('#daily-review-confirm').isEnabled());await p.locator('#daily-review-confirm').click();await status(p,'reviewed');};
 const go=async(p,route)=>{await p.evaluate(r=>location.hash=r,route);await p.waitForSelector('html[data-route="'+route+'"]')};
 try {
  for(const [width,lang] of [[390,'id'],[390,'en'],[1440,'id'],[1440,'en']]){
   const {ctx,p}=await setup(width,lang);
   await p.goto(origin+'/index.html?start=1#home');await p.locator('#wl-skip').waitFor({state:'visible'});await p.locator('#wl-skip').click();await p.locator('#welcome').waitFor({state:'hidden'});
   await status(p,'open');await open(p);
   assert.match(await card(p).innerText(),lang==='en'?/No records yet|Amounts and record counts are hidden/:/Belum ada catatan|Nominal dan jumlah catatan disembunyikan/);
   await p.evaluate(async()=>{
    const s=app.state, row=(id,type,amount,category,date='2026-12-29')=>({id,type,amount,category,date,wallet:'Synthetic wallet',subcategory:'',toWallet:type==='transfer'?'Savings fixture':'',note:'synthetic '+id,createdAt:1});
    s.settings.hide=false;s.settings.autoHide=false;s.revealed=true;
    const items=[row('income','income',120000,'Pemasukan'),row('expense','expense',35000,'Kebutuhan'),row('transfer','transfer',12000,'Tabungan'),row('opening','income',99999,'Saldo Awal'),row('y','expense',25000,'Kebutuhan','2026-12-28'),row('future','expense',98765,'Kebutuhan','2026-12-30')];
    await app.db.commitLedger(items,{replace:true});s.items=items;app.render();
   });
   await status(p,'open');await open(p);
   assert.deepEqual(await p.locator('.daily-review-totals strong').allTextContents().then(a=>a.map(x=>x.replace(/\D/g,''))),['35000','120000']);
   assert.doesNotMatch(await card(p).innerText(),/99[.,]?999|98[.,]?765/);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   if(shots){fs.mkdirSync(shots,{recursive:true});await card(p).screenshot({path:path.join(shots,'daily-review-'+width+'-'+lang+'.png')});}
   const before=await p.evaluate(async()=>await app.db.getAll());
   assert.equal(await p.locator('#daily-review-more').getAttribute('open'),null);
   await mark(p);
   const marker=await p.evaluate(async()=>app.db.getKV('dailyReviewV1:2026-12-29'));
   assert.deepEqual(Object.keys(marker).sort(),['fingerprint','version']);
   assert.match(marker.fingerprint,/^[a-f0-9]{64}$/);
   assert.deepEqual(await p.evaluate(async()=>app.db.getAll()),before);
   await p.evaluate(()=>app.render());await status(p,'reviewed');await open(p);
   await more(p);await p.locator('#daily-review-date').selectOption(yesterday);await status(p,'open');
   assert.equal((await p.locator('.daily-review-totals strong').first().innerText()).replace(/\D/g,''),'25000');
   await p.locator('#daily-review-view').click();await p.waitForSelector('html[data-route="tx"]');
   assert.deepEqual(await p.evaluate(()=>[app.state.filter.from,app.state.filter.to]),[yesterday,yesterday]);
   await go(p,'home');await status(p,'reviewed');await open(p);await more(p);await p.locator('#daily-review-date').selectOption(yesterday);await status(p,'open');
   await p.locator('#daily-review-add').click();await p.locator('#sheet[open]').waitFor();await p.keyboard.press('Escape');await p.locator('#sheet[open]').waitFor({state:'hidden'});
   assert.deepEqual(await p.evaluate(async()=>app.db.getAll()),before);
   await p.evaluate(()=>{app.state.items.find(t=>t.id==='expense').amount=36000;app.render()});await status(p,'changed');await open(p);
   assert(await p.locator('#daily-review-confirm').isEnabled());
   await mark(p);
   await p.evaluate(()=>{app.state.settings.hide=true;app.render()});await status(p,'reviewed');await open(p);
   assert.equal(await p.locator('.daily-review-totals').count(),0);assert.doesNotMatch(await card(p).innerText(),/120[.,]?000|36[.,]?000|12[.,]?000/);
   await p.evaluate(()=>{app.state.settings.hide=false;app.state.sharedWorkspace=true;app.state.privateWallets=['Private wallet'];app.state.items.push({id:'secret',type:'expense',date:'2026-12-29',amount:876543,category:'Kebutuhan',wallet:'Private wallet',note:'PRIVATE FIXTURE',privacy:'private'});app.render()});
   await open(p);assert.doesNotMatch(await card(p).innerText(),/876[.,]?543|PRIVATE FIXTURE/);
   // Switch namespace while a mounted card exists; stale UI cannot write into the new workspace.
   await p.evaluate(async()=>{app.state.sharedWorkspace=false;app.render()});await open(p);
   await p.evaluate(async()=>{const db=await import('/js/core/db.js');db.useNamespace('synthetic-alternate');});
   await p.locator('#daily-review-confirm').evaluate(b=>{b.disabled=false;b.click()});
   assert.equal(await p.evaluate(async()=>app.db.getKV('dailyReviewV1:2026-12-29')),undefined);
   await p.evaluate(async()=>{(await import('/js/core/db.js')).useNamespace('');app.state.items=[];app.render()});await status(p,'changed');await open(p);
   // Empty day: only explicit confirmation permits reviewed status.
   await more(p);await p.locator('#daily-review-date').selectOption('2026-12-27');await status(p,'open');await mark(p);
   // Same namespace, identical empty dates: a personal marker cannot close the shared day.
   await p.evaluate(()=>{app.state.sharedWorkspace=true;app.render()});await open(p);
   await more(p);await p.locator('#daily-review-date').selectOption('2026-12-27');await status(p,'open');await mark(p);
   assert.equal(await p.evaluate(async()=> (await app.db.getKV('dailyReviewV1:shared:2026-12-27')).version),1);
   await p.evaluate(()=>{app.state.sharedWorkspace=false;app.render()});await open(p);
   await more(p);await p.locator('#daily-review-date').selectOption('2026-12-27');await status(p,'reviewed');
   const download=p.waitForEvent('download');await more(p);await p.locator('#daily-review-remind').click();const cal=await download;const ics=fs.readFileSync(await cal.path(),'utf8');assert.match(ics,/RRULE:FREQ=DAILY/);assert.match(ics,/DTSTART:20261230T200000/);assert.doesNotMatch(ics,/wallet|private|fixture|Rp/i);assert.match(ics,/SUMMARY:(Tinjau catatan Ragad|Review Ragad records)\r\n/);
   await p.clock.setFixedTime(new Date('2026-12-30T00:30:00+07:00'));await p.evaluate(()=>app.render());await status(p,'open');await open(p);assert.equal(await p.locator('#daily-review-date').inputValue(),'2026-12-30');
   await ctx.close();
  }
  // A demo marker is stored in the demo IndexedDB root only.
  const {ctx,p}=await setup(390,'id');await p.goto(origin+'/index.html?demo=1#home');await status(p,'open');await open(p);await mark(p);
  await p.goto(origin+'/index.html?start=1#home');await p.locator('#wl-skip').waitFor({state:'visible'});await p.locator('#wl-skip').click();await p.locator('#welcome').waitFor({state:'hidden'});await status(p,'open');
  assert.equal(await p.evaluate(async()=>app.db.getKV('dailyReviewV1:2026-12-29')),undefined);await ctx.close();
 }finally{await browser.close();await new Promise(r=>server.close(r));}
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log('PASS daily review UI: responsive ID/EN, local confirmation, date links, changed ledger, hidden amounts, shared isolation, stale workspace, empty day, calendar, rollover, demo isolation.');
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
