// Hardening: everything that comes from outside the app (backup file, cloud sync, imported
// Excel / CSV, the AI receipt reader) is cleaned here before it is stored or rendered.
// Rules: right types, bounded lengths and amounts, no control characters, no prototype keys.

export const LIMITS = {
  text: 200, // note, category, wallet... (characters)
  tags: 20,
  amount: 1e13, // Rp 10 trillion
  items: 200000,
  file: { xlsx: 25e6, json: 50e6, csv: 10e6, image: 25e6 }, // bytes
};
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g; // control + bidi override chars

export const str = (v, max = LIMITS.text) => (v == null ? '' : String(v)).replace(CTRL, '').trim().slice(0, max);
export const amount = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.max(-LIMITS.amount, Math.min(LIMITS.amount, Math.round(n))) : 0; };
export const safeKey = (k) => typeof k === 'string' && k.length <= 400 && !BAD_KEYS.has(k);
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const ID = /^[A-Za-z0-9_-]{1,64}$/;

// a category / wallet icon must be a short emoji, never markup
export const safeIcon = (v) => (typeof v === 'string' && /^[^\s<>&"'`=\\/]{1,8}$/u.test(v) && !/[A-Za-z0-9]/.test(v) ? v : '');

export function cleanTx(t) {
  if (!t || typeof t !== 'object') return null;
  const type = ['expense', 'income', 'transfer'].includes(t.type) ? t.type : '';
  const id = typeof t.id === 'string' && ID.test(t.id) ? t.id : '';
  if (!type || !id || !isDate(t.date)) return null;
  const amt = amount(t.amount);
  if (!amt && t.amount !== 0) return null;
  return {
    ...plain(t),
    id, type, date: t.date, amount: Math.abs(amt),
    time: /^\d{2}:\d{2}$/.test(t.time || '') ? t.time : '',
    category: str(t.category), subcategory: str(t.subcategory),
    wallet: str(t.wallet), toWallet: str(t.toWallet), note: str(t.note, 500),
    tags: Array.isArray(t.tags) ? [...new Set(t.tags.map((g) => str(g, 40)).filter(Boolean))].slice(0, LIMITS.tags) : [],
    createdAt: Number.isFinite(t.createdAt) ? t.createdAt : 0,
  };
}
// one record per id: the last copy wins (it is the newest when lists are merged)
const lastById = (arr) => [...new Map(arr.map((x) => [x.id, x])).values()];
export const cleanItems = (arr) => (Array.isArray(arr) ? lastById(arr.slice(0, LIMITS.items).map(cleanTx).filter(Boolean)) : []);

// { 'Cat::Sub': number } (one month) and { 'YYYY-MM': {...} } (all months)
export function cleanBudget(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [k, v] of Object.entries(obj)) if (safeKey(k)) { const n = amount(v); if (n > 0) out[str(k, 400)] = n; }
  return out;
}
export function cleanMonthBudgets(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [ym, b] of Object.entries(obj)) if (/^\d{4}-\d{2}$/.test(ym)) out[ym] = cleanBudget(b);
  return out;
}
export function cleanCats(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.filter((g) => g && typeof g.name === 'string' && Array.isArray(g.subs)).slice(0, 100).map((g) => ({
    name: str(g.name), type: ['expense', 'income', 'transfer'].includes(g.type) ? g.type : 'expense', hidden: !!g.hidden,
    ...(safeIcon(g.icon) ? { icon: g.icon } : {}),
    subs: g.subs.filter((s) => s && typeof s.name === 'string').slice(0, 300).map((s) => ({ name: str(s.name), hidden: !!s.hidden, ...(safeIcon(s.icon) ? { icon: s.icon } : {}) })),
  })).filter((g) => g.name);
}
export const cleanStrings = (arr, max = 500) => (Array.isArray(arr) ? [...new Set(arr.map((x) => str(x)).filter(Boolean))].slice(0, max) : []);
export function cleanTagGroups(arr) {
  if (!Array.isArray(arr)) return [];
  const names = new Set();
  const out = [];
  for (const g of arr.slice(0, 100)) {
    const name = str(g?.name, 80);
    if (!name || names.has(name)) continue;
    names.add(name);
    out.push({ name, tags: cleanStrings(g.tags, 200).map((tag) => str(tag, 40)).filter(Boolean) });
  }
  return out;
}
export function cleanGoals(arr) {
  if (!Array.isArray(arr)) return [];
  return lastById(arr.filter((g) => g && g.id && g.name).slice(0, 200).map((g) => ({ ...plain(g), id: str(g.id, 64), name: str(g.name), target: amount(g.target), saved: amount(g.saved || 0) })));
}
export function cleanAssets(arr) {
  if (!Array.isArray(arr)) return [];
  return lastById(arr.filter((a) => a && a.id && a.name).slice(0, 1000).map((a) => ({ ...plain(a), id: str(a.id, 64), name: str(a.name), value: amount(a.value) })));
}
// copy of a record keeping only strings / numbers / booleans and small nested lists (e.g. loan history), cleaned
function plain(o, depth = 0) {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (!safeKey(k)) continue;
    const c = value(v, depth);
    if (c !== undefined) out[k] = c;
  }
  return out;
}
function value(v, depth) {
  if (typeof v === 'string') return str(v, 500);
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'boolean' || v === null) return v;
  if (depth >= 2 || typeof v !== 'object') return undefined;
  if (Array.isArray(v)) return v.slice(0, 2000).map((x) => value(x, depth + 1)).filter((x) => x !== undefined);
  return plain(v, depth + 1);
}

// everything that lives in the "meta" document (backup file and cloud sync)
export function cleanMeta(m = {}) {
  return {
    budgets: cleanBudget(m.budgets),
    mbudgets: cleanMonthBudgets(m.mbudgets),
    budgetSubs: m.budgetSubs && typeof m.budgetSubs === 'object' && !Array.isArray(m.budgetSubs)
      ? Object.fromEntries(Object.entries(m.budgetSubs).filter(([k]) => safeKey(k)).map(([k, v]) => [str(k), cleanStrings(v)])) : {},
    tagGroups: cleanTagGroups(m.tagGroups),
    cats: cleanCats(m.cats),
    wallets: cleanStrings(m.wallets),
    goals: cleanGoals(m.goals),
    assets: cleanAssets(m.assets),
  };
}

// refuse files that are too large to be what they claim (zip / memory bombs)
export function checkFile(file, kind) {
  const max = LIMITS.file[kind];
  if (file && max && file.size > max) throw new Error(`File terlalu besar (maks ${Math.round(max / 1e6)} MB).`);
}
// a cell that starts with = + - @ is run as a formula by Excel / Sheets: make it text
export const csvSafe = (v) => { const s = v == null ? '' : String(v); return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; };
