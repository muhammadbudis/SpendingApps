import { lang, t as tr } from '../core/i18n.js';
import { money } from '../core/format.js';
import { isExpense } from '../core/state.js';

export function allocation(items, {explain=false}={}) {
  const totals = new Map([['Kebutuhan', 0], ['Keinginan', 0], ['Tabungan', 0]]);
  for (const item of items) {
    const key = item.category;
    if (!totals.has(key)) continue;
    if (key === 'Tabungan' ? item.type === 'transfer' : isExpense(item)) {
      totals.set(key, totals.get(key) + item.amount);
    }
  }
  const total = [...totals.values()].reduce((a, b) => a + b, 0);
  const share = value => total ? 100 * value / total : 0;
  return `<section class="allocation card">
    <h2>${tr('Alokasi tiga kategori')}</h2>
    ${explain?`<p class="allocation-basis muted small">${lang==='en'?'Percentages use Needs and Wants expenses plus Savings transfers. Other categories and transaction types are excluded.':'Persentase dihitung dari pengeluaran Kebutuhan dan Keinginan ditambah transfer Tabungan. Kategori dan jenis transaksi lain tidak dihitung.'}</p>`:''}
    <div class="allocation-track" aria-hidden="true">${[...totals].map(([key, value]) =>
      `<i data-g="${key}" style="width:${share(value)}%"></i>`).join('')}</div>
    <dl>${[...totals].map(([key, value]) => `<div data-g="${key}">
      <dt>${tr(key)}</dt><dd>${money(value)}</dd><dd>${total ? Math.round(share(value)) + '%' : '—'}</dd>
    </div>`).join('')}</dl>
  </section>`;
}
