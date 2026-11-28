import * as db from './db.js';
import { readXlsx } from './xlsx-reader.js';
import { TYPES, newId, rowsToTransactions, newOnly, toCsv, walletBalances } from './model.js';
import { t as tr, lang, locale, setLang } from './i18n.js';

const VERSION = '2.0';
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
  piggy: '<path d="M19 9.5c1.2.3 2 1.1 2 2.5v1h-2c-.5 1.4-1.5 2.6-3 3.3V19h-3v-2h-3v2H7v-2.8A6 6 0 0 1 4 11c0-3.3 3.1-6 7-6h1.5a6 6 0 0 1 4.3 1.6L19 5z"/><circle cx="15" cy="10" r=".6"/>',
};
const ic = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

// ---------- formatting ----------
const fmts = {};
const nf = () => (fmts[locale()] ??= new Intl.NumberFormat(locale(), { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }));
const num = (n) => Math.round(n).toLocaleString(locale());
function money(n, { sign = false, force = false } = {}) {
  if (state.settings.hide && !force) return '<span class="hidden-amt">Rp •••••</span>';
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
  settings: { hide: false, theme: 'system' },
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
  const [items, settings, budgets, wallets] = await Promise.all([db.getAll(), db.getKV('settings'), db.getKV('budgets'), db.getKV('wallets')]);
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
const isIncome = (t) => t.type === 'income' && t.category !== 'Saldo Awal';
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
  const expense = sum(items.filter((t) => t.type === 'expense'));
  const saved = sum(items.filter((t) => t.type === 'transfer' && t.category === 'Tabungan'));
  return { items, income, expense, net: income - expense, saved };
}

