const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  const browser = await chromium.launch({channel:process.env.MVP_BROWSER || 'chrome'});
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    page.setDefaultTimeout(10000);
    const origin = 'https://ragad.invalid';
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url = new URL(route.request().url());
      const path = url.pathname.slice(1);
      if (url.origin !== origin || !/^(landing\.html|paket\.html|(?:assets|js|css)\/[\w./-]+)$/.test(path))
        return route.abort();
      return route.fulfill({path});
    });
    for (const path of ['landing.html','paket.html']) {
      await page.goto(origin+'/'+path);
      await page.waitForSelector('#support-open');
      const requests = [];
      const record = r=>requests.push(r.method());
      page.on('request',record);
      for (const width of [320,390,1280]) {
        await page.setViewportSize({width,height:width===320?568:800});
        await page.click('#support-open');
        const chat = page.locator('#ragad-support');
        await chat.locator('input').fill('apa bedanya basic dan premium');
        await chat.locator('input').press('Enter');
        assert.match(await chat.innerText(),/Basic/);
        assert(await chat.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        await chat.locator('input').fill('<b>unknown</b>');
        await chat.locator('input').press('Enter');
        assert.equal(await chat.locator('.support-feed b').count(),0);
        await page.keyboard.press('Escape');
        await page.waitForFunction(()=>!document.querySelector('#ragad-support').childElementCount);
      }
      page.off('request',record);
      assert.deepEqual(requests,[]);
    }
    assert.deepEqual(errors,[]);
    console.log('Support on two pages, three widths, no requests during chat OK');
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1});
