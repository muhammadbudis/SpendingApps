// Hardened Cloudflare Worker gateway for built-in Ragad AI Chat + Coin Ledger.
// - Provider: Cloudflare Workers AI (env.AI), zero browser API keys.
// - Auth: Verifies Firebase Auth RS256 ID tokens via Google's official JWKs.
// - Billing safety: Exact-once 5 free starter coins, atomic D1 deduction,
//   automatic refund on AI failure, and global daily hard cap.
import { dailyNeuronLimit, estimateNeurons, measuredNeurons, reserveNeuronBudget, adjustNeuronBudget } from './budget.mjs';
const JWK_URL = 'https://www.googleapis.com/robot/v1/metadata/jwk/securetoken@system.gserviceaccount.com';
const MAX_BODY_BYTES = 8 * 1024;
const MAX_PROMPT_CHARS = 1000;
const SEC = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: SEC });

let jwkCache = { keys: new Map(), expiresAt: 0 };

function b64urlToBytes(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob((str + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function b64urlToJson(str) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(str)));
}

async function getJwkKey(kid) {
  const now = Date.now();
  if (jwkCache.expiresAt <= now || !jwkCache.keys.has(kid)) {
    const res = await fetch(JWK_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error('jwk_fetch_failed');
    const cc = res.headers.get('cache-control') || '';
    const maxAgeMatch = cc.match(/max-age=(\d+)/i);
    const ttlMs = (maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 86400) : 3600) * 1000;
    const data = await res.json();
    const map = new Map();
    for (const jwk of data.keys || []) {
      if (jwk.kid && jwk.kty === 'RSA') map.set(jwk.kid, jwk);
    }
    jwkCache = { keys: map, expiresAt: now + ttlMs };
  }
  return jwkCache.keys.get(kid) || null;
}

async function verifyFirebaseToken(request, projectId) {
  const auth = request.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header, payload;
  try {
    header = b64urlToJson(parts[0]);
    payload = b64urlToJson(parts[1]);
  } catch { return null; }

  const nowSec = Math.floor(Date.now() / 1000);
  const issuer = `https://securetoken.google.com/${projectId}`;
  if (
    header?.alg !== 'RS256' ||
    typeof header?.kid !== 'string' ||
    payload?.aud !== projectId ||
    payload?.iss !== issuer ||
    typeof payload?.sub !== 'string' ||
    !payload.sub.length ||
    payload.sub.length > 128 ||
    !Number.isFinite(payload?.exp) || payload.exp <= nowSec ||
    !Number.isFinite(payload?.iat) || payload.iat > nowSec + 60
  ) {
    return null;
  }

  const jwk = await getJwkKey(header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const sig = b64urlToBytes(parts[2]);
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, signingInput);
  return valid ? { uid: payload.sub, emailVerified: !!payload.email_verified } : null;
}

function safeMoney(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(-1e12, Math.min(1e12, Math.round(n))) : null;
}

function cleanHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-6)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 600) }))
    .filter((m) => m.content.length > 0);
}

function cleanContext(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  for (const k of ['income', 'expense', 'remaining', 'dailyGuide', 'daysLeft', 'payday']) {
    const val = safeMoney(raw[k]);
    if (val !== null) out[k] = val;
  }
  return out;
}

