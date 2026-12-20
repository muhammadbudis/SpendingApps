// Fetches today's Antam (Logam Mulia) gold bar price, sell and buyback, per gram, and the world spot
// price, then writes data/gold.json. Run hourly by .github/workflows/gold-price.yml; the app reads
// the file from its own site, so the browser never has to scrape anything.
// No dependencies (Node 20 fetch). Every number is checked against the spot price before it is used:
// a page that changed its layout gives a wrong number, and a wrong number is worse than an old one.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../data/gold.json');
const OZ = 31.1034768;
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
// Antam's 1 g price is normally 8-25% above spot, buyback 0-15% above; outside these the parse is wrong
const SELL_RANGE = [1.0, 1.45];
const BUY_RANGE = [0.9, 1.3];

const rp = (s) => Number(String(s).replace(/[^\d]/g, ''));
const today = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); // WIB

async function get(url, type = 'text') {
  const res = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'id-ID,id;q=0.9' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return type === 'json' ? res.json() : res.text();
}
const text = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');

// ---- parsers (exported for the tests) ----
// logammulia.com/id/harga-emas-hari-ini: a table "Berat | Harga Dasar | Harga (+Pajak...)" with a "1 gr" row
export function parseLmSell(html) {
  const t = text(html);
  const m = t.match(/(?:^|\s)1(?:[.,]0)?\s*gr(?:am)?\s+Rp\.?\s*([\d.]{7,11})/i);
  return m ? rp(m[1]) : 0;
}
// logammulia.com/id/sell/gold: "Harga Buyback ... Rp 2.xxx.000" (per gram)
export function parseLmBuyback(html) {
  const t = text(html);
  const m = t.match(/buyback[^R]{0,80}Rp\.?\s*([\d.]{7,11})/i) || t.match(/pembelian kembali[^R]{0,80}Rp\.?\s*([\d.]{7,11})/i);
  return m ? rp(m[1]) : 0;
}
// harga-emas.org: table row "| 1 | 2.690.000 | 2.372.000 |" (Antam | Pegadaian) plus
// "Update harga LM Antam: 23 Oktober 2026" and "Harga pembelian kembali: Rp2.421.000 /grm"
const BULAN = { januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12 };
export function parseHargaEmasOrg(html) {
  const t = text(html);
  const row = t.match(/(?:^|[\s|])1\s*\|?\s+([\d]{1,2}\.\d{3}\.\d{3})\s*\|?\s+([\d]{1,2}\.\d{3}\.\d{3})/);
  const buy = t.match(/pembelian kembali\s*:?\s*Rp\.?\s*([\d.]{7,11})/i);
  const d = t.match(/Update harga LM Antam\s*:?\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i);
  const mon = d && BULAN[d[2].toLowerCase()];
  return {
    sell: row ? rp(row[1]) : 0,
    buyback: buy ? rp(buy[1]) : 0,
    date: mon ? `${d[3]}-${String(mon).padStart(2, '0')}-${String(d[1]).padStart(2, '0')}` : '',
  };
}

// ---- spot price, rupiah per gram of 24K ----
export async function spot() {
  const tries = [
    async () => { const j = await get('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.min.json', 'json'); return { perGram: j.xau.idr / OZ, source: 'currency-api', date: j.date }; },
    async () => { const j = await get('https://latest.currency-api.pages.dev/v1/currencies/xau.min.json', 'json'); return { perGram: j.xau.idr / OZ, source: 'currency-api', date: j.date }; },
  ];
  // gold-api.com is live (minutes); combine with today's USD->IDR when both answer
  try {
    const [g, u] = await Promise.all([get('https://api.gold-api.com/price/XAU', 'json'), get('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json', 'json')]);
    const time = Date.parse(g.updatedAt);
    if (Number.isFinite(time) && g.price > 0 && u.usd.idr > 0) {
      return {
        perGram: (g.price * u.usd.idr) / OZ, source: 'gold-api.com',
        date: new Date(time + 7 * 3600e3).toISOString().slice(0,10), // WIB
        xauUsd: g.price, usdIdr: u.usd.idr, fxDate: u.date || null,
        fxSource: 'currency-api', xauUpdatedAt: g.updatedAt, gramsPerTroyOunce: OZ,
      };
    }
  } catch (e) { console.warn('gold-api', e.message); }
  for (const f of tries) { try { const s = await f(); if (s.perGram > 0) return s; } catch (e) { console.warn('spot', e.message); } }
  return null;
}

