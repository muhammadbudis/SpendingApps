// Laporan (reports) page.
import { t as tr, lang } from '../core/i18n.js';
import { main } from '../app.js';
import { colorOf, dayLabel, initials, isHidden, money, monthName, monthShort, nf, num, shiftDay, shiftMonth, today } from '../core/format.js';
import { toCsv } from '../core/model.js';
import { inPeriod, monthsIn, periodFor, periodLabel, periodStats, previousPeriod } from '../core/periods.js';
import { isExpense, latestMonth, months, monthStats, state, sum } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { adjustCard } from '../features/account.js';
import { healthCard } from '../features/health.js';
import { resetFilter } from './transactions.js';
import { ic } from '../ui/icons.js';
import { emptyState, importBtn, render, route, toast } from '../ui/shell.js';
import { bindTxRows, donutCard, txRow } from '../ui/widgets.js';

// ---------- reports ----------
export function ensurePeriod() {
  if (!state.period) state.period = periodFor('month', latestMonth());
}
export function exportPeriod() {
  const list = route === 'reports' && state.period ? inPeriod(state.period) : state.items;
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([toCsv(list)], { type: 'text/csv;charset=utf-8' })),
    download: `catatan-belanja-${state.period?.from || ''}_${state.period?.to || today()}.csv`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  toast(tr('{n} transaksi diekspor', { n: num(list.length) }));
}
export function openPeriodSheet() {
  const sheet = $('#sheet');
  const p = state.period;
  const presets = [['month', 'Bulan ini'], ['lastmonth', 'Bulan lalu'], ['3m', '3 bulan terakhir'], ['ytd', 'Tahun ini'], ['12m', '12 bulan terakhir'], ['all', 'Semua waktu']];
  sheet.innerHTML = `<form class="sheet-in" method="dialog"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Pilih periode')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <div class="pick">${presets.map(([k, l]) => `<button type="button" data-preset="${k}" aria-pressed="${p.preset === k && (k !== 'month' || p.month === today().slice(0, 7))}">${tr(l)}</button>`).join('')}</div>
    <div class="field"><span>${tr('Per bulan')}</span><div class="pick">${months().slice(0, 12).map((m) => `<button type="button" data-month="${m}" aria-pressed="${p.preset === 'month' && p.month === m}">${monthName(m, 'short')}</button>`).join('')}</div></div>
    <div class="row"><label class="field"><span>${tr('Dari tanggal')}</span><input type="date" id="pfrom" value="${p.from}"></label>
      <label class="field"><span>${tr('Sampai tanggal')}</span><input type="date" id="pto" value="${p.to}"></label></div>
    <button type="button" class="btn primary block" id="papply">${tr('Terapkan rentang')}</button></form>`;
  const done = (np) => { state.period = np; sheet.close(); render(); };
  $('[data-close]', sheet).onclick = () => sheet.close();
  $$('[data-preset]', sheet).forEach((b) => b.onclick = () => done(periodFor(b.dataset.preset, b.dataset.preset === 'month' ? today().slice(0, 7) : undefined)));
  $$('[data-month]', sheet).forEach((b) => b.onclick = () => done(periodFor('month', b.dataset.month)));
  $('#papply', sheet).onclick = () => done(periodFor('custom', { from: $('#pfrom', sheet).value, to: $('#pto', sheet).value }));
  sheet.showModal();
}

