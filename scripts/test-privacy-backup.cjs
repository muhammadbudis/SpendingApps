const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright'),{preview}=require('./preview.cjs');
const fixture=fs.readFileSync(path.join(__dirname,'fixture-v3.json'));
const version=require('../version.json').version;
const pass='fixture words: mangga awan laut hutan buku';
const wrong='unrelated fixture words: sunrise thirteen bridge';
const shots=process.env.PRIVACY_SHOTS;
const capture=async(p,name)=>{
 if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,name+'.png'),animations:'disabled'});}
};
const marker='fixture-replacement-H';
const replacement=Buffer.from(JSON.stringify({app:'catatan-belanja',version:3,scope:'personal',transactions:[{id:marker,type:'expense',date:'2026-12-01',amount:7000,category:'Kebutuhan',subcategory:'Belanja',wallet:'Tunai',createdAt:123456,note:'Synthetic data for H test only'}]}));
(async()=>{
 const server=http.createServer(preview);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
 const errors=[],unexpected=[];
 const open=async(width,lang,demo)=>{
   const context=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,timezoneId:'Asia/Jakarta',serviceWorkers:'block',reducedMotion:'reduce'});
   await context.route('**/*',r=>{const req=r.request();if(req.url().startsWith(origin+'/')&&['GET','HEAD'].includes(req.method())&&!req.url().includes('/api/'))return r.continue();unexpected.push(req.method()+' '+req.url());return r.abort();});
   await context.addInitScript(({lang,version})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{lang,version});
   const p=await context.newPage();p.setDefaultTimeout(20000);p.on('pageerror',err=>errors.push(err.message));
   await p.goto(origin+'/index.html'+(demo?'?demo=1':'')+'#data');
   await p.locator('#backup-encrypted').waitFor({state:'attached'});
   return {context,p};
 };
 const go=async(p,r)=>{await p.evaluate(r=>location.hash=r,r);await p.waitForSelector('html[data-route="'+r+'"]');};
 const checkWidth=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow');
 try{
   for(const width of [390,1440])for(const lang of ['id','en']){
     // Demo preserves locks and describes privacy limitations without promising launch.
     const {context,p}=await open(width,lang,true);
     assert(await p.locator('#backup-encrypted').isDisabled());assert(await p.locator('#backup').isDisabled());assert(await p.locator('#restore').isDisabled());
     assert.match(await p.locator('.data-portability-note').innerText(),lang==='en'?/not browser storage or cloud sync/:/bukan data di browser atau sinkronisasi cloud/);
     await p.locator('#backup-encrypted').scrollIntoViewIfNeeded();await checkWidth(p);await capture(p,'data-'+width+'-'+lang);
     await go(p,'family');await p.locator('.family-scope-guide').waitFor();
     assert.equal(await p.locator('.family-scope-item[data-active=true]').count(),0);
     assert.match(await p.locator('#shared-wallet-panel').innerText(),lang==='en'?/Not active yet/:/Belum aktif/);
     assert.equal(await p.locator('#shared-wallet-panel form').count(),0);
     assert.match(await p.locator('.family-scope-note').innerText(),lang==='en'?/downloaded file only/:/file unduhan saja/);
     await checkWidth(p);await capture(p,'family-'+width+'-'+lang);
     await context.close();

     const local=await open(width,lang,false), q=local.p;
     let confirms=0,decision='dismiss';
     q.on('dialog',async d=>{assert.equal(d.type(),'confirm');confirms++;await (decision==='accept'?d.accept():d.dismiss());decision='dismiss';});
     const ledger=()=>q.evaluate(()=>app.db.getAll());
     await q.evaluate(()=>{window.hTestToasts=[];const node=document.querySelector('#toast');new MutationObserver(()=>window.hTestToasts.push(node.textContent)).observe(node,{childList:true,characterData:true,subtree:true});});
     const upload=async buffer=>{await q.evaluate(()=>{window.hTestToasts=[]});await q.locator('#restore').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer});};
     const modal=q.locator('#backup-password-dialog');
     const unlock=async password=>{await modal.waitFor();await modal.locator('#backup-password').fill(password);await modal.locator('[type=submit]').click();await modal.waitFor({state:'detached'});};
     const toast=regex=>q.waitForFunction(re=>window.hTestToasts.some(s=>new RegExp(re,'i').test(s)),regex);
     decision='accept';await upload(fixture);await q.waitForFunction(()=>app.state.items.length===2);const original=await ledger();
     // Offline crypto on a loaded app: no new request or service call.
     await local.context.setOffline(true);
     await q.locator('#backup-encrypted').click();await modal.waitFor();await checkWidth(q);
     await capture(q,'password-'+width+'-'+lang);
     await modal.locator('#backup-password').fill(pass);
     await modal.locator('#backup-password-confirm').fill(wrong);
     await modal.locator('[type=submit]').click();
     assert.match(await modal.locator('#backup-password-error').innerText(),lang==='en'?/do not match/:/tidak cocok/);
     await modal.locator('#backup-password-confirm').fill(pass);
     const downloaded=q.waitForEvent('download');await modal.locator('[type=submit]').click();
     const saved=await downloaded;assert.match(saved.suggestedFilename(),/^ragad-backup-terenkripsi-.*\.json$/);
     const bytes=fs.readFileSync(await saved.path());const envelope=JSON.parse(bytes);
     assert.equal(envelope.format,'ragad-encrypted-backup');assert(!('transactions' in envelope));assert(!bytes.toString().includes(pass));assert(!bytes.toString().includes(original[0].id));
     await modal.waitFor({state:'detached'});
     await toast(lang==='en'?'Encrypted backup is ready':'Cadangan terenkripsi siap');

     // Replace ledger using the old, compatible plain JSON route.
     decision='accept';await upload(replacement);await q.waitForFunction(m=>app.state.items.some(t=>t.id===m),marker);
     const snapshot=await ledger();const count=confirms;
     await upload(bytes);await unlock(wrong);await toast(lang==='en'?'Incorrect passphrase':'Sandi salah');assert.deepEqual(await ledger(),snapshot);assert.equal(confirms,count);
     const corrupted={...envelope,ciphertext:(envelope.ciphertext[0]==='A'?'B':'A')+envelope.ciphertext.slice(1)};
     await upload(Buffer.from(JSON.stringify(corrupted)));await unlock(pass);await toast(lang==='en'?'Incorrect passphrase':'Sandi salah');assert.deepEqual(await ledger(),snapshot);assert.equal(confirms,count);
     // Unsupported KDF parameters reject before asking for a password or approval.
     await upload(Buffer.from(JSON.stringify({...envelope,iterations:2147483647})));
     await toast(lang==='en'?'Invalid or unsupported':'tidak valid atau belum didukung');
     assert.equal(await modal.count(),0);assert.equal(confirms,count);assert.deepEqual(await ledger(),snapshot);
     // A validly encrypted but invalid ledger must still go through old validation.
     const invalid=await q.evaluate(async password=>JSON.stringify(await (await import('/js/features/encrypted-backup.js')).encryptBackup({scope:'personal',app:'catatan-belanja',version:3,transactions:[{id:'bad',date:'invalid',amount:100,type:'expense'}]},password)),pass);
     await upload(Buffer.from(invalid));await unlock(pass);await toast(lang==='en'?'Failed to restore|Restore failed|Invalid':'Gagal memulihkan');
     assert.equal(confirms,count);assert.deepEqual(await ledger(),snapshot);

     // Dismiss the existing replace confirmation and keep the exact old ledger.
     await upload(bytes);await unlock(pass);
     const deadline=Date.now()+15000;while(confirms<count+1&&Date.now()<deadline)await new Promise(r=>setTimeout(r,100));await q.waitForTimeout(200);
     assert.equal(confirms,count+1);assert.deepEqual(await ledger(),snapshot);
     if(width===390&&lang==='id'){
       // Route and namespace invalidation while the password modal is open.
       await upload(bytes);await modal.waitFor();await go(q,'home');await modal.waitFor({state:'detached'});assert.equal(confirms,count+1);
       await go(q,'data');await q.locator('#backup-encrypted').waitFor();
       await upload(bytes);await modal.waitFor();
       await q.evaluate(()=>app.db.useNamespace('synthetic-isolation-H'));
       await modal.waitFor({state:'detached'});
       assert.equal(await q.evaluate(async()=> (await app.db.getAll()).length),0);
       await q.evaluate(()=>app.db.useNamespace(''));
       assert.deepEqual(await ledger(),snapshot);
       const wrongScope=await q.evaluate(async password=>JSON.stringify(await (await import('/js/features/encrypted-backup.js')).encryptBackup({scope:'family',app:'catatan-belanja',version:3,transactions:[]},password)),pass);
       await upload(Buffer.from(wrongScope));await unlock(pass);await toast('Jenis ruang cadangan berbeda');assert.deepEqual(await ledger(),snapshot);assert.equal(confirms,count+1);
     }
     decision='accept';await upload(bytes);await unlock(pass);
     await q.waitForFunction(()=>app.state.items.length===2);assert.deepEqual(await ledger(),original);
     const browserStorage=await q.evaluate(()=>JSON.stringify({local:Object.entries(localStorage),session:Object.entries(sessionStorage),html:document.documentElement.outerHTML}));
     assert(!browserStorage.includes(pass)&&!browserStorage.includes(wrong),'No password retained in DOM or web storage');
     assert.equal(confirms,count+2);
     await local.context.close();
   }
   assert.deepEqual(errors,[]);
   assert.deepEqual(unexpected,[]);
   console.log('PASS Privacy H: 390/1440 ID/EN, demo lock, offline encrypted export/restore, old JSON, mismatch/wrong/tampered/invalid/unsupported, confirmation cancel, route/namespace cancellation and scope; no password in storage or unexpected network requests.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
