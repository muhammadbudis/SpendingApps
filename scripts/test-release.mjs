import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalog, offer, routePlan } from '../js/config/catalog.js';
import { requiredPlan } from '../js/config/edition.js';
import { weeklyReview } from '../js/features/calendar-reminder.js';

const read = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');
const open = Date.UTC(2030,0,1);
for (const tier of ['basic','premium']) {
  assert.equal(offer(tier,null,open),null);
  assert.equal(offer(tier,open,open-1),null);
  assert.equal(offer(tier,open,open).amount,catalog[tier].launch);
  assert.equal(offer(tier,open,open+604799999).phase,'launch');
  assert.equal(offer(tier,open,open+604800000).amount,catalog[tier].regular);
  for (const page of ['landing.html','paket.html']) {
    const html = read(page);
    assert(html.includes('data-price="'+tier+'">Rp'+catalog[tier].launch.toLocaleString('id-ID')));
    assert(html.includes('Rp'+catalog[tier].regular.toLocaleString('id-ID')));
  }
}
assert.equal(offer('legacy',open,open),null);
for (const route of ['reports','goals','calendar','family','maintenance','couple','fitrah']) {
  const basic = ['reports','goals'].includes(route);
  assert.equal(requiredPlan(route,true),basic?'Basic':'Premium');
  assert.equal(requiredPlan(route,false),'');
  assert.equal(routePlan(route,'basic'),basic?'':'Premium');
  assert.equal(routePlan(route,'premium'),'');
}
const ics = weeklyReview('2028-02-29');
assert(ics.includes('DTSTART;VALUE=DATE:20280229'));
assert(ics.includes('RRULE:FREQ=WEEKLY'));
assert.doesNotMatch(ics,/Rp|wallet|TRANSACTION/i);
const sw = read('sw.js');
for (const page of ['landing','paket','privasi']) {
  assert(read('sitemap.xml').includes('<loc>https://ragad.id/'+page+'</loc>'));
  assert(sw.includes("'"+page+".html'"));
}
for (const path of ['js/config/catalog.js','js/features/daily.js','js/features/first-budget.js','js/features/purchase.js'])
  assert(sw.includes("'"+path+"'"));
console.log('Release: access matrix, prices, calendar, sitemap and offline paths OK');
