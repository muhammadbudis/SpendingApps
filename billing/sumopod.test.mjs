import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createSandbox } from './sumopod.mjs';
import { expectedAmount, qrisFeeForAmount, matchCatalogAmount, offer, CATALOG } from './sumopod-worker/catalog.mjs';
import { localServers } from './sumopod-local.mjs';
import { catalog } from '../js/config/catalog.js';

const token = 'whtok_fixture_only_12345';
const owner = 'owner-fixture-1', other = 'owner-fixture-2';
const link = 'https://pay.sumopod.com/pay/example';
const worker = 'https://ragad-payment-sandbox.csragad.workers.dev';
function setup({url=link, phase='regular', config={}, alterPayment=null}={}) {
  const calls=[], payments=new Map(), receipts=new Map();
  const cfg={SUMOPOD_SANDBOX_KEY:'fixture',SUMOPOD_WEBHOOK_TOKEN:token,SUMOPOD_SANDBOX_PHASE:phase,...config};
  const gateway=createSandbox(()=>cfg,async(endpoint,options)=>{
    if (endpoint === worker+'/sumopod/status') {
      const {key}=JSON.parse(options.body);
      return receipts.has(key) ? Response.json(receipts.get(key)) : new Response(null,{status:404});
    }
    assert.equal(endpoint,'https://api-pay-sandbox.sumopod.com/api/v1/payments');
    assert.equal(options.headers['X-Api-Key'],'fixture');
    const body=JSON.parse(options.body);
    assert.equal(body.currency,'IDR');
    assert.equal(body.payment_method_type_code,'QRIS');
    assert(!Object.hasOwn(body,'uid') && !Object.hasOwn(body,'plan'));
    calls.push(body);
    const payment={...body,payment_id:'p'+calls.length,payment_link_url:url,status:'pending'};
    payments.set(body.order_id,payment);
    return Response.json(alterPayment ? alterPayment(payment) : payment);
  });
  function notice(uid,status,changes={}) {
    const id=gateway.status(uid).order, p=payments.get(id);
    return {event_type:'payment.'+status,data:{order_id:id,payment_id:p.payment_id,amount:p.amount,status,currency:'IDR',...changes}};
  }
  function setReceipt(uid,data) {
    const key=createHmac('sha256',token).update(gateway.status(uid).order).digest('hex');
    receipts.set(key,data);
  }
  return {gateway,notice,setReceipt,calls,cfg};
}

test('Catalog and documented exact QRIS fee agree for every phase and tier',()=>{
  assert.deepEqual(catalog,CATALOG);
  const now=1234567890000;
  for (const plan of ['basic','premium']) {
    for (const phase of ['launch','regular']) {
      const amount=expectedAmount(plan,phase),fee=qrisFeeForAmount(amount);
      assert.equal(fee,Math.round(amount*.007+300));
      for (const payload of [{amount},{amount,fee,net_amount:amount-fee},{amount:amount+fee,fee,net_amount:amount}]) {
        assert.deepEqual(matchCatalogAmount(payload),{tier:plan,phase,base:amount});
      }
      for (const payload of [{amount:amount+fee-1,fee},{amount:amount+fee,fee:fee-1},{amount,fee:fee-1},{amount,fee,net_amount:amount},{amount:String(amount)}]) {
        assert.equal(matchCatalogAmount(payload),null);
      }
    }
    assert.equal(offer(plan,now,now).phase,'launch');
    assert.equal(offer(plan,now,now+7*86400000).phase,'regular');
  }
});

test('both plans and phases use server prices, isolate sessions and reject conflicting simultaneous requests',async()=>{
  for (const phase of ['regular','launch']) {
    const {gateway:g,notice,calls}=setup({phase});
    assert.equal(g.authorized(),false);
    assert.equal(g.authorized(token+'x'),false);
    assert.equal(g.authorized(token),true);
    assert.throws(()=>g.status(),{status:401});
    await assert.rejects(g.checkout(owner,'free'),{status:400});
    const first=g.checkout(owner,'basic'), duplicate=g.checkout(owner,'basic');
    await assert.rejects(g.checkout(owner,'premium'),{status:409});
    const [a,b]=await Promise.all([first,duplicate]);
    assert.equal(a.url,b.url);
    assert.equal(a.plan,'basic');
    assert.equal(a.amount,expectedAmount('basic',phase));
    assert.equal(calls.length,1);
    await assert.rejects(g.checkout(owner,'premium'),{status:409});
    assert.equal(g.status(other).state,'free');
    await g.checkout(other,'premium');
    assert.equal(calls.length,2);
    assert.equal(calls[1].amount,expectedAmount('premium',phase));
    for (const change of [
      {order_id:'unknown'},{payment_id:'unknown'},{plan:'premium'},{phase:phase==='regular'?'launch':'regular'},
      {amount:expectedAmount('premium',phase)},{currency:'USD'},{status:'failed'},{payment_method:'card'}
    ]) {
      assert.equal(g.receive(notice(owner,'completed',change)),false);
      assert.equal(g.status(owner).state,'pending');
    }
    assert(g.receive(notice(owner,'completed')));
    assert(g.receive(notice(owner,'completed')));
    assert.equal(g.status(owner).state,'paid');
    assert.equal(g.status(owner).plan,'basic');
    assert.equal(g.status(other).state,'pending');
    await assert.rejects(g.checkout(owner,'premium'),{status:409});
    assert(g.receive(notice(other,'completed')));
    assert.equal(g.status(other).plan,'premium');
    assert.equal(g.status(other).state,'paid');
  }
});

