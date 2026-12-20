import { Z } from '../config/zakat-config.js';

export const addDays = (day, n) =>
  new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const hijri = new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
  timeZone: 'UTC',
  day: '2-digit',
  month: '2-digit',
});
export const hijriLabel = (d) => hijri.format(new Date(d + 'T12:00:00Z'));
const annualCache = new Map();
export function nextAnnual(today, target) {
  if (!target) return '';
  const key = today + target;
  if (!annualCache.has(key)) {
    // A 30th day may not occur this year. Do not silently move it.
    for (let i = 0; i < 1100; i++) {
      const d = addDays(today, i);
      const p = Object.fromEntries(parts.formatToParts(new Date(d)).map((x) => [x.type, x.value]));
      if (p.month + '-' + p.day === target) {
        annualCache.set(key, d);
        break;
      }
    }
  }
  return annualCache.get(key) || '';
}

export function assetBasis(assets) {
  let grams = 0,
    deposits = 0,
    omitted = 0;
  for (const a of assets) {
    if (a.kind === 'deposito') deposits += Math.max(0, a.value);
    else if (
      a.kind === 'emas' &&
      ['simpanan', 'batangan', 'dinar'].includes(a.goldType) &&
      a.grams > 0 &&
      Number.isFinite(+a.grams) &&
      a.karat > 0 &&
      a.karat <= Z.karatMurni
    ) {
      grams += (a.grams * a.karat) / Z.karatMurni;
    } else omitted++;
  }
  return { grams, deposits, omitted };
}

// [PERLU VALIDASI] Penggabungan harta, jeda histori dan evaluasi per hari.
// Replay wallet movements by date. Recalculate observed days after backdated edits.
// Never backfill historical prices or holdings using today's price or assets.
export function evaluate(items, config, today) {
  const rows = items.filter((t) => t.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const wallets = new Map();
  let cursor = 0,
    cash = 0;
  function post(w, delta) {
    if (!w || config.excludedWallets?.includes(w)) return;
    const old = wallets.get(w) || 0;
    wallets.set(w, old + delta);
    cash += Math.max(0, old + delta) - Math.max(0, old);
  }
  function advance(d) {
    while (cursor < rows.length && rows[cursor].date <= d) {
      const t = rows[cursor++];
      post(t.wallet, t.type === 'income' ? t.amount : -t.amount);
      if (t.type === 'transfer') post(t.toWallet, t.amount);
    }
  }
  let start = config.haulStart && config.haulStart <= today ? config.haulStart : '',
    reset = '',
    last = '',
    gap = false,
    due = '',
    assessment = null;
  const history = [];
  for (const s of config.snapshots || []) {
    if (s.date > today) continue;
    advance(s.date);
    const debt = Z.perlakuanUtang === 'dikurangi' ? config.deductibleDebt || 0 : 0;
    const wealth = Math.max(0, Math.round(cash + s.deposits + s.grams * s.price - debt));
    const nisab = Z.acuanEmasGram * s.price;
    const point = { ...s, wealth, nisab };
    history.push(point);
    if (start && s.date < start) continue;
    if (start && s.date > addDays(start, Z.hariHaul)) continue;
    if (wealth < nisab && Z.resetHaulJikaDiBawahNisab) {
      if (start) reset = s.date;
      start = '';
      gap = false;
      last = '';
      continue;
    }
    if (!start && wealth >= nisab) start = s.date;
    if (start && days(last || start, s.date) > (last ? 1 : 0)) gap = true;
    last = s.date;
    if (start && days(start, s.date) === Z.hariHaul) assessment = point;
  }
  advance(today);
  if (start) due = addDays(start, Z.hariHaul);
  if (due && today >= due && !assessment) gap = true;
  if (due && due <= today && config.confirmed?.date === due) {
    const { wealth, price } = config.confirmed;
    assessment = { date: due, wealth, price, nisab: price * Z.acuanEmasGram, source: 'Konfirmasi manual' };
    gap = false;
  }
  const amount =
    assessment && !gap && assessment.wealth >= assessment.nisab
      ? Math.round(assessment.wealth * Z.kadarZakat)
      : null;
  return { cash, start, reset, due, gap, assessment, amount, history };
}
