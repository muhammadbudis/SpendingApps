import * as db from './db.js';
import { readXlsx } from './xlsx-reader.js';
import { TYPES, newId, rowsToTransactions, newOnly, toCsv, walletBalances } from './model.js';
import { t as tr, lang, locale, setLang, applyStatic } from './i18n.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const fmts = {};
const fmt = (n) => (fmts[locale()] ??= new Intl.NumberFormat(locale(), { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })).format(n);
const num = (n) => n.toLocaleString(locale());
const monthName = (ym, style = 'long') =>
  new Date(ym + '-01T00:00:00').toLocaleDateString(locale(), { month: style, year: 'numeric' });
const dayName = (d) =>
  new Date(d + 'T00:00:00').toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = {
  items: [],
  filter: { period: '', from: '', to: '', type: '', cat: '', sub: '', wallet: '', q: '' },
  pageSize: 150,
  shown: 150,
  summaryMonth: '',
};

// ---------- data ----------
function sortItems() {
  state.items.sort((a, b) => (a.date === b.date ? (b.createdAt || 0) - (a.createdAt || 0) : a.date < b.date ? 1 : -1));
}
async function load() {
  state.items = await db.getAll();
  sortItems();
}
const months = () => [...new Set(state.items.map((t) => t.date.slice(0, 7)))].sort().reverse();
const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));

// ---------- transactions view ----------
function fillSelect(sel, values, allLabel, current) {
  sel.innerHTML = `<option value="">${allLabel}</option>` + values.map((v) => `<option>${esc(v)}</option>`).join('');
  sel.value = values.includes(current) ? current : '';
}

function refreshFilterOptions() {
  const f = state.filter;
  const ms = months();
  const period = $('#f-period');
  period.innerHTML =
    `<option value="">${tr('Semua waktu')}</option>` +
    ms.map((m) => `<option value="${m}">${monthName(m)}</option>`).join('') +
    `<option value="custom">${tr('Rentang tanggal…')}</option>`;
  period.value = f.period === 'custom' || ms.includes(f.period) ? f.period : '';
  f.period = period.value;
  $('#f-range').hidden = f.period !== 'custom';

  fillSelect($('#f-cat'), uniq(state.items.map((t) => t.category)), tr('Semua kategori'), f.cat);
  f.cat = $('#f-cat').value;
  const subs = uniq(state.items.filter((t) => !f.cat || t.category === f.cat).map((t) => t.subcategory));
  fillSelect($('#f-sub'), subs, tr('Semua sub kategori'), f.sub);
  f.sub = $('#f-sub').value;
  fillSelect($('#f-wallet'), uniq(state.items.flatMap((t) => [t.wallet, t.toWallet])), tr('Semua dompet'), f.wallet);
  f.wallet = $('#f-wallet').value;

  $('#dl-cat').innerHTML = uniq(state.items.map((t) => t.category)).map((v) => `<option value="${esc(v)}">`).join('');
  $('#dl-wallet').innerHTML = uniq(state.items.flatMap((t) => [t.wallet, t.toWallet])).map((v) => `<option value="${esc(v)}">`).join('');
}

