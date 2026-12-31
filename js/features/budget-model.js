import { demo } from '../config/demo.js';
// Monthly budget numbers: rows per sub category, group totals, budget row HTML.
import { t as tr } from '../core/i18n.js';
import { main } from '../app.js';
import { colorOf, initials, money, avText, isHidden } from '../core/format.js';
import { inMonth, isExpense, state, sum } from '../core/state.js';
import { $, esc } from '../core/utils.js';
import { catOf, groupTypeGuess } from './categories.js';
import { isGivingGroup } from './payday-plan.js';

// ---------- budget model ----------
// budgets are set per month: state.mbudgets['YYYY-MM'] = { 'Kebutuhan::Listrik': 500000, ... }
export const BGROUPS_OLD = [['Kebutuhan', 'expense', 'Kebutuhan pokok: makan, tagihan, transportasi'], ['Keinginan', 'expense', 'Gaya hidup: hiburan, makan di luar, belanja'], ['Tabungan', 'transfer', 'Target menabung bulan ini']];
export const groupType = (g) => catOf(g)?.type || groupTypeGuess(g);
export const isSavingGroup = (g) => groupType(g) === 'transfer';
export const monthBudget = (ym) => state.mbudgets[ym] || {};
export const groupCap = (ym, group) => state.budgetCaps[ym]?.[group] || 0;
export function allocatedTo(entries, group, except) {
  return Object.entries(entries).reduce((total, [key, value]) =>
    key !== except && key.split('::')[0] === group ? total + value : total, 0);
}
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
    return { key, cat, sub, amount, spent, pct: amount ? spent / amount : 0, saving: isSavingGroup(cat), reserved: isGivingGroup(cat) };
  }).sort((a, b) => (a.saving - b.saving) || (b.pct - a.pct));
  return limit ? rows.slice(0, limit) : rows;
}
// one colour rule for every budget bar (budget page, transactions, home)
export const statusClass = (pct, saving) => (saving ? 'save' : pct > 1 ? 'over' : pct * 100 >= state.settings.alertAt ? 'warn' : '');
// latest month before ym that has a budget
export const prevBudgetMonth = (ym) => Object.keys(state.mbudgets).filter((m) => m < ym && hasBudget(m)).sort().at(-1) || '';
// one group (Kebutuhan, Keinginan, Tabungan...) for a month. Used by the budget page AND the transactions page,
// so both always show the same numbers: spent = every transaction of the group that month.
export function groupSummary(ym, cat, items = inMonth(ym)) {
  const list = budgetRows(ym).filter((b) => b.cat === cat);
  const saving = isSavingGroup(cat);
  const amount = list.reduce((a, b) => a + b.amount, 0);
  const all = groupItems(items, cat);
  const spent = sum(all);
  const budgeted = new Set(list.map((b) => b.sub));
  const whole = list.some((b) => !b.sub);
  // sub categories with spending but no budget of their own
  const unbudgeted = whole ? [] : [...new Set(all.map((t) => t.subcategory || ''))].filter((s) => !budgeted.has(s))
    .map((s) => ({ sub: s, spent: sum(all.filter((t) => (t.subcategory || '') === s)) })).sort((a, b) => b.spent - a.spent);
  const pct = amount ? spent / amount : 0;
  return { cat, saving, amount, spent, pct, cls: statusClass(pct, saving), list, unbudgeted };
}
// whole-group totals (Kebutuhan / Keinginan), used for alerts
export function groupRows(ym) {
  const cats = [...new Set(budgetRows(ym).filter((b) => !b.saving).map((b) => b.cat))];
  return cats.map((cat) => { const g = groupSummary(ym, cat); return { key: 'group:' + cat, cat, sub: '', amount: g.amount, spent: g.spent, pct: g.pct, reserved: isGivingGroup(cat), group: true }; });
}
export function budgetRowHtml(b) {
  const pct = Math.round(b.pct * 100);
  const cls = statusClass(b.pct, b.saving);
  const left = b.amount - b.spent;
  const name = b.sub || b.cat;
  const c = colorOf(name);
  const meta = b.saving
    ? (left <= 0 ? `<span class="pos">${tr('Target tercapai')}</span>` : tr('Kurang {x}', { x: money(left) }))
    : `<span class="${left < 0 ? 'neg' : 'pos'}">${left < 0 ? tr('Melebihi alokasi {x}', { x: money(-left) }) : tr('Sisa alokasi {x}', { x: money(left) })}</span>`;
  return `<button class="cat-row" data-budget="${esc(b.key)}"><span class="av" style="background:${c}22;color:${c}">${avText(name)}</span>
    <span class="main"><span class="top"><span class="nm">${esc(b.sub && !demo ? b.sub : tr(name))}${b.sub ? ` <span class="muted small">· ${esc(tr(b.cat))}</span>` : ''}</span><b class="${cls === 'over' ? 'neg' : ''}">${isHidden()?'':pct+'%'}</b></span>
    ${isHidden()?'':`<span class="progress ${cls}" style="display:block"><i style="width:${Math.min(100, pct)}%"></i></span>`}
    <span class="meta"><span>${money(b.spent)} / ${money(b.amount)}</span>${meta}</span></span></button>`;
}
