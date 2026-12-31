// Isolated budget visual-first regression: existing plan math and saved usage only.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const {preview}=require('./preview.cjs');
const version=require('../version.json').version;
const server=http.createServer(preview);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 const errors=[],unexpected=[];
 const shots=process.env.RAGAD_BUDGET_VISUAL_SHOTS;
 if(shots)fs.mkdirSync(shots,{recursive:true});
 try {
  for(const width of [390,1440]) for(const lang of ['id','en']){
   const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Jakarta',colorScheme:'dark'});
   await ctx.route('**/*',r=>{const q=r.request();if(q.url().startsWith(origin+'/')&&['GET','HEAD'].includes(q.method())&&!q.url().includes('/api/'))return r.continue();unexpected.push(q.url());return r.abort()});
   const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
   await p.clock.setFixedTime(new Date('2026-12-29T06:00:00+07:00'));
   await p.addInitScript(({version,lang})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{version,lang});
   await p.goto(origin+'/index.html?demo=1#budgets');await p.locator('#bp-edit-saved').waitFor();
   assert.equal(await p.locator('#bp-form').count(),0);await p.locator('#bp-edit-saved').click();await p.locator('#bp-add').waitFor();
   await p.evaluate(async()=>{
    const {state}=await import('/js/core/state.js');
    state.bmonth='2026-12';state.settings.hide=false;state.settings.autoHide=false;
    state.cats=[{name:'Kebutuhan',type:'expense',hidden:false,subs:[{name:'Makanan'},{name:'Transportasi'}]},{name:'Keinginan',type:'expense',hidden:false,subs:[{name:'Hiburan'}]},{name:'Tabungan',type:'transfer',hidden:false,subs:[{name:'Dana darurat'}]}];
    state.mbudgets={'2026-12':{'Kebutuhan::Makanan':1000000,'Kebutuhan::Transportasi':500000,'Keinginan::Hiburan':500000,'Tabungan::Dana darurat':1000000}};
    state.budgetFunds={'2026-12':4000000};
    state.budgetDebtPlans={};state.budgetCaps={};
    state.items=[{id:'fixture-spend',date:'2026-12-10',type:'expense',amount:600000,category:'Kebutuhan',subcategory:'Makanan',wallet:'Fixture'},{id:'fixture-over',date:'2026-12-11',type:'expense',amount:550000,category:'Kebutuhan',subcategory:'Transportasi',wallet:'Fixture'}];
    (await import('/js/ui/shell.js')).render();
   });
   const row=p.locator('[data-bp-usage="0"]'),input=p.locator('#bp-amount-0');
   assert.equal(await row.isVisible(),true);
   assert.match(await row.innerText(),/60%/);
   assert.equal(await row.locator('.progress i').evaluate(el=>el.style.width),'60%');
   const over=p.locator('[data-bp-usage="1"]');
   assert.match(await over.innerText(),/110%/);
   assert.equal(await over.locator('.progress i').evaluate(el=>el.style.width),'100%');
   assert.ok(await p.locator('.bp-live #bp-allocation').isVisible());
   assert.equal(await p.locator('[data-bp-segment=remaining]').evaluate(el=>el.style.flexBasis),'25%');
   assert.equal(await p.locator('.bp-plan-heading #bp-add').count(),1);
   assert.equal(await p.locator('#bp-remaining-line').isVisible(),false);
   assert.equal(await p.locator('.bp-planning-tools').getAttribute('open'),null);
   assert.equal(await p.locator('.bp-advanced').getAttribute('open'),null);
   await p.evaluate(()=>scrollTo(0,0));
   assert.ok((await input.boundingBox()).y< (width===390?740:840));
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   if(shots){await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:path.join(shots,'budget-first-'+width+'-'+lang+'.png')});}
   await input.fill('2000000');
   assert.equal(await row.isVisible(),false,'Saved usage must not imply a draft allocation is current');
   assert.equal(await over.isVisible(),true);
   await input.fill('1000000');
   assert.equal(await row.isVisible(),true);
   await p.locator('#hide-btn').click();
   assert.equal(await p.locator('[data-bp-usage]').count(),0);
   assert.equal(await p.locator('#bp-allocation').isVisible(),false);
   await ctx.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('PASS budget visual-first: 390/1440 ID/EN, no overflow, existing saved row progress (clipped only visually), draft mismatch and privacy hide progress, plan details and edit controls reachable.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
