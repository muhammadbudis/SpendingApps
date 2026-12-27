// Hardened Cloudflare Worker storing promo launch waitlist emails in D1.
// Protected by same-origin enforcement, strict validation, parameterized SQL,
// and real server-side Cloudflare Turnstile Siteverify (action: "waitlist").
const MAX_BYTES = 4096;
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PLANS = new Set(['basic', 'premium', 'both']);
const LANGS = new Set(['id', 'en']);
const SEC = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: SEC });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const allowedHost = String(env.ALLOWED_HOST || 'ragad.id').toLowerCase();
    if (url.hostname.toLowerCase() !== allowedHost || url.pathname !== '/api/waitlist') {
      return json({ ok: false, error: 'not-found' }, 404);
    }
    if (request.method.toUpperCase() !== 'POST') {
      return new Response('Method Not Allowed', { status: 405, headers: { ...SEC, Allow: 'POST' } });
    }
    const publicOrigin = `https://${allowedHost}`;
    if (request.headers.get('origin') !== publicOrigin) {
      return json({ ok: false, error: 'forbidden' }, 403);
    }
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
      return json({ ok: false, error: 'bad-content-type' }, 415);
    }
    const declared = Number(request.headers.get('content-length') || 0);
    if (declared > MAX_BYTES) return json({ ok: false, error: 'payload-too-large' }, 413);
    // Enforce the same limit even on chunked requests without Content-Length.
    let data;
    try {
      const reader = request.body?.getReader();
      if (!reader) throw Error('missing body');
      const buf = new Uint8Array(MAX_BYTES);
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (size + value.length > MAX_BYTES) {
          await reader.cancel();
          return json({ ok: false, error: 'payload-too-large' }, 413);
        }
        buf.set(value, size);
        size += value.length;
      }
      data = JSON.parse(new TextDecoder().decode(buf.subarray(0, size)));
    } catch {
      return json({ ok: false, error: 'invalid-json' }, 400);
    }
    const email = String(data?.email || '').trim().toLowerCase();
    const plan = String(data?.plan || 'both').toLowerCase();
    const lang = String(data?.lang || 'id').toLowerCase();
    const token = data?.turnstileToken;

    if (!email || email.length > 254 || !EMAIL_RX.test(email)) {
      return json({ ok: false, error: 'invalid-email' }, 400);
    }
    if (!PLANS.has(plan) || !LANGS.has(lang)) {
      return json({ ok: false, error: 'invalid-input' }, 400);
    }
    if (typeof token !== 'string' || !token.length || token.length > 2048) {
      return json({ ok: false, error: 'verification-required' }, 403);
    }
    const secret = env.TURNSTILE_SECRET;
    if (typeof secret !== 'string' || !secret.trim()) {
      console.error(JSON.stringify({ event: 'waitlist_missing_secret' }));
      return json({ ok: false, error: 'unavailable' }, 503);
    }

    const expectedHosts = new Set(
      String(env.TURNSTILE_HOSTNAMES || allowedHost).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    );
    let verify;
    try {
      const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(10_000),
        body: new URLSearchParams({
          secret,
          response: token,
          remoteip: request.headers.get('cf-connecting-ip') || '',
        }),
      });
      if (!r.ok) throw new Error('siteverify ' + r.status);
      verify = await r.json();
    } catch (err) {
      console.error(JSON.stringify({ event: 'waitlist_siteverify_error', message: String(err?.message || err) }));
      return json({ ok: false, error: 'verification-failed' }, 403);
    }
    if (
      verify?.success !== true ||
      verify?.action !== 'waitlist' ||
      !expectedHosts.has(String(verify?.hostname || '').toLowerCase())
    ) {
      console.warn(JSON.stringify({ event: 'waitlist_turnstile_rejected', codes: verify?.['error-codes'] || [] }));
      return json({ ok: false, error: 'verification-failed' }, 403);
    }

    const now = Date.now();
    try {
      await env.DB.prepare(
        'INSERT INTO waitlist (email, plan, lang, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET plan = excluded.plan, lang = excluded.lang, updated_at = excluded.updated_at',
      ).bind(email, plan, lang, now, now).run();
    } catch {
      // Do not log personal data, tokens, or database error details.
      console.error(JSON.stringify({ event: 'waitlist_write_failed' }));
      return json({ ok: false, error: 'unavailable' }, 503);
    }

    // Constant success response prevents email enumeration.
    return json({ ok: true }, 200);
  },
};
