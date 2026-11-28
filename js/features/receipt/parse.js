// Receipt text -> fields. Pure functions (no DOM, no state) so they can be tested on their own.
// Works on OCR text of Indonesian and English receipts: minimarket, restaurant, SPBU, apotek, EDC slips.
//
//   parseReceipt(text, { today: '2026-11-28' }) ->
//   { total, date, time, merchant, items: [{ name, amount }], payment: { method, name }, lines }

const MONTHS = { jan: 1, feb: 2, peb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 };

// how much a line looks like "the amount to pay"
const TOTAL_KEYS = [
  [/grand\s*total|total\s*(bayar|belanja|tagihan|pembayaran|harga|akhir|transaksi)|jumlah\s*(bayar|tagihan|total)|harus\s*dibayar|net\s*total|total\s*due|amount\s*due|total\s*amount/i, 100],
  [/\b(total|jumlah|tagihan|netto|nett)\b/i, 80],
  [/sub\s*-?\s*total/i, 40],
  [/\b(tunai|cash|bayar|debit|kartu|qris|gopay|ovo|dana|shopee\s*pay|linkaja|edc|non\s*tunai|card)\b/i, 30],
];
// lines that carry a number that is never the total
const NOT_TOTAL = /kembali|change|diskon|disc\b|discount|hemat|potongan|voucher|ppn|pajak|tax|dpp|poin|point|saldo|qty|item|jml\s*item|total\s*(item|qty|disc|diskon|hemat|ppn|pajak)|anda\s*hemat|telp|tlp|phone|npwp|no\.?\s*(rek|kartu|ref|trx|trans|struk|nota)|kode|member|approval|batch|trace|tid\b|mid\b/i;
const NOT_ITEM = /harga\s*(jual|\/\s*liter|satuan)|\bliter\b|\bspbu\b|\bpb1\b|service|layanan/i;
// header / footer lines that are not the shop name
const NOT_MERCHANT = /\b(jl|jln|jalan|telp|tlp|phone|npwp|struk|receipt|kasir|cashier|tanggal|date|tgl|no\.|www|http|\.com|\.id|cabang|kota|kab|kec|rt|rw|selamat|terima\s*kasih|thank|invoice|nota|bill|order|meja|table)\b/i;
const CHAINS = /indomaret|alfamart|alfamidi|alfa\s*express|lawson|family\s*mart|circle\s*k|superindo|hypermart|giant|lotte\s*mart|transmart|carrefour|hero|ranch\s*market|farmers\s*market|tip\s*top|yogya|borma|griya|lulu|aeon|grand\s*lucky|foodmart|pertamina|shell|bp\b|vivo|kfc|mcdonald'?s?|mcd|burger\s*king|pizza\s*hut|hokben|solaria|richeese|a&w|starbucks|janji\s*jiwa|kopi\s*kenangan|fore\s*coffee|chatime|mixue|point\s*coffee|apotek\s*k-?24|kimia\s*farma|century|guardian|watsons|ace\s*hardware|informa|ikea|mr\.?\s*d\.?i\.?y|gramedia|uniqlo|matahari|ramayana|miniso|daiso|pln|tokopedia|shopee|grab|gojek/i;

// "Rp 25.000", "25,000", "25.000,00", "125000"
const AMOUNT = /(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,9})(?:[.,]\d{2})?(?![\d.,]*\d)/gi;

