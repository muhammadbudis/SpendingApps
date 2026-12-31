// P0 presentation and flow: no real account, no external requests, no ledger writes.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http');
const {preview}=require('./preview.cjs'),version=require('../version.json').version;
const server=http.createServer(preview);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 const errors=[],unexpected=[];
 try{
  for(const width of [390,1440])for(const lang of ['id','en'])for(const theme of ['light','dark']){
   const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Jakarta',colorScheme:theme});
   await ctx.route('**/*',r=>{const q=r.request();if(q.url().startsWith(origin+'/')&&['GET','HEAD'].includes(q.method())&&!q.url().includes('/api/'))return r.continue();unexpected.push(q.url());return r.abort()});
   const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
   await p.clock.setFixedTime(new Date('2026-12-29T06:00:00+07:00'));
   await p.addInitScript(({version,lang})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{version,lang});
   const go=async route=>{await p.evaluate(r=>location.hash=r,route);await p.waitForSelector('html[data-route="'+route+'"]');await p.evaluate(()=>scrollTo(0,0))};
   const overflow=async label=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflow '+width+' '+lang+' '+theme);
   await p.goto(origin+'/index.html?demo=1#home');
   await p.locator('#safe-spend-amount').waitFor();await p.evaluate(theme=>{document.documentElement.dataset.theme=theme;Object.assign(app.state.settings,{theme,hide:false,autoHide:false});app.render()},theme);
   assert.equal(await p.locator('#home-more-info').getAttribute('open'),null);
   assert.equal(await p.locator('.home-secondary-activity').getAttribute('open'),null);
   assert(await p.locator('#home-capture-input').isVisible());assert(await p.locator('#safe-spend-amount').isVisible());
   assert(await p.locator('#week-review-open').isVisible());
   const fixture=await p.evaluate(async()=>{const {allWallets}=await import('/js/core/state.js');const {money}=await import('/js/core/format.js');const wallets=allWallets();return {snapshot:JSON.stringify({items:app.state.items,assets:app.state.assets,budgets:app.state.mbudgets}),count:wallets.length,total:money(wallets.reduce((s,[,v])=>s+v,0)),wallet:wallets[0][0]}});
   if(width===1440){
    assert(await p.locator('#nav>.fab-slot #fab').isVisible());
    const family=p.locator('[data-side-group=family]');
    assert.equal(await family.getAttribute('aria-expanded'),'false');
    await family.click();assert(await p.locator('#nav a[href="#family"]').isVisible());
    await family.click();assert.equal(await p.locator('#nav a[href="#family"]').isVisible(),false);
    const search=p.locator('#nav input[type=search]');await search.fill('telegram');assert(await p.locator('#nav a[href="#integrations"]').isVisible());await search.press('Escape');
    await p.locator('#nav a[href="#wallets"]').click();await p.waitForSelector('html[data-route=wallets]');
   }else{
    await p.locator('#nav a[href="#summary"]').click();await p.waitForSelector('html[data-route=summary]');
    await p.locator('#section-nav a[href="#wallets"]').click();await p.waitForSelector('html[data-route=wallets]');
   }
   assert.equal(await p.locator('#wallet-daily-total').innerText(),fixture.total);
   assert.equal(await p.locator('.wallet-daily-card').count(),fixture.count);
   assert.equal(await p.locator('.asset-hero').count(),0,'wallets not assets');
   await overflow('wallets');
   const first=p.locator('.wallet-daily-card').first();
   await first.locator('[data-wallet-entry]').click();await p.locator('#txf').waitFor();
   assert.equal(await p.locator('#tamount').isVisible(),true);
   assert(await p.locator('#tamount').evaluate(e=>e.getBoundingClientRect().top<document.querySelector('#tdate').getBoundingClientRect().top));
   assert.match(await p.locator('#txf button[type=submit]').innerText(),lang==='en'?/^Save/:/^Simpan/);
   // Wallet preset is reflected by the selected chip, not an automatically saved transaction.
   assert(await p.locator('#txf [aria-pressed=true]').allTextContents().then(a=>a.some(x=>x.includes(fixture.wallet))));
   await p.locator('#txf [data-close]').click();
   await first.locator('[data-wallet-history]').click();await p.waitForSelector('html[data-route=tx]');
   assert.equal(await p.evaluate(()=>app.state.filter.wallet),fixture.wallet);
   assert.equal(await p.locator('[data-clear=wallet]').innerText(),fixture.wallet);
   await p.locator('[data-clear=wallet]').click();assert.equal(await p.evaluate(()=>app.state.filter.wallet),'');
   assert(await p.locator('#search-btn .tx-tool-label').isVisible());assert(await p.locator('#filter-btn .tx-tool-label').isVisible());
   assert.equal(await p.locator('.allocation').count(),0);await overflow('transactions');
   await p.locator('#tx-inbox-open').click();await p.locator('#tx-capture-dialog[open]').waitFor();
   await p.keyboard.press('Escape');await p.locator('#tx-capture-dialog').waitFor({state:'hidden'});assert.equal(await p.locator('#tx-inbox-open').getAttribute('aria-expanded'),'false');
   await go('budgets');await p.locator('#bp-edit-saved').waitFor();assert.equal(await p.locator('#bp-form').count(),0);
   assert.equal(await p.locator('.budget-allocation-disclosure').getAttribute('open'),null);
   await p.locator('.budget-allocation-disclosure>summary').click();assert(await p.locator('.allocation').isVisible());
   await p.locator('#bp-edit-saved').click();await p.locator('#bp-form').waitFor();assert(await p.locator('#bp-funds').isVisible());
   await p.locator('#bp-review').click();await p.locator('.allocation').waitFor();
   await go('wallets');await p.locator('#hide-btn').click();assert.equal(await p.locator('#wallet-daily-total .hidden-amt').count(),1);
   assert.equal(await p.locator('.wallet-daily-amount .hidden-amt').count(),fixture.count);
   await p.locator('#hide-btn').click();
   await go('assets');assert(await p.locator('.asset-hero').isVisible());assert.equal(await p.locator('#wallet-daily-total').count(),0);
   const after=await p.evaluate(()=>JSON.stringify({items:app.state.items,assets:app.state.assets,budgets:app.state.mbudgets}));
   assert.equal(after,fixture.snapshot,'review/navigation/cancel must not change ledger, assets or budgets');
   await overflow('assets');await ctx.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('PASS P0: navigation, separate wallet balances, wallet actions, amount-first entry, filters, saved budget first, disclosures and privacy; 390/1440 ID/EN light/dark, no external requests or ledger mutations.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
