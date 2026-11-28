// Beranda (home) page.
import { t as tr } from '../core/i18n.js';
import { daysInMonth, isHidden, money, monthName, shiftMonth, today, toggleHidden } from '../core/format.js';
import { periodFor } from '../core/periods.js';
import { allWallets, isExpense, latestMonth, monthStats, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { alertMonth, budgetAlertHtml } from '../features/budget-alerts.js';
import { budgetRowHtml, budgetRows } from '../features/budget-model.js';
import { healthCard } from '../features/health.js';
import { resetFilter } from './transactions.js';
import { ic } from '../ui/icons.js';
import { initSlider } from '../ui/navigation.js';
import { emptyState, importBtn } from '../ui/shell.js';
import { bindTxRows, donutCard, txRow } from '../ui/widgets.js';

// ---------- home ----------
export function renderHome(page) {
  if (!state.items.length) {
    page.innerHTML = heroHtml() + emptyState('Belum ada transaksi', 'Impor file export Excel dari Budggt, atau tekan + untuk mencatat transaksi pertama.', importBtn());
    return;
  }
  const ym = latestMonth();
  const s = monthStats(ym);
  const prev = monthStats(shiftMonth(ym, -1));
  const wallets = allWallets();
  const budgets = budgetRows(alertMonth(), 3);
  const days = ym === today().slice(0, 7) ? Number(today().slice(8)) : daysInMonth(ym);
  const avg = s.expense / Math.max(1, days);
  const change = prev.expense ? (s.expense - prev.expense) / prev.expense : 0;

  page.innerHTML = `
    ${heroHtml(ym, s)}
    <div class="slider"><button class="sl-btn prev" data-sl="-1" aria-label="${tr('Sebelumnya')}">${ic('left')}</button>
      <div class="wallets-scroll" id="wscroll">${wallets.map(([w, v]) => `<a class="wchip" href="#tx" data-wallet="${esc(w)}"><span>${esc(w)}</span><b class="${v < 0 ? 'neg' : ''}">${money(v)}</b></a>`).join('')}</div>
      <button class="sl-btn next" data-sl="1" aria-label="${tr('Berikutnya')}">${ic('right')}</button></div>
    ${budgetAlertHtml(alertMonth())}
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
      <div class="pill"><span class="ic">${ic('down')}</span><div style="min-width:0"><span>${tr('Pemasukan')}</span><b>${money(s?.income || 0)}</b></div></div>
      <div class="pill"><span class="ic">${ic('up')}</span><div style="min-width:0"><span>${tr('Pengeluaran')}</span><b>${money(s?.expense || 0)}</b></div></div>
    </div></section>`;
}
