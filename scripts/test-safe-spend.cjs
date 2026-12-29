// Browser test on a disposable loopback profile and synthetic financial records.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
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
    await p.addInitScript(v=>{localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',v)},version);
    await p.goto(origin+'/index.html#home');
    if(await p.locator('#wl-skip').isVisible())await p.locator('#wl-skip').click();
    const card=p.locator('#safe-spend-card');
    await card.waitFor();
    await p.evaluate(async()=>{
      (await import('/js/core/i18n.js')).setLang('id');
      Object.assign(app.state.settings,{hide:false,autoHide:false,budgetAlerts:false,payday:0});
      app.render();
    });
    await card.locator('#safe-spend-amount').waitFor();
    assert.match(await card.innerText(),/Buat anggaran belanja/);
    assert.equal(await card.getAttribute('data-state'),'setup');
    assert.equal(await card.locator('.safe-spend-links a').first().getAttribute('href'),'#budgets');
    await p.evaluate(async()=>{
      const state=app.state, db=await import('/js/core/db.js');
      const row=(id,date,type,category,amount,wallet='Main',toWallet='')=>({id,date,type,category,amount,wallet,toWallet,subcategory:'',note:'Fixture',createdAt:Date.now()});
      const date='2026-12-28';
      state.items=[
        row('open',date,'income','Saldo Awal',2000000),row('emerg',date,'income','Saldo Awal',700000,'Darurat'),
        row('needs',date,'expense','Kebutuhan',350000),row('unplanned',date,'expense','Other',50000),
        row('saving',date,'transfer','Tabungan',300000,'Main','Future Savings'),
        row('giving',date,'expense','Berbagi',100000),row('payment',date,'expense','Utang & Piutang',200000),
        row('upcoming','2026-12-29','expense','Kebutuhan',80000),row('futurepay','2026-12-29','income','Pemasukan',5000000)
      ];
      state.mbudgets={'2026-12':{'Kebutuhan':1200000,'Keinginan':200000,'Tabungan':400000,'Berbagi':200000}};
      state.budgetDebtPlans={'2026-12':300000};state.budgetFunds={};state.budgetCaps={};state.goals=[];
      state.assets=[{id:'test-debt',name:'Fixture Debt',kind:'utang',value:600000,original:800000,history:[{date:'2026-12-20',amount:200000}]}];
      state.settings.emergencyWallets=['Darurat'];
      await db.setKV('automation',[{id:'bill',name:'Fixture Bill',wallet:'Main',category:'Kebutuhan',subcategory:'',frequency:'monthly',interval:1,first:'2026-12-30',next:'2026-12-30',estimate:false,active:true,amount:20000}]);
      app.render();
    });
    await card.locator('#safe-spend-amount').waitFor();
    const getAmt=async()=>Number((await card.locator('#safe-spend-amount').textContent()).replace(/\D/g,''));
    assert.equal(await getAmt(),150000);
    assert.equal(await card.getAttribute('data-state'),'ready');
    assert.deepEqual(await card.locator('.safe-spend-stat b').allTextContents().then(xs=>xs.map(x=>Number(x.replace(/\D/g,'')))),[600000,400000]);
    assert.equal(await p.locator('.home-module[href="#integrations"]').count(),0);
    assert.equal(await p.locator('.home-integration-note[href="#integrations"]').count(),1);
    assert.match(await card.innerText(),/Patokan belanja sampai akhir bulan/i);
    assert.equal(await card.locator('.safe-spend-stats').isVisible(),false,'calculation basis stays in disclosure until requested');
    assert.match(await card.locator('.safe-spend-stats').textContent(),/Saldo setelah komitmen lebih kecil/);
    assert.equal(await p.locator('.glance-daily').count(),0);
    await card.locator('.safe-spend-detail summary').click();
    assert.match(await card.locator('dl').innerText(),/600.000/);
    assert.match(await card.locator('dl').innerText(),/900.000/);
    if(process.env.RAGAD_SAFE_SPEND_SHOTS){fs.mkdirSync('artifacts',{recursive:true});await p.setViewportSize({width:1280,height:1300});await card.screenshot({path:'artifacts/safe-spend.png'});}
    await p.evaluate(()=>{app.state.mbudgets['2026-12'].Kebutuhan=900000;app.render();});
    await p.waitForFunction(()=>document.querySelector('.safe-spend-stats')?.textContent.includes('sama'));
    assert.equal(await getAmt(),150000);
    await card.locator('.safe-spend-detail summary').click();
    assert.match(await card.locator('dl').innerText(),/Saldo setelah komitmen = sisa batas anggaran/);
    await p.evaluate(()=>{app.state.mbudgets['2026-12'].Kebutuhan=800000;app.render();});
    await p.waitForFunction(()=>document.querySelector('.safe-spend-stats')?.textContent.includes('Sisa anggaran lebih kecil'));
    assert.equal(await getAmt(),125000);
    await p.evaluate(()=>{app.state.mbudgets['2026-12'].Kebutuhan=1200000;app.render();});
    await p.waitForFunction(()=>document.querySelector('.safe-spend-stats')?.textContent.includes('Saldo setelah komitmen lebih kecil'));
    await p.locator('#hide-btn').click();
    await card.locator('#safe-spend-reveal').waitFor();
    assert.equal(await card.locator('#safe-spend-amount,dl,.safe-spend-stats').count(),0);
    assert.equal(await card.getAttribute('data-state'),'hidden');
    assert.ok(!(await card.innerText()).includes('150.000'));
    await card.locator('#safe-spend-reveal').click();
    await card.locator('#safe-spend-amount').waitFor();
    assert.equal(await getAmt(),150000);
    await card.locator('.safe-spend-cycle summary').click();
    await card.locator('#safe-spend-payday').selectOption('25');
    await p.waitForFunction(()=>document.querySelector('#safe-spend-title')?.textContent.toLowerCase().includes('sampai gajian'));
    await card.locator('#safe-spend-amount').waitFor();
    assert.equal(await getAmt(),21428);
    assert.match(await card.innerText(),/25 Jan 2027/);
    await card.locator('.safe-spend-detail summary').click();
    assert.match(await card.innerText(),/Tidak menambahkan dana/);
    for(const width of [320,390,1280]){await p.setViewportSize({width,height:844});assert.equal(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'card overflow '+width);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'page overflow '+width);}
    await p.evaluate(async()=>{(await import('/js/core/i18n.js')).setLang('en');app.render()});
    await card.locator('#safe-spend-amount').waitFor();
    assert.match(await card.innerText(),/Spending guide until payday/i);
    assert.equal(await getAmt(),21428);
    await p.evaluate(()=>{app.state.mbudgets['2026-12'].Kebutuhan=1;app.state.mbudgets['2026-12'].Keinginan=1;app.render()});
    await card.locator('#safe-spend-amount').waitFor();
    assert.equal(await getAmt(),0);
    assert.equal(await card.getAttribute('data-state'),'limited');
    assert.match(await card.locator('.safe-spend-status').innerText(),/Review needed/);
    await p.evaluate(async()=>{
      const state=app.state, db=await import('/js/core/db.js');
      state.items=[{id:'zero',date:'2026-12-28',type:'income',category:'Saldo Awal',amount:2000000,wallet:'Main',createdAt:Date.now()}];
      state.assets=[]; state.goals=[]; state.budgetDebtPlans={};
      state.mbudgets={'2026-12':{Kebutuhan:1000000}};
      state.settings.payday=0;
      await db.setKV('automation',[]);
      app.render();
    });
    await card.locator('#safe-spend-add-bill').waitFor();
    assert.match(await card.innerText(),/This does not mean there are no bills/);
    const count=await p.evaluate(()=>app.state.items.length);
    await card.locator('#safe-spend-add-bill').click();
    await p.locator('dialog[open]').waitFor();
    assert.equal(await p.locator('#tdate').inputValue(),'2026-12-29');
    assert.equal(await p.evaluate(()=>app.state.items.length),count);
    await p.keyboard.press('Escape');
    await p.goto(origin+'/index.html?demo=1#home');
    await card.locator('#safe-spend-amount').waitFor();
    for(const width of [320,390]){
      await p.setViewportSize({width,height:844});
      assert.ok(await card.locator('#safe-spend-amount').evaluate(el=>el.getBoundingClientRect().top<400),'daily amount not near top '+width);
      assert.equal(await p.locator('.pager-compact').count(),0,'duplicate pager removed');
      assert.equal(await p.locator('#nav a:visible').count(),4,'four tabs plus capture action');
      assert.ok(await p.locator('#try-income').evaluate(el=>el.getBoundingClientRect().top>document.querySelector('#safe-spend-amount').getBoundingClientRect().top));
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'demo overflow '+width);
      if(process.env.RAGAD_SAFE_SPEND_SHOTS)await p.screenshot({path:'artifacts/safe-spend-demo-'+width+'.png'});
    }
    assert.deepEqual(errors,[]);
    console.log('Safe daily spending UI: visible first on Home, setup and populated state, real commitments, custom payday, privacy, details, mobile and English OK.');
  } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;server.close();});
