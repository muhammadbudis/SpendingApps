const fs=require('fs'),path=require('path'),http=require('http'),{chromium}=require('playwright'),{preview}=require('./preview.cjs');
const folder=process.env.RAGAD_MOTION_INPUT;fs.mkdirSync(folder,{recursive:true});const version=require('../version.json').version;
(async()=>{const server=http.createServer(preview);await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({channel:'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});try{for(const lang of ['id','en']){
 const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Jakarta',serviceWorkers:'block',reducedMotion:'reduce',colorScheme:'light'});
 await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await ctx.addInitScript(({lang,version})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version);localStorage.setItem('theme','light');},{lang,version});
 const p=await ctx.newPage();p.setDefaultTimeout(20000);await p.clock.setFixedTime(new Date('2026-12-29T06:00:00+07:00'));
 const shot=async name=>{await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});await p.screenshot({path:path.join(folder,name+'-'+lang+'.png'),animations:'disabled'});};
 await p.goto(origin+'/index.html?demo=1#home');await p.locator('#safe-spend-amount').waitFor();await shot('home');
 await p.locator('#home-capture-input').fill(lang==='id'?'kopi 25rb, roti 18rb':'coffee 25k, bread 18k');
 await p.locator('#home-capture-form button').click();await p.locator('#quick-batch-form').waitFor();
 for(const row of await p.locator('.quick-batch-row').all()){
   const cat=row.locator('[data-q-cat]'),wallet=row.locator('[data-q-wallet]');const opt=await cat.locator('option').evaluateAll(els=>els.find(e=>e.value&&e.textContent.includes('Kebutuhan'))?.value||els.find(e=>e.value)?.value);
   if(opt)await cat.selectOption(opt);const w=await wallet.locator('option').evaluateAll(els=>els.find(e=>e.value)?.value);if(w)await wallet.selectOption(w);
 }
 await shot('review');await p.locator('#quick-batch-form [data-cancel]').click();
 await p.evaluate(()=>location.hash='budgets');await p.locator('.journey-disclosure').waitFor();await p.locator('.journey-disclosure summary').click();await shot('plan');
 await p.evaluate(()=>location.hash='zakat');await p.locator('.demo-route-note').first().waitFor();await p.evaluate(()=>scrollTo(0,0));await shot('zakat');
 await p.goto(origin+'/index.html?start=1#data');if(await p.locator('#wl-skip').isVisible())await p.locator('#wl-skip').click();await p.evaluate(()=>location.hash='data');await p.locator('#backup-encrypted').waitFor();await p.locator('#backup-encrypted').click();await p.locator('#backup-password-dialog').waitFor();await shot('backup');await ctx.close();
 }console.log('Captured actual synthetic Ragad screens for ID and EN');}finally{await browser.close();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