test('failed/expired orders may be replaced; refunded orders cannot be reactivated',async()=>{
  for (const type of ['failed','expired','refunded']) {
    const {gateway:g,notice,calls}=setup();
    await g.checkout(owner,'premium');
    const old=notice(owner,'completed');
    if(type==='refunded') assert(g.receive(old));
    assert(g.receive(notice(owner,type)));
    assert(g.receive(notice(owner,type)));
    assert.equal(g.status(owner).state,type==='refunded'?'refunded':'closed');
    assert.equal(g.receive(old),false);
    await g.checkout(owner,'basic');
    assert.equal(calls.length,2);
    assert.equal(g.receive(old),false);
    assert.equal(g.status(owner).state,'pending');
  }
});

test('locked order retains price phase even if sandbox offer changes',async()=>{
  const {gateway:g,notice,cfg}=setup({phase:'launch'});
  const first=await g.checkout(owner,'basic');
  cfg.SUMOPOD_SANDBOX_PHASE='regular';
  assert.equal(g.status(owner).offers.basic,39000);
  assert.deepEqual(await g.checkout(owner,'basic'),first);
  assert.equal(g.receive(notice(owner,'completed',{amount:39000})),false);
  assert(g.receive(notice(owner,'completed',{amount:29000,plan:'basic',phase:'launch'})));
});

test('refresh accepts only this session receipt and rechecks paid orders for mock refund',async()=>{
  const {gateway:g,notice,setReceipt}=setup({config:{SUMOPOD_WORKER_URL:worker}});
  await g.checkout(owner,'basic');
  await g.checkout(other,'premium');
  setReceipt(owner,notice(other,'completed').data);
  await assert.rejects(g.refresh(owner));
  assert.equal(g.status(owner).state,'pending');
  assert.equal(g.status(other).state,'pending');
  setReceipt(owner,notice(owner,'completed').data);
  assert.equal((await g.refresh(owner)).state,'paid');
  setReceipt(owner,notice(owner,'refunded').data);
  assert.equal((await g.refresh(owner)).state,'refunded');
  assert.equal(g.receive(notice(owner,'completed')),false);
});

test('no key and malformed upstream response fail closed; only confirmed rejection allows retry',async()=>{
  await assert.rejects(createSandbox(()=>({})).checkout(owner,'basic'),{status:503});
  for(const opts of [
    {url:'https://example.org/'},{url:'https://attacker@pay.sumopod.com/pay'},
    {alterPayment:p=>({...p,amount:59000})},{alterPayment:p=>({...p,payment_id:'bad!'})},
    {alterPayment:p=>({...p,order_id:'other'})},{alterPayment:p=>({...p,status:'completed'})},
  ]) {
    const {gateway:g}=setup(opts);
    await assert.rejects(g.checkout(owner,'basic'));
    assert.equal(g.status(owner).state,'uncertain');
    await assert.rejects(g.checkout(owner,'basic'),{status:409});
  }
  let rejectFirst=true;
  const g=createSandbox(()=>({SUMOPOD_SANDBOX_KEY:'fixture'}),async(_,options)=>{
    if (rejectFirst) return new Response(null,{status:401});
    return Response.json({...JSON.parse(options.body),payment_id:'valid',payment_link_url:link,status:'pending'});
  });
  await assert.rejects(g.checkout(owner,'basic'));
  assert.equal(g.status(owner).state,'free');
  rejectFirst=false;
  assert.equal((await g.checkout(owner,'basic')).amount,39000);
  const timeout=createSandbox(()=>({SUMOPOD_SANDBOX_KEY:'fixture'}),async()=>{throw Error('timeout')});
  await assert.rejects(timeout.checkout(owner,'basic'));
  assert.equal(timeout.status(owner).state,'uncertain');
  await assert.rejects(timeout.checkout(owner,'premium'),{status:409});
});

