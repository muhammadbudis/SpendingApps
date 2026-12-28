// Isolated, in-memory sandbox only; do not use for production.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { CATALOG, expectedAmount, matchesAmount, qrisFeeForAmount } from './sumopod-worker/catalog.mjs';

const api = 'https://api-pay-sandbox.sumopod.com/api/v1/payments';
const workerOrigin = 'https://ragad-payment-sandbox.csragad.workers.dev';
const plans = new Set(Object.keys(CATALOG));
const terminal = new Set(['completed','failed','expired','refunded']);
const config = () => {
  const file = join(process.env.LOCALAPPDATA || homedir(), 'Ragad-Sandbox', 'sumopod.env');
  try { return parseEnv(readFileSync(file, 'utf8')); } catch { return {}; }
};
const reject = (message, status = 400) => Object.assign(new Error(message), {status});
function requireOwner(owner) {
  if (typeof owner !== 'string' || !owner || owner.length > 128) throw reject('No sandbox session',401);
}
function validToken(token) { return /^whtok_\S{10,}$/.test(token || ''); }
function validPayload(data, order) {
  return data && matchesAmount(data, order.amount, qrisFeeForAmount(order.amount)) &&
    (data.currency == null || data.currency === 'IDR') &&
    (data.payment_method == null || String(data.payment_method).toLowerCase() === 'qris') &&
    (data.plan == null || data.plan === order.plan) &&
    (data.phase == null || data.phase === order.phase) &&
    data.order_id === order.id && typeof data.payment_id === 'string' &&
    /^[\w-]{1,128}$/.test(data.payment_id);
}