async function ensureWallet(env, uid, starterCoins) {
  const now = Date.now();
  const ref = `starter:${uid}`;
  // Exact-once starter grant using UNIQUE ref_id and INSERT OR IGNORE.
  const ledgerRes = await env.DB.prepare(
    'INSERT OR IGNORE INTO ai_ledger (id, uid, delta, kind, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(crypto.randomUUID(), uid, starterCoins, 'grant', ref, now).run();

  if (ledgerRes.meta?.changes === 1) {
    await env.DB.prepare(
      'INSERT INTO ai_wallets (uid, coins, created_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(uid) DO UPDATE SET coins = coins + excluded.coins, updated_at = excluded.updated_at',
    ).bind(uid, starterCoins, now, now).run();
  }
  const row = await env.DB.prepare('SELECT coins FROM ai_wallets WHERE uid = ?').bind(uid).first();
  return Number(row?.coins ?? 0);
}

async function spendOneCoin(env, uid) {
  const now = Date.now();
  const ref = `spend:${crypto.randomUUID()}`;
  const res = await env.DB.prepare(
    'UPDATE ai_wallets SET coins = coins - 1, updated_at = ? WHERE uid = ? AND coins >= 1',
  ).bind(now, uid).run();
  if (res.meta?.changes !== 1) return null;
  await env.DB.prepare(
    'INSERT INTO ai_ledger (id, uid, delta, kind, ref_id, created_at) VALUES (?, ?, -1, ?, ?, ?)',
  ).bind(crypto.randomUUID(), uid, 'spend', ref, now).run();
  return ref;
}

async function refundOneCoin(env, uid, spendRef) {
  const now = Date.now();
  const ref = `refund:${spendRef}`;
  const ledgerRes = await env.DB.prepare(
    'INSERT OR IGNORE INTO ai_ledger (id, uid, delta, kind, ref_id, created_at) VALUES (?, ?, 1, ?, ?, ?)',
  ).bind(crypto.randomUUID(), uid, 'refund', ref, now).run();
  if (ledgerRes.meta?.changes === 1) {
    await env.DB.prepare(
      'UPDATE ai_wallets SET coins = coins + 1, updated_at = ? WHERE uid = ?',
    ).bind(now, uid).run();
  }
}

async function checkDailyCap(env, maxDaily, day) {
  await env.DB.prepare(
    'INSERT OR IGNORE INTO ai_daily_usage (day, calls) VALUES (?, 0)',
  ).bind(day).run();
  const res = await env.DB.prepare(
    'UPDATE ai_daily_usage SET calls = calls + 1 WHERE day = ? AND calls < ?',
  ).bind(day, maxDaily).run();
  return res.meta?.changes === 1;
}

async function releaseDailyCap(env, day) {
  await env.DB.prepare(
    'UPDATE ai_daily_usage SET calls = MAX(0, calls - 1) WHERE day = ?',
  ).bind(day).run();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const allowedHost = String(env.ALLOWED_HOST || 'ragad.id').toLowerCase();
    if (url.hostname.toLowerCase() !== allowedHost) return json({ ok: false, error: 'not-found' }, 404);

    const origin = request.headers.get('origin');
    const isMutating = request.method.toUpperCase() === 'POST';
    if (isMutating && origin !== `https://${allowedHost}`) {
      return json({ ok: false, error: 'forbidden' }, 403);
    }

    const projectId = String(env.FIREBASE_PROJECT_ID || 'spending-tracker-eee48');
    const starterCoins = Math.max(0, Math.min(20, Number(env.STARTER_COINS || 5)));
    const maxDaily = Math.max(10, Number(env.MAX_DAILY_CALLS || 500));
    const model = String(env.AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast');

    let user;
    try { user = await verifyFirebaseToken(request, projectId); } catch {
      return json({ ok: false, error: 'auth-unavailable' }, 503);
    }
    if (!user) return json({ ok: false, error: 'unauthorized' }, 401);

    if (url.pathname === '/api/ai/balance' && request.method.toUpperCase() === 'GET') {
      const coins = await ensureWallet(env, user.uid, starterCoins);
      return json({
        ok: true,
        coins,
        starterCoins,
        aiEnabled: String(env.AI_ENABLED || 'true').toLowerCase() === 'true',
        topupReady: false,
      });
    }

    if (url.pathname === '/api/ai/chat' && isMutating) {
      if (String(env.AI_ENABLED || 'true').toLowerCase() !== 'true') {
        return json({ ok: false, error: 'ai-disabled' }, 503);
      }
      if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
        return json({ ok: false, error: 'bad-content-type' }, 415);
      }
      const declared = Number(request.headers.get('content-length') || 0);
      if (declared > MAX_BODY_BYTES) return json({ ok: false, error: 'payload-too-large' }, 413);
      const buf = await request.arrayBuffer();
      if (buf.byteLength > MAX_BODY_BYTES) return json({ ok: false, error: 'payload-too-large' }, 413);

      let body;
      try { body = JSON.parse(new TextDecoder().decode(buf)); } catch {
        return json({ ok: false, error: 'invalid-json' }, 400);
      }
      const prompt = String(body?.message || '').trim().slice(0, MAX_PROMPT_CHARS);
      const lang = body?.lang === 'en' ? 'en' : 'id';
      const context = cleanContext(body?.context);
      const history = cleanHistory(body?.history);
      if (!prompt) return json({ ok: false, error: 'empty-message' }, 400);

      const system = lang === 'en'
        ? 'You are Ragad Assistant, a concise, practical household budgeting helper for Indonesian families (amounts in IDR). Answer in clear English, max 160 words, plain text. Only use the summary figures provided. Never give investment advice, tax advice, legal advice, or religious rulings (fatwa). Never ask for passwords, bank credentials, or API keys.'
        : 'Kamu adalah Asisten Ragad, pembantu anggaran rumah tangga yang singkat, praktis, dan ramah untuk keluarga Indonesia (nominal dalam Rupiah/IDR). Jawab dalam Bahasa Indonesia yang jelas, maksimal 160 kata, teks polos tanpa tabel markdown. Gunakan hanya ringkasan angka yang diberikan. Jangan memberi nasihat investasi, pajak, hukum, atau fatwa zakat. Jangan pernah meminta kata sandi, akses bank, atau kunci API.';

      const userContent = Object.keys(context).length
        ? `Ringkasan bulan ini (IDR): ${JSON.stringify(context)}\n\nPertanyaan pengguna: ${prompt}`
        : prompt;

      const messages = [{ role: 'system', content: system }, ...history, { role: 'user', content: userContent }];
      const maxTokens = 450;
      const day = new Date().toISOString().slice(0,10);
      const budget = dailyNeuronLimit(env.AI_DAILY_NEURONS);
      const reserved = estimateNeurons(model,messages,maxTokens);
      if(!reserved || !budget) return json({ok:false,error:'ai-disabled'},503);
      await ensureWallet(env,user.uid,starterCoins);
      if(!await checkDailyCap(env,maxDaily,day))return json({ok:false,error:'daily-limit'},429);
      if(!await reserveNeuronBudget(env.DB,day,reserved,budget)){
        await releaseDailyCap(env,day);
        return json({ok:false,error:'daily-limit'},429);
      }
      const spendRef=await spendOneCoin(env,user.uid);
      if(!spendRef){
        await adjustNeuronBudget(env.DB,day,reserved,0);
        await releaseDailyCap(env,day);
        return json({ok:false,error:'insufficient-coins',coins:0},402);
      }

      try {
        const result = await env.AI.run(model, {
          messages,
          max_tokens: maxTokens,
          temperature: 0.4,
        });
        const reply = String(result?.response || result?.choices?.[0]?.message?.content || '').trim();
        if (!reply) throw new Error('empty_ai_response');
        const measured=measuredNeurons(model,result?.usage);
        // A missing/invalid usage report leaves the conservative reservation intact.
        if(measured!==null)await adjustNeuronBudget(env.DB,day,reserved,measured).catch(()=>{});
        const wallet = await env.DB.prepare('SELECT coins FROM ai_wallets WHERE uid = ?').bind(user.uid).first();
        return json({ ok: true, reply, coins: Number(wallet?.coins ?? 0) });
      } catch (err) {
        console.error('ai_run_error'); // no prompt or upstream detail in logs
        await refundOneCoin(env, user.uid, spendRef);
        // Unknown whether provider consumed inference: keep request and neuron reservation.
        // Coins are still refunded to the customer.
        const wallet = await env.DB.prepare('SELECT coins FROM ai_wallets WHERE uid = ?').bind(user.uid).first();
        return json({ ok: false, error: 'ai-unavailable', coins: Number(wallet?.coins ?? 0) }, 502);
      }
    }

    return json({ ok: false, error: 'not-found' }, 404);
  },
};
