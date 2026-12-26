import { allWallets } from '../core/state.js';
import { eventCount } from '../services/metrics.js';
import { LIMITS } from '../core/sanitize.js';
import { dailyPlan, purchaseAmount } from './daily.js';
import { budgetRows, groupRows } from './budget-model.js';
import { money, today, isHidden } from '../core/format.js';
import { lang, t } from '../core/i18n.js';
import { esc } from '../core/utils.js';

export function mountPurchase(page, month, open) {
  const anchor = page.querySelector('.family-snapshot');
  if (!anchor || isHidden() || month !== today().slice(0, 7)) return;
  const groups = groupRows(month);
  if (!dailyPlan(groups, month, today())) return;
  const rows = budgetRows(month).filter(r => !r.saving && r.amount > 0);
  const label = (id, en) => lang === 'en' ? en : id;
  const box = document.createElement('details');
  box.className = 'purchase-plan';
  box.innerHTML = `<summary>${label('Kalau belanja sekarang?', 'What if I spend now?')}</summary>
    <form autocomplete="off">
      <label>${label('Pos anggaran','Budget item')}
        <select>${rows.map((r,i) => `<option value="${i}">${esc([r.cat, r.sub].filter(Boolean).map(s => t(s)).join(' / '))}</option>`).join('')}</select>
      </label>
      <label>${label('Rencana belanja (Rp)','Planned expense (Rp)')}
        <input inputmode="numeric" placeholder="50000" id="plan-amount">
      </label>
      <output aria-live="polite"></output>
      <small>${label('Simulasi saja. Periksa dompet dan detail sebelum menyimpan.', 'Preview only. Check wallet and details before saving.')}</small>
      <button class="btn" disabled>${label('Lanjut ke pencatatan','Review expense')}</button>
    </form>`;
  anchor.after(box);
  const form = box.querySelector('form');
  const input = form.querySelector('input');
  const output = form.querySelector('output');
  const button = form.querySelector('button');
  let counted = false;
  function preview() {
    button.disabled = true;
    const date = today();
    const before = dailyPlan(groups, month, date);
    if (isHidden() || !before) {
      box.remove();
      return;
    }
    const row = rows[form.querySelector('select').value];
    const amount = purchaseAmount(input.value);
    if (!row || !amount || amount > LIMITS.amount) {
      output.textContent = input.value ? label('Masukkan rupiah bulat, misalnya 50000.', 'Enter whole rupiah, e.g. 50000.') : '';
      return;
    }
    const after = dailyPlan(groups, month, date, amount);
    const left = row.amount - row.spent - amount;
    const balance = (n, title, over) => `<span>${n < 0 ? over : title} <b class="${n < 0 ? 'neg' : ''}">${money(Math.abs(n))}</b></span>`;
    output.innerHTML = `<span>${label('Patokan per hari','Daily guide')} <b>${money(before.daily)} &rarr; ${money(after.daily)}</b></span>
      ${balance(left, label('Sisa pos','Item remaining'), label('Pos terlampaui','Item over budget'))}
      ${balance(after.left, label('Sisa seluruh anggaran belanja','Total spending budget left'), label('Anggaran terlampaui','Total over budget'))}
      <small>${label('Dibagi untuk','Spread over')} ${after.days} ${label('hari termasuk hari ini','days including today')}</small>`;
    if (!counted) { eventCount('purchase_previewed'); counted = true; }
    button.disabled = false;
    return { mode:'expense', amount, category:row.cat, subcategory:row.sub || '' };
  }
  form.oninput = preview;
  form.onsubmit = event => {
    event.preventDefault();
    const preset = preview();
    if (preset) {
      if (!allWallets().length) preset.wallet = 'Tunai';
      open(null, preset);
    }
  };
}
