import assert from 'node:assert/strict';
import { cycleDays, dailyPlan, formatRupiahInput, normalizePayday, paceStatus, purchaseAmount } from '../js/features/daily.js';

const groups = [
  { amount: 600000, spent: 150000 },
  { amount: 0, spent: 20000 },
  { amount: 100000, spent: 0, saving: true },
];
const plan = (day, amount) => dailyPlan(groups, '2028-02', '2028-02-' + day, amount);
assert.deepEqual(plan(23), { days: 7, left: 450000, daily: 64285 });
assert.deepEqual(plan(29, 50000), { days: 1, left: 400000, daily: 400000 });
assert.deepEqual(plan(29, 450001), { days: 1, left: -1, daily: 0 });
assert.equal(plan(28, 450000).daily, 0);
assert.equal(dailyPlan([], '2028-02', '2028-02-01'), null);
assert.equal(dailyPlan(groups, '2028-02', '2028-03-01'), null);

// Payday validation (0 = end of month, 25..31 = custom payday)
assert.equal(normalizePayday(0), 0);
assert.equal(normalizePayday(24), 0);
assert.equal(normalizePayday(25), 25);
assert.equal(normalizePayday(31), 31);
assert.equal(normalizePayday(32), 0);
assert.equal(normalizePayday('abc'), 0);

// Custom payday cycle: 25th (Dec 25 -> Jan 24 = 31 days total)
assert.deepEqual(cycleDays('2026-12-25', 25), { payday: 25, daysLeft: 31, daysElapsed: 1, totalDays: 31 });
assert.deepEqual(cycleDays('2026-12-27', 25), { payday: 25, daysLeft: 29, daysElapsed: 3, totalDays: 31 });
assert.deepEqual(cycleDays('2027-01-24', 25), { payday: 25, daysLeft: 1, daysElapsed: 31, totalDays: 31 });
assert.deepEqual(cycleDays('2027-01-01', 25), { payday: 25, daysLeft: 24, daysElapsed: 8, totalDays: 31 });

// February clamping when payday is 31
assert.equal(cycleDays('2028-02-23', 31).daysLeft, 6);
assert.equal(cycleDays('2026-02-20', 30).daysLeft, 8);

// Daily plan with custom payday 25
assert.deepEqual(dailyPlan(groups, '2026-12', '2026-12-27', 0, 25), { days: 29, left: 450000, daily: 15517 });

// Pace status
assert.equal(paceStatus([{ amount: 310000, spent: 10000 }], '2026-12', '2026-12-10', 0).status, 'ahead');
assert.equal(paceStatus([{ amount: 310000, spent: 100000 }], '2026-12', '2026-12-10', 0).status, 'on');
assert.equal(paceStatus([{ amount: 310000, spent: 200000 }], '2026-12', '2026-12-10', 0).status, 'fast');
assert.equal(paceStatus([{ amount: 310000, spent: 350000 }], '2026-12', '2026-12-10', 0).status, 'over');

// Input parsing & formatting
for (const bad of ['', '0', '-10', '1.00', '1,2', '1e9', '9007199254740992'])
  assert.equal(purchaseAmount(bad), null);
assert.equal(purchaseAmount(' 50.000 '), 50000);
assert.equal(purchaseAmount('50000'), 50000);
assert.equal(formatRupiahInput('150000'), '150.000');
assert.equal(formatRupiahInput('00500'), '500');
assert.equal(formatRupiahInput('-50'), '-50');
console.log('Daily budgets, payday cycles, pace status and purchase input OK');