const listen=server=>new Promise(r=>server.listen(0,'127.0.0.1',()=>r(server.address().port)));
const close=server=>new Promise(r=>server.close(r));
test('loopback server binds identity to an opaque cookie; webhook token, origin and request body are required',async()=>{
  const {gateway:g,calls}=setup();
  let host;
  const {app,webhook}=localServers(g,()=>host);
  const port=await listen(app), webhookPort=await listen(webhook);
  host='127.0.0.1:'+port;
  const origin='http://'+host;
  const session=async()=>{
    const response=await fetch(origin+'/index.html');
    assert.equal(response.status,200);
    const cookie=response.headers.get('set-cookie');
    assert.match(cookie,/HttpOnly; SameSite=Strict; Path=\//);
    // Consume body before closing the test server.
    await response.arrayBuffer();
    return cookie.split(';')[0];
  };
  const post=(path,body,cookie,overrideOrigin=origin)=>fetch(origin+'/api/ragad/'+path,{
    method:'POST',headers:{'Content-Type':'application/json',origin:overrideOrigin,...(cookie?{cookie}:{})},
    body:JSON.stringify(body)
  });
  try {
    assert.equal((await post('checkout',{plan:'premium'})).status,401);
    const a=await session(),b=await session();
    assert.notEqual(a,b);
    assert.equal((await post('checkout',{plan:'basic'},a,'http://example.invalid')).status,403);
    for (const body of [{plan:'free'},{plan:'basic',uid:b},{plan:'premium',amount:1},{plan:'basic',phase:'launch'},{}]) assert.equal((await post('checkout',body,a)).status,400);
    assert.equal((await post('checkout',{plan:'basic'},a)).status,200);
    const sa=await (await post('status',{},a)).json();
    assert.equal(sa.state,'pending');
    assert.equal((await (await post('status',{},b)).json()).state,'free');
    assert.equal((await post('checkout',{plan:'premium'},a)).status,409);
    const event={event_type:'payment.completed',data:{order_id:sa.order,payment_id:'p1',amount:calls[0].amount,status:'completed',plan:'basic'}};
    const notify=(body,auth)=>fetch('http://127.0.0.1:'+webhookPort+'/sumopod/webhook',{method:'POST',headers:{'Content-Type':'application/json',...(auth?{'X-Webhook-Token':auth}:{})},body:JSON.stringify(body)});
    assert.equal((await notify(event)).status,401);
    assert.equal((await notify({...event,data:{...event.data,plan:'premium'}},token)).status,400);
    assert.equal((await notify(event,token)).status,200);
    assert.equal((await (await post('status',{},a)).json()).plan,'basic');
    assert.equal((await (await post('status',{},a)).json()).state,'paid');
    assert.equal((await (await post('status',{},b)).json()).state,'free');
    assert.equal((await notify({event_type:'payment.refunded',data:{...event.data,status:'refunded'}},token)).status,200);
    assert.equal((await (await post('refresh',{},a)).json()).state,'refunded');
  } finally { await Promise.all([close(app),close(webhook)]); }
});

test('receipt worker accepts only exact authenticated plan receipts and refuses conflicting/replayed terminal events',async()=>{
  const {handleReceipt,recordReceipt,readReceipt}=await import('./sumopod-worker/receipt-core.mjs');
  const {randomUUID,timingSafeEqual}=await import('node:crypto');
  const receipts=new Map();
  const env={SUMOPOD_WEBHOOK_TOKEN:token,ALLOW_MULTI_PLAN:'true',RECEIPTS:{getByName(key){
    if(!receipts.has(key)){
      const data=new Map();
      const storage={get:async key=>data.get(key),put:async(key,val)=>data.set(key,val),setAlarm:async()=>{}};
      receipts.set(key,{record:value=>recordReceipt(storage,value),readReceipt:()=>readReceipt(storage)});
    }
    return receipts.get(key);
  }}};
  const post=(path,body,auth=token,overrides={})=>handleReceipt(new Request('https://example.invalid/sumopod/'+path,{
    method:'POST',headers:{'Content-Type':'application/json','X-Webhook-Token':auth},body:JSON.stringify(body)
  }),{...env,...overrides},timingSafeEqual);
  for(const plan of ['basic','premium']){
    for(const phase of ['regular','launch']){
      const order_id='RAGAD-'+randomUUID(),amount=expectedAmount(plan,phase),fee=qrisFeeForAmount(amount);
      const key=createHmac('sha256',token).update(order_id).digest('hex');
      const data={order_id,payment_id:'test-'+randomUUID(),amount:amount+fee,fee,net_amount:amount,status:'completed'};
      const notice=(changes={})=>({event_type:'payment.completed',data:{...data,...changes}});
      assert.equal((await post('webhook',notice(),token,{RAGAD_PRODUCTION:'true'})).status,503);
      assert.equal((await post('webhook',notice(),'bad')).status,401);
      assert.equal((await post('webhook',notice({fee:fee-1}))).status,400);
      assert.equal((await post('webhook',notice({plan:plan==='basic'?'premium':'basic'}))).status,400);
      assert.equal((await post('status',{key},'')).status,404);
      assert.equal((await post('webhook',notice())).status,200);
      assert.equal((await post('webhook',notice())).status,200);
      assert.equal((await post('webhook',notice({payment_id:'different'}))).status,409);
      const receipt=await (await post('status',{key},'')).json();
      assert.equal(receipt.plan,plan);assert.equal(receipt.phase,phase);
      assert.equal((await post('webhook',{event_type:'payment.refunded',data:{...data,status:'refunded'}})).status,200);
      assert.equal((await post('webhook',notice())).status,409);
      assert.equal((await (await post('status',{key},'')).json()).status,'refunded');
    }
  }
});
