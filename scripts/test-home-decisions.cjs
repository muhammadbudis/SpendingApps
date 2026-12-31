// Decision centre: all records in this browser fixture are synthetic. No production calls.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const {preview}=require('./preview.cjs');
const version=require('../version.json').version;
const server=http.createServer(preview);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 const errors=[],unexpected=[],shots=process.env.RAGAD_DECISION_SHOTS;
 if(shots)fs.mkdirSync(shots,{recursive:true});
 const digits=s=>s.replace(/\D/g,'');
 try{
  for(const width of [390,1440])for(const lang of ['id','en']){
   const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Jakarta'});
   await ctx.route('**/*',r=>{const q=r.request();if(q.url().startsWith(origin+'/')&&['GET','HEAD'].includes(q.method())&&!q.url().includes('/api/'))return r.continue();unexpected.push(q.url());return r.abort()});
   const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(20000);
   await p.clock.setFixedTime(new Date('2026-12-29T06:00:00+07:00'));
   await p.addInitScript(({version,lang})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{version,lang});
   await p.goto(origin+'/index.html?demo=1#home');
   const overflow=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow '+width+' '+lang);
   const shot=async name=>{if(shots){await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});await p.screenshot({path:path.join(shots,name+'-'+width+'-'+lang+'.png')});}};
   const go=async route=>{await p.evaluate(r=>location.hash=r,route);await p.waitForSelector('html[data-route="'+route+'"]')};
   await p.locator('#safe-spend-amount').waitFor();
   assert.equal(await p.locator('#home-more-info').getAttribute('open'),null);assert.equal(await p.locator('.home-secondary-activity').getAttribute('open'),null);
   await p.locator('#home-more-info>summary').click();await p.locator('.home-secondary-activity>summary').click();
   assert.equal(digits(await p.locator('#safe-spend-amount').innerText()),'742666','Default demo daily guide unchanged');
   assert.match(await p.locator('#home-timeline').innerText(),lang==='en'?/No commitments recorded/:/Belum ada komitmen tercatat/);
   assert.equal(await p.locator('.history-day').count(),7);
   assert.doesNotMatch(await p.locator('.decision-context-note').innerText(),lang==='en'?/includes future-dated transactions/:/mencakup transaksi bertanggal mendatang/);
   assert(await p.locator('#home-capture-input').isVisible());
   await overflow();await shot('default');await p.locator('#home-priorities').evaluate(el=>window.scrollTo(0,Math.max(0,el.getBoundingClientRect().top+scrollY-115)));await shot('default-focus');
   // Actual, future, prior-month, adjustment, savings, and debt records; independent of default demo.
   const fixture=await p.evaluate(async()=>{
    const row=(id,date,type,amount,category,note=id,wallet='Tunai',privacy='personal')=>({id,date,type,amount,category,subcategory:'',wallet,toWallet:type==='transfer'?'Simpanan':'',note,createdAt:1,privacy});
    const s=app.state;
    s.items=[row('far-bill','2027-01-08','expense',999999,'Kebutuhan','Far fixture bill'),row('next-y','2027-01-02','expense',125000,'Kebutuhan','Water fixture'),row('future','2026-12-30','expense',325000,'Kebutuhan','Electricity fixture'),
      row('current','2026-12-29','income',3000000,'Pemasukan','Salary fixture'),row('today-exp','2026-12-29','expense',100000,'Kebutuhan','Today fixture'),
      row('wants','2026-12-27','expense',50000,'Keinginan','Wants fixture'),row('start','2026-12-23','expense',25000,'Kebutuhan','Start fixture'),
      row('save','2026-12-26','transfer',70000,'Tabungan'),row('adjust','2026-12-29','income',1000000,'Saldo Awal'),row('previous','2026-11-29','expense',80000,'Kebutuhan'),row('previous-later','2026-11-30','expense',90000,'Kebutuhan')];
    s.mbudgets={'2026-12':{Kebutuhan:3000000,Keinginan:25000,Tabungan:100000}};
    s.budgetFunds={};s.budgetDebtPlans={};s.budgetCaps={};s.goals=[];s.privateWallets=[];s.sharedWorkspace=false;
    s.assets=[{id:'fixture-debt',name:'Debt fixture',kind:'utang',value:23000,due:'2026-12-28'}];
    s.settings.hide=false;s.settings.autoHide=false;s.revealed=true;s.settings.budgetAlerts=true;s.settings.alertAt=80;s.dashboardView=0;
    // The first recurring schedule is already represented by the recorded future transaction and must not duplicate.
    const rule={id:'testRule',name:'Recurring fixture',amount:123000,estimate:false,wallet:'Tunai',category:'Kebutuhan',subcategory:'',frequency:'monthly',interval:30,first:'2026-12-31',next:'2026-12-31',active:true};
    const duplicate={...rule,id:'testDup',name:'Duplicate fixture',first:'2026-12-30',next:'2026-12-30',amount:325000};
    s.items.find(t=>t.id==='future').id='auto-testDup-2026-12-30';
    await (await import('/js/core/db.js')).setKV('automation',[rule,duplicate]);
    app.render();return s.items.length;
   });
   await p.locator('#safe-spend-amount').waitFor();
   if(await p.locator('.decision-more').count())await p.locator('.decision-more>summary').click();
   assert.match(await p.locator('#home-priorities').innerText(),lang==='en'?/Budget exceeded/:/Anggaran lewat batas/);
   assert.match(await p.locator('#home-priorities').innerText(),/200%/);
   const timeline=p.locator('#home-timeline');
   assert.match(await timeline.innerText(),/Debt fixture/);assert.match(await timeline.innerText(),/Electricity fixture/);assert.match(await timeline.innerText(),/Recurring fixture/);
   assert.doesNotMatch(await timeline.innerText(),/Duplicate fixture|Far fixture bill/);
   assert.match(await timeline.innerText(),lang==='en'?/Recorded debt balance/:/Sisa utang tercatat/);
   assert.equal(digits(await p.locator('#home-history .history-total strong').innerText()),'175000');
   assert.deepEqual(await p.locator('#home-month-recorded .month-recorded-list b').allTextContents().then(x=>x.map(digits)),['3000000','175000','2825000']);
   assert.equal(digits(await p.locator('.month-comparison b').first().innerText()),'80000');
   assert.equal(digits(await p.locator('.month-comparison b').last().innerText()),'95000');
   assert.equal(await p.locator('#home-history .history-day').count(),7);
   assert.equal(await p.locator('#home-history .history-day[data-decision-date="2026-12-29"] .history-bar i').evaluate(e=>e.style.height),'100%');
   assert.equal(await p.locator('#home-history .history-day[data-decision-date="2026-12-24"] .history-value').innerText(),'–');
   assert.doesNotMatch(await p.locator('#home-recent').innerText(),/Electricity fixture|Water fixture|Far fixture bill/);
   await overflow();await p.evaluate(()=>window.scrollTo(0,0));await shot('fixture');
   assert.match(await p.locator('.decision-context-note').innerText(),lang==='en'?/future-dated transactions/:/transaksi bertanggal mendatang/);
   await p.locator('#home-priorities').evaluate(el=>window.scrollTo(0,Math.max(0,el.getBoundingClientRect().top+scrollY-115)));await shot('fixture-focus');
   await p.locator('#home-history').scrollIntoViewIfNeeded();await shot('fixture-history');
   if(width===390){await p.locator('[data-decision-priority]').click();assert.equal(await p.evaluate(()=>location.hash),'#home');}
   await p.locator('#home-priorities [data-decision-timeline]').click();assert.equal(await p.evaluate(()=>location.hash),'#home');
   if(await p.locator('.decision-more').count()&&!(await p.locator('.decision-more').evaluate(e=>e.open)))await p.locator('.decision-more>summary').click();
   await p.locator('#home-priorities [data-decision-cat]').click();await p.waitForSelector('html[data-route="tx"]');
   assert.deepEqual(await p.evaluate(()=>[app.state.filter.cat,app.state.filter.from,app.state.filter.to,app.state.filter.type]),['Keinginan','2026-12-01','2026-12-29','expense']);
   await go('home');await p.locator('.home-secondary-activity>summary').click();await p.locator('#home-timeline .timeline-row[href="#tx"]').first().click();await p.waitForSelector('html[data-route="tx"]');
   assert.deepEqual(await p.evaluate(()=>[app.state.filter.from,app.state.filter.to]),['2026-12-30','2026-12-30']);
   await go('home');await p.locator('#home-more-info>summary').click();await p.locator('#home-history [data-decision-date="2026-12-24"]').click();await p.waitForSelector('html[data-route="tx"]');
   assert.deepEqual(await p.evaluate(()=>[app.state.filter.from,app.state.filter.to,app.state.filter.type]),['2026-12-24','2026-12-24','expense']);
   await go('home');await p.locator('.home-secondary-activity>summary').click();await p.locator('#home-more-info>summary').click();await p.locator('[data-decision-add]').click();await p.locator('#sheet[open]').waitFor();await p.keyboard.press('Escape');await p.locator('#sheet[open]').waitFor({state:'hidden'});
   assert.equal(await p.evaluate(()=>app.state.items.length),fixture,'Opening and cancelling bill does not add a transaction');
   await p.locator('#hide-btn').click();await p.locator('#safe-spend-reveal').waitFor();
   for(const sel of ['#home-priorities','#home-timeline','#home-history','#home-month-recorded','#home-recent']){
    const txt=await p.locator(sel).innerText();assert.match(txt,lang==='en'?/Amounts and details are hidden/:/Nominal dan rincian disembunyikan/);
    assert.doesNotMatch(txt,/Debt fixture|Electricity fixture|175[.,]?000|Wants fixture|200%/);
   }
   assert.equal(await p.locator('#home-history .history-day').count(),0);
   await p.locator('#safe-spend-reveal').click();await p.locator('#safe-spend-amount').waitFor();
   // Shared workspace fixture deliberately includes personal entries. New cards must not disclose them.
   await p.evaluate(()=>{
    const s=app.state;s.sharedWorkspace=true;s.privateWallets=['Private fixture wallet'];
    s.items.push({id:'private-future',type:'expense',date:'2026-12-30',amount:987654,category:'Kebutuhan',subcategory:'',wallet:'Private fixture wallet',toWallet:'',note:'PRIVATE-FUTURE-SENTINEL',privacy:'private',createdAt:2},
      {id:'private-actual',type:'expense',date:'2026-12-29',amount:876543,category:'Kebutuhan',subcategory:'',wallet:'Private fixture wallet',toWallet:'',note:'PRIVATE-ACTUAL-SENTINEL',privacy:'private',createdAt:2});
    app.render();
   });
   await p.locator('#safe-spend-amount').waitFor();
   const newCards=await p.locator('#home-priorities,#home-timeline,#home-history,#home-month-recorded,#home-recent').evaluateAll(nodes=>nodes.map(n=>n.innerHTML).join(''));
   assert.doesNotMatch(newCards,/PRIVATE-(FUTURE|ACTUAL)-SENTINEL|Private fixture wallet|987[.,]?654|876[.,]?543/);
   assert.equal(digits(await p.locator('#home-history .history-total strong').innerText()),'175000');
   assert.doesNotMatch(await p.locator('#home-timeline').innerText(),/Debt fixture/);
   await overflow();await ctx.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('PASS Home decision centre 390/1440 ID/EN: unchanged demo estimate; future/actual separation, comparative periods, budget action, recorded timeline dedupe, privacy and shared exclusion, no mutation or request.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
