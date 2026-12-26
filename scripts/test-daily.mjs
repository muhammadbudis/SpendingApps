import assert from 'node:assert/strict';
import { dailyPlan, purchaseAmount } from '../js/features/daily.js';

const groups = [
  { amount: 600000, spent: 150000 },
  { amount: 0, spent: 20000 },
  { amount: 100000, spent: 0, saving: true },
];
const plan = (day, amount) => dailyPlan(groups, '2028-02', '2028-02-' + day, amount);
assert.deepEqual(plan(23), { days:7, left:450000, daily:64285 });
assert.deepEqual(plan(29, 50000), { days:1, left:400000, daily:400000 });
assert.deepEqual(plan(29, 450001), { days:1, left:-1, daily:0 });
assert.equal(plan(28, 450000).daily, 0);
assert.equal(dailyPlan([], '2028-02', '2028-02-01'), null);
assert.equal(dailyPlan(groups, '2028-02', '2028-03-01'), null);
for (const bad of ['', '0', '-10', '1.00', '1,2', '1e9', '9007199254740992'])
  assert.equal(purchaseAmount(bad), null);
assert.equal(purchaseAmount(' 50.000 '), 50000);
assert.equal(purchaseAmount('50000'), 50000);
console.log('Daily budgets and purchase input OK');
