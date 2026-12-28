import assert from 'node:assert/strict';
import {safeDailySpend,spendingHorizon} from '../js/features/safe-spend.js';
const date='2026-12-28';
const item=(id,date,type,category,amount,wallet='Main',toWallet='')=>({id,date,type,category,amount,wallet,toWallet});
const rule=(id,overrides={})=>({id,name:'Bill',wallet:'Main',category:'Kebutuhan',subcategory:'',frequency:'monthly',interval:1,first:'2026-12-30',next:'2026-12-30',estimate:false,active:true,...overrides});
const items=[
 item('open',date,'income','Saldo Awal',2000000),
 item('emergency',date,'income','Saldo Awal',700000,'Darurat'),
 item('needs',date,'expense','Kebutuhan',350000),
 item('unplanned',date,'expense','Other',50000),
 item('savings',date,'transfer','Tabungan',300000,'Main','Future Savings'),
 item('giving',date,'expense','Berbagi',100000),
 item('payment',date,'expense','Utang & Piutang',200000),
 item('upcoming','2026-12-29','expense','Kebutuhan',80000),
 item('futurepay','2026-12-29','income','Pemasukan',5000000),
];
const groups=[{name:'Kebutuhan',type:'expense',amount:1200000},{name:'Keinginan',type:'expense',amount:200000},{name:'Tabungan',type:'transfer',amount:400000},{name:'Berbagi',type:'expense',amount:200000}];
const assets=[{kind:'utang',value:600000,history:[{date:'2026-12-20',amount:200000}]}];
const input={date,items,groups,assets,debtPlan:300000,protectedWallets:['Darurat'],rules:[rule('bill',{amount:20000})]};
assert.deepEqual(spendingHorizon(date,0),{days:4,target:'2026-12-31',through:'2026-12-31',payday:0});
assert.deepEqual(spendingHorizon(date,25),{days:28,target:'2027-01-25',through:'2027-01-24',payday:25});
assert.equal(spendingHorizon('2028-02-27',31).target,'2028-02-29');
assert.equal(spendingHorizon('2027-02-28',31).target,'2027-03-31');
let result=safeDailySpend(input);
assert.equal(result.status,'ready');assert.equal(result.cash,1000000);
assert.equal(result.bills,100000);assert.equal(result.debtReserve,100000);assert.equal(result.givingReserve,100000);assert.equal(result.savingReserve,100000);
assert.equal(result.budgetLeft,900000);assert.equal(result.available,600000);assert.equal(result.daily,150000);
assert.equal(safeDailySpend({...input,plannedFunds:1500000}).daily,25000);
assert.equal(safeDailySpend({...input,plannedFunds:0}).daily,0);
assert.equal(safeDailySpend({...input,assets:[{...assets[0],due:'2026-12-30'}]}).debtReserve,600000);
assert.equal(safeDailySpend({...input,assets:[{...assets[0],due:'2026-12-30'}]}).daily,25000);
assert.equal(safeDailySpend({...input,debtPlan:0}).status,'debt');
assert.equal(safeDailySpend({...input,groups:[]}).status,'budget');
assert.equal(safeDailySpend({...input,items:[]}).status,'wallet');
assert.equal(safeDailySpend({...input,rules:null}).status,'schedule');
assert.equal(safeDailySpend({...input,goals:[{target:800000,saved:100000,plan:250000,history:[{d:date,a:50000}]}]}).savingReserve,200000);
const futureRuleItem=item('auto-bill-2026-12-30','2026-12-30','expense','Kebutuhan',20000);
assert.equal(safeDailySpend({...input,items:[...items,futureRuleItem]}).bills,100000,'a scheduled expense already in ledger is not double reserved');
const cross=safeDailySpend({...input,payday:25,rules:[...input.rules,rule('jan',{amount:40000,first:'2027-01-02',next:'2027-01-02'})]});
assert.equal(cross.crossMonth,true);assert.equal(cross.bills,140000);assert.equal(cross.daily,20000);
const shared=safeDailySpend({...input,sharedWorkspace:true,privateWallets:['Private'],items:[...items,item('private',date,'income','Pemasukan',9000000,'Private')]});
assert.equal(shared.cash,1000000);
const withdrawal=safeDailySpend({...input,items:[...items,item('withdraw',date,'transfer','Tabungan',100000,'Future Savings','Main')]});
assert.equal(withdrawal.cash,1100000,'partial withdrawal does not classify the operating wallet as protected savings');
assert.equal(withdrawal.savingReserve,200000,'savings withdrawn are no longer counted as committed deposits');
const overdue=safeDailySpend({...input,date:'2027-02-28',assets:[],debtPlan:0,rules:[rule('old',{amount:1000,first:'2027-01-31',next:'2027-01-31'})]});
assert.equal(overdue.bills,2000,'monthly schedule keeps original day and clamps leap/month end');
console.log('Safe daily spending: real balance as of date, emergency/savings wallets, budget and funds ceiling, commitments, unknown data, recurrence, payday rollover, privacy scope OK.');
