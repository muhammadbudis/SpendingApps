// Isolated end-to-end test for weekly review. All ledger records are synthetic.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {preview}=require('./preview.cjs');
const version=require('../version.json').version;
const server=http.createServer(preview);
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
  try {
    const ctx=await browser.newContext({viewport:{width:1280,height:920},serviceWorkers:'block',timezoneId:'Asia/Jakarta'});
    await ctx.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
    const p=await ctx.newPage();p.setDefaultTimeout(15000);
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.clock.setFixedTime(new Date('2026-12-28T05:30:00+07:00'));
    await p.addInitScript(version=>{
      localStorage.setItem('welcomeSkip','1');
      localStorage.setItem('ragad:release:/',version);
    },version);
    await p.goto(origin+'/index.html#home');
    if(await p.locator('#wl-skip').isVisible())await p.locator('#wl-skip').click();
    await p.waitForSelector('#home-quick-entry');
    assert.equal(await p.locator('.first-entry #home-quick-entry').count(),1);
    await p.locator('#home-quick-entry').click();
    await p.waitForSelector('#quick-tx-sheet[open]');
    await p.keyboard.press('Escape');
    await p.waitForSelector('#quick-tx-sheet',{state:'hidden'});
    await p.evaluate(async()=>{
      const {state}=await import('/js/core/state.js');
      const {setLang}=await import('/js/core/i18n.js');
      setLang('id');
      const row=(id,date,type,category,amount,toWallet='')=>({id,date,type,category,subcategory:'',wallet:'Tunai',toWallet,note:'Fixture',amount,createdAt:Date.now()});
      state.items=[
        row('future','2026-12-29','expense','Kebutuhan',900000),
        row('now1','2026-12-28','expense','Kebutuhan',170000),
        row('now2','2026-12-26','expense','Keinginan',30000),
        row('now3','2026-12-22','expense','Kebutuhan',30000),
        row('now-saving','2026-12-27','transfer','Tabungan',50000,'Simpanan'),
        row('past1','2026-12-20','expense','Kebutuhan',100000),
        row('past2','2026-12-15','expense','Kebutuhan',15000),
        row('adjust','2026-12-28','income','Saldo Awal',7000000),
        row('debt','2026-12-28','expense','Utang & Piutang',500000),
        row('outside','2026-12-14','expense','Kebutuhan',150000)
      ];
      state.settings.hide=false;state.settings.autoHide=false;state.settings.budgetAlerts=false;state.revealed=true;
      state.mbudgets={'2026-12':{'Kebutuhan':300000,'Keinginan':100000,'Tabungan':200000,'Berbagi':100000}};
      state.budgetDebtPlans={'2026-12':800000};
      state.assets=[{id:'fake-debt',name:'Fixture Debt',kind:'utang',value:6000000,original:6500000,history:[{date:'2026-12-20',amount:500000}]}];
      state.dashboardView=0;
      app.render();
    });
    if(!(await p.locator('#home-more-info').evaluate(e=>e.open)))await p.locator('#home-more-info>summary').click();
    await p.locator('.ledger-tools #home-quick-entry').click();
    await p.waitForSelector('#quick-tx-sheet[open]');
    await p.locator('#quick-tx-sheet [data-quick-close]').click();
    await p.waitForSelector('#quick-tx-sheet',{state:'hidden'});
    await p.locator('#week-review-open').click();
    const review=p.locator('#week-review');
    assert.equal(await review.evaluate(el=>el.open),true);
    const stats=review.locator('.week-stat');
    const digits=text=>text.replace(/\D/g,'');
    assert.equal(digits(await stats.nth(0).locator('b').textContent()),'230000');
    assert.equal(digits(await stats.nth(1).locator('b').textContent()),'115000');
    assert.match(await review.locator('.week-comparison').textContent(),/lebih tinggi/);
    assert.deepEqual(await review.locator('.week-bar i').evaluateAll(els=>els.map(e=>e.style.width)),['100%','50%']);
    assert.equal(await review.locator('.week-action[data-kind=budgetOver] .week-action-icon').count(),1);
    assert.match(await review.locator('.week-largest').textContent(),/Kebutuhan/);
    assert.equal(digits(await review.locator('.week-largest strong').textContent()),'200000');
    assert.match(await review.locator('.week-actions').textContent(),/anggaran yang terlampaui/);
    assert.match(await review.locator('.week-actions').textContent(),/cicilan/);
    assert.match(await review.locator('.week-actions').textContent(),/150.000/);
    assert.deepEqual(await review.locator('.week-progress progress').evaluateAll(nodes=>nodes.map(n=>[n.value,n.max])),[[500000,800000],[50000,200000]],'recorded repayment and savings progress use existing monthly plan and remaining amounts');
    if(process.env.RAGAD_WEEKLY_SHOTS) {
      fs.mkdirSync('artifacts',{recursive:true});
      await p.setViewportSize({width:1280,height:1450});
      await p.locator('#toast').waitFor({state:'hidden'});
      await review.evaluate(el=>window.scrollTo(0, Math.max(0,el.getBoundingClientRect().top+scrollY-125)));
      await review.screenshot({path:'artifacts/weekly-review.png'});
    }
    await p.setViewportSize({width:390,height:844});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'mobile overflow');
    // The same amount-privacy control rerenders the view. None of the financial details or rankings is exposed.
    await p.locator('#hide-btn').click();
    if(!(await review.evaluate(el=>el.open)))await review.locator('summary').click();
    assert.equal(await review.locator('.week-comparison,.week-largest,.week-actions,.week-bar').count(),0);
    assert.equal(await review.locator('.hidden-amt').count(),2);
    const hidden=await review.innerText();
    for(const secret of ['230.000','115.000','200.000','150.000','Kebutuhan','Keinginan'])assert.ok(!hidden.includes(secret),secret);
    await p.locator('#hide-btn').click();
    if(!(await review.evaluate(el=>el.open)))await review.locator('summary').click();
    await review.locator('.week-tx-link').click();
    await p.waitForURL(/#tx$/);
    assert.deepEqual(await p.evaluate(()=>[app.state.filter.from,app.state.filter.to]),['2026-12-22','2026-12-28']);
    await p.evaluate(async()=>{
      (await import('/js/core/i18n.js')).setLang('en');location.hash='home';app.state.dashboardView=0;
    });
    await p.locator('#week-review-open').click();
    assert.match(await review.locator('summary').textContent(),/Review the last 7 days/);
    assert.match(await review.locator('.week-comparison').textContent(),/higher/);
    assert.deepEqual(errors,[]);
    console.log('Weekly review UI: home shortcut, current/previous totals, actionable insights, amount privacy, date-filter navigation, English and mobile layout OK.');
  } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;server.close();});
