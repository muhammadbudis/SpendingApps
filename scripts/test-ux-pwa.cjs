// Short PWA smoke for each UI candidate commit (isolated loopback; no production data).
const assert=require('node:assert/strict'),http=require('http'),{chromium}=require('playwright'),{preview}=require('./preview.cjs');
(async()=>{const server=http.createServer(preview);await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const ctx=await chromium.launchPersistentContext('',{channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],viewport:{width:390,height:844},timezoneId:'Asia/Jakarta',reducedMotion:'reduce'});
try{const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(60000);
await page.goto(origin+'/index.html?start=1');await page.locator('#wl-skip').click();await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
const cdp=await ctx.newCDPSession(page),manifest=await cdp.send('Page.getAppManifest');assert.equal(manifest.errors.filter(e=>e.critical).length,0);assert.equal(JSON.parse(manifest.data).display,'standalone');
const install=await cdp.send('Page.getInstallabilityErrors');assert.deepEqual(install.installabilityErrors,[]);
const routes=(process.env.UX_PWA_ROUTES||'home,more').split(',');
await ctx.setOffline(true);await page.evaluate(r=>location.hash=r,routes[0]);await page.reload();await page.waitForSelector('html[data-route="'+routes[0]+'"]');
for(const width of [390,1440]){await page.setViewportSize({width,height:width===390?844:900});for(const r of routes){await page.evaluate(r=>location.hash=r,r);await page.waitForSelector('html[data-route="'+r+'"]');await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});assert.equal(await page.locator('#page').evaluate(el=>el.children.length>0),true);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,r+' '+width);}}
assert.equal(await page.evaluate(()=>app.state.items.length),0);console.log('PASS PWA stand-alone manifest, installability and offline reload/routes at 390/1440: '+routes.join(', '));}
finally{await ctx.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1});
