import assert from 'node:assert/strict';
import { reviewWeek, weeklyActions } from '../js/features/weekly-review.js';

const t=(date,type,category,amount)=>({date,type,category,amount});
const now='2027-01-03';
const items=[
  t('2026-12-20','expense','Old',700),
  t('2026-12-21','expense','Kebutuhan',25),
  t('2026-12-27','expense','Kebutuhan',75),
  t('2026-12-28','expense','Keinginan',40),
  t('2026-12-28','expense','Keinginan',20),
  t('2027-01-03','expense','Kebutuhan',80),
  t('2027-01-03','expense','Berbagi',10),
  t('2027-01-02','transfer','Tabungan',20),
  t('2027-01-01','income','Pemasukan',500),
  t('2027-01-01','expense','Utang & Piutang',1000),
  t('2027-01-02','expense','Penyesuaian Saldo',999),
  t('2027-01-02','income','Saldo Awal',9000),
  t('2027-01-02','expense','Saldo Awal',9000),
  t('2027-01-04','expense','Future',5000),
];
const review=reviewWeek(items,now);
assert.deepEqual(review.current,{start:'2026-12-28',end:now,recordedDays:4,count:4,total:150,top:{name:'Kebutuhan',amount:80}});
assert.deepEqual(review.previous,{start:'2026-12-21',end:'2026-12-27',recordedDays:2,count:2,total:100,top:{name:'Kebutuhan',amount:100}});
assert.equal(review.change,50);
assert.equal(reviewWeek([],now).change,null);
assert.equal(reviewWeek([t(now,'expense','Kebutuhan',100)],now).change,null);
assert.equal(reviewWeek([t('2026-12-22','expense','Kebutuhan',100)],now).change,null);
assert.equal(reviewWeek([t('2026-12-22','income','Pemasukan',100), t(now,'expense','Kebutuhan',100)],now).change,null);
assert.equal(reviewWeek([t('2026-12-22','expense','Kebutuhan',100), t(now,'income','Pemasukan',100)],now).change,-100);
assert.deepEqual(reviewWeek([t(now,'expense','b',10),t(now,'expense','a',10)],now).current.top,{name:'a',amount:10});
const budgets=[
  {name:'Kebutuhan',type:'expense',amount:50},
  {name:'Keinginan',type:'expense',amount:20},
  {name:'Berbagi',type:'expense',amount:1},
  {name:'Tabungan',type:'transfer',amount:100},
];
const assets=[{kind:'utang',value:800,history:[{date:'2027-01-02',amount:30},{date:'2027-01-10',amount:999}] }];
const opts={items,asOf:now,review,budgets,assets,debtPlan:100,alertAt:75};
assert.deepEqual(weeklyActions(opts),[{kind:'budgetOver',name:'Kebutuhan',amount:30},{kind:'debtCheck',amount:70},{kind:'savingCheck',name:'Tabungan',amount:80}]);
assert.deepEqual(weeklyActions({...opts,budgets:[{name:'Kebutuhan',type:'expense',amount:100}]}).at(0),{kind:'budgetNear',name:'Kebutuhan',amount:20});
assert.equal(weeklyActions({...opts,budgets:[]}).at(0).kind,'budgetMissing');
assert.equal(weeklyActions({...opts,debtPlan:0}).at(1).kind,'debtStart');
assert.ok(!weeklyActions({...opts,debtPlan:20}).some(a=>a.kind.startsWith('debt')));
const giving=reviewWeek([t(now,'expense','Berbagi',100)],now);
assert.deepEqual(weeklyActions({items:[t(now,'expense','Berbagi',100)],asOf:now,review:giving,budgets}),[{kind:'spendingCheck'},{kind:'savingCheck',name:'Tabungan',amount:100}]);
console.log('Weekly review: exact rolling windows across year boundary, no unrecorded-week comparison, future/adjustment exclusions, category, budget/debt/savings checks OK.');