const inRange = (v, s, [lo, hi]) => v > 0 && s > 0 && v / s >= lo && v / s <= hi;
const ageDays = (d) => (Date.parse(today()) - Date.parse(d)) / 864e5;

export async function main() {
  const prev = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => null);
  const s = await spot();
  const sp = s?.perGram || prev?.spot?.perGram || 0;
  const found = { sell: 0, buyback: 0, date: '', source: '' };

  try { const v = parseLmSell(await get('https://www.logammulia.com/id/harga-emas-hari-ini')); if (inRange(v, sp, SELL_RANGE)) Object.assign(found, { sell: v, date: today(), source: 'logammulia.com' }); else console.warn('lm sell rejected', v); } catch (e) { console.warn('lm sell', e.message); }
  try { const v = parseLmBuyback(await get('https://www.logammulia.com/id/sell/gold')); if (inRange(v, sp, BUY_RANGE)) found.buyback = v; else console.warn('lm buyback rejected', v); } catch (e) { console.warn('lm buyback', e.message); }
  if (!found.sell || !found.buyback) {
    try {
      const h = parseHargaEmasOrg(await get('https://harga-emas.org/'));
      const fresh = h.date && ageDays(h.date) <= 2;
      if (!found.sell && fresh && inRange(h.sell, sp, SELL_RANGE)) Object.assign(found, { sell: h.sell, date: h.date, source: 'harga-emas.org' });
      if (!found.buyback && fresh && inRange(h.buyback, sp, BUY_RANGE)) found.buyback = h.buyback;
      if (!fresh) console.warn('harga-emas.org stale', h.date);
    } catch (e) { console.warn('harga-emas.org', e.message); }
  }

  // learned premium over spot, so a day without a readable page still tracks the market
  const ratio = { ...(prev?.ratio || { sell: 1.165, buyback: 1.10 }) }; // defaults seen late Nov 2026
  if (found.sell && sp) ratio.sell = +(found.sell / sp).toFixed(4);
  if (found.buyback && sp) ratio.buyback = +(found.buyback / sp).toFixed(4);
  let antam;
  if (found.sell) {
    antam = { sell: found.sell, buyback: found.buyback || Math.round((sp * ratio.buyback) / 1000) * 1000, date: found.date, source: found.source, estimated: !found.buyback, fetchedAt: new Date().toISOString() };
  } else if (prev?.antam && !prev.antam.estimated && prev.antam.date === today()) {
    antam = prev.antam; // already read today, a later hour just failed
  } else if (sp) {
    antam = { sell: Math.round((sp * ratio.sell) / 1000) * 1000, buyback: Math.round((sp * ratio.buyback) / 1000) * 1000, date: today(), source: 'perkiraan', estimated: true, fetchedAt: new Date().toISOString() };
  }
  if (!sp && !antam) { console.error('no price at all, keeping the old file'); process.exit(prev ? 0 : 1); }
  const out = { updatedAt: new Date().toISOString(), spot: s ? { ...s, perGram: Math.round(s.perGram) } : prev?.spot || null, antam: antam || prev?.antam || null, ratio };
  // only rewrite when a price changed, so the hourly job doesn't make a commit every hour
  const same = prev && JSON.stringify({ ...prev, updatedAt: 0, antam: prev.antam && { ...prev.antam, fetchedAt: 0 } }) === JSON.stringify({ ...out, updatedAt: 0, antam: out.antam && { ...out.antam, fetchedAt: 0 } });
  if (same) { console.log('unchanged'); return; }
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
  console.log('written', JSON.stringify(out));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
