import { hasAdvisor } from '../config/edition.js';
import { advisorCard, bindAdvisor } from '../features/advisor.js';
// Beranda (home) page.
import { t as tr } from '../core/i18n.js';
import { walletIcon, daysInMonth, isHidden, money, monthName, shiftMonth, today, toggleHidden } from '../core/format.js';
import { periodFor } from '../core/periods.js';
import { allWallets, isExpense, latestMonth, monthStats, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { alertMonth, budgetAlertHtml } from '../features/budget-alerts.js';
import { budgetRowHtml, budgetRows } from '../features/budget-model.js';
import { healthCard } from '../features/health.js';
import { habitCard, quickTemplates } from '../features/habit.js';
import { payPreset, zakatCard } from '../features/zakat.js';
import { openTxSheet } from './transaction-form.js';
import { resetFilter } from './transactions.js';
import { ic } from '../ui/icons.js';
import { initSlider } from '../ui/navigation.js';
import { emptyState, importBtn } from '../ui/shell.js';
import { bindTxRows, donutCard, txRow } from '../ui/widgets.js';

// ---------- home ----------
const HOME_MODULES = [
  ['tx', 'wallet', 'Keuangan', 'gold'],
  ['budgets', 'target', 'Anggaran', 'orange'],
  ['reports', 'chart', 'Laporan', 'blue'],
  ['zakat', 'gift', 'Zakat & Kebaikan', 'green'],
];

function moduleLauncher() {
  return `<section class="home-modules card">
    <div class="card-head"><h2>${tr('Akses cepat')}</h2><a class="link" href="#more">${tr('Lainnya')} →</a></div>
    <div class="home-modules-grid">${HOME_MODULES.map(([route, icon, label, tone]) => `<a class="home-module tone-${tone}" href="#${route}">
      <span class="home-module-icon">${ic(icon)}</span><span>${tr(label)}</span>
    </a>`).join('')}</div>
  </section>`;
}

const WIDE = matchMedia('(min-width: 1200px)');
WIDE.addEventListener('change', () => { if (location.hash.slice(1) === 'home' || !location.hash) import('../ui/shell.js').then((m) => m.render()); });
export function renderHome(page) {
  if (!state.items.length) {
    page.innerHTML = heroHtml() + moduleLauncher() + emptyState('Belum ada transaksi', 'Impor file export Excel dari Budggt, atau tekan + untuk mencatat transaksi pertama.', importBtn());
    return;
  }
  const ym = latestMonth();
  const s = monthStats(ym);
  const prev = monthStats(shiftMonth(ym, -1));
  const wallets = allWallets();
  const budgets = budgetRows(alertMonth(), WIDE.matches ? 6 : 3);
  const days = ym === today().slice(0, 7) ? Number(today().slice(8)) : daysInMonth(ym);
  const avg = s.expense / Math.max(1, days);
  const change = prev.expense ? (s.expense - prev.expense) / prev.expense : 0;
  const wide = WIDE.matches;

  page.innerHTML = `
    ${heroHtml(ym, s)}
    <div class="home-metrics">
      <a class="stat" href="#reports"><span>${ic('chart')}${tr('Arus kas bersih')}</span><b>${money(s.income - s.expense)}</b></a>
      <a class="stat" href="#reports"><span>${ic('list')}${tr('Rata-rata pengeluaran harian')}</span><b>${money(Math.round(avg))}</b></a>
      <a class="stat" href="#assets"><span>${ic('wallet')}${tr('Dompet')}</span><b>${wallets.length}</b></a>
    </div>
    ${moduleLauncher()}
    <div class="slider"><button class="sl-btn prev" data-sl="-1" aria-label="${tr('Sebelumnya')}">${ic('left')}</button>
      <div class="wallets-scroll" id="wscroll">${wallets.map(([w, v]) => `<a class="wchip" href="#tx" data-wallet="${esc(w)}"><span><i class="wemo">${walletIcon(w)}</i>${esc(w)}</span><b class="${v < 0 ? 'neg' : ''}">${money(v)}</b></a>`).join('')}</div>
      <button class="sl-btn next" data-sl="1" aria-label="${tr('Berikutnya')}">${ic('right')}</button></div>
    ${hasAdvisor ? advisorCard(ym) : ''}
    ${budgetAlertHtml(alertMonth())}
    ${prev.expense ? `<div class="insight"><span class="mi">${ic('spark')}</span><p>${tr('Pengeluaran {m} {dir} {p} dibanding bulan lalu. Rata-rata {avg} per hari.', {
      m: monthName(ym, 'long').split(' ')[0], dir: change >= 0 ? tr('naik') : tr('turun'),
      p: `<b>${Math.abs(Math.round(change * 100))}%</b>`, avg: `<b>${money(avg)}</b>`,
    })}</p></div>` : ''}
    ${(() => { const z = zakatCard(); return `<div class="duo ${z ? '' : 'single'}">${habitCard()}${z}</div>`; })()}
    ${(() => {
      const health = healthCard(periodFor('month', ym), true);
      const recent = `<div class="card"><div class="card-head"><h2>${tr('Transaksi terakhir')}</h2><a class="link" href="#tx">${tr('Lihat semua')}</a></div>
        <div class="tx-list" style="box-shadow:none;margin:0 -18px -18px;border-radius:0 0 var(--r-lg) var(--r-lg)">${state.items.slice(0, wide ? 7 : 6).map(txRow).join('')}</div></div>`;
      const donut = donutCard(s.items.filter(isExpense), 'Pengeluaran bulan ini', 'subcategory', periodFor('month', ym));
      const bud = `<div class="card"><div class="card-head"><h2>${tr('Anggaran')}</h2><a class="link" href="#budgets">${tr(budgets.length ? 'Kelola' : 'Atur')}</a></div>
        ${budgets.length ? budgets.map(budgetRowHtml).join('') : `<p class="muted small">${tr('Belum ada anggaran. Atur batas belanja bulanan per kategori supaya pengeluaran lebih terkendali.')}</p>`}</div>`;
      // wide screens: three columns so everything fits without a long scroll
      return wide
        ? `<div class="grid-3"><div class="col">${health}${donut}</div><div class="col">${recent}</div><div class="col">${bud}</div></div>`
        : `<div class="grid-2"><div class="col">${health}${recent}</div><div class="col">${donut}${bud}</div></div>`;
    })()}`;
  if (hasAdvisor) bindAdvisor(page, s);
  bindTxRows(page);
  $$('[data-wallet]', page).forEach((a) => a.addEventListener('click', () => { resetFilter(); state.filter.wallet = a.dataset.wallet; }));
  $$('[data-budget]', page).forEach((b) => b.addEventListener('click', () => (location.hash = 'budgets')));
  $$('[data-alert]', page).forEach((b) => b.addEventListener('click', () => (location.hash = 'budgets')));
  $('#hero-eye')?.addEventListener('click', toggleHidden);
  const quick = quickTemplates();
  $$('[data-quick]', page).forEach((b) => b.addEventListener('click', () => openTxSheet(null, { ...quick[b.dataset.quick], date: today() })));
  $$('[data-hday]', page).forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.on === 'true') { resetFilter(); Object.assign(state.filter, { from: b.dataset.hday, to: b.dataset.hday }); location.hash = 'tx'; }
    else openTxSheet(null, { date: b.dataset.hday });
  }));
  $$('[data-pay]', page).forEach((b) => b.addEventListener('click', () => openTxSheet(null, payPreset(b.dataset.pay, Number(b.dataset.amt) || 0))));
  initSlider($('#wscroll', page));
}
export function heroHtml(ym, s) {
  const total = allWallets().reduce((a, [, v]) => a + v, 0);
  const label = ym ? monthName(ym) : '';
  return `<section class="hero">
    <div class="lbl">${tr('Total saldo')}<button id="hero-eye" aria-label="${tr(isHidden() ? 'Tampilkan nominal' : 'Sembunyikan nominal')}">${ic(isHidden() ? 'eyeoff' : 'eye')}</button></div>
    <div class="big">${money(total)}</div>
    ${label ? `<div class="month">${esc(label)}</div>` : ''}
    <div class="split">
      <a class="pill" href="#tx" data-gotx='${JSON.stringify({ type: 'income', month: ym || '' })}'><span class="ic">${ic('down')}</span><div style="min-width:0"><span>${tr('Pemasukan')}</span><b>${money(s?.income || 0)}</b></div></a>
      <a class="pill" href="#tx" data-gotx='${JSON.stringify({ type: 'expense', month: ym || '' })}'><span class="ic">${ic('up')}</span><div style="min-width:0"><span>${tr('Pengeluaran')}</span><b>${money(s?.expense || 0)}</b></div></a>
    </div></section>`;
}
