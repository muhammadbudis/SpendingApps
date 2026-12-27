import { state } from '../core/state.js';
import { safeKey, LIMITS } from '../core/sanitize.js';
import { workspaceKey, insertFirstBudget } from '../core/db.js';
import { today, money, isHidden, toggleHidden } from '../core/format.js';
import { lang, t } from '../core/i18n.js';
import { esc } from '../core/utils.js';
import { saveMeta } from '../services/cloud.js';
import { eventCount } from '../services/metrics.js';
import { render } from '../ui/shell.js';
import { catGroups, catSubs } from './categories.js';
import { groupSummary, hasBudget } from './budget-model.js';
import { dailyPlan, formatRupiahInput, normalizePayday, purchaseAmount } from './daily.js';
import { isGivingGroup } from './payday-plan.js';

const PRESETS = [300000, 500000, 1000000, 2000000];

export function firstBudget(page, month) {
  const anchor = page.querySelector('.family-snapshot');
  if (!anchor || hasBudget(month)) return;
  const l = (id, en) => lang === 'en' ? en : id;
  const box = document.createElement('section');
  box.className = 'purchase-plan starter';
  anchor.before(box);
  if (isHidden()) {
    box.innerHTML = `<button type="button" class="btn soft">${l('Tampilkan nominal untuk membuat anggaran', 'Reveal amounts to set a budget')}</button>`;
    box.querySelector('button').onclick = toggleHidden;
    return;
  }
  const options = catGroups('expense').filter(g=>!isGivingGroup(g.name)).flatMap(({ name }) => {
    const subs = catSubs(name);
    return (subs.length ? subs : ['']).map((sub) => ({
      name, sub, key: sub ? name + '::' + sub : name,
    }));
  }).filter((o) => safeKey(o.key) && !o.name.includes('::') && !o.sub.includes('::'));
  if (!options.length) { box.remove(); return; }
  const space = workspaceKey();
  box.innerHTML = `<h2>${l('Berapa jatah belanja per hari?', 'How much can I spend per day?')}</h2>
    <form autocomplete="off">
      <label>${l('Pos pertama', 'First budget item')}<select>${options.map((o, i) =>
        `<option value="${i}">${esc([o.name, o.sub].filter(Boolean).map((s) => t(s)).join(' / '))}</option>`).join('')}</select></label>
      <label>${l('Alokasi bulan ini (Rp)', 'Monthly allocation (Rp)')}<input id="first-limit" inputmode="numeric" enterkeyhint="done" placeholder="450.000"></label>
      <div class="plan-chips" role="group" aria-label="${l('Pilihan cepat', 'Quick amounts')}">
        ${PRESETS.map((v) => `<button type="button" class="plan-chip" data-amt="${v}">${v >= 1000000 ? (v / 1000000) + 'jt' : (v / 1000) + 'rb'}</button>`).join('')}
      </div>
      <small>${l('Ini batas belanja, bukan saldo. Semua pengeluaran di kategori yang dipilih ikut dihitung.', 'This is a spending limit, not a balance. All spending in the selected category counts.')}</small>
      <output aria-live="polite"></output>
      <button type="submit" class="btn primary" disabled>${l('Simpan dan coba simulasi', 'Save and preview spending')}</button>
    </form>`;
  const form = box.querySelector('form');
  const [select, input, output, button] = ['select', 'input', 'output', 'button[type="submit"]'].map((s) => form.querySelector(s));
  let saving = false;
  function preview() {
    button.disabled = true;
    const choice = options[select.value];
    const amount = purchaseAmount(input.value);
    if (!choice || !amount || amount > LIMITS.amount || isHidden() || month !== today().slice(0, 7)) {
      output.textContent = input.value ? l('Periksa nominal dan bulan anggaran.', 'Check the amount and budget month.') : '';
      return;
    }
    const { spent } = groupSummary(month, choice.name);
    const payday = normalizePayday(state.settings.payday);
    const { daily, days, left } = dailyPlan([{ amount, spent }], month, today(), 0, payday);
    const cycle = payday ? l(`siklus tgl ${payday}`, `payday ${payday}`) : l('akhir bulan', 'month end');
    output.innerHTML = `<b>${money(daily)} / ${l('hari', 'day')}</b><span>${days} ${l('hari termasuk hari ini', 'days including today')} (${cycle})</span>
      <span>${left < 0 ? l('Terlampaui', 'Over') : l('Sisa', 'Left')} ${money(Math.abs(left))}</span>`;
    button.disabled = saving;
    return { [choice.key]: amount };
  }
  input.addEventListener('input', () => {
    const formatted = formatRupiahInput(input.value);
    if (formatted !== input.value) input.value = formatted;
    preview();
  });
  select.addEventListener('change', preview);
  form.querySelectorAll('.plan-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      input.value = formatRupiahInput(chip.dataset.amt);
      preview();
      input.focus({ preventScroll: true });
    });
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (saving || space !== workspaceKey() || hasBudget(month)) return;
    const entry = preview();
    if (!entry) return;
    saving = button.disabled = true;
    try {
      const budgets = await insertFirstBudget(month, entry);
      if (space !== workspaceKey()) return;
      state.mbudgets = budgets;
      saveMeta();
      eventCount('starter_budget_saved');
      render();
      const plan = page.querySelector('details.purchase-plan');
      if (plan) { plan.open = true; plan.querySelector('input')?.focus(); }
    } catch {
      output.textContent = l('Periksa penyimpanan atau muat ulang untuk melihat anggaran terbaru.', 'Check storage or reload to see the latest budget.');
      saving = button.disabled = false;
    }
  };
}
