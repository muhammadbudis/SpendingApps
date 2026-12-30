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
      assert.equal(await p.locator('.wl-card').evaluate(el=>getComputedStyle(el).maxWidth),'520px');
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
      await p.goto(origin+'/index.html?demo=1#tx');await p.waitForSelector('#tx-inbox-open');
      assert.equal(await p.locator('#welcome').count(),0);
      assert.ok(await p.evaluate(()=>app.state.items.length)>0);
      await p.goto(origin+'/index.html#tx');await p.waitForSelector('[data-first-tx="income"]');
      assert.equal(await p.evaluate(()=>app.db.getAll().then(a=>a.length)),0);
      await c.close();
    };
    await verify(320,'id','dark','?start=1','tx');
    await verify(1440,'en','light','?start=demo','budgets');
    // Cloud-enabled auth UI: synthetic SDK and widget layout only. No real sign-in, mail or CAPTCHA.
    for (const lang of ['id', 'en']) {
      const auth=await browser.newContext({viewport:{width:1440,height:900},colorScheme:'light',reducedMotion:'reduce',serviceWorkers:'block'});
      const mockModules={
        app:'export const initializeApp=()=>({})',
        auth:"export const getAuth=()=>({}),getRedirectResult=async()=>null,onAuthStateChanged=(_,cb)=>cb(null),isSignInWithEmailLink=(_,url)=>url.includes('mockEmailLink=1');export class GoogleAuthProvider{setCustomParameters(){}};export const signInWithPopup=async()=>{await new Promise(r=>setTimeout(r,450));throw Object.assign(new Error('fixture network'),{code:'auth/network-request-failed'})};export const signInWithEmailLink=async()=>{await new Promise(r=>setTimeout(r,450));throw Object.assign(new Error('fixture expired'),{code:'auth/expired-action-code'})};",
        firestore:'export const getFirestore=()=>({})'
      };
      await auth.route('**/*',r=>{
        const url=r.request().url();
        if(url.startsWith(origin)) return r.continue();
        const moduleName=url.match(/^https:\/\/www\.gstatic\.com\/firebasejs\/[^/]+\/firebase-(\w+)\.js$/)?.[1];
        if(moduleName&&mockModules[moduleName]) return r.fulfill({status:200,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:mockModules[moduleName]});
        if(url.startsWith('https://challenges.cloudflare.com/turnstile/')) return r.fulfill({status:200,contentType:'application/javascript',body:"let mock;window.turnstile={render:(box,opts)=>{mock=document.createElement('iframe');mock.title='Synthetic layout only';mock.width=opts.size==='compact'?'150':'300';mock.height=opts.size==='compact'?'140':'65';mock.style.border='1px solid #c9d7d0';mock.srcdoc='<small>Mock layout / no verification</small>';box.dataset.fixtureSize=opts.size;box.append(mock);window.fixtureTurnstileError=opts['error-callback'];return 'mock-layout'},remove:()=>mock?.remove(),reset:()=>{}};"});
        external.push(url);return r.abort();
      });
      const p=await auth.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
      await p.addInitScript(({v,lang})=>{
        localStorage.setItem('ragad:release:/',v);
        localStorage.setItem('lang',lang);
        localStorage.setItem('firebaseConfig',JSON.stringify({apiKey:'AIza'+'a'.repeat(35),authDomain:'demo-test.firebaseapp.com',projectId:'demo-test',appId:'1:123456:web:abcdef123456'}));
      },{v:version,lang});
      await p.goto(origin+'/index.html?start=1');
      await p.waitForSelector('#wl-google');
      assert.equal(await p.locator('.wl-card').evaluate(el=>getComputedStyle(el).display),'flex');
      assert.equal(await p.locator('.wl-card').evaluate(el=>getComputedStyle(el).maxWidth),'520px');
      assert.equal(await p.locator('.wl-journey-card,[data-wl-route],.wl-auth-stack').count(),0);
      assert.match(await p.locator('#wl-title').innerText(),lang==='en'?/Create your account/:/Buat akun Ragad/);
      assert.ok(await p.locator('#wl-turnstile').isVisible());
      await p.waitForFunction(()=>document.querySelector('#wl-turnstile').dataset.fixtureSize==='normal');
      assert.ok(await p.locator('#wl-google').isVisible());
      assert.ok(await p.locator('#wl-email').isVisible());
      await p.locator('#wl-mode-toggle').click();
      assert.equal(await p.locator('#wl-title').innerText(),lang==='en'?'Welcome back':'Selamat datang kembali');
      assert.equal(await p.locator('.wl-lead').innerText(),lang==='en'?'Sign in to your account to continue':'Masuk ke akunmu untuk melanjutkan');
      assert.equal(await p.locator('#wl-google').innerText(),lang==='en'?'Sign in with Google':'Masuk dengan Google');
      assert.equal(await p.locator('.wl-security-label').innerText(),lang==='en'?'Security verification':'Verifikasi keamanan');
      assert.equal(await p.locator('#wl-email-btn').innerText(),lang==='en'?'Send Sign-in Link':'Kirim Tautan Masuk');
      assert.match(await p.locator('.wl-method-note').innerText(),lang==='en'?/sign-in link/:/tautan masuk/);
      assert.equal(await p.getByRole('button',{name:/passkey|verification code/i}).count(),0);
      // Responsive sign-in state: normal/compact based on available widget width.
      for (const width of [1440,390,320]) {
        await p.setViewportSize({width,height:width<600?844:900});
        await p.waitForFunction(width=>innerWidth===width&&document.querySelector('#wl-turnstile')?.dataset.fixtureSize===(document.querySelector('#wl-turnstile').clientWidth<300?'compact':'normal'),width);
        await p.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
        assert.equal(await p.locator('#welcome').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
        assert.equal(await p.locator('.wl-card').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
        assert.equal(await p.locator('#wl-email-btn').evaluate(el=>getComputedStyle(el).backgroundColor),await p.locator('#wl-email-btn').evaluate(el=>{const x=document.createElement('span');x.style.backgroundColor='var(--primary)';el.append(x);const c=getComputedStyle(x).backgroundColor;x.remove();return c;}));
        assert.ok(await p.locator('#wl-skip').isVisible());
        assert.equal(await p.locator('.wl-journey-card,[data-wl-route]').count(),0);
        if(process.env.RAGAD_ACTIVATION_SHOTS) await p.screenshot({path:process.env.RAGAD_ACTIVATION_SHOTS+'/onboarding-auth-'+width+'-'+lang+'.png'});
      }
      await p.setViewportSize({width:390,height:844});
      // Mock Firebase popup network failure, without opening an actual popup.
      await p.locator('#wl-google').click();
      await p.waitForSelector('#wl-google[aria-busy=true]:disabled');
      await p.locator('#wl-google-error').waitFor();
      assert.match(await p.locator('#wl-google-error').innerText(),lang==='en'?/internet connection/:/koneksi internet/);
      assert.equal(await p.locator('#wl-google').isEnabled(),true);
      assert.equal(await p.locator('#wl-google').getAttribute('aria-busy'),null);
      // Invalid email and missing security check must never send email.
      await p.locator('#wl-email').fill('not-an-email');
      await p.locator('#wl-email-btn').click();
      assert.match(await p.locator('.wl-err').innerText(),lang==='en'?/valid email/:/email yang valid/);
      await p.locator('#wl-email').fill('test@example.invalid');
      await p.locator('#wl-email-btn').click();
      assert.match(await p.locator('.wl-err').innerText(),lang==='en'?/security verification/:/verifikasi keamanan/);
      await p.evaluate(()=>window.fixtureTurnstileError());
      assert.match(await p.locator('#wl-verification-status').innerText(),lang==='en'?/unavailable/:/belum tersedia/);
      if(process.env.RAGAD_ACTIVATION_SHOTS) await p.screenshot({path:process.env.RAGAD_ACTIVATION_SHOTS+'/onboarding-auth-error-390-'+lang+'.png'});
      // Cross-device email-link confirmation is already supported. Expired link mock never signs in.
      await p.goto(origin+'/index.html?start=login&mockEmailLink=1');
      await p.locator('#wl-confirm-email').waitFor();
      assert.match(await p.locator('#wl-title').innerText(),lang==='en'?/Confirm your email/:/Konfirmasi email kamu/);
      if(process.env.RAGAD_ACTIVATION_SHOTS) await p.screenshot({path:process.env.RAGAD_ACTIVATION_SHOTS+'/onboarding-auth-confirm-390-'+lang+'.png'});
      await p.locator('#wl-confirm-email').fill('test@example.invalid');
      await p.locator('#wl-confirm-btn').click();
      await p.waitForSelector('#wl-confirm-btn[aria-busy=true]:disabled');
      await p.locator('.wl-err').waitFor();
      assert.match(await p.locator('.wl-err').innerText(),lang==='en'?/expired/:/kedaluwarsa/);
      assert.equal(await p.locator('#wl-confirm-btn').getAttribute('aria-busy'),null);
      await auth.close();
    }
    assert.deepEqual(errors,[]);
    // The preview disables Firebase, and all non-loopback requests are intercepted.
    assert.deepEqual(external,[]);
    console.log('PASS: bilingual sign-in, responsive 320/390/1440, real-method labels, mocked loading/error/confirmation, local start and isolated demo data.');
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(err=>{console.error(err);process.exitCode=1;server.close()});