// owner always comes from the trusted local HTTP session, never a checkout request body.
export function createSandbox(secrets = config, send = fetch) {
  const accounts = new Map(), orderOwners = new Map(), creating = new Map();
  function status(owner) {
    requireOwner(owner);
    const cfg = secrets();
    const order = accounts.get(owner);
    const phase = cfg.SUMOPOD_SANDBOX_PHASE === 'launch' ? 'launch' : 'regular';
    return {
      state: order?.state || 'free',
      plan: order?.plan,
      phase: order?.phase,
      amount: order?.amount,
      ready: !!cfg.SUMOPOD_SANDBOX_KEY,
      webhookReady: validToken(cfg.SUMOPOD_WEBHOOK_TOKEN),
      order: order?.id,
      offers: Object.fromEntries([...plans].map(plan => [plan, expectedAmount(plan,phase)])),
      offerPhase: phase,
    };
  }

  async function create(owner, plan) {
    const cfg = secrets(), phase = cfg.SUMOPOD_SANDBOX_PHASE === 'launch' ? 'launch' : 'regular';
    const order = { id:'RAGAD-' + randomUUID(), plan, phase, amount:expectedAmount(plan,phase), state:'creating' };
    let result, payment, url;
    // A timeout, 5xx, or malformed successful response may have created an upstream order.
    // Without a provider status API, do not create a second one automatically.
    const uncertain = () => {
      const previous = accounts.get(owner);
      if (previous) orderOwners.delete(previous.id);
      order.state = 'uncertain';
      accounts.set(owner,order);
      throw reject('Unverified checkout; reconcile in sandbox dashboard',502);
    };
    try {
      result = await send(api, {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(12000),
        headers:{'Content-Type':'application/json','X-Api-Key':cfg.SUMOPOD_SANDBOX_KEY},
        body:JSON.stringify({order_id:order.id, amount:order.amount, currency:'IDR', expires_in_hours:1, payment_method_type_code:'QRIS'}),
      });
    } catch { return uncertain(); }
    if (!result.ok) {
      // Confirmed request rejection only; other statuses are ambiguous.
      if ([400,401,403,404,422].includes(result.status)) throw reject('SumoPod checkout HTTP ' + result.status,502);
      return uncertain();
    }
    try {
      const body = await result.json();
      payment = body?.data ?? body;
      if (!validPayload(payment,order) || payment.status !== 'pending') return uncertain();
      url = new URL(payment.payment_link_url);
      if (!['https://pay.sumopod.com','https://pay-sandbox.sumopod.com'].includes(url.origin) ||
          url.username || url.password) return uncertain();
    } catch { return uncertain(); }
    const previous = accounts.get(owner);
    if (previous) orderOwners.delete(previous.id);
    Object.assign(order,{payment:payment.payment_id,state:'pending',url:url.href});
    accounts.set(owner,order);
    orderOwners.set(order.id,owner);
    return {url:order.url,plan:order.plan,phase:order.phase,amount:order.amount};
  }

  async function checkout(owner, plan) {
    requireOwner(owner);
    if (!plans.has(plan)) throw reject('Choose a valid plan');
    if (!status(owner).ready) throw reject('Checkout disabled',503);
    const order = accounts.get(owner);
    // No upgrade/downgrade in a fixture session. Test other plans with a fresh session.
    if (order?.state === 'paid') throw reject('A plan is already active',409);
    if (order?.state === 'uncertain') throw reject('Unverified checkout; reconcile before retrying',409);
    if (order?.state === 'pending') {
      if (order.plan !== plan) throw reject('Another plan is pending',409);
      return {url:order.url,plan:order.plan,phase:order.phase,amount:order.amount};
    }
    const existing = creating.get(owner);
    if (existing) {
      if (existing.plan !== plan) throw reject('Another plan is being created',409);
      return existing.promise;
    }
    const promise = create(owner,plan).finally(()=>creating.delete(owner));
    creating.set(owner,{plan,promise});
    return promise;
  }

  function authorized(header) {
    const token = secrets().SUMOPOD_WEBHOOK_TOKEN;
    if (!validToken(token) || typeof header !== 'string') return false;
    const a=Buffer.from(token), b=Buffer.from(header);
    return a.length === b.length && timingSafeEqual(a,b);
  }

  // Only an authenticated webhook listener or verified worker receipt may call receive.
  function receive({event_type,data} = {}) {
    const owner = orderOwners.get(data?.order_id), order = accounts.get(owner);
    if (!order || !validPayload(data,order) || data.payment_id !== order.payment ||
        !terminal.has(data.status) || event_type !== 'payment.' + data.status) return false;
    const next = {completed:'paid',failed:'closed',expired:'closed',refunded:'refunded'}[data.status];
    if (order.state === next) return true;
    // A late completion can never reactivate a failed, expired, or refunded fixture.
    if (order.state === 'pending' || (order.state === 'paid' && next === 'refunded')) {
      order.state = next;
      return true;
    }
    return false;
  }

  async function refresh(owner) {
    requireOwner(owner);
    const order = accounts.get(owner), cfg = secrets();
    // Recheck paid orders too: a verified refund must revoke the active entitlement.
    if (!order || !['pending','paid'].includes(order.state) || !status(owner).webhookReady || !cfg.SUMOPOD_WORKER_URL) return status(owner);
    const endpoint = new URL('/sumopod/status', cfg.SUMOPOD_WORKER_URL);
    if (endpoint.origin !== workerOrigin || endpoint.username || endpoint.password) throw reject('Unknown worker',502);
    const key = createHmac('sha256', cfg.SUMOPOD_WEBHOOK_TOKEN).update(order.id).digest('hex');
    const response = await send(endpoint.href,{
      method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({key}),
    });
    if (response.status === 404) return status(owner);
    if (!response.ok) throw reject('Receipt lookup failed',502);
    const data = await response.json();
    // Prevent a worker response for another receipt or a replaced order from mutating state.
    if (accounts.get(owner) !== order || data?.order_id !== order.id ||
        !receive({event_type:'payment.' + data?.status,data})) throw reject('Unexpected receipt',502);
    return status(owner);
  }
  return {status,checkout,authorized,receive,refresh};
}
