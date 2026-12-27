import assert from 'node:assert/strict';
import {isGivingGroup,debtSummary,payoffMonths,afterDebt} from '../js/features/payday-plan.js';
import {dailyPlan} from '../js/features/daily.js';

const debts=[
 {kind:'utang',value:6000000,history:[{date:'2026-12-20',amount:500000},{date:'2026-12-30',amount:700000},{date:'2026-11-20',amount:100000}]},
 {kind:'utang',value:0,history:[{date:'2026-12-10',amount:100000}]},
 {kind:'piutang',value:4000000,history:[{date:'2026-12-20',amount:1000000}]},
];
assert.deepEqual(debtSummary(debts,'2026-12','2026-12-28'),{recorded:2,open:1,balance:6000000,paid:600000});
assert.equal(payoffMonths(6000000,2000000),3);
assert.equal(payoffMonths(6500000,2000000),4);
for(const bad of [0,-1,NaN,undefined])assert.equal(payoffMonths(6000000,bad),null);
assert.equal(payoffMonths(0,1000),null);
assert.equal(afterDebt(10000000,2000000),8000000);
assert.equal(afterDebt(100,200),0);
assert.equal(afterDebt(100,-1),null);
assert.equal(isGivingGroup('Berbagi'),true);
assert.equal(isGivingGroup('Kebutuhan'),false);
assert.deepEqual(dailyPlan([{amount:1000000,spent:200000},{amount:400000,spent:100000,reserved:true}], '2026-12','2026-12-28'),{days:4,left:800000,daily:200000});
console.log('Payday plan: debt balance, monthly repayments, reserve allocation, and giving exclusion OK');
