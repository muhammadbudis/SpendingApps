// UI-only daily page regressions: synthetic demo/empty local data, no network calls.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const {preview}=require('./preview.cjs');
const version=require('../version.json').version;
const server=http.createServer(preview);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 const errors=[],unexpected=[];
 const shots=process.env.RAGAD_DAILY_UI_SHOTS;
 if(shots)fs.mkdirSync(shots,{recursive:true});
 try {
  for(const width of [390,1440])for(const lang of ['id','en']){
   const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Jakarta'});
   await ctx.route('**/*',r=>{const q=r.request();if(q.url().startsWith(origin+'/')&&['GET','HEAD'].includes(q.method())&&!q.url().includes('/api/'))return r.continue();unexpected.push(q.url());return r.abort()});
   const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
   await p.clock.setFixedTime(new Date('2026-12-29T06:00:00+07:00'));
   await p.addInitScript(({version,lang})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{version,lang});
   const shot=async name=>{if(shots){await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});await p.screenshot({path:path.join(shots,name+'-'+width+'-'+lang+'.png')});}};
   const go=async route=>{await p.evaluate(r=>location.hash=r,route);await p.waitForSelector('html[data-route="'+route+'"]');await p.evaluate(()=>scrollTo(0,0));};
   const overflow=async name=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow '+width+' '+lang);
   await p.goto(origin+'/index.html?demo=1#home');await p.locator('#safe-spend-amount').waitFor();
   assert.ok(await p.locator('#safe-spend-amount').evaluate(el=>el.getBoundingClientRect().top<400));
   assert.equal(await p.locator('.safe-spend-detail').getAttribute('open'),null);
   assert.ok(!(await p.locator('.budget-glance').innerText()).includes('Rp'));
   assert.match(await p.locator('.family-snapshot [href="#budgets"]').innerText(),lang==='en'?/Review budget/:/Tinjau anggaran/);
   assert.equal(await p.locator('.home-module[href="#integrations"]').count(),0);
   assert.match(await p.locator('.home-integration-note').innerText(),lang==='en'?/Coming soon/:/Segera hadir/);
   await overflow('home');await shot('home');
   // A category and its subcategory are over budget; existing transaction filter opens the exact period/group.
   const fixture=await p.evaluate(()=>{
    const txs=app.state.items;const tx=txs.find(t=>t.type==='expense'&&t.category==='Kebutuhan'&&t.subcategory&&t.date.startsWith('2026-12'));
    if(!tx)throw Error('Missing sample needs expense');
    app.state.settings.budgetAlerts=true;app.state.settings.alertAt=80;app.state.settings.hide=false;
    const spent=txs.filter(t=>t.type==='expense'&&t.category===tx.category&&t.subcategory===tx.subcategory&&t.date.startsWith('2026-12')).reduce((s,t)=>s+t.amount,0);
    app.state.mbudgets['2026-12']={[tx.category+'::'+tx.subcategory]:Math.max(1,Math.floor(spent*.75))};
    app.render();return {category:tx.category,sub:tx.subcategory};
   });
   const subLink=p.locator('[data-home-budget-sub]').filter({hasText:fixture.sub}).first();await subLink.waitFor();
   assert.equal(await subLink.getAttribute('href'),'#tx');
   assert.match(await subLink.innerText(),/%/);await subLink.scrollIntoViewIfNeeded();await shot('home-overbudget');
   await subLink.click();await p.waitForSelector('html[data-route="tx"]');
   const filter=await p.evaluate(()=>({...app.state.filter}));
   assert.equal(filter.month,'2026-12');assert.equal(filter.cat,fixture.category);assert.equal(filter.sub,fixture.sub);assert.equal(filter.type,'expense');
   const filtered=await p.evaluate(async()=>{const mod=await import('/js/pages/transactions.js');return mod.filtered().map(t=>({category:t.category,sub:t.subcategory,date:t.date,type:t.type}))});
   assert.ok(filtered.length>0);assert.ok(filtered.every(t=>t.category===fixture.category&&t.sub===fixture.sub&&t.date.startsWith('2026-12')&&t.type==='expense'));
   await go('home');await p.locator('[data-home-budget-cat]').first().waitFor();
   await p.locator('#hide-btn').click();await p.locator('#safe-spend-reveal').waitFor();assert.equal(await p.locator('[data-home-budget-cat]').count(),0);assert.equal(await p.locator('#safe-spend-amount').count(),0);
   await p.locator('#safe-spend-reveal').click();await p.locator('#safe-spend-amount').waitFor();
   await go('summary');await p.locator('.cash-calendar').waitFor();assert.match(await p.locator('.wallet-stack h2').innerText(),lang==='en'?/Wallet balances/i:/Saldo dompet/i);assert.match(await p.locator('.cash-calendar h2').innerText(),lang==='en'?/Daily transaction calendar/i:/Kalender transaksi harian/i);assert.equal(await p.locator('#safe-spend-card').count(),0);
   await overflow('overview');await shot('overview');await p.locator('.wallet-select[data-index="0"]').click();assert.equal(await p.locator('.wallet-select[data-index="0"]').getAttribute('aria-pressed'),'true');
   await p.evaluate(async()=>{(await import('/js/pages/transactions.js')).resetFilter();app.state.txView='list';});
   await go('tx');await p.locator('.allocation-basis').waitFor();
   assert.match(await p.locator('.allocation-basis').innerText(),lang==='en'?/Needs and Wants expenses plus Savings transfers/:/pengeluaran Kebutuhan dan Keinginan ditambah transfer Tabungan/);
   assert.equal(await p.locator('#tx-telegram-link').evaluate(e=>e.classList.contains('card')),false);
   assert.match(await p.locator('#tx-telegram-link').innerText(),lang==='en'?/Not active/:/Belum aktif/);
   assert.ok(await p.locator('h2.tx-day time[datetime]').count()>0);
   const expected=await p.evaluate(async()=>{
    const {filtered}=await import('/js/pages/transactions.js');const {isExpense}=await import('/js/core/state.js');
    const totals=['Kebutuhan','Keinginan','Tabungan'].map(k=>filtered().filter(t=>t.category===k&&(k==='Tabungan'?t.type==='transfer':isExpense(t))).reduce((s,t)=>s+t.amount,0));
    const all=totals.reduce((s,n)=>s+n,0);return totals.map(n=>all?Math.round(n/all*100)+'%':'-');
   });
   assert.deepEqual(await p.locator('.allocation dd:last-child').allTextContents(),expected);
   await overflow('transactions');await shot('transactions');
   await p.locator('#tx-telegram-link').click();await p.waitForSelector('html[data-route="integrations"]');assert.equal(await p.locator('#telegram-open').count(),0);
   await ctx.close();
  }
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());const p=await ctx.newPage();
  await p.addInitScript(v=>{localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',v)},version);
  await p.goto(origin+'/index.html#tx');if(await p.locator('#wl-skip').isVisible())await p.locator('#wl-skip').click();
  await p.locator('.tx-first').waitFor();assert.equal(await p.locator('#tx-telegram-link.card').count(),0);assert.ok(await p.locator('#tx-quick').isVisible());
  await ctx.close();assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('PASS daily screen: Home, Overview and Transactions at 390/1440 ID/EN, category drill-down, privacy, allocation denominator/date headings, empty local and inactive Telegram.');
 } finally {await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});

