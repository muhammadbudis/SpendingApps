// Daily gold price in rupiah per gram, so gold assets follow the market.
// Source: the free currency-api by fawazahmed0 (jsDelivr CDN, with a Cloudflare mirror as backup).
// It publishes XAU (1 troy ounce of gold) in IDR once a day; no API key, works from the browser.
// The last price is kept in IndexedDB (kv 'gold'), so the app still shows values offline.
import * as db from '../core/db.js';
import { state } from '../core/state.js';

const OZ = 31.1034768; // grams in a troy ounce
const MAX_AGE = 3 * 3600 * 1000; // refresh at most every 3 hours
export const KARAT = { 24: 0.9999, 23: 0.958, 22: 0.917, 20: 0.833, 18: 0.75, 17: 0.708, 16: 0.666 };
export const DINAR_GRAMS = 4.25; // 1 gold dinar = 4.25 g of 22 karat (91.7%) gold
export const GOLD_TYPES = [['batangan', 'Antam / LM'], ['dinar', 'Dinar'], ['perhiasan', 'Perhiasan']];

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
      if (idr > 0) return { date: j.date || day, perGram: idr / OZ };
    } catch {}
  }
  return null;
}
const dayBefore = (d) => new Date(Date.parse(d + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);

export const goldPrice = () => state.gold || null;
export const hasGoldAssets = () => (state.assets || []).some(isDynamicGold);
export const isDynamicGold = (x) => x.kind === 'emas' && x.grams > 0 && x.follow !== false;

// value of one gold asset at a given price per gram (24K)
export function goldValue(x, perGram = state.gold?.perGram) {
  if (!perGram || !(x.grams > 0)) return null;
  const purity = KARAT[x.karat || 24] || 1;
  return Math.round(x.grams * perGram * purity * (1 + (Number(x.premium) || 0) / 100));
}

// fetch today's and yesterday's price; returns true when the stored price changed
export async function refreshGold(force = false) {
  state.gold ||= await db.getKV('gold');
  const g = state.gold;
  if (!force && g && Date.now() - g.fetchedAt < MAX_AGE) return false;
  const now = await fetchDay();
  if (!now) return false;
  let prev = g && g.date && g.date < now.date ? { date: g.date, perGram: g.perGram } : null;
  if (g && g.date === now.date && g.prevPerGram) prev = { date: g.prevDate, perGram: g.prevPerGram };
  if (!prev) prev = await fetchDay(dayBefore(now.date));
  state.gold = { perGram: now.perGram, date: now.date, prevPerGram: prev?.perGram || 0, prevDate: prev?.date || '', fetchedAt: Date.now() };
  await db.setKV('gold', state.gold);
  return !g || g.perGram !== now.perGram;
}

// put the current price into every gold asset that follows the market; returns true when a value changed
export function applyGold() {
  let changed = false;
  for (const x of state.assets || []) {
    if (!isDynamicGold(x)) continue;
    const v = goldValue(x);
    if (v != null && v !== x.value) { x.value = v; x.priceDate = state.gold.date; changed = true; }
  }
  return changed;
}
export const goldChange = () => (state.gold?.prevPerGram ? state.gold.perGram / state.gold.prevPerGram - 1 : 0);
