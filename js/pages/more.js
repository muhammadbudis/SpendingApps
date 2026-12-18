// "Lainnya" page (mobile menu list).
import { t as tr } from '../core/i18n.js';
import { money } from '../core/format.js';
import { state } from '../core/state.js';
import { $, VERSION, APP_NAME } from '../core/utils.js';
import { accountCard, bindAccount } from '../features/account.js';
import { alertMonth, overBudgetCount } from '../features/budget-alerts.js';
import { hasBudget, monthBudget } from '../features/budget-model.js';
import { netWorth } from './assets.js';
import { ic } from '../ui/icons.js';
import { bindSortSelect, currentSortOrder, sortSelectMarkup } from '../ui/sort-menu.js';
import { render } from '../ui/shell.js';

// ---------- more ----------
export function renderMore(page) {
  const items = [
    ['advisor', 'spark', 'Saran AI', 'Premium'],
    ['assets', 'wallet', 'Aset', tr('Kekayaan bersih {x}', { x: money(netWorth().total) })],
    ['automation', 'clock', 'Otomasi', 'Premium'],
    ['budgets', 'target', 'Anggaran', overBudgetCount() ? `<span class="neg">${tr('{n} anggaran lewat batas', { n: overBudgetCount() })}</span>` : (hasBudget(alertMonth()) ? tr('{n} pos anggaran bulan ini', { n: Object.keys(monthBudget(alertMonth())).length }) : `<span class="neg">${tr('Anggaran bulan ini belum dibuat')}</span>`)],
    ['goals', 'flag', 'Target Tabungan', tr('{n} target', { n: state.goals.length })],
    ['categories', 'grid', 'Kelola kategori', tr('Tambah, ubah, sembunyikan, hapus')],
    ['zakat', 'gift', 'Zakat & Kebaikan', tr('Hitung zakat maal dan fitrah, lalu catat infaq atau sedekah melalui transaksi biasa.')],
    ['family', 'home', 'Family Hub', tr('Kalender, agenda, perawatan rumah, jurnal, dan tautan penting.')],
    ['data', 'data', 'Impor & Ekspor', tr('Excel, CSV, backup')],
    ['settings', 'settings', 'Pengaturan', tr('Bahasa, tema, privasi')],
  ];
  const sections = [
    ['Keuangan', ['budgets','automation','assets','goals','advisor']],
    ['Keluarga', ['family','zakat']],
    ['Pengaturan', ['categories','data','settings']]
  ];
  const menuSorts = [['default', 'Bawaan'], ['name-asc', 'Nama A–Z']];
  if (currentSortOrder('moreMenu', menuSorts, 'default') === 'name-asc') items.sort((a, b) => tr(a[2]).localeCompare(tr(b[2]), 'id'));
  const mi = ([href, icon, label, small]) => `<a href="#${href}"><span class="mi">${ic(icon)}</span><span class="txt">${tr(label)}<small>${small}</small></span><span class="chev">${ic('right')}</span></a>`;
  page.innerHTML = `
    ${sortSelectMarkup('more-sort', 'moreMenu', menuSorts, 'default')}
    ${sections.map(([title, keys]) => {
      const links = currentSortOrder('moreMenu', menuSorts, 'default') === 'default'
        ? keys.map(key => items.find(item => item[0] === key))
        : items.filter(item => keys.includes(item[0]));
      return `<section><h2 class="section-title">${tr(title)}</h2><div class="menu">${links.map(mi).join('')}</div></section>`;
    }).join('')}
    ${accountCard()}
    <p class="muted small" style="text-align:center">${APP_NAME} v${VERSION}</p>`;
  bindSortSelect(page, 'more-sort', 'moreMenu', () => render());
  bindAccount(page);
}
