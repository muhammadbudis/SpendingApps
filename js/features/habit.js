// "Rajin mencatat": a daily streak, the last 7 days at a glance, and one-tap
// quick entries built from the transactions the user records most often.
import { lang, locale, t as tr } from '../core/i18n.js';
import { colorOf, money, compact, initials, isHidden, shiftDay, today, avText } from '../core/format.js';
import { isExpense, isAdjustment, state } from '../core/state.js';
import { esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';

const recordedDays = () => new Set(state.items.filter((t) => !isAdjustment(t) && t.category !== 'Saldo Awal').map((t) => t.date));

export function streakInfo() {
  const days = recordedDays();
  const td = today();
  const doneToday = days.has(td);
  // a streak still counts while today is not over: it runs up to yesterday
  let d = doneToday ? td : shiftDay(td, -1);
  let current = 0;
  while (days.has(d)) { current++; d = shiftDay(d, -1); }
  let best = 0, run = 0, prev = '';
  for (const x of [...days].sort()) { run = prev && shiftDay(prev, 1) === x ? run + 1 : 1; best = Math.max(best, run); prev = x; }
  const week = Array.from({ length: 7 }, (_, i) => { const day = shiftDay(td, i - 6); return { day, on: days.has(day), today: day === td }; });
  return { current, best: Math.max(best, current), doneToday, week };
}

// most frequent (type, category, sub) of the last 90 days, with the usual amount
export function quickTemplates(limit = 6) {
  const since = shiftDay(today(), -90);
  const m = new Map();
  for (const t of state.items) {
    if (t.date < since || isAdjustment(t) || t.type === 'transfer' || t.category === 'Saldo Awal' || !t.category) continue;
    const k = [t.type, t.category, t.subcategory || ''].join('\u0001');
    const e = m.get(k) || { type: t.type, category: t.category, subcategory: t.subcategory || '', n: 0, amounts: new Map(), wallets: new Map() };
    e.n++; e.amounts.set(t.amount, (e.amounts.get(t.amount) || 0) + 1); e.wallets.set(t.wallet, (e.wallets.get(t.wallet) || 0) + 1);
    m.set(k, e);
  }
  return [...m.values()].filter((e) => e.n >= 2).sort((a, b) => b.n - a.n).slice(0, limit).map((e) => {
    const [amount] = [...e.amounts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
    const [wallet] = [...e.wallets.entries()].sort((a, b) => b[1] - a[1])[0];
    return { type: e.type, category: e.category, subcategory: e.subcategory, wallet, amount };
  });
}

export function habitCard() {
  if (!state.items.length) return '';
  const s = streakInfo();
  const quick = quickTemplates();
  const wd = (d) => new Date(d + 'T00:00:00').toLocaleDateString(locale(), { weekday: 'short' }).replace('.', '').slice(0, 3);
  const en = lang === 'en';
  const expenses = state.items.filter(i => isExpense(i) && i.date >= s.week[0].day && i.date <= today());
  const total = expenses.reduce((sum,i) => sum+i.amount,0);
  const msg = s.doneToday ? tr('Mantap! Hari ini sudah tercatat.')
    : s.current ? tr('Catat 1 transaksi hari ini supaya rangkaian tidak putus.')
      : tr('Mulai lagi hari ini, cukup 1 transaksi.');
  return `<section class="card habit">
    <div class="hb-top">
      <span class="flame ${s.doneToday ? 'lit' : ''}">${ic('flame')}</span>
      <div class="hb-txt"><b class="hb-title">${tr('{n} hari berturut-turut', { n: s.current })}</b><small>${msg}</small></div>
      <span class="hb-best">${tr('Rekor')}<b>${tr('{n} hari', { n: s.best })}</b></span>
    </div>
    <details id="week-review">
      <summary>${en ? 'Review the last 7 days' : 'Tinjau 7 hari terakhir'}</summary>
      <p>${expenses.length} ${en ? 'expenses' : 'pengeluaran'} &middot; <b>${money(total)}</b></p>
      <a class="link" href="#tx">${tr('Lihat transaksi')}</a>
      <p class="small">${en ? 'Optional weekly reminder starting tomorrow. No amounts included.' : 'Pengingat mingguan opsional mulai besok. Impor ke kalender tanpa nominal.'}</p>
      <button class="btn soft" id="review-ics">${en ? 'Download reminder' : 'Unduh pengingat'}</button>
    </details>
    <div class="hb-week">${s.week.map((d) => `<button type="button" class="hb-day ${d.on ? 'on' : ''} ${d.today ? 'today' : ''}" data-hday="${d.day}" data-on="${d.on}" title="${d.on ? tr('Lihat transaksi') : tr('Catat untuk hari ini')}">
      <small>${esc(wd(d.day))}</small><i>${d.on ? ic('check') : Number(d.day.slice(8))}</i></button>`).join('')}</div>
    ${quick.length ? `<div class="hb-quick"><span class="flabel">${tr('Catat cepat')}</span><div class="tchips">${quick.map((q, i) => {
      const name = q.subcategory || q.category; const c = colorOf(name);
      return `<button type="button" class="tchip" data-quick="${i}"><i class="mini" style="background:${c}22;color:${c}">${avText(name)}</i>${esc(name)}${isHidden() ? '' : `<span class="q-amt ${q.type === 'income' ? 'pos' : ''}">${compact(q.amount)}</span>`}</button>`;
    }).join('')}</div></div>` : ''}
  </section>`;
}
