// Money, number and date formatting, hide-amounts toggle.
import { safeIcon } from './sanitize.js';
import { t as tr, lang, locale } from './i18n.js';
import { TYPES } from './model.js';
import { saveSettings, state } from './state.js';
import { $, esc } from './utils.js';
import { armAutoHide, delayLabel, hideDelay } from '../features/autohide.js';
import { ic } from '../ui/icons.js';
import { financialLogo } from '../ui/financial-picker.js';
import { render, toast } from '../ui/shell.js';

// ---------- formatting ----------
export const fmts = {};
export const nf = () => (fmts[locale()] ??= new Intl.NumberFormat(locale(), { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }));
export const num = (n) => Math.round(n).toLocaleString(locale());
export const isHidden = () => state.settings.hide || (state.settings.autoHide && !state.revealed);
export function toggleHidden() {
  if (state.settings.autoHide) {
    state.revealed = isHidden();
    if (state.settings.hide && state.revealed) { state.settings.hide = false; saveSettings(); }
  } else {
    state.settings.hide = !state.settings.hide;
    saveSettings();
  }
  armAutoHide();
  render();
  if (state.settings.autoHide && state.revealed) toast(tr('Nominal terlihat. Disembunyikan lagi setelah {s} tidak disentuh.', { s: delayLabel(hideDelay()) }));
}
export function money(n, { sign = false, force = false } = {}) {
  if (isHidden() && !force) return 'Rp <span class="hidden-amt">•••••</span>';
  const s = nf().format(Math.abs(n));
  return (n < 0 ? '−' : sign && n > 0 ? '+' : '') + s;
}
export const compact = (n) => {
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + (lang === 'en' ? 'B' : 'M');
  if (a >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + (lang === 'en' ? 'M' : 'jt');
  if (a >= 1e3) return Math.round(n / 1e3) + (lang === 'en' ? 'K' : 'rb');
  return String(Math.round(n));
};
export const monthName = (ym, month = 'long') => new Date(ym + '-01T00:00:00').toLocaleDateString(locale(), { month, year: 'numeric' });
export const monthShort = (ym) => new Date(ym + '-01T00:00:00').toLocaleDateString(locale(), { month: 'short' }).replace('.', '');
export function dayLabel(d) {
  const td = today();
  const y = shiftDay(td, -1);
  if (d === td) return tr('Hari ini');
  if (d === y) return tr('Kemarin');
  return new Date(d + 'T00:00:00').toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
export function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function shiftDay(iso, n) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function shiftMonth(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };

// soft colour pairs for category avatars and charts
export const PALETTE = ['#5f9483', '#c48a6a', '#7d8fbf', '#c9a45c', '#a7739b', '#5d9fb3', '#b86f6f', '#8a9a5b', '#9483c2', '#6aa38a', '#cf8f9a', '#7a8a8a'];
export function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
export const colorOf = (name) => PALETTE[hash(name) % PALETTE.length];
export const initials = (s) => (String(s || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('') || '?').toUpperCase();
// ---------- category & wallet icons ----------
// An emoji per category from its name (first match wins, so specific words come first).
// A user's own pick (sub.icon / group.icon in Kelola Kategori) always wins.
export const CAT_ICONS = [
  [/zakat/i, '🕌'], [/sedekah|shodaqoh|infa[qk]|wakaf/i, '🤲'], [/sosial|santunan|donasi/i, '🤝'],
  [/darurat/i, '🛡️'], [/sekolah|pendidikan|spp|kursus|buku|les\b/i, '🎓'], [/kurban|qurban/i, '🐐'],
  [/idul fitri|lebaran|thr/i, '🎁'], [/umroh|umrah|haji/i, '🕋'], [/psikolog/i, '🧠'], [/sertifikat/i, '📜'],
  [/sawah|panen|tani/i, '🌾'], [/momentum/i, '⭐'],
  [/belanja harian|dapur|sayur|pasar|groceries|sembako/i, '🛒'], [/makan|resto|kuliner|jajan|kopi|nasi/i, '🍜'],
  [/listrik|pln|token/i, '⚡'], [/gas|galon|air minum|pdam/i, '💧'], [/internet|wifi|indihome/i, '🌐'],
  [/pulsa|paket data|kuota/i, '📱'], [/transport|bensin|bbm|parkir|ojek|ojol|grab|gojek|tol\b|kendaraan|motor|mobil/i, '🚗'],
  [/sufor|susu|bayi|anak/i, '🍼'], [/kesehatan|obat|dokter|bpjs|rumah sakit|klinik|vitamin/i, '🩺'],
  [/kebutuhan bulanan|rumah tangga|sabun|toiletries/i, '🧺'], [/biaya transaksi|admin|transfer fee|biaya transfer/i, '🧾'],
  [/laundry|cuci|setrika/i, '👕'], [/langganan|digital|claude|netflix|spotify|youtube|software|\bai\b/i, '💻'],
  [/nafkah|istri/i, '💞'], [/pegangan|suami|uang saku|jajan anak/i, '👛'], [/renang/i, '🏊'],
  [/hiburan|liburan|rekreasi|wisata|bioskop|game/i, '🎉'], [/fashion|baju|pakaian|sepatu/i, '👗'],
  [/tudung|gorden|perabot|furnitur|dekorasi|tukang|renovasi|talang/i, '🛋️'], [/kontrakan|sewa|kos\b|cicilan rumah|kpr/i, '🏠'],
  [/akomodasi|hotel|perjalanan|travel|solo/i, '🧳'], [/cicilan|kredit|paylater|utang|piutang/i, '💳'],
  [/asuransi/i, '☂️'], [/kado|hadiah|bonus/i, '🎁'], [/gaji|salary|upah/i, '💰'], [/investasi|saham|reksa|emas/i, '📈'],
  [/pengembalian|refund|reimburse|cashback/i, '🔄'], [/freelance|proyek|usaha|jualan/i, '💼'],
  [/saldo awal/i, '🏁'], [/penyesuaian/i, '⚖️'], [/harian/i, '📅'], [/tabungan|saving/i, '🐷'],
  [/^kebutuhan$/i, '🏠'], [/^keinginan$/i, '✨'], [/^pemasukan$/i, '💰'], [/pengeluaran|lainnya/i, '📦'],
];
export const WALLET_ICONS = [
  [/cash|tunai|dompet/i, '💵'], [/gopay|ovo|\bdana\b|shopee|linkaja|e-?wallet|flip/i, '📱'],
  [/tabungan|saving|deposito/i, '🐷'], [/emas|gold/i, '🪙'],
  [/bsi|bca|bri|bni|mandiri|btn|cimb|jago|seabank|blu|permata|danamon|bank|rekening/i, '🏦'], [/./, '👛'],
];
export function iconOf(name) {
  if (!name) return '';
  for (const g of state.cats || []) {
    if (g.name === name && safeIcon(g.icon)) return g.icon;
    const s = g.subs?.find((x) => x.name === name && safeIcon(x.icon));
    if (s) return s.icon;
  }
  return CAT_ICONS.find(([rx]) => rx.test(name))?.[1] || '';
}
export const walletIcon = (name) => safeIcon((state.settings.walletIcons || {})[name]) || WALLET_ICONS.find(([rx]) => rx.test(name))[1];
// what goes inside an avatar: the emoji, or initials when nothing fits
export const avText = (name, wallet = false) => { const e = wallet ? walletIcon(name) : iconOf(name); const fallback = e ? `<b class="emo">${esc(e)}</b>` : esc(initials(name)); return wallet && !safeIcon((state.settings.walletIcons||{})[name]) ? financialLogo(name,fallback) : fallback; };
export function avatar(t) {
  const saving = t.type === 'transfer' && (state.cats || []).find((g) => g.name === t.category)?.type === 'transfer';
  if (t.type === 'transfer' && !saving) return `<span class="av" style="background:var(--transfer-soft);color:var(--transfer)">${ic('swap')}</span>`;
  const name = t.subcategory || t.category || TYPES[t.type];
  const c = colorOf(name);
  return `<span class="av" style="background:${c}22;color:${c}">${avText(name)}</span>`;
}

// Preserve the caret when thousands separators change.
export function formatInput(el) {
  const digits = el.value.replace(/\D/g, '');
  const after = el.value.slice(el.selectionStart).replace(/\D/g, '').length;
  el.value = digits && digits.length <= 14 ? num(Number(digits)) : digits;
  let caret = el.value.length;
  for (let n = after; n && caret; ) if (/\d/.test(el.value[--caret])) n--;
  el.setSelectionRange(caret, caret);
}
