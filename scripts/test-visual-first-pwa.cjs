// Integrated visual-first routes in real service-worker cache, synthetic demo.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{chromium}=require('playwright'),{preview}=require('./preview.cjs');
const server=http.createServer(preview),shots=process.env.RAGAD_VISUAL_FIRST_SHOTS;
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const ctx=await chromium.launchPersistentContext('',{channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],viewport:{width:390,height:844},timezoneId:'Asia/Jakarta',reducedMotion:'reduce'});
 const errors=[];
 try{
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(30000);
  await p.clock.setFixedTime(new Date('2026-12-29T09:30:00+07:00'));
  await p.goto(origin+'/index.html?start=1');await p.locator('#wl-skip').click();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await p.goto(origin+'/index.html?demo=1#home');await p.locator('#safe-spend-amount').waitFor();
  const checks=[['home','#safe-spend-amount'],['summary','.wallet-total-amount'],['tx','.tx-summary'],['budgets','#bp-edit-saved'],['wallets','#wallet-daily-total'],['assets','.asset-hero .big'],['reports','.flow-hero .big']];
  const count=await p.evaluate(()=>app.state.items.length);
  for(const width of [390,1440])for(const lang of ['id','en'])for(const theme of ['light','dark']){
   await p.setViewportSize({width,height:width===390?844:900});
   await p.evaluate(async({lang,theme})=>{const {setLang}=await import('/js/core/i18n.js');setLang(lang);Object.assign(app.state.settings,{hide:false,autoHide:false,theme});document.documentElement.dataset.theme=theme;app.render()},{lang,theme});
   for(const [route,selector] of checks){
    await p.evaluate(r=>location.hash=r,route);await p.waitForSelector('html[data-route="'+route+'"]');await p.locator(selector).first().waitFor();
    await p.evaluate(async()=>{await document.fonts.ready;scrollTo(0,0);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflow '+width+' '+lang+' '+theme);
    assert.equal(await p.evaluate(()=>app.state.items.length),count);
    if(shots&&lang==='id'){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,route+'-'+width+'-'+theme+'.png')});}
   }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS seven visual-first screens from actual PWA cache, 390/1440, ID/EN, light/dark, no ledger mutation.');
 }finally{await ctx.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
