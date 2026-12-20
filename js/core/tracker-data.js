import { Z } from '../config/zakat-config.js';
const validDate = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const numeric = (n) => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
const priceOK = (n) => numeric(n) && n > 0 && n <= 1e9;
export function trackerData(v) {
  if (!v.tracker) return {};
  const samples = new Map();
  for (const s of Array.isArray(v.snapshots) ? v.snapshots : []) {
    if (validDate(s?.date) && priceOK(s.price) && numeric(s.deposits) && numeric(s.grams))
      samples.set(s.date, {
        date: s.date,
        price: s.price,
        deposits: s.deposits,
        grams: s.grams,
        source: String(s.source || '').slice(0, 60),
      });
  }
  const c = v.confirmed;
  return {
    tracker: true,
    snapshots: [...samples.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-1100),
    tanggalZakatTahunan: /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|30)$/.test(v.tanggalZakatTahunan)
      ? String(v.tanggalZakatTahunan)
      : Z.tanggalZakatTahunan,
    manualDate: validDate(v.manualDate) ? v.manualDate : '',
    confirmed:
      validDate(c?.date) && priceOK(c.price) && numeric(c.wealth)
        ? { date: c.date, price: c.price, wealth: c.wealth }
        : null,
    suggestion: numeric(v.suggestion) ? Math.min(v.suggestion, 1e13) : 0,
    excludedWallets: Array.isArray(v.excludedWallets)
      ? v.excludedWallets.filter((w) => typeof w === 'string').slice(0, 1000)
      : [],
  };
}
export function cleanGiving(t) {
  if (t.type !== 'expense' || typeof t.zis !== 'string' || !Object.hasOwn(Z.kategori, t.zis)) return {};
  const recipient = String(t.recipient || '')
    .trim()
    .slice(0, 120);
  const zis = /masjid|mushola|musala/i.test(recipient) ? 'infak' : t.zis;
  const asnaf = ['mal', 'fitrah'].includes(zis) ? t.asnaf : '';
  if (['mal', 'fitrah'].includes(zis) && !Z.daftarDelapanAsnaf.includes(asnaf)) return {};
  return { zis, recipient, asnaf, haulRef: zis === 'mal' && validDate(t.haulRef) ? t.haulRef : '' };
}
