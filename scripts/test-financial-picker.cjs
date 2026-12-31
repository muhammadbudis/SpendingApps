// Synthetic local preview; never sends data to a bank or cloud.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{preview}=require('./preview.cjs');
const server=http.createServer(preview),shots=process.env.RAGAD_FINANCIAL_SHOTS;
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r)); const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
 try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Jakarta',reducedMotion:'reduce'});
 const unexpected=[],errors=[]; await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():(unexpected.push(r.request().url()),r.abort()));
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
 const shot=async(name)=>{if(shots){fs.mkdirSync(shots,{recursive:true});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await p.screenshot({path:path.join(shots,name+'.png')})}};
 await p.goto(origin+'/index.html?demo=1#assets');await p.locator('.asset-workspace').waitFor();
 for(const width of [390,1440])for(const lang of ['id','en'])for(const theme of ['light','dark']){
   await p.setViewportSize({width,height:width===390?844:900});
   await p.evaluate(async({lang,theme})=>{const {setLang}=await import('/js/core/i18n.js');setLang(lang);app.state.settings.theme=theme;document.documentElement.dataset.theme=theme;app.render();scrollTo(0,0)},{lang,theme});
   const layout=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 && (!document.querySelector('#sheet[open]')||document.querySelector('#sheet').scrollWidth<=document.querySelector('#sheet').clientWidth+1)),'layout overflow');
   const before=await p.evaluate(()=>JSON.stringify({assets:app.state.assets,items:app.state.items,wallets:app.state.extraWallets}));
   await p.locator('[data-hero-add]').click();await p.locator('#asset-add-account').click();
   await p.locator('#wf').waitFor();await p.locator('#wf .financial-picker summary').click();
   await p.locator('#wf [data-brand=bca]').waitFor();
   const logos=await p.locator('#wf .financial-option img').evaluateAll(async imgs=>Promise.all(imgs.map(async i=>{await i.decode();return i.naturalWidth>0})));
   assert.equal(logos.length,38);assert(logos.every(Boolean));
   assert(await p.locator('#wf .financial-option .financial-logo').evaluateAll(els=>els.every(e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)'&&getComputedStyle(e).borderTopWidth==='0px')),'logos must have no white backing');
   assert(await p.locator('#wf [data-brand=shopeepay] img').evaluate(img=>{const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;const g=canvas.getContext('2d');g.drawImage(img,0,0);return g.getImageData(0,0,1,1).data[3]===0;}),'ShopeePay image must use transparent source');
   assert.match(await p.locator('#wf .financial-picker summary').innerText(),lang==='en'?/Choose bank/:/Pilih bank/);
   assert.equal(await p.locator('#wf .financial-option:visible').count(),106);
   const checked=await p.evaluate(async()=>{const m=await import('/js/ui/financial-picker.js');return [m.institutionCount('bank'),m.institutionCount('ewallet'),m.verifiedLogoCount(),m.financialBrand('BCA Syariah · Gaji')[0],m.financialBrand('Bank Mandiri Taspen · Gaji')[0],m.financialBrand('BTPN Syariah Gaji')[0],m.financialBrand('Dana Darurat')?.[0]||null]});
   assert.deepEqual(checked,[106,11,38,'bcasyariah','mantap','btpnsyariah',null]);
   await p.locator('#wf .financial-search input').fill('BPD Sumatera Barat');assert.equal(await p.locator('#wf .financial-option:visible').count(),1);assert.equal(await p.locator('#wf [data-brand=nagari] .financial-monogram').count(),1);
   await p.locator('#wf .financial-search input').fill('');await layout(); await shot('picker-'+lang+'-'+width+'-'+theme);
   const input=p.locator('#wf .financial-search input');await p.locator('#wf [data-wallet-type]').selectOption('ewallet');await p.locator('#wf .financial-picker summary').click();assert.equal(await p.locator('#wf .financial-option:visible').count(),11);await shot('ewallet-'+lang+'-'+width+'-'+theme);await input.fill('shopee');
   assert.equal(await p.locator('#wf .financial-option:visible').count(),1);
   await p.locator('#wf [data-brand=shopeepay]').click();
   assert.equal(await p.locator('#wname').inputValue(),'ShopeePay');assert.equal(await p.locator('#wf .financial-picker[open]').count(),0);
   await p.locator('#wname').fill('ShopeePay Keluarga');
   assert.equal(await p.locator('#wf .financial-picker-preview img').getAttribute('src'),'assets/financial/shopeepay.png');
   await p.locator('#wf .financial-picker summary').click();await input.fill('not-a-bank');
   assert(await p.locator('#wf .financial-no-results').isVisible());await p.locator('#wf .financial-custom').click();assert.equal(await p.locator('#wname').inputValue(),'ShopeePay Keluarga');
   await p.locator('#wf .wallet-fx summary').click();
   await p.locator('#fx-code').selectOption('SAR');
   await p.locator('#fx-amount').fill('100');
   await p.locator('#fx-manual').fill('4500');
   assert.match(await p.locator('#fx-result').innerText(),/450[.,]000/);
   assert.equal(await p.locator('#wbal').inputValue(),'');
   await p.locator('#fx-amount').press('Enter');
   assert(await p.locator('#wf').isVisible());
   const fx=await p.evaluate(async()=>{const m=await import('/js/features/fx-preview.js');const d=await import('/js/features/fx-reference-data.js');return [m.estimate(100,m.referenceRate('USD',new Date(d.FX_REFERENCE.asOf)))===Math.round(100*d.FX_REFERENCE.rates.USD),m.referenceRate('USD',new Date('2099-01-01')),m.referenceRate('SAR',new Date(d.FX_REFERENCE.asOf)),m.estimate(-1,3)]});
   assert.deepEqual(fx,[true,null,null,null]);
   await p.locator('#fx-code').selectOption('USD');
   await p.locator('#fx-amount').fill('100');
   await layout();await shot('fx-'+lang+'-'+width+'-'+theme);
   await p.locator('#wf [data-close]').click();
   // The existing asset form is retained; deposits offer banks only.
   await p.locator('[data-hero-add]').click();await p.locator('#asf .financial-picker summary').click();
   assert.equal(await p.locator('#asf [data-brand]').count(),106);
   await p.locator('#asf [data-brand=bsi]').click();assert.equal(await p.locator('#aname').inputValue(),'BSI');
   assert(await p.locator('#akind').evaluate(el=>getComputedStyle(el).backgroundImage.includes('M9%206h11')||getComputedStyle(el).backgroundImage.includes('M9 6h11')));
   await p.locator('#asf [data-close]').click();
   assert.equal(await p.evaluate(()=>JSON.stringify({assets:app.state.assets,items:app.state.items,wallets:app.state.extraWallets})),before);
   await layout();
 }
 // Check every page's visible disclosure glyph and native dropdown skin.
 for(const route of ['home','assets','summary','tx','budgets','reports','goals','automation','settings','zakat']){
   await p.evaluate(route=>location.hash=route,route);await p.waitForTimeout(220);
   assert(await p.evaluate(()=>[...document.querySelectorAll('select:not([multiple]):not([size])')].filter(e=>e.getBoundingClientRect().width>0).every(e=>getComputedStyle(e).appearance==='none')));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 await ctx.close();
 // Actual local save, logo in asset and summary, then PWA offline.
 const off=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Jakarta',reducedMotion:'reduce'});
 const q=await off.newPage();q.setDefaultTimeout(25000);
 await q.goto(origin+'/index.html?start=1');await q.locator('#wl-skip').click();await q.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await q.evaluate(()=>{app.state.settings.hide=false;app.state.settings.autoHide=false;location.hash='assets'});
 await q.locator('[data-hero-add]').click();await q.locator('#asset-add-account').click();
 await q.locator('#wf .financial-picker summary').click();await q.locator('#wf [data-brand=bsi]').click();
 await q.locator('#wbal').fill('123456');await q.locator('#wf button[type=submit]').click();
 await q.locator('[data-w="BSI"] img').waitFor();
 if(shots){await q.locator('[data-w="BSI"]').scrollIntoViewIfNeeded();await q.screenshot({path:path.join(shots,'asset-wallet-saved.png')})}
 assert.equal(await q.locator('[data-w="BSI"] img').getAttribute('src'),'assets/financial/bsi.png');
 assert(await q.locator('[data-w="BSI"] .av').evaluate(e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)'));
 assert.equal(await q.evaluate(()=>app.state.items.filter(t=>t.wallet==='BSI'&&t.amount===123456).length),1);
 await q.evaluate(()=>location.hash='tx');
 await q.evaluate(async()=>{const m=await import('/js/pages/transaction-form.js');m.openTxSheet()});
 const more=q.locator('[data-more="wallet"]');if(await more.count())await more.click();
 await q.locator('[data-neww="wallet"]').click();await q.locator('.financial-inline summary').click();
 await q.locator('.financial-inline [data-brand=mandiri]').click();
 assert.equal(await q.locator('#tnew-wallet').inputValue(),'Mandiri');
 await q.locator('#txf [data-close]').click();
 assert.equal(await q.evaluate(()=>app.state.items.filter(t=>t.wallet==='BSI'&&t.amount===123456).length),1);
 await q.evaluate(()=>location.hash='wallets');await q.locator('#add-wallet').click();
 await q.locator('#wf [data-wallet-type]').selectOption('ewallet');await q.locator('#wf .financial-picker summary').click();await q.locator('#wf [data-brand=shopeepay]').click();
 await q.locator('#wname').fill('Keluarga');assert.match(await q.locator('.financial-saved-name').innerText(),/ShopeePay · Keluarga/);
 await q.locator('#wf button[type=submit]').click();await q.locator('[data-wallet-manage="ShopeePay · Keluarga"] img').waitFor();
 assert.equal(await q.locator('[data-wallet-manage="ShopeePay · Keluarga"] img').getAttribute('src'),'assets/financial/shopeepay.png');
 await q.locator('[data-wallet-filter=ewallet]').click();assert.equal(await q.locator('.wallet-daily-card:visible').count(),1);
 if(shots){await q.locator('[data-wallet-filter=all]').click();await q.screenshot({path:path.join(shots,'wallet-saved-logo.png')})}
 await q.reload();await q.locator('[data-wallet-manage="ShopeePay · Keluarga"] img').waitFor();
 assert.equal(await q.evaluate(()=>app.state.items.filter(t=>t.wallet==='BSI'&&t.amount===123456).length),1);
 await q.evaluate(()=>location.hash='summary');await q.locator('.wallet-filter-list img[src$="bsi.png"]').waitFor();
 await off.setOffline(true);await q.reload();await q.locator('.wallet-filter-list img[src$="bsi.png"]').waitFor();
 assert(await q.locator('.wallet-filter-list img[src$="bsi.png"]').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
 await q.evaluate(()=>location.hash='wallets');await q.locator('#add-wallet').click();await q.locator('.wallet-fx summary').click();await q.locator('#fx-code').selectOption('SAR');await q.locator('#fx-amount').fill('10');await q.locator('#fx-manual').fill('4500');assert.match(await q.locator('#fx-result').innerText(),/45[.,]000/);assert.equal(await q.locator('#wbal').inputValue(),'');
 await off.close();
 console.log('PASS financial chooser: 106 bank options, 11 e-wallets, 38 local official logos, neutral fallback, search, custom nickname/provider identity, debt-safe IDR, deposit, 390/1440 ID/EN light/dark, persistent local save, offline logo, no mutations on preview, no external calls.');
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
