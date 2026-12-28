// Verify the public onboarding simulator without an account, real data or external services.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const { preview } = require('./preview.cjs');
const server = http.createServer(preview);

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ channel: process.env.MVP_BROWSER || 'chrome' });
  try {
    const ctx = await browser.newContext({ viewport: {width: 1280, height: 800}, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const unexpected = [], errors = [];
    await ctx.route('**/*', route => {
      const req = route.request();
      if (new URL(req.url()).origin === origin && ['GET', 'HEAD'].includes(req.method())) return route.continue();
      unexpected.push(req.method() + ' ' + req.url());
      return route.abort();
    });
    const p = await ctx.newPage();
    p.on('pageerror', error => errors.push(error.message));
    await p.goto(origin + '/landing.html');
    await p.waitForFunction(() => document.querySelector('#pay-result').dataset.state === 'ok');
    const fill = (i, value) => p.locator('#pay-' + i).fill(String(value));
    const result = () => p.locator('#per-day').innerText();
    assert.equal(await result(), 'Rp70.000 per hari');
    assert.match(await p.locator('#left-summary').innerText(), /Rp2\.100\.000/);
    const snapshot = () => p.evaluate(() => JSON.stringify({local: {...localStorage},session: {...sessionStorage}}));
    const storageBefore = await snapshot();
    await fill(0, 10000000);
    await fill(1, 21);
    await fill(2, 2000000);
    await fill(3, 1000000);
    await fill(4, 500000);
    await fill(5, 2000000);
    assert.equal(await result(), 'Rp214.285 per hari');
    await p.locator('[data-field="5"]').click();
    assert.equal(await result(), 'Rp309.523 per hari');
    assert.match(await p.locator('#pay-warning').innerText(), /kewajiban/);
    await fill(5, 2000000);
    assert.equal(await result(), 'Rp214.285 per hari');
    assert.equal(await p.locator('#pay-warning').isVisible(),false);
    await fill(0, 4000000);
    assert.equal(await p.locator('#pay-result').getAttribute('data-state'), 'deficit');
    assert.equal(await result(), 'Kurang Rp1.500.000');
    assert.equal(await p.locator('#daily-value').innerText(),'Rp0');
    for (const bad of ['-1000000', '1.25', 'Rp1000', '1,2', '']) {
      await fill(0,bad);
      assert.equal(await result(), '—');
      assert.equal(await p.locator('#pay-0').getAttribute('aria-invalid'), 'true');
    }
    await fill(0, '10.000.000');
    for (const bad of ['0','32','']) {
      await fill(1,bad);
      assert.equal(await result(),'—');
      assert.equal(await p.locator('#pay-1').getAttribute('aria-invalid'),'true');
    }
    await fill(1, '01');
    assert.equal(await result(),'Rp4.500.000 per hari');
    assert.equal(await snapshot(),storageBefore, 'simulator must not save the input data');
    await p.locator('#site-language').click();
    assert.equal(await result(),'Rp4,500,000 per day');
    assert.match(await p.locator('#pay-heading').innerText(),/How much/);
    assert.match(await p.locator('#pay-5').locator('..').innerText(),/Debt instalments/);
    assert.equal(await p.locator('#hitung .pay-links a').getAttribute('href'),'./index.html?demo=1#budgets');
    assert.equal(await p.locator('.pay-copy .pay-actions a').first().getAttribute('href'),'./index.html?start=1');
    for (const width of [320,390,768,1280,1440]) {
      await p.setViewportSize({width,height:840});
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1), 'page overflow at '+width);
      assert(await p.locator('#hitung').evaluate(el=>el.scrollWidth<=el.clientWidth+1), 'simulator overflow at '+width);
    }
    await p.reload();
    await p.waitForFunction(() => document.querySelector('#pay-result').dataset.state === 'ok');
    assert.equal(await result(),'Rp70,000 per day');
    await fill(0,'0');
    await p.locator('#pay-reset').click();
    assert.equal(await result(),'Rp70,000 per day');
    await p.locator('#site-language').click();
    assert.equal(await result(),'Rp70.000 per hari');
    assert.deepEqual(unexpected, [], 'unexpected network activity');
    assert.deepEqual(errors, [], 'page errors');
    console.log('Landing salary simulator passed: live arithmetic, deficit/invalid, bilingual, responsive, private and reset.');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode=1; });
