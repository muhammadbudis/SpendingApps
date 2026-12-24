import { createServer } from 'node:http';
import { createSandbox } from './sumopod.mjs';
import { preview } from '../scripts/preview.cjs';

const sandbox = createSandbox();
const host = '127.0.0.1:4181';
function reply(res, code, data = {}) {
  res.writeHead(code, { 'Content-Type':'application/json', 'Cache-Control':'no-store' });
  res.end(JSON.stringify(data));
}

// Only this listener can be forwarded by the temporary tunnel.
createServer({ maxHeaderSize: 8192, requestTimeout: 10000 }, async (req,res) => {
  if (req.method !== 'POST' || req.url !== '/sumopod/webhook') return reply(res,404);
  if (!sandbox.authorized(req.headers['x-webhook-token'])) return reply(res,401);
  try {
    let length = 0;
    const chunks = [];
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 16384) return reply(res,413);
      chunks.push(chunk);
    }
    const ok = sandbox.receive(JSON.parse(Buffer.concat(chunks).toString()));
    reply(res,ok ? 200 : 400);
  } catch { reply(res,400); }
}).listen(8789,'127.0.0.1');

createServer(async (req,res) => {
  if (req.headers.host !== host) return reply(res,403);
  res.setHeader('X-Frame-Options','DENY');
  if (!req.url.startsWith('/api/')) return preview(req,res,'sumopod-local');
  if (req.headers.origin !== 'http://'+host || req.method !== 'POST' ||
      req.headers['content-type'] !== 'application/json') return reply(res,403);
  if (req.url === '/api/ragad/status') return reply(res,200,sandbox.status());
  if (req.url === '/api/ragad/refresh') {
    try { return reply(res,200,await sandbox.refresh()); } catch { return reply(res,502); }
  }
  if (req.url !== '/api/ragad/checkout') return reply(res,404);
  try { reply(res,200,await sandbox.checkout()); } catch { reply(res,502); }
}).listen(4181,'127.0.0.1',()=>console.log('Ragad test: http://'+host+'/index.html#settings'));
