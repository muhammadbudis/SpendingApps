// Money, number and date formatting, hide-amounts toggle.
import { t as tr, lang, locale } from './i18n.js';
import { TYPES } from './model.js';
import { saveSettings, state } from './state.js';
import { $, esc } from './utils.js';
import { armAutoHide, delayLabel, hideDelay } from '../features/autohide.js';
import { ic } from '../ui/icons.js';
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
export function avatar(t) {
  if (t.type === 'transfer') return `<span class="av" style="background:var(--transfer-soft);color:var(--transfer)">${ic('swap')}</span>`;
  const name = t.subcategory || t.category || TYPES[t.type];
  const c = colorOf(name);
  return `<span class="av" style="background:${c}22;color:${c}">${esc(initials(name))}</span>`;
}
