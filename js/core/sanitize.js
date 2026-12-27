import { trackerData, cleanGiving } from './tracker-data.js';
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
  const extra=plain(t);
  for (const key of ['zis','recipient','asnaf','haulRef']) if (t.zis) delete extra[key];
  const amt = amount(t.amount);
  if (!amt && t.amount !== 0) return null;
  return {
    ...extra, ...cleanGiving(t),
    id, type, date: t.date, amount: Math.abs(amt),
    time: /^\d{2}:\d{2}$/.test(t.time || '') ? t.time : '',
    category: str(t.category), subcategory: str(t.subcategory),
    wallet: str(t.wallet), toWallet: str(t.toWallet), note: str(t.note, 500),
    tags: Array.isArray(t.tags) ? [...new Set(t.tags.map((g) => str(g, 40)).filter(Boolean))].slice(0, LIMITS.tags) : [],
    createdAt: Number.isFinite(t.createdAt) ? t.createdAt : 0,
    ...(t.privacy === 'private' || t.privacy === 'shared' ? { privacy: t.privacy } : {}),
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

export function cleanZakatConfig(value) {
  const v = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const rice = Number(v.fitrahRiceKg);
  const haul = new Date(`${v.haulStart || ''}T00:00:00Z`);
  const haulStart = isDate(v.haulStart) && !Number.isNaN(haul.getTime()) && haul.toISOString().slice(0, 10) === v.haulStart ? v.haulStart : '';
  const eid = new Date(`${v.fitrahEidDate || ''}T00:00:00Z`);
  const fitrahEidDate = isDate(v.fitrahEidDate) && !Number.isNaN(eid.getTime()) && eid.toISOString().slice(0, 10) === v.fitrahEidDate ? v.fitrahEidDate : '';
  const prayer = typeof v.fitrahPrayerTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.fitrahPrayerTime) ? v.fitrahPrayerTime : '';
  return {
    ...trackerData(v),
    goldPricePerGram: Math.max(0, amount(v.goldPricePerGram)),
    deductibleDebt: Math.max(0, amount(v.deductibleDebt)),
    otherZakatableAssets: Math.max(0, amount(v.otherZakatableAssets)),
    haulStart,
    fitrahPeople: Math.max(1, Math.min(100, amount(v.fitrahPeople) || 1)),
    fitrahRiceKg: Number.isFinite(rice) && rice > 0 ? Math.round(Math.max(0.1, Math.min(10, rice)) * 100) / 100 : 2.5,
    fitrahRate: Math.max(0, amount(v.fitrahRate)),
    fitrahEidDate,
    fitrahPrayerTime: prayer,
    fitrahReminderEnabled: v.fitrahReminderEnabled !== false,
  };
}

