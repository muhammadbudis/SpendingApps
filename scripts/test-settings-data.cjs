const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { preview } = require('./preview.cjs');

const before = process.argv.includes('--before');
const shotDir = process.env.SETTINGS_SHOTS;
const server = http.createServer(preview);

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const errors = [];
  const screenshots = async (p, name) => {
    if (shotDir) { fs.mkdirSync(shotDir, {recursive:true}); await p.screenshot({path:path.join(shotDir, (before?'before':'after')+'-'+name+'.png'), fullPage:true, animations:'disabled'}); }
  };
  async function create(width, locale, demo) {
    const ctx = await browser.newContext({viewport:{width,height:900}, colorScheme:'light', reducedMotion:'reduce', timezoneId:'Asia/Jakarta', serviceWorkers:'block'});
    await ctx.route('**/*', route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
    await ctx.addInitScript(lang=>localStorage.setItem('lang',lang),locale);
    const p = await ctx.newPage(); p.setDefaultTimeout(10000);
    p.on('pageerror', error=>errors.push(error.message));
    await p.goto(origin+'/index.html'+(demo?'?demo=1':'')+'#settings');
    // A fresh local context must show the welcome screen after async initialization.
    // The static #page skeleton is present before that screen is ready.
    if (!demo) {
      const skip=p.locator('#wl-skip');
      await skip.waitFor({state:'visible'});
      await skip.click();
      await p.waitForFunction(()=>!document.querySelector('.app')?.inert && !!document.querySelector('#settings-telegram'));
    } else await p.locator('#demo-settings-telegram').waitFor({state:'visible'});
    return {ctx,p};
  }
  const go = async (p, route, selector) => {
    await p.evaluate(r=>location.hash='#'+r,route);
    await p.waitForFunction(({route,selector})=>document.documentElement.dataset.route===route && !!document.querySelector(selector),{route,selector});
    await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), route+' horizontal overflow');
  };
  try {
    for (const width of [390,1440]) for (const locale of ['id','en']) for (const demo of [false,true]) {
      const {ctx,p}=await create(width,locale,demo);
      const suffix=(demo?'demo':'local')+'-'+locale+'-'+width;
      if (!demo) await p.locator('#settings-telegram').waitFor({state:'attached'});
      if (!before) {
        if (!demo) {
          assert.equal(await p.locator('.settings-section-label').count(),4);
          assert.match(await p.locator('#settings-telegram').textContent(),locale==='id'?/Segera hadir/:/Coming soon/);
          assert.doesNotMatch(await p.locator('#settings-telegram').textContent(),/Premium/);
        } else {
          assert.match(await p.locator('#demo-settings-telegram').innerText(),locale==='id'?/Segera hadir/:/Coming soon/);
        }
      }
      await screenshots(p,'settings-'+suffix);
      if (!demo) {
        await p.locator('#settings-telegram').evaluate(el=>el.closest('details').open=true);
        await screenshots(p,'settings-app-'+suffix);
      }
      await go(p,'categories','#category-search');
      if (!before) {
        await p.fill('#category-search','zzzznotexisting');
        assert(await p.locator('#cat-search-empty').isVisible());
        assert.match(await p.locator('#cat-search-empty').innerText(),locale==='id'?/Tidak ada hasil/:/No results/);
        await p.fill('#category-search','');
      }
      await screenshots(p,'categories-'+suffix);
      await go(p,'data','#restore');
      if (demo) {
        for (const selector of ['#file','#restore','#backup','#csv','#wipe']) assert(await p.locator(selector).isDisabled(),selector+' disabled in demo');
      }
      await p.locator('#wipe').evaluate(el=>el.closest('details').open=true);
      await screenshots(p,'data-'+suffix);
      if (!before && !demo) {
        await p.locator('#imode [data-v=replace]').click();
        assert(await p.locator('#import-replace-warning').isVisible());
        await p.locator('#imode [data-v=merge]').click();
        assert(!(await p.locator('#import-replace-warning').isVisible()));
        assert.equal(await p.locator('#drop').getAttribute('tabindex'),'0');
      }
      await ctx.close();
    }
    if (!before) {
      const {ctx,p}=await create(390,'id',false);
      await go(p,'data','#restore');
      const fixture=fs.readFileSync(path.join(__dirname,'fixture-v3.json'));
      const replacement = JSON.stringify({app:'catatan-belanja',version:3,transactions:[{id:'fake-replacement',type:'expense',date:'2026-12-01',amount:7000,category:'Kebutuhan',subcategory:'Belanja',wallet:'Tunai',createdAt:123456}]});
      const ledger=()=>p.evaluate(async()=>await app.db.getAll());
      const upload=async(selector,name,buffer,accept=false)=>{
        const dialog=p.waitForEvent('dialog');
        const pending=p.locator(selector).setInputFiles({name,mimeType: name.endsWith('.csv')?'text/csv':'application/json',buffer});
        const d=await dialog; assert.equal(d.type(),'confirm'); await (accept?d.accept():d.dismiss()); await pending;
        await p.waitForTimeout(600);
      };
      await upload('#restore','synthetic.json',fixture,true);
      await p.waitForFunction(()=>app.state.items.length===2);
      const original=await ledger();
      await upload('#restore','replacement.json',Buffer.from(replacement));
      assert.deepEqual(await ledger(),original,'restore dismissal retains ledger');
      await p.locator('#imode [data-v=replace]').click();
      await upload('#file','test.csv',Buffer.from('Tanggal,Tipe,Jumlah\n2026-12-01,Pengeluaran,1000\n'));
      assert.deepEqual(await ledger(),original,'replace import dismissal retains ledger');
      await p.locator('#wipe').evaluate(el=>el.closest('details').open=true);
      p.once('dialog',d=>d.dismiss()); await p.click('#wipe'); await p.waitForTimeout(450);
      assert.deepEqual(await ledger(),original,'wipe dismissal retains ledger');
      await go(p,'categories','#category-search');
      await p.locator('[data-group="Kebutuhan"]').click();
      await p.locator('#gdel').evaluate(el=>el.closest('details').open=true);
      p.once('dialog',d=>d.dismiss()); await p.click('#gdel'); await p.waitForTimeout(300);
      assert.deepEqual(await ledger(),original,'category delete dismissal retains ledger');
      assert(await p.locator('#gf').isVisible());
      await p.locator('#gf [data-close]').click();
      await p.locator('[data-sub="Belanja"][data-g="Kebutuhan"]').click();
      await p.locator('#sdel').evaluate(el=>el.closest('details').open=true);
      p.once('dialog',d=>d.dismiss()); await p.click('#sdel'); await p.waitForTimeout(300);
      assert.deepEqual(await ledger(),original,'subcategory delete dismissal retains ledger');
      assert(await p.locator('#sf').isVisible());
      await ctx.close();
    }
    assert.deepEqual(errors,[],'No JS error');
    console.log((before?'Baseline':'Stage 7')+' screenshots and 24 route checks at 390/1440, ID/EN, demo/local'+(before?'':'; dismiss destructive confirms, preserve fake ledger and lock demo')+' OK');
  } finally {await browser.close();server.close();}
}
run().catch(e=>{console.error(e);server.close();process.exitCode=1;});
