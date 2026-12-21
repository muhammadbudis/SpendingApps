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
const server = http.createServer((req, res) => {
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
  const browser = await chromium.launchPersistentContext('', { channel:'chrome', viewport:{width:390,height:844}, timezoneId:'Asia/Jakarta' });
  try {
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const p = await browser.newPage();
    p.setDefaultTimeout(5500);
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
    await click('#income-now');
    await fill('#tamount', 200000000);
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
    console.log('Chrome manifest and installability checks OK');
    await p.context().setOffline(true);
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
    await p.goto(origin + '/index.html?demo=1#home');
    await p.waitForSelector('#try-income');
    const count = () => p.evaluate(() => app.state.items.length);
    const seeded = await count();
    assert(seeded > 4);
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
    await p.waitForFunction(()=>window.app?.state.items.length===4);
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
