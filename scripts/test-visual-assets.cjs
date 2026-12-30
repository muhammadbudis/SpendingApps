// Asset workspace regression: isolated loopback demo, no user account or external traffic.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{preview}=require('./preview.cjs');
const server=http.createServer(preview),shots=process.env.RAGAD_ASSET_SHOTS;
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const unexpected=[],errors=[];
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Jakarta',reducedMotion:'reduce'});
    await ctx.route('**/*',r=>{const req=r.request();if(req.url().startsWith(origin+'/')&&['GET','HEAD'].includes(req.method()))return r.continue();unexpected.push(req.url());return r.abort();});
    const p=await ctx.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));await p.clock.setFixedTime(new Date('2026-12-29T09:30:00+07:00'));
    await p.goto(origin+'/index.html?demo=1#assets');await p.locator('.asset-workspace').waitFor();
    const shot=async(name)=>{if(shots){fs.mkdirSync(shots,{recursive:true});await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});await p.screenshot({path:path.join(shots,name+'.png')});}};
    const layout=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'document overflow');
    for(const width of [390,1440])for(const lang of ['id','en'])for(const theme of ['light','dark']){
      await p.setViewportSize({width,height:width===390?844:900});
      await p.evaluate(async({lang,theme})=>{const {setLang}=await import('/js/core/i18n.js');setLang(lang);Object.assign(app.state.settings,{hide:false,autoHide:false,theme});document.documentElement.dataset.theme=theme;app.render();scrollTo(0,0);},{lang,theme});
      await p.locator('.asset-workspace').waitFor();
      const expected=await p.evaluate(async()=>{const {netWorth}=await import('/js/pages/assets.js');return netWorth()});
      assert.equal((await p.locator('.asset-hero .big').innerText()).replace(/\D/g,''),String(Math.abs(expected.total)));
      const legend=p.locator('.asset-legend strong');assert.equal(await legend.count(),3);
      for(const [i,k] of ['liquid','fixed','receivable'].entries())assert.equal((await legend.nth(i).innerText()).replace(/\D/g,''),String(Math.abs(expected[k])));
      assert.equal((await p.locator('.asset-debt-line strong').innerText()).replace(/\D/g,''),String(Math.abs(expected.debt)));
      assert(await p.locator('.asset-mix').isVisible());
      assert.equal(await p.locator('#asset-detail-panel').isVisible(),width===1440);
      // Real contrast, not only a dark-mode screenshot.
      const ratios=await p.evaluate(()=>{
        const luminance=c=>{const a=c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]};
        return [['.asset-legend strong','.asset-composition'],['.asset-cards .gt b','.asset-cards>.grp']].map(([a,b])=>{const x=luminance(getComputedStyle(document.querySelector(a)).color),y=luminance(getComputedStyle(document.querySelector(b)).backgroundColor);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)});
      });
      assert(ratios.every(r=>r>=4.5),'asset text contrast '+ratios.join(', '));

      await layout();await shot('assets-'+lang+'-'+width+'-'+theme);
      const gold=p.locator('[data-asset=emas]');await gold.click();
      const detail=width===1440?p.locator('#asset-detail-panel'):p.locator('#asset-preview-dialog');
      assert(await detail.isVisible());
      assert.match(await detail.locator('.asset-detail-heading h2').innerText(),/Emas simpanan/i);
      assert.match(await detail.locator('.asset-detail-facts').innerText(),/24 g/);
      assert.equal((await detail.locator('.asset-detail-balance strong').innerText()).replace(/\D/g,''),'44000000');
      if(width===1440)assert.equal(await gold.getAttribute('aria-pressed'),'true');
      await layout();await shot('detail-'+lang+'-'+width+'-'+theme);
      // Explicit edit delegates to the unchanged form and does not change data by viewing.
      await detail.locator('[data-detail-edit]').click();await p.locator('#asf').waitFor();
      assert.match(await p.locator('#asf #aname').inputValue(),/Emas simpanan/i);
      assert(await p.locator('#asf #adel').isVisible());
      await p.locator('#asf [data-close]').click();
      assert.deepEqual(await p.evaluate(async()=> (await import('/js/pages/assets.js')).netWorth()),expected);
      // Existing wallet and new asset actions remain unchanged.
      await p.locator('[data-w]').first().click();await p.locator('#waf').waitFor();await p.locator('#waf [data-close]').click();
      await p.locator('[data-hero-add]').click();await p.locator('#asf').waitFor();assert.equal(await p.locator('#asf #aname').inputValue(),'');await p.locator('#asf [data-close]').click();
      await p.locator('.asset-explain>summary').click();
      assert.match(await p.locator('.asset-history-note').innerText(),lang==='en'?/Net worth history/i:/Riwayat kekayaan bersih/i);
      await p.locator('.asset-explain>summary').click();
      // Hidden mode masks amounts AND quantity and compositional percentages, not just the headline.
      await p.evaluate(()=>{app.state.settings.hide=true;app.render()});
      assert.equal(await p.locator('.asset-mix').count(),0);
      assert.equal(await p.locator('.asset-legend small').count(),0);
      assert.equal((await p.locator('.asset-hero .big').innerText()).replace(/\D/g,''),'');
      await p.locator('[data-asset=emas]').click();
      const privateDetail=width===1440?p.locator('#asset-detail-panel'):p.locator('#asset-preview-dialog');
      assert.equal((await privateDetail.locator('.asset-detail-balance strong').innerText()).replace(/\D/g,''),'');
      assert(!await privateDetail.locator('.asset-detail-facts').innerText().then(s=>s.includes('24 g')));
      assert(!await p.locator('[data-asset=emas] .sm').innerText().then(s=>s.includes('24 g')));
      if(width===390)await p.keyboard.press('Escape');
      await layout();
    }
    await ctx.close();
    assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
    // Full PWA cache with synthetic local assets; same route works after offline reload.
    const offline=await chromium.launchPersistentContext('',{channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],viewport:{width:390,height:844},timezoneId:'Asia/Jakarta',reducedMotion:'reduce'});
    try{
      const q=await offline.newPage();q.setDefaultTimeout(30000);
      await q.goto(origin+'/index.html?start=1');await q.locator('#wl-skip').click();await q.waitForFunction(()=>!!navigator.serviceWorker.controller);
      await q.evaluate(async()=>{const a={id:'fixture-asset',name:'Synthetic asset',kind:'deposito',group:'likuid',value:1234567};await app.db.setKV('assets',[a]);app.state.assets=[a];app.state.startedFree=false;app.state.settings.hide=false;app.state.settings.autoHide=false;app.render();location.hash='assets'});
      await q.locator('[data-asset=fixture-asset]').waitFor();
      await offline.setOffline(true);
      // Reload cache in the current Demo mode to avoid relying on package-state setup in local fixture.
      await q.goto(origin+'/index.html?demo=1#assets');
      await q.locator('[data-asset=emas]').waitFor();await q.locator('[data-asset=emas]').click();await q.locator('#asset-preview-dialog[open]').waitFor();
      await q.keyboard.press('Escape');
    }finally{await offline.close();}
    console.log('PASS asset workspace: exact net worth/legend, read-only desktop detail / mobile dialog, edit and wallet actions, bilingual/light-dark at 390/1440, hidden quantity/composition, help, PWA offline, no external traffic.');
  }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
