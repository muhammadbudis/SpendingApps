import { validPlanPayment, validPremium, qrisFee } from './premium.mjs';
import { DurableObject } from 'cloudflare:workers';

const orderPattern = /^RAGAD-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const encoder = new TextEncoder();
const json = (status, result = {}) => Response.json(result, {
  status, headers: { 'Cache-Control': 'no-store' },
});

const TERMINAL_EVENTS = new Set(['completed', 'failed', 'expired', 'refunded']);

// Use an order-specific lookup key. The webhook token never travels back to the Worker on reads.
async function lookupKey(token, id) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(token),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(id));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) throw Error();
  const buffer = new Uint8Array(16384);
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value.length + size > buffer.length) throw Error();
    buffer.set(value, size);
    size += value.length;
  }
  return JSON.parse(new TextDecoder().decode(buffer.subarray(0, size)));
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const token = env.SUMOPOD_WEBHOOK_TOKEN;
    const configured = /^whtok_\S{10,}$/.test(token || '');
    const sandbox = String(env.RAGAD_PRODUCTION || '').toLowerCase() !== 'true';
    const configuredFee = Number.isSafeInteger(Number(env.SUMOPOD_QRIS_FEE)) && Number(env.SUMOPOD_QRIS_FEE) >= 0
      ? Number(env.SUMOPOD_QRIS_FEE)
      : (sandbox ? qrisFee : null);

    if (request.method === 'GET' && path === '/health') {
      return json(200, { sandbox, configured, plans: ['basic', 'premium'] });
    }
    if (request.method !== 'POST' || !['/sumopod/webhook', '/sumopod/status'].includes(path)) {
      return json(404);
    }
    if (!configured) return json(503);

    const lookup = path === '/sumopod/status';
    if (!lookup) {
      const supplied = encoder.encode(request.headers.get('X-Webhook-Token') || '');
      const expected = encoder.encode(token);
      if (expected.length !== supplied.length || !crypto.subtle.timingSafeEqual(expected, supplied)) {
        return json(401);
      }
    }
    let body;
    try { body = await readBody(request); } catch { return json(400); }
    if (lookup) {
      if (typeof body?.key !== 'string' || !/^[a-f0-9]{64}$/.test(body.key)) return json(400);
      const receipt = await env.RECEIPTS.getByName(body.key).readReceipt();
      return receipt ? json(200, receipt) : json(404);
    }
    // The dashboard connectivity check has no order. Never store it as a receipt.
    if (body?.event_type === 'payment.test') return json(200, { test: true });
    const data = body?.data;
    if (typeof data?.order_id !== 'string' || !orderPattern.test(data.order_id)) return json(400);
    const { order_id, payment_id, amount, status } = data;
    if (
      typeof payment_id !== 'string' ||
      !/^[\w-]{1,128}$/.test(payment_id) ||
      (data.currency != null && data.currency !== 'IDR') ||
      (data.payment_method != null && String(data.payment_method).toLowerCase() !== 'qris') ||
      !TERMINAL_EVENTS.has(status) ||
      body.event_type !== 'payment.' + status
    ) {
      return json(400);
    }

    // In sandbox mode, keep strict Premium-only compatibility for existing sandbox tests unless
    // multi-plan mode is explicitly enabled via env.ALLOW_MULTI_PLAN === 'true'.
    const allowMulti = String(env.ALLOW_MULTI_PLAN || '').toLowerCase() === 'true';
    const matched = allowMulti ? validPlanPayment(data, configuredFee) : (validPremium(data) ? { tier: 'premium', phase: 'regular', base: 59000 } : null);
    if (!matched) return json(400);

    const recordPayload = {
      order_id,
      payment_id,
      amount,
      status,
      ...(allowMulti ? { plan: matched.tier, phase: matched.phase } : {}),
      ...(amount === matched.base + (configuredFee || 0) && configuredFee > 0 ? { fee: data.fee, net_amount: data.net_amount } : {}),
    };
    const key = await lookupKey(token, order_id);
    const accepted = await env.RECEIPTS.getByName(key).record(recordPayload);
    return json(accepted ? 200 : 409, { accepted });
  },
};

// Idempotent terminal receipts. Refund may transition a prior completed receipt to revoked;
// all other conflicting transitions are rejected with 409.
export class Receipt extends DurableObject {
  async record(data) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const prior = await this.readReceipt();
      if (prior) {
        if (prior.payment_id !== data.payment_id || prior.amount !== data.amount) return false;
        if (prior.status === data.status) return true;
        // Allow completed -> refunded so verified refunds revoke access cleanly.
        if (prior.status === 'completed' && data.status === 'refunded') {
          const expires = Date.now() + 30 * 86400000;
          await this.ctx.storage.setAlarm(expires);
          await this.ctx.storage.put('receipt', { data: { ...prior, status: 'refunded' }, expires });
          return true;
        }
        return false;
      }
      const expires = Date.now() + 86400000;
      await this.ctx.storage.setAlarm(expires);
      await this.ctx.storage.put('receipt', { data, expires });
      return true;
    });
  }
  async readReceipt() {
    const entry = await this.ctx.storage.get('receipt');
    return entry && entry.expires > Date.now() ? entry.data : null;
  }
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
