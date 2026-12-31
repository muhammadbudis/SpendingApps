import { demo } from '../config/demo.js';
// Budget alerts and phone notifications.
import * as db from '../core/db.js';
import { t as tr } from '../core/i18n.js';
import { money, monthName, nf, today } from '../core/format.js';
import { state } from '../core/state.js';
import { $, esc } from '../core/utils.js';
import { budgetRows, groupRows, hasBudget, prevBudgetMonth } from './budget-model.js';
import { ic } from '../ui/icons.js';
import { toast } from '../ui/shell.js';
import { runChecks } from './notifications.js';

// ---------- budget alerts ----------
export const alertMonth = () => today().slice(0, 7);
// every sub category plus each group total, savings targets excluded
export function alertRows(ym) {
  const rows = budgetRows(ym).filter(b => !b.saving);
  const whole = new Set(rows.filter(b => !b.sub).map(b => b.cat));
  return [...rows, ...groupRows(ym).filter(group => !whole.has(group.cat))];
}
export const rowName = (b) => (b.group ? tr('{x} (total)', { x: tr(b.cat) }) : b.sub ? (demo ? tr(b.sub) : b.sub) : tr(b.cat));
export function overBudgetCount() {
  if (!state.settings.budgetAlerts) return 0;
  return alertRows(alertMonth()).filter((b) => b.pct > 1).length;
}
export function budgetAlertHtml(ym) {
  if (!state.settings.budgetAlerts || ym !== alertMonth()) return '';
  const setup = hasBudget(ym) ? '' : `<a class="alert warn" href="#budgets"><span class="mi">${ic('calendar')}</span>
    <span class="txt"><b>${tr('Anggaran {m} belum dibuat', { m: monthName(ym, 'long') })}</b><small>${tr('Salin dari bulan lalu atau buat manual.')}</small></span><span class="chev">${ic('right')}</span></a>`;
  const rows = alertRows(ym).filter((b) => b.pct * 100 >= state.settings.alertAt).sort((a, b) => b.pct - a.pct);
  if (!rows.length && !setup) return '';
  if (!rows.length) return `<div class="alerts">${setup}</div>`;
  // one compact card (same counts as the budget page), top 3 named
  const over = rows.filter((b) => b.pct > 1).length;
  const head = [over ? tr('{n} lewat batas', { n: over }) : '', rows.length - over ? tr('{n} hampir habis', { n: rows.length - over }) : ''].filter(Boolean).join(' · ');
  return `<div class="alerts">${setup}<a class="alert ${over ? 'over' : 'warn'} alert-sum" href="#budgets"><span class="mi">${ic('alert')}</span>
    <span class="txt"><b>${tr('Anggaran: {x}', { x: head })}</b>
    <span class="chips-mini">${rows.slice(0, 3).map((b) => `<span class="${b.pct > 1 ? 'neg' : 'warnc'}">${esc(rowName(b))} <b>${Math.round(b.pct * 100)}%</b></span>`).join('')}${rows.length > 3 ? `<span class="muted">+${rows.length - 3}</span>` : ''}</span></span>
    <span class="chev">${ic('right')}</span></a></div>`;
}
export { notify, notifyPermission, notifyStatus } from './notifications.js';
// kept for older call sites: every check now goes through the shared notification rules
export async function checkBudgets() {
  return runChecks();
}