const clean = (s) => s.replace(/[|_~`'"]+/g, ' ').replace(/\s+/g, ' ').trim();

// a date or a time on a line looks like an amount ("12.11.2026", "2026"): blank them first
const DATE_RX = [
  /\b(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})\b/,
  /\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/,
  /\b(\d{1,2})\s*[-/ ]?\s*(jan|feb|peb|mar|apr|mei|may|jun|jul|agu|agt|aug|sep|okt|oct|nov|nop|des|dec)[a-z]*\.?\s*[-/ ]?\s*(\d{2,4})\b/i,
];
const TIME_RX = /\b([01]?\d|2[0-3])[:.]([0-5]\d)(?:[:.]([0-5]\d))?\b/;
const stripDateTime = (s) => {
  const out = DATE_RX.reduce((o, rx) => o.replace(new RegExp(rx.source, 'gi'), ' '), s);
  return out.replace(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/g, ' ');
};

export function amountsIn(line) {
  const out = [];
  for (const m of stripDateTime(line).matchAll(AMOUNT)) {
    const v = Number(m[1].replace(/[.,]/g, ''));
    if (v >= 100 && v < 100_000_000) out.push(v);
  }
  return out;
}

const pad = (n) => String(n).padStart(2, '0');
function validDate(y, m, d, todayStr) {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31) return '';
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  const t = new Date(todayStr + 'T00:00:00');
  const dt = new Date(iso + 'T00:00:00');
  if (Number.isNaN(dt.getTime()) || dt.getDate() !== d) return '';
  const days = (t - dt) / 864e5;
  return days >= -1 && days <= 730 ? iso : ''; // not in the future, not older than 2 years
}
export function findDate(text, todayStr) {
  for (const line of text.split('\n')) {
    let m = line.match(DATE_RX[0]);
    if (m) { const d = validDate(+m[1], +m[2], +m[3], todayStr); if (d) return d; }
    m = line.match(DATE_RX[1]);
    if (m) { const d = validDate(+m[3], +m[2], +m[1], todayStr) || validDate(+m[3], +m[1], +m[2], todayStr); if (d) return d; } // dd/mm, else US mm/dd
    m = line.match(DATE_RX[2]);
    if (m) { const d = validDate(+m[3], MONTHS[m[2].toLowerCase().slice(0, 3)], +m[1], todayStr); if (d) return d; }
  }
  return '';
}
export function findTime(text) {
  const lines = text.split('\n');
  // "14:05" anywhere, else "14.05" on the line that has the date
  for (const l of lines) { const m = stripDates(l).match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/); if (m) return `${pad(+m[1])}:${m[2]}`; }
  const dated = lines.find((l) => DATE_RX.some((rx) => rx.test(l)));
  const m = dated && stripDates(dated).match(TIME_RX);
  return m ? `${pad(+m[1])}:${m[2]}` : '';
}
const stripDates = (s) => DATE_RX.reduce((out, rx) => out.replace(new RegExp(rx.source, 'gi'), ' '), s);

export function findMerchant(lines) {
  const head = lines.slice(0, 8);
  for (const l of head) { const m = l.match(CHAINS); if (m) return titleCase(m[0].replace(/\s+/g, ' ')); }
  for (const l of head) {
    const letters = (l.match(/[a-z]/gi) || []).length;
    if (letters >= 3 && letters / l.length > 0.55 && !NOT_MERCHANT.test(l) && !amountsIn(l).length) return titleCase(l.replace(/[^a-z0-9&'. -]/gi, ' ').replace(/\s+/g, ' ').trim()).slice(0, 40);
  }
  return '';
}
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\bMcd\b/, 'McD').replace(/\bKfc\b/, 'KFC').replace(/\bPln\b/, 'PLN').replace(/\bK-?24\b/i, 'K24');

export function findPayment(text) {
  const t = text.toLowerCase();
  const wallet = t.match(/\b(gopay|go-pay|ovo|dana|shopee\s*pay|spay|linkaja|flip)\b/);
  if (wallet) return { method: 'ewallet', name: wallet[1].replace(/[\s-]/g, '').replace('spay', 'shopeepay') };
  const qris = /\bqris\b/.test(t);
  const bank = t.match(/\b(bca|bri|bni|mandiri|bsi|btn|cimb|permata|danamon|jago|seabank|blu|ocbc|maybank|mega)\b/);
  if (bank) return { method: qris ? 'qris' : 'card', name: bank[1] };
  if (qris) return { method: 'qris', name: '' };
  if (/\b(debit|kartu|edc|card|visa|master\s*card|kredit|credit)\b/.test(t) && !/non\s*tunai\s*0\b/.test(t)) return { method: 'card', name: '' };
  if (/\b(tunai|cash)\b/.test(t) && !/non\s*-?\s*tunai/.test(t)) return { method: 'cash', name: '' };
  return { method: '', name: '' };
}

// item lines: some words then a price, above the total line
function findItems(lines, totalIdx) {
  const items = [];
  const end = totalIdx >= 0 ? totalIdx : lines.length;
  for (const l of lines.slice(0, end)) {
    const a = amountsIn(l);
    if (!a.length || NOT_TOTAL.test(l) || NOT_ITEM.test(l) || TOTAL_KEYS.some(([rx]) => rx.test(l))) continue;
    const name = stripDateTime(l).replace(AMOUNT, ' ').replace(/\b\d+\s*[x@]\s*|\bx\s*\d+\b|\b\d+([.,]\d+)?\s*(ml|ltr|l|kg|gr|g|pcs|pc|bks)\b/gi, ' ').replace(/[^a-z&/ -]/gi, ' ').replace(/\s+/g, ' ').trim();
    if ((name.match(/[a-z]/gi) || []).length < 3 || NOT_MERCHANT.test(name)) continue;
    items.push({ name: titleCase(name).slice(0, 40), amount: a.at(-1) });
  }
  return items.slice(0, 40);
}

export function findTotal(lines) {
  let best = { score: 0, amount: 0, idx: -1 };
  lines.forEach((l, i) => {
    if (NOT_TOTAL.test(l) && !/grand\s*total|total\s*bayar/i.test(l)) return;
    const key = TOTAL_KEYS.find(([rx]) => rx.test(l));
    if (!key) return;
    // the amount is on this line, or alone on the next one
    let a = amountsIn(l);
    if (!a.length && lines[i + 1] && !TOTAL_KEYS.some(([rx]) => rx.test(lines[i + 1]))) a = amountsIn(lines[i + 1]);
    if (!a.length) return;
    const amount = a.at(-1);
    if (key[1] > best.score || (key[1] === best.score && amount > best.amount)) best = { score: key[1], amount, idx: i };
  });
  // paid cash minus change, when no "total" line could be read
  const paid = lines.find((l) => /\b(tunai|cash|bayar)\b/i.test(l) && !/kembali/i.test(l));
  const change = lines.find((l) => /kembali|change/i.test(l));
  if (best.score < 80 && paid && change) {
    const p = amountsIn(paid).at(-1) || 0, c = amountsIn(change).at(-1) || 0;
    if (p > c && c >= 0) return { amount: p - c, idx: lines.indexOf(paid), how: 'cash' };
  }
  if (best.amount) return { amount: best.amount, idx: best.idx, how: best.score >= 80 ? 'total' : 'guess' };
  // last resort: the largest number that is not a phone / card / change line
  const all = lines.flatMap((l, i) => (NOT_TOTAL.test(l) ? [] : amountsIn(l).map((v) => ({ v, i }))));
  const top = all.sort((a, b) => b.v - a.v)[0];
  return top ? { amount: top.v, idx: top.i, how: 'guess' } : { amount: 0, idx: -1, how: '' };
}

export function parseReceipt(text, { today } = {}) {
  const todayStr = today || new Date().toISOString().slice(0, 10);
  const lines = String(text || '').split(/\r?\n/).map(clean).filter((l) => l.length > 1);
  const joined = lines.join('\n');
  const total = findTotal(lines);
  return {
    total: total.amount,
    totalHow: total.how, // 'total' = read from a TOTAL line, 'cash' = paid - change, 'guess' = largest number
    date: findDate(joined, todayStr),
    time: findTime(joined),
    merchant: findMerchant(lines),
    items: findItems(lines, total.idx),
    payment: findPayment(joined),
    lines,
  };
}
