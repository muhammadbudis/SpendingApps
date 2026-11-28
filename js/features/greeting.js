// Beranda greeting: "Selamat malam, Budi" + one short sentence that fits the moment
// (what was recorded today, a new month without a budget, the evening reminder, the weekend...).
import { t as tr, locale } from '../core/i18n.js';
import { isHidden, money, monthName, today } from '../core/format.js';
import { isExpense, state, sum } from '../core/state.js';
import * as cloud from '../services/cloud.js';
import { hasBudget } from './budget-model.js';

export function greetingTitle(now = new Date()) {
  const h = now.getHours();
  const key = h >= 4 && h < 11 ? 'Selamat pagi' : h >= 11 && h < 15 ? 'Selamat siang' : h >= 15 && h < 18 ? 'Selamat sore' : 'Selamat malam';
  const name = (cloud.getStatus().user?.displayName || '').trim().split(/\s+/)[0];
  return name ? `${tr(key)}, ${name}` : tr(key);
}

export function greetingLine(now = new Date()) {
  const td = today();
  const h = now.getHours();
  const day = Number(td.slice(8));
  const date = now.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'short' });
  const todays = state.items.filter((t) => t.date === td);
  const spent = sum(todays.filter(isExpense));
  let line;
  if (!state.items.length) line = tr('Mulai catat keuanganmu hari ini.');
  else if (todays.length) {
    line = spent && !isHidden()
      ? tr('Hari ini kamu sudah belanja {x} dari {n} transaksi.', { x: money(spent), n: todays.length })
      : tr('Sudah {n} transaksi tercatat hari ini. Mantap!', { n: todays.length });
  } else if (day <= 5 && state.settings.budgetAlerts && !hasBudget(td.slice(0, 7))) {
    line = tr('Bulan baru sudah mulai. Yuk siapkan anggaran {m}.', { m: monthName(td.slice(0, 7), 'long').split(' ')[0] });
  } else if (h >= 17 || h < 4) line = tr('Belum ada catatan hari ini. Sempatkan catat sebelum istirahat, ya.');
  else if ([0, 6].includes(now.getDay())) line = tr('Selamat menikmati akhir pekan. Jangan lupa catat belanjanya, ya.');
  else if (h < 11) line = tr('Semoga harimu lancar. Catat setiap pengeluaran supaya tetap terkendali.');
  else line = tr('Belum ada transaksi hari ini.');
  return `${date} · ${line}`;
}
