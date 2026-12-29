const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const {preview}=require('./preview.cjs');
const server=http.createServer(preview);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
 const errors=[],unexpected=[];
 const capture=async(p,name)=>{if(process.env.SIGNATURE_SHOTS){fs.mkdirSync(process.env.SIGNATURE_SHOTS,{recursive:true});await p.screenshot({path:path.join(process.env.SIGNATURE_SHOTS,name+'.png')});}};
 const checkWidth=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 try{
  for(const width of [390,1440])for(const lang of ['id','en']){
   const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,timezoneId:'Asia/Jakarta',serviceWorkers:'block',reducedMotion:'reduce'});
   await ctx.route('**/*',r=>{const req=r.request();if(req.url().startsWith(origin+'/')&&['GET','HEAD'].includes(req.method())&&!req.url().includes('/api/'))return r.continue();unexpected.push(req.method()+' '+req.url());return r.abort()});
   const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(lang=>localStorage.setItem('lang',lang),lang);
   const go=async r=>{await p.evaluate(r=>{location.hash=r},r);await p.waitForSelector('html[data-route="'+r+'"]');};
   await p.goto(origin+'/index.html?demo=1#zakat');const nisab=p.locator('.nisab-snapshot');
   await nisab.waitFor();
   assert.match(await nisab.innerText(),lang==='id'?/Harga contoh \(simulasi\)/:/Sample price \(simulation\)/);
   const expected=await p.evaluate(async()=>{const {tracking}=await import('/js/features/zakat.js');const {locale}=await import('/js/core/i18n.js');const {nf}=await import('/js/core/format.js');const z=tracking();return [z.pct.toLocaleString(locale(),{maximumFractionDigits:1})+'%',nf().format(z.wealth),nf().format(z.nisab),Math.min(100,z.pct)]});
   assert.equal(await nisab.locator('.nisab-snapshot-progress strong').innerText(),expected[0]);
   assert.equal(await nisab.locator('.nisab-snapshot-values dd').first().innerText(),expected[1]);
   assert.equal(await nisab.locator('.nisab-snapshot-values dd').last().innerText(),expected[2]);
   assert.equal(Number(await nisab.locator('progress').getAttribute('value')),expected[3]);
   assert(await p.locator('[data-charity=mal]').isDisabled());
   await checkWidth(p);await capture(p,'after-zakat-'+width+'-'+lang);
   await p.locator('#journey-fitrah').click();
   assert.equal(await p.locator('#fitrah').evaluate(el=>el.closest('details').open),true);
   assert(await p.locator('#fitrah button').isDisabled());
   assert.equal(await p.locator('.journey-examples a[href="#budgets"]').count(),1);
   await p.evaluate(()=>{app.state.settings.hide=true;app.render()});await nisab.waitFor();
   assert.equal(await nisab.locator('progress').count(),0);assert.equal(await nisab.locator('.hidden-amt').count(),2);assert.equal(await nisab.locator('.nisab-snapshot-progress strong').innerText(),'—');
   await p.evaluate(()=>{app.state.settings.hide=false;app.render()});
   await go('advisor');await p.locator('.ta-price-guide').waitFor();
   assert.match(await p.locator('.ta-price-guide').innerText(),lang==='id'?/1 koin per pesan.*\n.*Tidak ada pesan/i:/1 coin per message.*\n.*No messages/i);
   assert.equal(await p.locator('#ta-coin-num').innerText(),'—');assert(await p.locator('#ta-send').isDisabled());assert(await p.locator('#ta-coin-btn').isDisabled());
   await checkWidth(p);await capture(p,'after-advisor-'+width+'-'+lang);
   await p.locator('.ta-card').first().click();await p.locator('.ta-demo-response').waitFor();assert.match(await p.locator('.ta-demo-response').innerText(),lang==='id'?/bukan jawaban AI asli/:/not a real AI answer/);
   assert.equal(await p.locator('.ta-card').count(),6);
   await p.locator('.ta-card').nth(4).click();
   assert.match(await p.locator('.ta-demo-response').innerText(),lang==='id'?/Buat satu target/:/Create a goal/);
   await p.locator('.ta-card').nth(5).click();
   assert.match(await p.locator('.ta-demo-response').innerText(),lang==='id'?/Cek saldo utang/:/Check debt balances/);
   assert(await p.locator('#ta-send').isDisabled());
   assert.equal(await p.locator('#ta-input').inputValue(),'');
   await go('family');await p.locator('.family-workspace-role').waitFor();assert.match(await p.locator('.family-workspace-role').innerText(),lang==='id'?/Ruang demo/:/Demo workspace/);
   assert.match(await p.locator('.shared-wallet-roles').innerText(),lang==='id'?/Peran saat fitur tersedia[\s\S]*Pemilik[\s\S]*Anggota/:/Roles when available[\s\S]*Owner[\s\S]*Member/);
   assert.equal(await p.locator('.journey-steps a').count(),5);
   assert.equal(await p.locator('.journey-advisor[href="#advisor"]').count(),1);
   assert.match(await p.locator('#shared-wallet-panel').innerText(),lang==='id'?/Belum aktif/:/Not active/);assert.equal(await p.locator('#shared-wallet-panel form').count(),0);
   await checkWidth(p);await capture(p,'after-family-'+width+'-'+lang);
   await ctx.close();
  }
  // Real local, grandfathered ledger; fixture only, no accounts, endpoints or persistence from these UI checks.
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Jakarta',serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>{const req=r.request();if(req.url().startsWith(origin+'/')&&!req.url().includes('/api/'))return r.continue();unexpected.push(req.method()+' '+req.url());return r.abort()});
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>localStorage.setItem('lang','id'));
  await p.goto(origin+'/index.html?start=1');await p.locator('#wl-skip').click();await p.waitForFunction(()=>window.app?.state.startedFree===true);
  // Newly started free users navigate through the original router, never a bypass.
  await p.evaluate(()=>location.hash='budgets');await p.locator('.journey-disclosure').waitFor();
  await p.locator('.journey-disclosure summary').click();
  await p.locator('.journey-advisor').click();
  await p.locator('.premium-lock[data-feature=advisor]').waitFor();
  assert.equal(await p.locator('#ta-input').count(),0);
  await p.evaluate(()=>location.hash='goals');await p.locator('#page .empty').filter({hasText:'Tersedia mulai paket Basic'}).waitFor();
  assert.equal(await p.locator('[data-goal-example]').count(),0);
  await p.evaluate(()=>location.hash='automation');await p.locator('.automation-preview').waitFor();
  assert.equal(await p.locator('#new-rule').count(),0);
  assert.equal(await p.locator('[data-rule-example]:disabled').count(),3);
  // The explicitly grandfathered fixture preserves the previous entitlement.
  await p.evaluate(()=>{app.state.startedFree=false;app.state.settings.hide=false;app.state.settings.autoHide=false;app.state.revealed=true;location.hash='zakat';});
  await p.locator('.nisab-snapshot').waitFor();
  const fixture=async mode=>p.evaluate(async mode=>{
   const {today,shiftDay}=await import('/js/core/format.js');
   const {renderZakat}=await import('/js/pages/zakat.js');
   const day=today();
   app.state.zakat={...app.state.zakat,goldPricePerGram:mode==='manual'?2110000:0,manualDate:mode==='manual'?day:''};
   app.state.gold=mode==='stale'?{source:'fixture price provider',date:shiftDay(day,-1),perGram:2000000}:null;
   renderZakat(document.querySelector('#page'));
  },mode);
  await fixture('manual');assert.match(await p.locator('.nisab-snapshot').innerText(),/Harga hari ini[\s\S]*Input manual/);await checkWidth(p);
  await fixture('stale');assert.match(await p.locator('.nisab-snapshot').innerText(),/Harga perlu diperbarui[\s\S]*fixture price provider[\s\S]*Estimasi sementara/);await checkWidth(p);
  await fixture('missing');assert.match(await p.locator('.nisab-snapshot').innerText(),/Harga belum tersedia[\s\S]*Tanggal belum tercatat/);assert.equal(await p.locator('.nisab-snapshot progress').count(),0);
  await p.evaluate(()=>location.hash='advisor');await p.locator('.ta-price-guide').waitFor();assert.equal(await p.locator('#ta-coin-num').innerText(),'—');assert(await p.locator('#ta-send').isDisabled());
  await p.locator('#ta-coin-btn').click();await p.locator('.coin-modal').waitFor();assert.match(await p.locator('.coin-modal-title').innerText(),/Saldo belum tersedia/);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('PASS: signature UI 390/1440 EN/ID, tracking values unchanged, hidden amounts, manual/stale/missing price, AI cost and unknown balance, no real requests, demo locks and Family roles.');
  await ctx.close();
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
