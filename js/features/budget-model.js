// Monthly budget numbers: rows per sub category, group totals, budget row HTML.
import { t as tr } from '../core/i18n.js';
import { main } from '../app.js';
import { colorOf, initials, money } from '../core/format.js';
import { inMonth, isExpense, state, sum } from '../core/state.js';
import { $, esc } from '../core/utils.js';
import { catOf, groupTypeGuess } from './categories.js';

// ---------- budget model ----------
// budgets are set per month: state.mbudgets['YYYY-MM'] = { 'Kebutuhan::Listrik': 500000, ... }
export const BGROUPS_OLD = [['Kebutuhan', 'expense', 'Kebutuhan pokok: makan, tagihan, transportasi'], ['Keinginan', 'expense', 'Gaya hidup: hiburan, makan di luar, belanja'], ['Tabungan', 'transfer', 'Target menabung bulan ini']];
export const groupType = (g) => catOf(g)?.type || groupTypeGuess(g);
export const isSavingGroup = (g) => groupType(g) === 'transfer';
export const monthBudget = (ym) => state.mbudgets[ym] || {};
export const hasBudget = (ym) => Object.keys(monthBudget(ym)).length > 0;
export function groupItems(items, cat) {
  return isSavingGroup(cat)
    ? items.filter((t) => t.type === 'transfer' && t.category === cat)
    : items.filter((t) => isExpense(t) && t.category === cat);
}
export function budgetRows(ym, limit) {
  const items = inMonth(ym);
  const rows = Object.entries(monthBudget(ym)).map(([key, amount]) => {
    const [cat, sub] = key.split('::');
    const spent = sum(groupItems(items, cat).filter((t) => !sub || t.subcategory === sub));
    return { key, cat, sub, amount, spent, pct: amount ? spent / amount : 0, saving: isSavingGroup(cat) };
  }).sort((a, b) => (a.saving - b.saving) || (b.pct - a.pct));
  return limit ? rows.slice(0, limit) : rows;
}
// whole-group totals (Kebutuhan / Keinginan), used for alerts
export function groupRows(ym) {
  const rows = budgetRows(ym).filter((b) => !b.saving);
  const items = inMonth(ym);
  return [...new Set(rows.map((b) => b.cat))].map((cat) => {
    const amount = rows.filter((b) => b.cat === cat).reduce((a, b) => a + b.amount, 0);
    const spent = sum(groupItems(items, cat));
    return { key: 'group:' + cat, cat, sub: '', amount, spent, pct: amount ? spent / amount : 0, group: true };
  });
}
export function budgetRowHtml(b) {
  const pct = Math.round(b.pct * 100);
  const cls = b.saving ? 'save' : b.pct > 1 ? 'over' : b.pct * 100 >= state.settings.alertAt ? 'warn' : '';
  const left = b.amount - b.spent;
  const name = b.sub || b.cat;
  const c = colorOf(name);
  const meta = b.saving
    ? (left <= 0 ? `<span class="pos">${tr('Target tercapai')}</span>` : tr('Kurang {x}', { x: money(left) }))
    : `<span class="${left < 0 ? 'neg' : ''}">${left < 0 ? tr('Lewat {x}', { x: money(-left) }) : tr('Sisa {x}', { x: money(left) })}</span>`;
  return `<button class="cat-row" data-budget="${esc(b.key)}"><span class="av" style="background:${c}22;color:${c}">${esc(initials(name))}</span>
    <span class="main"><span class="top"><span class="nm">${esc(name)}${b.sub ? ` <span class="muted small">· ${esc(tr(b.cat))}</span>` : ''}</span><b class="${cls === 'over' ? 'neg' : ''}">${pct}%</b></span>
    <span class="progress ${cls}" style="display:block"><i style="width:${Math.min(100, pct)}%"></i></span>
    <span class="meta"><span>${money(b.spent)} / ${money(b.amount)}</span>${meta}</span></span></button>`;
}
