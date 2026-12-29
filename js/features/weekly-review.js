// Local-only review of recorded financial activity. No forecasts or inferred missing transactions.
import { isGivingGroup, debtSummary } from './payday-plan.js';

const excluded = new Set(['Saldo Awal', 'Penyesuaian Saldo', 'Utang & Piutang']);
const normalRecord = item => item && ['expense', 'income', 'transfer'].includes(item.type)
  && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
  && Number.isFinite(item.amount) && item.amount > 0 && !excluded.has(item.category);
const dateOffset = (date, offset) => {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const between = (item, start, end) => item.date >= start && item.date <= end;

function period(items, start, end) {
  const entries = items.filter(item => between(item, start, end));
  const expenses = entries.filter(item => item.type === 'expense');
  const groups = new Map();
  for (const item of expenses) {
    const name = item.category || '';
    groups.set(name, (groups.get(name) || 0) + item.amount);
  }
  const top = [...groups.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return {
    start, end, recordedDays: new Set(entries.map(item => item.date)).size,
    count: expenses.length, total: expenses.reduce((sum, item) => sum + item.amount, 0),
    top: top ? { name: top[0], amount: top[1] } : null,
  };
}

// Current window includes today (possibly incomplete); previous window is exactly seven prior dates.
export function reviewWeek(items, asOf) {
  const records = (items || []).filter(normalRecord);
  const current = period(records, dateOffset(asOf, -6), asOf);
  const previous = period(records, dateOffset(asOf, -13), dateOffset(asOf, -7));
  const comparable = current.recordedDays > 0 && previous.recordedDays > 0 && previous.total > 0;
  return {
    current, previous,
    change: comparable ? current.total - previous.total : null,
  };
}

// Display-only buckets with the weekly review’s existing record semantics.
export function recordedDailyExpenses(items, asOf) {
  const records=(items||[]).filter(normalRecord);
  return Array.from({length:7},(_,i)=>{const date=dateOffset(asOf,i-6);return {date,...period(records,date,date)};});
}

// Recommend checks, not a spending or repayment instruction. All calculations stop at asOf.
export function weeklyActions({ items = [], asOf, review, budgets = [], assets = [], debtPlan = 0, alertAt = 80 }) {
  const actions = [];
  const month = asOf.slice(0, 7);
  const monthItems = items.filter(item => normalRecord(item) && item.date.slice(0, 7) === month && item.date <= asOf);
  const groups = budgets.filter(row => row.amount > 0 && Number.isFinite(row.amount) && ['expense', 'transfer'].includes(row.type)).map(row => ({
    ...row,
    spent: monthItems.filter(item => item.type === row.type && item.category === row.name).reduce((sum, item) => sum + item.amount, 0),
  }));
  const spend = groups.filter(row => row.type === 'expense' && !isGivingGroup(row.name));
  const at = Number.isFinite(alertAt) ? Math.min(100, Math.max(0, alertAt)) / 100 : .8;
  const tight = spend.filter(row => row.spent > 0 && row.spent / row.amount >= at)
    .sort((a, b) => b.spent / b.amount - a.spent / a.amount || a.name.localeCompare(b.name))[0];
  const top = review.current.top;
  if (tight) actions.push({ kind: tight.spent > tight.amount ? 'budgetOver' : 'budgetNear', name: tight.name, amount: Math.abs(tight.amount - tight.spent) });
  else if (top && top.name && !isGivingGroup(top.name) && !spend.some(row => row.name === top.name))
    actions.push({ kind: 'budgetMissing', name: top.name });
  else if (!spend.length && !review.current.count) actions.push({ kind: 'budgetStart' });
  else if (top) actions.push({ kind: 'spendingCheck' });

  const debt = debtSummary(assets, month, asOf);
  if (debt.open > 0 && Number.isFinite(debtPlan)) {
    if (debtPlan <= 0) actions.push({ kind: 'debtStart' });
    else if (debt.paid < debtPlan) actions.push({ kind: 'debtCheck', amount: debtPlan - debt.paid });
  }
  const saving = groups.filter(row => row.type === 'transfer' && !isGivingGroup(row.name) && row.spent < row.amount)
    .sort((a, b) => (b.amount - b.spent) - (a.amount - a.spent) || a.name.localeCompare(b.name))[0];
  if (saving) actions.push({ kind: 'savingCheck', name: saving.name, amount: saving.amount - saving.spent });
  return actions;
}
