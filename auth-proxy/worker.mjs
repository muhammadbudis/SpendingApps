// Hardened Cloudflare Worker proxy for first-party Firebase Auth on ragad.id.
// Proxies ONLY /__/auth/* and /__/firebase/* to the pinned upstream auth origin
// so Google Sign-In displays "ragad.id" instead of "*.firebaseapp.com".
const UPSTREAM_HOST = 'spending-tracker-eee48.firebaseapp.com';
const UPSTREAM_ORIGIN = `https://${UPSTREAM_HOST}`;
const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST']);
const FORWARD_HEADERS = [
  'accept',
  'accept-language',
  'content-type',
  'cookie',
  'origin',
  'referer',
  'user-agent',
];
const MAX_POST_BYTES = 64 * 1024;
const MAX_VERIFY_BYTES = 4 * 1024;
const ALLOWED_TURNSTILE_ACTIONS = new Set(['login']);
const UNSAFE_PATH_RX = /(\\|%5c|%2f|%00|\.\.|%2e%2e)/i;

function jsonResp(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    },
  });
}

async function handleTurnstileVerify(request, env, allowedHost) {
  if (request.method.toUpperCase() !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
  }
  const publicOrigin = `https://${allowedHost}`;
  const origin = request.headers.get('origin');
  if (origin !== publicOrigin) {
    return jsonResp({ ok: false, error: 'forbidden' }, 403);
  }
  const ct = (request.headers.get('content-type') || '').toLowerCase();
  if (!ct.startsWith('application/json')) {
    return jsonResp({ ok: false, error: 'bad-content-type' }, 415);
  }
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_VERIFY_BYTES) {
    return jsonResp({ ok: false, error: 'payload-too-large' }, 413);
  }
  const raw = await request.arrayBuffer();
  if (raw.byteLength > MAX_VERIFY_BYTES) {
    return jsonResp({ ok: false, error: 'payload-too-large' }, 413);
  }
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(raw)); } catch {
    return jsonResp({ ok: false, error: 'invalid-json' }, 400);
  }
  const token = payload?.token;
  const action = typeof payload?.action === 'string' ? payload.action : '';
  const expectedHostnames = new Set(
    String(env?.TURNSTILE_HOSTNAMES || allowedHost)
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  );
  if (
    typeof token !== 'string' ||
    token.length === 0 ||
    token.length > 2048 ||
    !ALLOWED_TURNSTILE_ACTIONS.has(action) ||
    expectedHostnames.size === 0
  ) {
    return jsonResp({ ok: false, error: 'forbidden' }, 403);
  }
  const secret = env?.TURNSTILE_SECRET;
  if (typeof secret !== 'string' || !secret.trim()) {
    console.error(JSON.stringify({ event: 'turnstile_missing_secret' }));
    return jsonResp({ ok: false, error: 'unavailable' }, 503);
  }
  let result;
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
    if (!r.ok) throw new Error(`siteverify ${r.status}`);
    result = await r.json();
  } catch (err) {
    console.error(JSON.stringify({ event: 'turnstile_upstream_error', message: String(err?.message || err) }));
    return jsonResp({ ok: false, error: 'forbidden' }, 403);
  }
  const returnedHost = String(result?.hostname || '').toLowerCase();
  if (
    result?.success !== true ||
    result?.action !== action ||
    !expectedHostnames.has(returnedHost)
  ) {
    const codes = Array.isArray(result?.['error-codes']) ? result['error-codes'] : [];
    console.warn(JSON.stringify({ event: 'turnstile_rejected', action, returnedHost, codes }));
    return jsonResp({ ok: false, error: 'forbidden' }, 403);
  }
  return jsonResp({ ok: true }, 200);
}

function isAllowedPath(rawPathname) {
  if (UNSAFE_PATH_RX.test(rawPathname)) return false;
  return rawPathname.startsWith('/__/auth/') || rawPathname.startsWith('/__/firebase/');
}

function securityHeaders(baseHeaders, pathname, publicOrigin) {
  const headers = new Headers(baseHeaders);
  headers.delete('content-security-policy-report-only');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');

  if (pathname.startsWith('/__/auth/')) {
    headers.set('Cache-Control', 'no-store, max-age=0');
    if (pathname === '/__/auth/iframe' || pathname.startsWith('/__/auth/iframe/')) {
      headers.delete('x-frame-options');
      headers.set('Content-Security-Policy', `frame-ancestors 'self' ${publicOrigin}`);
    } else {
      headers.set('X-Frame-Options', 'DENY');
    }
  }

  // Rewrite only exact upstream redirects back to the first-party origin.
  const location = headers.get('location');
  if (location && location.startsWith(`${UPSTREAM_ORIGIN}/`)) {
    headers.set('location', `${publicOrigin}${location.slice(UPSTREAM_ORIGIN.length)}`);
  }

  // Rewrite Set-Cookie Domain attributes to host-only cookies on ragad.id.
  const cookies = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
  if (cookies.length) {
    headers.delete('set-cookie');
    for (const c of cookies) {
      const cleaned = c
        .replace(/;\s*domain=[^;]*/gi, '')
        .replace(/;\s*secure/gi, '')
        .replace(/;\s*samesite=[^;]*/gi, '') + '; Secure; SameSite=Lax';
      headers.append('set-cookie', cleaned);
    }
  }
  return headers;
}

export default {
  async fetch(request, env) {
    const method = request.method.toUpperCase();
    if (!ALLOWED_METHODS.has(method)) {
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD, POST' } });
    }

    const url = new URL(request.url);
    const allowedHost = (env?.ALLOWED_HOST || 'ragad.id').toLowerCase();
    if (url.hostname.toLowerCase() !== allowedHost) {
      return new Response('Not Found', { status: 404 });
    }

    // Check raw path slice before normalization to block encoded traversal tricks.
    const schemeEnd = request.url.indexOf('://');
    const pathStart = schemeEnd >= 0 ? request.url.indexOf('/', schemeEnd + 3) : -1;
    const rawPathAndQuery = pathStart >= 0 ? request.url.slice(pathStart) : '/';
    const rawPathname = rawPathAndQuery.split(/[?#]/, 1)[0];
    if (!isAllowedPath(rawPathname) || !isAllowedPath(url.pathname)) {
      return new Response('Not Found', { status: 404 });
    }

    if (url.pathname === '/__/auth/verify-turnstile') {
      return handleTurnstileVerify(request, env, allowedHost);
    }

    const outHeaders = new Headers();
    for (const name of FORWARD_HEADERS) {
      const value = request.headers.get(name);
      if (value) outHeaders.set(name, value);
    }
    outHeaders.set('host', UPSTREAM_HOST);

    let body;
    if (method === 'POST') {
      const declared = Number(request.headers.get('content-length') || 0);
      if (declared > MAX_POST_BYTES) {
        return new Response('Payload Too Large', { status: 413 });
      }
      const buf = await request.arrayBuffer();
      if (buf.byteLength > MAX_POST_BYTES) {
        return new Response('Payload Too Large', { status: 413 });
      }
      body = buf;
    }

    const target = `${UPSTREAM_ORIGIN}${url.pathname}${url.search}`;
    const upstream = await fetch(target, {
      method,
      headers: outHeaders,
      body,
      redirect: 'manual',
    });

    const publicOrigin = `https://${allowedHost}`;
    const respHeaders = securityHeaders(upstream.headers, url.pathname, publicOrigin);
    return new Response(method === 'HEAD' ? null : upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: respHeaders,
    });
  },
};
