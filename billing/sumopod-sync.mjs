import { validPremium } from './sumopod-worker/premium.mjs';
// One-shot receipt check for the running sandbox. No restart or API key required.
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { join } from 'node:path';
import { homedir } from 'node:os';

const origin = 'http://127.0.0.1:4181';
async function post(url, data, headers = {}) {
  return fetch(url, {
    method:'POST', headers:{'Content-Type':'application/json', ...headers},
    body:JSON.stringify(data), redirect:'error', signal:AbortSignal.timeout(8000)
  });
}
async function sync() {
  const config = parseEnv(readFileSync(join(process.env.LOCALAPPDATA || homedir(),
    'Ragad-Sandbox','sumopod.env'),'utf8'));
  const token = config.SUMOPOD_WEBHOOK_TOKEN;
  const url = process.argv[2] || config.SUMOPOD_WORKER_URL;
  if (!['https://ragad-payment-sandbox.csragad.workers.dev', 'https://ragad-payment-sandbox.csragad.workers.dev/'].includes(url))
    return 'Masukkan URL Worker sandbox yang sudah di-deploy.';
  if (!/^whtok_\S{10,}$/.test(token || '')) return 'Webhook Token belum siap.';
  const current = await post(origin+'/api/ragad/status', {}, {origin});
  if (!current.ok) throw Error();
  const {order,state} = await current.json();
  if (!order || state !== 'pending') return 'Status lokal: '+state;
  const key = createHmac('sha256',token).update(order).digest('hex');
  const receipt = await post(new URL('/sumopod/status',url), {key});
  if (receipt.status === 404) return 'Belum ada notifikasi untuk pesanan ini.';
  if (!receipt.ok) throw Error();
  const data = await receipt.json();
  if (data.order_id !== order || !validPremium(data)) throw Error();
  const result = await post('http://127.0.0.1:8789/sumopod/webhook',
    {event_type:'payment.'+data.status,data}, {'X-Webhook-Token':token});
  if (!result.ok) throw Error();
  return 'Notifikasi diverifikasi. Klik Cek status di Ragad.';
}
sync().then(console.log).catch(()=>{console.error('Gagal memverifikasi status sandbox.');process.exitCode=1;});