function filtered() {
  const f = state.filter;
  const q = f.q.trim().toLowerCase();
  return state.items.filter((t) => {
    if (f.period && f.period !== 'custom' && !t.date.startsWith(f.period)) return false;
    if (f.period === 'custom') {
      if (f.from && t.date < f.from) return false;
      if (f.to && t.date > f.to) return false;
    }
    if (f.type && t.type !== f.type) return false;
    if (f.cat && t.category !== f.cat) return false;
    if (f.sub && t.subcategory !== f.sub) return false;
    if (f.wallet && t.wallet !== f.wallet && t.toWallet !== f.wallet) return false;
    if (q && !`${t.note} ${t.subcategory} ${t.category}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

function txRow(t) {
  const sign = t.type === 'expense' ? '−' : t.type === 'income' ? '+' : '';
  const cls = t.type === 'expense' ? 'neg' : t.type === 'income' ? 'pos' : '';
  const icon = t.type === 'expense' ? '↓' : t.type === 'income' ? '↑' : '⇄';
  const title = t.note || t.subcategory || t.category || tr(TYPES[t.type]);
  const meta =
    t.type === 'transfer'
      ? `${t.wallet} → ${t.toWallet}${t.subcategory ? ' · ' + t.subcategory : ''}`
      : [t.subcategory || t.category, t.wallet].filter(Boolean).join(' · ');
  return `<button class="tx ${t.type}" data-id="${t.id}">
    <span class="ic" aria-hidden="true">${icon}</span>
    <span class="main"><span class="t1">${esc(title)}</span><span class="t2">${esc(meta)}</span></span>
    <span class="amt ${cls}">${sign}${fmt(t.amount)}</span>
  </button>`;
}

function renderList() {
  const list = filtered();
  const sum = (type) => list.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
  const inc = sum('income'), exp = sum('expense');
  $('#list-totals').innerHTML = list.length
    ? `<span>${tr('{n} transaksi', { n: num(list.length) })}</span>
       <span>${tr('Keluar')} <b>${fmt(exp)}</b></span><span>${tr('Masuk')} <b>${fmt(inc)}</b></span>`
    : '';

  const page = list.slice(0, state.shown);
  const groups = new Map();
  for (const t of page) {
    if (!groups.has(t.date)) groups.set(t.date, []);
    groups.get(t.date).push(t);
  }
  let html = '';
  for (const [date, items] of groups) {
    const dayExp = items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    html += `<div class="day"><div class="day-head"><span>${dayName(date)}</span><span>${dayExp ? '−' + fmt(dayExp) : ''}</span></div>
      <div class="day-items">${items.map(txRow).join('')}</div></div>`;
  }
  $('#tx-list').innerHTML = html;
  $('#more-btn').hidden = list.length <= state.shown;
  $('#empty').hidden = state.items.length > 0;
  if (state.items.length && !list.length) {
    $('#tx-list').innerHTML = `<p class="empty">${tr('Tidak ada transaksi yang cocok dengan filter.')}</p>`;
  }
}

function bindFilters() {
  const f = state.filter;
  const update = () => { state.shown = state.pageSize; refreshFilterOptions(); renderList(); };
  $('#f-period').addEventListener('change', (e) => { f.period = e.target.value; update(); });
  $('#f-from').addEventListener('change', (e) => { f.from = e.target.value; update(); });
  $('#f-to').addEventListener('change', (e) => { f.to = e.target.value; update(); });
  $('#f-cat').addEventListener('change', (e) => { f.cat = e.target.value; f.sub = ''; update(); });
  $('#f-sub').addEventListener('change', (e) => { f.sub = e.target.value; update(); });
  $('#f-wallet').addEventListener('change', (e) => { f.wallet = e.target.value; update(); });
  let timer;
  $('#f-q').addEventListener('input', (e) => { clearTimeout(timer); timer = setTimeout(() => { f.q = e.target.value; update(); }, 150); });
  $$('.chip').forEach((c) =>
    c.addEventListener('click', () => {
      f.type = c.dataset.type;
      $$('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
      update();
    }),
  );
  $('#f-toggle').addEventListener('click', (e) => {
    const more = $('#f-more');
    more.hidden = !more.hidden;
    e.target.setAttribute('aria-expanded', String(!more.hidden));
  });
  $('#f-reset').addEventListener('click', () => {
    Object.assign(f, { period: '', from: '', to: '', type: '', cat: '', sub: '', wallet: '', q: '' });
    $('#f-q').value = $('#f-from').value = $('#f-to').value = '';
    $$('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.type === '')));
    update();
  });
  $('#more-btn').addEventListener('click', () => { state.shown += state.pageSize; renderList(); });
  $('#tx-list').addEventListener('click', (e) => {
    const row = e.target.closest('.tx');
    if (row) openForm(state.items.find((t) => t.id === row.dataset.id));
  });
}

// ---------- summary view ----------
function renderSummary() {
  const ms = months();
  if (!state.summaryMonth || !ms.includes(state.summaryMonth)) state.summaryMonth = ms[0] || today().slice(0, 7);
  const m = state.summaryMonth;
  const sel = $('#m-select');
  const opts = ms.includes(m) ? ms : [m, ...ms];
  sel.innerHTML = opts.map((x) => `<option value="${x}">${monthName(x)}</option>`).join('');
  sel.value = m;
  $('#m-prev').disabled = opts.indexOf(m) >= opts.length - 1;
  $('#m-next').disabled = opts.indexOf(m) <= 0;

  const inMonth = state.items.filter((t) => t.date.startsWith(m));
  const sum = (arr) => arr.reduce((s, t) => s + t.amount, 0);
  const inc = sum(inMonth.filter((t) => t.type === 'income' && t.category !== 'Saldo Awal'));
  const expItems = inMonth.filter((t) => t.type === 'expense');
  const exp = sum(expItems);
  const saved = sum(inMonth.filter((t) => t.type === 'transfer' && t.category === 'Tabungan'));
  $('#s-income').textContent = fmt(inc);
  $('#s-expense').textContent = fmt(exp);
  const net = $('#s-net');
  net.textContent = (inc - exp < 0 ? '−' : '') + fmt(Math.abs(inc - exp));
  net.className = inc - exp < 0 ? 'neg' : 'pos';
  $('#s-saved').textContent = fmt(saved);

  // Category breakdown, with sub categories inside.
  const cats = new Map();
  for (const t of expItems) {
    const c = t.category || tr('Tanpa kategori');
    if (!cats.has(c)) cats.set(c, { total: 0, subs: new Map() });
    const e = cats.get(c);
    e.total += t.amount;
    const s = t.subcategory || '—';
    e.subs.set(s, (e.subs.get(s) || 0) + t.amount);
  }
  const bar = (label, value, max, total) => `<div class="bar-row">
      <div class="lbl"><span>${esc(label)} <span class="pct">${total ? Math.round((value / total) * 100) : 0}%</span></span><span>${fmt(value)}</span></div>
      <div class="bar"><i style="width:${max ? (value / max) * 100 : 0}%"></i></div></div>`;
  const catArr = [...cats.entries()].sort((a, b) => b[1].total - a[1].total);
  $('#s-cats').innerHTML = catArr.length
    ? catArr
        .map(([name, e], i) => {
          const subs = [...e.subs.entries()].sort((a, b) => b[1] - a[1]);
          return `<details class="cat"${i === 0 ? ' open' : ''}><summary>${bar(name, e.total, catArr[0][1].total, exp)}</summary>
            <div class="subs">${subs.map(([s, v]) => bar(s, v, subs[0][1], e.total)).join('')}</div></details>`;
        })
        .join('')
    : `<p class="muted">${tr('Tidak ada pengeluaran bulan ini.')}</p>`;

  // Trend: 12 months ending at the selected month.
  const [y, mo] = m.split('-').map(Number);
  const trend = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(y, mo - 1 - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const items = state.items.filter((t) => t.date.startsWith(key));
    trend.push({
      key,
      inc: sum(items.filter((t) => t.type === 'income' && t.category !== 'Saldo Awal')),
      exp: sum(items.filter((t) => t.type === 'expense')),
    });
  }
  const max = Math.max(1, ...trend.flatMap((t) => [t.inc, t.exp]));
  $('#s-trend').innerHTML = trend
    .map(
      (t) => `<button class="m${t.key === m ? ' sel' : ''}" data-month="${t.key}" title="${tr('{m}: masuk {inc}, keluar {exp}', { m: monthName(t.key), inc: fmt(t.inc), exp: fmt(t.exp) })}"
        style="background:none;padding:0;min-height:0;border-radius:0;font-weight:400">
        <span class="bars"><i class="inc" style="height:${(t.inc / max) * 100}%"></i><i class="exp" style="height:${(t.exp / max) * 100}%"></i></span>
        <small>${new Date(t.key + '-01T00:00:00').toLocaleDateString(locale(), { month: 'short' }).replace('.', '')}</small></button>`,
    )
    .join('');

  $('#s-wallets').innerHTML =
    walletBalances(state.items)
      .map(([w, v]) => `<div class="wallet"><span>${esc(w)}</span><b class="${v < 0 ? 'neg' : ''}">${v < 0 ? '−' : ''}${fmt(Math.abs(v))}</b></div>`)
      .join('') || `<p class="muted">${tr('Belum ada data.')}</p>`;
}

function bindSummary() {
  const step = (dir) => {
    const ms = months();
    const i = ms.indexOf(state.summaryMonth) - dir;
    if (ms[i]) { state.summaryMonth = ms[i]; renderSummary(); }
  };
  $('#m-prev').addEventListener('click', () => step(-1));
  $('#m-next').addEventListener('click', () => step(1));
  $('#m-select').addEventListener('change', (e) => { state.summaryMonth = e.target.value; renderSummary(); });
  $('#s-trend').addEventListener('click', (e) => {
    const b = e.target.closest('[data-month]');
    if (b && months().includes(b.dataset.month)) { state.summaryMonth = b.dataset.month; renderSummary(); }
  });
}

// ---------- add / edit form ----------
const form = $('#tx-form');
const dialog = $('#tx-dialog');
let editing = null;

function syncFormType() {
  const type = form.elements.type.value;
  $('.to-wallet').hidden = type !== 'transfer';
  form.elements.toWallet.required = type === 'transfer';
}
function syncSubList() {
  const cat = form.elements.category.value;
  $('#dl-sub').innerHTML = uniq(state.items.filter((t) => !cat || t.category === cat).map((t) => t.subcategory))
    .map((v) => `<option value="${esc(v)}">`).join('');
}
function openForm(t) {
  editing = t || null;
  form.reset();
  $('#tx-title').textContent = tr(t ? 'Ubah transaksi' : 'Tambah transaksi');
  $('#tx-delete').hidden = !t;
  $('#tx-error').textContent = '';
  const last = state.items[0];
  const v = t || { type: 'expense', date: today(), wallet: last?.wallet || '' };
  form.elements.type.value = v.type;
  form.elements.amount.value = v.amount ? num(v.amount) : '';
  form.elements.date.value = v.date;
  for (const k of ['category', 'subcategory', 'wallet', 'toWallet', 'note']) form.elements[k].value = v[k] || '';
  syncFormType();
  syncSubList();
  dialog.showModal();
  if (!t) form.elements.amount.focus();
}

function bindForm() {
  $('#add-btn').addEventListener('click', () => openForm());
  $('#tx-cancel').addEventListener('click', () => dialog.close());
  form.addEventListener('change', (e) => { if (e.target.name === 'type') syncFormType(); });
  form.elements.category.addEventListener('input', syncSubList);
  form.elements.amount.addEventListener('input', (e) => {
    const digits = e.target.value.replace(/\D/g, '');
    e.target.value = digits ? num(Number(digits)) : '';
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const el = form.elements;
    const amount = Number(el.amount.value.replace(/\D/g, ''));
    const type = el.type.value;
    if (!amount) return void ($('#tx-error').textContent = tr('Jumlah harus lebih dari 0.'));
    if (type === 'transfer' && el.wallet.value.trim() === el.toWallet.value.trim())
      return void ($('#tx-error').textContent = tr('Dompet asal dan tujuan tidak boleh sama.'));
    const item = {
      ...(editing || { id: newId(), createdAt: Date.now() }),
      type,
      amount,
      date: el.date.value,
      category: el.category.value.trim(),
      subcategory: el.subcategory.value.trim(),
      wallet: el.wallet.value.trim(),
      toWallet: type === 'transfer' ? el.toWallet.value.trim() : '',
      note: el.note.value.trim(),
    };
    await db.put(item);
    if (editing) state.items[state.items.indexOf(editing)] = item; else state.items.push(item);
    sortItems();
    dialog.close();
    toast(tr(editing ? 'Transaksi diperbarui' : 'Transaksi disimpan'));
    renderAll();
  });
  $('#tx-delete').addEventListener('click', async () => {
    if (!editing || !confirm(tr('Hapus transaksi ini?'))) return;
    await db.remove(editing.id);
    state.items = state.items.filter((t) => t !== editing);
    dialog.close();
    toast(tr('Transaksi dihapus'));
    renderAll();
  });
}

// ---------- data view ----------
function renderStorage() {
  const ms = months();
  $('#storage-info').textContent = state.items.length
    ? tr('{n} transaksi tersimpan di browser ini, dari {a} sampai {b}.', { n: num(state.items.length), a: monthName(ms.at(-1)), b: monthName(ms[0]) })
    : tr('Belum ada data tersimpan.');
}

async function importFile(file, mode) {
  const { rows, sheetName } = await readXlsx(await file.arrayBuffer());
  const { items, skipped } = rowsToTransactions(rows);
  if (!items.length) throw new Error(tr('Tidak ada transaksi yang terbaca dari file ini.'));
  let added = items;
  if (mode === 'replace') {
    await db.clear();
  } else {
    added = newOnly(state.items, items);
  }
  await db.putMany(added);
  await load();
  return { read: items.length, added: added.length, skipped, sheetName };
}

function bindData() {
  const input = $('#import-file');
  input.addEventListener('change', () => { $('#import-btn').disabled = !input.files.length; $('#import-status').textContent = ''; });
  $('#import-btn').addEventListener('click', async () => {
    const file = input.files[0];
    if (!file) return;
    const mode = document.querySelector('input[name="import-mode"]:checked').value;
    if (mode === 'replace' && state.items.length && !confirm(tr('Ganti {n} transaksi yang ada dengan isi file ini?', { n: num(state.items.length) }))) return;
    const status = $('#import-status');
    status.textContent = tr('Membaca file…');
    $('#import-btn').disabled = true;
    try {
      const r = await importFile(file, mode);
      const dup = r.read - r.added;
      status.textContent =
        tr('Berhasil: {n} transaksi ditambahkan dari sheet "{s}"', { n: num(r.added), s: r.sheetName }) +
        (dup ? tr(', {n} sudah ada dan dilewati', { n: num(dup) }) : '') +
        (r.skipped.length ? tr(', {n} baris tidak valid (baris {rows})', { n: r.skipped.length, rows: r.skipped.slice(0, 5).join(', ') + (r.skipped.length > 5 ? '…' : '') }) : '') +
        '.';
      state.shown = state.pageSize;
      renderAll();
      db.persist();
    } catch (err) {
      status.textContent = tr('Gagal impor: ') + tr(err.message);
    } finally {
      $('#import-btn').disabled = false;
    }
  });
  $('#export-btn').addEventListener('click', () => {
    const blob = new Blob([toCsv(state.items)], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `catatan-belanja-${today()}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('#clear-btn').addEventListener('click', async () => {
    if (!state.items.length || !confirm(tr('Hapus semua transaksi dari browser ini? Tindakan ini tidak bisa dibatalkan.'))) return;
    await db.clear();
    state.items = [];
    renderAll();
    toast(tr('Semua data dihapus'));
  });
}

// ---------- shell ----------
function showView(id) {
  $$('.view').forEach((v) => (v.hidden = v.id !== id));
  $$('.tabbar button').forEach((b) => (b.dataset.view === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  $('#view-title').textContent = tr($('#' + id).dataset.title);
  $('#add-btn').hidden = id === 'view-data';
  if (id === 'view-summary') renderSummary();
  history.replaceState(null, '', '#' + id.replace('view-', ''));
  window.scrollTo(0, 0);
}

function renderAll() {
  refreshFilterOptions();
  renderList();
  renderStorage();
  if (!$('#view-summary').hidden) renderSummary();
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2200);
}

function bindInstall() {
  let deferred;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    $('#install-btn').hidden = false;
  });
  $('#install-btn').addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    $('#install-btn').hidden = true;
  });
  window.addEventListener('appinstalled', () => ($('#install-btn').hidden = true));
}

function renderLang() {
  applyStatic();
  $$('.lang button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  $('#empty-hint').innerHTML = lang === 'en'
    ? 'Import an Excel export in the <b>Data</b> tab, or press <b>+</b> to add one.'
    : 'Impor file export Excel di tab <b>Data</b>, atau tekan <b>+</b> untuk mencatat.';
  const current = $$('.view').find((v) => !v.hidden);
  if (current) $('#view-title').textContent = tr(current.dataset.title);
  if (dialog.open) $('#tx-title').textContent = tr(editing ? 'Ubah transaksi' : 'Tambah transaksi');
}

async function main() {
  renderLang();
  $$('.lang button').forEach((b) =>
    b.addEventListener('click', () => {
      setLang(b.dataset.lang);
      renderLang();
      renderAll();
    }),
  );
  $$('.tabbar button').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
  bindFilters();
  bindSummary();
  bindForm();
  bindData();
  bindInstall();
  await load();
  renderAll();
  const start = { ringkasan: 'view-summary', summary: 'view-summary', data: 'view-data' }[location.hash.slice(1)];
  showView(start || 'view-list');

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW gagal didaftarkan', err));
  }
}

main();
