// Conservative, local-only daily spending estimate. Never assumes future income.
import { cycleDays, normalizePayday } from './daily.js';
import { isGivingGroup, debtSummary } from './payday-plan.js';
import { walletBalances } from '../core/model.js';
import { validRule } from '../core/sanitize.js';

const dateShift=(iso,n)=>{
  const d=new Date(iso+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10);
};
const sum=items=>items.reduce((s,t)=>s+t.amount,0);
const amount=v=>Number.isSafeInteger(v)&&v>=0?v:0;
const dateValid=iso=>typeof iso==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(iso)&&!Number.isNaN(Date.parse(iso+'T00:00:00Z'))&&new Date(iso+'T00:00:00Z').toISOString().slice(0,10)===iso;
const giving=t=>isGivingGroup(t.category)||['zakat','mal','fitrah','infak','sedekah'].includes(t.zis);
const adjustment=t=>['Saldo Awal','Penyesuaian Saldo','Utang & Piutang'].includes(t.category);
const ordinary=t=>t.type==='expense'&&!adjustment(t)&&!giving(t);

export function spendingHorizon(date,payday){
  const pd=normalizePayday(payday),days=cycleDays(date,pd).daysLeft;
  return {days,target:dateShift(date,pd?days:days-1),through:dateShift(date,days-1),payday:pd};
}

function nextRuleDate(rule,date){
  if(rule.frequency!=='monthly')return dateShift(date,rule.interval);
  const y=Number(date.slice(0,4)),m=Number(date.slice(5,7));
  const last=new Date(Date.UTC(y,m+1,0)).getUTCDate();
  const d=new Date(Date.UTC(y,m,Math.min(Number(rule.first.slice(-2)),last)));
  return d.toISOString().slice(0,10);
}

// Also reserve overdue schedules. IDs already recorded (even as future entries) are not counted again.
function dueRules(rules,items,through){
  const ids=new Set(items.map(t=>t.id)),out=[];
  let scanned=0;
  for(const r of rules){
    if(!validRule(r)||!r.active)continue;
    let date=r.next,steps=0;
    while(date<=through&&(!r.end||date<=r.end)){
      if(++steps>3660||++scanned>20000)return null; // do not report a higher allowance if an enormous backlog cannot be inspected
      if(!ids.has('auto-'+r.id+'-'+date))out.push({date,type:'expense',category:r.category,amount:r.amount});
      date=nextRuleDate(r,date);
    }
  }
  return out;
}

