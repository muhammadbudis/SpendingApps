import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSandbox } from './sumopod.mjs';

const token = 'whtok_fake_test';
const link = 'https://pay.sumopod.com/pay/example';
function setup(url = link) {
  let calls = 0;
  const gateway = createSandbox(() => ({SUMOPOD_SANDBOX_KEY:'test', SUMOPOD_WEBHOOK_TOKEN:token}),
    async (endpoint, options) => {
      calls++;
      assert.equal(endpoint,'https://api-pay-sandbox.sumopod.com/api/v1/payments');
      assert.equal(options.headers['X-Api-Key'],'test');
      const body = JSON.parse(options.body);
      assert.equal(body.amount,59000);
      assert.equal(body.payment_method_type_code,'QRIS');
      return Response.json({...body, payment_id:'p1', payment_link_url:url, status:'pending'});
    });
  const notice = (status, changes = {}) => ({ event_type:'payment.'+status,
    data:{order_id:gateway.status().order, payment_id:'p1', amount:59000, status, ...changes} });
  return {gateway,notice,count:()=>calls};
}

test('one payment, authenticated exact match, no double activation',async()=>{
  const {gateway:g,notice,count} = setup();
  assert.equal(g.authorized(),false);
  assert.equal(g.authorized(token+'x'),false);
  assert.equal(g.authorized(token),true);
  const [a,b] = await Promise.all([g.checkout(),g.checkout()]);
  assert.equal(a.url,link);
  assert.equal(b.url,link);
  assert.equal(count(),1);
  for (const change of [{order_id:'unknown'},{payment_id:'unknown'},{amount:1},{currency:'USD'},{status:'failed'}]) {
    assert.equal(g.receive(notice('completed',change)),false);
    assert.equal(g.status().state,'pending');
  }
  for (const type of ['completed','completed','expired']) {
    assert(g.receive(notice(type)));
    assert.equal(g.status().state,'paid');
  }
  await assert.rejects(g.checkout());
});
test('failed or expired order can be replaced',async()=>{
  for (const type of ['failed','expired']) {
    const {gateway:g, notice} = setup();
    await g.checkout();
    const old = notice('completed');
    assert(g.receive(notice(type)));
    assert.equal(g.status().state,'closed');
    await g.checkout();
    assert.equal(g.receive(old),false);
    assert.equal(g.status().state,'pending');
  }
});
test('missing API key and foreign payment link fail closed',async()=>{
  await assert.rejects(createSandbox(()=>({})).checkout());
  await assert.rejects(setup('https://example.org/').gateway.checkout());
});
