// Calendar days, including today. Only spending groups with an allocation count.
export function dailyPlan(groups, month, date, purchase = 0) {
  if (month !== date.slice(0, 7)) return null;
  const expenses = groups.filter(g => !g.saving && g.amount > 0);
  if (!expenses.length) return null;
  const [year, m, day] = date.split('-').map(Number);
  const days = new Date(year, m, 0).getDate() - day + 1;
  const left = expenses.reduce((sum, g) => sum + g.amount - g.spent, 0) - purchase;
  return { days, left, daily: Math.floor(Math.max(0, left) / days) };
}

export function purchaseAmount(value) {
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(value.trim())) return null;
  const amount = Number(value.replaceAll('.', ''));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}
