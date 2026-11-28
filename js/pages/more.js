// "Lainnya" page (mobile menu list).
import { t as tr } from '../core/i18n.js';
import { money } from '../core/format.js';
import { allWallets, state } from '../core/state.js';
import { $, VERSION } from '../core/utils.js';
import { accountCard, bindAccount } from '../features/account.js';
import { alertMonth, overBudgetCount } from '../features/budget-alerts.js';
import { hasBudget, monthBudget } from '../features/budget-model.js';
import { netWorth } from './assets.js';
import { ic } from '../ui/icons.js';

// ---------- more ----------
export function renderMore(page) {
  const mi = (href, icon, label, small) => `<a href="#${href}"><span class="mi">${ic(icon)}</span><span class="txt">${tr(label)}<small>${small}</small></span><span class="chev">${ic('right')}</span></a>`;
  const w = allWallets();
  page.innerHTML = `
    <div class="menu">
      ${mi('assets', 'wallet', 'Aset', tr('Kekayaan bersih {x}', { x: money(netWorth().total) }))}
      ${mi('budgets', 'target', 'Anggaran', overBudgetCount() ? `<span class="neg">${tr('{n} anggaran lewat batas', { n: overBudgetCount() })}</span>` : (hasBudget(alertMonth()) ? tr('{n} pos anggaran bulan ini', { n: Object.keys(monthBudget(alertMonth())).length }) : `<span class="neg">${tr('Anggaran bulan ini belum dibuat')}</span>`))}
      ${mi('goals', 'flag', 'Target Tabungan', tr('{n} target', { n: state.goals.length }))}
      ${mi('categories', 'grid', 'Kelola kategori', tr('Tambah, ubah, sembunyikan, hapus'))}
      ${mi('data', 'data', 'Impor & Ekspor', tr('Excel, CSV, backup'))}
      ${mi('settings', 'settings', 'Pengaturan', tr('Bahasa, tema, privasi'))}
    </div>
    ${accountCard()}
    <p class="muted small" style="text-align:center">${tr('Catatan Belanja')} v${VERSION}</p>`;
  bindAccount(page);
}
