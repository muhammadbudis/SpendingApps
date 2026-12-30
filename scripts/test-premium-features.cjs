const assert=require('node:assert/strict');
const http=require('node:http');
const {chromium}=require('playwright');
const {preview}=require('./preview.cjs');
const server=http.createServer(preview);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 try {
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  const unexpected=[],errors=[];
  await ctx.route('**/*',r=>{const req=r.request(),url=new URL(req.url());if(url.origin===origin&&['GET','HEAD'].includes(req.method())&&!url.pathname.startsWith('/api/'))return r.continue();unexpected.push(req.method()+' '+req.url());return r.abort()});
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/index.html?start=1');await p.locator('#wl-skip').waitFor();await p.locator('#wl-skip').click();
  await p.waitForFunction(()=>window.app?.state.startedFree===true);
  const go=async r=>{await p.evaluate(r=>{if(location.hash==='#'+r)app.render();else location.hash=r},r);await p.waitForSelector('html[data-route="'+r+'"]')};
  const assertLocked=async()=>{for(const r of ['zakat','advisor','integrations']){await go(r);await p.locator('.premium-lock[data-feature="'+r+'"]').waitFor();assert.equal(await p.locator('.premium-lock a[href*="demo=1#'+r+'"]').count(),1);assert.equal(await p.locator('.premium-lock a[href*="plan=premium#waitlist"]').count(),r==='integrations'?0:1);assert.equal(await p.locator('#ta-send,#tracker,#telegram-open').count(),0);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}};
  await assertLocked();
  await p.evaluate(async()=>{const a=await import('/js/features/advisor.js');a.openCoinModal(5);await (await import('/js/pages/advisor.js')).renderAdvisor(document.querySelector('#page'));});
  assert.equal(await p.locator('.coin-modal,.ta-wrap').count(),0);
  assert.equal(await p.evaluate(async()=>{const z=await import('/js/features/zakat.js');return z.observe(true)===undefined && app.state.zakat.tracker!==true;}),true);
  await go('tx');await p.locator('#tx-inbox-open').click();assert.match(await p.locator('#tx-telegram-link').innerText(),/Segera hadir|Coming soon/);await p.locator('[data-inbox-close]').click();
  await p.evaluate(async()=>{(await import('/js/pages/transaction-form.js')).openTxSheet(null,{mode:'expense',wallet:'Tunai',category:'Berbagi',subcategory:'Infak',amount:15000});});
  await p.locator('#txf').waitFor();assert.equal(await p.locator('#zis-kind').count(),0);
  // Free plan still permits ordinary charity expense without any special ZIS metadata.
  await p.locator('#txf [type=submit]').click();await p.waitForFunction(()=>app.state.items.length===1);await p.locator("#sheet[open]").waitFor({state:"hidden"});
  assert.equal(await p.evaluate(()=>app.state.items[0].category),'Berbagi');
  assert.equal(await p.evaluate(()=>!!app.state.items[0].zis),false);
  await p.evaluate(async()=>{(await import('/js/pages/transaction-form.js')).openTxSheet(null,{mode:'income',wallet:'Tunai',category:'Pemasukan',subcategory:'Gaji',amount:4000000});});
  await p.locator('#txf [type=submit]').click();await p.waitForFunction(()=>app.state.items.length===2);await p.locator("#sheet[open]").waitFor({state:"hidden"});
  assert.equal(await p.locator('.income-result').count(),0);assert.equal(await p.evaluate(()=>!!app.state.zakat.tracker),false);
  const claim=async tier=>{await p.evaluate(async tier=>{const e=await import('/js/config/edition.js');e.billingUser({getIdTokenResult:async()=>({claims:{ragadPlan:tier}})},app.render);},tier);await p.waitForFunction(async tier=>(await import('/js/config/edition.js')).paymentState===(tier==='premium'?'paid':'basic'),tier);};
  await claim('basic');await assertLocked();await go('reports');await p.locator('.report-switch').waitFor();await p.locator('.report-switch button').last().click();assert.equal(await p.locator('.giving-total').count(),0);assert(await p.locator('.giving-report a[href="#zakat"]').isVisible());
  await claim('premium');await go('zakat');await p.locator('#tracker').waitFor({state:'attached'});assert.equal(await p.locator('[data-charity=mal]').isDisabled(),false);
  await go('advisor');await p.locator('.ta-wrap').waitFor();assert.equal(await p.locator('#ta-send').isDisabled(),true,'sign-in still required');
  await go('integrations');await p.locator('#telegram-settings').waitFor();assert.match(await p.locator('#telegram-settings').innerText(),/Belum aktif|Not active/);assert.equal(await p.locator('#telegram-open').count(),0);
  // Verified legacy local ledger access is retained (no receipt or coin reset).
  await p.evaluate(async()=>{(await import('/js/config/edition.js')).billingUser(null,app.render);app.state.startedFree=false;app.render();});
  await go('advisor');await p.locator('.ta-wrap').waitFor();
  await go('zakat');await p.locator('#tracker').waitFor({state:'attached'});
  // Demo is an isolated one-way preview, not a way to buy or unlock real data.
  await p.goto(origin+'/index.html?demo=1#advisor');await p.locator('.demo-route-note[data-tier=premium]').waitFor();await p.locator('.ta-card').first().click();await p.locator('.ta-demo-response').waitFor();assert.equal(await p.locator('#ta-send').isDisabled(),true);
  await go('integrations');await p.locator('.demo-route-note[data-tier=unavailable]').waitFor();assert.equal(await p.locator('#telegram-open').count(),0);
  await go('zakat');assert(await p.locator('[data-charity=mal]').isDisabled());assert(await p.locator('#tracker button').isDisabled());
  await p.goto(origin+'/index.html#tx');await p.locator('#tx-body').waitFor();assert.equal(await p.evaluate(()=>app.state.items.length),2);
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  console.log('PASS: Free and Basic Premium gate, ordinary charity expense, no auto haul, signed-in Premium claim fixture, legacy access, demo with isolated ledger and no backend calls');
 } finally {await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
