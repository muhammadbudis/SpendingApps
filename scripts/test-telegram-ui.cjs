const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'), origin='https://telegram-staging.example.invalid';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
(async()=>{
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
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
   if(file==='js/config/firebase-config.js')content='export const firebaseConfig=null,vapidKey=""';
   if(file==='js/services/cloud.js'){
    const source=content.toString('utf8'),needle='export const currentUser = () => user;';
    assert.ok(source.includes(needle),'update fixture injection when cloud API changes');
    content=source.replace(needle,"export const currentUser = () => ({uid:'telegramFixture',email:'fixture@example.invalid',displayName:'Fixture',getIdToken:async()=> 'fixture-token'});");
   }
   return route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:content});
  });
  const p=await context.newPage();p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const version=require('../version.json').version;
  await p.addInitScript(v=>{localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:'+new URL('./',location.href).pathname,v)},version);
  await p.goto(origin+'/index.html#settings');
  await p.waitForFunction(()=>!!window.app&&!!document.querySelector('.settings-panel'));
  assert.match(await p.evaluate(async()=> (await import('/js/features/telegram.js')).telegramSettingsHtml()),/Belum aktif/);
  await p.evaluate(async()=> (await import('/js/features/telegram.js')).openTelegramPanel());
  assert.equal(await p.locator('#telegram-dialog').count(),0);assert.equal(calls.length,0);
  // Explicit staging build flag is set on the isolated fake HTTPS host only.
  await p.evaluate(async()=>{
   const meta=document.createElement('meta');meta.name='ragad-telegram';meta.content='staging';document.head.append(meta);
   app.state.cats=[{name:'Kebutuhan',type:'expense',hidden:false,subs:[{name:'Makan & Minum',hidden:false}]}];app.state.extraWallets=['Tunai'];
   await (await import('/js/features/telegram.js')).openTelegramPanel();
  });
  await p.waitForSelector('#telegram-pair');
  await p.locator('#telegram-pair').click();await p.waitForSelector('#telegram-pair-code');
  assert.equal(await p.locator('#telegram-pair-code').inputValue(),'/start '+'A'.repeat(43));
  pending.claimed=true;
  await p.locator('#telegram-refresh').click();await p.waitForSelector('#telegram-confirm-code');
  await p.locator('#telegram-confirm-code').fill('A1B2C3D4');
  await p.locator('#telegram-confirm [type=submit]').click();
  await p.waitForSelector('[data-telegram-review]');
  assert.equal(await p.locator('#telegram-body').innerText().then(x=>x.includes('50000')),false);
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
  console.log('PASS: dormant by default, isolated staging pairing, private draft review and explicit approval UI.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
