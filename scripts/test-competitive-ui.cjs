// Cumulative competitive UI regression. All ledgers are synthetic, requests isolated.
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {chromium}=require('playwright');
const {preview}=require('./preview.cjs');
const routes=['home','summary','tx','reports','assets','wallets','budgets','goals','automation','zakat','advisor','family','calendar','maintenance','couple','more','categories','settings','data','integrations'];
const shots=process.env.COMPETITIVE_SHOTS;
const version=require('../version.json').version;
(async()=>{
 const server=http.createServer(preview);
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 let checked=0;
 const errors=[], remote=[];
 if(shots)fs.mkdirSync(shots,{recursive:true});
 try{
  for(const width of [390,1440])for(const lang of ['id','en']){
   const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,colorScheme:lang==='en'?'dark':'light',serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Jakarta'});
   await ctx.route('**/*',r=>{const q=r.request();if(q.url().startsWith(origin+'/')&&['GET','HEAD'].includes(q.method())&&!q.url().includes('/api/'))return r.continue();remote.push(q.method()+' '+q.url());return r.abort();});
   const p=await ctx.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   await p.clock.setFixedTime(new Date('2026-12-29T06:00:00+07:00'));
   await p.addInitScript(({lang,version})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{lang,version});
   await p.goto(origin+'/index.html?demo=1#home');
   await p.waitForFunction(()=>window.app?.state?.items?.length>5);
   const sample=await p.evaluate(()=>app.state.items.map(t=>[t.id,t.amount]));
   await p.evaluate(theme=>document.documentElement.dataset.theme=theme,lang==='en'?'dark':'light');
   for(const route of routes){
    await p.evaluate(r=>location.hash=r,route);
    await p.waitForSelector('html[data-route="'+route+'"] #page');
    await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));scrollTo(0,0)});
    assert(await p.locator('#page').evaluate(e=>e.children.length>0),route+' blank');
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflow '+width+' '+lang);
    assert.deepEqual(await p.evaluate(()=>app.state.items.map(t=>[t.id,t.amount])),sample,'viewing '+route+' mutates demo ledger');
    if(shots)await p.screenshot({path:path.join(shots,route+'-'+width+'-'+lang+'.png')});
    checked++;
   }
   await ctx.close();
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(remote,[]);
  console.log('PASS '+checked+' demo views (20 routes x 390/1440 x ID/EN), no JS/HTTP errors, horizontal overflow, ledger mutation or external requests');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});