export function cleanFamilyData(value) {
  const v = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const records = (arr, limit, clean) => lastById((Array.isArray(arr) ? arr : []).slice(0, limit).map(clean).filter(Boolean));
  const validId = (id) => typeof id === 'string' && ID.test(id) ? id : '';
  const validDate = date => calendarDate(date) ? date : '';
  const validTime = (time) => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : '';
  const safeUrl = (raw) => {
    try {
      const url = new URL(String(raw || ''));
      return ['http:', 'https:'].includes(url.protocol) ? url.href.slice(0, 500) : '';
    } catch { return ''; }
  };
  return {
    events: records(v.events, 50, (x) => {
      const id = validId(x?.id), title = str(x?.title, 120), date = validDate(x?.date);
      if (!id || !title || !date) return null;
      return { id, title, date, time: validTime(x.time), kind: ['family', 'appointment', 'school', 'other'].includes(x.kind) ? x.kind : 'family', note: str(x.note, 500) };
    }),
    maintenance: records(v.maintenance, 50, (x) => {
      const id = validId(x?.id), title = str(x?.title, 120), dueDate = validDate(x?.dueDate);
      if (!id || !title || !dueDate) return null;
      return {
        id, title, dueDate, repeat: ['none', 'monthly', 'yearly'].includes(x.repeat) ? x.repeat : 'none',
        assignee: str(x.assignee, 80), cost: Math.max(0, amount(x.cost)), note: str(x.note, 500),
        completed: !!x.completed, completedAt: validDate(x.completedAt), lastCompleted: validDate(x.lastCompleted),
      };
    }),
    moments: records(v.moments, 50, (x) => {
      const id = validId(x?.id), title = str(x?.title, 120), date = validDate(x?.date);
      return id && title && date ? { id, title, date, note: str(x.note, 700) } : null;
    }),
    journal: records(v.journal, 50, (x) => {
      const id = validId(x?.id), date = validDate(x?.date), note = str(x?.note, 1000);
      if (!id || !date || !note) return null;
      return { id, date, mood: ['syukur', 'bahagia', 'tenang', 'lelah', 'sedih'].includes(x.mood) ? x.mood : 'tenang', note };
    }),
    links: records(v.links, 50, (x) => {
      const id = validId(x?.id), title = str(x?.title, 120), url = safeUrl(x?.url);
      return id && title && url ? { id, title, url, note: str(x.note, 300) } : null;
    }),
  };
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
    budgetCaps: cleanMonthBudgets(m.budgetCaps),
    budgetFunds: Object.fromEntries(Object.entries(m.budgetFunds && typeof m.budgetFunds === 'object' && !Array.isArray(m.budgetFunds) ? m.budgetFunds : {}).filter(([ym, v]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(ym) && typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= LIMITS.amount)),
    budgetDebtPlans: Object.fromEntries(Object.entries(m.budgetDebtPlans && typeof m.budgetDebtPlans === 'object' && !Array.isArray(m.budgetDebtPlans) ? m.budgetDebtPlans : {}).filter(([ym, v]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(ym) && typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= LIMITS.amount)),
    mbudgets: cleanMonthBudgets(m.mbudgets),
    budgetSubs: m.budgetSubs && typeof m.budgetSubs === 'object' && !Array.isArray(m.budgetSubs)
      ? Object.fromEntries(Object.entries(m.budgetSubs).filter(([k]) => safeKey(k)).map(([k, v]) => [str(k), cleanStrings(v)])) : {},
    tagGroups: cleanTagGroups(m.tagGroups),
    cats: cleanCats(m.cats),
    wallets: cleanStrings(m.wallets),
    goals: cleanGoals(m.goals),
    assets: cleanAssets(m.assets),
    zakatConfig: cleanZakatConfig(m.zakatConfig),
    familyData: cleanFamilyData(m.familyData),
  };
}

// refuse files that are too large to be what they claim (zip / memory bombs)
export function checkFile(file, kind) {
  const max = LIMITS.file[kind];
  if (file && max && file.size > max) throw new Error(`File terlalu besar (maks ${Math.round(max / 1e6)} MB).`);
}
// a cell that starts with = + - @ is run as a formula by Excel / Sheets: make it text
export const csvSafe = (v) => { const s = v == null ? '' : String(v); return /^(?:[\t\r\n]|[\s\u0000-\u001f]*[=+\-@＝＋－＠])/.test(s) ? `'${s}` : s; };

export function calendarDate(input) {
  if (!isDate(input)) return false;
  const time = Date.parse(input + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === input;
}

// Only accept schedules the editor can produce. An invalid interval must never stall catch-up.
export function validRule(rule) {
  if (!rule || typeof rule.id !== 'string' || !/^[\w-]{1,48}$/.test(rule.id)) return false;
  if (!['monthly', 'weekly', 'custom'].includes(rule.frequency)) return false;
  if (!Number.isInteger(rule.interval) || rule.interval < 1 || rule.interval > 3650) return false;
  if (rule.frequency === 'weekly' && rule.interval !== 7) return false;
  if (!Number.isSafeInteger(rule.amount) || rule.amount < 1 || rule.amount > LIMITS.amount) return false;
  if (![rule.first, rule.next].every(calendarDate) || rule.first > rule.next || rule.first < '1900-01-01') return false;
  if ([rule.start, rule.end, rule.last].some(d => d != null && d !== '' && !calendarDate(d))) return false;
  if (typeof rule.active !== 'boolean' || typeof rule.estimate !== 'boolean') return false;
  return ['name', 'wallet', 'category', 'subcategory'].every(key => {
    const value = rule[key];
    return typeof value === 'string' && value === str(value) && (key === 'subcategory' || value.length > 0);
  });
}

export function restoreRules(input) {
  if (!Array.isArray(input) || !input.every(validRule) || new Set(input.map(r => r.id)).size !== input.length) {
    throw new Error('Aturan otomasi tidak valid atau duplikat.');
  }
  // A restored backup may have an older cursor or come from another device.
  return input.map(rule => ({
    id: rule.id, name: rule.name, amount: rule.amount, estimate: rule.estimate,
    wallet: rule.wallet, category: rule.category, subcategory: rule.subcategory,
    frequency: rule.frequency, interval: rule.interval, first: rule.first, next: rule.next,
    start: rule.start || '', end: rule.end || '', last: rule.last || '', active: false
  }));
}
