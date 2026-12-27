// Pure helpers for a household payday plan. Nothing here creates a transaction.
export const isGivingGroup = name => /^(berbagi|giving|zakat(?: & kebaikan)?|infak|sedekah)$/i.test(String(name||'').trim());
export function debtSummary(assets, month, date) {
  const debts=(assets||[]).filter(a=>a?.kind==='utang' && Number.isFinite(a.value) && a.value>=0);
  const balance=debts.reduce((sum,a)=>sum+a.value,0);
  const paid=debts.reduce((sum,a)=>sum+(Array.isArray(a.history)?a.history:[]).filter(h=>typeof h?.date==='string' && h.date.startsWith(month) && h.date<=date && Number.isFinite(h.amount) && h.amount>0).reduce((s,h)=>s+h.amount,0),0);
  return {recorded:debts.length,open:debts.filter(a=>a.value>0).length,balance,paid};
}
export function payoffMonths(balance,monthly) {
  return Number.isFinite(balance) && balance>0 && Number.isFinite(monthly) && monthly>0 ? Math.ceil(balance/monthly) : null;
}
// Only the amount available after reserved debt payments is split by a starter template.
export function afterDebt(funds,debt) {
  if(!Number.isSafeInteger(funds)||funds<=0||!Number.isSafeInteger(debt)||debt<0)return null;
  return Math.max(0,funds-debt);
}
