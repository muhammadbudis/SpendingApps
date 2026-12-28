// Isolated browser fixture: no checkout navigation or merchant traffic.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const token = 'whtok_fixture_only_12345';
const host = '127.0.0.1:4181', origin = 'http://' + host;
const listen = (server,port) => new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve(server.address().port))});
const close = server => server.listening ? new Promise(r=>server.close(r)) : Promise.resolve();
(async()=>{
  const {createSandbox}=await import('../billing/sumopod.mjs');
  const {localServers}=await import('../billing/sumopod-local.mjs');
  const calls=[];
  const gateway=createSandbox(()=>({SUMOPOD_SANDBOX_KEY:'fixture-only',SUMOPOD_WEBHOOK_TOKEN:token}),async(endpoint,options)=>{
    assert.equal(endpoint,'https://api-pay-sandbox.sumopod.com/api/v1/payments');
    const body=JSON.parse(options.body);
    calls.push(body);
    return Response.json({...body,payment_id:'fixture-'+calls.length,status:'pending',payment_link_url:'https://pay.sumopod.com/pay/fixture-'+calls.length});
  });
  const {app,webhook}=localServers(gateway);
  let browser;
  try {
    await listen(app,4181);
    const webhookPort=await listen(webhook,0);
    browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    async function open(width) {
      const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',locale:'id-ID'});
      await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
      const p=await context.newPage();
      p.setDefaultTimeout(10000);
      await p.goto(origin+'/index.html#settings');
      await p.getByRole('button',{name:/Uji Basic|Test Basic/}).waitFor();
      return p;
    }
    const a=await open(1024), b=await open(390);
    assert.equal(await a.getByRole('button',{name:/Uji Basic · Rp39\.000|Test Basic · Rp39\.000/}).count(),1);
    assert.equal(await a.getByRole('button',{name:/Uji Premium · Rp59\.000|Test Premium · Rp59\.000/}).count(),1);
    const entitlements=async p=>p.evaluate(async()=>{
      const e=await import('/js/config/edition.js');
      return [e.paymentState,e.requiredPlan('reports'),e.requiredPlan('calendar'),e.hasAutomation,e.hasAdvisor];
    });
    assert.deepEqual(await entitlements(a),['free','Basic','Premium',false,false]);
    await a.getByRole('button',{name:/Uji Basic|Test Basic/}).click();
    const testLink=a.getByRole('link',{name:/Buka simulasi QRIS|Open QRIS test/});
    await testLink.waitFor();
    assert.equal(await testLink.getAttribute('href'),'https://pay.sumopod.com/pay/fixture-1');
    assert.equal(calls.length,1);
    assert.equal(calls[0].amount,39000);
    async function notify(i,status) {
      const data={order_id:calls[i].order_id,payment_id:'fixture-'+(i+1),amount:calls[i].amount,status,currency:'IDR'};
      const res=await fetch('http://127.0.0.1:'+webhookPort+'/sumopod/webhook',{method:'POST',headers:{'Content-Type':'application/json','X-Webhook-Token':token},body:JSON.stringify({event_type:'payment.'+status,data})});
      assert.equal(res.status,200);
    }
    const check=async(p,state)=>{
      await p.getByRole('button',{name:/Cek status|Check status/}).click();
      await p.waitForFunction(async expected=>(await import('/js/config/edition.js')).paymentState===expected,state);
    };
    // No payment-link navigation; only fixture webhook updates the verified state.
    await notify(0,'completed');
    await check(a,'basic');
    assert.deepEqual(await entitlements(a),['basic','','Premium',false,false]);
    assert.deepEqual(await entitlements(b),['free','Basic','Premium',false,false]);
    assert.equal(await a.getByRole('button',{name:/Uji Premium|Test Premium/}).count(),0);
    await b.getByRole('button',{name:/Uji Premium|Test Premium/}).click();
    await b.getByRole('link',{name:/Buka simulasi QRIS|Open QRIS test/}).waitFor();
    assert.equal(calls[1].amount,59000);
    await notify(1,'completed');
    await check(b,'paid');
    assert.deepEqual(await entitlements(b),['paid','','',true,true]);
    await notify(0,'refunded');
    await check(a,'revoked');
    assert.deepEqual(await entitlements(a),['revoked','Basic','Premium',false,false]);
    assert.deepEqual(await entitlements(b),['paid','','',true,true]);
    assert.equal(await a.getByRole('button',{name:/Uji Basic|Test Basic/}).count(),1);
    console.log('PASS: local sandbox Basic/Premium buttons, exact mock prices, session isolation, separate entitlements and refund revocation');
  } finally {if(browser)await browser.close();await Promise.all([close(app),close(webhook)]);}
})().catch(error=>{console.error(error);process.exitCode=1});
