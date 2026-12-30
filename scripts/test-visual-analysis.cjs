const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright'),{preview}=require('./preview.cjs');
const server=http.createServer(preview),before=process.env.RAGAD_ANALYSIS_BEFORE==='1',shots=process.env.RAGAD_VISUAL_ANALYSIS_SHOTS;
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r)); const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 const errors=[],external=[];
 try{
 for(const width of [390,1440])for(const lang of ['id','en']){
 const context=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Jakarta'});
 await context.route('**/*',r=>{if(r.request().url().startsWith(origin+'/')&&['GET','HEAD'].includes(r.request().method()))return r.continue();external.push(r.request().url());return r.abort()});
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date('2026-12-30T08:00:00+07:00'));
 const shot=async n=>{if(shots){fs.mkdirSync(shots,{recursive:true});await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});await page.screenshot({path:path.join(shots,(before?'before-':'after-')+n+'-'+width+'-'+lang+'.png'),fullPage:false})}};
 const layout=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width+' '+lang);
 const go=async route=>{await page.evaluate(r=>location.hash=r,route);await page.waitForSelector('html[data-route="'+route+'"]');await page.evaluate(()=>scrollTo(0,0))};
 const hidden=async hide=>page.evaluate(h=>{app.state.settings.hide=h;app.render()},hide);
 await page.goto(origin+'/index.html?demo=1#summary');await page.locator('.wallet-select').first().waitFor();
 await page.evaluate(async l=>{const {setLang}=await import('/js/core/i18n.js');setLang(l);Object.assign(app.state.settings,{hide:false,autoHide:false});app.render()},lang);
 await page.locator('.cash-calendar').waitFor();await layout();await shot('overview');
 if(!before){
  assert.ok(await page.locator('.wallet-select[data-index="-1"] .wallet-total-amount').isVisible());
  assert.equal(await page.locator('.wallet-select[data-index="-1"]').getAttribute('aria-pressed'),'true');
  const original=await page.locator('.wallet-select[data-index="0"] b').innerText();
  await page.locator('.wallet-select[data-index="0"]').click();
  assert.equal(await page.locator('.wallet-select[data-index="0"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.wallet-total-amount').innerText(),original);
  await page.locator('.wallet-select[data-index="-1"]').click();
  assert.equal(await page.locator('.wallet-select[data-index="-1"]').getAttribute('aria-pressed'),'true');
  await page.locator('.summary-help summary').first().click();assert.equal(await page.locator('.summary-help').first().getAttribute('open'),'');
  await page.locator('[data-kind="income"]').click();assert.equal(await page.locator('[data-kind="income"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-day]').first().click();assert.ok(await page.locator('#day-add').isVisible());await page.locator('#clear-day').click();
  const health=await page.evaluate(async()=>{const {health}=await import('/js/features/health.js');const {periodFor}=await import('/js/core/periods.js');return health(periodFor('month','2026-12')).score});assert.equal(Number(await page.locator('#summary-health .ring-c b').innerText()),health);
  await page.locator('#summary-health>summary').click();assert.equal(await page.locator('#summary-health .hp:visible').count(),3);
  await hidden(true);assert.equal((await page.locator('.wallet-total-amount').innerText()).replace(/\D/g,''),'');assert.equal(await page.locator('#page .ring').count(),0);assert.ok(await page.locator('.health-private').isVisible());assert.equal(await page.locator('.calendar-scale').count(),0);
  await hidden(false);
 }
 await go('reports');await page.evaluate(async()=>{const {periodFor}=await import('/js/core/periods.js');app.state.period=periodFor('month','2026-12');app.state.reportView=0;app.render()});await page.locator('.flow-hero').waitFor();await layout();await shot('reports');
 if(!before){
  const stats=await page.evaluate(async()=>{const {periodStats}=await import('/js/core/periods.js');return periodStats(app.state.period)});
  assert.equal((await page.locator('.flow-hero .big').innerText()).replace(/\D/g,''),String(Math.abs(stats.net)));
  assert.equal((await page.locator('.flow-values strong').first().innerText()).replace(/\D/g,''),String(stats.income));
  assert.equal(await page.locator('.report-switch button').count(),4);assert.equal(await page.locator('.summary-health,.allocation').count(),0);
  await page.locator('.report-info summary').first().click();assert.equal(await page.locator('.report-info').first().getAttribute('open'),'');
  await page.locator('[data-flow=income]').click();assert.ok(await page.locator('.flow-detail').isVisible());await page.locator('#close-flow').click();
  await page.locator('.daily .dbar').first().click();assert.ok(await page.locator('.daily-sel').isVisible());const day=await page.locator('.daily .dbar').first().getAttribute('data-dday');await page.locator('[data-dgo="'+day+'"]').click();await page.waitForURL('**#tx');assert.equal(await page.evaluate(()=>app.state.filter.from),day);
  await go('reports');await hidden(true);assert.equal((await page.locator('.flow-hero .big').innerText()).replace(/\D/g,''),'');assert.equal(await page.locator('.flow-values .delta').count(),0);
  await hidden(false);await layout();
 }
 await context.close();
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(before?'BASELINE visual Overview/Reports screenshot 390/1440 ID/EN':'PASS visual-first Overview/Reports: wallet filter, exact totals, health placement, bilingual, date and flow drilldown, privacy, viewport, no external requests');
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
