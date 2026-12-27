// Calendar days or custom payday cycle (25..31, 0 = end of calendar month), including today.
// Only spending groups with an allocation count.
export const PAYDAY_OPTIONS = Object.freeze([0, 25, 26, 27, 28, 29, 30, 31]);

export function normalizePayday(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 25 && n <= 31 ? n : 0;
}

export function cycleDays(date, payday = 0) {
  const [year, m, day] = date.split('-').map(Number);
  const lastDay = new Date(year, m, 0).getDate();
  const pd = normalizePayday(payday);
  if (!pd) {
    return {
      payday: 0,
      daysLeft: lastDay - day + 1,
      daysElapsed: day,
      totalDays: lastDay,
    };
  }
  const eff = Math.min(pd, lastDay);
  if (day < eff) {
    const prevLastDay = new Date(year, m - 1, 0).getDate();
    const prevEff = Math.min(pd, prevLastDay);
    const daysLeft = eff - day;
    const daysElapsed = prevLastDay - prevEff + 1 + day;
    return {
      payday: pd,
      daysLeft,
      daysElapsed,
      totalDays: daysElapsed - 1 + daysLeft,
    };
  }
  const nextLastDay = new Date(year, m + 1, 0).getDate();
  const nextEff = Math.min(pd, nextLastDay);
  const daysLeft = (lastDay - day) + nextEff;
  const daysElapsed = day - eff + 1;
  return {
    payday: pd,
    daysLeft,
    daysElapsed,
    totalDays: daysElapsed - 1 + daysLeft,
  };
}

export function dailyPlan(groups, month, date, purchase = 0, payday = 0) {
  if (month !== date.slice(0, 7)) return null;
  const expenses = groups.filter((g) => !g.saving && !g.reserved && g.amount > 0);
  if (!expenses.length) return null;
  const { daysLeft: days } = cycleDays(date, payday);
  const left = expenses.reduce((sum, g) => sum + g.amount - g.spent, 0) - purchase;
  return { days, left, daily: Math.floor(Math.max(0, left) / days) };
}

export function paceStatus(groups, month, date, payday = 0) {
  if (month !== date.slice(0, 7)) return null;
  const expenses = groups.filter((g) => !g.saving && !g.reserved && g.amount > 0);
  if (!expenses.length) return null;
  const plannedTotal = expenses.reduce((sum, g) => sum + g.amount, 0);
  const spentTotal = expenses.reduce((sum, g) => sum + g.spent, 0);
  const { daysLeft, daysElapsed, totalDays } = cycleDays(date, payday);
  const plannedAvg = plannedTotal / totalDays;
  const actualAvg = spentTotal / Math.max(1, daysElapsed);
  const expectedByNow = plannedAvg * daysElapsed;
  const left = plannedTotal - spentTotal;
  const status = left < 0
    ? 'over'
    : spentTotal <= expectedByNow * 0.95
      ? 'ahead'
      : spentTotal <= expectedByNow * 1.05
        ? 'on'
        : 'fast';
  return {
    status,
    diffPerDay: Math.round(plannedAvg - actualAvg),
    plannedAvg: Math.round(plannedAvg),
    actualAvg: Math.round(actualAvg),
    spentTotal,
    daysLeft,
    daysElapsed,
    totalDays,
    left,
  };
}

export function purchaseAmount(value) {
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(String(value ?? '').trim())) return null;
  const amount = Number(String(value).replaceAll('.', ''));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

export function formatRupiahInput(raw) {
  const s = String(raw ?? '');
  if (!/^[\d.]+$/.test(s)) return s;
  const digits = s.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
