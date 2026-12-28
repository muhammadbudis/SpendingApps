import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHmac } from 'node:crypto';

const base = 'http://127.0.0.1:8792';
const token = 'whtok_fixture_only_12345';
function post(path, body, value = token) {
  return fetch(base + '/sumopod/' + path, {
    method: 'POST', redirect:'error', body: JSON.stringify(body),
    headers: { 'Content-Type':'application/json', 'X-Webhook-Token':value },
  });
}
test('Sandbox receipts require authentication, exact amount and a matching lookup key', async () => {
  const order_id = 'RAGAD-' + randomUUID();
  const key = createHmac('sha256',token).update(order_id).digest('hex');
  const data = {order_id, payment_id:randomUUID(), amount:59000, status:'completed'};
  const event = { event_type:'payment.completed', data };
  const lookup = () => post('status',{key},'');
  const health=await fetch(base+'/health'); assert.equal(health.status,200);
  const multi=(await health.json()).plans.includes('basic');
  assert.equal((await lookup()).status,404);
  const ping = { event_type:'payment.test' };
  assert.equal((await post('webhook',ping,'')).status,401);
  assert.equal((await post('webhook',ping)).status,200);
  assert.deepEqual(await (await post('webhook',{...ping,data})).json(),{test:true});
  assert.equal((await lookup()).status,404);
  assert.equal((await post('webhook',event,token.slice(0,-1)+'X')).status,401);
  for (const change of [{amount:0},{order_id:'fake'},{currency:'USD'},{status:'failed'},{payment_method:'card'}]) {
    assert.equal((await post('webhook',{...event,data:{...data,...change}})).status,400);
  }
  assert.equal((await lookup()).status,404);
  const responses = await Promise.all([post('webhook',event), post('webhook',event)]);
  assert.deepEqual(responses.map(r=>r.status),[200,200]);
  assert.equal((await post('webhook',{event_type:'payment.expired',data:{...data,status:'expired'}})).status,409);
  assert.deepEqual(await (await lookup()).json(),{...data,...(multi?{plan:'premium',phase:'regular'}:{})});
  assert.equal((await post('status',{key:'0'.repeat(64)},'')).status,404);
});

test('customer-paid QRIS requires the exact surcharge and a consistent net amount',async()=>{
  const order_id = 'RAGAD-'+randomUUID();
  const key = createHmac('sha256',token).update(order_id).digest('hex');
  const data = {order_id,payment_id:randomUUID(),amount:59713,fee:713,net_amount:59000,status:'completed'};
  const notify = changes => post('webhook',{event_type:'payment.completed',data:{...data,...changes}});
  for (const change of [{amount:59712},{fee:712},{fee:undefined},{net_amount:58999}])
    assert.equal((await notify(change)).status,400);
  assert.equal((await notify({})).status,200);
  const multi=(await (await fetch(base+'/health')).json()).plans.includes('basic');
  assert.deepEqual(await (await post('status',{key},'')).json(),{...data,...(multi?{plan:'premium',phase:'regular'}:{})});
});
