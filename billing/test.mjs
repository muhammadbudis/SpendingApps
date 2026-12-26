import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { service, transition, checkoutUrl } from './core.mjs';

const key = 'simulated-key';
const user = 'test-user';
const url = 'https://app.sandbox.midtrans.com/snap/v4/redirection/mock';
function demo() {
  const data = new Map();
  const store = {
    async read(uid) {
      return data.get(uid);
    },
    async update(uid, fn) {
      const value = fn(data.get(uid));
      data.set(uid, value);
      return value;
    },
    async owner(id) {
      return [...data.keys()].find((uid) => data.get(uid).id === id);
    },
  };
  const status = {
    currency: 'IDR',
    status_code: '200',
    gross_amount: '59000.00',
    transaction_status: 'pending',
  };
  let created = 0;
  const billing = service({
    store,
    key,
    finish: 'https://example.org/index.html#settings',
    async request(endpoint, options) {
      if (options.method === 'POST') {
        created++;
        assert.equal(endpoint, 'https://app.sandbox.midtrans.com/snap/v1/transactions');
        const body = JSON.parse(options.body);
        assert.equal(body.transaction_details.gross_amount, 59000);
        assert(!options.body.includes(user));
        status.order_id = body.transaction_details.order_id;
        return Response.json({ redirect_url: url });
      }
      assert.equal(endpoint, 'https://api.sandbox.midtrans.com/v2/' + status.order_id + '/status');
      return Response.json(status);
    },
  });
  function notice() {
    const signature_key = createHash('sha512')
      .update(status.order_id + '20059000.00' + key)
      .digest('hex');
    return { ...status, signature_key };
  }
  return { billing, status, notice, created: () => created };
}

test('Checkout reuses a pending order and separates accounts', async () => {
  const { billing, created } = demo();
  assert.equal((await billing.checkout(user)).url, url);
  await billing.checkout(user);
  assert.equal(created(), 1);
  assert.equal((await billing.status('other')).state, 'free');
  assert.equal((await billing.status(user, true)).state, 'pending');
});
test('Signed webhook must agree with status API. Refund blocks reactivation', async () => {
  const { billing, status, notice } = demo();
  await billing.checkout(user);
  await assert.rejects(billing.notice({ ...notice(), signature_key: '0'.repeat(128) }));
  await billing.notice({ ...notice(), transaction_status: 'settlement' });
  assert.equal((await billing.status(user)).state, 'pending');
  status.transaction_status = 'settlement';
  await billing.notice(notice());
  await billing.notice(notice());
  assert.equal((await billing.status(user)).state, 'paid');
  await assert.rejects(billing.checkout(user));
  status.transaction_status = 'refund';
  await billing.notice(notice());
  status.transaction_status = 'settlement';
  assert.equal((await billing.status(user, true)).state, 'revoked');
});
test('Reject incorrect order, price, currency, fraud or redirect', () => {
  const c = { id: 'a', state: 'pending' };
  const ok = {
    order_id: 'a',
    gross_amount: 59000,
    currency: 'IDR',
    transaction_status: 'capture',
    status_code: '200',
    fraud_status: 'accept',
  };
  assert.equal(transition(c, ok), 'paid');
  for (const v of [{ currency: 'USD' }, { gross_amount: 1 }, { order_id: 'b' }])
    assert.throws(() => transition(c, { ...ok, ...v }));
  assert.equal(transition(c, { ...ok, fraud_status: 'challenge' }), 'pending');
  assert.equal(transition(c, { ...ok, transaction_status: 'expire' }), 'closed');
  assert.throws(() => checkoutUrl('https://example.com'));
});
test('A late response cannot grant Premium to a different account', async () => {
  globalThis.document = { querySelector: () => ({ content: 'sandbox' }) };
  const edition = await import('../js/config/edition.js');
  let resolve;
  const original = globalThis.fetch;
  try {
    globalThis.fetch = () =>
      new Promise((r) => {
        resolve = r;
      });
    edition.billingUser({ getIdToken: async () => 'mock' }, () => {});
    await new Promise((r) => setImmediate(r));
    edition.billingUser(null, () => {});
    resolve(Response.json({ state: 'paid' }));
    await new Promise((r) => setImmediate(r));
    assert.equal(edition.hasAutomation, false);
    globalThis.fetch = async () => Response.json({ state: 'paid' });
    await new Promise((r) => edition.billingUser({ getIdToken: async () => 'mock' }, r));
    assert(edition.hasAutomation && edition.hasAdvisor);
    for (const plan of ['basic','unknown']) {
      globalThis.fetch = async () => Response.json({ state:'paid', plan });
      await new Promise(r => edition.billingUser({ getIdToken: async () => 'mock' }, r));
      assert.equal(edition.requiredPlan('reports',true), plan === 'basic' ? '' : 'Basic');
      assert.equal(edition.requiredPlan('calendar',true),'Premium');
      assert(!edition.hasAutomation && !edition.hasAdvisor);
    }
    edition.billingUser(null, () => {});
    assert(!edition.hasAutomation && !edition.hasAdvisor);
  } finally {
    globalThis.fetch = original;
    delete globalThis.document;
  }
});
