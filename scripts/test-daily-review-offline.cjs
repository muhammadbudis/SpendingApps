// Offline test with real service worker, isolated temporary browser profile and no network.
const assert=require('node:assert/strict'),http=require('node:http'),{chromium}=require('playwright'),{preview}=require('./preview.cjs');
const server=http.createServer(preview);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const ctx=await chromium.launchPersistentContext('',{channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],viewport:{width:390,height:844},timezoneId:'Asia/Jakarta',reducedMotion:'reduce'});
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(30000);await p.clock.setFixedTime(new Date('2026-12-29T19:00:00+07:00'));
  await p.goto(origin+'/index.html?start=1');await p.locator('#wl-skip').click();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await ctx.setOffline(true);await p.reload();await p.locator('#daily-review-status[data-state="open"]').waitFor();
  await p.locator('#daily-review-details summary').click();for(const box of await p.locator('.daily-review-check input').all())await box.check();
  await p.locator('#daily-review-confirm').click();await p.locator('#daily-review-status[data-state="reviewed"]').waitFor();
  assert.equal(await p.evaluate(async()=> (await app.db.getAll()).length),0);
  await p.reload();await p.locator('#daily-review-status[data-state="reviewed"]').waitFor();
  assert.equal(await p.evaluate(async()=> (await app.db.getAll()).length),0);
  console.log('PASS offline review: SW reload, explicit no-transaction review, persisted local marker, no ledger creation.');
 }finally{await ctx.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
