import { allWallets, state } from '../core/state.js';
import { eventCount } from '../services/metrics.js';
import { LIMITS } from '../core/sanitize.js';
import { dailyPlan, formatRupiahInput, normalizePayday, purchaseAmount } from './daily.js';
import { budgetRows, groupRows } from './budget-model.js';
import { money, today, isHidden, toggleHidden } from '../core/format.js';
import { lang, t } from '../core/i18n.js';
import { esc } from '../core/utils.js';

const PRESETS = [25000, 50000, 100000, 150000];

export function mountPurchase(page, month, open) {
  const anchor = page.querySelector('.home-secondary-activity') || page.querySelector('.family-snapshot');
  if (!anchor || month !== today().slice(0, 7)) return;
  const groups = groupRows(month);
  const payday = normalizePayday(state.settings.payday);
  if (!dailyPlan(groups, month, today(), 0, payday)) return;
  const rows = budgetRows(month).filter((r) => !r.saving && !r.reserved && r.amount > 0);
  const label = (id, en) => lang === 'en' ? en : id;

  if (isHidden()) {
    const box = document.createElement('section');
    box.className = 'purchase-plan';
    box.innerHTML = `<div class="plan-reveal"><span>${label('Kalau belanja sekarang?', 'What if I spend now?')}</span><button type="button" class="btn soft sm">${label('Tampilkan nominal untuk simulasi', 'Reveal amounts to preview')}</button></div>`;
    box.querySelector('button').onclick = toggleHidden;
    anchor.after(box);
    return;
  }

  const box = document.createElement('details');
  box.className = 'purchase-plan';
  const cycleNote = payday
    ? label(`hingga gajian tgl ${payday}`, `until payday (day ${payday})`)
    : label('hingga akhir bulan', 'until month end');
  box.innerHTML = `<summary>${label('Kalau belanja sekarang?', 'What if I spend now?')} <span class="plan-sum-hint">${label('Cek dampak ke jatah harian', 'Check daily impact')}</span></summary>
    <form autocomplete="off">
      <label>${label('Pos anggaran', 'Budget item')}
        <select>${rows.map((r, i) => `<option value="${i}">${esc([r.cat, r.sub].filter(Boolean).map((s) => t(s)).join(' / '))}</option>`).join('')}</select>
      </label>
      <label>${label('Rencana belanja (Rp)', 'Planned expense (Rp)')}
        <input inputmode="numeric" enterkeyhint="done" placeholder="50.000" id="plan-amount">
      </label>
      <div class="plan-chips" role="group" aria-label="${label('Nominal cepat', 'Quick amounts')}">
        ${PRESETS.map((v) => `<button type="button" class="plan-chip" data-amt="${v}">${v >= 1000000 ? (v / 1000000) + 'jt' : (v / 1000) + 'rb'}</button>`).join('')}
      </div>
      <output aria-live="polite"></output>
      <small>${label('Simulasi saja. Periksa dompet dan detail sebelum menyimpan.', 'Preview only. Check wallet and details before saving.')}</small>
      <button type="submit" class="btn primary" disabled>${label('Lanjut ke pencatatan', 'Review expense')}</button>
    </form>`;
  anchor.after(box);

  const form = box.querySelector('form');
  const input = form.querySelector('#plan-amount');
  const output = form.querySelector('output');
  const button = form.querySelector('button[type="submit"]');
  let counted = false;

  function decisionBadge(itemLeft, totalLeft, afterDaily) {
    if (itemLeft < 0 || totalLeft < 0) {
      return `<span class="plan-badge danger">${label('Melebihi batas', 'Over budget')}</span>`;
    }
    if (afterDaily < 20000 || totalLeft < 0.15 * groups.filter((g) => !g.saving && !g.reserved && g.amount > 0).reduce((s, g) => s + g.amount, 0)) {
      return `<span class="plan-badge warn">${label('Waspada · makin ketat', 'Tight · watch closely')}</span>`;
    }
    return `<span class="plan-badge ok">${label('Aman sesuai rencana', 'Safe within budget')}</span>`;
  }

  function preview() {
    button.disabled = true;
    const date = today();
    const curPayday = normalizePayday(state.settings.payday);
    const before = dailyPlan(groups, month, date, 0, curPayday);
    if (isHidden() || !before) {
      box.remove();
      return;
    }
    const row = rows[form.querySelector('select').value];
    const amount = purchaseAmount(input.value);
    if (!row || !amount || amount > LIMITS.amount) {
      output.textContent = input.value ? label('Masukkan rupiah bulat, misalnya 50.000.', 'Enter whole rupiah, e.g. 50.000.') : '';
      return;
    }
    const after = dailyPlan(groups, month, date, amount, curPayday);
    const left = row.amount - row.spent - amount;
    const balance = (n, title, over) => `<span>${n < 0 ? over : title} <b class="${n < 0 ? 'neg' : ''}">${money(Math.abs(n))}</b></span>`;
    output.innerHTML = `<div class="plan-out-head">${decisionBadge(left, after.left, after.daily)}</div>
      <span>${label('Patokan per hari', 'Daily guide')} <b>${money(before.daily)} &rarr; ${money(after.daily)}</b></span>
      ${balance(left, label('Sisa pos', 'Item remaining'), label('Pos terlampaui', 'Item over budget'))}
      ${balance(after.left, label('Sisa seluruh anggaran belanja', 'Total spending budget left'), label('Anggaran terlampaui', 'Total over budget'))}
      <small>${label('Dibagi untuk', 'Spread over')} ${after.days} ${label('hari termasuk hari ini', 'days including today')} (${cycleNote})</small>`;
    if (!counted) { eventCount('purchase_previewed'); counted = true; }
    button.disabled = false;
    return { mode: 'expense', amount, category: row.cat, subcategory: row.sub || '' };
  }

  input.addEventListener('input', () => {
    const formatted = formatRupiahInput(input.value);
    if (formatted !== input.value) input.value = formatted;
    preview();
  });
  form.querySelector('select').addEventListener('change', preview);
  form.querySelectorAll('.plan-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      input.value = formatRupiahInput(chip.dataset.amt);
      preview();
      input.focus({ preventScroll: true });
    });
  });
  form.onsubmit = (event) => {
    event.preventDefault();
    const preset = preview();
    if (preset) {
      if (!allWallets().length) preset.wallet = 'Tunai';
      open(null, preset);
    }
  };
}
