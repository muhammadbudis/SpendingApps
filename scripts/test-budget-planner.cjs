// Isolated browser regression: no real account, network AI calls, or personal data.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  if (pathname === '/js/config/firebase-config.js') {
    res.setHeader('Content-Type', 'text/javascript'); return res.end('export const firebaseConfig=null,vapidKey=""');
  }
  const types = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
  fs.readFile(file, (err, data) => { if (err) return res.writeHead(404).end(); res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(data); });
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: process.env.MVP_BROWSER || 'chrome' });
  try {
    const context = await browser.newContext({ viewport:{ width:1440, height:1000 }, serviceWorkers:'block', timezoneId:'Asia/Jakarta' });
    const origin = 'http://127.0.0.1:' + server.address().port;
    await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    const p = await context.newPage(); p.setDefaultTimeout(10000); const errors = [];
    await p.clock.setFixedTime(new Date('2026-12-28T05:30:00+07:00'));
    p.on('pageerror', error => { errors.push(error.message); console.error('PAGE ERROR',error.message); });
    const version = JSON.parse(fs.readFileSync(path.join(root,'version.json'),'utf8')).version;
    await p.addInitScript(version => {
      localStorage.setItem('welcomeSkip','1');
      localStorage.setItem('ragad:release:' + new URL('./',location.href).pathname,version);
    },version);
    await p.goto(origin + '/index.html#budgets');
    await p.waitForSelector('#bp-add,#bp-edit-saved'); if(await p.locator('#bp-edit-saved').isVisible())await p.locator('#bp-edit-saved').click();
    assert.equal(await p.locator('.bp-empty').count(), 1);
    assert.equal(await p.locator('#bp-allocation').isVisible(),false);
    await p.locator('#bp-funds').fill('4000000');
    if(!await p.locator('.bp-planning-tools').evaluate(e=>e.open))await p.locator('.bp-planning-tools>summary').click();await p.locator('#bp-starter').click();
    assert.equal(await p.locator('#bp-rows [data-row]').count(),3);
    assert.match(await p.locator('#bp-live-label').textContent(),/Belum dialokasikan/);
    assert.match(await p.locator('#bp-live-value').textContent(),/0$/);
    assert.equal(await p.locator('#bp-insights').isVisible(),false);
    const split = await p.evaluate(async () => {
      const {starterSplit,starterAmounts}=await import('/js/features/budget-planner.js');
      return starterAmounts(starterSplit(['Kebutuhan','Keinginan','Tabungan','Berbagi']),1001);
    });
    assert.deepEqual(split,{Kebutuhan:600,Keinginan:200,Tabungan:150,Berbagi:51});
    p.once('dialog',dialog=>dialog.accept());
    await p.locator('#bp-reset').click();
    await p.evaluate(async () => {
      const { state } = await import('/js/core/state.js');
      state.bmonth = '2026-12'; state.settings.autoHide = false; state.settings.hide = false;
      state.cats = [{name:'Kebutuhan',type:'expense',hidden:false,subs:[{name:'Makan & minum'},{name:'Transportasi'},{name:'Tagihan'}]}, {name:'Keinginan',type:'expense',hidden:false,subs:[{name:'Belanja pribadi'}]}, {name:'Tabungan',type:'transfer',hidden:false,subs:[{name:'Dana darurat'}]}];
      state.mbudgets = {'2026-12':{'Kebutuhan::Makan & minum':1500000,'Kebutuhan::Transportasi':500000,'Kebutuhan::Tagihan':750000,'Keinginan::Belanja pribadi':250000}, '2026-11':{'Kebutuhan::Tagihan':700000}};
      state.budgetCaps = {'2026-11':{'Kebutuhan':800000}}; state.budgetFunds = {};
      const db = await import('/js/core/db.js');
      await db.commitLedger([], {meta:{cats:state.cats, mbudgets:state.mbudgets, budgetCaps:state.budgetCaps, budgetFunds:state.budgetFunds, settings:state.settings}});
      (await import('/js/ui/shell.js')).render();
    });
    const total = async () => (await p.locator('#bp-total').textContent()).replace(/\D/g,'');
    assert.equal(await total(), '3000000');assert.equal(await p.locator('.bp-planning-tools').getAttribute('open'),null);assert.equal(await p.locator('.bp-advanced').getAttribute('open'),null);assert.ok(await p.locator('#bp-amount-0').isVisible());
    assert.match(await p.locator('#bp-allocation-note').innerText(),/Dana belum diisi/);
    assert.equal(await p.locator('[data-bp-segment=expense]').evaluate(e=>e.style.flexBasis),'100%');
    // Currency input focus uses the same single underline as transactions.
    await p.locator('#bp-funds').focus();
    const fieldStyle = await p.locator('#bp-funds').evaluate(el=>{
      const input=getComputedStyle(el), wrap=getComputedStyle(el.parentElement);
      return {outline:input.outlineStyle,top:wrap.borderTopWidth,bottom:wrap.borderBottomWidth,wrapOutline:wrap.outlineStyle,shadow:wrap.boxShadow};
    });
    assert.equal(fieldStyle.outline,'none');
    assert.equal(fieldStyle.wrapOutline,'none');
    assert.equal(fieldStyle.top,'0px');
    assert.equal(fieldStyle.bottom,'2px');
    assert.notEqual(fieldStyle.shadow,'none');
    if (process.env.RAGAD_FOCUS_SHOTS) await p.screenshot({path:'artifacts/focus-anggaran.png'});
    await p.locator('#bp-amount-0').focus();
    assert.equal(await p.locator('#bp-amount-0').evaluate(el=>getComputedStyle(el).outlineStyle),'none');
    await p.locator('#bp-funds').fill('2000000');
    assert.match(await p.locator('#bp-live-label').textContent(), /Melebihi dana/);
    assert.equal(await p.locator('#bp-allocation').getAttribute('data-state'),'over');
    assert.match(await p.locator('#bp-allocation-note').innerText(),/Melebihi dana/);
    assert.equal(await p.locator('#bp-live-balance').evaluate(el => el.classList.contains('is-over')),true);
    await p.locator('#bp-funds').fill('4000000');
    assert.match(await p.locator('#bp-live-value').textContent(), /1\.000\.000/);
    assert.equal(await p.locator('[data-bp-segment=remaining]').evaluate(e=>e.style.flexBasis),'25%');
    assert.match(await p.locator('#bp-allocation-note').innerText(),/75%/);
    console.log('AFTER FILL',await p.locator('#bp-funds').inputValue(), await p.locator('#bp-status').textContent(), await p.locator('#bp-remaining').textContent()); await p.waitForFunction(() => document.querySelector('#bp-remaining').textContent.includes('1.000.000'),null,{timeout:5000});
    // Draft survives month navigation with grouped amounts intact.
    await p.locator('#bpbar select').selectOption('2026-11');
    await p.locator('#bpbar select').selectOption('2026-12');
    assert.equal(await p.locator('#bp-funds').inputValue(), '4.000.000');
    await p.locator('#bp-amount-0').fill('-100');
    assert.equal(await p.locator('#bp-allocation').isVisible(),false);
    await p.locator('.bp-save').click();
    assert.match(await p.locator('#bp-error').textContent(), /lebih dari 0/);assert.match(await p.locator('#bp-live-error').textContent(), /lebih dari 0/);
    assert.equal(await p.evaluate(async () => (await import('/js/core/db.js')).getKV('mbudgets').then(v => v['2026-12']['Kebutuhan::Makan & minum'])),1500000);
    await p.locator('#bp-amount-0').fill('1500000');
    await p.locator('.bp-advanced summary').click();
    await p.locator('[data-cap="Kebutuhan"]').focus();
    assert.deepEqual(await p.locator('[data-cap="Kebutuhan"]').evaluate(el=>{const s=getComputedStyle(el);return [s.outlineStyle,s.borderTopWidth,s.borderBottomWidth]}),['none','0px','2px']);
    await p.locator('[data-cap="Kebutuhan"]').fill('100');
    await p.locator('.bp-save').click();
    assert.match(await p.locator('#bp-error').textContent(), /Batas kategori/);
    await p.locator('[data-cap="Kebutuhan"]').fill('');
    await p.locator('.bp-advanced summary').click();
    // Adding a savings item contributes to total allocation but not spending.
    await p.locator('#bp-add').click();
    await p.locator('#bp-choice').selectOption('Tabungan::Dana darurat');
    await p.locator('.bp-picker [type=submit]').click();
    await p.locator('#bp-amount-4').fill('500000');
    assert.equal(await total(),'3500000');
    assert.match(await p.locator('#bp-saving').textContent(),/500\.000/);
    assert.equal(await p.locator('[data-bp-segment=savings]').evaluate(e=>e.style.flexBasis),'12.5%');
    assert.equal(await p.locator('#bp-save-quick').isVisible(),true);
    await p.locator('#bp-save-quick').click();
    await p.waitForFunction(() => document.querySelector('#bp-reset').hidden);
    await p.reload(); await p.waitForSelector('#bp-edit-saved'); await p.locator('#bp-edit-saved').click(); await p.waitForSelector('#bp-add');
    assert.equal(await p.locator('#bp-funds').inputValue(),'4.000.000');
    assert.equal(await total(),'3500000');
    assert.equal(await p.locator('#bp-insights').isVisible(),true);
    assert.match(await p.locator('#bp-saved-insight').textContent(), /dana belum dialokasikan/);
    // Remove only the newly created budget item, preserving transactions.
    const txBefore = await p.evaluate(async () => (await import('/js/core/db.js')).getAll());
    await p.locator('[data-remove="4"]').click();
    await p.locator('.bp-save').click();
    await p.waitForFunction(() => document.querySelector('#bp-reset').hidden);
    assert.deepEqual(await p.evaluate(async () => (await import('/js/core/db.js')).getAll()),txBefore);
    // New names are escaped and only enter the shared catalog when saved.
    await p.locator('#bp-add').click(); await p.locator('#bp-choice').selectOption('__new');
    await p.locator('#bp-new-name').fill('<img src=x onerror=alert(1)>');
    await p.locator('.bp-picker [type=submit]').click();
    assert.equal(await p.locator('#bp-rows img').count(),0);
    assert.equal(await p.evaluate(async () => (await import('/js/core/state.js')).state.cats.some(c => c.subs.some(s => s.name.startsWith('<img')))),false);
    await p.locator('[data-remove="4"]').click();
    await p.locator('.bp-save').click(); await p.waitForFunction(() => document.querySelector('#bp-reset').hidden);
    // Retain monitoring and old detailed editor as a secondary route.
    await p.locator('#bp-review').click(); await p.waitForSelector('[data-plan="alerts"]');
    await p.locator('.bp-back').click(); await p.waitForSelector('#bp-add');
    await p.locator('#toast').waitFor({state:'hidden'});
    fs.mkdirSync(path.join(root,'artifacts'), {recursive:true});
    for (const [theme,width] of [['dark',1440],['light',1440],['dark',390],['light',320]]) {
      await p.setViewportSize({width,height:1000});
      await p.evaluate(theme => document.documentElement.dataset.theme = theme,theme);
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      assert.equal(overflow,false,`Horizontal overflow at ${width}/${theme}`);
      if (width <= 390) {
        const sticky = await p.evaluate(() => {
          window.scrollTo(0,500);
          const top = document.querySelector('.bp-live').getBoundingClientRect().top;
          window.scrollTo(0,0);
          return top;
        });
        assert(sticky >= 0 && sticky < 150, 'Live budget remains visible while scrolling');
      }
      if (theme === 'dark') await p.screenshot({path:path.join(root,'artifacts',`anggaran-v2-${width===1440?'desktop':'mobile'}.png`),fullPage:true});
    }
    await p.setViewportSize({width:1440,height:1000});
    p.once('dialog',dialog=>dialog.accept());
    if(!await p.locator('.bp-advanced').evaluate(e=>e.open))await p.locator('.bp-advanced>summary').click();await p.locator('[data-source="copy"]').click();
    assert.equal(await total(),'700000');
    await p.locator('.bp-save').click(); await p.waitForFunction(() => document.querySelector('#bp-reset').hidden);
    assert.equal(await p.evaluate(async () => (await import('/js/core/db.js')).getKV('budgetCaps').then(v=>v['2026-12'].Kebutuhan)),800000);
    const cleaned = await p.evaluate(async () => (await import('/js/core/sanitize.js')).cleanMeta({budgetFunds:{'2026-12':0,'2026-11':4000000,'2026-13':100,'2026-10':-1}}).budgetFunds);
    assert.deepEqual(cleaned,{'2026-12':0,'2026-11':4000000});
    // Integrated payday plan: recorded income, debt reserve, editable giving,
    // saved summary for a partner, and no creation of payments or transactions.
    await p.evaluate(async () => {
      const {state}=await import('/js/core/state.js');
      const db=await import('/js/core/db.js');
      const entries=[
        {id:'fixture-salary',date:'2026-12-01',type:'income',amount:10000000,category:'Pemasukan',subcategory:'Gaji',wallet:'Fixture Wallet'},
        {id:'fixture-expense',date:'2026-12-10',type:'expense',amount:300000,category:'Kebutuhan',subcategory:'Makan & minum',wallet:'Fixture Wallet'},
        {id:'fixture-giving',date:'2026-12-15',type:'expense',amount:100000,category:'Berbagi',subcategory:'Infak',wallet:'Fixture Wallet',zis:'infak'}
      ];
      const assets=[{id:'test-debt',name:'Fixture Creditor',kind:'utang',value:6000000,original:6500000,history:[{date:'2026-12-20',amount:500000}]}];
      state.items=entries; state.assets=assets;
      await db.commitLedger(entries,{replace:true,meta:{assets}});
      (await import('/js/ui/shell.js')).render();
    });
    const beforePlanning=await p.evaluate(async()=>{const db=await import('/js/core/db.js');return {items:await db.getAll(),assets:await db.getKV('assets')}});
    p.once('dialog',d=>d.accept());
    if(!await p.locator('.bp-planning-tools').evaluate(e=>e.open))await p.locator('.bp-planning-tools>summary').click();await p.locator('#bp-use-income').click();
    assert.equal(await p.locator('#bp-funds').inputValue(),'10.000.000');
    await p.locator('#bp-debt').fill('2000000');
    assert.match(await p.locator('#bp-debt-hint').textContent(),/3 bulan/);
    p.once('dialog',d=>d.accept());
    if(!await p.locator('.bp-planning-tools').evaluate(e=>e.open))await p.locator('.bp-planning-tools>summary').click();await p.locator('#bp-starter').click();
    assert.equal(await total(),'10000000');
    if(!await p.locator('.bp-planning-tools').evaluate(e=>e.open))await p.locator('.bp-planning-tools>summary').click();await p.locator('#bp-add-giving').click();
    await p.locator('#bp-rows [data-row]').last().fill('500000');
    assert.match(await p.locator('#bp-live-label').textContent(),/Melebihi dana/);
    await p.locator('#bp-amount-0').fill('4300000');
    assert.equal(await total(),'10000000');
    await p.locator('.bp-advanced summary').click();
    await p.locator('[data-cap="Kebutuhan"]').fill('');
    await p.locator('#bp-save-quick').click();
    await p.waitForFunction(()=>document.querySelector('#bp-reset').hidden);
    assert.equal(await p.locator('#bp-couple-review').isEnabled(),true);
    assert.match(await p.locator('#bp-debt-total').textContent(),/2\.000\.000/);
    assert.match(await p.locator('#bp-giving').textContent(),/500\.000/);
    assert.equal(await p.locator('[data-bp-segment=debt]').evaluate(e=>e.style.flexBasis),'20%');
    assert.equal(await p.locator('[data-bp-segment=giving]').evaluate(e=>e.style.flexBasis),'5%');
    await p.locator('#hide-btn').click();
    assert.equal(await p.locator('#bp-allocation').isVisible(),false);
    assert.equal(await p.locator('[data-bp-segment=expense]').evaluate(e=>e.style.flexBasis),'0%');
    await p.locator('#hide-btn').click();
    assert.equal(await p.locator('#bp-allocation').isVisible(),true);
    await p.emulateMedia({reducedMotion:'reduce'});
    assert.ok(await p.locator('[data-bp-segment=expense]').evaluate(e=>parseFloat(getComputedStyle(e).transitionDuration)<=0.0001),'Reduced motion removes noticeable transitions');
    await p.emulateMedia({reducedMotion:'no-preference'});
    await p.reload(); await p.waitForSelector('#bp-edit-saved'); await p.locator('#bp-edit-saved').click(); await p.waitForSelector('#bp-add');
    assert.equal(await p.locator('#bp-debt').inputValue(),'2.000.000');
    assert.equal(await p.locator('#bp-funds').inputValue(),'10.000.000');
    assert.equal(await total(),'10000000');
    await p.locator('#bp-couple-review').click();
    const summary=await p.locator('#bp-couple-text').inputValue();
    assert.match(summary,/Cicilan utang: Rp\s*2\.000\.000/);
    assert.match(summary,/Zakat & berbagi: Rp\s*500\.000/);
    assert.doesNotMatch(summary,/Fixture Wallet|Fixture Creditor|fixture-salary/);
    if(process.env.RAGAD_PAYDAY_SHOTS) await p.locator('.bp-review-dialog').screenshot({path:path.join(root,'artifacts','payday-summary.png')});
    await p.keyboard.press('Escape');
    assert.deepEqual(await p.evaluate(async()=>{const db=await import('/js/core/db.js');return {items:await db.getAll(),assets:await db.getKV('assets')}}),beforePlanning);
    assert.deepEqual(await p.evaluate(async()=>{const {cleanMeta}=await import('/js/core/sanitize.js');return cleanMeta({budgetDebtPlans:{'2026-12':2000000,'2026-11':-1,'2026-13':12}}).budgetDebtPlans}),{'2026-12':2000000});
    await p.setViewportSize({width:390,height:844});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await p.setViewportSize({width:1440,height:1000});
    await p.locator('#toast').waitFor({state:'hidden'});
    if(process.env.RAGAD_PAYDAY_SHOTS) {
      await p.setViewportSize({width:1440,height:1700});
      await p.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0)});
      await p.screenshot({path:path.join(root,'artifacts','payday-family.png')});
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: empty state, live totals, draft navigation, invalid input, caps, savings, atomic persistence/reload, removal, escaping, monitoring, copy, metadata, 4 responsive/theme combinations.');
  } finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode=1; server.close(); });
