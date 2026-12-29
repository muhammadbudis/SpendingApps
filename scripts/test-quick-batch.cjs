// Batch A: synthetic local ledger only. No live account or external network traffic.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
const {preview}=require('./preview.cjs');
const server=http.createServer(preview), version=require('../version.json').version;
(async()=>{
 const parser=await import('../js/features/quick-transaction.js');
 const batch=parser.parseQuickBatch('kopi 25rb, roti 18rb pakai GoPay','id',['GoPay','Tunai']);
 assert.equal(batch.ok,true);assert.deepEqual(batch.drafts.map(({amount,wallet})=>[amount,wallet]),[[25000,'GoPay'],[18000,'GoPay']]);
 assert.equal(parser.parseQuickBatch('coffee 25,000; bread 18k','en').drafts[0].amount,25000);
 assert.equal(parser.parseQuickBatch('kopi 1,5jt, roti 18rb','id').drafts[0].amount,1500000);
 for(const text of ['kopi 2 porsi 25rb, roti 18rb','kopi 25rb, bayar utang 18rb','kopi 25rb; transfer 18rb','kopi 25rb, roti 18rb pakai Bank','kopi 25rb; ; roti 18rb','kopi 25rb, roti 18rb, susu 5rb, bensin 50rb, nasi 25rb, gula 7rb'])assert.equal(parser.parseQuickBatch(text,'id',['GoPay']).ok,false,text);
 assert.equal(parser.parseQuickBatch('kopi 25rb pakai GoPay','id',['GoPay','GO PAY']).ok,true);
 assert.equal(parser.parseQuickBatch('kopi 25rb pakai GoPay','id',['GoPay','gopay']).ok,false);
 assert.equal(parser.parseQuickBatch('makan dan minum 25rb','id').ok,true);
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 const errors=[];
 try{
  for(const width of [390,1440])for(const lang of ['id','en']){
   const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'Asia/Jakarta'});
   await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   const p=await ctx.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
   await p.clock.setFixedTime(new Date('2026-12-29T08:00:00+07:00'));
   await p.addInitScript(({lang,version})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{lang,version});
   await p.goto(origin+'/index.html#home');
   if(await p.locator('#wl-skip').isVisible())await p.locator('#wl-skip').click();
   await p.locator('#home-capture-input').waitFor();
   await p.evaluate(async()=>{
    const tx={id:'opening',type:'income',amount:2000000,date:'2026-12-29',time:'08:00',category:'Saldo Awal',subcategory:'',note:'Fixture',wallet:'GoPay',toWallet:'',tags:[],createdAt:1};
    app.state.items=[tx];app.state.extraWallets=['GoPay','Cash'];app.state.cats=[{name:'Kebutuhan',type:'expense',hidden:false,subs:[{name:'Makan & Minum',hidden:false}]},{name:'Pemasukan',type:'income',hidden:false,subs:[]}];
    app.state.mbudgets={'2026-12':{'Kebutuhan':1500000}};app.state.budgetDebtPlans={};app.state.budgetFunds={};app.state.budgetCaps={};app.state.assets=[];app.state.goals=[];app.state.privateWallets=[];
    Object.assign(app.state.settings,{payday:0,hide:false,autoHide:false});
    await app.db.commitLedger([tx],{replace:true,meta:{cats:app.state.cats,wallets:app.state.extraWallets,mbudgets:app.state.mbudgets}});
    app.render();
   });
   await p.locator('#safe-spend-card[data-state="ready"]').waitFor();
   const before=(await p.locator('#safe-spend-amount').innerText()).replace(/\D/g,'');
   assert.ok(Number(before)>0);
   assert.ok(await p.locator('#home-capture-input').evaluate(el=>el.getBoundingClientRect().top<650));
   const count=()=>p.evaluate(async()=>({state:app.state.items.length,db:(await app.db.getAll()).length}));
   const prepare=async()=>{await p.locator('#home-capture-input').fill(lang==='id'?'kopi 25rb, roti 18rb pakai GoPay':'coffee 25k, bread 18k using GoPay');await p.locator('#home-capture-form button').click();await p.locator('#quick-batch-form').waitFor();};
   await prepare();assert.deepEqual(await count(),{state:1,db:1});
   assert.equal(await p.locator('.quick-batch-row').count(),2);
   assert.deepEqual(await p.locator('[data-q-wallet]').evaluateAll(els=>els.map(el=>el.value)),['GoPay','GoPay']);
   const category=JSON.stringify(['Kebutuhan','Makan & Minum']);
   await p.locator('[data-q-cat]').first().selectOption(category);
   await p.locator('[data-q-cat]').last().selectOption('');
   await p.locator('#quick-batch-form [type=submit]').click();assert.ok((await p.locator('#quick-batch-error').innerText()).length>0);
   assert.deepEqual(await count(),{state:1,db:1});
   await p.locator('#quick-batch-form [data-cancel]').click();await p.locator('#quick-batch-form').waitFor({state:'hidden'});assert.deepEqual(await count(),{state:1,db:1});
   await prepare();
   for(const select of await p.locator('[data-q-cat]').all())await select.selectOption(category);
   await p.locator('[data-q-amount]').first().fill('26000');
   // A wallet can become private or the workspace change while a draft is open.
   await p.evaluate(()=>app.state.privateWallets.push('GoPay'));
   await p.locator('#quick-batch-form [type=submit]').click();assert.ok((await p.locator('#quick-batch-error').innerText()).length>0);assert.deepEqual(await count(),{state:1,db:1});
   await p.evaluate(()=>{app.state.privateWallets=[];app.db.useNamespace('batch-a-stale-test');});
   await p.locator('#quick-batch-form [type=submit]').click();assert.ok((await p.locator('#quick-batch-error').innerText()).length>0);assert.deepEqual(await count(),{state:1,db:0});
   await p.evaluate(()=>app.db.useNamespace(''));assert.deepEqual(await count(),{state:1,db:1});
   if(process.env.RAGAD_A_SHOTS){fs.mkdirSync(process.env.RAGAD_A_SHOTS,{recursive:true});await p.screenshot({path:process.env.RAGAD_A_SHOTS+'/batch-review-'+width+'-'+lang+'.png'});}
   assert.equal(await p.locator('#sheet').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
   await ctx.setOffline(true);
   await p.locator('#quick-batch-form').evaluate(form=>{form.requestSubmit();form.requestSubmit();});
   await p.locator('#quick-batch-form').waitFor({state:'hidden'});await p.waitForFunction(()=>app.state.items.length===3);
   await ctx.setOffline(false);
   assert.deepEqual(await count(),{state:3,db:3});
   assert.deepEqual(await p.evaluate(()=>app.state.items.filter(x=>x.source==='bulk').map(x=>x.amount).sort((a,b)=>a-b)),[18000,26000]);
   await p.locator('#safe-spend-card[data-state="ready"]').waitFor();
   const after=(await p.locator('#safe-spend-amount').innerText()).replace(/\D/g,'');
   assert.ok(Number(after)<Number(before));
   await p.reload();await p.locator('#home-capture-input').waitFor();assert.deepEqual(await count(),{state:3,db:3});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await ctx.close();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS Batch A: strict multi-item capture, ID/EN 390/1440, edit/category review, cancellation, atomic offline double-submit, stale workspace/private wallet rejection, reload, allowance recomputation, no overflow.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});

