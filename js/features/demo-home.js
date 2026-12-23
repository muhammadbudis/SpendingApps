import { state, monthStats, allWallets } from '../core/state.js';
import { today, money, monthName, isHidden, shiftDay } from '../core/format.js';
import { netWorth } from '../pages/assets.js';
import { esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { txRow, bindTxRows } from '../ui/widgets.js';
import { openTxSheet } from '../pages/transaction-form.js';
import { tracking } from './zakat.js';
import { familySnapshot, summary } from './giving.js';
import { walletBalances } from '../core/model.js';
import { days } from './haul.js';

let dismissed = false;
function trend() {
  if (isHidden()) return '';
  const balances = Array.from({ length: 14 }, (_, i) =>
    walletBalances(state.items.filter((t) => t.date <= shiftDay(today(), i - 13))).reduce(
      (n, [, v]) => n + v,
      0,
    ),
  );
  const low = Math.min(...balances),
    range = Math.max(...balances) - low || 1;
  const line = balances.map((v, i) => `${i * 12},${57 - (50 * (v - low)) / range}`).join(' ');
  return `<svg class="balance-trend" viewBox="0 0 156 65" role="img" aria-label="Perubahan saldo dompet selama 14 hari"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#a8e7c2" stop-opacity=".44"/><stop offset="1" stop-color="#a8e7c2" stop-opacity="0"/></linearGradient></defs><polygon points="0,65 ${line} 156,65" fill="url(#fade)"/><polyline points="${line}" stroke="#a8e7c2" stroke-width="2.4" fill="none" stroke-linejoin="round"/></svg>`;
}
export function renderDemoHome(page) {
  const month = today().slice(0, 7),
    m = monthStats(month),
    wealth = netWorth(),
    z = tracking();
  const total = allWallets().reduce((n, [, v]) => n + v, 0);
  const agenda = state.familyData.events.filter((e) => e.date === today());
  const bills = state.familyData.maintenance.filter((e) => !e.completed);
  page.innerHTML = `${dismissed ? '' : `<section class="demo-tip">${ic('spark')}<div><b>Coba catat pemasukan pertamamu</b><p>Lihat perubahan saldo dan posisi harta terhadap nisab. Gunakan angka contoh.</p></div><button class="btn" id="try-income">Coba sekarang</button><button id="skip-tip" aria-label="Tutup panduan">${ic('close')}</button></section>`}
    <div class="demo-columns"><div class="demo-main">
    <section class="demo-wealth"><header><span>Kekayaan bersih keluarga</span><a href="#assets">Lihat aset →</a></header>
    <strong>${money(wealth.total)}</strong><p>Harta ${money(wealth.total + wealth.debt)} · Utang ${money(wealth.debt)}</p>${trend()}</section>
    <section class="card"><header><h2>${monthName(month)}</h2><a href="#summary">Lihat kalender →</a></header>
    <div class="demo-stats">${[
      ['Saldo aktif', total],
      ['Pemasukan', m.income],
      ['Pengeluaran', m.expense],
    ]
      .map(([name, n]) => `<div>${name}<b>${money(n)}</b></div>`)
      .join('')}</div></section>
    ${familySnapshot(month, m)}
    <section class="card demo-haul"><header><h2>${ic('gift')} Zakat & Kebaikan</h2><a href="#zakat">Lihat haul →</a></header>
    <p>${z.due ? (days(today(), z.due) > 0 ? days(today(), z.due) + ' hari menuju haul' : 'Periksa tanggal haul') : z.price ? 'Harta menuju nisab' : 'Lengkapi harga emas'} · Estimasi</p>
    <b>${money(z.wealth)} <small>dari ${money(z.nisab)}</small></b>
    ${isHidden() ? '' : `<progress max="100" value="${Math.min(100, z.pct)}" aria-label="Progres nisab"></progress>`}
    <small>${z.source === 'Manual' ? 'Harga simulasi' : esc(z.source)} · ${esc(z.date || '')} · ${money(z.price, { force: true })}/g</small>
    ${summary()}<small>Estimasi, bukan fatwa. Konsultasikan dengan lembaga zakat resmi.</small></section>
    <section class="card"><header><h2>Transaksi terbaru</h2><a href="#tx">Semua →</a></header><div class="tx-list">${state.items.slice(0, 5).map(txRow).join('')}</div></section></div>
    <aside class="demo-side"><section class="card"><header><h2>Agenda hari ini</h2><a href="#calendar">${ic('calendar')}</a></header>
    ${agenda.map((e) => `<a class="demo-row" href="#calendar"><i>${ic('clock')}</i><span>${esc(e.title)}<small>${esc(e.time)}</small></span></a>`).join('') || 'Belum ada agenda.'}</section>
    <section class="card"><header><h2>Jatuh tempo</h2><a href="#maintenance">Kelola</a></header>
    ${bills.map((e) => `<a href="#maintenance" class="demo-row"><i>${ic('bell')}</i><span>${esc(e.title)}<small>${esc(e.dueDate)}</small></span></a>`).join('') || 'Tidak ada pengingat.'}</section>
    <section class="card"><header><h2>Target tabungan</h2><a href="#goals">Rincian</a></header>
    ${state.goals.map((g) => `<a class="demo-goal" href="#goals">${esc(g.name)}<small>${money(g.saved)} dari ${money(g.target)}</small>${isHidden() ? '' : `<progress aria-label="Progres tabungan" max="${Number(g.target) || 1}" value="${Number(g.saved) || 0}"></progress>`}</a>`).join('')}</section>
    <a class="demo-convert" href="index.html?start=demo"><b>Siap mencatat keuanganmu?</b><small>Data contoh tidak ikut dipindahkan.</small><span>Mulai gratis →</span></a><button id="share-demo" class="btn ghost">Bagikan demo Ragad</button><small id="share-status" role="status"></small></aside></div>`;
  page.querySelector('#share-demo').onclick = async () => {
    const url = new URL('index.html?demo=1', location.href).href;
    const status = page.querySelector('#share-status');
    try {
      if (navigator.share && !['localhost','127.0.0.1'].includes(location.hostname)) {
        await navigator.share({ title: 'Ragad', text: 'Coba atur anggaran keluarga dengan data contoh.', url });
      } else {
        await navigator.clipboard.writeText(url);
        status.textContent = 'Tautan demo disalin. Catatan pribadi tidak disertakan.';
      }
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = 'Salin tautan demo ini: ' + url;
    }
  };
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
