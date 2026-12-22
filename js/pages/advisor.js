import { lang, t } from '../core/i18n.js';
import { latestMonth, monthStats, state } from '../core/state.js';
import { hasAdvisor, premiumLink } from '../config/edition.js';
import { advisorCard, bindAdvisor } from '../features/advisor.js';

export function renderAdvisor(page) {
  if (hasAdvisor && state.items.length) {
    const month = latestMonth();
    page.innerHTML = advisorCard(month);
    page.querySelector('details').open = true;
    bindAdvisor(page, monthStats(month));
    return;
  }
  const en = lang === 'en';
  const label = (id, english) => en ? english : id;
  const amount = n => 'Rp' + n.toLocaleString('id-ID');
  const income = 6000000;
  const examples = [
    [label('Bulan dengan sisa', 'Monthly surplus'), 4800000],
    [label('Belanja melebihi pemasukan', 'Spending above income'), 6300000],
  ];
  page.innerHTML = `<section class="card advisor-preview">
    <div class="card-head"><h2>${label('Coba ringkasan bulanan', 'Explore a monthly summary')}</h2><span class="tag">Premium</span></div>
    <p class="muted small">${label('Simulasi dengan data contoh. Pilih kondisi untuk melihat contoh saran.', 'Sample data and illustrative suggestions. Choose a scenario to explore.')}</p>
    <label>${label('Kondisi keluarga', 'Household scenario')}<select class="input">${examples.map(([name], i) => `<option value="${i}">${name}</option>`).join('')}</select></label>
    <div class="stats"><div class="stat"><span>${t('Pemasukan')}</span><b>${amount(income)}</b></div><div class="stat"><span>${t('Pengeluaran')}</span><b data-spending></b></div></div>
    <p class="insight" role="status"></p>
    ${hasAdvisor ? `<a class="btn soft" href="#tx">${label('Catat transaksi pertama untuk memakai AI', 'Record your first transaction to use AI')}</a>` : `<a class="btn primary" href="${premiumLink()}">${label('Lihat Premium · Rp59.000 sekali bayar', 'Explore Premium · Rp59,000 one-time')}</a>`}
    <p class="small muted">${label('Saran personal di Premium memakai kunci API Anthropic Anda. Biaya API terpisah.', 'Personal suggestions in Premium use your Anthropic API key. API fees are separate.')}</p></section>`;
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
