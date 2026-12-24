import { t as tr } from '../core/i18n.js';
import { monthName, shiftMonth, today } from '../core/format.js';
import { $, esc } from '../core/utils.js';
import { ic } from './icons.js';

// Monthly labels always use the full localised month and year. Only ranges supply a label.
export function periodBar({ id, month, label, canPrev = true, canNext = true, arrows = true,
  options, allMonths = false, custom = false }) {
  const current = today().slice(0, 7);
  const selected = month || (label ? 'range' : '');
  const title = month ? monthName(month) : label || tr('Semua bulan');
  const choices = options || monthOptions(shiftMonth(month, -12), shiftMonth(month, 12));
  const html = `<div class="pbar" id="${id}"><div class="month-step">
    ${arrows ? `<button type="button" class="icon-btn" data-pb="prev" aria-label="${tr('Bulan sebelumnya')}" ${canPrev ? '' : 'disabled'}>${ic('left')}</button>` : ''}
    <label class="pb-mid"><span class="pb-label">${esc(title)}</span>${ic('chev')}
      <select data-pb="select" aria-label="${tr('Pilih bulan')}">
        ${selected === 'range' ? `<option value="range" disabled selected>${esc(title)}</option>` : ''}
        ${allMonths ? `<option value="">${tr('Semua bulan')}</option>` : ''}
        ${custom ? `<option value="custom">${tr('Pilih periode')}…</option>` : ''}
        ${choices.map(m => `<option value="${esc(m)}" ${m === selected ? 'selected' : ''}>${monthName(m)}</option>`).join('')}
      </select>
    </label>
    ${arrows ? `<button type="button" class="icon-btn" data-pb="next" aria-label="${tr('Bulan berikutnya')}" ${canNext ? '' : 'disabled'}>${ic('right')}</button>` : ''}
  </div><button type="button" class="btn soft pb-now" data-pb="now" aria-pressed="${month === current}">${tr('Bulan ini')}</button></div>`;
  const bind = (root, h) => {
    const bar = $('#' + id, root);
    if (!bar) return;
    bar.querySelector('[data-pb="now"]').onclick = () => h.onSelect(today().slice(0, 7));
    for (const [key, delta, action] of [['prev', -1, h.onPrev], ['next', 1, h.onNext]]) {
      const button = bar.querySelector('[data-pb="' + key + '"]');
      if (button) button.onclick = action || (() => h.onSelect(shiftMonth(month, delta)));
    }
    bar.querySelector('select').onchange = ({target}) => {
      if (target.value !== 'custom') return h.onSelect(target.value);
      target.value = selected;
      h.onPick();
    };
  };
  return { html, bind };
}

export function monthOptions(first, last) {
  const out = [];
  for (let m = last; m >= first; m = shiftMonth(m, -1)) out.push(m);
  return out;
}
