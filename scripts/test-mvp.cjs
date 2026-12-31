// Temporary loopback server for exercising a real service worker without Firebase.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const types = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
  png: 'image/png',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
};
// Simulate a real unavailable server as well as CDP offline. Some Chromium
// builds do not propagate setOffline() to service-worker network requests.
let offlineServer = false;
const server = http.createServer((req, res) => {
  if (offlineServer) { req.socket.destroy(); return; }
  const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (
    !/^(?:[\w-]+\.(?:html|js|webmanifest)|version\.json|data\/gold\.json|(?:js|css|assets)\/[\w./-]+)$/.test(
      file,
    ) ||
    !fs.existsSync(file) ||
    !fs.statSync(file).isFile()
  ) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader('Content-Type', types[path.extname(file).slice(1)] || 'application/octet-stream');
  if (file === 'js/config/firebase-config.js') return res.end('export const firebaseConfig=null,vapidKey=""');
  if (file === 'data/gold.json')
    return res.end(
      JSON.stringify({
        spot: {
          date: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
          perGram: 2000000,
          source: 'gold-api.com',
        },
      }),
    );
  res.end(fs.readFileSync(file));
});
async function run() {
  const browser = await chromium.launchPersistentContext('', { channel:process.env.MVP_BROWSER || 'chrome', args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'], viewport:{width:390,height:844}, timezoneId:'Asia/Jakarta' });
  try {
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const p = await browser.newPage();
    p.setDefaultTimeout(10000);
    p.setDefaultNavigationTimeout(60000);
    const errors = [];
    p.on('pageerror', (e) => {
      errors.push(e);
      console.log(e.message);
    });
    p.on('response', (res) => {
      if (res.status() >= 400) console.log(res.status(), res.url());
    });
    const click = (s) => p.locator(s).first().click(),
      fill = (s, v) => p.locator(s).fill(String(v));
    const snap = async (name) => {
      if (process.env.MVP_SHOTS)
        await p.screenshot({ path: path.join(process.env.MVP_SHOTS, name + '.png') });
    };
    await p.goto(origin);
    await click('#wl-skip');
    await p.waitForFunction(() => !!app.state.gold?.perGram);
    await snap('start');
    assert.equal(await p.evaluate(() => app.state.startedFree),true);
    if (await p.isVisible('.starter > button')) await click('.starter > button');
    await fill('#first-limit','450.000');
    assert.match(await p.innerText('.starter output'), /hari/);
    await click('.starter form button[type="submit"]');
    await fill('#plan-amount','150000');
    assert.match(await p.innerText('.purchase-plan output'), /300[.,]000/);
    assert.equal(await p.evaluate(() => app.state.items.length),0);
    await click('.purchase-plan button[type="submit"]');
    assert.equal((await p.inputValue('#tamount')).replace(/\D/g,''),'150000');
    await p.keyboard.press('Escape');
    await p.waitForSelector('#txf',{state:'hidden'});
    assert.equal(await p.evaluate(() => app.state.items.length),0);
    await click('#hide-btn');
    assert.equal(await p.locator('#plan-amount').count(),0);
    // Exercise existing offline ZIS/haul records on a synthetic grandfathered ledger.
    await p.evaluate(async()=>{await app.db.setKV('startedFree',false);app.state.startedFree=false;app.render();});
    await click('#income-now');
    await fill('#tamount', 200000000);
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).opacity), '0');
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')));
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).opacity), '1');
    assert.equal((await p.inputValue('#tamount')).replace(/\D/g,''),'200000000');
    assert(await p.evaluate(async () => {
      const {csvSafe} = await import('./js/core/sanitize.js');
      return ['  =1','\n+1','＠abc','\ttext'].every(v=>csvSafe(v)==="'"+v) && csvSafe('Kopi')==='Kopi';
    }));
    await click('#txf [type=submit]');
    await p.waitForSelector('#later');
    await click('#show-impact');
    assert.match(await p.innerText('#show-impact'), /%/);
    await snap('impact');
    await click('[data-give=infak]');
    await fill('#tamount', 10000);
    await fill('#zis-to', 'Masjid');
    await click('#txf [type=submit]');
    await p.waitForSelector('#txf', { state: 'hidden' });
    assert.equal(await p.evaluate(() => app.state.items.find((t) => t.zis)?.zis), 'infak');
    await snap('home');
    assert.equal(await p.locator('.balance-head .balance-trend').count(), 0);
    await click('#hide-btn');
    if(await p.locator('#home-more-info').count()&&!(await p.locator('#home-more-info').evaluate(e=>e.open)))await p.locator('#home-more-info>summary').click();
    await p.waitForSelector('.balance-head .balance-trend');
    await snap('personal-trend');
    await click('#hide-btn');
    assert.equal(await p.locator('.balance-head .balance-trend').count(), 0);
    await p.waitForSelector('#home-more-info,.family-snapshot');
    if(await p.locator('#home-more-info').count()&&!(await p.locator('#home-more-info').evaluate(e=>e.open)))await p.locator('#home-more-info>summary').click();
    await p.waitForSelector('.family-snapshot');
    assert.equal(await p.locator('#week-review').count(),1);
    assert.equal(await p.evaluate(async () => {
      const { insertFirstBudget } = await import('./js/core/db.js');
      const { today } = await import('./js/core/format.js');
      const month = today().slice(0,7);
      try { await insertFirstBudget(month,{Kebutuhan:1}); return false; }
      catch { return Object.values((await app.db.getKV('mbudgets'))[month])[0] === 450000; }
    }),true);
    await click('#home-zakat');
    await p.waitForSelector('#period');
    await snap('haul');
    assert(
      await p
        .locator('.mal')
        .innerText()
        .then((t) => t.includes('354 hari')),
    );
    await p.evaluate(() => (document.querySelector('#tracker').parentElement.open = true));
    await fill('#price', 2100000);
    await p.selectOption('#month', '09');
    await fill('#suggest', 5000);
    await click('#tracker button');
    await p.waitForFunction(() => app.state.zakat.tanggalZakatTahunan === '09-01');
    await click('[data-charity=mal]');
    await fill('#tamount', 1000);
    await fill('#zis-to', 'Penerima');
    await click('#txf [type=submit]');
    assert.match(await p.innerText('#terr'), /asnaf/);
    await p.selectOption('#zis-asnaf', 'Fakir');
    await click('#txf [type=submit]');
    await p.waitForFunction(() => app.state.items.length === 3);
    assert(await p.evaluate(async () => {
      const { observe } = await import('./js/features/zakat.js');
      return observe() === undefined;
    }), 'Unchanged snapshot must not schedule a cloud write');
    await click('#add-gold');
    await fill('#aname', 'Emas uji');
    await fill('#agram', '10');
    await p.selectOption('#akarat', '14');
    await click('#asf [type=submit]');
    await p.waitForFunction(() => app.state.assets.length === 1);
    assert.equal(await p.evaluate(() => app.state.assets[0].karat), 14);
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    const cdp = await p.context().newCDPSession(p);
    const manifest = await cdp.send('Page.getAppManifest');
    assert.equal(manifest.errors.filter(e=>e.critical).length,0);
    assert.equal(JSON.parse(manifest.data).display,'standalone');
    const install = await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(install.installabilityErrors,[]);
    console.log('Browser manifest and installability checks OK');
    offlineServer = true;
    await p.context().setOffline(true);
    for (const path of ['/landing','/paket','/privasi']) {
      const response = await p.evaluate(async path => {
        const r = await fetch(path);
        return r.ok && (await r.text()).includes('<title>');
      }, path);
      assert(response, 'offline '+path);
    }
    await p.reload();
    await p.waitForSelector('#period');
    assert.equal(await p.evaluate(() => app.state.items.length), 3);
    await click('[data-charity=sedekah]');
    await fill('#tamount', 8000);
    await fill('#zis-to', 'Tetangga');
    await click('#txf [type=submit]');
    await p.waitForFunction(() => app.state.items.length === 4);
    await p.reload();
    await p.waitForSelector('#period');
    assert.equal(await p.evaluate(() => app.state.items.filter((t) => t.zis).length), 3);
    assert.equal(await p.evaluate(() => app.state.zakat.snapshots.length), 1);
    await p.selectOption('#period', { label: 'Tahun ini' });
    offlineServer = false;
    await p.context().setOffline(false);
    await p.evaluate(() => (document.querySelector('#tracker').parentElement.open = true));
    const start = await p.evaluate(async () => {
      const { addDays } = await import('./js/features/haul.js');
      return addDays((await import('./js/core/format.js')).today(), -354);
    });
    await fill('#start', start);
    await click('#tracker button');
    await p.waitForSelector('#confirm-haul', { state: 'attached' });
    assert.match(await p.innerText('.mal'), /Estimasi ditahan/);
    await p.evaluate(() => (document.querySelector('#confirm-haul').parentElement.open = true));
    await fill('#past-wealth', 200000000);
    await fill('#past-price', 2000000);
    await p.check('#confirm-haul input[type=checkbox]');
    await click('#confirm-haul button');
    await p.waitForFunction(() => document.querySelector('.mal').textContent.includes('Estimasi zakat'));
    const [download] = await Promise.all([p.waitForEvent('download'), click('#dates')]);
    const calendar = fs.readFileSync(await download.path(), 'utf8');
    assert(calendar.includes('BEGIN:VALARM') && !calendar.includes('200000000'));
    await p.goto(origin + '/privasi.html');
    await p.waitForSelector('main.legal');
    await p.goto(origin + '/landing.html');
    await p.waitForSelector('.lp-film video');
    await p.waitForSelector('#demo', {state:'attached'});
    await snap('landing');
    offlineServer = true;
    await p.context().setOffline(true);
    await p.reload();
    await click('#support-open');
    const chat = p.locator('#ragad-support');
    await chat.locator('input').fill('bagaimana cara membuat anggaran');
    await chat.locator('input').press('Enter');
    assert.match(await chat.locator('.support-feed').innerText(),/alokasi bulan/);
    await chat.locator('input').fill('OTP 123456');
    await chat.locator('input').press('Enter');
    assert.doesNotMatch(await chat.innerText(),/123456/);
    assert.equal(await chat.locator('.support-contact a').getAttribute('href'),'mailto:csragad@gmail.com?subject=Ragad%20%7C%20Support');
    assert(await chat.evaluate(el => el.scrollWidth<=el.clientWidth+1));
    await snap('support');
    await p.keyboard.press('Escape');
    await click('#support-open');
    assert.equal(await chat.locator('.support-mine').count(),0);
    await chat.locator('header button').click();
    offlineServer = false;
    await p.context().setOffline(false);
    // The landing calculator is usable without an account; the allocation journey
    // below it reflects the same live estimate.
    assert.equal(await p.innerText('#per-day'),'Rp70.000 per hari');
    assert.equal(await p.innerText('#daily-value'),'Rp70.000');
    await click('[data-field="4"]');
    assert.equal(await p.innerText('#daily-value'),'Rp80.000');
    assert(await p.locator('#pay-warning').isVisible());
    await fill('#pay-4',300000);
    assert.equal(await p.innerText('#daily-value'),'Rp70.000');
    assert.equal(await p.locator('#pay-warning').isVisible(),false);
    await fill('#pay-5',900000);
    assert.equal(await p.innerText('#per-day'),'Rp60.000 per hari');
    await fill('#pay-5',600000);
    await fill('#pay-0',3000000);
    assert.match(await p.innerText('#per-day'),/Kurang Rp900.000/);
    assert.equal(await p.innerText('#daily-value'),'Rp0');
    await fill('#pay-0',6000000);
    await p.fill('#pay-1','');
    assert.equal(await p.innerText('#daily-value'),'—');
    assert.equal(await p.locator('#pay-1').getAttribute('aria-invalid'),'true');
    await click('#pay-reset');
    await click('#site-language');
    assert.equal(await p.innerText('#per-day'),'Rp70,000 per day');
    assert.equal(await p.innerText('#daily-value'),'Rp70,000');
    await click('#support-open');
    await chat.locator('.support-topics button').last().click();
    assert.match(await chat.innerText(), /Sales are closed/);
    await p.keyboard.press('Escape');
    await click('#site-language');
    assert.equal(await p.locator('.pay-grid a').count(),6);
    for (const width of [360, 390, 768, 1280]) {
      await p.setViewportSize({ width, height: 840 });
      for (const route of ['home', 'zakat', 'tx', 'settings', 'reports', 'budgets', 'assets', 'data']) {
        await p.goto(origin + '/#' + route);
        await p.waitForFunction((r) => document.documentElement.dataset.route === r, route);
        if (width===1280 && ['home','zakat'].includes(route)) await snap(route+'-desktop');
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert(overflow <= 1, route + ' overflow ' + overflow + ' at ' + width);
      }
    }
    await p.setViewportSize({width:390,height:844});
    await p.goto(origin + '/index.html#settings');
    const appearance = p.locator('details').filter({has:p.locator('#palette')}).first();
    await appearance.locator('summary').click();
    await click('#palette [data-v=burgundy]');
    await click('#typeface [data-v=native]');
    await click('#stheme [data-v=dark]');
    await snap('burgundy-dark');
    await p.reload();
    await p.waitForSelector('html[data-palette=burgundy][data-typeface=native][data-night]', {state:'attached'});
    await appearance.locator('summary').click();
    await click('#stheme [data-v=light]');
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await snap('burgundy');
    // Restore the original fixture tier before testing conversion from demo to personal Free.
    await p.evaluate(async()=>{await app.db.setKV('startedFree',true);app.state.startedFree=true;});
    await p.goto(origin + '/index.html?demo=1#home');
    await p.waitForSelector('#try-income');
    const count = () => p.evaluate(() => app.state.items.length);
    const seeded = await count();
    assert(seeded > 4);
    await click('.purchase-plan summary');
    await p.fill('#plan-amount','-50');
    assert(await p.isDisabled('.purchase-plan button[type="submit"]'));
    await p.fill('#plan-amount','999.999.999');
    assert.match(await p.innerText('.purchase-plan output'),/terlampaui|over/i);
    await p.fill('#plan-amount','50.000');
    assert.equal(await count(),seeded);
    const item = await p.innerText('.purchase-plan option:checked');
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await click('.purchase-plan button[type="submit"]');
    const chosen = p.locator('#txf [data-pair][aria-pressed=true]').first();
    assert.equal(await chosen.getAttribute('title'), item.split(' / ')[0]);
    assert.equal((await p.inputValue('#tamount')).replace(/\D/g,''),'50000');
    await p.keyboard.press('Escape');
    assert.equal(await count(),seeded);
    await p.goto(origin + '/index.html?demo=1#budgets');
    await p.setViewportSize({width:1280,height:800});
    await click('#nav .rag-profile');
    await click('[data-action=plans]');
    await p.waitForSelector('.compare-grid');
    await click('[data-action=back]');
    await click('[data-action=theme]');
    assert.equal(await p.getAttribute('html','data-theme'),'dark');
    await click('#nav .rag-profile');
    await click('[data-action=theme]');
    await p.setViewportSize({width:390,height:844});
    await click('#menu-btn');
    await click('#drawer .rag-profile');
    await p.keyboard.press('Escape');
    await p.waitForSelector('#bp-edit-saved');
    await click('#bp-edit-saved');
    await p.waitForSelector('#bp-add');
    await click('#bp-review');
    await click('[data-plan=alerts]');
    await p.waitForSelector('[data-panel=alerts]');
    assert.equal(await p.locator('.budget-register').isVisible(),false);
    await click('[data-plan=gaps]');
    await p.waitForSelector('[data-panel=gaps]');
    await click('[data-plan=all]');
    await click('#bedit');
    await p.waitForSelector('#bbf');
    const visibleGroup = p.locator('#bbf .bulk-g:not([hidden])');
    assert.equal(await visibleGroup.count(),1);
    await visibleGroup.locator('[data-k]').first().fill('123000');
    await p.selectOption('#budget-group','1');
    await p.selectOption('#budget-group','0');
    assert.equal((await visibleGroup.locator('[data-k]').first().inputValue()).replace(/\D/g,''),'123000');
    await visibleGroup.locator('.cap-options').evaluate(el=>el.open=true);
    await visibleGroup.locator('[data-cap]').fill('100');
    await p.selectOption('#budget-group','1');
    await click('#bbf [type=submit]');
    assert.equal(await p.inputValue('#budget-group'),'0');
    assert(await visibleGroup.locator('[data-cap]').isVisible());
    await p.keyboard.press('Escape');
    await p.goto(origin + '/index.html?demo=1#reports');
    for (const key of ['expense','income']) {
      await click('[data-flow='+key+']');
      await p.waitForSelector('.flow-detail .tx');
      await click('#close-flow');
    }
    await p.goto(origin + '/index.html?demo=1#home');
    await p.waitForSelector('#home-more-info,.family-snapshot');
    if(await p.locator('#home-more-info').count()&&!(await p.locator('#home-more-info').evaluate(e=>e.open)))await p.locator('#home-more-info>summary').click();
    await p.waitForSelector('.family-snapshot');
    assert.equal(await p.locator('.family-snapshot a').count(),3);
    await p.goto(origin + '/index.html?demo=1#zakat');
    await p.waitForSelector('.haul-steps');
    assert.equal(await p.locator('.haul-steps li').count(),3);
    await click('#edit-annual');
    assert(await p.isVisible('#month'));
    await p.goto(origin + '/index.html?demo=1#reports');
    await click('.report-switch button:last-child');
    await p.waitForSelector('#save-good:disabled');
    assert(!await p.isVisible('#export-btn'));
    assert.equal(await p.locator('.giving-row').count(),4);
    assert(!await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1));
    assert(await p.locator('#save-good').isDisabled());
    assert(await p.locator('#share-good').isHidden());
    assert.match(await p.locator('.share-good [role=status]').innerText(),/terkunci di demo|locked in demo/);
    await click('.report-switch button:first-child');
    assert(await p.isVisible('#export-btn'));
    await p.goto(origin + '/index.html?demo=1#home');
    await click('#try-income');
    await click('#txf [type=submit]');
    await p.waitForFunction(n => app.state.items.length === n+1, seeded);
    await p.goto(origin + '/index.html?demo=1#summary');
    await p.reload();
    await p.waitForSelector('.wallet-select');
    assert.equal(await count(),seeded+1);
    for(const i of [0,1]) await click('.wallet-select[data-index="'+i+'"]');
    assert.equal(await p.locator('.wallet-select[aria-pressed=true]').count(),2);
    await click('[data-kind=income]');
    await click('[data-day$="-01"]');
    await p.waitForSelector('#day-add');
    for(const width of [360,768,1366]){
      await p.setViewportSize({width,height:840});
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'summary '+width);
    }
    p.once('dialog', d=>d.accept());
    await click('#restart-demo');
    await p.waitForSelector('#try-income');
    assert.equal(await count(),seeded);
    await click('.demo-bar .demo-start');
    await p.waitForSelector('#wl-skip');
    assert(await p.locator('.app').evaluate(el => el.inert));
    assert(!new URL(p.url()).searchParams.has('start'));
    await click('#wl-skip');
    assert(!await p.locator('.app').evaluate(el => el.inert));
    await p.waitForFunction(()=>window.app?.state.items.length===4);
    assert.equal(await p.evaluate(() => app.state.startedFree), true);
    await p.evaluate(()=>localStorage.setItem('lang','en'));
    await p.setViewportSize({width:360,height:800});
    await p.goto(origin + '/index.html?demo=1#summary',{waitUntil:'domcontentloaded'});
    await p.waitForSelector('#summary-period');
    for (const route of ['summary','budgets','tx','reports','calendar']) {
      await p.evaluate(route => location.hash=route,route);
      if(route==='calendar'){
        await p.waitForSelector('#agenda-view');
        assert.equal(await p.locator('#agenda-view [data-mode=list]').getAttribute('aria-pressed'),'true');
        await click('#agenda-view [data-mode=month]');
      }
      await p.waitForSelector('html[data-route="'+route+'"] .pb-now');
      const filter = p.locator('.pbar select');
      const previous = await filter.locator('option:checked').getAttribute('value');
      await click('[data-pb=prev]');
      await filter.selectOption(previous);
      assert.equal(await filter.inputValue(), previous);
      await click('[data-pb=now]');
      assert.equal(await p.getAttribute('.pb-now','aria-pressed'),'true');
      assert.equal(await p.innerText('.pb-now'),'This month');
      const expected = await p.evaluate(() => new Date().toLocaleDateString('en-GB', {month:'long', year:'numeric'}));
      assert.equal(await p.innerText('.pb-label'), expected);
      assert.equal(await filter.locator('option:checked').innerText(), expected);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    await p.evaluate(()=>location.hash='zakat');
    await p.waitForSelector('#period');
    assert.equal(await p.textContent('#period option:first-child'),'This month');
    assert.doesNotMatch(await p.innerText('#page'),/bulan ini|tahun ini|menuju haul/i);
    assert.equal(errors.length, 0);
    console.log('Mobile transactions, ZIS, haul, gold, SW offline restore/save and 32 layout checks OK');
  } finally {
    await browser.close();
    server.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
