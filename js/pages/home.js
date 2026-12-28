import { eventCount } from '../services/metrics.js';
import { downloadCalendar } from '../features/calendar-reminder.js';
import { firstBudget } from '../features/first-budget.js';
import { mountPurchase } from '../features/purchase.js';
import { balanceTrend } from '../ui/widgets.js';
import { familySnapshot } from '../features/giving.js';
import { allocation } from '../ui/allocation.js';
import { validRule } from '../core/sanitize.js';
import { getKV } from '../core/db.js';
import { hasAutomation, hasAdvisor, requiredPlan } from '../config/edition.js';
import { dailyPlan, normalizePayday, paceStatus } from '../features/daily.js';
import { advisorCard, bindAdvisor } from '../features/advisor.js';
// Beranda (home) page.
import { lang, locale, t as tr } from '../core/i18n.js';
import { walletIcon, shiftDay, daysInMonth, money, monthName, shiftMonth, today } from '../core/format.js';
import { periodFor } from '../core/periods.js';
import { allWallets, isExpense, monthStats, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { alertMonth, alertRows } from '../features/budget-alerts.js';
import { budgetRowHtml, budgetRows, groupRows } from '../features/budget-model.js';
import { healthCard } from '../features/health.js';
import { habitCard, quickTemplates } from '../features/habit.js';
import { tracking, zakatCard } from '../features/zakat.js';
import { homeGiving } from '../features/giving.js';
import { openTxSheet } from './transaction-form.js';
import { resetFilter } from './transactions.js';
import { ic } from '../ui/icons.js';
import { bindTxRows, donutCard, sectionPicker, txRow } from '../ui/widgets.js';

// ---------- home ----------
const HOME_MODULES = [
  ['wallets', 'wallet', 'Dompet', 'gold'],
  ['budgets', 'target', 'Anggaran', 'orange'],
  ['summary', 'chart', 'Ringkasan', 'blue'],
  ['calendar', 'calendar', 'Agenda', 'green'],
];

function moduleLauncher() {
  return `<section class="home-modules card">
    <div class="card-head"><h2>${tr('Akses cepat')}</h2><a class="link" href="#more">${tr('Lainnya')} →</a></div>
    <div class="home-modules-grid">${HOME_MODULES.map(([route, icon, label, tone]) => {
      const need = requiredPlan(route, state.startedFree);
      const badge = need ? `<span class="mod-lock" title="${esc(need)}" aria-label="${esc(need)}">${ic('lock')}</span>` : '';
      return `<a class="home-module tone-${tone}" href="#${route}">
        <span class="home-module-icon">${ic(icon)}${badge}</span><span>${tr(label)}</span>
      </a>`;
    }).join('')}</div>
  </section>`;
}

function overview(ym) {
  const groups = groupRows(ym);
  const payday = normalizePayday(state.settings.payday);
  const remaining = groups.reduce((total, group) => total + group.amount - group.spent, 0);
  const limit = groups.reduce((total, group) => total + group.amount, 0);
  const percent = limit ? Math.round((limit - remaining) / limit * 100) : 0;
  const plan = dailyPlan(groups, ym, today(), 0, payday);
  const pace = paceStatus(groups, ym, today(), payday);
  const en = lang === 'en';
  const paceText = pace && (pace.spentTotal > 0 || pace.status === 'over') ? (() => {
    const abs = money(Math.abs(pace.diffPerDay));
    if (pace.status === 'over') return { cls: 'over', text: en ? 'Over budget' : 'Melebihi batas' };
    if (pace.status === 'ahead') return { cls: 'ahead', text: en ? `Saving ~${abs}/day` : `Hemat ~${abs}/hr` };
    if (pace.status === 'on') return { cls: 'on', text: en ? 'Right on pace' : 'Pas sesuai rencana' };
    return { cls: 'fast', text: en ? `~${abs}/day faster` : `Agak cepat ~${abs}/hr` };
  })() : null;
  const cycleHint = payday ? (en ? `payday ${payday}` : `siklus tgl ${payday}`) : (en ? 'month end' : 'akhir bulan');
  const alerts = state.settings.budgetAlerts ? alertRows(ym).filter(row => row.pct * 100 >= state.settings.alertAt) : [];
  const over = alerts.filter(row => row.pct > 1).length;
  const warning = [
    over && tr('{n} lewat batas', { n: over }),
    alerts.length > over && tr('{n} hampir habis', { n: alerts.length - over })
  ].filter(Boolean).join(' · ');
  return `<a href="#budgets" class="card budget-glance">
    <div class="glance-title">${ic('target')}${tr(remaining < 0 ? 'Anggaran terlampaui' : 'Sisa anggaran')}${ic('right')}</div>
    <strong class="${remaining < 0 ? 'neg' : ''}">${limit ? money(Math.abs(remaining)) : tr('Atur anggaran')}</strong>
    ${plan ? `<div class="glance-daily"><span>~<b>${money(plan.daily)}</b>/${en ? 'day' : 'hr'} · ${plan.days} ${en ? 'days left' : 'hari'} (${cycleHint})</span>${paceText ? `<em class="pace-pill ${paceText.cls}">${paceText.text}</em>` : ''}</div>` : ''}
    ${limit ? `<div class="glance-track">
      <div class="glance-label"><span>${monthName(ym)}</span><b>${tr('{n}% terpakai', { n: percent })}</b></div>
      <progress class="${percent >= 100 ? 'full' : ''}" max="${limit}" value="${Math.max(0, limit - remaining)}" aria-label="${tr('Anggaran')}"></progress>
    </div>` : ''}
    ${warning ? `<div class="glance-warning">${ic('alert')}${warning}</div>` : ''}
  </a>`;
}

async function upcoming(link) {
  const rules = await getKV('automation') || [];
  if (!Array.isArray(rules)) return;
  const next = rules.filter(r => validRule(r) && r.active && (!r.end || r.next <= r.end))
    .sort((a,b) => a.next.localeCompare(b.next))[0];
  if (!next || !link.isConnected) return;
  link.innerHTML = `${ic('clock')}<span><b>${esc(next.name)}</b> · ${next.next}
    ${next.next <= today() ? tr('Jatuh tempo') : ''}</span><strong>${money(next.amount)}</strong>${ic('right')}`;
  link.hidden = false;
}

const quickButtons = `<button class="btn soft" id="income-now">${ic("down")}${tr('Pemasukan')}</button><button class="btn soft" id="expense-now">${ic("up")}${tr('Pengeluaran')}</button><button type="button" class="btn soft" id="home-quick-entry">${ic('spark')}${lang === 'en' ? 'Quick entry' : 'Catat cepat'}</button>`;
function bindQuick(page) {
  const wallet = allWallets()[0]?.[0] || 'Tunai';
  $('#income-now', page).onclick = () => openTxSheet(null, { mode:'income', wallet, category:'Pemasukan', subcategory:'Gaji' });
  $('#expense-now', page).onclick = () => openTxSheet(null, { mode:'expense', wallet });
  $('#home-quick-entry', page).onclick = () => import('./transaction-form.js').then(m => m.openQuickTxSheet());
}
export function renderHome(page) {
  if (!state.items.length) {
    const month = alertMonth();
    page.innerHTML = `<section class="card first-entry">
      <div class="start-logo"><img src="assets/icons/icon-192.png" alt="" width="34" height="34">Ragad</div>
      <h2>${tr('Catat transaksi pertama')}</h2>
      <p class="muted">${lang === 'en' ? 'Choose income or an expense, then enter the amount. You can set a budget later.' : 'Pilih pemasukan atau pengeluaran, lalu isi nominalnya. Anggaran bisa diatur nanti.'}</p>
      <div class="quick-actions">${quickButtons}</div>
      <div class="start-options">
        <button class="link" id="first-wallet">${ic('wallet')}${tr('Tambah dompet')}</button>
        <a class="link" href="#data">${ic('upload')}${tr('Impor data')}</a>
        <a class="link" href="index.html?demo=1">${lang === 'en' ? 'Try the demo' : 'Coba demo'}</a>
      </div></section>${familySnapshot(month, monthStats(month))}${heroHtml()}${moduleLauncher()}`;
    $('#first-wallet', page).onclick = () => import('./assets-sheets.js').then(m => m.openWalletSheet());
    bindQuick(page);
    firstBudget(page, month);
    mountPurchase(page, month, openTxSheet);
    return;
  }
  const ym = alertMonth();
  const s = monthStats(ym);
  const prev = monthStats(shiftMonth(ym, -1));
  const wallets = allWallets();
  const budgets = budgetRows(ym, 5);
  const days = ym === today().slice(0, 7) ? Number(today().slice(8)) : daysInMonth(ym);
  const avg = s.expense / Math.max(1, days);
  const change = prev.expense ? (s.expense - prev.expense) / prev.expense : 0;
  const z = tracking();
  const zakat = zakatCard(false, z);
  const status = z.due ? 'Haul · ' + new Date(z.due+'T12:00:00').toLocaleDateString(locale(),{dateStyle:'medium'}) : !z.fresh ? tr("Periksa harga emas") : z.wealth >= z.nisab ? tr("Nisab tercapai") : tr("Belum mencapai nisab");

  page.innerHTML = `
    <div class="overview-head">${heroHtml(ym, s)}${overview(ym)}</div>
    <a class="card next-bill" hidden href="#automation"></a>
    <div class="overview-body view-content">
      <div class="ledger-tools"><div class="quick-actions">${quickButtons}</div><a id="home-zakat" href="#zakat">${ic("gift")}<span><b>${tr('Zakat & Kebaikan')}</b><small>${status}</small></span>${ic("right")}</a></div>
      ${familySnapshot(ym, s)}
      <button type="button" id="week-review-open" class="card review-link week-review-link">${ic('calendar')}<span><b>${lang === 'en' ? 'Weekly financial review' : 'Review keuangan mingguan'}</b><small>${lang === 'en' ? 'See spending and your next steps' : 'Lihat belanja dan langkah berikutnya'}</small></span>${ic('right')}</button>
      ${allocation(s.items)}
      <div class="card"><div class="card-head"><h2>${tr('Transaksi terakhir')}</h2><a class="link" href="#tx">${tr('Lihat semua')}</a></div>
        <div class="tx-list">${state.items.slice(0, 3).map(txRow).join('')}</div></div>
      ${moduleLauncher()}
    </div>
    <section class="card wallet-view view-content">
      <div class="card-head"><h2>${tr('Dompet')} · ${wallets.length}</h2><a class="link" href="#wallets">${tr('Kelola')} →</a></div>
      <div class="wallet-grid">${wallets.map(([w, v]) => `<a href="#tx" data-wallet="${esc(w)}">
        <span class="wallet-badge">${walletIcon(w)}</span><span>${esc(w)}<b class="${v < 0 ? 'neg' : ''}">${money(v)}</b></span>${ic('right')}
      </a>`).join('')}</div>
    </section>
    <div class="view-content analysis-view">
    <div class="home-metrics">
      <a class="stat" href="#reports"><span>${ic('chart')}${tr('Arus kas bersih')}</span><b>${money(s.income - s.expense)}</b></a>
      <a class="stat" href="#reports"><span>${ic('list')}${tr('Rata-rata pengeluaran harian')}</span><b>${money(Math.round(avg))}</b></a>
    </div>
    ${hasAdvisor ? advisorCard(ym) : ''}
    ${prev.expense ? `<div class="insight"><span class="mi">${ic('spark')}</span><p>${tr('Pengeluaran {m} {dir} {p} dibanding bulan lalu. Rata-rata {avg} per hari.', {
      m: monthName(ym, 'long').split(' ')[0], dir: change >= 0 ? tr('naik') : tr('turun'),
      p: `<b>${Math.abs(Math.round(change * 100))}%</b>`, avg: `<b>${money(avg)}</b>`,
    })}</p></div>` : ''}
    ${(() => {
      const health = healthCard(periodFor('month', ym), true);
      const donut = donutCard(s.items.filter(isExpense), 'Pengeluaran bulan ini', 'subcategory', periodFor('month', ym));
      const bud = `<div class="card"><div class="card-head"><h2>${tr('Anggaran')}</h2><a class="link" href="#budgets">${tr(budgets.length ? 'Kelola' : 'Atur')}</a></div>
        ${budgets.length ? budgets.map(budgetRowHtml).join('') : `<p class="muted small">${tr('Belum ada anggaran. Atur batas belanja bulanan per kategori supaya pengeluaran lebih terkendali.')}</p>`}</div>`;
      return `<div class="chart-pair">${donut}${bud}</div>${health}`;
    })()}
    </div>
    <div class="view-content duo ${zakat ? '' : 'single'}">${habitCard()}<div>${zakat}${homeGiving()}</div></div>`;
  const views = sectionPicker('dashboardView', ['Ringkasan', 'Dompet', 'Analisis', 'Kebiasaan'],
    $$('.view-content', page).map(panel => [panel]));
  views.classList.add('view-switch');
  $('#week-review-open', page)?.addEventListener('click', () => {
    views.children[3]?.click();
    const review = $('#week-review', page);
    if (review) { review.open = true; review.querySelector('summary')?.focus({preventScroll:true}); review.scrollIntoView({block:'start'}); }
  });
  $$('[data-week-tx]', page).forEach(link => link.addEventListener('click', () => {
    resetFilter(); const now = today(); Object.assign(state.filter, {from:shiftDay(now,-6), to:now});
  }));
  firstBudget(page, ym);
  mountPurchase(page, ym, openTxSheet);
  if (hasAutomation) upcoming($('.next-bill', page));
  if (hasAdvisor) bindAdvisor(page, s, ym);
  bindTxRows($('.overview-body', page));
  $$('[data-wallet]', page).forEach((a) => a.addEventListener('click', () => { resetFilter(); state.filter.wallet = a.dataset.wallet; }));
  $$('[data-budget]', page).forEach((b) => b.addEventListener('click', () => (location.hash = 'budgets')));
  $$('[data-alert]', page).forEach((b) => b.addEventListener('click', () => (location.hash = 'budgets')));
  $('#week-review',page)?.addEventListener('toggle', e => {
    if (e.target.open) eventCount('week_review_opened');
  });
  $('#review-ics',page)?.addEventListener('click', () =>
    downloadCalendar({ weekly: shiftDay(today(),1), english:lang === 'en' }));
  const quick = quickTemplates();
  $$('[data-quick]', page).forEach((b) => b.addEventListener('click', () => openTxSheet(null, { ...quick[b.dataset.quick], date: today() })));
  $$('[data-hday]', page).forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.on === 'true') { resetFilter(); Object.assign(state.filter, { from: b.dataset.hday, to: b.dataset.hday }); location.hash = 'tx'; }
    else openTxSheet(null, { date: b.dataset.hday });
  }));
  bindQuick(page);
}

export function heroHtml(ym, s) {
  const total = allWallets().reduce((a, [, v]) => a + v, 0);
  const label = ym ? monthName(ym) : '';
  return `<section class="hero">
    <div class="lbl">${tr('Total saldo')}${label ? `<span>${esc(label)}</span>` : ''}</div>
    <div class="balance-head"><div class="big">${money(total)}</div>${balanceTrend()}</div>
    <div class="split">
      <a class="pill" href="#tx" data-gotx='${JSON.stringify({ type: 'income', month: ym || '' })}'><span class="ic">${ic('down')}</span><div style="min-width:0"><span>${tr('Pemasukan')}</span><b>${money(s?.income || 0)}</b></div></a>
      <a class="pill" href="#tx" data-gotx='${JSON.stringify({ type: 'expense', month: ym || '' })}'><span class="ic">${ic('up')}</span><div style="min-width:0"><span>${tr('Pengeluaran')}</span><b>${money(s?.expense || 0)}</b></div></a>
    </div></section>`;
}
