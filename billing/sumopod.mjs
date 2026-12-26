import { validPremium } from './sumopod-worker/premium.mjs';
// Single local test account. Never use this harness for production.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { join } from 'node:path';
import { homedir } from 'node:os';

import { catalog } from '../js/config/catalog.js';
const amount = catalog.premium.regular;
const api = 'https://api-pay-sandbox.sumopod.com/api/v1/payments';
function config() {
  const file = join(process.env.LOCALAPPDATA || homedir(), 'Ragad-Sandbox', 'sumopod.env');
  try { return parseEnv(readFileSync(file, 'utf8')); } catch { return {}; }
}

export function createSandbox(secrets = config, send = fetch) {
  let order, creating;
  function status() {
    const { SUMOPOD_SANDBOX_KEY: key, SUMOPOD_WEBHOOK_TOKEN: token } = secrets();
    return {
      state: order?.state || 'free',
      plan: 'premium',
      ready: !!key,
      webhookReady: !!token?.startsWith('whtok_') && token.length > 10,
      order: order?.id,
    };
  }

  async function create() {
    const id = 'RAGAD-' + randomUUID();
    const result = await send(api, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: { 'Content-Type':'application/json', 'X-Api-Key':secrets().SUMOPOD_SANDBOX_KEY },
      body: JSON.stringify({ order_id:id, amount, currency:'IDR', expires_in_hours:1, payment_method_type_code:'QRIS' }),
    });
    if (!result.ok) throw Error('SumoPod checkout HTTP ' + result.status);
    const body = await result.json();
    const payment = body.data ?? body;
    const url = new URL(payment.payment_link_url);
    if (!['https://pay.sumopod.com','https://pay-sandbox.sumopod.com'].includes(url.origin) ||
        url.username || url.password || payment.status !== 'pending' || !validPremium(payment) ||
        payment.order_id !== id || typeof payment.payment_id !== 'string' || !payment.payment_id)
      throw Error('Invalid payment response');
    order = { id, payment:payment.payment_id, state:'pending', url:url.href };
    return { url:order.url };
  }

  async function checkout() {
    if (!status().ready || order?.state === 'paid') throw Error('Checkout disabled');
    if (order?.state === 'pending') return { url:order.url };
    if (!creating) creating = create().finally(() => { creating = null; });
    return creating;
  }

  function authorized(header) {
    const token = secrets().SUMOPOD_WEBHOOK_TOKEN;
    if (!token?.startsWith('whtok_') || token.length <= 10 || !header) return false;
    const a = Buffer.from(token), b = Buffer.from(header);
    return a.length === b.length && timingSafeEqual(a,b);
  }

  function receive({event_type, data}) {
    if (!order || !data || data.order_id !== order.id || data.payment_id !== order.payment ||
        !validPremium(data) || (data.currency && data.currency !== 'IDR') ||
        !['completed','failed','expired'].includes(data.status) || event_type !== 'payment.'+data.status)
      return false;
    if (order.state === 'pending') order.state = data.status === 'completed' ? 'paid' : 'closed';
    return true;
  }
  async function refresh() {
    const cfg = secrets();
    if (order?.state !== 'pending' || !status().webhookReady || !cfg.SUMOPOD_WORKER_URL) return status();
    const endpoint = new URL('/sumopod/status', cfg.SUMOPOD_WORKER_URL);
    if (endpoint.origin !== 'https://ragad-payment-sandbox.csragad.workers.dev') throw Error('Unknown worker');
    const key = createHmac('sha256', cfg.SUMOPOD_WEBHOOK_TOKEN).update(order.id).digest('hex');
    const response = await send(endpoint.href, {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({key})
    });
    if (response.status === 404) return status();
    if (!response.ok) throw Error('Receipt lookup failed');
    const data = await response.json();
    if (!receive({ event_type:'payment.' + data.status, data })) throw Error('Unexpected receipt');
    return status();
  }
  return { status, checkout, authorized, receive, refresh };
}
