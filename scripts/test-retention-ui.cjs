const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { preview } = require('./preview.cjs');
const before = process.argv.includes('--before'), dir = process.env.RETENTION_SHOTS;
const server = http.createServer(preview);
(async () => {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = 'http://127.0.0.1:'+server.address().port;
  const browser = await chromium.launch({channel:process.env.MVP_BROWSER || 'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const errors=[];
  try {
    for (const width of [390,1440]) for (const language of ['id','en']) {
      const ctx=await browser.newContext({viewport:{width,height:900},colorScheme:'light',reducedMotion:'reduce',timezoneId:'Asia/Jakarta',serviceWorkers:'block'});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
      await ctx.addInitScript(({language,version})=>{localStorage.setItem('lang',language);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{language,version:require('../version.json').version});
      const p=await ctx.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
      await p.clock.setFixedTime(new Date('2026-12-29T10:00:00+07:00'));
      const shot=async name=>{if(dir){fs.mkdirSync(dir,{recursive:true});await p.screenshot({path:path.join(dir,(before?'before':'after')+'-'+name+'-'+language+'-'+width+'.png'),fullPage:true,animations:'disabled'});}};
      const noOverflow=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');
      await p.goto(origin+'/index.html?demo=1#home');
      await p.locator('#week-review-open').click();
      await p.locator('#week-review[open]').waitFor();
      await noOverflow();await shot('review');
      if(!before){
        assert.match(await p.locator('.hb-title').textContent(),language==='en'?/recorded/i:/tercatat/);
        assert.equal(await p.locator('.hb-day').count(),7);
        assert.equal(await p.locator('.hb-best,.flame').count(),0,'no streak pressure');
        assert(await p.locator('.week-actions .week-action').count()>0,'actionable next steps');
        assert(await p.locator('.week-action-cta').count()>0,'explicit CTA');
        await p.locator('#hide-btn').click();if(!(await p.locator('#week-review').evaluate(e=>e.open)))await p.locator('#week-review summary').click();
        assert.equal(await p.locator('.week-actions,.week-largest,.week-bar,.week-comparison,.week-progress').count(),0,'hidden details');
      }
      await p.goto(origin+'/index.html#settings');
      const skip=p.locator('#wl-skip');if(await skip.isVisible())await skip.click();
      await p.locator('#settings-telegram').waitFor({state:'attached'});
      await p.locator('#settings-telegram').evaluate(e=>e.closest('details').open=true);
      if(!before){
        await p.evaluate(()=>{app.state.deferredInstall=null;});
        // Wait for the initial account/settings render to settle, then open the app panel using its own summary.
        await p.waitForTimeout(300);
        const appPanel=p.locator('.settings-panel').filter({has:p.locator('#settings-telegram')});
        if(!(await appPanel.evaluate(e=>e.open))) await appPanel.locator(':scope > summary').click();
        await p.locator('#install-help > summary').waitFor({state:'visible'});
        if(await p.locator('#install').isVisible()) await p.locator('#install').click(); else await p.locator('#install-help > summary').click();
        await p.locator('#install-help[open]').waitFor();
        assert.match(await p.locator('#install-help').innerText(),/Safari/);
        assert.match(await p.locator('#install-help').innerText(),/Chrome/);
        assert.equal(await p.locator('#product-roadmap').getAttribute('href'),'privasi.html#roadmap');
        await p.locator('#release-history').click();
        await p.locator('.release-notes[open]').waitFor();
        assert.equal(await p.locator('.release-notes .release-body > details').count(),4,'latest five includes current');
        await p.locator('.release-notes footer button').click();
      }
      await noOverflow();await shot('settings');
      await p.goto(origin+'/privasi.html#roadmap');
      if(!before){await p.locator('#roadmap').waitFor();assert.match(await p.locator('#roadmap').innerText(),/Telegram/);assert.match(await p.locator('#roadmap').innerText(),/Not public/);}
      await noOverflow();await shot('roadmap');
      await ctx.close();
    }
    assert.deepEqual(errors,[]);
    console.log((before?'Before screenshots captured':'PASS weekly retention, privacy, install guidance, public roadmap and five releases at 390/1440 ID/EN'));
  } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
