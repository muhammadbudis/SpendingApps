const assert=require('node:assert/strict');
const http=require('node:http');
const {chromium}=require('playwright');
const {preview}=require('./preview.cjs');
const server=http.createServer((req,res)=>preview(req,res));
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
  try{
    const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
    const requests=[],posts=[],errors=[];
    await ctx.route('**/*',async route=>{
      const req=route.request(), url=new URL(req.url());
      requests.push({url:req.url(),method:req.method()});
      if(url.origin===origin && url.pathname==='/api/waitlist'){
        posts.push(req.postDataJSON());
        return route.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});
      }
      // Fixture only: no actual security challenge is solved or networked.
      if(url.hostname==='challenges.cloudflare.com'){
        return route.fulfill({status:200,contentType:'application/javascript',body:
          "window.turnstile={render:(el,opts)=>{window.fixtureTurnstileSize=opts.size;const mock=document.createElement('iframe');mock.setAttribute('width',opts.size==='compact'?150:300);mock.setAttribute('height','140');mock.setAttribute('title','Fixture verification');el.append(mock);opts.callback('fixture-only');return 1},reset:()=>{}};"});
      }
      return url.origin===origin?route.continue():route.abort();
    });
    const p=await ctx.newPage(); p.setDefaultTimeout(10000);
    p.on('pageerror',err=>errors.push(err.message));
    await p.goto(origin+'/paket.html');
    await p.waitForFunction(()=>window.fixtureTurnstileSize==='compact');
    assert.match(await p.locator('.pricing-heading h1').textContent(),/Mulai gratis/);
    assert.match(await p.locator('.pricing-status strong').textContent(),/Pembelian belum dibuka/);
    assert.equal(await p.locator('.pricing-card').count(),3);
    assert.equal(await p.locator('.pricing-card[data-tier=free] .pricing-primary').getAttribute('href'),'./index.html?start=1');
    assert.equal(await p.locator('.pricing-card[data-tier=basic] .pricing-primary').getAttribute('href'),'./paket.html?plan=basic#waitlist');
    assert.equal(await p.locator('.pricing-card[data-tier=premium] .pricing-primary').getAttribute('href'),'./paket.html?plan=premium#waitlist');
    assert.deepEqual(await p.locator('.pricing-table tbody tr').evaluateAll(rows=>rows.map(r=>Array.from(r.cells).slice(1).map(c=>c.classList.contains('included')))),[
      [true,true,true],[true,true,true],[false,false,true],[false,false,true],[true,true,true],[false,true,true],[false,false,true],[false,false,true],[false,false,true]
    ]);
    assert.match(await p.locator('.pricing-card[data-tier=premium]').innerText(),/Zakat & Kebaikan lengkap/);
    assert.match(await p.locator('.pricing-card[data-tier=premium]').innerText(),/AI Ragad [(]berbasis koin[)]/);
    assert.doesNotMatch(await p.locator('.pricing-card[data-tier=premium]').innerText(),/Telegram/);
    assert.match(await p.locator('.upcoming-feature').innerText(),/Segera hadir.*Belum aktif/is);
    assert.equal(await p.locator('.pricing-table tbody tr').filter({hasText:'Integrasi Telegram'}).count(),0);
    assert.deepEqual(await p.locator('[data-coin-price]').allInnerTexts(),['Rp15.000','Rp39.000','Rp99.000','Rp199.000']);
    assert.match(await p.locator('.coin-explain').innerText(),/5 koin awal, sekali per akun/);
    assert.doesNotMatch(await p.locator('.pricing-card[data-tier=free] ul').innerText(),/Nisab|AI Ragad|Telegram/);
    assert.equal(await p.locator('.pricing-card[data-tier=basic] .lp-plan-price').textContent(),'Rp29.000');
    assert.equal(await p.locator('.pricing-card[data-tier=premium] .lp-plan-price').textContent(),'Rp49.000');
    const bounds=await p.locator('.pricing-card').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().top));
    assert.equal(new Set(bounds).size,1);
    if(process.env.RAGAD_PRICING_SHOTS) await p.screenshot({path:process.env.RAGAD_PRICING_SHOTS+'/pricing-desktop.png'});
    for(const width of [320,390,768,1440]){
      await p.setViewportSize({width,height:900});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'Horizontal overflow at '+width);
      for(const selector of ['.pricing-table-wrap','.pricing-card','.waitlist-card']){
        for(const el of await p.locator(selector).all()){
          assert.equal(await el.evaluate(e=>e.scrollWidth>e.clientWidth+1),false,selector+' overflow at '+width);
        }
      }
    }
    await p.setViewportSize({width:390,height:844});
    assert.equal(await p.locator('.pricing-jump').isVisible(),true);
    if(process.env.RAGAD_PRICING_SHOTS){
      await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
      await p.screenshot({path:process.env.RAGAD_PRICING_SHOTS+'/pricing-mobile.png'});
      await p.locator('#fitur').scrollIntoViewIfNeeded();
      await p.locator('#fitur').screenshot({path:process.env.RAGAD_PRICING_SHOTS+'/pricing-comparison.png'});
    }
    await p.locator('.pricing-jump a[href="#basic"]').click();
    await p.waitForURL('**/paket.html#basic');
    await p.locator('[data-order=Basic]').press('Enter');
    assert.equal(await p.locator('#order-detail').isVisible(),true);
    assert.match(await p.locator('#order-price').textContent(),/Rp29.000/);
    // The correct Basic (third) column should be highlighted, never Free.
    const background=await p.locator('.order-matrix tbody tr').first().evaluate(row=>[...row.cells].map(c=>getComputedStyle(c).backgroundColor));
    assert.notEqual(background[1],background[2]);
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('#order-detail').isVisible(),false);
    await p.locator('.pricing-card[data-tier=premium] .pricing-primary').click();
    await p.waitForURL('**/paket.html?plan=premium#waitlist');
    await p.waitForFunction(()=>window.fixtureTurnstileSize==='compact');
    assert.equal(await p.locator('#waitlist-plan').inputValue(),'premium');
    assert.equal(posts.length,0);
    await p.locator('#waitlist-submit').click();
    assert.equal(posts.length,0);
    assert.match(await p.locator('#waitlist-msg').textContent(),/email yang valid/);
    await p.locator('#waitlist-email').fill('tester@example.invalid');
    await p.locator('#waitlist-submit').click();
    await p.waitForFunction(()=>document.querySelector('#waitlist-msg').dataset.kind==='ok');
    assert.deepEqual(posts,[{email:'tester@example.invalid',plan:'premium',lang:'id',turnstileToken:'fixture-only'}]);
    assert.match(await p.locator('#waitlist-msg').textContent(),/bukan pesanan/);
    assert.equal(await p.locator('#waitlist-plan').inputValue(),'premium');
    // English should update plan pricing, notices and confirmation CTA.
    await p.locator('#site-language').click();
    assert.equal(await p.locator('html').getAttribute('lang'),'en');
    assert.match(await p.locator('.pricing-card[data-tier=premium] .lp-plan-price').textContent(),/Rp49,000/);
    assert.equal(await p.locator('.pricing-primary').last().textContent(),'Notify me at launch');
    assert.equal(await p.locator('#order-interest').textContent(),'Notify me at launch');
    assert.equal(await p.locator('#compare-heading').textContent(),'Features by plan');
    assert.match(await p.locator('.pricing-card[data-tier=premium]').innerText(),/Ragad AI [(]coin-based[)]/);
    assert.match(await p.locator('.upcoming-feature').innerText(),/Coming soon.*not active/is);
    assert.deepEqual(await p.locator('[data-coin-price]').allInnerTexts(),['Rp15,000','Rp39,000','Rp99,000','Rp199,000']);
    assert.equal(await p.locator('#waitlist-submit').textContent(),'Join launch waitlist');
    await p.locator('#record-fitrah').click();
    assert.match(await p.locator('#trial-balance').textContent(),/Rp820,000/);
    assert.equal(posts.length,1,'Demo must not send any new requests');
    assert.equal(requests.some(r=>r.method!=='GET'&&!r.url.endsWith('/api/waitlist')),false,'No billing or data requests');
    assert.deepEqual(errors,[]);
    console.log('PASS: pricing first, honest plan matrix/access, waitlist intent and validation, mobile 320–1440, compact verification, keyboard modal, bilingual, demo isolation');
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(err=>{console.error(err);process.exitCode=1;server.close()});
