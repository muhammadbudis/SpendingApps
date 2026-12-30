const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const localFixture=process.env.TELEGRAM_LOCAL_FIXTURE==='1';
const root=path.resolve(__dirname,'..'), origin=localFixture?'http://localhost:18793':'https://telegram-staging.example.invalid';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
(async()=>{
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  let linked=false,pending=null,calls=[],drafts=[{id:'tg_12345678-1234-1234-1234-123456789abc',type:'expense',amount:50000,note:'makan',createdAt:Date.now(),expiresAt:Date.now()+86400000}];
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin)return route.abort();
   if(u.pathname.startsWith('/api/telegram/')){
    const action=u.pathname.split('/').at(-1),body=route.request().postDataJSON();calls.push({action,body});
    assert.equal(route.request().headers().authorization,'Bearer fixture-token');
    let data={};
    if(action==='status')data={bot:'RagadFixtureBot',linked,chatHint:linked?'1234':null,pending,drafts:linked?drafts:[]};
    if(action==='pair'){pending={claimed:false,expiresAt:Date.now()+300000};data={bot:'RagadFixtureBot',code:'A'.repeat(43),expiresAt:pending.expiresAt};}
    if(action==='confirm'){assert.equal(body.code,'A1B2C3D4');linked=true;pending=null;data={linked:true};}
    if(action==='approve'){assert.equal(body.id,drafts[0].id);assert.deepEqual(body.review,{type:'expense',amount:50000,date:body.review.date,category:'Kebutuhan',subcategory:'Makan & Minum',wallet:'Tunai',note:'makan'});drafts=[];data={status:'recorded',id:body.id};}
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
   }
   const file=u.pathname==='/'?'index.html':u.pathname.slice(1);
   if(!/^(?:index\.html|version\.json|manifest\.webmanifest|sw\.js|(?:js|css|assets|data)\/[\w./-]+)$/.test(file))return route.fulfill({status:404,body:''});
   const target=path.resolve(root,file);
   if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile())return route.fulfill({status:404,body:''});
   let content=fs.readFileSync(target);
   if(file==='js/config/firebase-config.js')content=localFixture?
  'export const firebaseConfig='+JSON.stringify({projectId:'telegram-fixture-stage',authDomain:'telegram-fixture-stage.firebaseapp.com',apiKey:'AIza'+'a'.repeat(35),appId:'1:123456789:web:abcdef1234567'})+',vapidKey=""':
  'export const firebaseConfig=null,vapidKey=""';
   if(file==='js/services/cloud.js'){
    const source=content.toString('utf8'),needle='export const currentUser = () => user;';
    assert.ok(source.includes(needle),'update fixture injection when cloud API changes');
    content=source.replace(needle,"export const currentUser = () => ({uid:'telegramFixture',email:'fixture@example.invalid',displayName:'Fixture',getIdToken:async()=> 'fixture-token'});");
    if(localFixture)content=content.replace('export const enabled = () => !!(firebaseConfig && firebaseConfig.apiKey);','export const enabled = () => false;');
   }
   return route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:content});
  });
  const p=await context.newPage();p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const version=require('../version.json').version;
  await p.addInitScript(v=>{localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:'+new URL('./',location.href).pathname,v)},version);
  await p.goto(origin+'/index.html#tx');
  await p.locator('#tx-inbox-open').click();await p.waitForSelector('#tx-telegram-link',{state:'visible'});
  assert.match(await p.locator('#tx-telegram-link').innerText(),/Telegram/);
  if(process.env.RAGAD_TELEGRAM_MENU_SHOTS)await p.screenshot({path:'artifacts/telegram-transaksi-mobile.png'});
  await p.locator('#tx-telegram-link').click();await p.waitForSelector('#telegram-settings',{state:'visible'});
  assert.equal(await p.evaluate(()=>location.hash),'#integrations');
  assert.match(await p.locator('#telegram-settings').innerText(),/Belum aktif/i);
  assert.equal(await p.locator('#telegram-open').count(),0);assert.equal(calls.length,0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  if(process.env.RAGAD_TELEGRAM_MENU_SHOTS)await p.screenshot({path:'artifacts/telegram-integrasi-mobile.png'});
  // Drawer navigation is discoverable on mobile without changing bottom navigation/swipe pages.
  await p.locator('#menu-btn').click();await p.waitForSelector('#drawer.open');
  assert.equal(await p.locator('#drawer a[href="#integrations"]').count(),1);
  assert.equal(await p.locator('#drawer a[href="#integrations"]').getAttribute('aria-current'),'page');
  if(process.env.RAGAD_TELEGRAM_MENU_SHOTS){await p.locator('#drawer .panel').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));await p.screenshot({path:'artifacts/telegram-menu-mobile.png'});}
  await p.locator('#drawer a[href="#tx"]').click();await p.waitForSelector('#tx-inbox-open');
  await p.waitForSelector('#drawer',{state:'hidden'});await p.locator('#menu-btn').click();
  await p.locator('#drawer a[href="#integrations"]').click();await p.waitForSelector('#telegram-settings');
  await p.waitForSelector('#drawer',{state:'hidden'});
  // The previous settings entry is now a link under Aplikasi, not hidden below OCR.
  await p.evaluate(()=>location.hash='#settings');await p.waitForSelector('#settings-telegram',{state:'attached'});
  await p.locator('#settings-telegram').evaluate(el=>{el.closest('details').open=true;});
  await p.locator('#settings-telegram').click();await p.waitForSelector('#telegram-settings');
  assert.equal(calls.length,0);
  // Desktop sidebar includes a dedicated icon-only accessible link, independent of expand/collapse.
  await p.setViewportSize({width:1280,height:850});
  await p.evaluate(()=>location.hash='#tx');await p.waitForSelector('#tx-inbox-open');
  const navLink=p.locator('#nav a[href="#integrations"]');await navLink.waitFor({state:'visible'});
  assert.match(await navLink.getAttribute('aria-label'),/Integrasi Telegram/i);
  await navLink.click();await p.waitForSelector('#telegram-settings');
  assert.equal(await navLink.getAttribute('aria-current'),'page');
  if(await p.locator('html').evaluate(el=>el.classList.contains('side-mini')))await p.locator('#side-toggle').click();
  assert.equal(await navLink.locator('span').isVisible(),true);
  await p.waitForFunction(()=>Math.abs(document.querySelector('#nav').getBoundingClientRect().width-248)<1);
  if(process.env.RAGAD_TELEGRAM_MENU_SHOTS)await p.screenshot({path:'artifacts/telegram-integrasi-desktop.png',fullPage:true});
  await p.evaluate(async()=>{(await import('/js/core/i18n.js')).setLang('en');app.render();});
  assert.match(await p.locator('#nav a[href="#integrations"]').getAttribute('aria-label'),/Telegram integration/i);
  assert.match(await p.locator('#telegram-settings').innerText(),/Not active/i);
  await p.evaluate(async()=>{(await import('/js/core/i18n.js')).setLang('id');app.render();});
  await p.setViewportSize({width:390,height:844});
  await p.evaluate(async()=> (await import('/js/features/telegram.js')).openTelegramPanel());
  assert.equal(await p.locator('#telegram-dialog').count(),0);assert.equal(calls.length,0);
  // Explicit staging build flag is set on the isolated fake HTTPS host only.
  await p.evaluate(async(local)=>{
   const meta=document.createElement('meta');meta.name='ragad-telegram';meta.content=local?'local-staging':'staging';document.head.append(meta);
   if(local){
    const project=document.createElement('meta');project.name='ragad-telegram-project';project.content='wrong-project';document.head.append(project);
    const mod=await import('/js/features/telegram.js');if(!mod.telegramSettingsHtml().includes('Belum aktif'))throw Error('Mismatching project must stay off');
    project.content='telegram-fixture-stage';
   }
   app.state.cats=[{name:'Kebutuhan',type:'expense',hidden:false,subs:[{name:'Makan & Minum',hidden:false}]}];app.state.extraWallets=['Tunai'];
   app.state.startedFree=true;
   app.render();
  },localFixture);
  if(process.env.RAGAD_TELEGRAM_MENU_SHOTS)await p.screenshot({path:'artifacts/telegram-integrasi-staging.png'});
  // New Free users see the locked preview even in the isolated staging fixture.
  assert.equal(await p.locator('#telegram-open').count(),0);
  await p.evaluate(async()=> (await import('/js/features/telegram.js')).openTelegramPanel());
  assert.equal(await p.locator('#telegram-dialog').count(),0);assert.equal(calls.length,0);
  // Synthetic grandfathered account; real user entitlements are not modified.
  await p.evaluate(()=>{app.state.startedFree=false;app.render();});
  await p.locator('#telegram-open').click();
  await p.waitForSelector('#telegram-pair');
  await p.locator('#telegram-pair').click();await p.waitForSelector('#telegram-pair-code');
  assert.equal(await p.locator('#telegram-pair-code').inputValue(),'/start '+'A'.repeat(43));
  pending.claimed=true;
  await p.locator('#telegram-refresh').click();await p.waitForSelector('#telegram-confirm-code');
  await p.locator('#telegram-confirm-code').fill('A1B2C3D4');
  await p.locator('#telegram-confirm [type=submit]').click();
  await p.waitForSelector('[data-telegram-review]');
  assert.equal(await p.locator('#telegram-body').innerText().then(x=>x.includes('50000')),false);
  await p.evaluate(()=>{app.state.extraWallets=[];app.state.privateWallets=[];app.state.items=[];});
  await p.locator('[data-telegram-review]').click();
  await p.waitForSelector('#telegram-wallet-setup');
  assert.equal(await p.locator('#telegram-review [type=submit]').isDisabled(),true);
  await p.locator('#telegram-wallet-setup').click();
  await p.waitForFunction(()=>location.hash==='#assets');
  await p.waitForSelector('#telegram-dialog',{state:'detached'});
  assert.equal(calls.filter(x=>x.action==='approve').length,0);
  await p.evaluate(()=>{app.state.extraWallets=['Tunai'];location.hash='#integrations';});
  await p.waitForSelector('#telegram-open');await p.locator('#telegram-open').click();
  await p.waitForSelector('[data-telegram-review]');
  await p.locator('[data-telegram-review]').click();
  await p.waitForSelector('#telegram-review');
  assert.equal(await p.locator('#telegram-amount').inputValue(),'50000');
  assert.equal(await p.locator('#telegram-wallet').inputValue(),'Tunai');
  assert.equal(await p.locator('#telegram-category').inputValue(),JSON.stringify(['Kebutuhan','Makan & Minum']));
  assert.equal(calls.filter(x=>x.action==='approve').length,0);
  await p.locator('#telegram-review [type=submit]').click();
  await p.waitForFunction(()=>document.querySelector('#telegram-error')?.textContent.includes('Tersimpan'));
  assert.equal(calls.filter(x=>x.action==='approve').length,1);
  assert.equal(await p.locator('#telegram-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await p.locator('#telegram-close').click();await p.waitForSelector('#telegram-dialog',{state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('PASS: mobile/desktop integration navigation, translated dormant status, isolated staging pairing, private draft review and explicit approval UI.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
