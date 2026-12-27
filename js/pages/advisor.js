import { lang, t } from '../core/i18n.js';
import { latestMonth, monthStats, state } from '../core/state.js';
import { currentUser } from '../services/cloud.js';
import { advisorCard, bindAdvisor } from '../features/advisor.js';

export function renderAdvisor(page) {
  const en = lang === 'en';
  const label = (id, english) => (en ? english : id);
  const amount = (n) => 'Rp' + n.toLocaleString('id-ID');

  if (currentUser()) {
    const month = latestMonth();
    page.innerHTML = advisorCard(month);
    page.querySelector('details').open = true;
    bindAdvisor(page, monthStats(month), month);
    return;
  }

  const income = 6000000;
  const examples = [
    [label('Bulan dengan sisa', 'Monthly surplus'), 4800000],
    [label('Belanja melebihi pemasukan', 'Spending above income'), 6300000],
  ];
  page.innerHTML = `<section class="card advisor-preview">
    <div class="card-head"><h2>${label('Asisten AI Ragad', 'Ragad AI Assistant')}</h2><span class="tag">${label('5 koin gratis', '5 free coins')}</span></div>
    <p class="muted small">${label(
      'Tanya soal anggaran bulanan langsung di Ragad — tanpa perlu membuat atau menempel kode API sendiri. Masuk dengan Google untuk mengklaim 5 koin gratis.',
      'Ask about your monthly budget right inside Ragad — no API keys needed. Sign in with Google to claim 5 free coins.',
    )}</p>
    <label>${label('Contoh kondisi keluarga', 'Sample household scenario')}<select class="input">${examples.map(([name], i) => `<option value="${i}">${name}</option>`).join('')}</select></label>
    <div class="stats"><div class="stat"><span>${t('Pemasukan')}</span><b>${amount(income)}</b></div><div class="stat"><span>${t('Pengeluaran')}</span><b data-spending></b></div></div>
    <p class="insight" role="status"></p>
    <a class="btn primary" href="index.html?start=login">${label('Masuk & klaim 5 koin gratis', 'Sign in & claim 5 free coins')}</a>
    <p class="small muted">${label('Top-up koin tambahan akan dibuka segera setelah peluncuran resmi. Daftar kabar di halaman paket.', 'Coin top-ups open after official launch. Join the waitlist on the plans page.')}</p>
    ${state.items.length ? '' : `<a class="link small" href="#tx">${label('Atau catat transaksi pertama dulu →', 'Or record your first transaction first →')}</a>`}
  </section>`;
  const select = page.querySelector('select');
  const update = () => {
    const spend = examples[Number(select.value)][1];
    page.querySelector('[data-spending]').textContent = amount(spend);
    const gap = amount(Math.abs(income - spend));
    page.querySelector('[role=status]').textContent = spend > income
      ? label(`Pengeluaran melebihi pemasukan sebesar ${gap}. Tinjau pos yang bisa ditunda sebelum belanja berikutnya.`, `Spending exceeds income by ${gap}. Review expenses you could postpone before your next purchase.`)
      : label(`Sisa bulan ini ${gap}. Periksa tagihan yang belum dibayar sebelum membagi sisanya ke target tabungan.`, `This leaves ${gap}. Check unpaid bills before allocating the remainder to savings goals.`);
  };
  select.onchange = update;
  update();
}
