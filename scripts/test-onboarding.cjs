// First-run flows with an isolated loopback ledger; no Firebase credentials or network.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const {preview}=require('./preview.cjs');
const server=http.createServer((req,res)=>preview(req,res));
const version=require('../version.json').version;
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
  const errors=[],external=[];
  try {
    const verify=async(width,lang,device,start,route)=>{
      const c=await browser.newContext({viewport:{width,height:width<600?720:1000},colorScheme:device,reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'Asia/Jakarta'});
      await c.route('**/*',r=>{const url=r.request().url();if(url.startsWith(origin))return r.continue();external.push(url);return r.abort()});
      const p=await c.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
      await p.addInitScript(({v,lang})=>{localStorage.setItem('lang',lang);localStorage.setItem('ragad:release:/',v)},{v:version,lang});
      await p.goto(origin+'/index.html'+start);await p.waitForSelector('#welcome');
      assert.equal(await p.locator('#welcome').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
      assert.equal(await p.locator('.app').evaluate(el=>el.inert),true);
      const btn=p.locator('#wl-skip');await btn.waitFor();
      assert.match(await btn.innerText(),lang==='en'?/Start on this device|Continue on this device/i:/Mulai di perangkat ini/);
      assert.match(await p.locator('#wl-title').innerText(),lang==='en'?/Welcome back/:/Buat akun Ragad/);
      assert.match(await p.locator('.wl-note').innerText(),lang==='en'?/browser/:/browser ini/);
      assert.equal(await p.locator('.wl-journey-card,[data-wl-route]').count(),0,'The original compact sign-in has no extra onboarding cards');
      assert.equal(await p.locator('.wl-card').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
      assert.equal(await p.locator('.wl-card').evaluate(el=>getComputedStyle(el).maxWidth),'420px');
      assert.ok(await p.locator('#wl-import').isVisible());
      assert.ok(await p.locator('.wl-links a[href="index.html?demo=1"]').isVisible());
      if(process.env.RAGAD_ACTIVATION_SHOTS) await p.screenshot({path:process.env.RAGAD_ACTIVATION_SHOTS+'/onboarding-'+width+'-'+lang+'.png'});
      await btn.click();await p.waitForSelector('#welcome',{state:'detached'});
      await p.evaluate(route=>location.hash=route,route);
      await p.waitForFunction(route=>location.hash==='#'+route,route);
      if(route==='tx'){
        await p.locator('[data-first-tx="income"]').click();await p.waitForSelector('#txf');
        assert.equal(await p.locator('#ttype [data-v=income]').getAttribute('aria-pressed'),'true');
        await p.keyboard.press('Escape');await p.waitForSelector('#txf',{state:'hidden'});
      }else{
        await p.waitForSelector('#bp-funds');
      }
      assert.equal(await p.evaluate(()=>app.db.getAll().then(a=>a.length)),0);
      await p.reload();await p.waitForSelector('#page');
      assert.equal(await p.locator('#welcome').count(),0);
      await p.goto(origin+'/index.html?demo=1#tx');await p.waitForSelector('#tx-quick');
      assert.equal(await p.locator('#welcome').count(),0);
      assert.ok(await p.evaluate(()=>app.state.items.length)>0);
      await p.goto(origin+'/index.html#tx');await p.waitForSelector('[data-first-tx="income"]');
      assert.equal(await p.evaluate(()=>app.db.getAll().then(a=>a.length)),0);
      await c.close();
    };
    await verify(320,'id','dark','?start=1','tx');
    await verify(1440,'en','light','?start=demo','budgets');
    // Cloud-enabled auth layout: synthetic SDK only. No real sign-in, traffic or CAPTCHA.
    const auth=await browser.newContext({viewport:{width:1440,height:900},colorScheme:'light',reducedMotion:'reduce',serviceWorkers:'block'});
    const mockModules={app:'export const initializeApp=()=>({})',auth:'export const getAuth=()=>({}),getRedirectResult=async()=>null,onAuthStateChanged=(_,cb)=>cb(null)',firestore:'export const getFirestore=()=>({})'};
    await auth.route('**/*',r=>{
      const url=r.request().url();
      if(url.startsWith(origin)) return r.continue();
      const moduleName=url.match(/^https:\/\/www\.gstatic\.com\/firebasejs\/[^/]+\/firebase-(\w+)\.js$/)?.[1];
      if(moduleName&&mockModules[moduleName]) return r.fulfill({status:200,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:mockModules[moduleName]});
      if(url.startsWith('https://challenges.cloudflare.com/turnstile/')) return r.fulfill({status:200,contentType:'application/javascript',body:"let mock;window.turnstile={render:(box,opts)=>{mock=document.createElement('iframe');mock.title='Synthetic layout only';mock.width=opts.size==='compact'?'150':'300';mock.height=opts.size==='compact'?'140':'65';box.dataset.fixtureSize=opts.size;box.append(mock);return 'mock-layout'},remove:()=>mock?.remove(),reset:()=>{}};"});
      external.push(url);return r.abort();
    });
    const p=await auth.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(v=>{
      localStorage.setItem('ragad:release:/',v);
      localStorage.setItem('firebaseConfig',JSON.stringify({apiKey:'AIza'+'a'.repeat(35),authDomain:'demo-test.firebaseapp.com',projectId:'demo-test',appId:'1:123456:web:abcdef123456'}));
    },version);
    await p.goto(origin+'/index.html?start=1');
    await p.waitForSelector('#wl-google');
    assert.equal(await p.locator('.wl-card').evaluate(el=>getComputedStyle(el).display),'flex');
    assert.equal(await p.locator('.wl-card').evaluate(el=>getComputedStyle(el).maxWidth),'420px');
    assert.equal(await p.locator('.wl-journey-card,[data-wl-route],.wl-auth-stack').count(),0);
    assert.match(await p.locator('#wl-title').innerText(),/Buat akun Ragad/);
    assert.ok(await p.locator('#wl-turnstile').isVisible());
    await p.waitForFunction(()=>document.querySelector('#wl-turnstile').dataset.fixtureSize==='normal');
    assert.ok(await p.locator('#wl-google').isVisible());
    assert.ok(await p.locator('#wl-email').isVisible());
    if(process.env.RAGAD_ACTIVATION_SHOTS) await p.screenshot({path:process.env.RAGAD_ACTIVATION_SHOTS+'/onboarding-auth-desktop.png'});
    await p.setViewportSize({width:320,height:720});
    await p.waitForFunction(()=>innerWidth===320&&document.querySelector('#wl-turnstile')?.dataset.fixtureSize==='compact');
    await p.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
    assert.equal(await p.locator('#welcome').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    assert.equal(await p.locator('.wl-card').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    await p.locator('#wl-mode-toggle').click();
    assert.match(await p.locator('#wl-title').innerText(),/Selamat datang kembali/);
    assert.equal(await p.locator('.wl-journey-card,[data-wl-route]').count(),0);
    assert.ok(await p.locator('#wl-google').isVisible());
    assert.ok(await p.locator('#wl-skip').isVisible());
    await auth.close();
    assert.deepEqual(errors,[]);
    // The preview disables Firebase, and all non-loopback requests are intercepted.
    assert.deepEqual(external,[]);
    console.log('PASS: original compact login/signup, local start, mobile/desktop sizing, explicit transaction form, reload, and isolated demo data.');
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(err=>{console.error(err);process.exitCode=1;server.close()});
