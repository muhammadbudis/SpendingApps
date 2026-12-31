import { demo } from '../config/demo.js';
import { givingReport, prepareGivingCard } from '../features/giving.js';
// Laporan (reports) page.
import { t as tr, lang } from '../core/i18n.js';
import { main } from '../app.js';
import { colorOf, dayLabel, initials, isHidden, money, monthName, monthShort, nf, num, shiftDay, shiftMonth, today, avText } from '../core/format.js';
import { toCsv } from '../core/model.js';
import { inPeriod, monthsIn, periodFor, periodLabel, periodStats, previousPeriod } from '../core/periods.js';
import { periodBar } from '../ui/period-bar.js';
import { privateEntry, isIncome, isExpense, latestMonth, months, monthStats, state, sum } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { adjustCard } from '../features/account.js';
import { resetFilter } from './transactions.js';
import { ic } from '../ui/icons.js';
import { emptyState, importBtn, render, route, toast } from '../ui/shell.js';
import { bindTxRows, donutCard, sectionPicker, txRow } from '../ui/widgets.js';
import { budgetRows, statusClass } from '../features/budget-model.js';

// ---------- budget performance: allocation vs actual per budgeted category ----------
let perfAll = false;
const PERF_TOP = 5;
function perfCard(p) {
  const byKey = new Map();
  for (const m of monthsIn(p)) {
    for (const b of budgetRows(m)) {
      if (b.saving) continue;
      const r = byKey.get(b.key) || { ...b, amount: 0, spent: 0 };
      r.amount += b.amount; r.spent += b.spent;
      byKey.set(b.key, r);
    }
  }
  const rows = [...byKey.values()].map((r) => ({ ...r, pct: r.amount ? r.spent / r.amount : 0 })).sort((a, b) => b.pct - a.pct || b.spent - a.spent);
  if (!rows.length) return '';
  const fmtPct = (x) => (x * 100).toFixed(1).replace('.', lang === 'en' ? '.' : ',') + '%';
  const shown = perfAll ? rows : rows.slice(0, PERF_TOP);
  const over = rows.filter((r) => r.pct > 1).length;
  return `<section class="card perf" id="perf">
    <div class="card-head"><h2><span class="hi">${ic('pulse')}</span>${tr('Performa anggaran')}</h2>
      <a class="link" href="#budgets">${tr('Atur anggaran')}</a></div>
    ${over ? `<p class="perf-sum">${tr('{n} dari {t} kategori melewati anggaran', { n: over, t: rows.length })}</p>` : `<p class="perf-sum ok">${tr('Semua kategori masih dalam anggaran')}</p>`}
    <div class="perf-table" role="table">
      <div class="perf-row perf-th" role="row"><span role="columnheader">${tr('Kategori')}</span><span role="columnheader">${tr('Alokasi')}</span><span role="columnheader">${tr('Realisasi')}</span><span role="columnheader">${tr('Progres')}</span><span role="columnheader">${tr('% Terpakai')}</span></div>
      ${shown.map((r) => {
        const name = r.sub || r.cat;
        const shownName = r.sub && !demo ? r.sub : tr(name);
        const c = colorOf(name);
        const cls = statusClass(r.pct, false);
        return `<button class="perf-row" role="row" data-pcat="${esc(r.cat)}" data-psub="${esc(r.sub || '')}">
          <span class="pc-name" role="cell"><span class="av" style="background:${c}22;color:${c}">${avText(name)}</span><span><b>${esc(shownName)}</b>${r.sub ? `<small>${esc(tr(r.cat))}</small>` : ''}</span></span>
          <span class="pc-alloc" role="cell"><small>${tr('Alokasi')}</small>${money(r.amount)}</span>
          <span class="pc-real" role="cell"><small>${tr('Realisasi')}</small><b>${money(r.spent)}</b></span>
          <span class="pc-bar" role="cell"><span class="progress ${cls}"><i style="width:${Math.min(100, r.pct * 100)}%"></i></span></span>
          <span class="pc-pct ${cls}" role="cell">${fmtPct(r.pct)}</span>
        </button>`;
      }).join('')}
    </div>
    ${rows.length > PERF_TOP ? `<button type="button" class="perf-more" id="perf-more">${perfAll ? tr('Tampilkan lebih sedikit') : tr('Lihat semua ({n} kategori)', { n: rows.length })}</button>` : ''}
  </section>`;
}

