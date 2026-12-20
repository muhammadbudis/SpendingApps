import assert from 'node:assert/strict';
import { addDays, assetBasis, evaluate, nextAnnual, hijriLabel } from '../js/features/haul.js';
import { cleanGiving, trackerData } from '../js/core/tracker-data.js';
import { Z } from '../js/config/zakat-config.js';

const day = '2025-01-01',
  end = addDays(day, 354),
  price = 2000000;
const rows = [{ date: day, type: 'income', wallet: 'Tunai', amount: 170000000 }];
const snapshots = Array.from({ length: 355 }, (_, i) => ({
  date: addDays(day, i),
  price,
  grams: 0,
  deposits: 0,
  source: 'test',
}));
const config = trackerData({ tracker: true, snapshots });
assert.equal(evaluate(rows, config, addDays(day, 353)).amount, null);
assert.equal(evaluate(rows, config, end).amount, 4250000);
assert.equal(evaluate(rows, { ...config, snapshots: snapshots.slice(0, 354) }, end).amount, null);
const incomplete = { ...config, snapshots: [snapshots[0], snapshots[354]] };
assert.equal(evaluate(rows, incomplete, end).amount, null);
assert.equal(
  evaluate(rows, { ...incomplete, confirmed: { date: end, price, wealth: 180000000 } }, end).amount,
  4500000,
);
const moves = [
  ...rows,
  { ...rows[0], type: 'expense', amount: 1, date: addDays(day, 10) },
  { ...rows[0], amount: 1, date: addDays(day, 11) },
];
assert.equal(evaluate(moves, config, end).start, addDays(day, 11));
assert.equal(evaluate(moves, config, end).amount, null);
assert.equal(
  evaluate([...rows, { ...rows[0], date: addDays(end, 1) }], config, addDays(end, 1)).amount,
  4250000,
);
assert.equal(evaluate(rows, { ...config, excludedWallets: ['Tunai'] }, end).amount, null);
const higher = snapshots.map((s, i) => (i === 354 ? { ...s, price: price + 1 } : s));
assert.equal(evaluate(rows, { ...config, snapshots: higher }, end).amount, null);
assert.equal(assetBasis([{ kind: 'emas', goldType: 'simpanan', karat: 14, grams: 24 }]).grams, 14);
assert.equal(assetBasis([{ kind: 'emas', goldType: 'perhiasan', karat: 24, grams: 100 }]).grams, 0);
assert.equal(
  assetBasis([
    { kind: 'investasi', value: 1e9 },
    { kind: 'deposito', value: 5 },
  ]).deposits,
  5,
);
assert.equal(cleanGiving({ type: 'expense', zis: 'mal', recipient: 'Masjid' }).zis, 'infak');
assert.equal(cleanGiving({ type: 'expense', zis: 'mal', asnaf: 'Unknown' }).zis, undefined);
assert.equal(cleanGiving({ type: 'income', zis: 'infak' }).zis, undefined);
assert.equal(Z.daftarDelapanAsnaf.length, 8);
assert.match(hijriLabel(nextAnnual(day, '09-01')), /Ramadan/i);
const { default: rules } = await import('../js/shared/notify-rules.js');
const alerts = rules.compute({ items: rows, settings: { zakat: true } }, new Date(day + 'T12:00:00Z'));
assert(!alerts.some((n) => n.kind === 'zakat'));
console.log('Haul boundaries, resets, history, purity, ZIS, Hijri and notification checks OK');
