// Month navigation and report periods (this month, YTD, ...).
import { t as tr, locale } from './i18n.js';
import { daysInMonth, monthName, shiftDay, shiftMonth, today } from './format.js';
import { isExpense, isIncome, latestMonth, months, state, sum } from './state.js';
import { $ } from './utils.js';
import { ic } from '../ui/icons.js';

// ---------- reports ----------
export function monthNav(onChange) {
  const ms = months();
  const m = state.month;
  const html = `<div class="month-nav"><button class="icon-btn" id="mprev" aria-label="${tr('Bulan sebelumnya')}" ${ms.indexOf(m) >= ms.length - 1 ? 'disabled' : ''}>${ic('left')}</button>
    <b>${monthName(m)}</b><button class="icon-btn" id="mnext" aria-label="${tr('Bulan berikutnya')}" ${ms.indexOf(m) <= 0 ? 'disabled' : ''}>${ic('right')}</button></div>`;
  const bind = (root) => {
    $('#mprev', root).onclick = () => { const i = ms.indexOf(state.month); if (ms[i + 1]) { state.month = ms[i + 1]; onChange(); } };
    $('#mnext', root).onclick = () => { const i = ms.indexOf(state.month); if (i > 0) { state.month = ms[i - 1]; onChange(); } };
  };
  return { html, bind };
}
export function ensureMonth() {
  const ms = months();
  if (!ms.includes(state.month)) state.month = ms[0] || today().slice(0, 7);
}

// ---------- periods ----------
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export function monthEnd(ym) { return `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}`; }
export function periodFor(preset, arg) {
  const td = today();
  const cur = td.slice(0, 7);
  const first = state.items.at(-1)?.date || td;
  let from, to;
  switch (preset) {
    case 'month': { const ym = arg || latestMonth(); from = `${ym}-01`; to = monthEnd(ym); break; }
    case 'lastmonth': { const ym = shiftMonth(cur, -1); from = `${ym}-01`; to = monthEnd(ym); break; }
    case '3m': from = `${shiftMonth(cur, -2)}-01`; to = td; break;
    case 'ytd': from = `${td.slice(0, 4)}-01-01`; to = td; break;
    case '12m': from = `${shiftMonth(cur, -11)}-01`; to = td; break;
    case 'all': from = first; to = td; break;
    default: from = arg?.from || first; to = arg?.to || td;
  }
  if (from > to) [from, to] = [to, from];
  return { preset, from, to, month: preset === 'month' ? from.slice(0, 7) : '' };
}
export function periodLabel(p) {
  if (p.preset === 'month') return monthName(p.month);
  const sameYear = p.from.slice(0, 4) === p.to.slice(0, 4);
  const f = (d, y) => new Date(d + 'T00:00:00').toLocaleDateString(locale(), { day: '2-digit', month: 'short', ...(y ? { year: 'numeric' } : {}) });
  return `${f(p.from, !sameYear)} – ${f(p.to, true)}`;
}
export const inPeriod = (p) => state.items.filter((t) => t.date >= p.from && t.date <= p.to);
export function periodStats(p) {
  const items = inPeriod(p);
  const income = sum(items.filter(isIncome));
  const expense = sum(items.filter(isExpense));
  const saved = sum(items.filter((t) => t.type === 'transfer' && t.category === 'Tabungan'));
  return { items, income, expense, saved, net: income - expense, ratio: income ? saved / income : 0 };
}
export function previousPeriod(p) {
  if (p.preset === 'month') return periodFor('month', shiftMonth(p.month, -1));
  const days = Math.round((new Date(p.to) - new Date(p.from)) / 86400000) + 1;
  return { preset: 'custom', from: shiftDay(p.from, -days), to: shiftDay(p.from, -1) };
}
export function monthsIn(p) {
  const out = [];
  for (let m = p.from.slice(0, 7); m <= p.to.slice(0, 7); m = shiftMonth(m, 1)) out.push(m);
  return out;
}
