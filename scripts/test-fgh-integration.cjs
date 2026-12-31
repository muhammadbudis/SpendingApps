// Integrated F/G/H handoff: a synthetic statement is reviewed, committed offline,
// reflected in recorded Home, backed up with a passphrase and recovered.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),{chromium}=require('playwright'),{preview}=require('./preview.cjs');
const pass='fixture-only five random words';
const server=http.createServer(preview);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const ctx=await chromium.launchPersistentContext('',{channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],viewport:{width:390,height:844},timezoneId:'Asia/Jakarta',reducedMotion:'reduce'});
 try{
 const p=await ctx.newPage();p.setDefaultTimeout(30000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.clock.setFixedTime(new Date('2026-12-29T06:00:00+07:00'));
 await p.goto(origin+'/index.html?start=1');
 await p.locator('#wl-skip').click();
 await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await p.evaluate(()=>location.hash='data');
 await p.locator('#import-format').waitFor();
 await ctx.setOffline(true);
 await p.reload();
 await p.locator('#import-format').waitFor();
 // Explicitly choose one wallet for a simple debit/credit statement.
 await p.locator('#import-format').selectOption('bank');
 await p.locator('#bank-wallet').fill('Synthetic wallet');
 const fixture='Tanggal,Debit,Kredit,Catatan,Kategori\n2026-12-29,,2000000,Gaji,Pemasukan\n2026-12-29,50000,,Belanja,Kebutuhan\n';
 const upload=async()=>{await p.locator('#file').setInputFiles({name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from(fixture)});await p.locator('#import-review:not([hidden])').waitFor();};
 await upload();
 assert.equal(await p.evaluate(async()=> (await app.db.getAll()).length),0);
 await p.locator('#bank-ack').check();await p.locator('#import-save').click();await p.waitForFunction(()=>app.state.items.length===2);
 const original=await p.evaluate(async()=> (await app.db.getAll()).map(t=>[t.id,t.type,t.amount,t.wallet]).sort());
 assert.equal(original.length,2);assert(original.some(t=>t[1]==='expense'&&t[2]===50000));assert(original.some(t=>t[1]==='income'&&t[2]===2000000));
 await p.evaluate(()=>location.hash='home');await p.locator('#home-more-info>summary').click();await p.locator('#home-month-recorded').waitFor();
 // Privacy masking may default on in a fresh local account. Reveal explicitly.
 if(await p.locator('#hide-btn').getAttribute('aria-pressed')==='true')await p.locator('#hide-btn').click();
 assert.match(await p.locator('#home-month-recorded').innerText(),/50[.,]000/);
 await p.evaluate(()=>location.hash='data');await p.locator('#backup-encrypted').waitFor();
 await p.locator('#backup-encrypted').click();const modal=p.locator('#backup-password-dialog');await modal.waitFor();
 await modal.locator('#backup-password').fill(pass);await modal.locator('#backup-password-confirm').fill(pass);
 const pending=p.waitForEvent('download');await modal.locator('[type=submit]').click();
 const file=await pending;const encrypted=fs.readFileSync(await file.path());assert.equal(JSON.parse(encrypted).format,'ragad-encrypted-backup');assert(!encrypted.toString().includes('Synthetic wallet'));assert(!encrypted.toString().includes(pass));
 // A restore canceled after unlocking must leave all data exactly unchanged.
 let confirmations=0;p.on('dialog',async d=>{confirmations++;await d.dismiss()});
 await p.locator('#restore').setInputFiles({name:'fixture-encrypted.json',mimeType:'application/json',buffer:encrypted});
 await modal.waitFor();await modal.locator('#backup-password').fill(pass);await modal.locator('[type=submit]').click();await modal.waitFor({state:'detached'});
 await p.waitForFunction(()=>!document.querySelector('#backup-password-dialog'));
 for(let i=0;i<80&&!confirmations;i++)await new Promise(r=>setTimeout(r,100));
 assert.equal(confirmations,1);
 assert.deepEqual(await p.evaluate(async()=> (await app.db.getAll()).map(t=>[t.id,t.type,t.amount,t.wallet]).sort()),original);
 // Re-import is skipped, not doubled.
 await p.locator('#import-format').selectOption('bank');await p.locator('#bank-wallet').fill('Synthetic wallet');await upload();
 assert(await p.locator('#import-save').isDisabled());await p.locator('#import-cancel').click();
 assert.deepEqual(await p.evaluate(async()=> (await app.db.getAll()).map(t=>[t.id,t.type,t.amount,t.wallet]).sort()),original);
 assert.deepEqual(errors,[]);
 console.log('PASS F/G/H offline PWA reload: reviewed statement -> ledger -> recorded Home -> encrypted download -> restore cancel -> dedupe');
 }finally{await ctx.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
