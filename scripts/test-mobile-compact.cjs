const assert=require('node:assert/strict'),http=require('node:http');
const {chromium}=require('playwright'),{preview}=require('./preview.cjs');const server=http.createServer(preview);
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
try{
 for(const width of [360,390,430,1440])for(const lang of ['id','en']){
  const ctx=await browser.newContext({viewport:{width,height:width===1440?900:844},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(lang=>localStorage.setItem('lang',lang),lang);
  const unexpected=[],errors=[];await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():(unexpected.push(r.request().url()),r.abort()));
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/index.html?demo=1#home');await p.locator('#safe-spend-card').waitFor();
  const go=async(route,selector)=>{await p.evaluate(r=>location.hash=r,route);await p.locator(selector).first().waitFor({state:'attached'});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' '+width+' '+lang+' overflow');};
  const touch=async (select,min=44)=>{const list=await p.locator(select).evaluateAll(els=>els.filter(e=>e.getBoundingClientRect().height>0).map(e=>({name:e.textContent.trim().slice(0,30),height:e.getBoundingClientRect().height})));assert(list.length,select+' absent');for(const item of list)assert(item.height>=min-1,JSON.stringify({select,width,lang,item,min}));};
  for(const theme of ['light','dark']){
   await p.evaluate(theme=>{app.state.settings.theme=theme;document.documentElement.dataset.theme=theme;app.render()},theme);
   await go('wallets','.wallet-daily-list');await touch('#add-wallet');await touch('.wallet-daily-actions button');
   await go('summary','#summary-add');if(width<=600)await touch('#summary-add');
   await go('tx','#tx-inbox-open');await touch('#tx-inbox-open');
   await go('zakat','.p1-zakat-nav');await touch('.p1-zakat-nav button');if(width<=600)await touch('#page>.demo-route-note .btn');
   await go('calendar','#agenda-compose');await touch('#agenda-compose>summary');
   await go('maintenance','#maintenance-compose');await touch('#maintenance-compose>summary');
   await go('advisor','.ta-send-btn');await touch('.ta-send-btn');
  }
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await ctx.close();
 }
 console.log('PASS mobile compact: 360/390/430 and 1440, ID/EN, light/dark, key action touch targets >=44px, no overflow, no external calls.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
