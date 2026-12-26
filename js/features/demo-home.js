import { mountPurchase } from './purchase.js';
import { t as uiText } from "../core/i18n.js";
import { state, monthStats, allWallets } from '../core/state.js';
import { today, money, monthName, isHidden } from '../core/format.js';
import { netWorth } from '../pages/assets.js';
import { esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { balanceTrend, txRow, bindTxRows } from '../ui/widgets.js';
import { openTxSheet } from '../pages/transaction-form.js';
import { tracking } from './zakat.js';
import { familySnapshot, summary } from './giving.js';
import { days } from './haul.js';

let dismissed = false;
export function renderDemoHome(page) {
  const month = today().slice(0, 7),
    m = monthStats(month),
    wealth = netWorth(),
    z = tracking();
  const total = allWallets().reduce((n, [, v]) => n + v, 0);
  const agenda = state.familyData.events.filter((e) => e.date === today());
  const bills = state.familyData.maintenance.filter((e) => !e.completed);
  page.innerHTML = `${dismissed ? '' : `<section class="demo-tip">${ic('spark')}<div><b>${uiText("Coba catat pemasukan pertamamu")}</b><p>${uiText("Lihat perubahan saldo dan posisi harta terhadap nisab. Gunakan angka contoh.")}</p></div><button class="btn" id="try-income">${uiText("Coba sekarang")}</button><button id="skip-tip" aria-label="${uiText("Tutup panduan")}">${ic('close')}</button></section>`}
    <div class="demo-columns"><div class="demo-main">
    <section class="demo-wealth"><header><span>${uiText("Kekayaan bersih keluarga")}</span><a href="#assets">${uiText("Lihat aset →")}</a></header>
    <strong>${money(wealth.total)}</strong><p>${uiText("Harta")} ${money(wealth.total + wealth.debt)} ${uiText("· Utang")} ${money(wealth.debt)}</p>${balanceTrend()}</section>
    <section class="card"><header><h2>${monthName(month)}</h2><a href="#summary">${uiText("Lihat kalender →")}</a></header>
    <div class="demo-stats">${[
      [uiText("Saldo aktif"), total],
      ['Pemasukan', m.income],
      ['Pengeluaran', m.expense],
    ]
      .map(([name, n]) => `<div>${uiText(name)}<b>${money(n)}</b></div>`)
      .join('')}</div></section>
    ${familySnapshot(month, m)}
    <section class="card demo-haul"><header><h2>${ic('gift')} ${uiText("Zakat & Kebaikan")}</h2><a href="#zakat">${uiText("Lihat haul →")}</a></header>
    <p>${z.due ? (days(today(), z.due) > 0 ? days(today(), z.due) + uiText(" hari menuju haul") : uiText("Periksa tanggal haul")) : z.price ? uiText("Harta menuju nisab") : uiText("Lengkapi harga emas")} ${uiText("· Estimasi")}</p>
    <b>${money(z.wealth)} <small>${uiText("dari")} ${money(z.nisab)}</small></b>
    ${isHidden() ? '' : `<progress max="100" value="${Math.min(100, z.pct)}" aria-label="${uiText("Progres nisab")}"></progress>`}
    <small>${z.source === 'Manual' ? uiText("Harga simulasi") : esc(z.source)} · ${esc(z.date || '')} · ${money(z.price, { force: true })}/g</small>
    ${summary()}<small>${uiText("Estimasi, bukan fatwa. Konsultasikan dengan lembaga zakat resmi.")}</small></section>
    <section class="card"><header><h2>${uiText("Transaksi terbaru")}</h2><a href="#tx">${uiText("Semua →")}</a></header><div class="tx-list">${state.items.slice(0, 5).map(txRow).join('')}</div></section></div>
    <aside class="demo-side"><section class="card"><header><h2>${uiText("Agenda hari ini")}</h2><a href="#calendar">${ic('calendar')}</a></header>
    ${agenda.map((e) => `<a class="demo-row" href="#calendar"><i>${ic('clock')}</i><span>${esc(e.title)}<small>${esc(e.time)}</small></span></a>`).join('') || 'Belum ada agenda.'}</section>
    <section class="card"><header><h2>${uiText("Jatuh tempo")}</h2><a href="#maintenance">${uiText("Kelola")}</a></header>
    ${bills.map((e) => `<a href="#maintenance" class="demo-row"><i>${ic('bell')}</i><span>${esc(e.title)}<small>${esc(e.dueDate)}</small></span></a>`).join('') || 'Tidak ada pengingat.'}</section>
    <section class="card"><header><h2>${uiText("Target tabungan")}</h2><a href="#goals">${uiText("Rincian")}</a></header>
    ${state.goals.map((g) => `<a class="demo-goal" href="#goals">${esc(g.name)}<small>${money(g.saved)} ${uiText("dari")} ${money(g.target)}</small>${isHidden() ? '' : `<progress aria-label="${uiText("Progres tabungan")}" max="${Number(g.target) || 1}" value="${Number(g.saved) || 0}"></progress>`}</a>`).join('')}</section>
    <a class="demo-convert" href="index.html?start=demo"><b>${uiText("Siap mencatat keuanganmu?")}</b><small>${uiText("Data contoh tidak ikut dipindahkan.")}</small><span>${uiText("Mulai gratis →")}</span></a><button id="share-demo" class="btn ghost">${uiText("Bagikan demo Ragad")}</button><small id="share-status" role="status"></small></aside></div>`;
  page.querySelector('#share-demo').onclick = async () => {
    const url = new URL('index.html?demo=1', location.href).href;
    const status = page.querySelector('#share-status');
    try {
      if (navigator.share && !['localhost','127.0.0.1'].includes(location.hostname)) {
        await navigator.share({ title: 'Ragad', text: uiText("Coba atur anggaran keluarga dengan data contoh."), url });
      } else {
        await navigator.clipboard.writeText(url);
        status.textContent = uiText("Tautan demo disalin. Catatan pribadi tidak disertakan.");
      }
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = uiText("Salin tautan demo ini: ") + url;
    }
  };
  mountPurchase(page, month, openTxSheet);
  const tip = page.querySelector('#try-income');
  if (tip) {
    tip.onclick = () => {
      dismissed = true;
      openTxSheet(null, {
        mode: 'income',
        wallet: 'Bank utama',
        category: 'Pemasukan',
        subcategory: 'Gaji',
        amount: 3500000,
      });
    };
    page.querySelector('#skip-tip').onclick = () => {
      dismissed = true;
      renderDemoHome(page);
    };
  }
  bindTxRows(page.querySelector('.tx-list'));
}
