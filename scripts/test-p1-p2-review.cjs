const assert=require('node:assert/strict'),http=require('node:http');
const {chromium}=require('playwright'),{preview}=require('./preview.cjs');
const server=http.createServer(preview);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
 try{
 for(const width of [390,1440])for(const lang of ['id','en']){
 const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},timezoneId:'Asia/Jakarta',serviceWorkers:'block',reducedMotion:'reduce'});
 const unexpected=[],errors=[];
 await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')&&['GET','HEAD'].includes(r.request().method())?r.continue():(unexpected.push(r.request().url()),r.abort()));
 await ctx.addInitScript(lang=>localStorage.setItem('lang',lang),lang);
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 const go=async(r,selector)=>{await p.evaluate(r=>location.hash=r,r);await p.locator(selector).first().waitFor({state:'attached'});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));};
 await p.goto(origin+'/index.html?demo=1#summary');await p.locator('.summary-period-overview').waitFor();
 assert.equal(await p.locator('.summary-period-overview strong').count(),2);
 assert.equal(await p.locator('.wallet-stack [data-index="-1"]').count(),1);
 let baseline=await p.evaluate(()=>JSON.stringify({items:app.state.items,assets:app.state.assets,goals:app.state.goals}));
 await go('reports','.p1-report-finding');await p.locator('#report-finding-more').click();assert(await p.locator('.report-groups').isVisible());
 // Switch back to report overview and use its contextual AI link (no sending).
 await p.locator('.report-switch button').first().click();
 await p.locator('a[href="#advisor?from=reports"]').click();await p.locator('.ta-source-context').waitFor();
 assert.match(await p.locator('.ta-source-context').innerText(),lang==='en'?/From Reports/:/Dari Laporan/);
 assert.match(await p.locator('.ta-card').first().innerText(),lang==='en'?/Monthly check-up/:/Baca arah/);
 assert(await p.locator('#ta-send').isDisabled());await p.locator('.ta-card').first().click();assert.match(await p.locator('.ta-demo-response').innerText(),lang==='en'?/not a real AI answer/:/bukan jawaban AI asli/);
 await go('assets','.asset-workspace');assert.equal(await p.locator('[data-grp=cash] [data-w]').count(),4);
 assert.equal(await p.locator('[data-grp=likuid] [data-w]').count(),0);
 assert.equal(await p.locator('[data-grp=loan]').count(),1);
 await go('zakat','.p1-zakat-nav');await p.locator('[data-zjump=infak]').click();assert.equal(await p.locator('#kind').inputValue(),'infak');
 assert(await p.locator('#giving-history').evaluate(el=>el.open));
 assert(await p.locator('[data-charity=infak]').isDisabled());
 await p.locator('[data-zjump=fitrah]').click();assert(await p.locator('#fitrah').evaluate(el=>el.closest('details').open));
 await go('automation','.automation-preview');assert.match(await p.locator('.p1-inline-note').innerText(),lang==='en'?/records only/:/hanya mencatat/);
 await go('family','.family-today-metrics');assert.equal(await p.locator('.family-today-metrics>a').count(),3);
 assert(await p.locator('.family-overview').evaluate(el=>el.compareDocumentPosition(document.querySelector('.family-scope-guide'))&Node.DOCUMENT_POSITION_FOLLOWING));
 await p.locator('.family-scope-more summary').click();assert(await p.locator('.family-scope-grid').isVisible());
 await go('calendar','#agenda-view');
 assert.equal(await p.locator('#agenda-view [data-mode=list]').getAttribute('aria-pressed'),String(width===390));
 assert.equal(await p.locator('#agenda-compose').evaluate(el=>el.open),false);
 await p.locator('#agenda-compose>summary').click();assert(await p.locator('#event-form').isVisible());assert(await p.locator('#event-save').isDisabled());
 await p.locator('#agenda-view [data-mode=month]').click();assert(await p.locator('#event-form').isVisible());
 await go('maintenance','#maintenance-compose');
 await p.evaluate(async()=>{const {today,shiftDay}=await import('/js/core/format.js');app.state.familyData={maintenance:[['late',-1],['soon',2],['later',20]].map(([id,n])=>({id,title:'Synthetic '+id,dueDate:shiftDay(today(),n),repeat:'none',completed:false}))};app.render()});
 assert.deepEqual(await p.locator('.maintenance-bucket').evaluateAll(els=>els.map(el=>el.dataset.bucket)),['late','soon','later']);
 assert.equal(await p.locator('#maintenance-compose').evaluate(el=>el.open),false);
 await p.locator('#maintenance-compose>summary').click();assert(await p.locator('#maintenance-save').isDisabled());
 await go('couple','.couple-count');assert.equal(await p.locator('.couple-count').count(),3);
 assert.equal(await p.evaluate(()=>JSON.stringify({items:app.state.items,assets:app.state.assets,goals:app.state.goals})),baseline);
 await go('categories','#category-search');await p.locator('#category-search').fill('zzzzzz-no');assert.equal(await p.locator('#category-result-count').innerText(),'0');
 await go('data','.import-steps');assert.equal(await p.locator('[data-import-step="1"]').getAttribute('aria-current'),'step');
 assert(await p.locator('#file').isDisabled());assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 await ctx.close();
 }
 // Fresh, isolated local workspace. Verify forms still save only when explicitly submitted.
 const local=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Jakarta',serviceWorkers:'block',reducedMotion:'reduce'});
 await local.route('**/*',r=>r.request().url().startsWith(origin+'/')&&['GET','HEAD'].includes(r.request().method())?r.continue():r.abort());
 const q=await local.newPage();await q.goto(origin+'/index.html?start=1');await q.locator('#wl-skip').click();
 await q.waitForFunction(()=>app.state.startedFree===true);
 await q.evaluate(()=>{app.state.startedFree=false;location.hash='calendar'});
 await q.locator('#agenda-compose>summary').click();await q.locator('#event-title').fill('Synthetic school appointment');
 await q.locator('#event-kind').selectOption('school');await q.locator('#event-save').click();
 await q.waitForFunction(()=>app.state.familyData.events.some(x=>x.title==='Synthetic school appointment'));
 assert.equal(await q.locator('#agenda-compose').evaluate(el=>el.open),false);
 await q.locator('[data-edit-event]').first().click();assert(await q.locator('#event-form').isVisible());await q.locator('#event-cancel').click();
 assert.equal(await q.locator('#agenda-compose').evaluate(el=>el.open),false);
 await q.evaluate(()=>location.hash='maintenance');await q.locator('#maintenance-compose>summary').click();await q.locator('#maintenance-title').fill('Synthetic AC service');await q.locator('#maintenance-save').click();
 await q.waitForFunction(()=>app.state.familyData.maintenance.some(x=>x.title==='Synthetic AC service'));
 assert.equal(await q.locator('#maintenance-compose').evaluate(el=>el.open),false);
 await q.locator('[data-edit-maintenance]').first().click();assert(await q.locator('#maintenance-form').isVisible());await q.locator('#maintenance-cancel').click();assert.equal(await q.locator('#maintenance-compose').evaluate(el=>el.open),false);
 assert.equal(await q.evaluate(()=>app.state.items.length),0,'planning must not write ledger transactions');
 await local.close();
 console.log('PASS P1/P2: 390/1440 ID/EN; category drill-down, wallet groups, ZIS tabs, period context, agenda list/month and forms, maintenance groups, no ledger changes/remote requests, demo locks.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
