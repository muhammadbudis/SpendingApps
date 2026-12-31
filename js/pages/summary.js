import { periodBar } from '../ui/period-bar.js';
import { healthCard } from '../features/health.js';
import { periodFor } from '../core/periods.js';
import { t as uiText, locale as uiLocale } from "../core/i18n.js";
import { allWallets, state, isExpense, isIncome, sum } from '../core/state.js';
import { daysInMonth, monthName, today, money, isHidden, compact } from '../core/format.js';
import { walletBalances } from '../core/model.js';
import { workspaceKey } from '../core/db.js';
import { esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { financialLogo } from '../ui/financial-picker.js';
import { txRow, bindTxRows } from '../ui/widgets.js';
import { openTxSheet } from './transaction-form.js';

let month,
  day,
  account,
  kind = 'expense';
const selected = new Set();
const pad = (n) => String(n).padStart(2, '0');
const l = (id, en) => uiLocale() === 'en-GB' ? en : id;
export function renderSummary(page) {
  if (account !== workspaceKey()) {
    account = workspaceKey();
    selected.clear();
    month = today().slice(0, 7);
    day = '';
    kind = 'expense';
  }
  const names = allWallets().map(([w]) => w);
  for (const w of selected) if (!names.includes(w)) selected.delete(w);
  const balances = new Map(walletBalances(state.items.filter((t) => t.date.slice(0, 7) <= month)));
  const active = (w) => !selected.size || selected.has(w);
  const total = names.reduce((n, w) => n + (active(w) ? balances.get(w) || 0 : 0), 0);
  const rows = state.items.filter(
    (t) => t.date.startsWith(month) && active(t.wallet) && (kind === 'expense' ? isExpense(t) : isIncome(t)),
  );
  const periodRows = state.items.filter(t => t.date.startsWith(month) && active(t.wallet));
  const periodIncome = sum(periodRows.filter(isIncome)), periodExpense = sum(periodRows.filter(isExpense));
  const count = daysInMonth(month),
    amounts = Array(count).fill(0);
  for (const t of rows) amounts[Number(t.date.slice(-2)) - 1] += t.amount;
  const offset = (new Date(month + '-01T12:00:00').getDay() + 6) % 7;
  const peak = Math.max(...amounts),
    peakDay = amounts.indexOf(peak) + 1;
  const elapsed = month === today().slice(0, 7) ? Number(today().slice(-2)) : count;
  const amount = sum(rows),
    shown = day ? rows.filter((t) => t.date === day) : rows;
  let limit = 25;
  const title = kind === 'expense' ? 'Pengeluaran' : 'Pemasukan';
  const wallet = (
    w,
    i,
  ) => `<button class="wallet-select" data-index="${i}" aria-pressed="${i < 0 ? !selected.size : selected.has(w)}">
    ${i === -1 ? `<span class="wallet-total-label"><i>${ic('wallet')}</i><span>${selected.size ? l('Saldo terpilih','Selected balance') : esc(w)}</span></span><b class="wallet-total-amount">${money(total)}</b><span class="wallet-total-foot"><small>${selected.size || names.length} ${uiText("dompet terpilih")}</small>${selected.size ? `<small class="wallet-reset">${l('Semua dompet','All wallets')} ${ic('right')}</small>` : ''}</span>`
      : `<i>${financialLogo(w,ic('wallet'))}</i><span>${esc(w)}</span><b>${money(balances.get(w) || 0)}</b>`}</button>`;
  const bar = periodBar({ id: 'summary-period', month });
  page.innerHTML = `<section class="summary-controls">
    ${bar.html}
    <button class="btn primary" id="summary-add" type="button">${ic('plus')} <span>${uiText("Catat")}</span></button></section>
    <section class="p1-metrics summary-period-overview" aria-label="${l('Aktivitas periode','Period activity')}"><div><small>${l('Pemasukan','Income')}</small><strong class="pos">${money(periodIncome)}</strong></div><div><small>${l('Pengeluaran','Expenses')}</small><strong class="neg">${money(periodExpense)}</strong></div></section>
    <div class="summary-layout"><aside class="wallet-stack"><header><h2>${uiLocale()==='en-GB'?'Wallet balances':'Saldo dompet'}</h2><a href="#wallets">${uiText("Kelola →")}</a></header>
    ${wallet(uiText("Semua dompet"), -1)}${names.length ? `<div class="wallet-filter-list" aria-label="${l('Filter dompet','Filter wallets')}">${names.map(wallet).join('')}</div>
    <details class="summary-help"><summary>${ic('info')} ${l('Cara memilih dompet','Wallet filters')} ${ic('chev')}</summary><p>${uiText("Pilih satu atau beberapa dompet untuk menyaring kalender.")}</p></details>` : ''}
    ${healthCard(periodFor('month',month),monthName(month)+' | '+uiText('Semua dompet'))}</aside>
    <div class="calendar-column"><section class="card cash-calendar ${kind}">
    <header><h2>${uiLocale()==='en-GB'?'Daily transaction calendar':'Kalender transaksi harian'}</h2><div class="flow-switch">${['expense', 'income'].map((k, i) => `<button data-kind="${k}" aria-pressed="${kind === k}">${uiText(i ? 'Pemasukan' : 'Pengeluaran')}</button>`).join('')}</div></header>
    <div class="cal-stats"><div class="cal-total"><span>${kind === 'expense' ? l('Total pengeluaran','Total expenses') : l('Total pemasukan','Total income')}</span><b>${money(amount)}</b></div><div><span>${uiText("Rata-rata / hari")}</span><b>${money(Math.round(amount / elapsed))}</b></div>
    <div><span>${uiText("Tertinggi")}${peak && !isHidden() ? ' · ' + uiText("Tgl ") + peakDay : ''}</span><b>${peak ? money(peak) : '-'}</b></div></div>
    <div class="days-grid">${(uiLocale()==='en-GB'?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']).map((d) => `<small>${d}</small>`).join('')}
    ${`<span></span>`.repeat(offset)}${amounts
      .map((n, i) => {
        const d = month + '-' + pad(i + 1);
        const level = n && !isHidden() ? Math.ceil(4 * Math.sqrt(n / peak)) : 0;
        return `<button class="level-${level} ${d === today() ? 'current-day' : ''}" aria-pressed="${day === d}" data-day="${d}" aria-label="${d} ${isHidden() ? '' : n + ' rupiah'}">${i + 1}<b>${n ? (isHidden() ? '••' : compact(n)) : ''}</b></button>`;
      })
      .join(
        '',
      )}</div><div class="calendar-footer">${peak && !isHidden() ? `<span class="calendar-scale" aria-label="${l('Intensitas nominal harian','Daily amount intensity')}"><small>${l('Rendah','Low')}</small>${[1,2,3,4].map(level=>`<i class="level-${level}" aria-hidden="true"></i>`).join('')}<small>${l('Tinggi','High')}</small></span>` : ''}<details class="summary-help"><summary>${ic('info')} ${l('Petunjuk kalender','Calendar guide')} ${ic('chev')}</summary><p>${uiText("Pilih tanggal untuk melihat rincian atau mencatat transaksi.")}</p></details></div></section>
    <section class="card calendar-transactions"><div class="card-head"><h2>${uiText(title)} · ${day ? Number(day.slice(-2)) + ' ' : ''}${monthName(month)}</h2>
    ${day ? `<button class="link" id="clear-day">${uiText("Semua tanggal")}</button>` : ''}</div>
    ${day ? `<button class="btn soft" id="day-add">${uiText("+ Catat tanggal")} ${Number(day.slice(-2))}</button>` : ''}
    <div class="tx-list">${shown.slice(0, limit).map(txRow).join('') || `<p class="muted">${uiText("Belum ada transaksi untuk pilihan ini.")}</p>`}</div>
    ${shown.length > limit ? `<button class="btn soft" id="more-rows">${uiText("Tampilkan lagi")}</button>` : ''}
    </section>
</div></div>`;
  const more = page.querySelector('#more-rows');
  if (more) more.onclick = () => {
    const list = page.querySelector('.tx-list');
    const batch = document.createElement('div');
    batch.innerHTML = shown.slice(limit, limit + 25).map(txRow).join('');
    list.append(...batch.childNodes);
    limit += 25;
    more.hidden = limit >= shown.length;
  };
  const draw = () => {
    const controls = 'button[data-index],button[data-kind],[data-pb]';
    const index = [...page.querySelectorAll(controls)].indexOf(document.activeElement);
    renderSummary(page);
    page.querySelectorAll(controls)[index]?.focus({preventScroll:true});
  };
  page.querySelectorAll('[data-index]').forEach(
    (b) =>
      (b.onclick = () => {
        const w = names[Number(b.dataset.index)];
        if (!w) selected.clear();
        else if (selected.has(w)) selected.delete(w);
        else selected.add(w);
        draw();
      }),
  );
  bar.bind(page, { onSelect(value) {
    month = value;
    day = '';
    draw();
  } });
  page.querySelectorAll('[data-kind]').forEach(
    (b) =>
      (b.onclick = () => {
        kind = b.dataset.kind;
        draw();
      }),
  );
  page.querySelectorAll('[data-day]').forEach(
    (b) =>
      (b.onclick = () => {
        day = day === b.dataset.day ? '' : b.dataset.day;
        draw();
        page.querySelector(day ? '#day-add' : '[data-day="' + b.dataset.day + '"]')?.focus({preventScroll:true});
        page.querySelector('#day-add')?.scrollIntoView({ block: 'nearest' });
      }),
  );
  const add = () =>
    openTxSheet(null, {
      mode: kind,
      wallet: [...selected][0] || names[0] || 'Tunai',
      date: day || (today().startsWith(month) ? today() : month + '-01'),
    });
  page.querySelector('#summary-add').onclick = add;
  if (day) {
    page.querySelector('#day-add').onclick = add;
    page.querySelector('#clear-day').onclick = () => {
      day = '';
      draw();
    };
  }
  bindTxRows(page.querySelector('.tx-list'));
}
