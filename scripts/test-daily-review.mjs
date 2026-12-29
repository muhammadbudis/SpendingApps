import assert from 'node:assert/strict';
import { reviewDays,reviewSnapshot,reviewFingerprint,reviewStatus,allChecked,dailyReviewCalendar,reviewKey } from '../js/features/daily-review-model.js';
const td='2026-12-29';
const row=(id,type,amount,category='Kebutuhan',date=td)=>({id,date,type,amount,category,wallet:'fixture bank',note:'synthetic'});
const list=[row('e','expense',30000),row('i','income',150000),row('t','transfer',25000,'Tabungan'),
 row('a','income',90000,'Saldo Awal'),row('adj','expense',999,'Penyesuaian Saldo'),row('debt','income',777,'Utang & Piutang'),
 {...row('p','expense',80000),privacy:'private'},row('future','expense',100000,'Kebutuhan','2026-12-30'),
 row('yesterday','expense',1000,'Kebutuhan','2026-12-28'),{...row('w','expense',32000),wallet:'private wallet'}];
const snap=reviewSnapshot(list,td);
assert.deepEqual([snap.count,snap.income,snap.expense,snap.transfer,snap.other,snap.accurate],[8,150000,142000,25000,3,true]);
const shared=reviewSnapshot(list,td,{shared:true,privateWallets:['private wallet']});
assert.deepEqual([shared.count,shared.income,shared.expense,shared.transfer,shared.other],[6,150000,30000,25000,3]);
const fp=await reviewFingerprint(snap);
assert.equal(reviewStatus({version:1,fingerprint:fp},fp),'reviewed');
assert.equal(await reviewFingerprint(reviewSnapshot([...list].reverse(),td)),fp);
assert.equal(reviewStatus({version:1,fingerprint:fp},await reviewFingerprint(reviewSnapshot(list.map(t=>t.id==='e'?{...t,note:'changed'}:t),td))),'changed');
assert.equal(reviewStatus({version:1,fingerprint:fp},await reviewFingerprint(reviewSnapshot(list.filter(t=>t.id!=='e'),td))),'changed');
assert.equal(reviewStatus(null,fp),'open');
assert.equal(reviewStatus({version:1,fingerprint:'bad'},fp),'open');
assert.equal(reviewStatus(null,null),'unavailable');
assert.equal(reviewSnapshot([],td).count,0);
assert.notEqual(await reviewFingerprint(reviewSnapshot([],td)),await reviewFingerprint(reviewSnapshot([],'2026-12-28')));
assert.equal(reviewSnapshot(Array.from({length:5001},(_,i)=>row('z'+i,'expense',1)),td).accurate,false);
assert.equal(reviewSnapshot(Array.from({length:10},(_,i)=>row('z'+i,'expense',Number.MAX_SAFE_INTEGER)),td).accurate,false);
assert.equal(reviewDays('2027-01-02')[6],'2026-12-27');
assert.deepEqual(reviewDays('2026-02-30'),[]);
assert.notEqual(reviewKey(td),reviewKey('2026-12-28'));
assert.equal(reviewKey(td),'dailyReviewV1:'+td);assert.equal(reviewKey(td,true),'dailyReviewV1:shared:'+td);assert.notEqual(reviewKey(td),reviewKey(td,true));
assert(!allChecked(['cash','digital','transfer']));
assert(allChecked(['cash','digital','transfer','drafts']));
const ics=dailyReviewCalendar('2026-12-30',true,new Date('2026-12-29T05:00:00Z'));
assert.match(ics,/DTSTART:20261230T200000\r\n/);assert.match(ics,/RRULE:FREQ=DAILY/);assert.doesNotMatch(ics,/Rp|amount|wallet|fixture|synthetic/i);
console.log('PASS daily review model: exact date, excluded adjustments, shared privacy, stale digest, bounded totals, checklist, local calendar.');
