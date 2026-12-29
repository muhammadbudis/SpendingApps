const assert=require('node:assert/strict'),http=require('http'),path=require('path');
const {chromium}=require('playwright'),{preview}=require('./preview.cjs');
(async()=>{const server=http.createServer(preview);await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
const errors=[];try{for(const width of [390,1440])for(const lang of ['id','en']){
 const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},reducedMotion:'no-preference',serviceWorkers:'block',timezoneId:'Asia/Jakarta'});
 await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(lang=>{localStorage.setItem('lang',lang);localStorage.setItem('sideMini','');},lang);
 const go=async route=>{await p.evaluate(r=>location.hash=r,route);await p.waitForSelector('html[data-route="'+route+'"]');};
 const shot=async name=>{if(process.env.COMPONENT_SHOTS)await p.screenshot({path:path.join(process.env.COMPONENT_SHOTS,name+'-'+width+'-'+lang+'.png')});};
 await p.goto(origin+'/index.html?start=1');await p.locator('#wl-skip').click();await p.waitForSelector('#page:not([aria-busy])');
 assert.equal(await p.locator('#topbar.page-header h1').count(),1);
 assert.equal(await p.locator('#page .ui-skeleton').count(),0);
 await go('more');
 const row=p.locator('.ui-list-row[href="#budgets"]');await row.waitFor();
 const chev=row.locator('.ui-chevron');assert.equal(await chev.evaluate(el=>getComputedStyle(el).borderRadius),'50%');
 if(width===1440){await row.hover();await p.waitForFunction(()=>getComputedStyle(document.querySelector('.ui-list-row[href="#budgets"] .ui-chevron svg')).transform==='matrix(1, 0, 0, 1, 3, 0)');assert.match(await chev.locator('svg').evaluate(el=>getComputedStyle(el).transform),/matrix\(1, 0, 0, 1, 3, 0\)/);}
 await shot('more');
 assert.equal(await p.locator('#page .roadmap-info[hRef="#integrations"]').count(),1);
 await row.click();await p.waitForSelector('html[data-route="budgets"]');
 await go('reports');await p.locator('.ui-empty').waitFor();
 assert.match(await p.locator('.ui-empty').innerText(),lang==='en'?/Available with Basic/:/Tersedia mulai paket Basic/);
 await shot('empty');
 await go('tx');await p.locator(width===1440?'#tb-add':'#fab').click();await p.locator('#sheet[open]').waitFor();await shot('sheet');
 await p.keyboard.press('Escape');await p.locator('#sheet').waitFor({state:'hidden'});
 if(width===1440){assert.equal(await p.locator('#nav .nav-roadmap[href="#integrations"]').count(),1);
 const direct=p.locator('#paste-grid');assert.equal(await direct.count(),0);
 await p.locator('#tb-add-menu summary').click();assert.match(await p.locator('#tb-bulk').innerText(),lang==='en'?/Add multiple \/ paste table/:/Tambah banyak \/ tempel tabel/);await p.keyboard.press('Escape');}
 else {await p.locator('#menu-btn').click();await p.locator('#drawer.open').waitFor();assert.equal(await p.locator('.dw-list a[href="#integrations"]').count(),0);assert.equal(await p.locator('.dw-bottom .nav-roadmap[href="#integrations"]').count(),1);await p.keyboard.press('Escape');await p.locator('#drawer').waitFor({state:'hidden'});}
 await p.emulateMedia({reducedMotion:'reduce'});await go('more');if(width===1440){await row.hover();assert.equal(await chev.locator('svg').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');}
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' '+lang+' overflow');
 await p.goto(origin+'/index.html?demo=1#home');await p.locator('#safe-spend-card').waitFor();await shot('home');
 await go('reports');await p.locator('.demo-route-note').waitFor();await shot('demo-reports');
 await ctx.close();
}assert.deepEqual(errors,[]);console.log('PASS: 390/1440 ID/EN shared header, native full-row drilldown, roadmap placement, empty state, keyboard sheet, reduced motion, entry consolidation and demo.');}
finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
