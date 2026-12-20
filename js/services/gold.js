// Gold prices in rupiah per gram, so gold assets follow the market.
// 1. data/gold.json on this same site, written every hour by .github/workflows/gold-price.yml:
//    Antam (Logam Mulia) 1 gram price, sell and buyback, plus the world spot price.
// 2. Fallback: the free currency-api by fawazahmed0 (jsDelivr CDN, Cloudflare mirror), which
//    publishes XAU (1 troy ounce) in IDR once a day. Spot only, no Antam price.
// The last price is kept in IndexedDB (kv 'gold'), so the app still shows values offline.
import * as db from '../core/db.js';
import { state } from '../core/state.js';

const OZ = 31.1034768; // grams in a troy ounce
const MAX_AGE = 3 * 3600 * 1000; // refresh the spot-only fallback at most every 3 hours
const MAX_AGE_LOCAL = 30 * 60 * 1000; // data/gold.json changes hourly
export const KARAT = { 24: 0.9999, 23: 0.958, 22: 0.917, 20: 0.833, 18: 0.75, 17: 0.708, 16: 0.666 };
export const DINAR_GRAMS = 4.25; // 1 gold dinar = 4.25 g of 22 karat (91.7%) gold
export const GOLD_TYPES = [['simpanan','Simpanan'], ['batangan', 'Antam / LM'], ['dinar', 'Dinar'], ['perhiasan', 'Perhiasan']];

const urls = (day) => day
  ? [`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${day}/v1/currencies/xau.min.json`, `https://${day}.currency-api.pages.dev/v1/currencies/xau.min.json`]
  : ['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.min.json', 'https://latest.currency-api.pages.dev/v1/currencies/xau.min.json'];

async function fetchDay(day) {
  for (const u of urls(day)) {
    try {
      const res = await fetch(u, { cache: 'no-store' });
      if (!res.ok) continue;
      const j = await res.json();
      const idr = Number(j?.xau?.idr);
      if (okNum(idr/OZ)) return { source:'currency-api', date:okDate(j.date)||day, perGram:okNum(idr/OZ) };
    } catch {}
  }
  return null;
}
// data/gold.json from our own site; checked like any outside data
const okNum = (v, lo = 1e5, hi = 1e8) => (Number.isFinite(+v) && +v >= lo && +v <= hi ? Math.round(+v) : 0);
const okDate = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '');
async function fetchLocal() {
  try {
    const res = await fetch('data/gold.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const j = await res.json();
    const perGram = okNum(j?.spot?.perGram);
    const a = j?.antam || {};
    const sell = okNum(a.sell), buyback = okNum(a.buyback);
    const antam = sell ? { sell, buyback: buyback && buyback <= sell ? buyback : 0, date: okDate(a.date), estimated: !!a.estimated, source: String(a.source || '').slice(0, 40) } : null;
    if (!perGram && !antam) return null;
    return { perGram, fxDate:okDate(j.spot?.fxDate), usdIdr:okNum(j.spot?.usdIdr,1,1e6), source:String(j?.spot?.source || '').slice(0,60), date:okDate(j?.spot?.date), antam };
  } catch { return null; }
}
const dayBefore = (d) => new Date(Date.parse(d + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);

export const goldPrice = () => state.gold || null;
export const hasGoldAssets = () => (state.assets || []).some(isDynamicGold);
export const isDynamicGold = (x) => x.kind === 'emas' && x.grams > 0 && x.follow !== false;
export const goldTypeOf = (x) => x.goldType || (x.karat && x.karat !== 24 ? 'perhiasan' : 'batangan');
export const antamPrice = () => (state.gold?.antam?.sell ? state.gold.antam : null);
// bars follow Antam's posted price when we have it: "sell" (what Antam asks) or "buyback" (what Antam pays)
export const antamUnit = (x) => { const a = antamPrice(); return a && goldTypeOf(x) === 'batangan' ? (x.basis === 'buyback' && a.buyback ? a.buyback : a.sell) : 0; };

// value of one gold asset: Antam price for bars, otherwise spot price per gram (24K) x purity x shop difference
export function goldValue(x, perGram = state.gold?.perGram) {
  if (!(x.grams > 0)) return null;
  const unit = antamUnit(x);
  if (unit) return Math.round(x.grams * unit);
  if (!perGram) return null;
  const purity = x.goldType === "simpanan" ? x.karat / 24 : KARAT[x.karat || 24] || 1;
  return Math.round(x.grams * perGram * purity * (1 + (Number(x.premium) || 0) / 100));
}

// fetch today's and yesterday's price; returns true when the stored price changed
export async function refreshGold(force = false) {
  state.gold ||= await db.getKV('gold');
  const g = state.gold;
  if (!force && g && Date.now() - g.fetchedAt < (g.antam ? MAX_AGE_LOCAL : MAX_AGE)) return false;
  const local = await fetchLocal();
  let now = local?.perGram ? local : await fetchDay();
  if (!now && local?.antam) now = { perGram:g?.perGram || 0, date:g?.date || "", source:g?.source || "" };
  if (!now) return false;
  let prev = g && g.date && g.date < now.date ? { date: g.date, perGram: g.perGram } : null;
  if (g && g.date === now.date && g.prevPerGram) prev = { date: g.prevDate, perGram: g.prevPerGram };
  if (!prev && !local) prev = await fetchDay(dayBefore(now.date));
  // Antam's previous price, for the daily change: yesterday's sell, or the one kept from before
  // a missing or unreadable file keeps the last Antam price for 2 days, then values fall back to spot
  const keep = g?.antam?.date && Date.now() - Date.parse(g.antam.date + 'T00:00:00+07:00') < 2 * 86400000;
  const antam = local?.antam || (keep ? g.antam : null);
  if (antam) {
    const old = g?.antam;
    if (old && old.date && old.date < antam.date) { antam.prevSell = old.sell; antam.prevBuyback = old.buyback; }
    else if (old && old.date === antam.date) { antam.prevSell = old.prevSell || 0; antam.prevBuyback = old.prevBuyback || 0; }
  }
  state.gold = { fxDate:now.fxDate || "", usdIdr:now.usdIdr || 0, source:now.source || "", perGram: now.perGram, date: now.date, prevPerGram: prev?.perGram || 0, prevDate: prev?.date || '', antam, fetchedAt: Date.now() };
  await db.setKV('gold', state.gold);
  return !g || g.date !== now.date || g.source !== now.source || g.perGram !== now.perGram || g.antam?.sell !== antam?.sell || g.antam?.buyback !== antam?.buyback;
}

// put the current price into every gold asset that follows the market; returns true when a value changed
export function applyGold() {
  let changed = false;
  for (const x of state.assets || []) {
    if (!isDynamicGold(x)) continue;
    const v = goldValue(x);
    const d = antamUnit(x) ? state.gold.antam.date : state.gold.date;
    if (v != null && (v !== x.value || d !== x.priceDate)) { x.value = v; x.priceDate = d; changed = true; }
  }
  return changed;
}
// daily change: of Antam's price for a bar that follows it, else of the spot price
export function goldChange(x) {
  const a = state.gold?.antam;
  if (a && (!x || antamUnit(x))) {
    const buy = x?.basis === 'buyback' && a.buyback;
    const now = buy ? a.buyback : a.sell, before = buy ? a.prevBuyback : a.prevSell;
    if (x || before) return before ? now / before - 1 : 0;
  }
  return state.gold?.prevPerGram ? state.gold.perGram / state.gold.prevPerGram - 1 : 0;
}
