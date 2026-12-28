// Browser regression for quick entry, using a loopback-only synthetic ledger.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const { preview } = require('./preview.cjs');
const server = http.createServer((req,res) => preview(req,res));

(async () => {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin = 'http://127.0.0.1:'+server.address().port;
  const browser = await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
  try {
    const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Jakarta'});
    const errors=[];
    await context.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
    const p = await context.newPage();
    p.setDefaultTimeout(10000);
    p.on('pageerror',e=>errors.push(e.message));
    const version=require('../version.json').version;
    await p.addInitScript(v=>{
      localStorage.setItem('welcomeSkip','1');
      localStorage.setItem('ragad:release:'+new URL('./',location.href).pathname,v);
    },version);
    await p.goto(origin+'/index.html#tx');
    const open=async()=>{
      await p.locator('#tx-quick').click();
      await p.waitForSelector('#quick-tx-sheet[open]');
    };
    const text=value=>p.locator('#quick-tx-input').fill(value);
    const prepare=()=>p.locator('#quick-tx-form [type=submit]').click();
    const ledger=()=>p.evaluate(async()=>({state:app.state.items.length,db:(await app.db.getAll()).length}));
    await p.waitForSelector('#tx-quick');
    if(await p.locator('#welcome').isVisible()) await p.locator('#wl-skip').click();
    await open();
    await text('makan 2 porsi 25rb');await prepare();
    assert.match(await p.locator('#quick-tx-error').innerText(),/beberapa angka/);
    assert.deepEqual(await ledger(),{state:0,db:0});
    await p.locator('[data-quick-close]').click();
    await p.waitForSelector('#quick-tx-sheet',{state:'detached'});
    await p.evaluate(async()=>{
      const today=(await import('/js/core/format.js')).today();
      const tx={id:'qt_fixture',type:'expense',amount:25000,date:today,time:'10:00',category:'Kebutuhan',subcategory:'Belanja harian',wallet:'Tunai',toWallet:'',note:'Belanja',tags:[],createdAt:1};
      app.state.cats=[{name:'Kebutuhan',type:'expense',hidden:false,subs:[{name:'Belanja harian',hidden:false},{name:'Makan & Minum',hidden:false}]},{name:'Keinginan',type:'expense',hidden:false,subs:[]},{name:'Pemasukan',type:'income',hidden:false,subs:[{name:'Gaji',hidden:false}]}];
      app.state.extraWallets=['Tunai','Bank']; app.state.items=[tx];
      await app.db.commitLedger([tx],{replace:true,meta:{cats:app.state.cats,wallets:app.state.extraWallets}});
      app.render();
    });
    await open();
    await text('belanja 50rb');
    if(process.env.RAGAD_QUICK_SHOTS) { await p.locator('#quick-tx-sheet').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished))); await p.screenshot({path:'artifacts/quick-entry.png'}); }
    await prepare();
    await p.waitForSelector('#txf');
    assert.equal((await p.inputValue('#tamount')).replace(/\D/g,''),'50000');
    assert.equal(await p.inputValue('#tnote'),'belanja');
    assert.equal(await p.locator('#ttype [data-v=expense]').getAttribute('aria-pressed'),'true');
    assert.match(await p.locator('#tcats [aria-pressed=true]').innerText(),/Belanja harian/);
    assert.equal(await p.locator('#tw-wallet [data-w="Tunai"]').getAttribute('aria-pressed'),'true');
    assert.deepEqual(await ledger(),{state:1,db:1});
    if(process.env.RAGAD_QUICK_SHOTS) { await p.locator('#sheet').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished))); await p.screenshot({path:'artifacts/quick-review.png'}); }
    await p.keyboard.press('Escape');
    await p.waitForSelector('#txf',{state:'hidden'});
    assert.deepEqual(await ledger(),{state:1,db:1});
    await open();await text('belanja 50rb');await prepare();
    await p.locator('#tamount').fill('60000');
    await p.locator('#txf [type=submit]').click();
    await p.waitForSelector('#txf',{state:'hidden'});
    await p.waitForFunction(()=>app.state.items.length===2);
    assert.deepEqual(await ledger(),{state:2,db:2});
    assert.equal(await p.evaluate(()=>app.state.items.find(t=>t.note==='belanja')?.amount),60000);
    await open();await text('+ gaji 5jt');await prepare();
    assert.equal((await p.inputValue('#tamount')).replace(/\D/g,''),'5000000');
    assert.equal(await p.locator('#ttype [data-v=income]').getAttribute('aria-pressed'),'true');
    assert.match(await p.locator('#tcats [aria-pressed=true]').innerText(),/Gaji/);
    assert.equal(await p.locator('#tw-wallet [aria-pressed=true]').count(),0);
    await p.locator('#txf [type=submit]').click();
    assert.match(await p.locator('#terr').innerText(),/Pilih dompet/);
    assert.deepEqual(await ledger(),{state:2,db:2});
    await p.keyboard.press('Escape');await p.waitForSelector('#txf',{state:'hidden'});
    await p.setViewportSize({width:320,height:640});
    await p.evaluate(async()=>{(await import('/js/core/i18n.js')).setLang('en');app.render()});
    assert.match(await p.locator('#tx-quick').innerText(),/Quick entry/);
    await open();
    assert.equal(await p.locator('#quick-tx-sheet').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    await p.locator('[data-quick-example]').last().click();
    assert.match(await p.inputValue('#quick-tx-input'),/Salary/);
    await prepare();
    assert.equal((await p.inputValue('#tamount')).replace(/\D/g,''),'5000000');
    await p.keyboard.press('Escape');await p.waitForSelector('#txf',{state:'hidden'});
    assert.deepEqual(await ledger(),{state:2,db:2});
    assert.deepEqual(errors,[]);
    console.log('PASS: quick entry from empty and populated ledger, invalid values, explicit review/save/cancel, wallet review and bilingual mobile layout.');
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;server.close()});
