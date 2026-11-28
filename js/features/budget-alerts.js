// Budget alerts and phone notifications.
import * as db from '../core/db.js';
import { t as tr } from '../core/i18n.js';
import { money, monthName, nf, today } from '../core/format.js';
import { state } from '../core/state.js';
import { $, esc } from '../core/utils.js';
import { budgetRows, groupRows, hasBudget } from './budget-model.js';
import { prevBudgetMonth } from '../pages/budgets.js';
import { ic } from '../ui/icons.js';
import { toast } from '../ui/shell.js';
import { runChecks } from './notifications.js';

// ---------- budget alerts ----------
export const alertMonth = () => today().slice(0, 7);
// every sub category plus each group total, savings targets excluded
export const alertRows = (ym) => [...budgetRows(ym).filter((b) => !b.saving), ...groupRows(ym)];
export const rowName = (b) => (b.group ? tr('{x} (total)', { x: tr(b.cat) }) : b.sub || tr(b.cat));
export function overBudgetCount() {
  if (!state.settings.budgetAlerts) return 0;
  return budgetRows(alertMonth()).filter((b) => !b.saving && b.pct > 1).length;
}
export function budgetAlertHtml(ym) {
  if (!state.settings.budgetAlerts || ym !== alertMonth()) return '';
  const setup = hasBudget(ym) ? '' : `<a class="alert warn" href="#budgets"><span class="mi">${ic('calendar')}</span>
    <span class="txt"><b>${tr('Anggaran {m} belum dibuat', { m: monthName(ym, 'long') })}</b><small>${tr('Salin dari bulan lalu atau buat manual.')}</small></span><span class="chev">${ic('right')}</span></a>`;
  const rows = alertRows(ym).filter((b) => b.pct * 100 >= state.settings.alertAt).sort((a, b) => b.pct - a.pct);
  if (!rows.length && !setup) return '';
  const more = rows.length - 3;
  return `<div class="alerts">${setup}${rows.slice(0, 3).map((b) => {
    const over = b.pct > 1;
    const name = rowName(b);
    return `<button class="alert ${over ? 'over' : 'warn'}" data-alert="${esc(b.key)}"><span class="mi">${ic('alert')}</span>
      <span class="txt"><b>${over ? tr('Anggaran {x} lewat batas', { x: esc(name) }) : tr('Anggaran {x} hampir habis', { x: esc(name) })}</b>
      <small>${over ? tr('Terpakai {p}%, lewat {a}', { p: Math.round(b.pct * 100), a: money(b.spent - b.amount) }) : tr('Terpakai {p}%, sisa {a}', { p: Math.round(b.pct * 100), a: money(b.amount - b.spent) })}</small></span>
      <span class="chev">${ic('right')}</span></button>`;
  }).join('')}${more > 0 ? `<a class="link small" href="#budgets" style="align-self:center">${tr('+{n} peringatan lain di Anggaran', { n: more })}</a>` : ''}</div>`;
}
export { notify, notifyPermission, notifyStatus } from './notifications.js';
// kept for older call sites: every check now goes through the shared notification rules
export async function checkBudgets() {
  return runChecks();
}
