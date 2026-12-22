import { createServer } from 'node:http';
import { auth, store } from './firebase.mjs';
import { service, requireValue } from './core.mjs';

const key = process.env.MIDTRANS_SERVER_KEY;
const home = new URL(process.env.RAGAD_APP_URL);
if (
  !key?.startsWith('SB-Mid-server-') ||
  home.protocol !== 'https:' ||
  !home.pathname.endsWith('/index.html')
)
  throw Error('Use a sandbox key and the HTTPS app URL');
const billing = service({ store, key, finish: home.href + '#settings' });
const requests = new Map();
setInterval(() => requests.clear(), 60000).unref();

createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const path = req.url;
    requireValue(
      req.method === 'POST' && req.headers['content-type']?.split(';')[0] === 'application/json',
      415,
    );
    requireValue(
      ['/api/ragad/notify', '/api/ragad/status', '/api/ragad/checkout', '/api/ragad/refresh'].includes(path),
      404,
    );
    let raw = '';
    for await (const part of req) {
      raw += part;
      requireValue(raw.length <= 65536, 413);
    }
    if (path === '/api/ragad/notify') {
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        requireValue(false);
      }
      requireValue(body && typeof body === 'object');
      await billing.notice(body);
      return res.end('{}');
    }
    requireValue(req.headers.origin === home.origin, 403);
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    requireValue(token, 401);
    const user = await auth.verifyIdToken(token, true).catch(() => null);
    requireValue(user?.email_verified && user.firebase?.sign_in_provider === 'google.com', 401);
    const { uid } = user;
    const n = (requests.get(uid) || 0) + 1;
    requests.set(uid, n);
    requireValue(n <= 20, 429);
    const result = path.endsWith('/checkout')
      ? await billing.checkout(uid)
      : await billing.status(uid, path.endsWith('/refresh'));
    res.end(JSON.stringify(result));
  } catch (error) {
    res.statusCode = [400, 401, 403, 404, 409, 413, 415, 429, 502].includes(error.status)
      ? error.status
      : 503;
    res.end('{"error":"request_failed"}');
  }
}).listen(Number(process.env.PORT || 8787), '127.0.0.1');
