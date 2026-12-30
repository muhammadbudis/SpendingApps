// Synthetic browser test for native-style multipart POST and explicit paste/photo flows.
// Real Android share picker is not simulated by Playwright. No real account / bank data.
const assert=require('node:assert/strict'),http=require('node:http'),{chromium}=require('playwright'),{preview}=require('./preview.cjs');
const tinyPng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mP8/x8AAwMCAO+jrroAAAAASUVORK5CYII=','base64');
let postRequests=0;
const server=http.createServer((req,res)=>{
 if(req.method==='POST'){postRequests++;res.writeHead(405);return res.end();}
 // OCR engine mocked to avoid external downloads and any source image leaving this test.
 if(req.url.split('?')[0]==='/js/features/receipt/ocr.js'){res.setHeader('Content-Type','text/javascript');return res.end("export async function readText(){return 'TOKO DEMO\\nTOTAL Rp 35000';}");}
 preview(req,res);
});
(async()=>{
 const {parseSharedText,sharedReceiptAllowed}=await import('../js/features/share-text.js');
 assert.equal(parseSharedText('Kopi 18rb').amount,18000);
 assert.deepEqual(parseSharedText('Pembayaran berhasil\nMerchant: KOPI SENJA\nNominal: Rp35.000\nTanggal: 29/12/2026\nReferensi: 1234567890'),{ok:true,mode:'expense',amount:35000,note:'KOPI SENJA'});
 for(const raw of ['OTP 123456','Kode verifikasi 123456','Transfer berhasil Rp35.000','Pembayaran gagal Rp35.000','Saldo Rp35000','Belanja 10rb 20rb','https://example.com Rp35000','Pembayaran berhasil\nNominal: Rp30.000\nSaldo Rp40.000','Token 654321'])assert.equal(parseSharedText(raw).ok,false,raw);
 assert.equal(sharedReceiptAllowed('PIN 1234'),false);assert.equal(sharedReceiptAllowed('Transfer 35000'),false);
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
 const errors=[];
 try{
  for(const [width,lang] of [[390,'id'],[1440,'en']]){
   const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},reducedMotion:'reduce',timezoneId:'Asia/Jakarta'});
   const p=await ctx.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(({lang,version})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{lang,version:require('../version.json').version});
   await p.goto(origin+'/index.html#tx');await p.locator('#tx-inbox-open').waitFor();
   await p.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}));});
   const ledger=()=>p.evaluate(async()=>({count:app.state.items.length,db:(await app.db.getAll()).length}));
   const launch=async({text='',file=false},tab=p)=>{
     await tab.evaluate(({text,file})=>{const f=document.createElement('form');f.id='test-share';f.method='POST';f.enctype='multipart/form-data';f.action='./share-target';const t=document.createElement('textarea');t.name='text';t.value=text;f.append(t);if(file){const i=document.createElement('input');i.type='file';i.name='image';f.append(i);}document.body.append(f);},{text,file});
     if(file)await tab.locator('#test-share input').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:tinyPng});
     await Promise.all([tab.waitForNavigation({waitUntil:'domcontentloaded'}),tab.evaluate(()=>document.querySelector('#test-share').submit())]);
     await tab.locator('#tx-inbox-open').waitFor();
   };
   await p.locator('#tx-inbox-open').click();await p.locator('#tx-inbox-share').click();
   assert.ok(await p.locator('#share-inbox').isVisible());assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.locator('#share-text').fill('Kopi 18rb');await p.locator('#share-parse').click();assert.equal(await p.locator('#share-text').inputValue(),'');
   assert.ok(await p.locator('#share-review').isEnabled());assert.deepEqual(await ledger(),{count:0,db:0});
   await p.locator('#share-review').click();await p.locator('#txf').waitFor();assert.match(await p.locator('#tamount').inputValue(),/18[.,]?000/);
   await p.locator('#txf [data-close]').click();assert.deepEqual(await ledger(),{count:0,db:0});
   // Native-style form POST intercepted by real service worker. No server receives POST.
   await launch({text:lang==='id'?'Kopi 18rb':'Coffee 18k'});await p.locator('#share-inbox').waitFor();assert.ok(await p.locator('#share-review').isEnabled());assert.equal(postRequests,0);assert.ok(p.url().endsWith('#tx'));assert.deepEqual(await ledger(),{count:0,db:0});
   // Close intentionally; page reload cannot replay prior share.
   await p.locator('#share-inbox [data-close]').click();await p.reload();await p.locator('#tx-inbox-open').waitFor();assert.equal(await p.locator('#share-inbox').count(),0);
   // A disallowed secret is not exposed or recorded.
   await launch({text:'OTP 123456'});assert.equal(await p.locator('#share-inbox').count(),0);assert.equal(postRequests,0);assert.deepEqual(await ledger(),{count:0,db:0});
   // Image via share, preview only initially, local mock OCR then transaction review.
   await launch({file:true});await p.locator('#share-picture:not([hidden])').waitFor();assert.equal(postRequests,0);assert.deepEqual(await ledger(),{count:0,db:0});
   await p.locator('#share-scan').click();await p.locator('#txf').waitFor();assert.match(await p.locator('#tamount').inputValue(),/35[.,]?000/);assert.equal(await p.locator('#txf .receipt-banner').count(),0);
   await p.locator('#txf [data-close]').click();assert.deepEqual(await ledger(),{count:0,db:0});
   // Offline POST is also intercepted, one-time draft, no network fallback.
   await ctx.setOffline(true);await launch({text:lang==='id'?'Nasi 35rb':'Lunch 35k'});await p.locator('#share-inbox').waitFor();assert.ok(await p.locator('#share-review').isEnabled());assert.equal(postRequests,0);
   await p.evaluate(()=>app.db.useNamespace('other-fixture'));await p.locator('#share-review').click();assert.ok(await p.locator('#sheet').evaluate(el=>!el.open));assert.equal((await ledger()).db,0);await p.evaluate(()=>app.db.useNamespace(''));
   await ctx.setOffline(false);
   // Invalid nonce fails closed. Two parallel navigations keep distinct drafts.
   await p.goto(origin+'/index.html?invalid=1#share-00000000-0000-0000-0000-000000000000');await p.locator('#tx-inbox-open').waitFor();assert.equal(await p.locator('#share-inbox').count(),0);
   const p2=await ctx.newPage();await p2.goto(origin+'/index.html#tx');await p2.locator('#tx-inbox-open').waitFor();
   await Promise.all([launch({text:'Kopi 18rb'}),launch({text:'Kopi 27rb'},p2)]);
   await Promise.all([p.locator('#share-review').click(),p2.locator('#share-review').click()]);
   assert.match(await p.locator('#tamount').inputValue(),/18[.,]?000/);assert.match(await p2.locator('#tamount').inputValue(),/27[.,]?000/);
   await Promise.all([p.locator('#txf [data-close]').click(),p2.locator('#txf [data-close]').click()]);await p2.close();
   assert.equal(postRequests,0);assert.deepEqual(await ledger(),{count:0,db:0});
   // Explicit confirm saves only structured data, and a matching previous entry warns.
   await p.evaluate(async()=>{const today=(await import('/js/core/format.js')).today();const tx={id:'share-fixture',type:'expense',amount:25000,date:today,time:'10:00',category:'Kebutuhan',subcategory:'Belanja harian',wallet:'Tunai',toWallet:'',note:'Belanja',tags:[],createdAt:1};app.state.cats=[{name:'Kebutuhan',type:'expense',hidden:false,subs:[{name:'Belanja harian',hidden:false}]}];app.state.extraWallets=['Tunai'];app.state.items=[tx];await app.db.commitLedger([tx],{replace:true,meta:{cats:app.state.cats,wallets:app.state.extraWallets}});app.render();});
   // I + J: a daily review acknowledges existing records; adding an actual transaction via share reopens that review.
   await p.evaluate(()=>location.hash='home');await p.locator('#daily-review-status[data-state="open"]').waitFor();
   await p.locator('#daily-review-details > summary').click();
   await p.locator('#daily-review-confirm').click();await p.locator('#daily-review-status[data-state="reviewed"]').waitFor();
   await p.evaluate(()=>location.hash='tx');await p.locator('#tx-inbox-open').waitFor();
   await p.locator('#tx-inbox-open').click();await p.locator('#tx-inbox-share').click();await p.locator('#share-text').fill('Belanja 50rb');await p.locator('#share-parse').click();await p.locator('#share-review').click();
   assert.deepEqual(await ledger(),{count:1,db:1});await p.locator('#txf [type=submit]').click();await p.waitForFunction(()=>app.state.items.length===2);
   const saved=await p.evaluate(()=>app.state.items.find(t=>t.amount===50000));assert.equal(saved.note,'Belanja');assert.equal(saved.receipt,undefined);
   await p.evaluate(()=>location.hash='home');await p.locator('#daily-review-status[data-state="changed"]').waitFor();
   await p.evaluate(()=>location.hash='tx');await p.locator('#tx-inbox-open').waitFor();
   await p.locator('#tx-inbox-open').click();await p.locator('#tx-inbox-share').click();await p.locator('#share-text').fill('Belanja 50rb');await p.locator('#share-parse').click();await p.locator('#share-review').click();p.once('dialog',dialog=>dialog.dismiss());await p.locator('#txf [type=submit]').click();await p.waitForTimeout(300);assert.deepEqual(await ledger(),{count:2,db:2});await p.locator('#txf [data-close]').click();
   await p.goto(origin+'/index.html?demo=1#tx');await p.locator('#tx-inbox-open').waitFor();await p.locator('#tx-inbox-open').click();assert.ok(await p.locator('#tx-inbox-share').isDisabled());
   await ctx.close();
  }
  assert.deepEqual(errors,[]);assert.equal(postRequests,0);
  console.log('PASS share parser, local paste, actual SW POST text/image and offline, review/cancel, security-code rejection, no server POST, namespace stale rejection, demo lock, ID/EN 390/1440; Android picker not tested; OCR fixture only.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