// ---------- shell ----------
const ROUTES = {
  home: { title: 'Beranda', render: renderHome, nav: 'home' },
  tx: { title: 'Transaksi', render: renderTx, nav: 'tx' },
  reports: { title: 'Laporan', render: renderReports, nav: 'reports' },
  more: { title: 'Lainnya', render: renderMore, nav: 'more' },
  wallets: { title: 'Dompet', render: renderWallets, nav: 'wallets', back: 'more' },
  budgets: { title: 'Anggaran', render: renderBudgets, nav: 'budgets', back: 'more' },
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
    ${item('more', 'grid', 'Lainnya')}
    ${item('wallets', 'wallet', 'Dompet', 'side-only')}
    ${item('budgets', 'target', 'Anggaran', 'side-only')}
    ${item('data', 'data', 'Impor & Ekspor', 'side-only')}
    ${item('settings', 'settings', 'Pengaturan', 'side-only')}`;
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
  const eye = `<button class="icon-btn" id="hide-btn" aria-label="${tr(state.settings.hide ? 'Tampilkan nominal' : 'Sembunyikan nominal')}">${ic(state.settings.hide ? 'eyeoff' : 'eye')}</button>`;
  $('#topbar').innerHTML = `${back}<h1>${esc(title)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</h1>${extra}${eye}`;
  $('#hide-btn').onclick = () => { state.settings.hide = !state.settings.hide; saveSettings(); render(); };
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
    const out = sum(items.filter((t) => t.type === 'expense'));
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
    <div class="center"><span>${esc(centerLabel)}</span><b>${state.settings.hide ? '•••' : compact(total)}</b></div></div>`;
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
  const items = inMonth(ym).filter((t) => t.type === 'expense');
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
    <div class="grid-2"><div class="col">
      ${prev.expense ? `<div class="insight"><span class="mi">${ic('spark')}</span><p>${tr('Pengeluaran {m} {dir} {p} dibanding bulan lalu. Rata-rata {avg} per hari.', {
        m: monthName(ym, 'long').split(' ')[0],
        dir: change >= 0 ? tr('naik') : tr('turun'),
        p: `<b>${Math.abs(Math.round(change * 100))}%</b>`,
        avg: `<b>${money(avg)}</b>`,
      })}</p></div>` : ''}
      <div class="card"><div class="card-head"><h2>${tr('Transaksi terakhir')}</h2><a class="link" href="#tx">${tr('Lihat semua')}</a></div>
        <div class="tx-list" style="box-shadow:none;margin:0 -18px -18px;border-radius:0 0 var(--r-lg) var(--r-lg)">${state.items.slice(0, 6).map(txRow).join('')}</div></div>
    </div><div class="col">
      ${donutCard(s.items.filter((t) => t.type === 'expense'), 'Pengeluaran bulan ini')}
      <div class="card"><div class="card-head"><h2>${tr('Anggaran')}</h2><a class="link" href="#budgets">${tr(budgets.length ? 'Kelola' : 'Atur')}</a></div>
        ${budgets.length ? budgets.map(budgetRowHtml).join('') : `<p class="muted small">${tr('Belum ada anggaran. Atur batas belanja bulanan per kategori supaya pengeluaran lebih terkendali.')}</p>`}</div>
    </div></div>`;
  bindTxRows(page);
  $$('[data-wallet]', page).forEach((a) => a.addEventListener('click', () => { resetFilter(); state.filter.wallet = a.dataset.wallet; }));
  $$('[data-budget]', page).forEach((b) => b.addEventListener('click', () => (location.hash = 'budgets')));
  $('#hero-eye')?.addEventListener('click', () => { state.settings.hide = !state.settings.hide; saveSettings(); render(); });
}
function heroHtml(ym, s) {
  const total = allWallets().reduce((a, [, v]) => a + v, 0);
  const label = ym ? monthName(ym) : '';
  return `<section class="hero">
    <div class="lbl">${tr('Total saldo')}<button id="hero-eye" aria-label="${tr('Sembunyikan nominal')}">${ic(state.settings.hide ? 'eyeoff' : 'eye')}</button></div>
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
    const inc = sum(list.filter(isIncome)), exp = sum(list.filter((t) => t.type === 'expense'));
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
  const last = state.items[0];
  const v = existing
    ? { ...existing }
    : { type: 'expense', date: today(), wallet: last?.wallet || '', category: '', subcategory: '', toWallet: '', note: '', amount: 0, ...preset };
  const wallets = allWallets().map(([w]) => w);
  const draw = () => {
    const cats = usage('category', (t) => t.type === v.type).slice(0, 8);
    const subs = usage('subcategory', (t) => t.type === v.type && (!v.category || t.category === v.category)).slice(0, 10);
    const pick = (field, list) => list.map((x) => `<button type="button" data-f="${field}" data-v="${esc(x)}" aria-pressed="${v[field] === x}">${esc(x)}</button>`).join('');
    sheet.innerHTML = `<form class="sheet-in" id="txf" novalidate><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(existing ? 'Ubah transaksi' : 'Tambah transaksi')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      <div class="seg type" id="ttype">${['expense', 'income', 'transfer'].map((x) => `<button type="button" data-v="${x}" aria-pressed="${v.type === x}">${tr(TYPES[x])}</button>`).join('')}</div>
      <label class="amount-in"><span>Rp</span><input id="tamount" inputmode="numeric" autocomplete="off" placeholder="0" value="${v.amount ? num(v.amount) : ''}" aria-label="${tr('Jumlah')}"></label>
      <div class="row"><label class="field"><span>${tr('Tanggal')}</span><input type="date" id="tdate" value="${v.date}" required></label>
        <label class="field"><span>${tr(v.type === 'transfer' ? 'Dari dompet' : 'Dompet')}</span><input id="twallet" list="dl-w" value="${esc(v.wallet)}" autocomplete="off"></label></div>
      ${v.type === 'transfer' ? `<label class="field"><span>${tr('Ke dompet')}</span><input id="tto" list="dl-w" value="${esc(v.toWallet)}" autocomplete="off"></label>
        <div class="pick">${pick('toWallet', wallets.filter((w) => w !== v.wallet).slice(0, 8))}</div>` : `<div class="pick">${pick('wallet', wallets.slice(0, 8))}</div>`}
      <label class="field"><span>${tr('Kategori')}</span><input id="tcat" list="dl-c" value="${esc(v.category)}" autocomplete="off" placeholder="${tr('Pilih atau ketik')}"></label>
      ${cats.length ? `<div class="pick">${pick('category', cats)}</div>` : ''}
      <label class="field"><span>${tr('Sub kategori')}</span><input id="tsub" list="dl-s" value="${esc(v.subcategory)}" autocomplete="off" placeholder="${tr('Pilih atau ketik')}"></label>
      ${subs.length ? `<div class="pick">${pick('subcategory', subs)}</div>` : ''}
      <label class="field"><span>${tr('Catatan')}</span><input id="tnote" value="${esc(v.note)}" autocomplete="off" placeholder="${tr('mis. Belanja sayur')}"></label>
      <p class="error" id="terr" role="alert"></p>
      <div class="actions">
        ${existing ? `<button type="button" class="btn danger" id="tdel" aria-label="${tr('Hapus')}">${ic('trash')}</button><button type="button" class="btn ghost" id="tdup">${ic('copy')}${tr('Duplikat')}</button>` : ''}
        <button type="submit" class="btn primary">${tr('Simpan')}</button>
      </div>
      <datalist id="dl-w">${wallets.map((w) => `<option value="${esc(w)}">`).join('')}</datalist>
      <datalist id="dl-c">${uniq(state.items.map((t) => t.category)).map((w) => `<option value="${esc(w)}">`).join('')}</datalist>
      <datalist id="dl-s">${uniq(state.items.filter((t) => !v.category || t.category === v.category).map((t) => t.subcategory)).map((w) => `<option value="${esc(w)}">`).join('')}</datalist>
    </form>`;
    const read = () => {
      v.amount = Number($('#tamount', sheet).value.replace(/\D/g, '')) || 0;
      v.date = $('#tdate', sheet).value;
      v.wallet = $('#twallet', sheet).value.trim();
      v.toWallet = $('#tto', sheet)?.value.trim() ?? v.toWallet;
      v.category = $('#tcat', sheet).value.trim();
      v.subcategory = $('#tsub', sheet).value.trim();
      v.note = $('#tnote', sheet).value.trim();
    };
    $('#tamount', sheet).addEventListener('input', (e) => {
      const d = e.target.value.replace(/\D/g, '');
      e.target.value = d ? num(Number(d)) : '';
    });
    $$('#ttype button', sheet).forEach((b) => b.addEventListener('click', () => {
      read();
      if (v.type !== b.dataset.v) { v.type = b.dataset.v; v.category = v.type === 'transfer' ? '' : v.category; v.subcategory = ''; }
      draw();
    }));
    $$('.pick button', sheet).forEach((b) => b.addEventListener('click', () => {
      read();
      const fld = b.dataset.f;
      v[fld] = v[fld] === b.dataset.v ? '' : b.dataset.v;
      if (fld === 'category') v.subcategory = '';
      if (fld === 'subcategory' && !v.category) v.category = state.items.find((t) => t.subcategory === v.subcategory)?.category || '';
      draw();
    }));
    $('#tcat', sheet).addEventListener('change', () => { read(); draw(); });
    $('[data-close]', sheet).onclick = () => sheet.close();
    $('#txf', sheet).addEventListener('submit', async (e) => {
      e.preventDefault();
      read();
      const err = $('#terr', sheet);
      if (!v.amount) return void (err.textContent = tr('Jumlah harus lebih dari 0.'));
      if (!v.date) return void (err.textContent = tr('Tanggal wajib diisi.'));
      if (!v.wallet) return void (err.textContent = tr('Pilih dompet.'));
      if (v.type === 'transfer' && (!v.toWallet || v.toWallet === v.wallet)) return void (err.textContent = tr('Dompet asal dan tujuan tidak boleh sama.'));
      const item = {
        id: existing?.id || newId(), createdAt: existing?.createdAt || Date.now(),
        type: v.type, amount: v.amount, date: v.date, category: v.category, subcategory: v.subcategory,
        wallet: v.wallet, toWallet: v.type === 'transfer' ? v.toWallet : '', note: v.note,
      };
      await db.put(item);
      if (existing) state.items[state.items.findIndex((t) => t.id === existing.id)] = item; else state.items.push(item);
      sortItems();
      sheet.close();
      toast(tr(existing ? 'Transaksi diperbarui' : 'Transaksi disimpan'));
      render();
    });
    $('#tdel', sheet)?.addEventListener('click', async () => {
      if (!confirm(tr('Hapus transaksi ini?'))) return;
      await db.remove(existing.id);
      state.items = state.items.filter((t) => t.id !== existing.id);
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

function renderReports(page) {
  if (!state.items.length) { page.innerHTML = emptyState('Belum ada data', 'Laporan akan muncul setelah ada transaksi.', importBtn()); return; }
  ensureMonth();
  const ym = state.month;
  const s = monthStats(ym);
  const p = monthStats(shiftMonth(ym, -1));
  const exps = s.items.filter((t) => t.type === 'expense');
  const delta = (cur, prev, goodWhenDown) => {
    if (!prev) return '';
    const d = (cur - prev) / prev;
    const good = goodWhenDown ? d <= 0 : d >= 0;
    return `<span class="delta ${good ? 'pos' : 'neg'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(d * 100))}% ${tr('vs bulan lalu')}</span>`;
  };
  // groups (e.g. Kebutuhan / Keinginan) with their subcategories
  const groups = new Map();
  for (const t of exps) {
    const g = t.category || tr('Tanpa kategori');
    if (!groups.has(g)) groups.set(g, new Map());
    const sub = t.subcategory || g;
    groups.get(g).set(sub, (groups.get(g).get(sub) || 0) + t.amount);
  }
  const groupHtml = [...groups.entries()].map(([g, subs]) => [g, [...subs.entries()].sort((a, b) => b[1] - a[1])])
    .sort((a, b) => sum(b[1].map(([, v]) => ({ amount: v }))) - sum(a[1].map(([, v]) => ({ amount: v }))))
    .map(([g, subs]) => {
      const total = subs.reduce((a, [, v]) => a + v, 0);
      const max = subs[0][1];
      return `<div class="card"><div class="card-head"><h2>${esc(g)}</h2><b>${money(total)}</b></div>
        ${subs.map(([name, val]) => {
          const c = colorOf(name);
          return `<button class="cat-row" data-sub="${esc(name)}" data-cat="${esc(g)}"><span class="av" style="background:${c}22;color:${c}">${esc(initials(name))}</span>
          <span class="main"><span class="top"><span class="nm">${esc(name)}</span><b>${money(val)}</b></span>
          <span class="progress" style="display:block"><i style="width:${(val / max) * 100}%;background:${c}"></i></span>
          <span class="meta"><span>${Math.round((val / s.expense) * 100)}% ${tr('dari total')}</span><span>${tr('{n} transaksi', { n: exps.filter((t) => (t.subcategory || g) === name && (t.category || tr('Tanpa kategori')) === g).length })}</span></span></span></button>`;
        }).join('')}</div>`;
    }).join('');

  // daily spending
  const dim = daysInMonth(ym);
  const daily = Array.from({ length: dim }, (_, i) => sum(exps.filter((t) => Number(t.date.slice(8)) === i + 1)));
  const dmax = Math.max(1, ...daily);
  const days = ym === today().slice(0, 7) ? Number(today().slice(8)) : dim;
  const bigDay = daily.indexOf(Math.max(...daily)) + 1;

  // 12 month trend
  const trend = Array.from({ length: 12 }, (_, i) => {
    const key = shiftMonth(ym, i - 11);
    const st = monthStats(key);
    return { key, inc: st.income, exp: st.expense };
  });
  const tmax = Math.max(1, ...trend.flatMap((x) => [x.inc, x.exp]));
  const top = [...exps].sort((a, b) => b.amount - a.amount).slice(0, 5);
  const nav = monthNav(render);

  page.innerHTML = `${nav.html}
    <div class="stats four">
      <div class="stat"><span>${tr('Pemasukan')}</span><b class="pos">${money(s.income)}</b>${delta(s.income, p.income, false)}</div>
      <div class="stat"><span>${tr('Pengeluaran')}</span><b class="neg">${money(s.expense)}</b>${delta(s.expense, p.expense, true)}</div>
      <div class="stat"><span>${tr('Selisih')}</span><b class="${s.net < 0 ? 'neg' : 'pos'}">${money(s.net, { sign: true })}</b></div>
      <div class="stat"><span>${tr('Ditabung')}</span><b>${money(s.saved)}</b></div>
    </div>
    ${s.expense ? `<div class="insight"><span class="mi">${ic('spark')}</span><p>${tr('Rata-rata {avg} per hari. Hari paling boros tanggal {d} ({x}).', {
      avg: `<b>${money(s.expense / Math.max(1, days))}</b>`, d: `<b>${bigDay}</b>`, x: money(daily[bigDay - 1]),
    })}</p></div>` : ''}
    <div class="grid-2"><div class="col">
      ${donutCard(exps, 'Komposisi pengeluaran')}
      <div class="card"><div class="card-head"><h2>${tr('Pengeluaran harian')}</h2></div>
        <div class="daily">${daily.map((v, i) => `<i class="${v ? '' : 'zero'}" style="height:${v ? Math.max(4, (v / dmax) * 100) : 2}%" title="${i + 1}: ${state.settings.hide ? '' : nf().format(v)}"></i>`).join('')}</div>
        <div class="axis"><span>1</span><span>${Math.ceil(dim / 2)}</span><span>${dim}</span></div></div>
      <div class="card"><div class="card-head"><h2>${tr('12 bulan terakhir')}</h2></div>
        <div class="bars">${trend.map((x) => `<div class="col ${x.key === ym ? 'sel' : ''}" data-month="${x.key}" title="${monthName(x.key)}"><div class="stack"><i class="inc" style="height:${(x.inc / tmax) * 100}%"></i><i class="exp" style="height:${(x.exp / tmax) * 100}%"></i></div><small>${monthShort(x.key)}</small></div>`).join('')}</div>
        <div class="chart-legend"><span><i style="background:var(--income)"></i>${tr('Pemasukan')}</span><span><i style="background:var(--expense)"></i>${tr('Pengeluaran')}</span></div></div>
    </div><div class="col">
      ${groupHtml || `<div class="card"><p class="muted">${tr('Tidak ada pengeluaran bulan ini.')}</p></div>`}
      ${top.length ? `<div class="card"><div class="card-head"><h2>${tr('Pengeluaran terbesar')}</h2></div><div class="tx-list" style="box-shadow:none;margin:0 -18px -18px;border-radius:0 0 var(--r-lg) var(--r-lg)">${top.map(txRow).join('')}</div></div>` : ''}
    </div></div>`;
  nav.bind(page);
  bindTxRows(page);
  $$('.bars .col', page).forEach((c) => c.addEventListener('click', () => { if (months().includes(c.dataset.month)) { state.month = c.dataset.month; render(); } }));
  $$('[data-sub]', page).forEach((b) => b.addEventListener('click', () => {
    resetFilter();
    Object.assign(state.filter, { month: ym, type: 'expense', cat: b.dataset.cat, sub: b.dataset.sub === b.dataset.cat ? '' : b.dataset.sub });
    location.hash = 'tx';
  }));
}

// ---------- more ----------
function renderMore(page) {
  const mi = (href, icon, label, small) => `<a href="#${href}"><span class="mi">${ic(icon)}</span><span class="txt">${tr(label)}<small>${small}</small></span><span class="chev">${ic('right')}</span></a>`;
  const w = allWallets();
  page.innerHTML = `
    <div class="menu">
      ${mi('wallets', 'wallet', 'Dompet', tr('{n} dompet', { n: w.length }))}
      ${mi('budgets', 'target', 'Anggaran', tr('{n} anggaran aktif', { n: Object.keys(state.budgets).length }))}
      ${mi('data', 'data', 'Impor & Ekspor', tr('Excel, CSV, backup'))}
      ${mi('settings', 'settings', 'Pengaturan', tr('Bahasa, tema, privasi'))}
    </div>
    <p class="muted small" style="text-align:center">${tr('Catatan Belanja')} v${VERSION} · ${tr('Data tersimpan di perangkat ini')}</p>`;
}

// ---------- wallets ----------
function renderWallets(page) {
  const w = allWallets();
  const total = w.reduce((a, [, v]) => a + v, 0);
  page.innerHTML = `
    <section class="hero"><div class="lbl">${tr('Total saldo')}</div><div class="big" style="margin-bottom:4px">${money(total)}</div><div class="small" style="opacity:.85">${tr('{n} dompet', { n: w.length })}</div></section>
    ${w.map(([name, v]) => {
      const c = colorOf(name);
      const n = state.items.filter((t) => t.wallet === name || t.toWallet === name).length;
      return `<button class="wallet-card" data-w="${esc(name)}"><span class="av" style="background:${c}22;color:${c}">${ic('wallet')}</span>
        <span class="main"><span class="nm">${esc(name)}</span><span class="sm">${tr('{n} transaksi', { n: num(n) })}</span></span><b class="${v < 0 ? 'neg' : ''}">${money(v)}</b></button>`;
    }).join('')}
    <button class="btn soft block" id="add-wallet">${ic('plus')}${tr('Tambah dompet')}</button>
    <p class="muted small">${tr('Saldo dihitung dari semua transaksi: pemasukan menambah, pengeluaran mengurangi, transfer memindahkan saldo antar dompet.')}</p>`;
  $$('[data-w]', page).forEach((b) => b.addEventListener('click', () => { resetFilter(); state.filter.wallet = b.dataset.w; location.hash = 'tx'; }));
  $('#add-wallet').onclick = openWalletSheet;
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
    if (bal) {
      const item = { id: newId(), createdAt: Date.now(), type: 'income', amount: bal, date: today(), category: 'Saldo Awal', subcategory: 'Saldo Awal', wallet: name, toWallet: '', note: tr('Saldo awal') };
      await db.put(item);
      state.items.push(item);
      sortItems();
    }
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
  const total = list.reduce((a, m) => a + sum(inMonth(m).filter((t) => t.type === 'expense' && t.category === cat && (!sub || t.subcategory === sub))), 0);
  return Math.round(total / Math.max(1, list.length) / 1000) * 1000;
}
function openBudgetSheet(key) {
  const sheet = $('#sheet');
  let [cat, sub] = key ? key.split('::') : ['', ''];
  sub = sub || '';
  let amount = key ? state.budgets[key] : 0;
  const cats = uniq(state.items.filter((t) => t.type === 'expense').map((t) => t.category));
  const draw = () => {
    const subs = uniq(state.items.filter((t) => t.type === 'expense' && t.category === cat).map((t) => t.subcategory));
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
      await db.setKV('budgets', state.budgets);
      sheet.close(); toast(tr('Anggaran dihapus')); render();
    });
    $('#bf', sheet).onsubmit = async (e) => {
      e.preventDefault();
      readAmt();
      if (!cat) return void ($('#berr', sheet).textContent = tr('Pilih kategori.'));
      if (!amount) return void ($('#berr', sheet).textContent = tr('Jumlah harus lebih dari 0.'));
      if (key) delete state.budgets[key];
      state.budgets[sub ? `${cat}::${sub}` : cat] = amount;
      await db.setKV('budgets', state.budgets);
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
  $('#backup').onclick = () => download(JSON.stringify({ app: 'catatan-belanja', version: 2, exportedAt: new Date().toISOString(), transactions: state.items, budgets: state.budgets, wallets: state.extraWallets }, null, 1), `catatan-belanja-backup-${today()}.json`, 'application/json');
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
      await load();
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
  const seg = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
  const standalone = matchMedia('(display-mode: standalone)').matches;
  page.innerHTML = `
    <div class="section-title">${tr('Tampilan')}</div>
    <div class="card" style="display:flex;flex-direction:column;gap:16px">
      <div class="field"><span>${ic('globe')} ${tr('Bahasa')}</span>${seg('slang', [['id', 'Bahasa Indonesia'], ['en', 'English']], lang)}</div>
      <div class="field"><span>${tr('Tema')}</span>${seg('stheme', [['system', tr('Otomatis')], ['light', tr('Terang')], ['dark', tr('Gelap')]], state.settings.theme)}</div>
    </div>
    <div class="section-title">${tr('Privasi')}</div>
    <div class="menu">
      <label class="item"><span class="mi">${ic('eyeoff')}</span><span class="txt">${tr('Sembunyikan nominal')}<small>${tr('Tampilkan •••• sebagai ganti angka')}</small></span>
        <span class="switch"><input type="checkbox" id="shide" ${state.settings.hide ? 'checked' : ''}><i></i></span></label>
    </div>
    <div class="section-title">${tr('Aplikasi')}</div>
    <div class="menu">
      ${standalone ? `<div class="item" style="display:flex;gap:14px;padding:15px 16px;align-items:center"><span class="mi">${ic('phone')}</span><span class="txt">${tr('Aplikasi sudah terpasang')}</span></div>`
        : `<button id="install"><span class="mi">${ic('phone')}</span><span class="txt">${tr('Pasang di perangkat')}<small>${tr(deferredInstall ? 'Tambahkan ke layar utama' : 'Di Chrome: menu ⋮ → Install app / Add to Home screen')}</small></span><span class="chev">${ic('right')}</span></button>`}
      <div class="item" style="display:flex;gap:14px;padding:15px 16px;align-items:center"><span class="mi">${ic('info')}</span><span class="txt">${tr('Catatan Belanja')} v${VERSION}<small>${tr('Semua data disimpan di perangkat ini dan bisa dipakai offline.')}</small></span></div>
    </div>`;
  $$('#slang button', page).forEach((b) => b.onclick = () => { setLang(b.dataset.v); render(); });
  $$('#stheme button', page).forEach((b) => b.onclick = () => { state.settings.theme = b.dataset.v; saveSettings(); applyTheme(); render(); });
  $('#shide', page).onchange = (e) => { state.settings.hide = e.target.checked; saveSettings(); render(); };
  $('#install', page)?.addEventListener('click', async () => {
    if (!deferredInstall) return toast(tr('Di Chrome: menu ⋮ → Install app / Add to Home screen'));
    deferredInstall.prompt();
    await deferredInstall.userChoice;
    deferredInstall = null;
    render();
  });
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
  go();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW', err));
}
main();
