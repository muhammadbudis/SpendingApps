// One month / period selector used by Transaksi, Laporan and Anggaran, so all three look and work the same:
//   [ ‹ ]  [ 📅 November 2026  BULAN INI  ▾ ]  [ › ]
// The middle either opens a <select> of months (options) or calls onPick (Laporan's period sheet).
import { t as tr } from '../core/i18n.js';
import { monthName, shiftMonth, today } from '../core/format.js';
import { $, esc } from '../core/utils.js';
import { ic } from './icons.js';

/**
 * opts: { id, label, month (YYYY-MM or ''), canPrev, canNext, arrows (default true),
 *         options: [[value, label]] for a month select, or onPick() for a custom picker }
 * returns { html, bind(root, { onPrev, onNext, onSelect, onPick }) }
 */
export function periodBar(opts) {
  const { id, label, month, canPrev = true, canNext = true, arrows = true, options } = opts;
  const isNow = month && month === today().slice(0, 7);
  const mid = `${ic('calendar')}<span class="pb-label">${esc(label)}</span>${isNow ? `<span class="tag small">${tr('Bulan ini')}</span>` : ''}${ic('chev')}`;
  const html = `<div class="pbar" id="${id}">
    ${arrows ? `<button class="icon-btn" data-pb="prev" aria-label="${tr('Bulan sebelumnya')}" ${canPrev ? '' : 'disabled'}>${ic('left')}</button>` : ''}
    ${options
      ? `<label class="pb-mid">${mid}<select data-pb="select" aria-label="${tr('Pilih bulan')}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === month ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`
      : `<button class="pb-mid" data-pb="pick">${mid}</button>`}
    ${arrows ? `<button class="icon-btn" data-pb="next" aria-label="${tr('Bulan berikutnya')}" ${canNext ? '' : 'disabled'}>${ic('right')}</button>` : ''}
  </div>`;
  const bind = (root, h) => {
    const bar = $('#' + id, root);
    if (!bar) return;
    bar.querySelector('[data-pb="prev"]')?.addEventListener('click', h.onPrev);
    bar.querySelector('[data-pb="next"]')?.addEventListener('click', h.onNext);
    bar.querySelector('[data-pb="select"]')?.addEventListener('change', (e) => h.onSelect(e.target.value));
    bar.querySelector('[data-pb="pick"]')?.addEventListener('click', h.onPick);
  };
  return { html, bind };
}
// list of months for a select, newest first, from `last` back to `first`
export function monthOptions(first, last) {
  const out = [];
  for (let m = last; m >= first; m = shiftMonth(m, -1)) out.push([m, monthName(m)]);
  return out;
}
