import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createSandbox } from './sumopod.mjs';
import { preview } from '../scripts/preview.cjs';

const cookieName = 'ragad-sandbox-session';
function reply(res, code, data = {}) {
  res.writeHead(code, {'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function readBody(req, limit = 4096) {
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit) throw Object.assign(new Error('Body too large'),{status:413});
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString()); } catch { throw Object.assign(new Error('Invalid body'),{status:400}); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Object.assign(new Error('Invalid body'),{status:400});
  return body;
}
function sessionCookie(req) {
  const token = String(req.headers.cookie || '').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  return /^[0-9a-f-]{36}$/.test(token || '') ? token : null;
}

// Injectable HTTP listeners for deterministic tests; no service or key is needed.
export function localServers(sandbox = createSandbox(), getHost = () => '127.0.0.1:4181') {
  const sessions = new Set();
  const webhook = createServer({maxHeaderSize:8192,requestTimeout:10000},async(req,res)=>{
    if (req.method !== 'POST' || req.url !== '/sumopod/webhook') return reply(res,404);
    if (!sandbox.authorized(req.headers['x-webhook-token'])) return reply(res,401);
    try { return reply(res,sandbox.receive(await readBody(req,16384)) ? 200 : 400); }
    catch(e) { return reply(res,e.status === 413 ? 413 : 400); }
  });
  const app = createServer({maxHeaderSize:8192,requestTimeout:15000},async(req,res)=>{
    const host = getHost();
    if (req.headers.host !== host) return reply(res,403);
    res.setHeader('X-Frame-Options','DENY');
    const path = new URL(req.url,'http://'+host).pathname;
    let session = sessionCookie(req);
    if (!path.startsWith('/api/')) {
      if (req.method === 'GET' && ['/','/index.html'].includes(path) && !sessions.has(session)) {
        // Local browser identity is an opaque server-issued fixture cookie. No Firebase account.
        // Clear cookies/open Incognito for another fixture; never reuse these sessions in production.
        if (sessions.size >= 128) return reply(res,503);
        session = randomUUID(); sessions.add(session);
        res.setHeader('Set-Cookie',cookieName+'='+session+'; HttpOnly; SameSite=Strict; Path=/');
      }
      return preview(req,res,'sumopod-local');
    }
    if (req.headers.origin !== 'http://'+host || req.method !== 'POST' ||
        req.headers['content-type'] !== 'application/json') return reply(res,403);
    if (!sessions.has(session)) return reply(res,401);
    try {
      const body = await readBody(req);
      if (path === '/api/ragad/status' || path === '/api/ragad/refresh') {
        if (Object.keys(body).length) return reply(res,400);
        return reply(res,200,path.endsWith('/status') ? sandbox.status(session) : await sandbox.refresh(session));
      }
      if (path !== '/api/ragad/checkout') return reply(res,404);
      // Do not accept price, phase, UID, order ID, or other browser-supplied fields.
      if (Object.keys(body).length !== 1 || typeof body.plan !== 'string') return reply(res,400);
      return reply(res,200,await sandbox.checkout(session,body.plan));
    } catch(e) {
      return reply(res,[400,401,409,413,502,503].includes(e.status) ? e.status : 502);
    }
  });
  return {app,webhook};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = '127.0.0.1:4181';
  const {app,webhook}=localServers();
  // Only the webhook listener can be forwarded by a temporary tunnel.
  webhook.listen(8789,'127.0.0.1');
  app.listen(4181,'127.0.0.1',()=>console.log('Ragad test: http://'+host+'/index.html#settings'));
}
