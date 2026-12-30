// Batch G: synthetic fixture only. Never connect to an actual bank or cloud.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {preview}=require('./preview.cjs');
const before=process.argv.includes('--before'),shots=process.env.RAGAD_G_SHOTS,server=http.createServer(preview),version=require('../version.json').version;
(async()=>{
 if(!before){
  const {parseStatementCsv,unseenImportedItems}=await import('../js/features/import-review.js');
  const parsed=await parseStatementCsv('Date;Debit;Credit;Note;Category\n31/12/2026;100;;"a; b";\n2026-12-30;;1000;"c ""d""";Income\n2026-12-30;10;0;both;\n2026-12-30;0;;zero;\n2026-12-30;1.000;;grouped;\n2026-12-30;1,00;;decimal;\n2026-12-30;10000000000001;;limit;\n2026-12-30T13:00:00;1;;timestamp;\n2026-12-30;1;;system;Saldo Awal\n','W');
  assert.deepEqual(parsed.items.map(t=>[t.date,t.type,t.amount,t.note]),[['2026-12-31','expense',100,'a; b'],['2026-12-30','income',1000,'c "d"']]);
  assert.equal(parsed.skipped.length,7);
  await assert.rejects(()=>parseStatementCsv('Date,Debit,Credit\n2026-12-30,2"3",\n','W'),/bank-format/);
  await assert.rejects(()=>parseStatementCsv('Date,Debit,Debit\n2026-12-30,3,\n','W'),/bank-header/);
  await assert.rejects(()=>parseStatementCsv('Date,Debit,Credit\n2026-12-30,3,\n',''),/bank-wallet/);
  const twice=(await parseStatementCsv('Date,Debit,Credit\n2026-12-30,3,\n2026-12-30,3,\n','W')).items;
  assert.equal(unseenImportedItems([twice[1]],twice).length,1);
  assert.equal(unseenImportedItems([{...twice[0],note:'edited'}],twice).length,1);
  assert.equal(unseenImportedItems([{...twice[0],id:'other'}],twice).length,1);
  assert.equal(unseenImportedItems(twice,twice).length,0);
 }
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
 const errors=[];
 try{
  for(const width of [390,1440])for(const lang of ['id','en']){
   const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'Asia/Jakarta'});
   await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   const p=await ctx.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(({lang,version})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{lang,version});
   const shot=async(name)=>{if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,(before?'before':'after')+'-'+name+'-'+width+'-'+lang+'.png'),fullPage:true,animations:'disabled'});}};
   const go=async(route,selector)=>{await p.evaluate(r=>location.hash=r,route);await p.locator(selector).waitFor({state:'attached'});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));};
   await p.goto(origin+'/index.html#tx');if(await p.locator('#wl-skip').isVisible())await p.locator('#wl-skip').click();await p.locator(before?'#tx-quick':'#tx-inbox-open').waitFor();
   await shot('tx');await go('data','#file');await shot('import');
   if(!before){
    await p.locator('#import-format').selectOption('bank');await p.locator('#bank-wallet').fill('Fixture bank');
    await shot('bank');
    const upload=async(name,text)=>{await p.locator('#file').setInputFiles({name,mimeType:'text/csv',buffer:Buffer.from(text)});await p.locator('#import-review:not([hidden])').waitFor();};
    const count=()=>p.evaluate(async()=>({state:app.state.items.length,db:(await app.db.getAll()).length}));
    const csv='Tanggal,Debit,Kredit,Catatan,Kategori\n2026-12-25,35000,,<img src=x onerror=alert(1)>,\n26/12/2026,,80000,Bonus,Pemasukan\n2026-12-27,12,3,Ambiguous,\n2026-02-30,20000,,Invalid date,\n2026-12-28,12.50,,Decimal,\n';
    await upload('synthetic.csv',csv);assert.deepEqual(await count(),{state:0,db:0});
    assert.match(await p.locator('#import-summary').innerText(),/2/);assert.equal(await p.locator('#import-rows li').count(),2);
    assert.equal(await p.locator('#import-rows img').count(),0);assert.match(await p.locator('#import-rows').innerText(),/<img src=x onerror=alert\(1\)>/);
    assert.ok(await p.locator('#import-save').isDisabled());
    if(await p.locator('#import-reveal').isVisible()){
      assert.ok(await p.locator('#import-rows .hidden-amt').count());await p.locator('#import-reveal').click();assert.match(await p.locator('#import-rows').innerText(),/35[.,]000/);await p.locator('#import-reveal').click();assert.ok(await p.locator('#import-rows .hidden-amt').count());
    }
    await p.locator('#import-cancel').click();assert.deepEqual(await count(),{state:0,db:0});
    await upload('contoh-mutasi.csv',csv.replace('<img src=x onerror=alert(1)>','Belanja bahan pokok'));
    if(await p.locator('#import-reveal').isVisible())await p.locator('#import-reveal').click();
    await shot('review');await p.locator('#import-cancel').click();assert.deepEqual(await count(),{state:0,db:0});
    await upload('synthetic.csv',csv);await p.locator('#bank-ack').check();await p.locator('#import-save').click();await p.waitForFunction(()=>app.state.items.length===2);assert.deepEqual(await count(),{state:2,db:2});
    assert.deepEqual(await p.evaluate(()=>app.state.items.map(x=>[x.type,x.amount,x.wallet,x.category]).sort((a,b)=>a[1]-b[1])),[['expense',35000,'Fixture bank',''],['income',80000,'Fixture bank','Pemasukan']]);
    // identical reimport is never duplicated.
    await p.locator('#import-format').selectOption('bank');await p.locator('#bank-wallet').fill('Fixture bank');await upload('again.csv',csv);assert.ok(await p.locator('#import-save').isDisabled());
    await p.locator('#import-cancel').click();
    // Native review also prevents commit and revalidates against the current namespace.
    const native='Tanggal,Tipe,Jumlah,Kategori,Dompet,Catatan\n2026-12-29,Pengeluaran,11000,Kebutuhan,Fixture bank,Roti\n';
    await p.locator('#import-format').selectOption('native');await upload('native.csv',native);assert.deepEqual(await count(),{state:2,db:2});
    await p.evaluate(()=>app.db.useNamespace('batch-g-other'));await p.locator('#import-save').click();await p.waitForFunction(()=>document.querySelector('#istatus').textContent.length>0);assert.equal((await count()).db,0);await p.evaluate(()=>app.db.useNamespace(''));assert.deepEqual(await count(),{state:2,db:2});
    // Leaving the route clears draft; return is not auto-committed.
    await go('tx','#tx-inbox-open');await p.locator('#tx-inbox-open').click();await p.locator('#tx-inbox-scan').click();await p.locator('#rscan').waitFor();await p.locator('#rscan [data-close]').click();
    await go('data','#file');assert.ok(await p.locator('#import-review').isHidden());assert.deepEqual(await count(),{state:2,db:2});
    await upload('native.csv',native);await ctx.setOffline(true);await p.locator('#import-save').evaluate(b=>{b.click();b.click();});await p.waitForFunction(()=>app.state.items.length===3);assert.deepEqual(await count(),{state:3,db:3});await ctx.setOffline(false);
    // Replace confirmation remains separate and can be cancelled.
    await p.locator('#imode [data-v=replace]').click();p.once('dialog',d=>d.accept());await upload('replace.csv','Tanggal,Tipe,Jumlah\n2026-12-29,Pengeluaran,2000\n');assert.deepEqual(await count(),{state:3,db:3});await p.locator('#import-cancel').click();assert.deepEqual(await count(),{state:3,db:3});
    // Simulate a family namespace using synthetic local state only. Private wallets are rejected even
    // if they become private between review and commit. Never touch a real shared account.
    await p.evaluate(()=>{app.db.useNamespace('batch-g-family');app.state.sharedWorkspace=true;app.state.privateWallets=['Private'];app.render();});
    await p.locator('#import-format').selectOption('bank');await p.locator('#bank-wallet').fill('Private');
    await p.locator('#file').setInputFiles({name:'private.csv',mimeType:'text/csv',buffer:Buffer.from('Tanggal,Debit,Kredit\n2026-12-31,3000,\n')});
    await p.waitForFunction(()=>document.querySelector('#istatus').querySelector('.neg'));assert.equal((await count()).db,0);assert.ok(await p.locator('#import-review').isHidden());
    await p.locator('#bank-wallet').fill('Shared');await upload('shared.csv','Tanggal,Debit,Kredit\n2026-12-31,3000,\n');
    await p.locator('#bank-ack').check();await p.evaluate(()=>app.state.privateWallets.push('Shared'));await p.locator('#import-save').click();
    await p.waitForFunction(()=>document.querySelector('#istatus').querySelector('.neg'));assert.equal((await count()).db,0);
    await p.evaluate(()=>{app.db.useNamespace('');app.state.sharedWorkspace=false;app.state.privateWallets=[];app.render();});assert.deepEqual(await count(),{state:3,db:3});
    await go('tx','#tx-inbox-open');await shot('tx-complete');
    await p.goto(origin+'/index.html?demo=1#tx');await p.locator('#tx-inbox-open').click();await p.locator('#tx-inbox-scan').waitFor();await p.locator('[data-inbox-close]').click();assert.ok(await p.locator('#tx-inbox-scan').isDisabled());
    await go('data','#import-format');assert.ok(await p.locator('#import-format').isDisabled());assert.ok(await p.locator('#file').isDisabled());

   }
   await ctx.close();
  }
  assert.deepEqual(errors,[]);
  console.log(before?'Baseline G screenshots saved':'PASS G inbox, bank CSV, explicit review/cancel, invalid rows, HTML escape, dedupe, workspace change, offline double-click, replace confirmation, receipt picker, ID/EN 390/1440');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
