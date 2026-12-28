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
    // Dashboard motion is driven by the same arithmetic, not a synthetic result.
    const chartWidths=()=>p.locator('[data-allocation]').evaluateAll(nodes=>nodes.map(el=>Number(el.getAttribute('width'))));
    assert.deepEqual(await chartWidths(),[300,200,50,100,350]);
    assert.equal(await p.locator('#flow-income').innerText(),'Rp6.000.000');
    assert.equal(await p.locator('#flow-daily').innerText(),'Rp70.000');
    assert.equal(await p.locator('#flow-ring').getAttribute('stroke-dasharray'),'35 100');
    assert.equal(await p.locator('#flow-replay').isVisible(),false);
    assert.match(await p.locator('#allocation-amount').innerText(),/Rp3\.900\.000/);
    await p.locator('[data-salary-preset="4000000"]').click();
    assert.equal(await result(),'Rp3.333 per hari');
    assert.equal(await p.locator('#flow-daily').innerText(),'Rp3.333');
    assert.equal(await p.locator('#flow-left').innerText(),'Sisa Rp100.000');
    assert.equal(await p.locator('[data-salary-preset="4000000"]').getAttribute('aria-pressed'),'true');
    assert(Math.abs((await chartWidths()).reduce((n,w)=>n+w,0)-1000)<0.01);
    await p.locator('[data-salary-preset="10000000"]').click();
    assert.equal(await result(),'Rp203.333 per hari');
    await p.locator('#pay-reset').click();
    assert.equal(await result(),'Rp70.000 per hari');
    assert.deepEqual(await chartWidths(),[300,200,50,100,350]);
    assert.equal(await p.locator('.pay-copy').evaluate(el=>getComputedStyle(el).animationName),'none');
    assert.equal(await p.locator('.lp-film video').evaluate(el=>el.paused),true);
    await p.emulateMedia({reducedMotion:'no-preference'});
    await p.locator('#flow-replay').click();
    assert.match(await p.locator('#flow-motion').getAttribute('class'),/is-playing/);
    assert.equal(await p.locator('.flow-income').evaluate(el=>getComputedStyle(el).animationName),'flow-arrive');
    assert.match(await p.locator('[data-allocation="left"]').evaluate(el=>getComputedStyle(el).transitionProperty),/width/);
    await p.emulateMedia({reducedMotion:'reduce'});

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
    assert.equal(await p.locator('#flow-motion').getAttribute('data-state'),'deficit');
    assert.equal(await p.locator('#flow-daily').innerText(),'Rp0');
    assert.equal(await p.locator('#allocation-figure').getAttribute('data-state'),'deficit');
    assert.equal((await chartWidths())[4],0);
    for (const bad of ['-1000000', '1.25', 'Rp1000', '1,2', '']) {
      await fill(0,bad);
      assert.equal(await result(), '—');
      assert.equal(await p.locator('#pay-0').getAttribute('aria-invalid'), 'true');
      assert.deepEqual(await chartWidths(),[0,0,0,0,0]);
      assert.equal(await p.locator('#flow-motion').getAttribute('data-state'),'invalid');
      assert.equal(await p.locator('#flow-daily').innerText(),'-');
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
    assert.equal(await p.locator('#flow-daily').innerText(),'Rp4,500,000');
    assert.equal(await p.locator('#flow-heading').innerText(),'Your family payday flow');
    assert.match(await p.locator('#pay-heading').innerText(),/How much/);
    assert.match(await p.locator('#allocation-amount').innerText(),/allocated/);
    assert.equal(await p.locator('[data-salary-preset="4000000"]').innerText(),'Rp4m');
    assert.match(await p.locator('#pay-5').locator('..').innerText(),/Debt instalments/);
    assert.equal(await p.locator('#hitung .pay-links a').getAttribute('href'),'./index.html?demo=1#budgets');
    assert.equal(await p.locator('.pay-copy .pay-actions a').first().getAttribute('href'),'./index.html?start=1');
    assert.equal(await p.locator('#fitur [data-tier=basic]').count(),2);
    assert.equal(await p.locator('.premium-tile').count(),2);
    assert.deepEqual(await p.locator('.premium-tile').evaluateAll(cards=>cards.map(c=>c.getAttribute('href'))),['./index.html?demo=1#zakat','./index.html?demo=1#advisor']);
    assert.equal(await p.locator('.upcoming-feature a').getAttribute('href'),'./index.html?demo=1#integrations');
    assert.match(await p.locator('.upcoming-feature').innerText(),/Coming soon.*not active/is);
    assert.equal(await p.locator('.premium-progress').getAttribute('value'),'70');
    assert.equal(await p.locator('[data-coin-pack=hemat] [data-coin-price]').innerText(),'Rp15,000');
    assert.match(await p.locator('.coin-explain').innerText(),/5 starter coins, once per account/);
    assert.match(await p.locator('.premium-tile').nth(1).innerText(),/not a real AI answer/);
    assert.equal(await p.locator('.feature-demo-cta a').innerText(),'Explore all demo menus');
    assert.match(await p.locator('#fitur > p').last().innerText(),/Paid features are shown as previews/);
    for (const width of [320,390,768,1280,1440]) {
      await p.setViewportSize({width,height:840});
      await p.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
      await p.waitForFunction(()=>document.documentElement.scrollWidth <= innerWidth+1,null,{timeout:3000});
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1), 'page overflow at '+width);
      assert(await p.locator('#hitung').evaluate(el=>el.scrollWidth<=el.clientWidth+1), 'simulator overflow at '+width);
      assert(await p.locator('#flow-motion').evaluate(el=>el.scrollWidth<=el.clientWidth+1), 'motion graphic overflow at '+width);
      assert(await p.locator('.premium-showcase').evaluate(el=>el.scrollWidth<=el.clientWidth+1), 'premium showcase overflow at '+width);
      const rhythm = await p.evaluate(()=>{const guide=document.getElementById('panduan'), demo=document.getElementById('demo'), feature=document.getElementById('fitur'), footer=document.querySelector('.lp-start'), header=document.querySelector('.lp-header-inner'); return {guideGap:demo.getBoundingClientRect().top-guide.getBoundingClientRect().bottom, featureGuideGap:guide.getBoundingClientRect().top-feature.getBoundingClientRect().bottom, footerGap:document.querySelector('.site-footer').getBoundingClientRect().top-footer.getBoundingClientRect().bottom, aligned:Math.abs(guide.getBoundingClientRect().left-demo.querySelector('.lp-wrap').getBoundingClientRect().left)<1, header:getComputedStyle(header).backgroundColor};});
      assert(rhythm.guideGap>=40, 'breathing room after guide at '+width);
      assert(rhythm.footerGap>=40, 'breathing room before footer at '+width);
      assert(rhythm.aligned, 'consistent gutters at '+width);
      assert.equal(rhythm.header,'rgb(255, 255, 255)');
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
