const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const {preview}=require(process.env.STAGE4_PREVIEW || './preview.cjs');
const server=http.createServer(preview);
const baseline=process.env.STAGE4_BASELINE==='1', shots=process.env.STAGE4_SHOTS, version=require('../version.json').version;
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port, browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 const errors=[];
 const check=async(p,route,width,lang)=>{
   await p.waitForSelector('#page');
   await p.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);});
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,route+' '+width+' '+lang+' overflow');
   if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,(baseline?'before':'after')+'-'+route+'-'+width+'-'+lang+'.png'),fullPage:true});}
 };
 try {
  for(const width of [390,1440])for(const lang of ['id','en']){
   const c=await browser.newContext({viewport:{width,height:width===390?844:900},serviceWorkers:'block',timezoneId:'Asia/Jakarta',reducedMotion:'reduce'});
   await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   const p=await c.newPage();p.setDefaultTimeout(10000); p.on('pageerror',e=>errors.push(e.message));await p.clock.setFixedTime(new Date('2026-12-28T05:30:00+07:00'));
   await p.addInitScript(({lang,version})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version);},{lang,version});
   await p.goto(origin+'/index.html#budgets');
   await p.waitForSelector('#bp-add');
   await p.evaluate(async()=>{
    const {state}=await import('/js/core/state.js');
    const db=await import('/js/core/db.js');
    state.settings.hide=false;state.settings.autoHide=false;state.bmonth='2026-12';
    state.cats=[{name:'Kebutuhan',type:'expense',subs:[{name:'Belanja'},{name:'Tagihan'}]},{name:'Keinginan',type:'expense',subs:[{name:'Kuliner'}]},{name:'Tabungan',type:'transfer',subs:[]}];
    state.mbudgets={'2026-12':{'Kebutuhan::Tagihan':100000,'Kebutuhan::Belanja':1000000,'Keinginan::Kuliner':500000}};
    state.budgetFunds={'2026-12':3000000};state.budgetCaps={};
    state.items=[{id:'fixture-tx',date:'2026-12-25',type:'expense',category:'Kebutuhan',subcategory:'Tagihan',wallet:'Fixture wallet',amount:130000,note:'Fixture',tags:[]}];
    state.goals=[
      {id:'ok',name:'On track',saved:600000,target:2000000,plan:100000,deadline:'2027-06',day:5,history:[{d:'2026-12-10',a:100000}]},
      {id:'short',name:'Behind on savings',saved:300000,target:1000000,plan:200000,deadline:'2027-04',day:25,history:[]},
      {id:'late',name:'Overdue goal',saved:100000,target:300000,plan:100000,deadline:'2026-11',day:10,history:[]}
    ];
    const future={wallet:'Fixture wallet',category:'Kebutuhan',subcategory:'Tagihan',amount:100000,frequency:'monthly',interval:1,first:'2026-12-20',active:true,estimate:false};
    await db.setKV('automation',[
      {...future,id:'far',name:'Far future bill',next:'2027-02-20'},
      {...future,id:'soon',name:'Next bill',next:'2026-12-29'},
      {...future,id:'due',name:'Overdue bill',next:'2026-12-27',message:'Fixture warning'},
      {...future,id:'paused',name:'Paused bill',next:'2026-12-20',active:false}
    ]);
    const edition=await import('/js/config/edition.js');
    // Purely browser-side credential fixture, no Firebase or real account.
    edition.billingUser({getIdTokenResult:async()=>({claims:{ragadPlan:'premium'}})},()=>{});
    (await import('/js/ui/shell.js')).render();
   });
   await p.waitForFunction(async()=> (await import('/js/config/edition.js')).hasAutomation);
   await check(p,'budgets',width,lang);
   if(!baseline){
    assert.equal(await p.locator('.journey-disclosure').count(),1);
    assert.equal(await p.locator('.journey-disclosure').getAttribute('open'),null);
    await p.locator('.journey-disclosure summary').click();
    assert.equal(await p.locator('.journey-steps li:visible').count(),5);
    assert.equal(await p.locator('.journey-steps [aria-current=step]').count(),1);
    assert.equal(await p.locator('.journey-steps a[href="#goals"]').count(),1);
    assert.equal(await p.locator('.journey-steps a[href="#zakat"]').count(),1);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await p.locator('.journey-disclosure summary').click();
    assert.equal(await p.locator('.bp-attention').count(),1);
    assert.equal(await p.locator('.bp-attention').getAttribute('open'),null);await p.locator('.bp-attention>summary').click();assert.match(await p.locator('.bp-attention').innerText(),/Tagihan/);
    await p.locator('.bp-attention-review').click();
    await p.waitForSelector('[data-panel="alerts"]:visible');
    assert.equal(await p.locator('[data-plan="alerts"]').getAttribute('aria-pressed'),'true');
    assert.match(await p.locator('[data-panel="alerts"]').innerText(),/Tagihan/);
   }
   await p.evaluate(()=>location.hash='goals'); await p.waitForSelector('.goal-grid');
   await check(p,'goals',width,lang);
   if(!baseline){
    assert.match(await p.locator('.goal-grid .goal').first().innerText(),/Overdue goal/);
    assert.match(await p.locator('.goal-grid .goal').nth(1).innerText(),/Behind on savings/);
    assert.equal(await p.locator('.goal .goal-reminder').count(),3);
    const before=await p.evaluate(()=>app.state.goals.length);
    await p.locator('[data-goal-example=vehicle]').click();
    assert.equal(await p.locator('#gname').inputValue(),lang==='id'?'Pajak & servis kendaraan':'Vehicle tax & servicing');
    assert.equal(await p.locator('#gtarget').inputValue(),'');
    assert.equal(await p.locator('#gsaved').inputValue(),'');
    await p.locator('#gf [data-close]').click();
    assert.equal(await p.evaluate(()=>app.state.goals.length),before);
   }
   await p.evaluate(()=>location.hash='automation');await p.waitForSelector('.rule-list .card');
   await check(p,'automation',width,lang);
   if(!baseline){
    assert.match(await p.locator('.rule-list .card').first().innerText(),/Overdue bill/i);
    assert.match(await p.locator('.rule-list .card').nth(1).innerText(),/Next bill/i);
    assert.match(await p.locator('.auto-next').innerText(),/Overdue bill/i);
    await p.locator('.rule-list .card').first().locator('[data-edit]').click();
    assert.equal(await p.locator('.rule-dialog input[name=title]').inputValue(),'Overdue bill');
    await p.locator('.rule-dialog button').first().click();
    const before=await p.evaluate(async()=> (await (await import('/js/core/db.js')).getKV('automation')).length);
    await p.locator('[data-rule-example=internet]').click();
    assert.equal(await p.locator('.rule-dialog input[name=title]').inputValue(),'Internet');
    assert.equal(await p.locator('.rule-dialog input[name=amount]').inputValue(),'');
    await p.locator('.rule-dialog button').first().click();
    assert.equal(await p.evaluate(async()=> (await (await import('/js/core/db.js')).getKV('automation')).length),before);
   }
   await c.close();
  }
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Jakarta'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/index.html?demo=1#automation');
  await p.waitForSelector('.auto-sample input');
  assert.equal(await p.locator('#new-rule').count(),0);
  assert.equal(await p.locator('[data-rule-example]:disabled').count(),3);
  await p.locator('.auto-sample input').fill('2027-01-01');
  assert((await p.locator('.auto-sample output').innerText()).length>0);
  await check(p,'automation-demo',390,'id');
  await p.evaluate(()=>location.hash='goals');await p.waitForSelector('[data-goal-example]');
  assert.equal(await p.locator('[data-goal-example]:disabled').count(),4);
  assert.equal(await p.locator('.journey-examples a[href="#budgets"]').count(),1);
  await c.close();
  assert.deepEqual(errors,[]);
  console.log('PASS stage 4: 390/1440 ID/EN, local fixture, saved budget priorities, goals ordering, actual entitled automation schedules, edit mapping, demo locked preview, no overflow / page errors.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
