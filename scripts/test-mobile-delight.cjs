const assert=require('node:assert/strict');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');
const {preview}=require('./preview.cjs');
const server=http.createServer(preview);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
 const failures=[],unexpected=[];
 try {
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'no-preference',colorScheme:'light',serviceWorkers:'block',timezoneId:'Asia/Jakarta'});
  await ctx.route('**/*',r=>{const req=r.request();if(req.url().startsWith(origin+'/')&&['GET','HEAD'].includes(req.method())&&!req.url().includes('/api/'))return r.continue();unexpected.push(req.method()+' '+req.url());return r.abort();});
  const p=await ctx.newPage();
  p.on('pageerror',e=>failures.push(e.message));
  await p.addInitScript(()=>{window.mobileMotionLog=[];document.addEventListener('animationstart',e=>window.mobileMotionLog.push({id:e.target.id,name:e.animationName}));});
  const visible=selector=>p.locator(selector).first().waitFor({state:'visible'});
  const shot=async name=>{if(process.env.MOBILE_DELIGHT_SHOTS)await p.screenshot({path:path.join(process.env.MOBILE_DELIGHT_SHOTS,name+'.png')});};
  const noOverflow=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
  const route=async(r)=>p.waitForFunction(r=>document.documentElement.dataset.route===r,r);
  const sawMotion=async(name,id)=>p.waitForFunction(({name,id})=>window.mobileMotionLog.some(e=>e.name===name&&e.id===id),{name,id});
  const clearMotion=()=>p.evaluate(()=>window.mobileMotionLog.length=0);
  // Verify the dock and accessible touch areas in actual demo, with sample data.
  await p.goto(origin+'/index.html?demo=1#home');await visible('#nav a[href="#home"]');
  for(const width of [320,390]){
   await p.setViewportSize({width,height:844});
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
   assert(await noOverflow(),'mobile overflow '+width);
   const dock=await p.locator('#nav').evaluate(el=>({rect:el.getBoundingClientRect().toJSON(),position:getComputedStyle(el).position,radius:parseFloat(getComputedStyle(el).borderRadius),w:innerWidth,h:innerHeight,padding:parseFloat(getComputedStyle(document.querySelector('.content')).paddingBottom)}));
   assert.equal(dock.position,'fixed');assert(dock.rect.left>0&&dock.rect.right<dock.w&&dock.rect.bottom<=dock.h);assert(dock.radius>=20);assert(dock.padding>dock.rect.height+dock.h-dock.rect.bottom);
   for(const selector of ['#nav a[href="#home"]','#nav a[href="#summary"]','#nav a[href="#budgets"]','#nav a[href="#more"]','#fab']){
    const rect=await p.locator(selector).boundingBox();assert(rect.width>=44&&rect.height>=44,'touch area '+selector+' at '+width);
   }
   const home=p.locator('#nav a[href="#home"]');
   assert.equal(await home.getAttribute('aria-current'),'page');assert.equal(await home.evaluate(el=>getComputedStyle(el,'::before').content),'""');
   await shot('demo-home-'+width);
  }
  // Ordinary navigation animates only route changes. Finance & Plan links remain one tap away.
  assert.equal(await p.locator('#section-nav').isVisible(),false);
  await p.locator('#nav a[href="#summary"]').tap();await route('summary');
  assert.deepEqual(await p.locator('#section-nav a:visible').evaluateAll(els=>els.map(a=>a.getAttribute('href'))),['#summary','#tx','#wallets','#assets','#reports']);
  await p.waitForFunction(()=>!document.querySelector('#page').classList.contains('route-enter'));
  await clearMotion();await p.locator('#section-nav a[href="#tx"]').tap();await route('tx');
  await sawMotion('ragad-route-in','page');
  await p.waitForFunction(()=>!document.querySelector('#page').classList.contains('route-enter'));
  assert(await noOverflow());assert.equal(await p.locator('#nav a[href="#summary"]').getAttribute('aria-current'),'page');
  await clearMotion();await p.evaluate(()=>window.app.render());await p.waitForTimeout(250);
  assert.equal(await p.evaluate(()=>window.mobileMotionLog.filter(e=>e.id==='page'||e.name==='ragad-dock-select').length),0);
  await shot('demo-transactions-390');
  // Sheet stays in the native top layer; opening/closing does not save sample transactions.
  const count=await p.evaluate(async()=> (await window.app.db.getAll()).length);
  await clearMotion();await p.locator('#fab').tap();await visible('#sheet[open]');await sawMotion('ragad-sheet-in','sheet');
  assert((await p.locator('#sheet').boundingBox()).width<=390);await shot('demo-sheet-390');
  await p.keyboard.press('Escape');await p.locator('#sheet').waitFor({state:'hidden'});
  assert.equal(await p.evaluate(async()=> (await window.app.db.getAll()).length),count);
  // Drawer opens and closes smoothly, keeping focus trap and the existing navigation semantics.
  await p.locator('#nav a[href="#more"]').tap();await visible('#drawer.open .panel');
  assert.equal(await p.evaluate(()=>document.querySelector('.app').inert),true);
  assert((await p.locator('#drawer .panel').evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration)))>.1);
  await shot('demo-drawer-390');
  await p.locator('.dw-search input').fill('anggaran');await p.locator('#drawer a[href="#budgets"]').tap();await route('budgets');
  await p.locator('#drawer').waitFor({state:'hidden'});assert.equal(await p.evaluate(()=>document.querySelector('.app').inert),false);
  assert.deepEqual(await p.locator('#section-nav a:visible').evaluateAll(els=>els.map(a=>a.getAttribute('href'))),['#budgets','#goals','#automation']);
  assert.equal(await p.locator('#section-nav a[href="#budgets"]').getAttribute('aria-current'),'page');
  await p.locator('#section-nav a[href="#goals"]').tap();await route('goals');
  assert.equal(await p.locator('#nav a[href="#budgets"]').getAttribute('aria-current'),'page');
  await p.locator('#nav a[href="#home"]').tap();await route('home');
  // A simulated user swipe still runs the real touch handlers and directional transition.
  await p.waitForFunction(()=>!document.querySelector('#page').classList.contains('route-enter'));await clearMotion();
  await p.evaluate(()=>{
   const target=document.querySelector('#page');
   const start=new Touch({identifier:1,target,clientX:280,clientY:200});
   const end=new Touch({identifier:1,target,clientX:160,clientY:201});
   target.dispatchEvent(new TouchEvent('touchstart',{touches:[start],changedTouches:[start],bubbles:true}));
   target.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[end],bubbles:true}));
  });
  await route('summary');await sawMotion('ragad-swipe-next','page');assert(await noOverflow());
  await shot('demo-summary-390');
  // Actual local workspace, original login, true reduced-motion/dark preference.
  await p.emulateMedia({reducedMotion:'reduce',colorScheme:'dark'});
  await p.goto(origin+'/index.html?start=1');await visible('#wl-skip');await p.locator('#wl-skip').click();
  await visible('#nav a[href="#home"]');await p.evaluate(()=>document.documentElement.dataset.theme='dark');await shot('local-dark-home-390');
  await p.locator('#nav a[href="#more"]').tap();await visible('#drawer.open .panel');
  await clearMotion();await p.locator('#drawer a[href="#tx"]').tap();await route('tx');
  assert.equal(await p.locator('#page').evaluate(el=>getComputedStyle(el).animationName),'none');
  assert((await p.locator('#nav a[href="#summary"] svg').evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration)))<=.001);
  await p.locator('#fab').tap();await visible('#sheet[open]');assert.equal(await p.locator('#sheet').evaluate(el=>getComputedStyle(el).animationName),'none');
  await p.keyboard.press('Escape');await p.locator('#sheet').waitFor({state:'hidden'});
  await p.locator('#nav a[href="#more"]').tap();await visible('#drawer.open .panel');
  assert((await p.locator('#drawer .panel').evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration)))<=.001);
  await shot('local-dark-drawer-390');await p.keyboard.press('Escape');await p.locator('#drawer').waitFor({state:'hidden'});
  assert.equal(await p.evaluate(()=>document.querySelector('.app').inert),false);
  assert.deepEqual(failures,[]);assert.deepEqual(unexpected,[]);
  console.log('PASS mobile delight: 320/390 touch areas and dock, real demo tap/swipe motion, no animation on redraw, sheets and drawer, light/dark and reduced motion, no overflow/network or sample mutation.');
 }finally {await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
