// Aset page: liquid / fixed assets, net worth.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr, locale } from '../core/i18n.js';
import { main } from '../app.js';
import { colorOf, money, today } from '../core/format.js';
import { newId } from '../core/model.js';
import { clamp01 } from '../core/periods.js';
import { allWallets, saveSettings, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { render, toast } from '../ui/shell.js';
import { openAdjustAll, openAssetSheet, openLoanSheet, openWalletActions, openWalletSheet } from './assets-sheets.js';
import { saveTx } from './transaction-form.js';
import { ic } from '../ui/icons.js';
import { bindSortSelect, currentSortOrder, sortSelectMarkup } from '../ui/sort-menu.js';
import { antamPrice, applyGold, DINAR_GRAMS, goldChange, goldPrice, goldValue, hasGoldAssets, refreshGold } from '../services/gold.js';

// ---------- assets (liquid, fixed, debts & receivables) ----------
export const ADJ = 'Penyesuaian Saldo';
export const ASSET_KINDS = [
  ['deposito', 'Deposito', 'likuid'], ['investasi', 'Saham & reksa dana', 'likuid'], ['emas', 'Emas', 'likuid'], ['kripto', 'Kripto', 'likuid'], ['likuid', 'Lainnya (likuid)', 'likuid'],
  ['properti', 'Properti & tanah', 'tetap'], ['kendaraan', 'Kendaraan', 'tetap'], ['elektronik', 'Elektronik & perabot', 'tetap'], ['lainnya', 'Lainnya (tetap)', 'tetap'],
];
export const GROUPS = { likuid: 'Aset likuid', tetap: 'Aset tetap' };
export const isLoan = (x) => x.kind === 'utang' || x.kind === 'piutang';
export const groupOf = (x) => x.group || ASSET_KINDS.find(([k]) => k === x.kind)?.[2] || 'tetap';
export const kindLabel = (k) => tr(ASSET_KINDS.find(([x]) => x === k)?.[1] || 'Lainnya');
export const assetIcon = { deposito: 'lock', investasi: 'chart', emas: 'spark', kripto: 'spark', likuid: 'drop', properti: 'home', kendaraan: 'swap', elektronik: 'phone', lainnya: 'box', piutang: 'file', utang: 'alert' };
const ASSET_SORTS = [['default', 'Bawaan'], ['value-desc', 'Nilai terbesar'], ['value-asc', 'Nilai terkecil'], ['name-asc', 'Nama A–Z'], ['name-desc', 'Nama Z–A']];
export function netWorth() {
  const cash = allWallets().reduce((a, [, v]) => a + v, 0);
  const own = state.assets.filter((x) => !isLoan(x));
  const liquidOther = own.filter((x) => groupOf(x) === 'likuid').reduce((a, x) => a + x.value, 0);
  const fixed = own.filter((x) => groupOf(x) === 'tetap').reduce((a, x) => a + x.value, 0);
  const receivable = state.assets.filter((x) => x.kind === 'piutang').reduce((a, x) => a + x.value, 0);
  const debt = state.assets.filter((x) => x.kind === 'utang').reduce((a, x) => a + x.value, 0);
  const liquid = cash + liquidOther;
  return { cash, liquidOther, liquid, fixed, other: liquidOther + fixed, receivable, debt, total: liquid + fixed + receivable - debt };
}
export const saveAssets = async () => { await db.setKV('assets', state.assets); cloud.saveMeta(); };

// gold assets follow the daily market price (js/services/gold.js); returns true when a value changed
export async function syncGold(force = false) {
  // the price is also needed for the zakat nisab (85 g of gold)
  if (!force && !hasGoldAssets() && state.settings.zakat === false) return false;
  const fresh = await refreshGold(force);
  const nisab = state.gold?.perGram ? Math.round(state.gold.perGram * 85) : 0;
  if (nisab && nisab !== state.settings.zakatNisab) { state.settings.zakatNisab = nisab; await saveSettings(); }
  if (applyGold()) { await saveAssets(); return true; }
  return fresh;
}
const fmtPct = (p) => `${p >= 0 ? '▲' : '▼'} ${Math.abs(p * 100).toFixed(1).replace('.', locale().startsWith('id') ? ',' : '.')}%`;
export function goldLine() {
  const g = goldPrice();
  if (!g) return '';
  const ch = goldChange();
  const an = antamPrice();
  const d = new Date((an?.date || g.date) + 'T00:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  return `<div class="gold-line"><span class="gl-ic">${ic('spark')}</span><span class="gl-txt"><b>${tr('Harga emas {d}', { d })}</b><small>${an ? tr('Antam: jual {s} · buyback {b} /gram', { s: money(an.sell, { force: true }), b: an.buyback ? money(an.buyback, { force: true }) : '–' }) + (an.estimated ? ' (' + tr('perkiraan') + ')' : '') + (g.perGram ? '<br>' : '') : ''}${g.perGram ? tr('Pasar: {x}/gram (24K)', { x: money(g.perGram, { force: true }) }) : ''}${state.assets.some((a) => a.goldType === 'dinar') ? ' · ' + tr('dinar {x}/keping', { x: money(goldValue({ grams: DINAR_GRAMS, karat: 22 }), { force: true }) }) : ''}</small></span>
    ${ch ? `<span class="gl-ch ${ch >= 0 ? 'pos' : 'neg'}">${fmtPct(ch)}</span>` : ''}<button class="icon-btn flat" id="gold-refresh" aria-label="${tr('Perbarui harga emas')}">${ic('refresh')}</button></div>`;
}

export async function adjustWallet(wallet, actual, date = today()) {
  const cur = allWallets().find(([w]) => w === wallet)?.[1] || 0;
  const diff = Math.round(actual - cur);
  if (!diff) return false;
  const item = { id: newId(), createdAt: Date.now(), type: diff > 0 ? 'income' : 'expense', amount: Math.abs(diff), date,
    category: ADJ, subcategory: ADJ, wallet, toWallet: '', note: tr('Penyesuaian saldo') };
  await saveTx(item);
  return true;
}

export const grpOpen = { likuid: true, tetap: true, loan: true };
let selectedWallet = '';
export function renderAssets(page) {
  const sort = currentSortOrder('assets', ASSET_SORTS, 'default');
  const sortDetails = (items) => {
    if (sort === 'default') return items;
    const name = (x) => Array.isArray(x) ? x[0] : x.name;
    const value = (x) => Array.isArray(x) ? x[1] : x.value;
    return [...items].sort((a, b) => sort === 'name-asc' ? name(a).localeCompare(name(b), locale()) :
      sort === 'name-desc' ? name(b).localeCompare(name(a), locale()) :
        sort === 'value-asc' ? value(a) - value(b) : value(b) - value(a));
  };
  const w = sortDetails(allWallets());
  const nw = netWorth();
  const own = state.assets.filter((x) => !isLoan(x));
  const liquid = sortDetails(own.filter((x) => groupOf(x) === 'likuid').sort((a, b) => b.value - a.value));
  const fixed = sortDetails(own.filter((x) => groupOf(x) === 'tetap').sort((a, b) => b.value - a.value));
  const loans = state.assets.filter(isLoan);
  const open = sortDetails(loans.filter((x) => x.value > 0).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999')));
  const paid = sortDetails(loans.filter((x) => x.value <= 0));
  const gross = Math.max(0, nw.liquid) + nw.fixed + nw.receivable;
  const pct = (x) => (gross > 0 ? Math.max(0, x) / gross * 100 : 0);
  const row = (x) => {
    const c = colorOf(x.name);
    const gold = x.kind === 'emas' && x.grams > 0;
    const ch = gold && x.follow !== false ? goldChange(x) : 0;
    const dec = (n) => String(Math.round(n * 100) / 100).replace('.', locale().startsWith('id') ? ',' : '.');
    const sm = gold
      ? `${x.goldType === 'dinar' ? tr('{n} keping dinar', { n: dec(x.coins || x.grams / 4.25) }) : `${dec(x.grams)} g · ${x.goldType === 'perhiasan' ? (x.karat || 24) + 'K' : tr('batangan')}`} · ${x.follow === false ? tr('nilai manual') : antamPrice() && (x.goldType || 'batangan') === 'batangan' && (x.karat || 24) === 24 ? tr(x.basis === 'buyback' ? 'harga buyback Antam' : 'harga jual Antam') : tr('harga harian')}`
      : `${kindLabel(x.kind)}${x.updatedAt ? ' · ' + tr('diperbarui {d}', { d: new Date(x.updatedAt).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) }) : ''}`;
    return `<button class="wallet-card" data-asset="${x.id}"><span class="av" style="background:${c}22;color:${c}">${ic(assetIcon[x.kind] || 'box')}</span>
      <span class="main"><span class="nm">${esc(x.name)}</span><span class="sm">${sm}</span></span>
      <span class="val"><b>${money(x.value)}</b>${ch ? `<small class="${ch >= 0 ? 'pos' : 'neg'}">${fmtPct(ch)}</small>` : ''}</span></button>`;
  };
  const walletRow = ([name, v]) => {
    const c = colorOf(name);
    return `<button class="wallet-card" data-w="${esc(name)}"><span class="av" style="background:${c}22;color:${c}">${ic('wallet')}</span>
      <span class="main"><span class="nm">${esc(name)}</span><span class="sm">${tr('Dompet')}</span></span><b class="${v < 0 ? 'neg' : ''}">${money(v)}</b></button>`;
  };
  const loanRow = (x) => {
    const debt = x.kind === 'utang';
    const overdue = x.value > 0 && x.due && x.due < today();
    const p = x.original ? clamp01(1 - x.value / x.original) : 0;
    return `<button class="wallet-card loan" data-loan="${x.id}"><span class="av" style="background:var(--${debt ? 'expense' : 'income'}-soft);color:var(--${debt ? 'expense' : 'income'})">${ic(debt ? 'up' : 'down')}</span>
      <span class="main"><span class="nm">${esc(x.name)}</span>
        <span class="sm"><span class="tagx ${debt ? 'neg' : 'pos'}">${tr(debt ? 'Utang' : 'Piutang')}</span>${x.value <= 0 ? ' · ' + tr('Lunas') : x.due ? ` · <span class="${overdue ? 'neg' : ''}">${tr(overdue ? 'Lewat tempo {d}' : 'Jatuh tempo {d}', { d: new Date(x.due + 'T00:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) })}</span>` : ''}</span>
        ${x.original && x.value > 0 && p > 0 ? `<span class="progress" style="display:block;margin-top:6px"><i style="width:${p * 100}%;background:var(--${debt ? 'expense' : 'income'})"></i></span>` : ''}</span>
      <b class="${debt ? 'neg' : 'pos'}">${x.value <= 0 ? '✓' : debt ? money(-x.value) : money(x.value)}</b></button>`;
  };
  const group = (key, icon, title, sub, total, body, cls = '') => `<details class="grp ${cls}" data-grp="${key}" ${grpOpen[key] ? 'open' : ''}>
    <summary><span class="gi">${ic(icon)}</span><span class="gt"><b>${tr(title)}</b><small>${sub}</small></span><span class="gv">${total}</span><span class="chev">${ic('right')}</span></summary>
    <div class="grp-body">${body}</div></details>`;
  page.innerHTML = `
    ${sortSelectMarkup('asset-sort', 'assets', ASSET_SORTS, 'default')}
    <section class="hero"><div class="lbl">${tr('Kekayaan bersih')}</div><div class="big">${money(nw.total)}</div>
      <div class="mix" aria-hidden="true"><i class="l" style="width:${pct(nw.liquid)}%"></i><i class="f" style="width:${pct(nw.fixed)}%"></i><i class="r" style="width:${pct(nw.receivable)}%"></i></div>
      <div class="split four">
        <div class="pill"><div><span><i class="dot l"></i>${tr('Likuid')}</span><b>${money(nw.liquid)}</b></div></div>
        <div class="pill"><div><span><i class="dot f"></i>${tr('Tetap')}</span><b>${money(nw.fixed)}</b></div></div>
        <div class="pill"><div><span><i class="dot r"></i>${tr('Piutang')}</span><b>${money(nw.receivable)}</b></div></div>
        <div class="pill"><div><span><i class="dot d"></i>${tr('Utang')}</span><b>${nw.debt ? money(-nw.debt) : money(0)}</b></div></div>
      </div></section>
    <div class="asset-workspace"><div class="asset-register">
    ${group('likuid', 'drop', 'Aset likuid', tr('Mudah dicairkan: kas, rekening, deposito, emas, saham'), money(nw.liquid), `
      <div class="sub-head"><span>${tr('Kas & rekening')} · ${money(nw.cash)}</span><button class="link" id="adjust-all">${tr('Sesuaikan saldo')}</button></div>
      <div class="list-gap">${w.map(walletRow).join('')}</div>
      ${liquid.length ? `<div class="sub-head"><span>${tr('Investasi & simpanan')} · ${money(nw.liquidOther)}</span></div>${liquid.some((x) => x.kind === 'emas') ? goldLine() : ''}<div class="list-gap">${liquid.map(row).join('')}</div>` : ''}
      <div class="btn-row"><button class="btn ghost" id="add-wallet">${ic('plus')}${tr('Dompet')}</button><button class="btn ghost" data-new="likuid">${ic('plus')}${tr('Aset likuid')}</button></div>`)}
    ${group('tetap', 'box', 'Aset tetap', tr('Jangka panjang: properti, tanah, kendaraan'), money(nw.fixed), `
      <div class="list-gap">${fixed.map(row).join('') || `<p class="muted small">${tr('Catat rumah, tanah, atau kendaraan supaya kekayaan bersih terlihat lengkap.')}</p>`}</div>
      <div class="btn-row"><button class="btn ghost" data-new="tetap">${ic('plus')}${tr('Aset tetap')}</button></div>`)}
    ${group('loan', 'swap', 'Utang & Piutang', tr('{n} belum lunas', { n: open.length }), `<span class="${nw.receivable - nw.debt < 0 ? 'neg' : 'pos'}">${money(nw.receivable - nw.debt, { sign: true })}</span>`, `
      <div class="stats">
        <div class="stat"><span>${ic('up')}${tr('Utang saya')}</span><b class="neg">${money(nw.debt)}</b><span class="delta muted">${tr('{n} belum lunas', { n: open.filter((x) => x.kind === 'utang').length })}</span></div>
        <div class="stat"><span>${ic('down')}${tr('Piutang saya')}</span><b class="pos">${money(nw.receivable)}</b><span class="delta muted">${tr('{n} belum lunas', { n: open.filter((x) => x.kind === 'piutang').length })}</span></div>
      </div>
      <div class="list-gap">${open.map(loanRow).join('') || `<p class="muted small">${tr('Belum ada utang atau piutang. Catat uang yang Anda pinjam atau pinjamkan supaya tidak lupa.')}</p>`}
        ${paid.length ? `<details class="paid"><summary>${tr('Sudah lunas ({n})', { n: paid.length })}</summary><div class="list-gap">${paid.map(loanRow).join('')}</div></details>` : ''}</div>
      <div class="btn-row"><button class="btn ghost" data-newloan="1">${ic('plus')}${tr('Utang / piutang')}</button></div>`)}
    </div>${w.length ? `<aside class="card wallet-inspector"><h2>${tr('Dompet')}</h2><p class="inspector-name"></p><small>${tr('Saldo')}</small><strong class="inspector-balance"></strong><button class="btn soft" data-wallet-actions>${tr('Kelola')}</button></aside>` : ''}</div>`;
  $$('details.grp', page).forEach((d) => d.addEventListener('toggle', () => { grpOpen[d.dataset.grp] = d.open; }));
  const inspector = page.querySelector('.wallet-inspector');
  const walletButtons = $$('[data-w]', page);
  function selectWallet(name) {
    const wallet = w.find(([key]) => key === name) || w[0];
    if (!wallet || !inspector) return;
    selectedWallet = wallet[0];
    inspector.querySelector('.inspector-name').textContent = selectedWallet;
    inspector.querySelector('.inspector-balance').textContent = money(wallet[1]);
    walletButtons.forEach(b => b.classList.toggle('wallet-selected', b.dataset.w === selectedWallet));
  }
  selectWallet(selectedWallet);
  inspector?.querySelector('button').addEventListener('click', () => openWalletActions(selectedWallet));
  walletButtons.forEach(b => b.addEventListener('click', () => {
    selectWallet(b.dataset.w);
    if (!matchMedia('(min-width: 1100px)').matches) openWalletActions(b.dataset.w);
  }));
  $('#add-wallet').onclick = openWalletSheet;
  $('#adjust-all').onclick = openAdjustAll;
  $$('[data-new]', page).forEach((b) => b.onclick = () => openAssetSheet(null, b.dataset.new));
  $$('[data-newloan]', page).forEach((b) => b.onclick = () => openLoanSheet(null));
  $$('[data-asset]', page).forEach((b) => b.onclick = () => openAssetSheet(state.assets.find((x) => x.id === b.dataset.asset)));
  $$('[data-loan]', page).forEach((b) => b.onclick = () => openLoanSheet(state.assets.find((x) => x.id === b.dataset.loan)));
  bindSortSelect(page, 'asset-sort', 'assets', () => render());
  $('#gold-refresh', page)?.addEventListener('click', async (e) => {
    e.currentTarget.classList.add('spin');
    const before = goldPrice()?.fetchedAt;
    await syncGold(true);
    render();
    toast(goldPrice() && goldPrice().fetchedAt !== before ? tr('Harga emas diperbarui') : tr('Harga emas belum bisa diambil. Coba lagi saat online.'));
  });
  // a stale price refreshes quietly when the page opens
  if (hasGoldAssets()) syncGold().then((c) => { if (c && location.hash.slice(1) === 'assets') render(); });
}
