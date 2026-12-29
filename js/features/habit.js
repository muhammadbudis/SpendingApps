// Neutral recording coverage and weekly review, with quick entries from frequent records.
import { lang, locale, t as tr } from '../core/i18n.js';
import { colorOf, money, compact, initials, isHidden, shiftDay, today, avText } from '../core/format.js';
import { isAdjustment, state } from '../core/state.js';
import { groupType } from './budget-model.js';
import { reviewWeek, weeklyActions } from './weekly-review.js';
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

const reviewCopy = (id, en) => lang === 'en' ? en : id;
const reviewDate = d => new Date(d + 'T12:00:00').toLocaleDateString(locale(), { day:'numeric', month:'short', year:'numeric' });
function weekTotal(period, label, scale, current=false) {
  return `<div class="week-stat"><small>${label}</small><b>${period.recordedDays ? money(period.total) : reviewCopy('Belum tercatat','No records')}</b>
    <span>${esc(reviewDate(period.start))} – ${esc(reviewDate(period.end))}</span>
    ${scale? `<div class="week-bar" aria-hidden="true"><i class="${current?'current':'previous'}" style="width:${Math.min(100,period.total/scale*100)}%"></i></div>` : ''}<span>${period.count} ${reviewCopy('pengeluaran tercatat','recorded expenses')} · ${period.recordedDays}/7 ${reviewCopy('hari dicatat','days recorded')}</span></div>`;
}
function actionHtml(a, index, monthlyGroups, debtPlan) {
  const name = esc(tr(a.name || ''));
  const amount = a.amount == null ? '' : money(a.amount);
  const budgetLink = ['budgetOver','budgetNear','budgetMissing','budgetStart','savingCheck','debtStart','debtCheck'].includes(a.kind);
  const href = budgetLink ? '#budgets' : '#tx';
  const [title, text] = ({
    budgetOver: [reviewCopy('Tinjau anggaran yang terlampaui', 'Review an exceeded budget'),
      reviewCopy(`Alokasi ${name} bulan ini terlampaui ${amount}. Tinjau belanja yang bisa ditunda tanpa mengganggu kebutuhan pokok.`, `${name} is over its monthly allocation by ${amount}. Check what can be postponed without affecting essentials.`)],
    budgetNear: [reviewCopy('Jaga sisa anggaran', 'Protect the remaining budget'),
      reviewCopy(`Sisa alokasi ${name} bulan ini ${amount}. Cek kebutuhan sampai akhir bulan.`, `${name} has ${amount} left this month. Check needs through the end of the month.`)],
    budgetMissing: [reviewCopy('Atur batas kategori', 'Set a category limit'),
      reviewCopy(`Belum ada alokasi untuk ${name} bulan ini. Tambahkan anggaran sesuai rencana.`, `There is no allocation for ${name} this month. Add a budget based on your plan.`)],
    budgetStart: [reviewCopy('Siapkan anggaran bulan ini', 'Prepare this month’s budget'),
      reviewCopy('Pisahkan kebutuhan, tabungan, cicilan dan dana berbagi.', 'Separate spending, savings, debt repayments and giving.')],
    spendingCheck: [reviewCopy('Cocokkan catatan minggu ini', 'Check this week’s records'),
      reviewCopy('Periksa transaksi dan kategori agar tidak ada pengeluaran yang terlewat.', 'Review your transactions and categories to see if anything is missing.')],
    debtStart: [reviewCopy('Rencanakan cicilan', 'Plan your debt payments'),
      reviewCopy('Ada saldo utang tercatat. Cocokkan kewajiban dan tanggal jatuh tempo sebelum menyisihkan dana.', 'Recorded debt remains. Check obligations and due dates before reserving money.')],
    debtCheck: [reviewCopy('Tinjau rencana cicilan', 'Review your repayment plan'),
      reviewCopy(`Target pencatatan cicilan bulan ini masih kurang ${amount}. Cocokkan dengan saldo utang dan jadwal jatuh tempo.`, `Recorded repayments are ${amount} below this month’s target. Check the debt balance and due dates.`)],
    savingCheck: [reviewCopy('Tinjau target tabungan', 'Review your savings target'),
      reviewCopy(`Target ${name} masih kurang ${amount}. Sisihkan hanya jika kebutuhan dan cicilan aman.`, `${name} is ${amount} short of its target. Set aside funds only if essentials and repayments are covered.`)],
  })[a.kind];
  const icon=a.kind==='budgetOver'?'alert':a.kind.startsWith('debt')?'clock':a.kind==='savingCheck'?'piggy':budgetLink?'target':'list';
  const target = a.kind === 'debtCheck' ? debtPlan : a.kind === 'savingCheck' ? monthlyGroups.get(a.name) : 0;
  const recorded = target - (a.amount ?? 0);
  const progressLabel = a.kind === 'debtCheck' ? reviewCopy('Cicilan tercatat bulan ini','Recorded repayments this month') : reviewCopy('Tabungan tercatat bulan ini','Recorded savings this month');
  const progress = target > 0 && Number.isFinite(recorded) && recorded >= 0 && (a.kind === 'debtCheck' || a.kind === 'savingCheck') ? `<span class="week-progress"><small>${progressLabel}: ${money(recorded)} / ${money(target)}</small><progress aria-label="${progressLabel}" value="${recorded}" max="${target}"></progress></span>` : '';
  const cta = budgetLink ? reviewCopy('Buka anggaran','Open budgets') : reviewCopy('Buka transaksi','Open transactions');
  return `<a class="week-action ${index===0?'week-action-first':''}" data-kind="${a.kind}" href="${href}" ${budgetLink ? '' : 'data-week-tx'}><i class="week-action-icon">${ic(icon)}</i><span>${index===0?`<em class="week-step-label">${reviewCopy('Mulai dari sini','Start here')}</em>`:''}<b>${title}</b><small>${text}</small>${progress}<strong class="week-action-cta">${cta}</strong></span>${ic('right')}</a>`;
}
function reviewHtml(asOf) {
  const review = reviewWeek(state.items, asOf);
  const { current, previous, change } = review;
  const month = asOf.slice(0, 7);
  const groups = new Map();
  for (const [key, amount] of Object.entries(state.mbudgets[month] || {})) {
    const name = key.split('::')[0];
    groups.set(name, (groups.get(name) || 0) + amount);
  }
  const actions = weeklyActions({
    items: state.items, asOf, review, budgets: [...groups].map(([name, amount]) => ({name, amount, type:groupType(name)})),
    assets:state.assets, debtPlan:state.budgetDebtPlans[month] || 0, alertAt:state.settings.alertAt
  });
  const hidden = isHidden();
  const scale = !hidden && current.recordedDays && previous.recordedDays ? Math.max(current.total,previous.total) : 0;
  const comparison = change == null
    ? reviewCopy('Belum cukup catatan pengeluaran untuk membandingkan kedua periode.', 'Not enough recorded expenses to compare the two windows.')
    : change === 0 ? reviewCopy('Total pengeluaran tercatat sama.', 'Recorded expense totals are the same.')
      : reviewCopy(`Pengeluaran tercatat ${money(Math.abs(change))} ${change > 0 ? 'lebih tinggi' : 'lebih rendah'} dari 7 hari sebelumnya.`, `Recorded spending is ${money(Math.abs(change))} ${change > 0 ? 'higher' : 'lower'} than the previous 7 days.`);
  return `<details id="week-review" class="weekly-review">
    <summary>${reviewCopy('Tinjau 7 hari terakhir','Review the last 7 days')}</summary>
    <div class="week-body">
      <div class="week-totals">${weekTotal(current,reviewCopy('7 hari terakhir','Last 7 days'),scale,true)}${weekTotal(previous,reviewCopy('7 hari sebelumnya','Previous 7 days'),scale)}</div>
      <p class="small muted">${reviewCopy('Hanya berdasarkan transaksi yang dicatat. Hari ini mungkin belum lengkap. Transfer, saldo awal, dan penyesuaian utang/saldo tidak dihitung sebagai belanja.', 'Based on recorded transactions only. Today may be incomplete. Transfers, opening balances and debt/balance adjustments are not counted as spending.')}</p>
      ${hidden ? `<p class="small muted">${reviewCopy('Tampilkan nominal untuk melihat perbandingan, kategori terbesar, dan langkah berikutnya.', 'Show amounts to see the comparison, top category and next steps.')}</p>`
        : `<p class="week-comparison">${comparison}</p>
        ${current.top ? `<div class="week-largest"><small>${reviewCopy('Kategori pengeluaran terbesar','Largest spending category')}</small><b>${esc(tr(current.top.name || reviewCopy('Tanpa kategori','Uncategorised')))}</b><strong>${money(current.top.amount)}</strong></div>` : ''}
        ${actions.length ? `<div class="week-actions"><h3>${reviewCopy('Langkah berikutnya','Next steps')}</h3><p class="small muted">${reviewCopy('Pilih satu langkah yang paling berguna minggu ini.','Choose one useful step for this week.')}</p>${actions.map((a,index)=>actionHtml(a,index,groups,state.budgetDebtPlans[month] || 0)).join('')}</div>` : `<p class="small muted">${reviewCopy('Belum ada saran khusus dari catatan ini. Cocokkan transaksi terlebih dahulu.','No specific suggestion from these records yet. Start by checking transactions.')}</p>`}`}
      <a class="link week-tx-link" href="#tx" data-week-tx>${reviewCopy('Lihat transaksi 7 hari terakhir','See transactions of the last 7 days')} ${ic('right')}</a>
      <div class="week-calendar"><p class="small muted">${reviewCopy('Pengingat mingguan opsional mulai besok. Impor ke kalender tanpa nominal.', 'Optional weekly reminder starting tomorrow. No amounts included.')}</p>
      <button type="button" class="btn soft" id="review-ics">${reviewCopy('Unduh pengingat','Download reminder')}</button></div>
    </div>
  </details>`;
}

