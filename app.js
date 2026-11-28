import * as db from './db.js';
import { readXlsx } from './xlsx-reader.js';
import { TYPES, newId, rowsToTransactions, newOnly, toCsv, walletBalances } from './model.js';
import { t as tr, lang, locale, setLang } from './i18n.js';
import * as cloud from './cloud.js';

const VERSION = '4.1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- icons (simple line icons) ----------
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  chart: '<path d="M21 12a9 9 0 1 1-9-9v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M21 9h-6a3 3 0 0 0 0 6h6z"/><circle cx="15.5" cy="12" r=".6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  filter: '<path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="m2 2 20 20"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/><path d="M3 12h4l2-3 3 6 2-3h3"/>',
  flag: '<path d="M4 22V4"/><path d="M4 4h13l-2 4 2 4H4"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  piggy: '<path d="M19 9.5c1.2.3 2 1.1 2 2.5v1h-2c-.5 1.4-1.5 2.6-3 3.3V19h-3v-2h-3v2H7v-2.8A6 6 0 0 1 4 11c0-3.3 3.1-6 7-6h1.5a6 6 0 0 1 4.3 1.6L19 5z"/><circle cx="15" cy="10" r=".6"/>',
};
const ic = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

// ---------- formatting ----------
const fmts = {};
const nf = () => (fmts[locale()] ??= new Intl.NumberFormat(locale(), { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }));
const num = (n) => Math.round(n).toLocaleString(locale());
const isHidden = () => state.settings.hide || (state.settings.autoHide && !state.revealed);
function toggleHidden() {
  if (state.settings.autoHide) {
    state.revealed = isHidden();
    if (state.settings.hide && state.revealed) { state.settings.hide = false; saveSettings(); }
  } else {
    state.settings.hide = !state.settings.hide;
    saveSettings();
  }
  armAutoHide();
  render();
}
function money(n, { sign = false, force = false } = {}) {
  if (isHidden() && !force) return 'Rp <span class="hidden-amt">•••••</span>';
  const s = nf().format(Math.abs(n));
  return (n < 0 ? '−' : sign && n > 0 ? '+' : '') + s;
}
const compact = (n) => {
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + (lang === 'en' ? 'B' : 'M');
  if (a >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + (lang === 'en' ? 'M' : 'jt');
  if (a >= 1e3) return Math.round(n / 1e3) + (lang === 'en' ? 'K' : 'rb');
  return String(Math.round(n));
};
const monthName = (ym, month = 'long') => new Date(ym + '-01T00:00:00').toLocaleDateString(locale(), { month, year: 'numeric' });
const monthShort = (ym) => new Date(ym + '-01T00:00:00').toLocaleDateString(locale(), { month: 'short' }).replace('.', '');
function dayLabel(d) {
  const td = today();
  const y = shiftDay(td, -1);
  if (d === td) return tr('Hari ini');
  if (d === y) return tr('Kemarin');
  return new Date(d + 'T00:00:00').toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function shiftDay(iso, n) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function shiftMonth(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };

// soft colour pairs for category avatars and charts
const PALETTE = ['#5f9483', '#c48a6a', '#7d8fbf', '#c9a45c', '#a7739b', '#5d9fb3', '#b86f6f', '#8a9a5b', '#9483c2', '#6aa38a', '#cf8f9a', '#7a8a8a'];
function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
const colorOf = (name) => PALETTE[hash(name) % PALETTE.length];
const initials = (s) => (String(s || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('') || '?').toUpperCase();
function avatar(t) {
  if (t.type === 'transfer') return `<span class="av" style="background:var(--transfer-soft);color:var(--transfer)">${ic('swap')}</span>`;
  const name = t.subcategory || t.category || TYPES[t.type];
  const c = colorOf(name);
  return `<span class="av" style="background:${c}22;color:${c}">${esc(initials(name))}</span>`;
}

// ---------- state ----------
const state = {
  items: [],
  settings: { hide: false, theme: 'system', autoHide: true, autoHideMin: 1, budgetAlerts: true, alertAt: 80, notify: false, emergencyWallets: null },
  revealed: false,
  goals: [],
  assets: [],
  notified: {},
  period: null, // { preset, from, to } for reports
  budgets: {}, // key: "category" or "category::subcategory" -> monthly amount
  extraWallets: [], // wallets created without transactions
  filter: { month: '', type: '', cat: '', sub: '', wallet: '', from: '', to: '', q: '' },
  shown: 120,
  month: '', // month for reports / budgets
};

function sortItems() {
  state.items.sort((a, b) => (a.date === b.date ? (b.createdAt || 0) - (a.createdAt || 0) : a.date < b.date ? 1 : -1));
}
async function load() {
  const [items, settings, budgets, wallets, goals, notified] = await Promise.all([db.getAll(), db.getKV('settings'), db.getKV('budgets'), db.getKV('wallets'), db.getKV('goals'), db.getKV('notified')]);
  state.goals = goals || [];
  state.assets = (await db.getKV('assets')) || [];
  state.notified = notified || {};
  state.items = items || [];
  Object.assign(state.settings, settings || {});
  state.budgets = budgets || {};
  state.extraWallets = wallets || [];
  sortItems();
}
const saveSettings = () => db.setKV('settings', state.settings);
const months = () => [...new Set(state.items.map((t) => t.date.slice(0, 7)))].sort().reverse();
const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
const sum = (arr) => arr.reduce((s, t) => s + t.amount, 0);
const LOAN_CAT = 'Utang & Piutang';
const isAdjustment = (t) => t.category === 'Penyesuaian Saldo' || t.category === LOAN_CAT;
const isIncome = (t) => t.type === 'income' && t.category !== 'Saldo Awal' && !isAdjustment(t);
const isExpense = (t) => t.type === 'expense' && !isAdjustment(t);
const inMonth = (ym) => state.items.filter((t) => t.date.startsWith(ym));
const latestMonth = () => months()[0] || today().slice(0, 7);
function allWallets() {
  const bal = new Map(walletBalances(state.items));
  for (const w of state.extraWallets) if (!bal.has(w)) bal.set(w, 0);
  return [...bal.entries()].sort((a, b) => b[1] - a[1]);
}
function usage(field, filterFn = () => true) {
  const c = new Map();
  for (const t of state.items) if (filterFn(t) && t[field]) c.set(t[field], (c.get(t[field]) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
function monthStats(ym) {
  const items = inMonth(ym);
  const income = sum(items.filter(isIncome));
  const expense = sum(items.filter(isExpense));
  const saved = sum(items.filter((t) => t.type === 'transfer' && t.category === 'Tabungan'));
  return { items, income, expense, net: income - expense, saved };
}

// ---------- shell ----------
const ROUTES = {
  home: { title: 'Beranda', render: renderHome, nav: 'home' },
  tx: { title: 'Transaksi', render: renderTx, nav: 'tx' },
  reports: { title: 'Laporan', render: renderReports, nav: 'reports' },
  more: { title: 'Lainnya', render: renderMore, nav: 'more' },
  assets: { title: 'Aset', render: renderAssets, nav: 'assets', back: 'more' },
  wallets: { title: 'Aset', render: renderAssets, nav: 'assets', back: 'more' },
  budgets: { title: 'Anggaran', render: renderBudgets, nav: 'budgets', back: 'more' },
  goals: { title: 'Target Tabungan', render: renderGoals, nav: 'goals', back: 'more' },
  data: { title: 'Impor & Ekspor', render: renderData, nav: 'data', back: 'more' },
  settings: { title: 'Pengaturan', render: renderSettings, nav: 'settings', back: 'more' },
};
let route = 'home';

function renderNav() {
  const item = (r, icon, label, cls = '') =>
    `<a href="#${r}" class="${cls}" ${ROUTES[route].nav === r || (r === 'more' && ROUTES[route].back === 'more' && innerWidth < 900) ? 'aria-current="page"' : ''}>${ic(icon)}<span>${tr(label)}</span></a>`;
  $('#nav').innerHTML = `
    <div class="brand"><img src="icon-192.png" alt="">${tr('Catatan Belanja')}</div>
    ${item('home', 'home', 'Beranda')}
    ${item('tx', 'list', 'Transaksi')}
    <div class="fab-slot"><button class="fab" id="fab" aria-label="${tr('Tambah transaksi')}">${ic('plus')}<span class="lbl">${tr('Tambah transaksi')}</span></button></div>
    ${item('reports', 'chart', 'Laporan')}
    ${item('assets', 'wallet', 'Aset', 'side-only')}
    ${item('budgets', 'target', 'Anggaran', 'side-only' + (overBudgetCount() ? ' has-alert' : ''))}
    ${item('goals', 'flag', 'Target Tabungan', 'side-only')}
    <div class="side-bottom side-only"><div class="side-label">${tr('Lainnya')}</div>
      ${item('data', 'data', 'Impor & Ekspor')}
      ${item('settings', 'settings', 'Pengaturan')}
      ${accountChip()}</div>
    ${item('more', 'grid', 'Lainnya', 'mobile-only' + (overBudgetCount() ? ' has-alert' : ''))}`;
  $('#fab').onclick = () => openTxSheet();
}

function renderTop(extra = '') {
  const r = ROUTES[route];
  const back = r.back ? `<a class="icon-btn flat" href="#${r.back}" aria-label="${tr('Kembali')}">${ic('left')}</a>` : '';
  let title = tr(r.title);
  let sub = '';
  if (route === 'home') {
    const h = new Date().getHours();
    title = tr(h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam');
    sub = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  }
  if (route === 'reports') sub = tr('Analisa kebiasaan keuanganmu.');
  const eye = `<button class="icon-btn" id="hide-btn" aria-label="${tr(isHidden() ? 'Tampilkan nominal' : 'Sembunyikan nominal')}">${ic(isHidden() ? 'eyeoff' : 'eye')}</button>`;
  if (route === 'reports') extra = `<button class="icon-btn" id="export-btn" aria-label="${tr('Ekspor CSV')}">${ic('download')}</button>` + extra;
  $('#topbar').innerHTML = `${back}<h1>${esc(title)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</h1>${extra}${eye}`;
  $('#hide-btn').onclick = toggleHidden;
  $('#export-btn')?.addEventListener('click', exportPeriod);
}

function render() {
  const r = ROUTES[route];
  document.title = `${tr(r.title)} · ${tr('Catatan Belanja')}`;
  renderNav();
  renderTop();
  r.render($('#page'));
}

function go() {
  const h = location.hash.slice(1).split('?')[0];
  route = ROUTES[h] ? h : 'home';
  render();
  window.scrollTo(0, 0);
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2400);
}

function emptyState(title, text, action = '') {
  return `<div class="card empty"><div class="art">${ic('wallet')}</div><h3>${tr(title)}</h3><p class="small">${tr(text)}</p>${action}</div>`;
}
const importBtn = () => `<a class="btn primary" href="#data">${ic('upload')}${tr('Impor Excel')}</a>`;

// ---------- shared widgets ----------
function txRow(t) {
  const title = t.note || t.subcategory || t.category || tr(TYPES[t.type]);
  const meta = t.type === 'transfer'
    ? `${t.wallet} → ${t.toWallet}`
    : [t.subcategory || t.category, t.wallet].filter(Boolean).join(' · ');
  const amt = t.type === 'expense' ? money(-t.amount) : t.type === 'income' ? money(t.amount, { sign: true }) : money(t.amount);
  const cls = t.type === 'expense' ? 'neg' : t.type === 'income' ? 'pos' : 'transfer';
  return `<button class="tx" data-id="${t.id}">${avatar(t)}
    <span class="main"><span class="t1">${esc(title)}</span><span class="t2">${esc(meta)}</span></span>
    <span class="amt ${cls}">${amt}</span></button>`;
}
function bindTxRows(root) {
  root.addEventListener('click', (e) => {
    const row = e.target.closest('.tx[data-id]');
    if (row) openTxSheet(state.items.find((t) => t.id === row.dataset.id));
  });
}
function groupedList(list) {
  const groups = new Map();
  for (const t of list) {
    if (!groups.has(t.date)) groups.set(t.date, []);
    groups.get(t.date).push(t);
  }
  let html = '';
  for (const [d, items] of groups) {
    const out = sum(items.filter(isExpense));
    html += `<div class="tx-group"><div class="tx-day"><span>${esc(dayLabel(d))}</span><span>${out ? money(-out) : ''}</span></div>
      <div class="tx-list">${items.map(txRow).join('')}</div></div>`;
  }
  return html;
}

function donut(parts, total, centerLabel) {
  const r = 52, c = 2 * Math.PI * r;
  let off = 0;
  const segs = parts.map((p) => {
    const len = total ? (p.value / total) * c : 0;
    const s = `<circle r="${r}" cx="70" cy="70" fill="none" stroke="${p.color}" stroke-width="18" stroke-dasharray="${Math.max(0, len - 1.5)} ${c}" stroke-dashoffset="${-off}"/>`;
    off += len;
    return s;
  }).join('');
  return `<div class="donut"><svg viewBox="0 0 140 140"><circle r="${r}" cx="70" cy="70" fill="none" stroke="var(--surface-2)" stroke-width="18"/>${segs}</svg>
    <div class="center"><span>${esc(centerLabel)}</span><b>${isHidden() ? '•••' : compact(total)}</b></div></div>`;
}
function breakdown(items, field = 'subcategory', top = 5) {
  const m = new Map();
  for (const t of items) { const k = t[field] || t.category || tr('Tanpa kategori'); m.set(k, (m.get(k) || 0) + t.amount); }
  const arr = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value, color: colorOf(name) }));
  if (arr.length > top + 1) {
    const rest = arr.splice(top);
    arr.push({ name: tr('Lainnya'), value: rest.reduce((s, x) => s + x.value, 0), color: '#a9b1ad' });
  }
  return arr;
}
function donutCard(items, title, field = 'subcategory') {
  const total = sum(items);
  if (!total) return '';
  const parts = breakdown(items, field);
  return `<div class="card"><div class="card-head"><h2>${tr(title)}</h2></div>
    <div class="donut-wrap">${donut(parts, total, tr('Total'))}
      <div class="legend">${parts.map((p) => `<div class="li"><i class="dot" style="background:${p.color}"></i><span class="nm">${esc(p.name)}</span><span class="pc">${Math.round((p.value / total) * 100)}%</span></div>`).join('')}</div>
    </div></div>`;
}

function budgetRows(ym, limit) {
  const entries = Object.entries(state.budgets);
  const items = inMonth(ym).filter(isExpense);
  const rows = entries.map(([key, amount]) => {
    const [cat, sub] = key.split('::');
    const spent = sum(items.filter((t) => t.category === cat && (!sub || t.subcategory === sub)));
    return { key, cat, sub, amount, spent, pct: amount ? spent / amount : 0 };
  }).sort((a, b) => b.pct - a.pct);
  return limit ? rows.slice(0, limit) : rows;
}
function budgetRowHtml(b) {
  const pct = Math.round(b.pct * 100);
  const cls = b.pct > 1 ? 'over' : b.pct > 0.8 ? 'warn' : '';
  const left = b.amount - b.spent;
  const name = b.sub || b.cat;
  const c = colorOf(name);
  return `<button class="cat-row" data-budget="${esc(b.key)}"><span class="av" style="background:${c}22;color:${c}">${esc(initials(name))}</span>
    <span class="main"><span class="top"><span class="nm">${esc(name)}${b.sub ? ` <span class="muted small">· ${esc(b.cat)}</span>` : ''}</span><b>${pct}%</b></span>
    <span class="progress ${cls}" style="display:block"><i style="width:${Math.min(100, pct)}%"></i></span>
    <span class="meta"><span>${money(b.spent)} / ${money(b.amount)}</span><span class="${left < 0 ? 'neg' : ''}">${left < 0 ? tr('Lewat {x}', { x: money(-left) }) : tr('Sisa {x}', { x: money(left) })}</span></span></span></button>`;
}

// ---------- home ----------
function renderHome(page) {
  if (!state.items.length) {
    page.innerHTML = heroHtml() + emptyState('Belum ada transaksi', 'Impor file export Excel dari Budggt, atau tekan + untuk mencatat transaksi pertama.', importBtn());
    return;
  }
  const ym = latestMonth();
  const s = monthStats(ym);
  const prev = monthStats(shiftMonth(ym, -1));
  const wallets = allWallets();
  const budgets = budgetRows(ym, 3);
  const days = ym === today().slice(0, 7) ? Number(today().slice(8)) : daysInMonth(ym);
  const avg = s.expense / Math.max(1, days);
  const change = prev.expense ? (s.expense - prev.expense) / prev.expense : 0;

  page.innerHTML = `
    ${heroHtml(ym, s)}
    <div class="wallets-scroll">${wallets.map(([w, v]) => `<a class="wchip" href="#tx" data-wallet="${esc(w)}"><span>${esc(w)}</span><b class="${v < 0 ? 'neg' : ''}">${money(v)}</b></a>`).join('')}</div>
    ${budgetAlertHtml(ym)}
    <div class="grid-2"><div class="col">
      ${healthCard(periodFor('month', ym), true)}
      ${prev.expense ? `<div class="insight"><span class="mi">${ic('spark')}</span><p>${tr('Pengeluaran {m} {dir} {p} dibanding bulan lalu. Rata-rata {avg} per hari.', {
        m: monthName(ym, 'long').split(' ')[0],
        dir: change >= 0 ? tr('naik') : tr('turun'),
        p: `<b>${Math.abs(Math.round(change * 100))}%</b>`,
        avg: `<b>${money(avg)}</b>`,
      })}</p></div>` : ''}
      <div class="card"><div class="card-head"><h2>${tr('Transaksi terakhir')}</h2><a class="link" href="#tx">${tr('Lihat semua')}</a></div>
        <div class="tx-list" style="box-shadow:none;margin:0 -18px -18px;border-radius:0 0 var(--r-lg) var(--r-lg)">${state.items.slice(0, 6).map(txRow).join('')}</div></div>
    </div><div class="col">
      ${donutCard(s.items.filter(isExpense), 'Pengeluaran bulan ini')}
      <div class="card"><div class="card-head"><h2>${tr('Anggaran')}</h2><a class="link" href="#budgets">${tr(budgets.length ? 'Kelola' : 'Atur')}</a></div>
        ${budgets.length ? budgets.map(budgetRowHtml).join('') : `<p class="muted small">${tr('Belum ada anggaran. Atur batas belanja bulanan per kategori supaya pengeluaran lebih terkendali.')}</p>`}</div>
    </div></div>`;
  bindTxRows(page);
  $$('[data-wallet]', page).forEach((a) => a.addEventListener('click', () => { resetFilter(); state.filter.wallet = a.dataset.wallet; }));
  $$('[data-budget]', page).forEach((b) => b.addEventListener('click', () => (location.hash = 'budgets')));
  $$('[data-alert]', page).forEach((b) => b.addEventListener('click', () => (location.hash = 'budgets')));
  $('#hero-eye')?.addEventListener('click', toggleHidden);
}
function heroHtml(ym, s) {
  const total = allWallets().reduce((a, [, v]) => a + v, 0);
  const label = ym ? monthName(ym) : '';
  return `<section class="hero">
    <div class="lbl">${tr('Total saldo')}<button id="hero-eye" aria-label="${tr(isHidden() ? 'Tampilkan nominal' : 'Sembunyikan nominal')}">${ic(isHidden() ? 'eyeoff' : 'eye')}</button></div>
    <div class="big">${money(total)}</div>
    ${label ? `<div class="month">${esc(label)}</div>` : ''}
    <div class="split">
      <div class="pill"><span class="ic">${ic('down')}</span><div style="min-width:0"><span>${tr('Pemasukan')}</span><b>${money(s?.income || 0)}</b></div></div>
      <div class="pill"><span class="ic">${ic('up')}</span><div style="min-width:0"><span>${tr('Pengeluaran')}</span><b>${money(s?.expense || 0)}</b></div></div>
    </div></section>`;
}

// ---------- transactions ----------
function resetFilter() {
  Object.assign(state.filter, { month: '', type: '', cat: '', sub: '', wallet: '', from: '', to: '', q: '' });
  state.shown = 120;
}
function filtered() {
  const f = state.filter;
  const q = f.q.trim().toLowerCase();
  return state.items.filter((t) => {
    if (f.month && !t.date.startsWith(f.month)) return false;
    if (f.from && t.date < f.from) return false;
    if (f.to && t.date > f.to) return false;
    if (f.type && t.type !== f.type) return false;
    if (f.cat && t.category !== f.cat) return false;
    if (f.sub && t.subcategory !== f.sub) return false;
    if (f.wallet && t.wallet !== f.wallet && t.toWallet !== f.wallet) return false;
    if (q && !`${t.note} ${t.subcategory} ${t.category} ${t.wallet} ${t.amount}`.toLowerCase().includes(q)) return false;
    return true;
  });
}
function renderTx(page) {
  if (!state.items.length) {
    page.innerHTML = emptyState('Belum ada transaksi', 'Impor file export Excel dari Budggt, atau tekan + untuk mencatat transaksi pertama.', importBtn());
    return;
  }
  const f = state.filter;
  const ms = months();
  const advanced = f.type || f.cat || f.sub || f.wallet || f.from || f.to;
  const chips = [
    f.type && ['type', tr(TYPES[f.type])],
    f.cat && ['cat', f.cat],
    f.sub && ['sub', f.sub],
    f.wallet && ['wallet', f.wallet],
    (f.from || f.to) && ['range', `${f.from || '…'} – ${f.to || '…'}`],
  ].filter(Boolean);
  page.innerHTML = `
    <div class="toolbar">
      <label class="search">${ic('search')}<span class="sr">${tr('Cari')}</span><input id="q" type="search" placeholder="${tr('Cari catatan, kategori, dompet…')}" value="${esc(f.q)}"></label>
      <button class="icon-btn ${advanced ? 'badge-dot' : ''}" id="filter-btn" aria-label="${tr('Filter')}">${ic('filter')}</button>
    </div>
    <div class="chips" id="months">
      <button class="chip" data-m="" aria-pressed="${!f.month}">${tr('Semua')}</button>
      ${ms.map((m) => `<button class="chip" data-m="${m}" aria-pressed="${f.month === m}">${monthName(m, 'short')}</button>`).join('')}
    </div>
    ${chips.length ? `<div class="chips">${chips.map(([k, v]) => `<button class="chip x" data-clear="${k}">${esc(v)}${ic('close')}</button>`).join('')}</div>` : ''}
    <div id="tx-body"></div>`;
  const body = $('#tx-body');
  const draw = () => {
    const list = filtered();
    const inc = sum(list.filter(isIncome)), exp = sum(list.filter(isExpense));
    body.innerHTML = list.length
      ? `<div class="stats"><div class="stat"><span>${tr('Pengeluaran')}</span><b class="neg">${money(exp)}</b></div><div class="stat"><span>${tr('Pemasukan')}</span><b class="pos">${money(inc)}</b></div></div>
         <p class="muted small" style="padding:10px 4px 0">${tr('{n} transaksi', { n: num(list.length) })}</p>
         ${groupedList(list.slice(0, state.shown))}
         ${list.length > state.shown ? `<button class="btn ghost block" id="more">${tr('Tampilkan lebih banyak')}</button>` : ''}`
      : `<div class="card empty"><div class="art">${ic('search')}</div><h3>${tr('Tidak ada hasil')}</h3><p class="small">${tr('Coba ubah kata kunci atau filter.')}</p></div>`;
    $('#more', body)?.addEventListener('click', () => { state.shown += 120; draw(); });
  };
  draw();
  bindTxRows(body);
  let timer;
  $('#q').addEventListener('input', (e) => { clearTimeout(timer); timer = setTimeout(() => { f.q = e.target.value; state.shown = 120; draw(); }, 160); });
  $$('#months .chip').forEach((c) => c.addEventListener('click', () => { f.month = c.dataset.m; f.from = f.to = ''; state.shown = 120; render(); }));
  $$('[data-clear]').forEach((c) => c.addEventListener('click', () => {
    const k = c.dataset.clear;
    if (k === 'range') f.from = f.to = ''; else f[k] = '';
    if (k === 'cat') f.sub = '';
    render();
  }));
  $('#filter-btn').onclick = openFilterSheet;
  const active = $('#months [aria-pressed="true"]');
  active?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

function openFilterSheet() {
  const f = { ...state.filter };
  const sheet = $('#sheet');
  const opts = (vals, cur, all) => `<option value="">${tr(all)}</option>` + vals.map((v) => `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('');
  const draw = () => {
    sheet.innerHTML = `<form class="sheet-in" method="dialog"><div class="grab"></div>
      <div class="sheet-head"><h2>${tr('Filter')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      <div class="seg type" id="ftype">${['', 'expense', 'income', 'transfer'].map((v) => `<button type="button" data-v="${v}" aria-pressed="${f.type === v}">${tr(v ? TYPES[v] : 'Semua')}</button>`).join('')}</div>
      <label class="field"><span>${tr('Kategori')}</span><select id="fcat">${opts(uniq(state.items.map((t) => t.category)), f.cat, 'Semua kategori')}</select></label>
      <label class="field"><span>${tr('Sub kategori')}</span><select id="fsub">${opts(uniq(state.items.filter((t) => !f.cat || t.category === f.cat).map((t) => t.subcategory)), f.sub, 'Semua sub kategori')}</select></label>
      <label class="field"><span>${tr('Dompet')}</span><select id="fwallet">${opts(allWallets().map(([w]) => w), f.wallet, 'Semua dompet')}</select></label>
      <div class="row"><label class="field"><span>${tr('Dari tanggal')}</span><input type="date" id="ffrom" value="${f.from}"></label>
      <label class="field"><span>${tr('Sampai tanggal')}</span><input type="date" id="fto" value="${f.to}"></label></div>
      <div class="actions"><button type="button" class="btn ghost" id="freset">${tr('Reset')}</button><button type="button" class="btn primary" id="fapply">${tr('Terapkan')}</button></div>
    </form>`;
    $$('#ftype button', sheet).forEach((b) => b.addEventListener('click', () => { f.type = b.dataset.v; draw(); }));
    $('#fcat', sheet).onchange = (e) => { f.cat = e.target.value; f.sub = ''; draw(); };
    $('#fsub', sheet).onchange = (e) => (f.sub = e.target.value);
    $('#fwallet', sheet).onchange = (e) => (f.wallet = e.target.value);
    $('#ffrom', sheet).onchange = (e) => (f.from = e.target.value);
    $('#fto', sheet).onchange = (e) => (f.to = e.target.value);
    $('[data-close]', sheet).onclick = () => sheet.close();
    $('#freset', sheet).onclick = () => { const q = state.filter.q; resetFilter(); state.filter.q = q; sheet.close(); render(); };
    $('#fapply', sheet).onclick = () => {
      if (f.from || f.to) f.month = '';
      Object.assign(state.filter, f);
      state.shown = 120;
      sheet.close();
      if (route !== 'tx') location.hash = 'tx'; else render();
    };
  };
  draw();
  sheet.showModal();
}

// ---------- add / edit ----------
function openTxSheet(existing, preset = {}) {
  const sheet = $('#sheet');
  const last = state.items.find((t) => !isAdjustment(t));
  const v = existing
    ? { ...existing }
    : { type: 'expense', date: today(), wallet: last?.wallet || '', category: '', subcategory: '', toWallet: '', note: '', amount: 0, ...preset };
  const wallets = allWallets().map(([w]) => w);
  let manual = false;
  const pairKey = (c, s) => `${c}::${s}`;
  const draw = () => {
    // most used category/subcategory pairs for this type
    const counts = new Map();
    for (const t of state.items) if (t.type === v.type && !isAdjustment(t) && (t.category || t.subcategory)) {
      const k = pairKey(t.category, t.subcategory);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    let pairs = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 11);
    const curKey = pairKey(v.category, v.subcategory);
    if ((v.category || v.subcategory) && !pairs.includes(curKey)) pairs = [curKey, ...pairs.slice(0, 10)];
    const tile = (k) => {
      const [c, s] = k.split('::');
      const name = s || c;
      const col = colorOf(name);
      return `<button type="button" class="ctile" data-pair="${esc(k)}" aria-pressed="${k === curKey}"><span class="av" style="background:${col}22;color:${col}">${esc(initials(name))}</span><span class="nm">${esc(name)}</span>${s && c ? `<small>${esc(c)}</small>` : ''}</button>`;
    };
    const wchips = (field, list) => `<div class="hscroll">${list.map((w) => `<button type="button" class="wpill" data-f="${field}" data-v="${esc(w)}" aria-pressed="${v[field] === w}">${ic('wallet')}${esc(w)}</button>`).join('')}</div>`;
    const yest = shiftDay(today(), -1);
    const dateKind = v.date === today() ? 'today' : v.date === yest ? 'yest' : 'other';
    sheet.innerHTML = `<form class="sheet-in" id="txf" novalidate><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(existing ? 'Ubah transaksi' : 'Tambah transaksi')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      <div class="seg type" id="ttype">${['expense', 'income', 'transfer'].map((x) => `<button type="button" data-v="${x}" aria-pressed="${v.type === x}">${tr(TYPES[x])}</button>`).join('')}</div>
      <label class="amount-in ${v.type}"><span>Rp</span><input id="tamount" inputmode="numeric" autocomplete="off" placeholder="0" value="${v.amount ? num(v.amount) : ''}" aria-label="${tr('Jumlah')}"></label>
      ${v.type === 'transfer'
        ? `<div class="field"><span>${tr('Dari dompet')}</span>${wchips('wallet', wallets)}</div>
           <div class="field"><span>${tr('Ke dompet')}</span>${wchips('toWallet', wallets.filter((w) => w !== v.wallet))}</div>`
        : `<div class="field"><span>${tr('Dompet')}</span>${wchips('wallet', wallets)}</div>`}
      <div class="field"><span>${tr(v.type === 'transfer' ? 'Kategori (opsional)' : 'Kategori')}</span>
        <div class="ctiles">${pairs.map(tile).join('')}<button type="button" class="ctile more" id="tmanual" aria-pressed="${manual}"><span class="av">${ic('plus')}</span><span class="nm">${tr('Lainnya')}</span></button></div></div>
      ${manual || (!pairs.length && v.type !== 'transfer') ? `<div class="row"><label class="field"><span>${tr('Kategori')}</span><input id="tcat" list="dl-c" value="${esc(v.category)}" autocomplete="off"></label>
        <label class="field"><span>${tr('Sub kategori')}</span><input id="tsub" list="dl-s" value="${esc(v.subcategory)}" autocomplete="off"></label></div>` : ''}
      <div class="field"><span>${tr('Tanggal')}</span><div class="hscroll">
        <button type="button" class="wpill" data-date="today" aria-pressed="${dateKind === 'today'}">${tr('Hari ini')}</button>
        <button type="button" class="wpill" data-date="yest" aria-pressed="${dateKind === 'yest'}">${tr('Kemarin')}</button>
        <label class="wpill date-pill" aria-pressed="${dateKind === 'other'}">${ic('calendar')}<input type="date" id="tdate" value="${v.date}" aria-label="${tr('Pilih tanggal')}"></label></div></div>
      <label class="field"><span>${tr('Catatan (opsional)')}</span><input id="tnote" value="${esc(v.note)}" autocomplete="off" placeholder="${tr('mis. Belanja sayur')}"></label>
      <p class="error" id="terr" role="alert"></p>
      <div class="actions">
        ${existing ? `<button type="button" class="btn danger" id="tdel" aria-label="${tr('Hapus')}">${ic('trash')}</button><button type="button" class="btn ghost" id="tdup">${ic('copy')}${tr('Duplikat')}</button>` : ''}
        <button type="submit" class="btn primary">${tr('Simpan')}</button>
      </div>
      <datalist id="dl-c">${uniq(state.items.map((t) => t.category)).map((w) => `<option value="${esc(w)}">`).join('')}</datalist>
      <datalist id="dl-s">${uniq(state.items.map((t) => t.subcategory)).map((w) => `<option value="${esc(w)}">`).join('')}</datalist>
    </form>`;
    const read = () => {
      v.amount = Number($('#tamount', sheet).value.replace(/\D/g, '')) || 0;
      v.date = $('#tdate', sheet).value || v.date;
      if ($('#tcat', sheet)) { v.category = $('#tcat', sheet).value.trim(); v.subcategory = $('#tsub', sheet).value.trim(); }
      v.note = $('#tnote', sheet).value.trim();
    };
    $('#tamount', sheet).addEventListener('input', (e) => {
      const d = e.target.value.replace(/\D/g, '');
      e.target.value = d ? num(Number(d)) : '';
    });
    $$('#ttype button', sheet).forEach((b) => b.addEventListener('click', () => {
      read();
      if (v.type !== b.dataset.v) { v.type = b.dataset.v; v.category = ''; v.subcategory = ''; manual = false; }
      draw();
    }));
    $$('[data-pair]', sheet).forEach((b) => b.addEventListener('click', () => {
      read();
      const [c, s] = b.dataset.pair.split('::');
      const same = v.category === c && v.subcategory === s;
      v.category = same ? '' : c; v.subcategory = same ? '' : s;
      manual = false;
      draw();
    }));
    $('#tmanual', sheet).onclick = () => { read(); manual = !manual; draw(); if (manual) $('#tcat', sheet)?.focus(); };
    $$('.wpill[data-f]', sheet).forEach((b) => b.addEventListener('click', () => { read(); v[b.dataset.f] = b.dataset.v; if (v.toWallet === v.wallet) v.toWallet = ''; draw(); }));
    $$('[data-date]', sheet).forEach((b) => b.addEventListener('click', () => { read(); v.date = b.dataset.date === 'today' ? today() : yest; draw(); }));
    $('#tdate', sheet).addEventListener('change', (e) => { read(); v.date = e.target.value || v.date; draw(); });
    $('[data-close]', sheet).onclick = () => sheet.close();
    $('#txf', sheet).addEventListener('submit', async (e) => {
      e.preventDefault();
      read();
      const err = $('#terr', sheet);
      if (!v.amount) return void (err.textContent = tr('Jumlah harus lebih dari 0.'));
      if (!v.date) return void (err.textContent = tr('Tanggal wajib diisi.'));
      if (!v.wallet) return void (err.textContent = tr('Pilih dompet.'));
      if (v.type === 'transfer' && (!v.toWallet || v.toWallet === v.wallet)) return void (err.textContent = tr('Dompet asal dan tujuan tidak boleh sama.'));
      if (v.type !== 'transfer' && !v.category && !v.subcategory) return void (err.textContent = tr('Pilih kategori.'));
      const item = {
        id: existing?.id || newId(), createdAt: existing?.createdAt || Date.now(),
        type: v.type, amount: v.amount, date: v.date, category: v.category, subcategory: v.subcategory,
        wallet: v.wallet, toWallet: v.type === 'transfer' ? v.toWallet : '', note: v.note,
      };
      await saveTx(item, existing);
      sheet.close();
      toast(tr(existing ? 'Transaksi diperbarui' : 'Transaksi disimpan'));
      render();
      if (item.type === 'expense') checkBudgets(item.date.slice(0, 7), item);
    });
    $('#tdel', sheet)?.addEventListener('click', async () => {
      if (!confirm(tr('Hapus transaksi ini?'))) return;
      await removeTx(existing.id);
      sheet.close();
      toast(tr('Transaksi dihapus'));
      render();
    });
    $('#tdup', sheet)?.addEventListener('click', () => {
      read();
      sheet.close();
      const { id, createdAt, ...rest } = v;
      openTxSheet(null, { ...rest, date: today() });
    });
  };
  draw();
  sheet.showModal();
  if (!existing) $('#tamount', sheet).focus();
}
async function saveTx(item, existing) {
  await db.put(item);
  if (existing) state.items[state.items.findIndex((t) => t.id === existing.id)] = item; else state.items.push(item);
  sortItems();
  cloud.put(item);
}
async function removeTx(id) {
  await db.remove(id);
  state.items = state.items.filter((t) => t.id !== id);
  cloud.remove(id);
}

// ---------- reports ----------
function monthNav(onChange) {
  const ms = months();
  const m = state.month;
  const html = `<div class="month-nav"><button class="icon-btn" id="mprev" aria-label="${tr('Bulan sebelumnya')}" ${ms.indexOf(m) >= ms.length - 1 ? 'disabled' : ''}>${ic('left')}</button>
    <b>${monthName(m)}</b><button class="icon-btn" id="mnext" aria-label="${tr('Bulan berikutnya')}" ${ms.indexOf(m) <= 0 ? 'disabled' : ''}>${ic('right')}</button></div>`;
  const bind = (root) => {
    $('#mprev', root).onclick = () => { const i = ms.indexOf(state.month); if (ms[i + 1]) { state.month = ms[i + 1]; onChange(); } };
    $('#mnext', root).onclick = () => { const i = ms.indexOf(state.month); if (i > 0) { state.month = ms[i - 1]; onChange(); } };
  };
  return { html, bind };
}
function ensureMonth() {
  const ms = months();
  if (!ms.includes(state.month)) state.month = ms[0] || today().slice(0, 7);
}

// ---------- periods ----------
const clamp01 = (x) => Math.max(0, Math.min(1, x));
function monthEnd(ym) { return `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}`; }
function periodFor(preset, arg) {
  const td = today();
  const cur = td.slice(0, 7);
  const first = state.items.at(-1)?.date || td;
  let from, to;
  switch (preset) {
    case 'month': { const ym = arg || latestMonth(); from = `${ym}-01`; to = monthEnd(ym); break; }
    case 'lastmonth': { const ym = shiftMonth(cur, -1); from = `${ym}-01`; to = monthEnd(ym); break; }
    case '3m': from = `${shiftMonth(cur, -2)}-01`; to = td; break;
    case 'ytd': from = `${td.slice(0, 4)}-01-01`; to = td; break;
    case '12m': from = `${shiftMonth(cur, -11)}-01`; to = td; break;
    case 'all': from = first; to = td; break;
    default: from = arg?.from || first; to = arg?.to || td;
  }
  if (from > to) [from, to] = [to, from];
  return { preset, from, to, month: preset === 'month' ? from.slice(0, 7) : '' };
}
function periodLabel(p) {
  if (p.preset === 'month') return monthName(p.month);
  const sameYear = p.from.slice(0, 4) === p.to.slice(0, 4);
  const f = (d, y) => new Date(d + 'T00:00:00').toLocaleDateString(locale(), { day: '2-digit', month: 'short', ...(y ? { year: 'numeric' } : {}) });
  return `${f(p.from, !sameYear)} – ${f(p.to, true)}`;
}
const inPeriod = (p) => state.items.filter((t) => t.date >= p.from && t.date <= p.to);
function periodStats(p) {
  const items = inPeriod(p);
  const income = sum(items.filter(isIncome));
  const expense = sum(items.filter(isExpense));
  const saved = sum(items.filter((t) => t.type === 'transfer' && t.category === 'Tabungan'));
  return { items, income, expense, saved, net: income - expense, ratio: income ? saved / income : 0 };
}
function previousPeriod(p) {
  if (p.preset === 'month') return periodFor('month', shiftMonth(p.month, -1));
  const days = Math.round((new Date(p.to) - new Date(p.from)) / 86400000) + 1;
  return { preset: 'custom', from: shiftDay(p.from, -days), to: shiftDay(p.from, -1) };
}
function monthsIn(p) {
  const out = [];
  for (let m = p.from.slice(0, 7); m <= p.to.slice(0, 7); m = shiftMonth(m, 1)) out.push(m);
  return out;
}

// ---------- financial health score ----------
function emergencyWallets() {
  if (Array.isArray(state.settings.emergencyWallets)) return state.settings.emergencyWallets;
  return allWallets().map(([w]) => w).filter((w) => /tabungan|darurat|saving|emergency/i.test(w));
}
function health(p) {
  const st = periodStats(p);
  const parts = [];
  // 1. savings ratio: saving 20% of income = full score
  parts.push({ key: 'save', label: 'Rasio tabungan', weight: 0.4, score: st.income ? clamp01(st.ratio / 0.2) : 0, note: tr('{p} dari pemasukan ditabung', { p: Math.round(st.ratio * 100) + '%' }) });
  // 2. budget discipline: share of (budget × month) pairs that stayed within limit
  const keys = Object.keys(state.budgets);
  if (keys.length) {
    let ok = 0, n = 0;
    for (const m of monthsIn(p)) {
      if (!inMonth(m).length) continue;
      for (const b of budgetRows(m)) { n++; if (b.spent <= b.amount) ok++; }
    }
    parts.push({ key: 'budget', label: 'Disiplin anggaran', weight: 0.3, score: n ? ok / n : 1, note: tr('{a} dari {b} anggaran aman', { a: ok, b: n }) });
  } else {
    parts.push({ key: 'budget', label: 'Disiplin anggaran', weight: 0, score: null, note: tr('Belum ada anggaran') });
  }
  // 3. emergency fund: balance of emergency wallets vs average monthly expense (6 months = full score)
  const ew = emergencyWallets();
  const bal = allWallets().filter(([w]) => ew.includes(w)).reduce((a, [, v]) => a + v, 0);
  const endM = p.to.slice(0, 7);
  const avgM = [1, 2, 3].map((i) => sum(inMonth(shiftMonth(endM, -i)).filter(isExpense)));
  const avg = avgM.reduce((a, b) => a + b, 0) / Math.max(1, avgM.filter(Boolean).length);
  const monthsCovered = avg ? Math.max(0, bal) / avg : 0;
  parts.push({ key: 'emerg', label: 'Dana darurat', weight: ew.length ? 0.3 : 0, score: ew.length ? clamp01(monthsCovered / 6) : null,
    note: ew.length ? tr('Cukup untuk {n} bulan', { n: monthsCovered.toFixed(1).replace('.', lang === 'en' ? '.' : ',') }) : tr('Pilih dompet dana darurat di Pengaturan') });
  const wsum = parts.reduce((a, x) => a + (x.score == null ? 0 : x.weight), 0);
  const score = Math.round((parts.reduce((a, x) => a + (x.score == null ? 0 : x.score * x.weight), 0) / Math.max(0.0001, wsum)) * 100);
  const level = score >= 80 ? ['Sangat sehat', 'var(--income)'] : score >= 60 ? ['Sehat', 'var(--primary)'] : score >= 40 ? ['Cukup', 'var(--warn)'] : ['Perlu perhatian', 'var(--expense)'];
  return { score, level, parts, st };
}
function ring(score, color, size = 132) {
  const r = 50, c = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="11"/>
    <circle cx="60" cy="60" r="${r}" fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${(score / 100) * c} ${c}" transform="rotate(-90 60 60)"/></svg>
    <div class="ring-c"><b style="color:${color}">${score}</b><span>/ 100</span></div></div>`;
}
function healthCard(p, compact = false) {
  if (!state.items.length) return '';
  const h = health(p);
  const colors = { save: 'var(--income)', budget: '#9a86c9', emerg: 'var(--transfer)' };
  return `<div class="card health ${compact ? 'compact' : ''}">
    ${ring(h.score, h.level[1], compact ? 104 : 132)}
    <div class="health-main">
      <div class="health-title">${ic('heart')}<h2>${tr('Skor Kesehatan Finansial')}</h2></div>
      ${compact ? '' : `<p class="muted small">${tr('Dihitung dari rasio tabungan, disiplin anggaran, dan dana darurat.')}</p>`}
      <span class="tag" style="color:${h.level[1]}">${tr(h.level[0])}</span>
      <div class="health-parts">${h.parts.map((x) => `<div class="hp"><div class="top"><span>${tr(x.label)}</span><b style="color:${colors[x.key]}">${x.score == null ? '–' : Math.round(x.score * 100) + '%'}</b></div>
        <div class="progress"><i style="width:${(x.score || 0) * 100}%;background:${colors[x.key]}"></i></div><small class="muted">${esc(x.note)}</small></div>`).join('')}</div>
      ${compact ? `<a class="link small" href="#reports">${tr('Lihat laporan lengkap')} →</a>` : ''}
    </div></div>`;
}

// ---------- reports ----------
function ensurePeriod() {
  if (!state.period) state.period = periodFor('month', latestMonth());
}
function exportPeriod() {
  const list = route === 'reports' && state.period ? inPeriod(state.period) : state.items;
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([toCsv(list)], { type: 'text/csv;charset=utf-8' })),
    download: `catatan-belanja-${state.period?.from || ''}_${state.period?.to || today()}.csv`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  toast(tr('{n} transaksi diekspor', { n: num(list.length) }));
}
function openPeriodSheet() {
  const sheet = $('#sheet');
  const p = state.period;
  const presets = [['month', 'Bulan ini'], ['lastmonth', 'Bulan lalu'], ['3m', '3 bulan terakhir'], ['ytd', 'Tahun ini'], ['12m', '12 bulan terakhir'], ['all', 'Semua waktu']];
  sheet.innerHTML = `<form class="sheet-in" method="dialog"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Pilih periode')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <div class="pick">${presets.map(([k, l]) => `<button type="button" data-preset="${k}" aria-pressed="${p.preset === k && (k !== 'month' || p.month === today().slice(0, 7))}">${tr(l)}</button>`).join('')}</div>
    <div class="field"><span>${tr('Per bulan')}</span><div class="pick">${months().slice(0, 12).map((m) => `<button type="button" data-month="${m}" aria-pressed="${p.preset === 'month' && p.month === m}">${monthName(m, 'short')}</button>`).join('')}</div></div>
    <div class="row"><label class="field"><span>${tr('Dari tanggal')}</span><input type="date" id="pfrom" value="${p.from}"></label>
      <label class="field"><span>${tr('Sampai tanggal')}</span><input type="date" id="pto" value="${p.to}"></label></div>
    <button type="button" class="btn primary block" id="papply">${tr('Terapkan rentang')}</button></form>`;
  const done = (np) => { state.period = np; sheet.close(); render(); };
  $('[data-close]', sheet).onclick = () => sheet.close();
  $$('[data-preset]', sheet).forEach((b) => b.onclick = () => done(periodFor(b.dataset.preset, b.dataset.preset === 'month' ? today().slice(0, 7) : undefined)));
  $$('[data-month]', sheet).forEach((b) => b.onclick = () => done(periodFor('month', b.dataset.month)));
  $('#papply', sheet).onclick = () => done(periodFor('custom', { from: $('#pfrom', sheet).value, to: $('#pto', sheet).value }));
  sheet.showModal();
}

function renderReports(page) {
  if (!state.items.length) { page.innerHTML = emptyState('Belum ada data', 'Laporan akan muncul setelah ada transaksi.', importBtn()); return; }
  ensurePeriod();
  const p = state.period;
  const s = periodStats(p);
  const prev = periodStats(previousPeriod(p));
  const exps = s.items.filter(isExpense);
  const delta = (cur, old, goodWhenDown) => {
    if (!old) return '';
    const d = (cur - old) / old;
    const good = goodWhenDown ? d <= 0 : d >= 0;
    return `<span class="delta ${good ? 'pos' : 'neg'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(d * 100))}% ${tr('vs periode sebelumnya')}</span>`;
  };
  const ms = months();
  const canPrev = p.preset === 'month' && ms.includes(shiftMonth(p.month, -1));
  const canNext = p.preset === 'month' && shiftMonth(p.month, 1) <= today().slice(0, 7) && (ms.includes(shiftMonth(p.month, 1)) || shiftMonth(p.month, 1) === today().slice(0, 7));

  // groups with subcategories
  const groups = new Map();
  for (const t of exps) {
    const g = t.category || tr('Tanpa kategori');
    if (!groups.has(g)) groups.set(g, new Map());
    const sub = t.subcategory || g;
    groups.get(g).set(sub, (groups.get(g).get(sub) || 0) + t.amount);
  }
  const groupHtml = [...groups.entries()]
    .map(([g, subs]) => ({ g, subs: [...subs.entries()].sort((a, b) => b[1] - a[1]), total: [...subs.values()].reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total)
    .map(({ g, subs, total }) => `<div class="card"><div class="card-head"><h2>${esc(g)}</h2><b>${money(total)}</b></div>
      ${subs.map(([name, val]) => {
        const c = colorOf(name);
        const n = exps.filter((t) => (t.subcategory || g) === name && (t.category || tr('Tanpa kategori')) === g).length;
        return `<button class="cat-row" data-sub="${esc(name)}" data-cat="${esc(g)}"><span class="av" style="background:${c}22;color:${c}">${esc(initials(name))}</span>
        <span class="main"><span class="top"><span class="nm">${esc(name)}</span><b>${money(val)}</b></span>
        <span class="progress" style="display:block"><i style="width:${(val / subs[0][1]) * 100}%;background:${c}"></i></span>
        <span class="meta"><span>${Math.round((val / s.expense) * 100)}% ${tr('dari total')}</span><span>${tr('{n} transaksi', { n })}</span></span></span></button>`;
      }).join('')}</div>`).join('');

  // time chart: daily if ≤ 62 days, otherwise monthly
  const days = Math.round((new Date(p.to) - new Date(p.from)) / 86400000) + 1;
  let chart;
  if (days <= 62) {
    const arr = Array.from({ length: days }, (_, i) => { const d = shiftDay(p.from, i); return { d, v: sum(exps.filter((t) => t.date === d)) }; });
    const max = Math.max(1, ...arr.map((x) => x.v));
    const peak = arr.reduce((a, b) => (b.v > a.v ? b : a), arr[0]);
    chart = `<div class="card"><div class="card-head"><h2>${tr('Pengeluaran harian')}</h2></div>
      <div class="daily">${arr.map((x) => `<i class="${x.v ? '' : 'zero'}" style="height:${x.v ? Math.max(4, (x.v / max) * 100) : 2}%" title="${x.d}: ${isHidden() ? '' : nf().format(x.v)}"></i>`).join('')}</div>
      <div class="axis"><span>${Number(p.from.slice(8))}</span><span>${Number(p.to.slice(8))}</span></div>
      ${peak.v ? `<p class="muted small" style="margin-top:10px">${tr('Hari paling boros: {d} ({x})', { d: dayLabel(peak.d), x: money(peak.v) })}</p>` : ''}</div>`;
  } else {
    const list = monthsIn(p).slice(-24).map((m) => { const st = monthStats(m); return { m, inc: st.income, exp: st.expense }; });
    const max = Math.max(1, ...list.flatMap((x) => [x.inc, x.exp]));
    chart = `<div class="card"><div class="card-head"><h2>${tr('Pemasukan vs pengeluaran')}</h2></div>
      <div class="bars">${list.map((x) => `<div class="col" data-month="${x.m}" title="${monthName(x.m)}"><div class="stack"><i class="inc" style="height:${(x.inc / max) * 100}%"></i><i class="exp" style="height:${(x.exp / max) * 100}%"></i></div><small>${monthShort(x.m)}</small></div>`).join('')}</div>
      <div class="chart-legend"><span><i style="background:var(--income)"></i>${tr('Pemasukan')}</span><span><i style="background:var(--expense)"></i>${tr('Pengeluaran')}</span></div></div>`;
  }
  const top = [...exps].sort((a, b) => b.amount - a.amount).slice(0, 5);
  const activeDays = Math.min(days, Math.round((new Date(Math.min(new Date(p.to), new Date(today()))) - new Date(p.from)) / 86400000) + 1);

  page.innerHTML = `
    <div class="period-bar">
      ${p.preset === 'month' ? `<button class="icon-btn" id="pprev" ${canPrev ? '' : 'disabled'} aria-label="${tr('Bulan sebelumnya')}">${ic('left')}</button>` : ''}
      <button class="period-btn" id="pbtn">${ic('calendar')}<span>${esc(periodLabel(p))}</span>${ic('down')}</button>
      ${p.preset === 'month' ? `<button class="icon-btn" id="pnext" ${canNext ? '' : 'disabled'} aria-label="${tr('Bulan berikutnya')}">${ic('right')}</button>` : ''}
    </div>
    ${healthCard(p)}
    <div class="stats four big-stats">
      <div class="stat"><span>${tr('Yang ditabung')}</span><b class="pos">${money(s.saved)}</b>${delta(s.saved, prev.saved, false)}</div>
      <div class="stat"><span>${tr('Rasio menabung')}</span><b class="pos">${s.income ? (s.ratio * 100).toFixed(1).replace('.', lang === 'en' ? '.' : ',') : 0}%</b><span class="delta muted">${tr('dari pemasukan')}</span></div>
      <div class="stat"><span>${ic('down')}${tr('Pemasukan')}</span><b>${money(s.income)}</b>${delta(s.income, prev.income, false)}</div>
      <div class="stat"><span>${ic('up')}${tr('Pengeluaran')}</span><b>${money(s.expense)}</b>${delta(s.expense, prev.expense, true)}</div>
    </div>
    ${adjustCard(s.items)}
    ${s.expense ? `<div class="insight"><span class="mi">${ic('spark')}</span><p>${tr('Rata-rata {avg} per hari selama {n} hari. Selisih pemasukan dan pengeluaran {net}.', {
      avg: `<b>${money(s.expense / Math.max(1, activeDays))}</b>`, n: activeDays, net: `<b class="${s.net < 0 ? 'neg' : 'pos'}">${money(s.net, { sign: true })}</b>`,
    })}</p></div>` : ''}
    <div class="grid-2"><div class="col">
      ${donutCard(exps, 'Komposisi pengeluaran')}
      ${chart}
      ${top.length ? `<div class="card"><div class="card-head"><h2>${tr('Pengeluaran terbesar')}</h2></div><div class="tx-list" style="box-shadow:none;margin:0 -18px -18px;border-radius:0 0 var(--r-lg) var(--r-lg)">${top.map(txRow).join('')}</div></div>` : ''}
    </div><div class="col">
      ${groupHtml || `<div class="card"><p class="muted">${tr('Tidak ada pengeluaran pada periode ini.')}</p></div>`}
    </div></div>`;
  bindTxRows(page);
  $('#pbtn').onclick = openPeriodSheet;
  $('#pprev')?.addEventListener('click', () => { state.period = periodFor('month', shiftMonth(p.month, -1)); render(); });
  $('#pnext')?.addEventListener('click', () => { state.period = periodFor('month', shiftMonth(p.month, 1)); render(); });
  $$('.bars .col', page).forEach((c) => c.addEventListener('click', () => { state.period = periodFor('month', c.dataset.month); render(); }));
  $$('[data-sub]', page).forEach((b) => b.addEventListener('click', () => {
    resetFilter();
    Object.assign(state.filter, { from: p.from, to: p.to, type: 'expense', cat: b.dataset.cat, sub: b.dataset.sub === b.dataset.cat ? '' : b.dataset.sub });
    location.hash = 'tx';
  }));
}

// ---------- more ----------
function renderMore(page) {
  const mi = (href, icon, label, small) => `<a href="#${href}"><span class="mi">${ic(icon)}</span><span class="txt">${tr(label)}<small>${small}</small></span><span class="chev">${ic('right')}</span></a>`;
  const w = allWallets();
  page.innerHTML = `
    <div class="menu">
      ${mi('assets', 'wallet', 'Aset', tr('Kekayaan bersih {x}', { x: money(netWorth().total) }))}
      ${mi('budgets', 'target', 'Anggaran', overBudgetCount() ? `<span class="neg">${tr('{n} anggaran lewat batas', { n: overBudgetCount() })}</span>` : tr('{n} anggaran aktif', { n: Object.keys(state.budgets).length }))}
      ${mi('goals', 'flag', 'Target Tabungan', tr('{n} target', { n: state.goals.length }))}
      ${mi('data', 'data', 'Impor & Ekspor', tr('Excel, CSV, backup'))}
      ${mi('settings', 'settings', 'Pengaturan', tr('Bahasa, tema, privasi'))}
    </div>
    ${accountCard()}
    <p class="muted small" style="text-align:center">${tr('Catatan Belanja')} v${VERSION}</p>`;
  bindAccount(page);
}

// ---------- assets (wallets, other assets, debts) ----------
const ADJ = 'Penyesuaian Saldo';
const ASSET_KINDS = [['emas', 'Emas'], ['properti', 'Properti'], ['kendaraan', 'Kendaraan'], ['investasi', 'Investasi'], ['lainnya', 'Lainnya']];
const isLoan = (x) => x.kind === 'utang' || x.kind === 'piutang';
const assetIcon = { emas: 'spark', properti: 'home', kendaraan: 'swap', investasi: 'chart', piutang: 'file', lainnya: 'grid', utang: 'alert' };
function netWorth() {
  const cash = allWallets().reduce((a, [, v]) => a + v, 0);
  const other = state.assets.filter((x) => !isLoan(x)).reduce((a, x) => a + x.value, 0);
  const receivable = state.assets.filter((x) => x.kind === 'piutang').reduce((a, x) => a + x.value, 0);
  const debt = state.assets.filter((x) => x.kind === 'utang').reduce((a, x) => a + x.value, 0);
  return { cash, other, receivable, debt, total: cash + other + receivable - debt };
}
const saveAssets = async () => { await db.setKV('assets', state.assets); cloud.saveMeta(); };

async function adjustWallet(wallet, actual, date = today()) {
  const cur = allWallets().find(([w]) => w === wallet)?.[1] || 0;
  const diff = Math.round(actual - cur);
  if (!diff) return false;
  const item = { id: newId(), createdAt: Date.now(), type: diff > 0 ? 'income' : 'expense', amount: Math.abs(diff), date,
    category: ADJ, subcategory: ADJ, wallet, toWallet: '', note: tr('Penyesuaian saldo') };
  await saveTx(item);
  return true;
}

function renderAssets(page) {
  const w = allWallets();
  const nw = netWorth();
  const others = state.assets.filter((x) => !isLoan(x));
  const loans = state.assets.filter(isLoan);
  const open = loans.filter((x) => x.value > 0).sort((a, b) => (a.due || '9999') .localeCompare(b.due || '9999'));
  const paid = loans.filter((x) => x.value <= 0);
  const row = (x) => {
    const c = colorOf(x.name);
    return `<button class="wallet-card" data-asset="${x.id}"><span class="av" style="background:${c}22;color:${c}">${ic(assetIcon[x.kind] || 'grid')}</span>
      <span class="main"><span class="nm">${esc(x.name)}</span><span class="sm">${tr(ASSET_KINDS.find(([k]) => k === x.kind)?.[1] || 'Lainnya')}${x.updatedAt ? ' · ' + tr('diperbarui {d}', { d: new Date(x.updatedAt).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) }) : ''}</span></span>
      <b>${money(x.value)}</b></button>`;
  };
  const loanRow = (x) => {
    const debt = x.kind === 'utang';
    const overdue = x.value > 0 && x.due && x.due < today();
    const pct = x.original ? clamp01(1 - x.value / x.original) : 0;
    return `<button class="wallet-card loan" data-loan="${x.id}"><span class="av" style="background:var(--${debt ? 'expense' : 'income'}-soft);color:var(--${debt ? 'expense' : 'income'})">${ic(debt ? 'up' : 'down')}</span>
      <span class="main"><span class="nm">${esc(x.name)}</span>
        <span class="sm"><span class="tagx ${debt ? 'neg' : 'pos'}">${tr(debt ? 'Utang' : 'Piutang')}</span>${x.value <= 0 ? ' · ' + tr('Lunas') : x.due ? ` · <span class="${overdue ? 'neg' : ''}">${tr(overdue ? 'Lewat tempo {d}' : 'Jatuh tempo {d}', { d: new Date(x.due + 'T00:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) })}</span>` : ''}</span>
        ${x.original && x.value > 0 && pct > 0 ? `<span class="progress" style="display:block;margin-top:6px"><i style="width:${pct * 100}%;background:var(--${debt ? 'expense' : 'income'})"></i></span>` : ''}</span>
      <b class="${debt ? 'neg' : 'pos'}">${x.value <= 0 ? '✓' : debt ? money(-x.value) : money(x.value)}</b></button>`;
  };
  page.innerHTML = `
    <section class="hero"><div class="lbl">${tr('Kekayaan bersih')}</div><div class="big">${money(nw.total)}</div>
      <div class="split three">
        <div class="pill"><div style="min-width:0"><span>${tr('Kas & rekening')}</span><b>${money(nw.cash)}</b></div></div>
        <div class="pill"><div style="min-width:0"><span>${tr('Aset & piutang')}</span><b>${money(nw.other + nw.receivable)}</b></div></div>
        <div class="pill"><div style="min-width:0"><span>${tr('Utang')}</span><b>${nw.debt ? money(-nw.debt) : money(0)}</b></div></div>
      </div></section>
    <div class="sec-head"><h2>${tr('Dompet & rekening')}</h2><button class="link" id="adjust-all">${tr('Sesuaikan saldo')}</button></div>
    <div class="list-gap">${w.map(([name, v]) => {
      const c = colorOf(name);
      return `<button class="wallet-card" data-w="${esc(name)}"><span class="av" style="background:${c}22;color:${c}">${ic('wallet')}</span>
        <span class="main"><span class="nm">${esc(name)}</span><span class="sm">${tr('Ketuk untuk sesuaikan saldo')}</span></span><b class="${v < 0 ? 'neg' : ''}">${money(v)}</b></button>`;
    }).join('')}
    <button class="btn ghost block" id="add-wallet">${ic('plus')}${tr('Tambah dompet')}</button></div>
    <div class="sec-head"><h2>${tr('Utang & Piutang')}</h2><button class="link" data-newloan="1">+ ${tr('Tambah')}</button></div>
    <div class="stats">
      <div class="stat"><span>${ic('up')}${tr('Utang saya')}</span><b class="neg">${money(nw.debt)}</b><span class="delta muted">${tr('{n} belum lunas', { n: open.filter((x) => x.kind === 'utang').length })}</span></div>
      <div class="stat"><span>${ic('down')}${tr('Piutang saya')}</span><b class="pos">${money(nw.receivable)}</b><span class="delta muted">${tr('{n} belum lunas', { n: open.filter((x) => x.kind === 'piutang').length })}</span></div>
    </div>
    <div class="list-gap">${open.map(loanRow).join('') || `<p class="muted small">${tr('Belum ada utang atau piutang. Catat uang yang Anda pinjam atau pinjamkan supaya tidak lupa.')}</p>`}
      ${paid.length ? `<details class="paid"><summary>${tr('Sudah lunas ({n})', { n: paid.length })}</summary><div class="list-gap">${paid.map(loanRow).join('')}</div></details>` : ''}</div>
    <div class="sec-head"><h2>${tr('Aset lain')}</h2><button class="link" data-new="asset">+ ${tr('Tambah')}</button></div>
    <div class="list-gap">${others.map(row).join('') || `<p class="muted small">${tr('Catat emas, tanah, kendaraan, atau investasi supaya kekayaan bersih terlihat lengkap.')}</p>`}</div>`;
  $$('[data-w]', page).forEach((b) => b.addEventListener('click', () => openWalletActions(b.dataset.w)));
  $('#add-wallet').onclick = openWalletSheet;
  $('#adjust-all').onclick = openAdjustAll;
  $$('[data-new]', page).forEach((b) => b.onclick = () => openAssetSheet(null));
  $$('[data-newloan]', page).forEach((b) => b.onclick = () => openLoanSheet(null));
  $$('[data-asset]', page).forEach((b) => b.onclick = () => openAssetSheet(state.assets.find((x) => x.id === b.dataset.asset)));
  $$('[data-loan]', page).forEach((b) => b.onclick = () => openLoanSheet(state.assets.find((x) => x.id === b.dataset.loan)));
}

// ---------- debts & receivables ----------
async function loanCashTx(x, amount, wallet, kind) {
  // kind: 'open' (money moves when the loan starts) or 'pay' (repayment)
  if (!wallet || !amount) return;
  const debt = x.kind === 'utang';
  const incoming = kind === 'open' ? debt : !debt; // borrowing or being repaid brings money in
  await saveTx({ id: newId(), createdAt: Date.now(), type: incoming ? 'income' : 'expense', amount, date: today(),
    category: LOAN_CAT, subcategory: debt ? 'Utang' : 'Piutang', wallet, toWallet: '',
    note: `${tr(kind === 'open' ? (debt ? 'Pinjam dari' : 'Pinjamkan ke') : (debt ? 'Bayar utang ke' : 'Terima bayaran dari'))} ${x.name}` });
}
function walletPick(id, selected) {
  return `<div class="hscroll" id="${id}"><button type="button" class="wpill" data-v="" aria-pressed="${!selected}">${tr('Tidak dicatat')}</button>${allWallets().map(([w]) => `<button type="button" class="wpill" data-v="${esc(w)}" aria-pressed="${selected === w}">${ic('wallet')}${esc(w)}</button>`).join('')}</div>`;
}
function bindWalletPick(root, id, onPick) {
  $$(`#${id} .wpill`, root).forEach((b) => b.onclick = () => { $$(`#${id} .wpill`, root).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); onPick(b.dataset.v); });
}
function openLoanSheet(x) {
  const sheet = $('#sheet');
  let kind = x?.kind || 'utang';
  let wallet = '';
  const draw = () => {
    const debt = kind === 'utang';
    sheet.innerHTML = `<form class="sheet-in" id="lf"><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(x ? 'Ubah utang/piutang' : 'Tambah utang/piutang')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      <div class="seg type" id="lkind"><button type="button" data-v="utang" data-t="expense" aria-pressed="${debt}">${tr('Utang (saya pinjam)')}</button><button type="button" data-v="piutang" aria-pressed="${!debt}">${tr('Piutang (saya pinjamkan)')}</button></div>
      <label class="field"><span>${tr(debt ? 'Pinjam dari siapa?' : 'Dipinjamkan ke siapa?')}</span><input id="lname" value="${esc(x?.name || '')}" placeholder="${tr(debt ? 'mis. Bank BSI, Pak Ahmad' : 'mis. Adik, Teman kantor')}" autocomplete="off"></label>
      <label class="amount-in ${debt ? 'expense' : 'income'}"><span>Rp</span><input id="lval" inputmode="numeric" placeholder="0" value="${x ? num(x.value) : ''}" aria-label="${tr('Sisa yang belum dibayar')}"></label>
      <p class="muted small" style="text-align:center;margin-top:-8px">${tr(x ? 'Sisa yang belum dibayar' : 'Jumlah pinjaman')}${x?.original ? ` · ${tr('awal {x}', { x: money(x.original, { force: true }) })}` : ''}</p>
      <div class="row"><label class="field"><span>${tr('Jatuh tempo (opsional)')}</span><input type="date" id="ldue" value="${x?.due || ''}"></label>
        <label class="field"><span>${tr('Catatan (opsional)')}</span><input id="lnote" value="${esc(x?.note || '')}" autocomplete="off"></label></div>
      ${x ? '' : `<div class="field"><span>${tr(debt ? 'Uangnya masuk ke dompet' : 'Uangnya keluar dari dompet')}</span>${walletPick('lwallet', wallet)}</div>`}
      <p class="error" id="lerr"></p>
      ${x && x.value > 0 ? `<div class="actions"><button type="button" class="btn soft" id="lpay">${ic(debt ? 'up' : 'down')}${tr(debt ? 'Bayar cicilan' : 'Terima pembayaran')}</button><button type="button" class="btn ghost" id="lpaid">✓ ${tr('Tandai lunas')}</button></div>` : ''}
      ${x?.history?.length ? `<details class="paid"><summary>${tr('Riwayat pembayaran ({n})', { n: x.history.length })}</summary>${x.history.map((h) => `<div class="hist"><span>${esc(h.date)}</span><b>${money(h.amount, { force: true })}</b></div>`).join('')}</details>` : ''}
      <div class="actions">${x ? `<button type="button" class="btn danger" id="ldel">${ic('trash')}</button>` : ''}<button class="btn primary" type="submit">${tr('Simpan')}</button></div></form>`;
    $('[data-close]', sheet).onclick = () => sheet.close();
    moneyInput($('#lval', sheet));
    $$('#lkind button', sheet).forEach((b) => b.onclick = () => {
      const n = $('#lname', sheet).value, v = $('#lval', sheet).value, d = $('#ldue', sheet).value, no = $('#lnote', sheet).value;
      kind = b.dataset.v; draw();
      $('#lname', sheet).value = n; $('#lval', sheet).value = v; $('#ldue', sheet).value = d; $('#lnote', sheet).value = no;
    });
    if (!x) bindWalletPick(sheet, 'lwallet', (w) => (wallet = w));
    $('#ldel', sheet)?.addEventListener('click', async () => {
      if (!confirm(tr('Hapus item ini?'))) return;
      state.assets = state.assets.filter((a) => a.id !== x.id); await saveAssets(); sheet.close(); render();
    });
    $('#lpay', sheet)?.addEventListener('click', () => openLoanPaySheet(x));
    $('#lpaid', sheet)?.addEventListener('click', () => openLoanPaySheet(x, true));
    $('#lf', sheet).onsubmit = async (e) => {
      e.preventDefault();
      const name = $('#lname', sheet).value.trim();
      const value = readMoney($('#lval', sheet));
      if (!name) return void ($('#lerr', sheet).textContent = tr('Nama wajib diisi.'));
      if (!x && !value) return void ($('#lerr', sheet).textContent = tr('Jumlah harus lebih dari 0.'));
      const item = { ...(x || {}), id: x?.id || newId(), name, value, kind, debt: kind === 'utang', due: $('#ldue', sheet).value, note: $('#lnote', sheet).value.trim(),
        original: x?.original || value, history: x?.history || [], wallet: x?.wallet || wallet, updatedAt: Date.now() };
      if (x) state.assets[state.assets.findIndex((a) => a.id === x.id)] = item; else state.assets.push(item);
      await saveAssets();
      if (!x) await loanCashTx(item, value, wallet, 'open');
      sheet.close(); toast(tr('Tersimpan')); render();
    };
  };
  draw();
  sheet.showModal();
}
function openLoanPaySheet(x, full = false) {
  const sheet = $('#sheet');
  const debt = x.kind === 'utang';
  let wallet = x.wallet && allWallets().some(([w]) => w === x.wallet) ? x.wallet : '';
  sheet.innerHTML = `<form class="sheet-in" id="lpf"><div class="grab"></div>
    <div class="sheet-head"><h2>${esc(x.name)}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="muted small">${tr('Sisa')}: <b style="color:var(--text)">${money(x.value, { force: true })}</b></p>
    <label class="amount-in ${debt ? 'expense' : 'income'}"><span>Rp</span><input id="pamt" inputmode="numeric" value="${num(full ? x.value : 0) === '0' ? '' : num(full ? x.value : 0)}" placeholder="0" aria-label="${tr('Jumlah')}"></label>
    <div class="field"><span>${tr(debt ? 'Dibayar dari dompet' : 'Diterima di dompet')}</span>${walletPick('pwallet', wallet)}</div>
    <button class="btn primary block" type="submit">${tr(debt ? 'Catat pembayaran' : 'Catat penerimaan')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  moneyInput($('#pamt', sheet));
  bindWalletPick(sheet, 'pwallet', (w) => (wallet = w));
  $('#lpf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const amt = Math.min(readMoney($('#pamt', sheet)), x.value);
    if (!amt) return;
    x.value -= amt;
    x.history = [...(x.history || []), { date: today(), amount: amt }];
    x.updatedAt = Date.now();
    await saveAssets();
    await loanCashTx(x, amt, wallet, 'pay');
    sheet.close();
    toast(x.value <= 0 ? tr('Lunas!') : tr('Pembayaran dicatat'));
    render();
  };
  sheet.showModal();
  $('#pamt', sheet).focus();
}

function openWalletActions(name) {
  const sheet = $('#sheet');
  const bal = allWallets().find(([w]) => w === name)?.[1] || 0;
  sheet.innerHTML = `<form class="sheet-in" id="waf"><div class="grab"></div>
    <div class="sheet-head"><h2>${esc(name)}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="muted small">${tr('Saldo di aplikasi')}: <b style="color:var(--text)">${money(bal, { force: true })}</b></p>
    <label class="field"><span>${tr('Saldo sebenarnya sekarang')}</span><input id="wactual" inputmode="numeric" value="${num(Math.max(0, bal))}"></label>
    <p class="muted small">${tr('Selisihnya dicatat sebagai "Penyesuaian Saldo" dan tidak dihitung sebagai pemasukan atau pengeluaran.')}</p>
    <div class="actions"><button type="button" class="btn ghost" id="wtx">${ic('list')}${tr('Transaksi')}</button><button class="btn primary" type="submit">${tr('Simpan saldo')}</button></div></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  moneyInput($('#wactual', sheet));
  $('#wtx', sheet).onclick = () => { sheet.close(); resetFilter(); state.filter.wallet = name; location.hash = 'tx'; };
  $('#waf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const changed = await adjustWallet(name, readMoney($('#wactual', sheet)));
    sheet.close();
    toast(tr(changed ? 'Saldo disesuaikan' : 'Saldo sudah sesuai'));
    render();
  };
  sheet.showModal();
  $('#wactual', sheet).select();
}

function openAdjustAll() {
  const sheet = $('#sheet');
  const w = allWallets();
  sheet.innerHTML = `<form class="sheet-in" id="aaf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Sesuaikan saldo')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="muted small">${tr('Isi saldo sebenarnya di setiap dompet, misalnya sesuai saldo di Budggt atau rekening bank. Selisihnya dicatat otomatis.')}</p>
    ${w.map(([name, v], i) => `<label class="field"><span>${esc(name)} <small class="muted">(${tr('di aplikasi')}: ${money(v, { force: true })})</small></span><input data-i="${i}" inputmode="numeric" value="${num(v)}"></label>`).join('')}
    <label class="field"><span>${tr('Tanggal penyesuaian')}</span><input type="date" id="adate" value="${today()}"></label>
    <button class="btn primary block" type="submit">${tr('Simpan semua')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  $$('input[data-i]', sheet).forEach((el) => {
    el.oninput = (e) => { const neg = e.target.value.trim().startsWith('-'); const d = e.target.value.replace(/\D/g, ''); e.target.value = d ? (neg ? '-' : '') + num(Number(d)) : neg ? '-' : ''; };
  });
  $('#aaf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const date = $('#adate', sheet).value || today();
    let n = 0;
    for (const el of $$('input[data-i]', sheet)) {
      const raw = el.value.trim();
      const val = (raw.startsWith('-') ? -1 : 1) * (Number(raw.replace(/\D/g, '')) || 0);
      if (await adjustWallet(w[Number(el.dataset.i)][0], val, date)) n++;
    }
    sheet.close();
    toast(tr('{n} dompet disesuaikan', { n }));
    render();
  };
  sheet.showModal();
}

function openAssetSheet(x, debt = false) {
  const sheet = $('#sheet');
  const isDebt = false;
  let kind = x?.kind || 'emas';
  const draw = () => {
    sheet.innerHTML = `<form class="sheet-in" id="asf"><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(x ? (isDebt ? 'Ubah utang' : 'Ubah aset') : (isDebt ? 'Tambah utang' : 'Tambah aset'))}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      ${isDebt ? '' : `<div class="pick" id="akind">${ASSET_KINDS.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${kind === k}">${tr(l)}</button>`).join('')}</div>`}
      <label class="field"><span>${tr('Nama')}</span><input id="aname" value="${esc(x?.name || '')}" placeholder="${tr(isDebt ? 'mis. Cicilan motor, KPR' : 'mis. Emas Antam 10 gr, Tanah Sawah')}" autocomplete="off"></label>
      <label class="amount-in"><span>Rp</span><input id="aval" inputmode="numeric" placeholder="0" value="${x ? num(x.value) : ''}" aria-label="${tr(isDebt ? 'Sisa utang' : 'Nilai saat ini')}"></label>
      <p class="muted small" style="text-align:center">${tr(isDebt ? 'Sisa utang' : 'Nilai saat ini')}</p>
      <p class="error" id="aerr"></p>
      <div class="actions">${x ? `<button type="button" class="btn danger" id="adel">${ic('trash')}${tr('Hapus')}</button>` : ''}<button class="btn primary" type="submit">${tr('Simpan')}</button></div></form>`;
    $('[data-close]', sheet).onclick = () => sheet.close();
    moneyInput($('#aval', sheet));
    $$('#akind button', sheet).forEach((b) => b.onclick = () => { const n = $('#aname', sheet).value, val = $('#aval', sheet).value; kind = b.dataset.k; draw(); $('#aname', sheet).value = n; $('#aval', sheet).value = val; });
    $('#adel', sheet)?.addEventListener('click', async () => {
      if (!confirm(tr('Hapus item ini?'))) return;
      state.assets = state.assets.filter((a) => a.id !== x.id); await saveAssets(); sheet.close(); render();
    });
    $('#asf', sheet).onsubmit = async (e) => {
      e.preventDefault();
      const name = $('#aname', sheet).value.trim();
      const value = readMoney($('#aval', sheet));
      if (!name) return void ($('#aerr', sheet).textContent = tr('Nama wajib diisi.'));
      const item = { id: x?.id || newId(), name, value, kind: isDebt ? 'utang' : kind, debt: isDebt, updatedAt: Date.now() };
      if (x) state.assets[state.assets.findIndex((a) => a.id === x.id)] = item; else state.assets.push(item);
      await saveAssets(); sheet.close(); toast(tr('Tersimpan')); render();
    };
  };
  draw();
  sheet.showModal();
}

function openWalletSheet() {
  const sheet = $('#sheet');
  sheet.innerHTML = `<form class="sheet-in" id="wf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Tambah dompet')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <label class="field"><span>${tr('Nama dompet')}</span><input id="wname" placeholder="${tr('mis. BRI, GoPay, Tabungan')}" autocomplete="off"></label>
    <label class="field"><span>${tr('Saldo awal (opsional)')}</span><input id="wbal" inputmode="numeric" placeholder="0" autocomplete="off"></label>
    <p class="error" id="werr"></p>
    <button class="btn primary block" type="submit">${tr('Simpan')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  $('#wbal', sheet).oninput = (e) => { const d = e.target.value.replace(/\D/g, ''); e.target.value = d ? num(Number(d)) : ''; };
  $('#wf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#wname', sheet).value.trim();
    if (!name) return void ($('#werr', sheet).textContent = tr('Nama dompet wajib diisi.'));
    if (allWallets().some(([w]) => w.toLowerCase() === name.toLowerCase())) return void ($('#werr', sheet).textContent = tr('Dompet ini sudah ada.'));
    const bal = Number($('#wbal', sheet).value.replace(/\D/g, '')) || 0;
    state.extraWallets.push(name);
    await db.setKV('wallets', state.extraWallets);
    cloud.saveMeta();
    if (bal) await saveTx({ id: newId(), createdAt: Date.now(), type: 'income', amount: bal, date: today(), category: 'Saldo Awal', subcategory: 'Saldo Awal', wallet: name, toWallet: '', note: tr('Saldo awal') });
    sheet.close();
    toast(tr('Dompet ditambahkan'));
    render();
  };
  sheet.showModal();
  $('#wname', sheet).focus();
}

// ---------- budgets ----------
function renderBudgets(page) {
  ensureMonth();
  const rows = budgetRows(state.month);
  const totalB = rows.reduce((a, b) => a + b.amount, 0);
  const totalS = rows.reduce((a, b) => a + b.spent, 0);
  const nav = monthNav(render);
  page.innerHTML = `${nav.html}
    ${rows.length ? `<section class="hero"><div class="lbl">${tr('Sisa anggaran')}</div><div class="big" style="margin-bottom:10px">${money(totalB - totalS)}</div>
      <div class="progress" style="background:rgb(255 255 255 / .2)"><i style="width:${Math.min(100, (totalS / Math.max(1, totalB)) * 100)}%;background:#fff"></i></div>
      <div class="small" style="opacity:.88;margin-top:8px">${tr('Terpakai {a} dari {b}', { a: money(totalS), b: money(totalB) })}</div></section>
      <div class="card">${rows.map(budgetRowHtml).join('')}</div>`
      : `<div class="card empty"><div class="art">${ic('target')}</div><h3>${tr('Belum ada anggaran')}</h3><p class="small">${tr('Atur batas belanja bulanan per kategori supaya pengeluaran lebih terkendali.')}</p></div>`}
    <button class="btn primary block" id="add-budget">${ic('plus')}${tr('Tambah anggaran')}</button>
    <p class="muted small">${tr('Anggaran berlaku setiap bulan. Ketuk anggaran untuk mengubah atau menghapus.')}</p>`;
  nav.bind(page);
  $('#add-budget').onclick = () => openBudgetSheet();
  $$('[data-budget]', page).forEach((b) => b.addEventListener('click', () => openBudgetSheet(b.dataset.budget)));
}
function avgSpend(cat, sub) {
  const ms = months().slice(1, 4); // last 3 complete-ish months before latest
  const list = ms.length ? ms : months().slice(0, 1);
  const total = list.reduce((a, m) => a + sum(inMonth(m).filter((t) => isExpense(t) && t.category === cat && (!sub || t.subcategory === sub))), 0);
  return Math.round(total / Math.max(1, list.length) / 1000) * 1000;
}
function openBudgetSheet(key) {
  const sheet = $('#sheet');
  let [cat, sub] = key ? key.split('::') : ['', ''];
  sub = sub || '';
  let amount = key ? state.budgets[key] : 0;
  const cats = uniq(state.items.filter(isExpense).map((t) => t.category));
  const draw = () => {
    const subs = uniq(state.items.filter((t) => isExpense(t) && t.category === cat).map((t) => t.subcategory));
    const sug = cat ? avgSpend(cat, sub) : 0;
    sheet.innerHTML = `<form class="sheet-in" id="bf"><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(key ? 'Ubah anggaran' : 'Tambah anggaran')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      <label class="field"><span>${tr('Kategori')}</span><select id="bcat"><option value="">${tr('Pilih kategori')}</option>${cats.map((c) => `<option ${c === cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <label class="field"><span>${tr('Sub kategori (opsional)')}</span><select id="bsub" ${cat ? '' : 'disabled'}><option value="">${tr('Semua sub kategori')}</option>${subs.map((c) => `<option ${c === sub ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <label class="amount-in"><span>Rp</span><input id="bamt" inputmode="numeric" placeholder="0" value="${amount ? num(amount) : ''}" aria-label="${tr('Batas per bulan')}"></label>
      ${sug ? `<button type="button" class="btn soft" id="bsug">${ic('spark')}${tr('Pakai rata-rata 3 bulan: {x}', { x: money(sug, { force: true }) })}</button>` : ''}
      <p class="error" id="berr"></p>
      <div class="actions">${key ? `<button type="button" class="btn danger" id="bdel">${ic('trash')}${tr('Hapus')}</button>` : ''}<button class="btn primary" type="submit">${tr('Simpan')}</button></div></form>`;
    const readAmt = () => (amount = Number($('#bamt', sheet).value.replace(/\D/g, '')) || 0);
    $('[data-close]', sheet).onclick = () => sheet.close();
    $('#bcat', sheet).onchange = (e) => { readAmt(); cat = e.target.value; sub = ''; draw(); };
    $('#bsub', sheet).onchange = (e) => { readAmt(); sub = e.target.value; draw(); };
    $('#bamt', sheet).oninput = (e) => { const d = e.target.value.replace(/\D/g, ''); e.target.value = d ? num(Number(d)) : ''; };
    $('#bsug', sheet)?.addEventListener('click', () => { amount = sug; $('#bamt', sheet).value = num(sug); });
    $('#bdel', sheet)?.addEventListener('click', async () => {
      delete state.budgets[key];
      await db.setKV('budgets', state.budgets); cloud.saveMeta();
      sheet.close(); toast(tr('Anggaran dihapus')); render();
    });
    $('#bf', sheet).onsubmit = async (e) => {
      e.preventDefault();
      readAmt();
      if (!cat) return void ($('#berr', sheet).textContent = tr('Pilih kategori.'));
      if (!amount) return void ($('#berr', sheet).textContent = tr('Jumlah harus lebih dari 0.'));
      if (key) delete state.budgets[key];
      state.budgets[sub ? `${cat}::${sub}` : cat] = amount;
      await db.setKV('budgets', state.budgets); cloud.saveMeta();
      sheet.close(); toast(tr('Anggaran disimpan')); render();
    };
  };
  draw();
  sheet.showModal();
}

// ---------- data ----------
function renderData(page) {
  const ms = months();
  page.innerHTML = `
    <div class="card"><div class="card-head"><h2>${tr('Impor dari Excel')}</h2></div>
      <label class="drop" id="drop">${ic('upload')}<b>${tr('Pilih file .xlsx')}</b><span class="small">${tr('atau seret file ke sini')}</span>
        <input type="file" id="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label>
      <div class="spacer"></div>
      <div class="seg" id="imode" style="margin-top:12px"><button type="button" data-v="merge" aria-pressed="true">${tr('Gabungkan')}</button><button type="button" data-v="replace" aria-pressed="false">${tr('Ganti semua')}</button></div>
      <p class="muted small" style="margin-top:10px">${tr('Gabungkan akan melewati transaksi yang sudah ada, jadi aman untuk impor ulang file terbaru.')}</p>
      <p class="status" id="istatus" role="status" style="margin-top:10px"></p>
    </div>
    <div class="menu">
      <button id="csv"><span class="mi">${ic('file')}</span><span class="txt">${tr('Ekspor CSV')}<small>${tr('Kolom sama dengan export Excel')}</small></span><span class="chev">${ic('download')}</span></button>
      <button id="backup"><span class="mi">${ic('shield')}</span><span class="txt">${tr('Backup lengkap')}<small>${tr('Transaksi, anggaran, dompet (.json)')}</small></span><span class="chev">${ic('download')}</span></button>
      <label class="item"><span class="mi">${ic('upload')}</span><span class="txt">${tr('Pulihkan dari backup')}<small>${tr('Mengganti semua data dengan isi file backup')}</small></span><span class="chev">${ic('right')}</span><input type="file" id="restore" accept=".json,application/json" hidden></label>
    </div>
    <div class="card"><div class="card-head"><h2>${tr('Penyimpanan')}</h2></div>
      <p class="small muted">${state.items.length ? tr('{n} transaksi tersimpan di perangkat ini, dari {a} sampai {b}.', { n: num(state.items.length), a: monthName(ms.at(-1)), b: monthName(ms[0]) }) : tr('Belum ada data tersimpan.')}</p>
      <button class="btn danger block" id="wipe" style="margin-top:14px">${ic('trash')}${tr('Hapus semua data')}</button></div>`;
  let mode = 'merge';
  $$('#imode button', page).forEach((b) => b.addEventListener('click', () => { mode = b.dataset.v; $$('#imode button', page).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));
  const status = $('#istatus');
  const doImport = async (file) => {
    if (!file) return;
    if (mode === 'replace' && state.items.length && !confirm(tr('Ganti {n} transaksi yang ada dengan isi file ini?', { n: num(state.items.length) }))) return;
    status.textContent = tr('Membaca file…');
    try {
      const { rows, sheetName } = await readXlsx(await file.arrayBuffer());
      const { items, skipped } = rowsToTransactions(rows);
      if (!items.length) throw new Error('Tidak ada transaksi yang terbaca dari file ini.');
      let added = items;
      if (mode === 'replace') await db.clear(); else added = newOnly(state.items, items);
      await db.putMany(added);
      await load();
      if (mode === 'replace') cloud.replaceAll(state.items); else cloud.putMany(added);
      db.persist();
      const dup = items.length - added.length;
      status.innerHTML = `<span class="pos">✓</span> ` + esc(
        tr('Berhasil: {n} transaksi ditambahkan dari sheet "{s}"', { n: num(added.length), s: sheetName }) +
        (dup ? tr(', {n} sudah ada dan dilewati', { n: num(dup) }) : '') +
        (skipped.length ? tr(', {n} baris tidak valid (baris {rows})', { n: skipped.length, rows: skipped.slice(0, 5).join(', ') }) : '') + '.');
      toast(tr('Impor selesai'));
      renderNav();
    } catch (err) {
      status.innerHTML = `<span class="neg">${esc(tr('Gagal impor: ') + tr(err.message))}</span>`;
    }
  };
  $('#file').onchange = (e) => doImport(e.target.files[0]);
  const drop = $('#drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); doImport(e.dataTransfer.files[0]); });

  const download = (content, name, type) => {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([content], { type })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };
  $('#csv').onclick = () => download(toCsv(state.items), `catatan-belanja-${today()}.csv`, 'text/csv;charset=utf-8');
  $('#backup').onclick = () => download(JSON.stringify({ app: 'catatan-belanja', version: 2, exportedAt: new Date().toISOString(), transactions: state.items, budgets: state.budgets, wallets: state.extraWallets, goals: state.goals, assets: state.assets }, null, 1), `catatan-belanja-backup-${today()}.json`, 'application/json');
  $('#restore').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.transactions)) throw new Error(tr('File backup tidak valid.'));
      if (!confirm(tr('Ganti semua data dengan isi backup ({n} transaksi)?', { n: num(data.transactions.length) }))) return;
      const clean = data.transactions.filter((t) => t && t.id && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && TYPES[t.type] && Number.isFinite(t.amount));
      await db.clear();
      await db.putMany(clean);
      await db.setKV('budgets', data.budgets && typeof data.budgets === 'object' ? data.budgets : {});
      await db.setKV('wallets', Array.isArray(data.wallets) ? data.wallets.filter((w) => typeof w === 'string') : []);
      await db.setKV('assets', Array.isArray(data.assets) ? data.assets.filter((a) => a && a.id && a.name && Number.isFinite(a.value)) : []);
      await db.setKV('goals', Array.isArray(data.goals) ? data.goals.filter((g) => g && g.id && g.name && Number.isFinite(g.target)) : []);
      await load();
      cloud.replaceAll(state.items);
      cloud.saveMeta();
      toast(tr('Backup dipulihkan'));
      render();
    } catch (err) {
      toast(tr('Gagal memulihkan: ') + err.message);
    }
  };
  $('#wipe').onclick = async () => {
    if (!state.items.length || !confirm(tr('Hapus semua transaksi dari perangkat ini? Tindakan ini tidak bisa dibatalkan.'))) return;
    await db.clear();
    state.items = [];
    cloud.replaceAll([]);
    toast(tr('Semua data dihapus'));
    render();
  };
}

// ---------- settings ----------
let deferredInstall = null;
function applyTheme() {
  const t = state.settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem('theme', t); } catch {}
  const dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  $$('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#101413' : '#f5f3ef'));
}
function renderSettings(page) {
  const seg = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
  const standalone = matchMedia('(display-mode: standalone)').matches;
  page.innerHTML = `
    <div class="section-title">${tr('Akun & sinkronisasi')}</div>
    ${accountCard()}
    <div class="section-title">${tr('Tampilan')}</div>
    <div class="card" style="display:flex;flex-direction:column;gap:16px">
      <div class="field"><span>${ic('globe')} ${tr('Bahasa')}</span>${seg('slang', [['id', 'Bahasa Indonesia'], ['en', 'English']], lang)}</div>
      <div class="field"><span>${tr('Tema')}</span>${seg('stheme', [['system', tr('Otomatis')], ['light', tr('Terang')], ['dark', tr('Gelap')]], state.settings.theme)}</div>
    </div>
    <div class="section-title">${tr('Privasi')}</div>
    <div class="menu">
      <label class="item"><span class="mi">${ic('lock')}</span><span class="txt">${tr('Sembunyikan otomatis')}<small>${tr('Nominal tersembunyi saat aplikasi dibuka, setelah ditinggal, atau tidak disentuh {m} menit. Ketuk ikon mata untuk melihat.', { m: state.settings.autoHideMin })}</small></span>
        <span class="switch"><input type="checkbox" id="sauto" ${state.settings.autoHide ? 'checked' : ''}><i></i></span></label>
      ${state.settings.autoHide ? `<div class="item" style="display:block;padding:12px 16px"><div class="field"><span>${tr('Sembunyikan lagi setelah (menit)')}</span>${seg('sautomin', [[1, '1'], [3, '3'], [5, '5'], [15, '15']], state.settings.autoHideMin)}</div></div>` : ''}
      <label class="item"><span class="mi">${ic('eyeoff')}</span><span class="txt">${tr('Selalu sembunyikan nominal')}<small>${tr('Tampilkan •••• sebagai ganti angka')}</small></span>
        <span class="switch"><input type="checkbox" id="shide" ${state.settings.hide ? 'checked' : ''}><i></i></span></label>
    </div>
    <div class="section-title">${tr('Peringatan anggaran')}</div>
    <div class="menu">
      <label class="item"><span class="mi">${ic('alert')}</span><span class="txt">${tr('Peringatan anggaran')}<small>${tr('Beri tahu saat pemakaian anggaran mencapai batas peringatan atau lewat batas.')}</small></span>
        <span class="switch"><input type="checkbox" id="salert" ${state.settings.budgetAlerts ? 'checked' : ''}><i></i></span></label>
      ${state.settings.budgetAlerts ? `<div class="item" style="display:block;padding:12px 16px"><div class="field"><span>${tr('Peringatkan saat terpakai')}</span>${seg('salertat', [[70, '70%'], [80, '80%'], [90, '90%'], [100, '100%']], state.settings.alertAt)}</div></div>
      <label class="item"><span class="mi">${ic('bell')}</span><span class="txt">${tr('Notifikasi HP')}<small>${tr(notifyStatus())}</small></span>
        <span class="switch"><input type="checkbox" id="snotify" ${state.settings.notify && notifyPermission() === 'granted' ? 'checked' : ''}><i></i></span></label>` : ''}
    </div>
    <div class="section-title">${tr('Skor kesehatan')}</div>
    <div class="card"><div class="field"><span>${tr('Dompet dana darurat')}</span>
      <div class="pick" id="semerg">${allWallets().map(([w]) => `<button type="button" data-v="${esc(w)}" aria-pressed="${emergencyWallets().includes(w)}">${esc(w)}</button>`).join('')}</div>
      <small class="muted">${tr('Dipakai untuk menghitung berapa bulan pengeluaran yang tertutup dana darurat.')}</small></div></div>
    <div class="section-title">${tr('Aplikasi')}</div>
    <div class="menu">
      ${standalone ? `<div class="item" style="display:flex;gap:14px;padding:15px 16px;align-items:center"><span class="mi">${ic('phone')}</span><span class="txt">${tr('Aplikasi sudah terpasang')}</span></div>`
        : `<button id="install"><span class="mi">${ic('phone')}</span><span class="txt">${tr('Pasang di perangkat')}<small>${tr(deferredInstall ? 'Tambahkan ke layar utama' : 'Di Chrome: menu ⋮ → Install app / Add to Home screen')}</small></span><span class="chev">${ic('right')}</span></button>`}
      <div class="item" style="display:flex;gap:14px;padding:15px 16px;align-items:center"><span class="mi">${ic('info')}</span><span class="txt">${tr('Catatan Belanja')} v${VERSION}<small>${tr('Semua data disimpan di perangkat ini dan bisa dipakai offline.')}</small></span></div>
    </div>`;
  bindAccount(page);
  $$('#slang button', page).forEach((b) => b.onclick = () => { setLang(b.dataset.v); render(); });
  $$('#stheme button', page).forEach((b) => b.onclick = () => { state.settings.theme = b.dataset.v; saveSettings(); applyTheme(); render(); });
  $('#shide', page).onchange = (e) => { state.settings.hide = e.target.checked; if (!e.target.checked) state.revealed = true; saveSettings(); render(); };
  $('#sauto', page).onchange = (e) => { state.settings.autoHide = e.target.checked; state.revealed = true; saveSettings(); armAutoHide(); render(); };
  $$('#sautomin button', page).forEach((b) => b.onclick = () => { state.settings.autoHideMin = Number(b.dataset.v); saveSettings(); armAutoHide(); render(); });
  $('#salert', page).onchange = (e) => { state.settings.budgetAlerts = e.target.checked; saveSettings(); render(); };
  $$('#salertat button', page).forEach((b) => b.onclick = () => { state.settings.alertAt = Number(b.dataset.v); saveSettings(); render(); });
  $('#snotify', page)?.addEventListener('change', async (e) => {
    if (e.target.checked) {
      if (notifyPermission() === 'unsupported') { toast(tr('Browser ini tidak mendukung notifikasi.')); e.target.checked = false; return; }
      const p = await Notification.requestPermission();
      state.settings.notify = p === 'granted';
      if (p !== 'granted') toast(tr('Izin notifikasi ditolak. Aktifkan lewat pengaturan situs di browser.'));
      else notify(tr('Notifikasi aktif'), tr('Anda akan diberi tahu saat anggaran hampir atau sudah lewat batas.'));
    } else state.settings.notify = false;
    saveSettings();
    render();
  });
  $$('#semerg button', page).forEach((b) => b.onclick = () => {
    const cur = emergencyWallets();
    state.settings.emergencyWallets = cur.includes(b.dataset.v) ? cur.filter((w) => w !== b.dataset.v) : [...cur, b.dataset.v];
    saveSettings();
    render();
  });
  $('#install', page)?.addEventListener('click', async () => {
    if (!deferredInstall) return toast(tr('Di Chrome: menu ⋮ → Install app / Add to Home screen'));
    deferredInstall.prompt();
    await deferredInstall.userChoice;
    deferredInstall = null;
    render();
  });
}

// ---------- auto-hide ----------
let autoHideTimer = null;
let leftAt = 0;
function armAutoHide() {
  clearTimeout(autoHideTimer);
  if (!state.settings.autoHide || !state.revealed) return;
  autoHideTimer = setTimeout(() => {
    if (state.settings.autoHide && state.revealed) { state.revealed = false; render(); }
  }, Math.max(1, state.settings.autoHideMin) * 60000);
}
function initAutoHide() {
  state.revealed = !state.settings.autoHide;
  let last = 0;
  const poke = () => { const n = Date.now(); if (n - last > 3000) { last = n; armAutoHide(); } };
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => window.addEventListener(ev, poke, { passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { leftAt = Date.now(); return; }
    if (state.settings.autoHide && state.revealed && Date.now() - leftAt > 10000) { state.revealed = false; render(); }
  });
}

// ---------- budget alerts ----------
const alertMonth = () => today().slice(0, 7);
function overBudgetCount() {
  if (!state.settings.budgetAlerts) return 0;
  return budgetRows(alertMonth()).filter((b) => b.pct > 1).length;
}
function budgetAlertHtml(ym) {
  if (!state.settings.budgetAlerts || ym !== alertMonth()) return '';
  const rows = budgetRows(ym).filter((b) => b.pct * 100 >= state.settings.alertAt);
  if (!rows.length) return '';
  return `<div class="alerts">${rows.map((b) => {
    const over = b.pct > 1;
    const name = b.sub || b.cat;
    return `<button class="alert ${over ? 'over' : 'warn'}" data-alert="${esc(b.key)}"><span class="mi">${ic('alert')}</span>
      <span class="txt"><b>${over ? tr('Anggaran {x} lewat batas', { x: esc(name) }) : tr('Anggaran {x} hampir habis', { x: esc(name) })}</b>
      <small>${over ? tr('Terpakai {p}%, lewat {a}', { p: Math.round(b.pct * 100), a: money(b.spent - b.amount) }) : tr('Terpakai {p}%, sisa {a}', { p: Math.round(b.pct * 100), a: money(b.amount - b.spent) })}</small></span>
      <span class="chev">${ic('right')}</span></button>`;
  }).join('')}</div>`;
}
const notifyPermission = () => ('Notification' in window ? Notification.permission : 'unsupported');
function notifyStatus() {
  const p = notifyPermission();
  if (p === 'unsupported') return 'Browser ini tidak mendukung notifikasi.';
  if (p === 'denied') return 'Diblokir di browser. Izinkan lewat pengaturan situs.';
  if (p === 'granted' && state.settings.notify) return 'Aktif di perangkat ini';
  return 'Kirim notifikasi saat anggaran hampir habis atau lewat batas';
}
async function notify(title, body, tag) {
  if (!state.settings.notify || notifyPermission() !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (reg?.showNotification) await reg.showNotification(title, { body, tag, icon: 'icon-192.png', badge: 'icon-192.png' });
    else new Notification(title, { body, tag, icon: 'icon-192.png' });
  } catch {}
}
async function checkBudgets(ym, item) {
  if (!state.settings.budgetAlerts || ym !== alertMonth()) return;
  let rows = budgetRows(ym).filter((b) => b.pct * 100 >= state.settings.alertAt);
  if (item) rows = rows.filter((b) => b.cat === item.category && (!b.sub || b.sub === item.subcategory));
  let changed = false;
  for (const b of rows) {
    const level = b.pct > 1 ? 'over' : 'warn';
    const key = `${ym}|${b.key}|${level}|${state.settings.alertAt}`;
    if (state.notified[key]) continue;
    state.notified[key] = Date.now();
    changed = true;
    const name = b.sub || b.cat;
    const title = level === 'over' ? tr('Anggaran {x} lewat batas', { x: name }) : tr('Anggaran {x} hampir habis', { x: name });
    const body = level === 'over'
      ? tr('Terpakai {p}%, lewat {a}', { p: Math.round(b.pct * 100), a: nf().format(b.spent - b.amount) })
      : tr('Terpakai {p}%, sisa {a}', { p: Math.round(b.pct * 100), a: nf().format(b.amount - b.spent) });
    toast('⚠ ' + title);
    notify(title, body, key);
  }
  if (changed) db.setKV('notified', state.notified);
}

// ---------- savings goals ----------
function renderGoals(page) {
  const goals = state.goals;
  const totalT = goals.reduce((a, g) => a + g.target, 0);
  const totalS = goals.reduce((a, g) => a + Math.min(g.saved, g.target), 0);
  page.innerHTML = `
    ${goals.length ? `<section class="hero"><div class="lbl">${tr('Total terkumpul')}</div><div class="big" style="margin-bottom:10px">${money(totalS)}</div>
      <div class="progress" style="background:rgb(255 255 255 / .2)"><i style="width:${(totalS / Math.max(1, totalT)) * 100}%;background:#fff"></i></div>
      <div class="small" style="opacity:.88;margin-top:8px">${tr('{p}% dari total target {t}', { p: Math.round((totalS / Math.max(1, totalT)) * 100), t: money(totalT) })}</div></section>` : ''}
    ${goals.map((g) => {
      const pct = clamp01(g.saved / g.target);
      const c = colorOf(g.name);
      let need = '';
      if (g.deadline && g.saved < g.target) {
        const left = Math.max(1, (Number(g.deadline.slice(0, 4)) - Number(today().slice(0, 4))) * 12 + Number(g.deadline.slice(5, 7)) - Number(today().slice(5, 7)) + 1);
        need = tr('Sisihkan {x}/bulan selama {n} bulan', { x: money((g.target - g.saved) / left), n: left });
      }
      return `<div class="card goal"><div class="goal-top">${ring(Math.round(pct * 100), c, 76)}
        <div class="main"><h3>${esc(g.name)}</h3><p class="muted small">${money(g.saved)} / ${money(g.target)}</p>
        ${g.deadline ? `<p class="small">${ic('calendar')} ${monthName(g.deadline)}</p>` : ''}</div></div>
        ${pct >= 1 ? `<p class="pos small"><b>${tr('Target tercapai!')}</b></p>` : need ? `<p class="small muted">${need}</p>` : ''}
        <div class="actions"><button class="btn ghost" data-edit="${g.id}">${tr('Ubah')}</button><button class="btn soft" data-add="${g.id}">${ic('plus')}${tr('Tambah dana')}</button></div></div>`;
    }).join('') || `<div class="card empty"><div class="art">${ic('flag')}</div><h3>${tr('Belum ada target')}</h3><p class="small">${tr('Buat target tabungan, misalnya dana darurat, kurban, atau sekolah anak, lalu pantau progresnya.')}</p></div>`}
    <button class="btn primary block" id="add-goal">${ic('plus')}${tr('Buat target')}</button>`;
  $('#add-goal').onclick = () => openGoalSheet();
  $$('[data-edit]', page).forEach((b) => b.onclick = () => openGoalSheet(state.goals.find((g) => g.id === b.dataset.edit)));
  $$('[data-add]', page).forEach((b) => b.onclick = () => openGoalFundSheet(state.goals.find((g) => g.id === b.dataset.add)));
}
const saveGoals = async () => { await db.setKV('goals', state.goals); cloud.saveMeta(); };
function moneyInput(el) { el.oninput = (e) => { const d = e.target.value.replace(/\D/g, ''); e.target.value = d ? num(Number(d)) : ''; }; }
const readMoney = (el) => Number(el.value.replace(/\D/g, '')) || 0;
function openGoalSheet(g) {
  const sheet = $('#sheet');
  sheet.innerHTML = `<form class="sheet-in" id="gf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr(g ? 'Ubah target' : 'Buat target')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <label class="field"><span>${tr('Nama target')}</span><input id="gname" value="${esc(g?.name || '')}" placeholder="${tr('mis. Dana darurat, Kurban 2027')}" autocomplete="off"></label>
    <div class="row"><label class="field"><span>${tr('Target (Rp)')}</span><input id="gtarget" inputmode="numeric" value="${g ? num(g.target) : ''}" placeholder="0"></label>
      <label class="field"><span>${tr('Sudah terkumpul')}</span><input id="gsaved" inputmode="numeric" value="${g ? num(g.saved) : ''}" placeholder="0"></label></div>
    <label class="field"><span>${tr('Tenggat (opsional)')}</span><input id="gdead" type="month" value="${g?.deadline || ''}"></label>
    <p class="error" id="gerr"></p>
    <div class="actions">${g ? `<button type="button" class="btn danger" id="gdel">${ic('trash')}${tr('Hapus')}</button>` : ''}<button class="btn primary" type="submit">${tr('Simpan')}</button></div></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  moneyInput($('#gtarget', sheet)); moneyInput($('#gsaved', sheet));
  $('#gdel', sheet)?.addEventListener('click', async () => {
    if (!confirm(tr('Hapus target ini?'))) return;
    state.goals = state.goals.filter((x) => x.id !== g.id); await saveGoals(); sheet.close(); render();
  });
  $('#gf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#gname', sheet).value.trim();
    const target = readMoney($('#gtarget', sheet));
    if (!name) return void ($('#gerr', sheet).textContent = tr('Nama target wajib diisi.'));
    if (!target) return void ($('#gerr', sheet).textContent = tr('Jumlah harus lebih dari 0.'));
    const item = { id: g?.id || newId(), name, target, saved: readMoney($('#gsaved', sheet)), deadline: $('#gdead', sheet).value };
    if (g) state.goals[state.goals.findIndex((x) => x.id === g.id)] = item; else state.goals.push(item);
    await saveGoals(); sheet.close(); toast(tr('Target disimpan')); render();
  };
  sheet.showModal();
}
function openGoalFundSheet(g) {
  const sheet = $('#sheet');
  sheet.innerHTML = `<form class="sheet-in" id="gff"><div class="grab"></div>
    <div class="sheet-head"><h2>${esc(g.name)}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <div class="seg" id="gmode"><button type="button" data-v="1" aria-pressed="true">${tr('Tambah dana')}</button><button type="button" data-v="-1" aria-pressed="false">${tr('Ambil dana')}</button></div>
    <label class="amount-in"><span>Rp</span><input id="gamt" inputmode="numeric" placeholder="0" aria-label="${tr('Jumlah')}"></label>
    <button class="btn primary block" type="submit">${tr('Simpan')}</button></form>`;
  let dir = 1;
  $('[data-close]', sheet).onclick = () => sheet.close();
  moneyInput($('#gamt', sheet));
  $$('#gmode button', sheet).forEach((b) => b.onclick = () => { dir = Number(b.dataset.v); $$('#gmode button', sheet).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
  $('#gff', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const v = readMoney($('#gamt', sheet));
    if (!v) return;
    g.saved = Math.max(0, g.saved + dir * v);
    await saveGoals(); sheet.close();
    toast(g.saved >= g.target ? tr('Target tercapai!') : tr('Target disimpan'));
    render();
  };
  sheet.showModal();
  $('#gamt', sheet).focus();
}

// ---------- account / cloud ----------
function accountCard() {
  const st = cloud.getStatus();
  if (!cloud.enabled()) {
    return `<div class="card account"><span class="mi">${ic('globe')}</span><div class="txt"><b>${tr('Login Google belum disiapkan')}</b>
      <small>${tr('Data saat ini hanya tersimpan di perangkat ini. Setelah Firebase disiapkan, Anda bisa login dengan Google dan data tersimpan otomatis di cloud.')}</small></div></div>`;
  }
  if (!st.user) {
    return `<div class="card account"><span class="mi">${ic('globe')}</span><div class="txt"><b>${tr('Simpan data di akun Google')}</b>
      <small>${tr('Login supaya data tersimpan otomatis di cloud dan sama di HP dan laptop.')}</small></div>
      <button class="btn google" id="gsign">${googleLogo()}${tr('Masuk dengan Google')}</button>${st.status === 'error' ? `<small class="neg">${esc(st.error)}</small>` : ''}</div>`;
  }
  const label = { syncing: 'Menyinkronkan…', synced: 'Tersinkron', error: 'Gagal sinkron' }[st.status] || '';
  return `<div class="card account">${st.user.photoURL ? `<img class="avatar" src="${esc(st.user.photoURL)}" alt="" referrerpolicy="no-referrer">` : `<span class="mi">${ic('globe')}</span>`}
    <div class="txt"><b>${esc(st.user.displayName || st.user.email)}</b><small>${esc(st.user.email || '')}</small>
    <small class="${st.status === 'error' ? 'neg' : 'pos'}">● ${tr(label)}${st.status === 'error' ? ': ' + esc(st.error) : ''}</small></div>
    <button class="btn ghost" id="gout">${tr('Keluar')}</button></div>`;
}
function accountChip() {
  const st = cloud.getStatus();
  if (!cloud.enabled()) return '';
  if (!st.user) return `<a href="#settings" class="acct-chip">${googleLogo()}<span>${tr('Masuk dengan Google')}</span></a>`;
  return `<a href="#settings" class="acct-chip">${st.user.photoURL ? `<img src="${esc(st.user.photoURL)}" alt="" referrerpolicy="no-referrer">` : ic('globe')}<span>${esc(st.user.displayName || st.user.email)}<small class="${st.status === 'error' ? 'neg' : ''}">${tr(st.status === 'synced' ? 'Tersinkron' : st.status === 'error' ? 'Gagal sinkron' : 'Menyinkronkan…')}</small></span></a>`;
}
function bindAccount(root) {
  $('#gsign', root)?.addEventListener('click', async () => {
    try { await cloud.signIn(); toast(tr('Berhasil masuk')); } catch (e) { toast(tr('Gagal masuk: ') + (e.message || e)); }
  });
  $('#gout', root)?.addEventListener('click', async () => {
    if (!confirm(tr('Keluar dari akun Google? Data tetap ada di perangkat ini.'))) return;
    await cloud.signOut(); toast(tr('Sudah keluar'));
  });
}
const googleLogo = () => '<svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

function adjustCard(items) {
  const adj = items.filter((t) => t.category === ADJ);
  if (!adj.length) return '';
  const up = adj.filter((t) => t.type === 'income'), down = adj.filter((t) => t.type === 'expense');
  return `<div class="card"><div class="card-head"><h2>${tr('Penyesuaian saldo')}</h2></div>
    <div class="stats"><div><span class="muted small">${tr('Naik')}</span><b class="pos" style="display:block;font-size:18px">${money(sum(up))}</b><small class="muted">${tr('{n} transaksi', { n: up.length })}</small></div>
    <div><span class="muted small">${tr('Turun')}</span><b class="neg" style="display:block;font-size:18px">${money(sum(down))}</b><small class="muted">${tr('{n} transaksi', { n: down.length })}</small></div></div>
    <p class="muted small" style="margin-top:8px">${tr('Tidak dihitung sebagai pemasukan atau pengeluaran.')}</p></div>`;
}

// ---------- start ----------
async function main() {
  await load();
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  window.addEventListener('hashchange', go);
  window.addEventListener('resize', () => renderNav());
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; if (route === 'settings') render(); });
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') e.target.close(); });
  initAutoHide();
  cloud.onChange(() => { renderNav(); if (route === 'settings' || route === 'more') render(); });
  cloud.init({
    getItems: () => state.items,
    async setItems(items) {
      state.items = items;
      sortItems();
      await db.clear();
      await db.putMany(items);
      render();
    },
    getMeta: () => ({ budgets: state.budgets, wallets: state.extraWallets, goals: state.goals, assets: state.assets, updatedAt: Date.now() }),
    async setMeta(m, initial) {
      if (m.budgets && typeof m.budgets === 'object') state.budgets = m.budgets;
      if (Array.isArray(m.wallets)) state.extraWallets = m.wallets;
      if (Array.isArray(m.goals)) state.goals = m.goals;
      if (Array.isArray(m.assets)) state.assets = m.assets;
      await Promise.all([db.setKV('budgets', state.budgets), db.setKV('wallets', state.extraWallets), db.setKV('goals', state.goals), db.setKV('assets', state.assets)]);
      render();
    },
  });
  go();
  setTimeout(() => checkBudgets(today().slice(0, 7)), 1200);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW', err));
}
main();