export function renderReports(page) {
  if (!state.items.length) { page.innerHTML = emptyState('Belum ada data', 'Laporan akan muncul setelah ada transaksi.', importBtn()); return; }
  ensurePeriod();
  const p = state.period;
  const s = periodStats(p);
  const prev = periodStats(previousPeriod(p));
  const exps = s.items.filter(isExpense);
  const delta = (cur, old, goodWhenDown) => {
    if (!old) return '';
    const d = (cur - old) / old;
    const good = goodWhenDown ? d <= 0 : d >= 0;
    return `<span class="delta ${good ? 'pos' : 'neg'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(d * 100))}% ${tr('vs periode sebelumnya')}</span>`;
  };
  const ms = months();
  const canPrev = p.preset === 'month' && ms.includes(shiftMonth(p.month, -1));
  const canNext = p.preset === 'month' && shiftMonth(p.month, 1) <= today().slice(0, 7) && (ms.includes(shiftMonth(p.month, 1)) || shiftMonth(p.month, 1) === today().slice(0, 7));

  // groups with subcategories
  const groups = new Map();
  for (const t of exps) {
    const g = t.category || tr('Tanpa kategori');
    if (!groups.has(g)) groups.set(g, new Map());
    const sub = t.subcategory || g;
    groups.get(g).set(sub, (groups.get(g).get(sub) || 0) + t.amount);
  }
  const groupHtml = [...groups.entries()]
    .map(([g, subs]) => ({ g, subs: [...subs.entries()].sort((a, b) => b[1] - a[1]), total: [...subs.values()].reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total)
    .map(({ g, subs, total }) => `<div class="card"><div class="card-head"><h2>${esc(g)}</h2><b>${money(total)}</b></div>
      ${subs.map(([name, val]) => {
        const c = colorOf(name);
        const n = exps.filter((t) => (t.subcategory || g) === name && (t.category || tr('Tanpa kategori')) === g).length;
        return `<button class="cat-row" data-sub="${esc(name)}" data-cat="${esc(g)}"><span class="av" style="background:${c}22;color:${c}">${esc(initials(name))}</span>
        <span class="main"><span class="top"><span class="nm">${esc(name)}</span><b>${money(val)}</b></span>
        <span class="progress" style="display:block"><i style="width:${(val / subs[0][1]) * 100}%;background:${c}"></i></span>
        <span class="meta"><span>${Math.round((val / s.expense) * 100)}% ${tr('dari total')}</span><span>${tr('{n} transaksi', { n })}</span></span></span></button>`;
      }).join('')}</div>`).join('');

  // time chart: daily if ≤ 62 days, otherwise monthly
  const days = Math.round((new Date(p.to) - new Date(p.from)) / 86400000) + 1;
  let chart;
  if (days <= 62) {
    const arr = Array.from({ length: days }, (_, i) => { const d = shiftDay(p.from, i); return { d, v: sum(exps.filter((t) => t.date === d)) }; });
    const max = Math.max(1, ...arr.map((x) => x.v));
    const peak = arr.reduce((a, b) => (b.v > a.v ? b : a), arr[0]);
    chart = `<div class="card"><div class="card-head"><h2>${tr('Pengeluaran harian')}</h2></div>
      <div class="daily">${arr.map((x) => `<i class="${x.v ? '' : 'zero'}" style="height:${x.v ? Math.max(4, (x.v / max) * 100) : 2}%" title="${x.d}: ${isHidden() ? '' : nf().format(x.v)}"></i>`).join('')}</div>
      <div class="axis"><span>${Number(p.from.slice(8))}</span><span>${Number(p.to.slice(8))}</span></div>
      ${peak.v ? `<p class="muted small" style="margin-top:10px">${tr('Hari paling boros: {d} ({x})', { d: dayLabel(peak.d), x: money(peak.v) })}</p>` : ''}</div>`;
  } else {
    const list = monthsIn(p).slice(-24).map((m) => { const st = monthStats(m); return { m, inc: st.income, exp: st.expense }; });
    const max = Math.max(1, ...list.flatMap((x) => [x.inc, x.exp]));
    chart = `<div class="card"><div class="card-head"><h2>${tr('Pemasukan vs pengeluaran')}</h2></div>
      <div class="bars">${list.map((x) => `<div class="col" data-month="${x.m}" title="${monthName(x.m)}"><div class="stack"><i class="inc" style="height:${(x.inc / max) * 100}%"></i><i class="exp" style="height:${(x.exp / max) * 100}%"></i></div><small>${monthShort(x.m)}</small></div>`).join('')}</div>
      <div class="chart-legend"><span><i style="background:var(--income)"></i>${tr('Pemasukan')}</span><span><i style="background:var(--expense)"></i>${tr('Pengeluaran')}</span></div></div>`;
  }
  const top = [...exps].sort((a, b) => b.amount - a.amount).slice(0, 5);
  const activeDays = Math.min(days, Math.round((new Date(Math.min(new Date(p.to), new Date(today()))) - new Date(p.from)) / 86400000) + 1);

  page.innerHTML = `
    <div class="period-bar">
      ${p.preset === 'month' ? `<button class="icon-btn" id="pprev" ${canPrev ? '' : 'disabled'} aria-label="${tr('Bulan sebelumnya')}">${ic('left')}</button>` : ''}
      <button class="period-btn" id="pbtn">${ic('calendar')}<span>${esc(periodLabel(p))}</span>${ic('down')}</button>
      ${p.preset === 'month' ? `<button class="icon-btn" id="pnext" ${canNext ? '' : 'disabled'} aria-label="${tr('Bulan berikutnya')}">${ic('right')}</button>` : ''}
    </div>
    ${healthCard(p)}
    <div class="stats four big-stats">
      <div class="stat"><span>${tr('Yang ditabung')}</span><b class="pos">${money(s.saved)}</b>${delta(s.saved, prev.saved, false)}</div>
      <div class="stat"><span>${tr('Rasio menabung')}</span><b class="pos">${s.income ? (s.ratio * 100).toFixed(1).replace('.', lang === 'en' ? '.' : ',') : 0}%</b><span class="delta muted">${tr('dari pemasukan')}</span></div>
      <div class="stat"><span>${ic('down')}${tr('Pemasukan')}</span><b>${money(s.income)}</b>${delta(s.income, prev.income, false)}</div>
      <div class="stat"><span>${ic('up')}${tr('Pengeluaran')}</span><b>${money(s.expense)}</b>${delta(s.expense, prev.expense, true)}</div>
    </div>
    ${adjustCard(s.items)}
    ${s.expense ? `<div class="insight"><span class="mi">${ic('spark')}</span><p>${tr('Rata-rata {avg} per hari selama {n} hari. Selisih pemasukan dan pengeluaran {net}.', {
      avg: `<b>${money(s.expense / Math.max(1, activeDays))}</b>`, n: activeDays, net: `<b class="${s.net < 0 ? 'neg' : 'pos'}">${money(s.net, { sign: true })}</b>`,
    })}</p></div>` : ''}
    <div class="grid-2"><div class="col">
      ${donutCard(exps, 'Komposisi pengeluaran')}
      ${chart}
      ${top.length ? `<div class="card"><div class="card-head"><h2>${tr('Pengeluaran terbesar')}</h2></div><div class="tx-list" style="box-shadow:none;margin:0 -18px -18px;border-radius:0 0 var(--r-lg) var(--r-lg)">${top.map(txRow).join('')}</div></div>` : ''}
    </div><div class="col">
      ${groupHtml || `<div class="card"><p class="muted">${tr('Tidak ada pengeluaran pada periode ini.')}</p></div>`}
    </div></div>`;
  bindTxRows(page);
  $('#pbtn').onclick = openPeriodSheet;
  $('#pprev')?.addEventListener('click', () => { state.period = periodFor('month', shiftMonth(p.month, -1)); render(); });
  $('#pnext')?.addEventListener('click', () => { state.period = periodFor('month', shiftMonth(p.month, 1)); render(); });
  $$('.bars .col', page).forEach((c) => c.addEventListener('click', () => { state.period = periodFor('month', c.dataset.month); render(); }));
  $$('[data-sub]', page).forEach((b) => b.addEventListener('click', () => {
    resetFilter();
    Object.assign(state.filter, { from: p.from, to: p.to, type: 'expense', cat: b.dataset.cat, sub: b.dataset.sub === b.dataset.cat ? '' : b.dataset.sub });
    location.hash = 'tx';
  }));
}