export function habitCard() {
  if (!state.items.length) return '';
  const s = streakInfo();
  const quick = quickTemplates();
  const wd = (d) => new Date(d + 'T00:00:00').toLocaleDateString(locale(), { weekday: 'short' }).replace('.', '').slice(0, 3);

  const coverage = s.week.filter(d => d.on).length;
  const msg = s.doneToday ? reviewCopy('Hari ini sudah ada catatan.','You have records for today.')
    : reviewCopy('Belum ada catatan hari ini. Tidak apa-apa jika memang tidak ada transaksi.','No records today. That is fine if there were no transactions.');
  return `<section class="card habit">
    <div class="hb-top">
      <span class="hb-mark" aria-hidden="true">${ic('calendar')}</span>
      <div class="hb-txt"><b class="hb-title">${reviewCopy('Aktivitas tercatat','Recorded activity')} &middot; ${coverage}/7 ${reviewCopy('hari','days')}</b><small>${msg}</small></div>
    </div>
    <div class="hb-week">${s.week.map((d) => `<button type="button" class="hb-day ${d.on ? 'on' : ''} ${d.today ? 'today' : ''}" data-hday="${d.day}" data-on="${d.on}" aria-label="${esc(reviewDate(d.day))}: ${d.on ? reviewCopy('Lihat catatan','View records') : reviewCopy('Tambah catatan bila ada','Add a record if needed')}" title="${esc(reviewDate(d.day))}">
      <small>${esc(wd(d.day))}</small><i>${d.on ? ic('check') : Number(d.day.slice(8))}</i></button>`).join('')}</div>
    <p class="small muted hb-note">${reviewCopy('Ketuk tanggal untuk melihat atau menambahkan catatan. Hari kosong tidak memastikan ada atau tidaknya transaksi.','Tap a date to view or add records. A blank day does not tell us whether you forgot or had no spending.')}</p>
    ${reviewHtml(today())}
    ${quick.length ? `<div class="hb-quick"><span class="flabel">${tr('Catat cepat')}</span><div class="tchips">${quick.map((q, i) => {
      const name = q.subcategory || q.category; const c = colorOf(name);
      return `<button type="button" class="tchip" data-quick="${i}"><i class="mini" style="background:${c}22;color:${c}">${avText(name)}</i>${esc(name)}${isHidden() ? '' : `<span class="q-amt ${q.type === 'income' ? 'pos' : ''}">${compact(q.amount)}</span>`}</button>`;
    }).join('')}</div></div>` : ''}
  </section>`;
}
