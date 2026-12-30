// UI regression for reports/assets on an isolated loopback browser. No real data or external requests.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright'),{preview}=require('./preview.cjs');
const server=http.createServer(preview), shots=process.env.RAGAD_ANALYSIS_SHOTS, before=process.env.RAGAD_ANALYSIS_BASELINE==='1';
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
 const errors=[],external=[];
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Jakarta'});
  await ctx.route('**/*',r=>{const req=r.request();if(req.url().startsWith(origin+'/')&&['GET','HEAD'].includes(req.method()))return r.continue();external.push(req.method()+' '+req.url());return r.abort()});
  const p=await ctx.newPage();p.setDefaultTimeout(15000);await p.clock.setFixedTime(new Date('2026-12-29T09:30:00+07:00'));p.on('pageerror',e=>errors.push(e.message));
  const layout=async()=>{await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'document overflow')};
  const go=async r=>{await p.evaluate(r=>location.hash=r,r);await p.waitForSelector('html[data-route="'+r+'"]');};
  const shot=async(name,el)=>{if(shots){fs.mkdirSync(shots,{recursive:true});if(el)await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));else await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:path.join(shots,(before?'before-':'after-')+name+'.png')})}};
  const init=async(lang)=>{await p.evaluate(async lang=>{const {setLang}=await import('/js/core/i18n.js');setLang(lang);Object.assign(app.state.settings,{hide:false,autoHide:false});app.render()},lang)};
  await p.goto(origin+'/index.html?demo=1#reports');await p.locator('.flow-hero').waitFor();
  for(const lang of ['id','en'])for(const width of [390,1440]){
   await p.setViewportSize({width,height:width===390?844:900});await go('reports');await init(lang);await layout();
   await p.evaluate(async()=>{const {periodFor}=await import('/js/core/periods.js');app.state.period=periodFor('month','2026-12');app.state.reportView=0;app.render()});
   await p.locator('.daily .dbar').first().waitFor();await layout();
   const original=await p.evaluate(async()=>{const {periodStats,previousPeriod}=await import('/js/core/periods.js');const s=periodStats(app.state.period),prev=periodStats(previousPeriod(app.state.period));return {income:s.income,expense:s.expense,net:s.net,oldIncome:prev.income,oldExpense:prev.expense,days:s.items.filter(t=>t.type==='expense').length}});
   assert.equal((await p.locator('.flow-hero .big').innerText()).replace(/\D/g,''),String(Math.abs(original.net)));
   const flows=p.locator('.flow-values strong');assert.equal((await flows.nth(0).innerText()).replace(/\D/g,''),String(original.income));assert.equal((await flows.nth(1).innerText()).replace(/\D/g,''),String(original.expense));
   const largest=await p.locator('.daily .dbar').evaluateAll(els=>els.map(e=>({d:e.dataset.dday,v:Number(e.dataset.v)})).sort((a,b)=>b.v-a.v)[0]);
   await shot('reports-'+lang+'-'+width);await shot('daily-'+lang+'-'+width,p.locator(before?'.daily':'.report-chart'));
   if(!before){
    assert.equal(await p.locator('.report-chart-scroll').count(),1);
    assert(await p.locator('.daily .dbar').first().evaluate(el=>el.getBoundingClientRect().width>=43));
    assert(await p.locator('.daily .dbar > small').first().isVisible());
    assert.equal(await p.locator('.report-switch button').count(),4);assert.equal(await p.locator('.health,.summary-health').count(),0);
    assert.match(await p.locator('.report-range-note').innerText(),lang==='en'?/Previous period/i:/Periode sebelumnya/i);
    await p.locator('[data-dday="'+largest.d+'"]').click();assert.match(await p.locator('.daily-sel').innerText(),new RegExp(String(largest.v).split('').join('[.,\\s]?')));
    await p.locator('[data-dgo="'+largest.d+'"]').click();await p.waitForURL('**#tx');assert.equal(await p.evaluate(()=>app.state.filter.from),largest.d);assert.equal(await p.evaluate(()=>app.state.filter.to),largest.d);
    await go('reports');
    await p.locator('.donut-card .legend .li').first().click();const sel=p.locator('.donut-card .dn-go');await sel.waitFor();await sel.click();await p.waitForURL('**#tx');assert.equal(await p.evaluate(()=>app.state.filter.type),'expense');
    await go('reports');
    await p.locator('[data-flow=income]').click();assert(await p.locator('.flow-detail').isVisible());await p.locator('#close-flow').click();
   }
   await p.evaluate(async()=>{const {periodFor}=await import('/js/core/periods.js');app.state.period=periodFor('12m');app.render()});
   await p.locator('.bars .col').first().waitFor();await layout();await shot('monthly-'+lang+'-'+width,p.locator(before?'.bars':'.report-chart'));
   if(!before){
    assert.equal(await p.locator('.bars .col').first().evaluate(e=>e.tagName),'BUTTON');
    assert(await p.locator('.report-month-note').isVisible());
    const last=p.locator('.bars .col').last(),month=await last.getAttribute('data-month');await last.click();assert.equal(await p.evaluate(()=>app.state.period.month),month);
    await p.locator('.daily').waitFor();
   }
   await go('assets');await p.locator('.asset-cards').waitFor();await layout();
   const nw=await p.evaluate(async()=> (await import('/js/pages/assets.js')).netWorth());
   assert.equal((await p.locator('.hero .big').innerText()).replace(/\D/g,''),String(Math.abs(nw.total)));
   await shot('assets-'+lang+'-'+width);
   if(!before){
    assert.equal(await p.locator('.asset-explain').getAttribute('open'),null);
    await p.locator('.asset-explain>summary').click();
    assert.ok(await p.locator('.asset-history-note').isVisible());
    assert.match(await p.locator('.asset-history-note').innerText(),lang==='en'?/Net worth history/i:/Riwayat kekayaan bersih/i);
    await p.locator('.asset-explain>summary').click();
    assert.equal(await p.locator('.asset-total-formula').count(),1);
    await p.evaluate(()=>{app.state.settings.hide=true;app.render()});await layout();
    assert.equal((await p.locator('.asset-hero .big').innerText()).replace(/\D/g,''),'');
    await go('reports');await p.locator('.flow-hero').waitFor();
    assert.equal((await p.locator('.flow-hero .big').innerText()).replace(/\D/g,''),'');
    assert.equal(await p.locator('.flow-values .delta').count(),0);
    assert(!((await p.locator('.report-axis').allInnerTexts()).join(' ')).match(/\d{3}/));
   }
  }
  if(!before){
   // Local empty ledger, then local-only synthetic new/legacy account with no previous period.
   const local=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Jakarta'});
   await local.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   const q=await local.newPage();q.on('pageerror',e=>errors.push(e.message));await q.clock.setFixedTime(new Date('2026-12-29T09:30:00+07:00'));
   await q.goto(origin+'/index.html?start=1');await q.locator('#wl-skip').click();await q.waitForFunction(()=>!!window.app);
   await q.evaluate(async()=>{app.state.startedFree=false;app.state.settings.hide=false;app.state.settings.autoHide=false;location.hash='reports';app.render()});
   await q.waitForSelector('html[data-route=reports]');assert(await q.locator('#page .empty').isVisible());
   await q.evaluate(async()=>{const {periodFor}=await import('/js/core/periods.js');app.state.items=[{id:'analysis-only',date:'2026-12-20',type:'income',category:'Pemasukan',subcategory:'Gaji',wallet:'Main',amount:500000,createdAt:1,note:'Fixture',tags:[]}];app.state.period=periodFor('month','2026-12');app.render()});
   await q.locator('.flow-hero').waitFor();assert.match(await q.locator('.flow-values .report-trend-note').first().innerText(),/Belum ada data periode sebelumnya/);
   assert.match(await q.locator('.report-chart-caption').innerText(),/Tidak ada pengeluaran/);
   assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await local.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(before?'Baseline screenshots 390/1440 EN/ID':'PASS reports/assets: current totals, current/previous and no-history copy, mobile readable chart, daily/month and donut drill-down, hidden money, demo and synthetic local empty/no-history, EN/ID, 390/1440, no external network');
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