export function safeDailySpend({date,payday=0,items=[],groups=[],assets=[],debtPlan=0,plannedFunds=null,goals=[],protectedWallets=[],privateWallets=[],sharedWorkspace=false,rules=[]}){
  const horizon=spendingHorizon(date,payday),month=date.slice(0,7);
  const result={...horizon,month,crossMonth:horizon.through.slice(0,7)!==month};
  // This estimator only uses the active ledger. Personal-wallet rows are not eligible in a shared ledger.
  const privateNames=new Set(privateWallets);
  const ledger=items.filter(t=>dateValid(t?.date)&&Number.isSafeInteger(t.amount)&&t.amount>=0&&
    (!sharedWorkspace||(t.privacy!=='private'&&!privateNames.has(t.wallet)&&!privateNames.has(t.toWallet))));
  const actual=ledger.filter(t=>t.date<=date),actualMonth=actual.filter(t=>t.date.startsWith(month));
  const future=ledger.filter(t=>t.date>date&&t.date<=horizon.through);
  const standard=groups.filter(g=>g.type==='expense'&&!isGivingGroup(g.name));
  const allocated=standard.reduce((s,g)=>s+amount(g.amount),0);
  if(!allocated)return {...result,status:'budget'};
  if(!actual.some(t=>t.wallet))return {...result,status:'wallet'};
  const savingsNames=new Set(['Tabungan','Savings',...groups.filter(g=>g.type==='transfer').map(g=>g.name)]);
  // Transfers into a budgeted savings destination are not treated as spendable cash.
  const excluded=new Set(protectedWallets);
  const savedNet=new Map();
  for(const t of actual)if(t.type==='transfer'&&savingsNames.has(t.category)&&t.toWallet&&t.wallet&&t.toWallet!==t.wallet){
    savedNet.set(t.toWallet,(savedNet.get(t.toWallet)||0)+t.amount);
    savedNet.set(t.wallet,(savedNet.get(t.wallet)||0)-t.amount);
  }
  for(const [wallet,delta] of savedNet)if(delta>0)excluded.add(wallet);
  const cash=walletBalances(actual).reduce((s,[name,v])=>s+(!excluded.has(name)||v<0?v:0),0);
  if(!Array.isArray(rules))return {...result,status:'schedule'};
  const upcoming=dueRules(rules,ledger,horizon.through);
  if(!upcoming)return {...result,status:'schedule'};
  const commitments=[...future,...upcoming];
  const bills=sum(commitments.filter(ordinary));
  const givingAllocated=groups.filter(g=>isGivingGroup(g.name)&&g.type==='expense').reduce((s,g)=>s+amount(g.amount),0);
  const givingPaid=sum(actualMonth.filter(t=>t.type==='expense'&&giving(t)));
  const upcomingGiving=commitments.filter(t=>t.type==='expense'&&giving(t));
  const givingReserve=Math.max(0,givingAllocated-givingPaid,sum(upcomingGiving.filter(t=>t.date.startsWith(month))))+sum(upcomingGiving.filter(t=>!t.date.startsWith(month)));
  const saved=Math.max(0,actualMonth.filter(t=>t.type==='transfer'&&savingsNames.has(t.category)).reduce((s,t)=>{
    if(!excluded.has(t.wallet)&&excluded.has(t.toWallet))return s+t.amount;
    if(excluded.has(t.wallet)&&!excluded.has(t.toWallet))return s-t.amount;
    return s;
  },0));
  const savingsAllocated=groups.filter(g=>g.type==='transfer').reduce((s,g)=>s+amount(g.amount),0);
  const goalGap=goals.reduce((s,g)=>{
    const got=(Array.isArray(g.history)?g.history:[]).filter(h=>dateValid(h?.d)&&h.d.startsWith(month)&&h.d<=date).reduce((n,h)=>n+(Number.isSafeInteger(h.a)?h.a:0),0);
    const remaining=Math.max(0,amount(g.target)-amount(g.saved));
    return s+Math.min(remaining,Math.max(0,amount(g.plan)-got));
  },0);
  const futureSavings=future.filter(t=>t.type==='transfer'&&t.wallet&&!excluded.has(t.wallet)&&t.toWallet&&t.toWallet!==t.wallet&&(excluded.has(t.toWallet)||savingsNames.has(t.category)));
  const savingReserve=Math.max(0,savingsAllocated-saved,goalGap,sum(futureSavings.filter(t=>t.date.startsWith(month))))+sum(futureSavings.filter(t=>!t.date.startsWith(month)));
  const debt=debtSummary(assets,month,date);
  const dueDebts=assets.filter(a=>a.kind==='utang'&&amount(a.value)>0&&dateValid(a.due)&&a.due<=horizon.through).reduce((s,a)=>s+amount(a.value),0);
  const unknownDebt=assets.some(a=>a.kind==='utang'&&amount(a.value)>0&&!dateValid(a.due))&&!amount(debtPlan);
  if(unknownDebt)return {...result,status:'debt'};
  // A repayment plan and a due balance may describe the same debt; reserve the larger amount, not both.
  const debtReserve=Math.max(0,amount(debtPlan)-debt.paid,dueDebts,sum(commitments.filter(t=>t.type==='expense'&&t.category==='Utang & Piutang')));
  const otherReserve=sum(commitments.filter(t=>t.type==='expense'&&['Saldo Awal','Penyesuaian Saldo'].includes(t.category)));
  const reserves=bills+givingReserve+savingReserve+debtReserve+otherReserve;
  const spent=sum(actualMonth.filter(ordinary));
  let budgetLeft=allocated-spent-bills;
  // Manual available funds are a ceiling, not another source of money.
  if(plannedFunds!==null&&Number.isSafeInteger(plannedFunds)&&plannedFunds>=0){
    budgetLeft=Math.min(budgetLeft,plannedFunds-spent-bills-Math.max(givingAllocated,givingPaid)-Math.max(savingsAllocated,saved)-Math.max(amount(debtPlan),debt.paid));
  }
  if(![cash,reserves,budgetLeft].every(Number.isSafeInteger))return {...result,status:'amount'};
  const available=Math.max(0,Math.min(budgetLeft,cash-reserves));
  return {...result,status:'ready',daily:Math.floor(available/horizon.days),available,cash,budgetLeft,reserves,bills,givingReserve,savingReserve,debtReserve,otherReserve};
}
