// Test conversion on a loopback preview using a fake, isolated waitlist API.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const version=require('../version.json').version;
const {preview}=require('./preview.cjs');
const server=http.createServer((req,res)=>preview(req,res));
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 try {
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const errors=[],formBodies=[];
  await ctx.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin===origin && url.pathname==='/api/waitlist'){
    formBodies.push(route.request().postDataJSON());
    return route.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});
   }
   // This mock runs only against the loopback site; it does not solve a real CAPTCHA.
   if(url.hostname==='challenges.cloudflare.com'){
    return route.fulfill({status:200,contentType:'application/javascript',body:"window.turnstile={render:(el,opts)=>{opts.callback('fixture-only');return 1},reset:()=>{}}"});
   }
   return url.origin===origin?route.continue():route.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(10000);
  p.on('pageerror',err=>errors.push(err.message));
  await p.goto(origin+'/landing.html');
  await p.locator('[data-order="Basic"]').click();
  assert.equal(await p.locator('#order-interest').getAttribute('href'),'./paket.html?plan=basic#waitlist');
  assert.match(await p.locator('#order-price').textContent(),/29[.,]000/);
  assert.equal(await p.locator('.order-matrix thead th').count(),4);
  await p.locator('[data-plan="Premium"]').click();
  assert.equal(await p.locator('#order-interest').getAttribute('href'),'./paket.html?plan=premium#waitlist');
  assert.match(await p.locator('#order-price').textContent(),/49[.,]000/);
  await p.locator('#order-interest').click();
  await p.waitForURL('**/paket.html?plan=premium#waitlist');
  assert.equal(await p.locator('#waitlist-plan').inputValue(),'premium');
  await p.locator('#waitlist-email').fill('tester@example.invalid');
  await p.locator('#waitlist-submit').click();
  await p.waitForFunction(()=>document.querySelector('#waitlist-msg').dataset.kind==='ok');
  assert.equal(formBodies.length,1);
  assert.deepEqual(formBodies[0],{email:'tester@example.invalid',plan:'premium',lang:'id',turnstileToken:'fixture-only'});
  assert.match(await p.locator('#waitlist-msg').textContent(),/bukan pesanan/);
  await p.locator('#site-language').click();
  await p.locator('[data-order="Basic"]').click();
  assert.equal(await p.locator('#order-interest').textContent(),'Notify me at launch');
  assert.equal(await p.locator('#order-interest').getAttribute('href'),'./paket.html?plan=basic#waitlist');
  for(const width of [320,390,1440]){
    await p.setViewportSize({width,height:844});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'Page width '+width);
    assert.equal(await p.locator('#order-detail').evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'Dialog width '+width);
  }
  await p.goto(origin+'/index.html?start=1#settings');
  await p.evaluate(version=>{localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},version);
  await p.reload();
  await p.waitForSelector('.plan-account a[href*="#waitlist"]');
  assert.equal(await p.locator('.plan-account a[href*="#waitlist"]').count(),1);
  await p.goto(origin+'/index.html?start=1#goals');
  await p.waitForSelector('#page a[href*="plan=basic#waitlist"]');
  await p.goto(origin+'/index.html?start=1#advisor');
  await p.waitForSelector('.ta-wrap');
  if(await p.locator('#welcome').isVisible()) await p.locator('#wl-skip').click();
  await p.waitForSelector('#welcome',{state:'hidden'});
  assert.equal(await p.locator('#ta-send').isDisabled(),true);
  // Only the isolated test enables the unsigned composer to verify focus styling.
  // No AI request is sent and the send button remains disabled.
  await p.locator('#ta-input').evaluate(el=>{el.disabled=false;el.focus()});
  await p.locator('#ta-input').fill('Contoh pertanyaan: bagaimana cara membuat anggaran?');
  const focusStyle=await p.locator('#ta-input').evaluate(el=>{
    const s=getComputedStyle(el);
    return [s.outlineStyle,s.borderTopWidth,s.borderBottomWidth,s.boxShadow];
  });
  assert.deepEqual(focusStyle.slice(0,3),['none','0px','2px']);
  assert.notEqual(focusStyle[3],'none');
  if (process.env.RAGAD_FOCUS_SHOTS) {
    await p.evaluate(()=>{document.documentElement.dataset.theme='dark'});
    await p.locator('#ta-input').focus();
    await p.locator('.ta-composer').screenshot({path:'artifacts/focus-chat.png'});
  }
  await p.locator('#ta-input').evaluate(el=>{el.value='';el.disabled=true});
  assert.equal(await p.locator('#ta-send').isDisabled(),true);
  await p.locator('#ta-archive-btn').click();
  assert.equal(await p.locator('#ta-archive-btn').getAttribute('aria-expanded'),'true');
  await p.locator('#ta-coin-btn').click();
  await p.waitForSelector('.coin-modal');
  assert.equal(await p.locator('.coin-modal [data-pack]').count(),4);
  assert.equal(await p.locator('#coin-buy-cta').isVisible(),true);
  await p.keyboard.press('Escape');
  assert.deepEqual(errors,[]);
  console.log('PASS: plan modal, selected price, waitlist intent, mock signup, bilingual and mobile layout, settings and paywall CTA');
 } finally {await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(err=>{console.error(err);process.exitCode=1;server.close()});
