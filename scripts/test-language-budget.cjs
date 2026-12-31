const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright'),{preview}=require('./preview.cjs');
const server=http.createServer(preview),shots=process.env.RAGAD_LANG_SHOTS;
const digits=s=>s.replace(/\D/g,'');
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({channel:'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});let count=0;
try{
for(const width of [390,1440])for(const lang of ['en','id'])for(const demo of [true,false]){
 const ctx=await browser.newContext({viewport:{width,height:width===390?844:960},timezoneId:'Asia/Jakarta',reducedMotion:'reduce',serviceWorkers:'block'});
 await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')&&['GET','HEAD'].includes(r.request().method())?r.continue():r.abort());
 await ctx.addInitScript(lang=>localStorage.setItem('lang',lang),lang);
 const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/index.html'+(demo?'?demo=1':'')+'#home');
 if(!demo){await p.locator('#wl-skip').waitFor({state:'visible'});await p.locator('#wl-skip').click();}
 await p.waitForFunction(()=>window.app&&document.documentElement.dataset.route==='home'&&!document.querySelector('.app').inert);
 const routes=await p.evaluate(async()=>Object.keys((await import('/js/ui/shell.js')).ROUTES));
 const go=async route=>{await p.evaluate(route=>location.hash='#'+route,route);await p.waitForFunction(route=>document.documentElement.dataset.route===route&&document.querySelector('#page')?.getAttribute('aria-busy')!=='true',route);await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});};
 for(const route of routes){await go(route);count++;
  assert.equal(await p.locator('html').getAttribute('lang'),lang);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflow '+width+' '+lang);
  if(lang==='en'){
   const leaked=await p.evaluate(async()=>{const {t}=await import('/js/core/i18n.js');const out=new Set();const w=document.createTreeWalker(document.querySelector('#page'),NodeFilter.SHOW_TEXT);
    for(let n;n=w.nextNode();){const s=n.textContent.trim(),el=n.parentElement;if(s&&s.length<=200&&el.getClientRects().length&&!el.closest('[hidden], [aria-hidden=true], script,style, [role=img]')&&t(s)!==s)out.add(s);}
    for(const el of document.querySelectorAll('#page [title],#page [aria-label],#page [placeholder]'))if(el.getClientRects().length)for(const k of ['title','aria-label','placeholder']){const s=el.getAttribute(k);if(s&&t(s)!==s)out.add(s);}
    return [...out];});
   assert.deepEqual(leaked,[],route+' untranslated known UI text '+width+' '+(demo?'demo':'local'));
  }
 }
 if(!demo){
   // Fresh, synthetic local ledger; no production identity or network.
   await go('settings');
   await p.locator('#slang').evaluate(el=>{const d=el.closest('details');if(d)d.open=true;});
   await p.locator('#slang [data-v="'+(lang==='en'?'id':'en')+'"]').click();
   await p.waitForFunction(l=>document.documentElement.lang===l,lang==='en'?'id':'en');
   await p.locator('#slang').evaluate(el=>{const d=el.closest('details');if(d)d.open=true;});
   await p.locator('#slang [data-v="'+lang+'"]').click();
   await p.waitForFunction(l=>document.documentElement.lang===l,lang);
   await p.evaluate(async lang=>{
    const names=lang==='en'?['Groceries','School','Coffee','Emergency fund']:['Belanja harian','Sekolah','Kopi','Dana darurat'];
    const {state}=await import('/js/core/state.js');const db=await import('/js/core/db.js');const ym=(await import('/js/core/format.js')).today().slice(0,7);
    state.bmonth=ym;state.settings.hide=false;state.settings.autoHide=false;
    state.cats=[{name:'Kebutuhan',type:'expense',subs:[{name:names[0]},{name:names[1]}]},{name:'Keinginan',type:'expense',subs:[{name:names[2]}]},{name:'Tabungan',type:'transfer',subs:[{name:names[3]}]},{name:'Transfer',type:'transfer',subs:[]},{name:'Proyek Rumah Budi',type:'expense',subs:[]}];
    state.mbudgets={[ym]:{['Kebutuhan::'+names[0]]:5200000,['Kebutuhan::'+names[1]]:1800000,['Keinginan::'+names[2]]:1500000,['Tabungan::'+names[3]]:2500000,'Transfer':500000,'Proyek Rumah Budi':500000}};
    state.budgetDebtPlans={[ym]:500000};state.budgetFunds={};state.budgetCaps={};
    await db.commitLedger([],{meta:{cats:state.cats,mbudgets:state.mbudgets,budgetDebtPlans:state.budgetDebtPlans,budgetFunds:state.budgetFunds,budgetCaps:state.budgetCaps,settings:state.settings}});
   },lang);
   await go('budgets');await p.locator('[data-budget-unallocated]').waitFor();
   assert.equal(await p.locator('[data-budget-unallocated]').innerText(),'–');
   assert.equal(digits(await p.locator('[data-budget-allocated]').innerText()),'12500000');
   const checkOrder=()=>p.evaluate(()=>{
     const workspace=document.querySelector('.budget-workspace');
     const funds=workspace.querySelector(':scope > .budget-fund-summary');
     const composition=workspace.querySelector(':scope > .budget-allocation-disclosure');
     const tabs=workspace.querySelector(':scope > .plan-tabs');
     return funds?.nextElementSibling===composition&&composition?.nextElementSibling===tabs;
   });
   assert.equal(await checkOrder(),true);
   const disclosure=p.locator('.budget-allocation-disclosure');
   assert.equal(await disclosure.getAttribute('open'),null);
   await disclosure.locator('summary').click();
   const shares=await disclosure.locator('.allocation dd:last-child').allTextContents();
   for(const tab of ['alerts','gaps','all']){
     await p.locator('[data-plan="'+tab+'"]').click();
     assert.equal(await disclosure.isVisible(),true);
     assert.equal(await disclosure.getAttribute('open'),'');
     assert.deepEqual(await disclosure.locator('.allocation dd:last-child').allTextContents(),shares);
     assert.equal(await checkOrder(),true);
   }
   await disclosure.locator('summary').click();
   if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,'overview-unset-'+lang+'-'+width+'.png')});}
   await p.locator('#budget-funds-edit').click();await p.locator('#bp-funds').waitFor();
   await p.locator('.bp-advanced>summary').click();
   for(const [key,display] of [['Kebutuhan','Needs'],['Keinginan','Wants'],['Tabungan','Savings']]){
    const field=p.locator('[data-cap="'+key+'"]');assert.equal(await field.locator('..').locator('span').innerText(),lang==='en'?display:key);
   }
   assert.equal(await p.locator('[data-cap="Proyek Rumah Budi"]').locator('..').locator('span').innerText(),'Proyek Rumah Budi');
   if(shots)await p.locator('.bp-advanced').screenshot({path:path.join(shots,'advanced-'+lang+'-'+width+'.png')});
   await p.locator('.bp-advanced>summary').click();
   await p.locator('#bp-funds').fill(lang==='en'?'15,000,000':'15.000.000');
   assert.equal(digits(await p.locator('#bp-live-value').innerText()),'2500000');
   await p.locator('#bp-amount-0').fill(lang==='en'?'5,700,000':'5.700.000');
   assert.equal(digits(await p.locator('#bp-live-value').innerText()),'2000000');
   assert.equal(digits(await p.locator('[data-bp-group-total="Kebutuhan"]').innerText()),'7500000');
   assert.equal(await p.locator('#bp-amount-0').inputValue(),lang==='en'?'5,700,000':'5.700.000');
   await p.locator('#bp-amount-0').fill(lang==='en'?'5,200,000':'5.200.000');
   await p.locator('#bp-funds').fill('10000000');assert.match(await p.locator('#bp-live-label').innerText(),lang==='en'?/Over available funds/:/Melebihi dana/);
   await p.locator('#bp-funds').fill('15000000');
   await p.evaluate(()=>scrollTo(0,0));
   if(shots)await p.screenshot({path:path.join(shots,'editor-'+lang+'-'+width+'.png')});
   await p.locator('#bp-save-quick').click();await p.waitForFunction(()=>document.querySelector('#bp-reset')?.hidden);
   // Saved budget view must retain both the allocation and the remaining amount.
   await go('home');await go('budgets');await p.locator('[data-budget-unallocated]').waitFor();
   assert.equal(digits(await p.locator('[data-budget-unallocated]').innerText()),'2500000');
   assert.equal(digits(await p.locator('[data-budget-funds]').innerText()),'15000000');
   assert.equal(digits(await p.locator('[data-budget-allocated]').innerText()),'12500000');
   assert.equal(await checkOrder(),true);
   if(shots){await p.waitForTimeout(2500);await p.screenshot({path:path.join(shots,'overview-'+lang+'-'+width+'.png')});await p.locator('.budget-allocation-disclosure>summary').click();await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:path.join(shots,'composition-above-tabs-'+lang+'-'+width+'.png'),fullPage:true});}
   // Language switch only changes display. Canonical category keys and stored amounts remain intact.
   const saved=await p.evaluate(()=>({budgets:app.state.mbudgets[app.state.bmonth],funds:app.state.budgetFunds[app.state.bmonth],debt:app.state.budgetDebtPlans[app.state.bmonth],items:app.state.items}));
   assert.equal(saved.budgets['Kebutuhan::'+(lang==='en'?'Groceries':'Belanja harian')],5200000);assert.equal(saved.budgets['Proyek Rumah Budi'],500000);assert.equal(saved.funds,15000000);assert.equal(saved.debt,500000);assert.equal(saved.items.length,0);
 }
 assert.deepEqual(errors,[]);await ctx.close();
}
console.log('PASS language + budgets: '+count+' menu/viewport/locale/workspace route checks; known labels, actual ID/EN toggle, custom category names, grouped inputs, unallocated/over allocation, stored budget and debt, no transactions.');
}finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
