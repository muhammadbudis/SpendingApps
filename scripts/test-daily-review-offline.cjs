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
  await p.locator('#daily-review-details > summary').click();
  await p.locator('#daily-review-confirm').click();await p.locator('#daily-review-status[data-state="reviewed"]').waitFor();
  assert.equal(await p.evaluate(async()=> (await app.db.getAll()).length),0);
  await p.reload();await p.locator('#daily-review-status[data-state="reviewed"]').waitFor();
  assert.equal(await p.evaluate(async()=> (await app.db.getAll()).length),0);
  // The new compact ledger allocation and review sheet must also work from the SW cache.
  await p.evaluate(async()=>{
    const row=(id,type,amount,category)=>({id,type,amount,category,date:'2026-12-29',wallet:'Synthetic wallet',subcategory:'',toWallet:type==='transfer'?'Savings fixture':'',note:'synthetic '+id,createdAt:1});
    const items=[row('needs','expense',60000,'Kebutuhan'),row('wants','expense',20000,'Keinginan'),row('savings','transfer',20000,'Tabungan')];
    await app.db.commitLedger(items,{replace:true});app.state.items=items;app.state.settings.hide=false;app.state.settings.autoHide=false;app.state.revealed=true;app.render();location.hash='tx';
  });
  await p.locator('#tx-inbox-open').waitFor();assert.equal(await p.locator('.allocation').count(),0);
  await p.locator('#tx-inbox-open').click();await p.locator('#tx-quick').waitFor();
  await p.locator('[data-inbox-close]').click();
  await p.evaluate(()=>location.hash='budgets');await p.locator('#bp-review').click();
  assert.deepEqual(await p.locator('.budget-workspace > .allocation dd:last-child').allTextContents(),['60%','20%','20%']);
  assert.equal(await p.evaluate(async()=> (await app.db.getAll()).length),3);
  console.log('PASS offline PWA: daily marker, no ledger creation, inbox and budget-only exact allocation offline.');

 }finally{await ctx.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
