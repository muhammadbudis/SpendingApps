import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';

export const price = 59000;
const snap = 'https://app.sandbox.midtrans.com';
const api = 'https://api.sandbox.midtrans.com';
export function requireValue(ok, status = 400) {
  if (!ok) throw Object.assign(new Error('Request rejected'), { status });
}
export function verifyNotice(body, key) {
  const { order_id: id, status_code: code, gross_amount: amount, signature_key: sig } = body;
  requireValue(typeof id === 'string' && /^rg-[a-f0-9]{32}$/.test(id));
  requireValue(typeof sig === 'string' && /^[a-f0-9]{128}$/i.test(sig), 403);
  const expected = createHash('sha512')
    .update(id + code + amount + key)
    .digest();
  requireValue(timingSafeEqual(expected, Buffer.from(sig, 'hex')), 403);
  return id;
}
export function checkoutUrl(value) {
  const url = new URL(value);
  requireValue(url.origin === snap && !url.username && !url.password, 502);
  return url.href;
}
export function transition(current, result) {
  const { order_id, gross_amount, transaction_status: state, fraud_status, currency, status_code } = result;
  requireValue(order_id === current.id && Number(gross_amount) === price && currency === 'IDR', 502);
  if (['revoked', 'closed'].includes(current.state)) return current.state;
  if (['refund', 'partial_refund', 'chargeback', 'partial_chargeback', 'cancel', 'deny'].includes(state))
    return 'revoked';
  if (current.state === 'paid') return 'paid';
  if (state === 'expire') return 'closed';
  if (
    String(status_code) === '200' &&
    ((state === 'settlement' && (!fraud_status || fraud_status === 'accept')) ||
      (state === 'capture' && fraud_status === 'accept'))
  )
    return 'paid';
  return current.state;
}

export function service({ store, key, finish, request = fetch }) {
  const headers = {
    'content-type': 'application/json',
    accept: 'application/json',
    authorization: 'Basic ' + Buffer.from(key + ':').toString('base64'),
  };
  async function midtrans(url, body) {
    const res = await request(url, {
      headers,
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
    });
    if (!body && res.status === 404) return null;
    requireValue(res.ok, 502);
    return res.json();
  }
  async function reconcile(uid, id) {
    const result = await midtrans(api + '/v2/' + id + '/status');
    if (!result || String(result.status_code) === '404') {
      // Snap may have no status yet. A failed token request must not lock the account.
      await store.update(uid, (c) =>
        c?.id === id && c.state === 'pending' && !c.url && Date.now() - c.created > 60000
          ? { ...c, state: 'closed' }
          : c,
      );
      return false;
    }
    await store.update(uid, (current) => {
      if (current?.id !== id) return current;
      const state = transition(current, result);
      return state === current.state ? current : { ...current, state, updated: Date.now() };
    });
    return true;
  }
  return {
    async notice(body) {
      const id = verifyNotice(body, key);
      const uid = await store.owner(id);
      requireValue(uid, 404);
      requireValue(await reconcile(uid, id), 502);
    },
    async status(uid, refresh = false) {
      let current = await store.read(uid);
      if (refresh && current && ['pending', 'paid'].includes(current.state)) {
        await reconcile(uid, current.id);
        current = await store.read(uid);
      }
      return { state: current?.state || 'free' };
    },
    async checkout(uid) {
      const id = 'rg-' + randomUUID().replaceAll('-', '');
      const order = await store.update(uid, (current) => {
        if (current?.state === 'pending' && current.url) return current;
        requireValue(!['paid', 'pending'].includes(current?.state), 409);
        requireValue(!current || Date.now() - current.created > 60000, 429);
        return { id, state: 'pending', created: Date.now() };
      });
      if (order.id !== id) return { url: checkoutUrl(order.url) };
      const result = await midtrans(snap + '/snap/v1/transactions', {
        transaction_details: { order_id: id, gross_amount: price },
        item_details: [{ id: 'premium', name: 'Ragad Premium', quantity: 1, price }],
        callbacks: { finish },
      });
      const url = checkoutUrl(result.redirect_url);
      const saved = await store.update(uid, (c) =>
        c.id === id && c.state === 'pending' ? { ...c, url } : c,
      );
      requireValue(saved.id === id && saved.state === 'pending', 409);
      return { url };
    },
  };
}