// ---------- reports ----------
export function ensurePeriod() {
  if (!state.period) state.period = periodFor('month', latestMonth());
}
export function exportPeriod() {
  const entries = route === 'reports' && state.period ? inPeriod(state.period) : state.items;
  const list = state.sharedWorkspace ? entries.filter(item => !privateEntry(item)) : entries;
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
    <div class="row"><label class="field"><span>${tr('Dari tanggal')}</span><input type="date" id="pfrom" value="${p.from}"></label>
      <label class="field"><span>${tr('Sampai tanggal')}</span><input type="date" id="pto" value="${p.to}"></label></div>
    <button type="button" class="btn primary block" id="papply">${tr('Terapkan rentang')}</button></form>`;
  const done = (np) => { state.period = np; sheet.close(); render(); };
  $('[data-close]', sheet).onclick = () => sheet.close();
  $$('[data-preset]', sheet).forEach((b) => b.onclick = () => done(periodFor(b.dataset.preset, b.dataset.preset === 'month' ? today().slice(0, 7) : undefined)));
  $('#papply', sheet).onclick = () => done(periodFor('custom', { from: $('#pfrom', sheet).value, to: $('#pto', sheet).value }));
  sheet.showModal();
}

export function renderReports(page) {
  if (!state.items.length) { page.innerHTML = emptyState('Belum ada data', 'Laporan akan muncul setelah ada transaksi.', importBtn()); return; }
  ensurePeriod();
  const p = state.period;
  const s = periodStats(p);
  const comparisonPeriod = previousPeriod(p);
  const prev = periodStats(comparisonPeriod);
  const local = (id, en) => lang === 'en' ? en : id;
  const exps = s.items.filter(isExpense);
  const delta = (cur, old, goodWhenDown) => {
    if (isHidden()) return '';
    if (!prev.items.length) return `<span class="report-trend-note">${local('Belum ada data periode sebelumnya', 'No prior-period data')}</span>`;
    if (!old) return `<span class="report-trend-note">${local('Nilai sebelumnya nol; perubahan % tidak tersedia', 'Previous amount is zero; % change unavailable')}</span>`;
    const d = (cur - old) / old;
    const good = goodWhenDown ? d <= 0 : d >= 0;
    return `<span class="delta ${good ? 'pos' : 'neg'}">${d === 0 ? '＝' : d > 0 ? '▲' : '▼'} ${Math.abs(Math.round(d * 100))}%</span>`;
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
    const record = groups.get(g).get(sub) || { name: sub, val: 0, n: 0 };
    record.val += t.amount;
    record.n++;
    groups.get(g).set(sub, record);
  }
  const maxGroup = [...groups.entries()].map(([name,subs])=>({name,total:[...subs.values()].reduce((a,b)=>a+b.val,0)})).sort((a,b)=>b.total-a.total)[0];
  const groupHtml = [...groups.entries()]
    .map(([g, entries]) => {
      const subs = [...entries.values()].sort((a, b) => b.val - a.val);
      return { g, subs, total: subs.reduce((a, b) => a + b.val, 0) };
    })
    .sort((a, b) => b.total - a.total)
    .map(({ g, subs, total }, index) => `<details class="card expense-group" ${index === 0 ? 'open' : ''}>
      <summary>${ic('chev')}<span>${esc(tr(g))}</span><b>${money(total)}</b></summary>
      <div class="expense-grid">${subs.map(({ name, val, n }) => {
        const c = colorOf(name);
        return `<button class="cat-row" data-sub="${esc(name)}" data-cat="${esc(g)}"><span class="av" style="background:${c}22;color:${c}">${avText(name)}</span>
        <span class="main"><span class="top"><span class="nm">${esc(demo || name===g ? tr(name) : name)}</span><b>${money(val)}</b></span>
        <span class="progress" style="display:block"><i style="width:${(val / subs[0].val) * 100}%;background:${c}"></i></span>
        <span class="meta"><span>${Math.round((val / s.expense) * 100)}% ${tr('dari total')}</span><span>${tr('{n} transaksi', { n })}</span></span></span></button>`;
      }).join('')}</div></details>`).join('');

  // time chart: daily if ≤ 62 days, otherwise monthly
  const days = Math.round((new Date(p.to) - new Date(p.from)) / 86400000) + 1;
  let chart;
  if (days <= 62) {
    const arr = Array.from({ length: days }, (_, i) => { const d = shiftDay(p.from, i); const l = exps.filter((t) => t.date === d); return { d, v: sum(l), n: l.length }; });
    const max = Math.max(1, ...arr.map((x) => x.v));
    const peak = arr.reduce((a, b) => (b.v > a.v ? b : a), arr[0]);
    chart = `<div class="card report-chart"><div class="card-head"><h2>${tr('Pengeluaran harian')}</h2></div>
      <p class="report-chart-caption muted">${peak.v ? tr('Hari paling boros: {d} ({x})', { d: dayLabel(peak.d), x: money(peak.v) }) : local('Tidak ada pengeluaran tercatat pada periode ini.', 'No expenses recorded in this period.')}</p>
      <div class="report-axis" aria-hidden="true"><span>${local('Skala maksimum', 'Scale maximum')}</span><b>${money(peak.v ? max : 0)}</b></div>
      <div class="report-chart-scroll" tabindex="0" role="region" aria-label="${local('Grafik pengeluaran harian, dapat digulir', 'Scrollable daily spending chart')}">
        <div class="daily" style="--chart-columns:${arr.length}">${arr.map((x) => `<button type="button" class="dbar" data-dday="${x.d}" data-v="${x.v}" data-n="${x.n}" aria-label="${esc(`${dayLabel(x.d)} · ${money(x.v)} · ${tr('{n} transaksi', { n: x.n })}`)}"><i class="${x.v ? '' : 'zero'}" style="height:${x.v ? Math.max(4, (x.v / max) * 100) : 2}%"></i><small aria-hidden="true">${Number(x.d.slice(8))}<br>${monthShort(x.d.slice(0,7))}</small></button>`).join('')}</div>
      </div>
      <div class="report-axis report-axis-bottom"><span class="report-axis-hint">${local('Pilih batang · geser tanggal', 'Select bar · swipe dates')}</span><b>${money(0)}</b></div>
      <div class="daily-sel" role="status" aria-live="polite"></div><details class="report-info"><summary>${ic('info')} ${local('Cara membaca grafik','Chart guide')} ${ic('chev')}</summary><p>${local('Pilih batang untuk lihat nominal atau buka transaksi pada tanggal tersebut. Geser untuk tanggal lain.','Select a bar to see its amount or open transactions for that date. Swipe for more dates.')}</p></details></div>`;
  } else {
    const list = monthsIn(p).slice(-24).map((m) => { const st = monthStats(m); return { m, inc: st.income, exp: st.expense }; });
    const max = Math.max(1, ...list.flatMap((x) => [x.inc, x.exp]));
    chart = `<div class="card report-chart"><div class="card-head"><h2>${tr('Pemasukan vs pengeluaran')}</h2></div>
      <p class="report-chart-caption report-month-note muted">${local('Hingga 24 bulan kalender', 'Up to 24 calendar months')}</p>
      <div class="report-axis" aria-hidden="true"><span>${local('Skala maksimum', 'Scale maximum')}</span><b>${money(list.some(x => x.inc || x.exp) ? max : 0)}</b></div>
      <div class="report-chart-scroll" tabindex="0" role="region" aria-label="${local('Grafik pemasukan dan pengeluaran bulanan, dapat digulir', 'Scrollable monthly income and spending chart')}">
        <div class="bars" style="--chart-columns:${list.length}">${list.map((x) => `<button type="button" class="col" data-month="${x.m}" title="${esc(monthName(x.m))}" aria-label="${esc(`${monthName(x.m)} · ${tr('Pemasukan')} ${money(x.inc)} · ${tr('Pengeluaran')} ${money(x.exp)}`)}"><span class="stack"><i class="inc${x.inc ? '' : ' zero'}" style="height:${(x.inc / max) * 100}%"></i><i class="exp${x.exp ? '' : ' zero'}" style="height:${(x.exp / max) * 100}%"></i></span><small>${monthShort(x.m)}<br>${x.m.slice(0,4)}</small></button>`).join('')}</div>
      </div>
      <div class="report-axis report-axis-bottom"><span class="report-axis-hint">${local('Geser untuk bulan lainnya', 'Scroll for more months')}</span><b>${money(0)}</b></div>
      <div class="chart-legend"><span><i style="background:var(--income)"></i>${tr('Pemasukan')}</span><span><i style="background:var(--expense)"></i>${tr('Pengeluaran')}</span></div><details class="report-info"><summary>${ic('info')} ${local('Cara membaca grafik','Chart guide')} ${ic('chev')}</summary><p>${local('Geser untuk bulan lainnya. Pilih bulan untuk membuka laporan bulan tersebut.','Swipe for more months. Select a month to open its report.')}</p></details></div>`;
  }
  const top = [...exps].sort((a, b) => b.amount - a.amount).slice(0, 5);
  const activeDays = Math.min(days, Math.round((new Date(Math.min(new Date(p.to), new Date(today()))) - new Date(p.from)) / 86400000) + 1);

  const bar = periodBar({
    id: 'rpbar', month: p.month, label: periodLabel(p), custom: true,
    options: [...new Set([today().slice(0, 7), ...ms, p.month].filter(Boolean))].sort().reverse(),
    canPrev, canNext, arrows: p.preset === 'month',
  });
  page.innerHTML = `
    ${bar.html}
    <div class="view-content report-overview">
    <section class="hero flow-hero">
      <div class="flow-primary"><div class="lbl">${lang === 'en' ? 'Income minus expenses' : 'Selisih pemasukan dan pengeluaran'}</div>
      <div class="big">${money(s.net,{sign:true})}</div>
      <p class="report-range-note">${local('Periode sebelumnya', 'Previous period')}: ${esc(periodLabel(comparisonPeriod))}</p></div>
      <div class="flow-values">
        ${[['income','Pemasukan',s.income,prev.income],['expense','Pengeluaran',s.expense,prev.expense]].map(([key,title,value,old]) => `
          <button data-flow="${key}" aria-expanded="false"><span><span class="flow-label">${ic(key === 'income' ? 'down' : 'up')}${tr(title)}</span>${ic('chev')}</span>
          <strong>${money(value)}</strong>${delta(value,old,key === 'expense')}</button>`).join('')}
      </div>
    </section>
    <section class="card flow-detail" hidden><div class="card-head"><h2></h2><button class="link" id="close-flow">${tr('Tutup')}</button></div><div class="tx-list"></div><button class="btn soft" id="flow-next">${lang === 'en' ? 'Show more' : 'Tampilkan lagi'}</button></section>
    ${maxGroup && !isHidden() ? `<section class="p1-report-finding"><span class="p1-finding-icon">${ic('chart')}</span><div><small>${local('Pengeluaran terbesar menurut kategori','Largest expense category')}</small><b>${esc(tr(maxGroup.name))} · ${money(maxGroup.total)}</b></div><button type="button" class="btn soft" id="report-finding-more">${local('Rincian','Details')}</button></section>` : ''}
    <div class="card flow-metrics">
      <div><span>${ic('calendar')} ${lang === 'en' ? 'Daily spending' : 'Belanja per hari'}</span><b>${money(Math.round(s.expense / Math.max(1, activeDays)))}</b></div>
      <div><span>${ic('wallet')} ${tr('Yang ditabung')}</span><b>${money(s.saved)}</b></div>
      <div><span>${ic('target')} ${tr('Rasio menabung')}</span><b>${isHidden() ? '••' : s.income ? (s.ratio*100).toLocaleString(lang === 'en' ? 'en' : 'id',{maximumFractionDigits:1})+'%' : '—'}</b></div>
    </div>
    ${!s.items.length ? `<p class="card muted">${lang === 'en' ? 'No transactions. Choose a different period.' : 'Tidak ada transaksi. Coba pilih periode lain.'}</p>` : ''}
    <div class="chart-pair">
      ${chart}
      ${donutCard(exps, 'Komposisi pengeluaran', 'subcategory', p)}
    </div>
    ${adjustCard(s.items)}
    ${top.length ? `<section class="card top-expenses"><div class="card-head"><h2>${tr('Pengeluaran terbesar')}</h2></div>
      <div class="tx-list">${top.map(txRow).join('')}</div></section>` : ''}
    <a class="card review-link" href="#advisor?from=reports">${ic('spark')}${tr('Saran AI')} <span class="tag">Premium</span>${ic('right')}</a>
    </div>
    <div class="view-content report-groups">
      ${groupHtml || `<div class="card"><p class="muted">${tr('Tidak ada pengeluaran pada periode ini.')}</p></div>`}
    </div>
    <div class="view-content">${perfCard(p) || `<a class="card review-link" href="#budgets">${ic('target')}${tr('Atur anggaran')}${ic('right')}</a>`}</div>
    ${givingReport(s.items)}`;
  const picker = sectionPicker('reportView', ['Ringkasan', 'Kategori', 'Anggaran',lang==='en'?'Giving':'Kebaikan'],
    $$('.view-content', page).map(panel => [panel]));
  picker.classList.add('view-switch','report-switch');
  $('#report-finding-more',page)?.addEventListener('click',()=>{picker.children[1]?.click();picker.scrollIntoView({block:'nearest'});});
  const updateGiving = () => {
    const active = !page.querySelector('.giving-report').hidden;
    const csv = document.getElementById('export-btn');
    if(csv) csv.hidden = active;
    if(active) prepareGivingCard(page);
  };
  picker.addEventListener('click',updateGiving);
  updateGiving();
  // For long-range charts, start at the latest calendar months so recent
  // recorded values are visible on phones; earlier months stay scrollable.
  if (days > 62) {
    const scroller = $('.report-chart-scroll', page);
    if (scroller) requestAnimationFrame(() => { scroller.scrollLeft = scroller.scrollWidth; });
  }
  const detail = $('.flow-detail',page);
  const flows = page.querySelectorAll('[data-flow]');
  let matches, offset;
  const next = $('#flow-next',page);
  next.onclick = () => {
    $('.tx-list',detail).insertAdjacentHTML('beforeend',matches.slice(offset,offset+20).map(txRow).join(''));
    offset += 20;
    next.hidden = offset >= matches.length;
  };
  const closeFlow = () => {
    detail.hidden = true;
    flows.forEach(b => b.setAttribute('aria-expanded','false'));
  };
  $('#close-flow',page).onclick = closeFlow;
  flows.forEach(button => button.onclick = () => {
    const wasOpen = button.getAttribute('aria-expanded') === 'true';
    closeFlow();
    if (wasOpen) return;
    const income = button.dataset.flow === 'income';
    matches = income ? s.items.filter(isIncome) : exps;
    offset = 0;
    button.setAttribute('aria-expanded','true');
    $('h2',detail).textContent = tr(income ? 'Pemasukan' : 'Pengeluaran') + ' · ' + tr('{n} transaksi',{n:matches.length});
    $('.tx-list',detail).replaceChildren();
    detail.hidden = false;
    next.click();
  });
  bindTxRows(page);
  bar.bind(page, {
    onPick: openPeriodSheet,
    onSelect: m => { state.period = periodFor('month', m); render(); },
    onPrev: () => { state.period = periodFor('month', shiftMonth(p.month, -1)); render(); },
    onNext: () => { state.period = periodFor('month', shiftMonth(p.month, 1)); render(); },
  });
  $$('.bars .col', page).forEach((c) => c.addEventListener('click', () => { state.period = periodFor('month', c.dataset.month); render(); }));
  $('#perf-more', page)?.addEventListener('click', () => { perfAll = !perfAll; render(); });
  $$('[data-pcat]', page).forEach((b) => b.addEventListener('click', () => {
    resetFilter();
    Object.assign(state.filter, { from: p.from, to: p.to, type: 'expense', cat: b.dataset.pcat, sub: b.dataset.psub });
    location.hash = 'tx';
  }));
  $$('[data-sub]', page).forEach((b) => b.addEventListener('click', () => {
    resetFilter();
    Object.assign(state.filter, { from: p.from, to: p.to, type: 'expense', cat: b.dataset.cat, sub: b.dataset.sub === b.dataset.cat ? '' : b.dataset.sub });
    location.hash = 'tx';
  }));
}
