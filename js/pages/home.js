import { eventCount } from '../services/metrics.js';
import { downloadCalendar } from '../features/calendar-reminder.js';
import { firstBudget } from '../features/first-budget.js';
import { mountPurchase } from '../features/purchase.js';
import { balanceTrend } from '../ui/widgets.js';
import { familySnapshot } from '../features/giving.js';
import { validRule, calendarDate } from '../core/sanitize.js';
import { getKV, workspaceKey } from '../core/db.js';
import { hasAutomation, hasAdvisor, requiredPlan } from '../config/edition.js';
import { demo } from '../config/demo.js';
import { routePlan } from '../config/catalog.js';
import { safeDailySpend, spendingHorizon } from '../features/safe-spend.js';
import { PAYDAY_OPTIONS, normalizePayday } from '../features/daily.js';
import { render, toast } from '../ui/shell.js';
import { telegramAvailabilityText } from '../features/telegram.js';
import { advisorCard, bindAdvisor } from '../features/advisor.js';
// Beranda (home) page.
import { lang, locale, t as tr } from '../core/i18n.js';
import { avText, shiftDay, daysInMonth, money, monthName, shiftMonth, today, isHidden, toggleHidden, compact } from '../core/format.js';
import { periodFor } from '../core/periods.js';
import { allWallets, isExpense, isIncome, monthStats, privateEntry, saveSettings, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { alertMonth, alertRows, rowName } from '../features/budget-alerts.js';
import { budgetRowHtml, budgetRows, groupRows, groupType, groupItems } from '../features/budget-model.js';
import { emergencyWallets } from '../features/health.js';
import { habitCard, quickTemplates } from '../features/habit.js';
import { recordedDailyExpenses } from '../features/weekly-review.js';
import { dailyReviewCard, mountDailyReview } from '../features/daily-review-ui.js';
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
  ['zakat', 'gift', 'Zakat & Kebaikan', 'gold'],
  ['advisor', 'bot', 'AI Ragad', 'teal'],
  ['calendar', 'calendar', 'Agenda', 'green'],
  ['family', 'home', 'Family Hub', 'teal'],
];

function moduleLauncher() {
  return `<section class="home-modules card">
    <div class="card-head"><h2>${tr('Akses cepat')}</h2><a class="link" href="#more">${tr('Lainnya')} →</a></div>
    <div class="home-modules-grid">${HOME_MODULES.map(([route, icon, label, tone]) => {
      const need = demo ? routePlan(route,'free') : requiredPlan(route, state.startedFree);
      const badge = need ? `<span class="mod-lock" title="${esc(need)}" aria-label="${esc(need)}">${ic('lock')}</span>` : '';
      return `<a class="home-module tone-${tone}" href="#${route}">
        <span class="home-module-icon">${ic(icon)}${badge}</span><span>${tr(label)}</span>
      </a>`;
    }).join('')}</div>
    <a class="home-integration-note" href="#integrations">${ic('telegram')} Telegram <small>${esc(telegramAvailabilityText())}</small>${ic('right')}</a>
  </section>`;
}

function overview(ym) {
  const groups = groupRows(ym);
  const remaining = groups.reduce((total, group) => total + group.amount - group.spent, 0);
  const limit = groups.reduce((total, group) => total + group.amount, 0);
  const percent = limit ? Math.round((limit - remaining) / limit * 100) : 0;
  const alerts = state.settings.budgetAlerts ? alertRows(ym).filter(row => row.pct * 100 >= state.settings.alertAt) : [];
  const overRows = alerts.filter(row => row.pct > 1).sort((a,b)=>b.pct-a.pct);
  const warning = [
    overRows.length && tr('{n} lewat batas', { n: overRows.length }),
    alerts.length > overRows.length && tr('{n} hampir habis', { n: alerts.length - overRows.length })
  ].filter(Boolean).join(' &middot; ');
  const overLink = row => `<li><a href="#tx" data-home-budget-cat="${esc(row.cat)}" data-home-budget-sub="${esc(row.sub||'')}" data-home-budget-month="${esc(ym)}"><span>${esc(rowName(row))}${row.sub?`<small>${esc(tr(row.cat))}</small>`:''}</span><b>${Math.round(row.pct*100)}%</b>${ic('right')}</a></li>`;
  return `<section class="card budget-glance">
    <a href="#budgets" class="glance-title">${ic('target')}${local('Anggaran bulan ini','Monthly budget')}${ic('right')}</a>
    ${limit && !isHidden() ? `<div class="glance-track">
      <div class="glance-label"><span>${monthName(ym)}</span><b class="${percent>100?'neg':''}">${tr('{n}% terpakai', { n: percent })}</b></div>
      <progress class="${percent >= 100 ? 'full' : ''}" max="${limit}" value="${Math.max(0, limit - remaining)}" aria-label="${tr('Anggaran')}"></progress>
    </div>` : !limit ? `<a class="btn soft glance-setup" href="#budgets">${tr('Atur anggaran')}</a>` : ''}
    ${warning && !isHidden() ? `<div class="glance-warning">${ic('alert')}${warning}</div>` : ''}
    ${overRows.length&&!isHidden()?`<ul class="glance-over-list">${overRows.slice(0,3).map(overLink).join('')}</ul>${overRows.length>3?`<details class="glance-more"><summary>${local('Lihat kategori lain','See more categories')} (${overRows.length-3})</summary><ul class="glance-over-list">${overRows.slice(3).map(overLink).join('')}</ul></details>`:''}`:''}
  </section>`;
}

const local = (id,en)=>lang==='en'?en:id;
const spendDate = date=>new Date(date+'T12:00:00').toLocaleDateString(locale(),{day:'numeric',month:'short',year:'numeric'});
function homeCapture(){
  const quick=(!isHidden()&&!state.sharedWorkspace&&!state.privateWallets.length&&!state.items.some(t=>t.privacy==='private'))?quickTemplates(2):[];
  return `<section class="home-capture"><label for="home-capture-input">${local('Catat cepat','Quick entry')}</label><form id="home-capture-form"><input id="home-capture-input" type="text" aria-label="${local('Catatan dan nominal','Note and amount')}" maxlength="500" autocomplete="off" enterkeyhint="go" placeholder="${local('Mis. kopi 25rb, roti 18rb','E.g. coffee 25k, bread 18k')}"><button type="submit" class="btn primary" aria-label="${local('Periksa transaksi','Review transactions')}"><span>${local('Periksa','Review')}</span>${ic('right')}</button></form>
  <small>${local('Draf lokal · periksa sebelum simpan','Local draft · review before saving')}</small>
  ${quick.length?`<div class="home-capture-chips" aria-label="${local('Sering dicatat','Frequently recorded')}">${quick.map((q,i)=>`<button type="button" class="chip" data-home-template="${i}">${esc(tr(q.subcategory||q.category))} <b>${money(q.amount)}</b></button>`).join('')}</div>`:''}</section>`;
}
function bindCapture(card){
  const form=$('#home-capture-form',card);
  if(!form)return;
  form.onsubmit=e=>{e.preventDefault();const value=$('#home-capture-input',card).value;import('./transaction-form.js').then(m=>{if(card.isConnected)m.openQuickTxSheet(value)})};
  $$('[data-home-template]',card).forEach(b=>b.onclick=()=>{
    const q=quickTemplates(2)[Number(b.dataset.homeTemplate)];
    if(q&&!isHidden()&&!state.sharedWorkspace&&!state.privateWallets.length&&!state.items.some(t=>t.privacy==='private'))openTxSheet(null,{...q,mode:q.type,date:today(),quickReview:true});
  });
}
function safeSpendCard(){
  const payday=spendingHorizon(today(),state.settings.payday).payday;
  return `<section class="card safe-spend-card" id="safe-spend-card" aria-labelledby="safe-spend-title">
    <header class="safe-spend-heading"><span class="safe-spend-icon">${ic('wallet')}</span><div><p>${local('Hari ini','Today')}</p><h2 id="safe-spend-title" data-sentence-case>${payday?local('Patokan belanja sampai gajian','Spending guide until payday'):local('Patokan belanja sampai akhir bulan','Spending guide until month end')}</h2></div></header>
    <div class="safe-spend-body" aria-live="polite">${local('Menghitung dari catatanmu.','Calculating from your records.')}</div>
  </section>`;
}

async function mountSafeSpend(page){
  const card = $('#safe-spend-card',page);
  if(!card)return;
  const body=card.querySelector('.safe-spend-body');
  const date=today(),month=date.slice(0,7),workspace=workspaceKey(),horizon=spendingHorizon(date,state.settings.payday);
  const target = horizon.payday
    ? local(`Gajian berikutnya: ${spendDate(horizon.target)}`,`Next payday: ${spendDate(horizon.target)}`)
    : local(`Patokan akhir bulan: ${spendDate(horizon.target)}`,`Month-end guide: ${spendDate(horizon.target)}`);
  const period = `<p class="safe-spend-period">${esc(target)} <span>&middot; ${horizon.days} ${local('hari termasuk hari ini','days including today')}</span></p>`;
  const cycleControl=`<details class="safe-spend-cycle"><summary>${local('Atur tanggal gajian','Set payday date')}</summary><label for="safe-spend-payday">${local('Tanggal gajian setiap bulan','Monthly payday date')}</label><select id="safe-spend-payday">${PAYDAY_OPTIONS.map(d=>`<option value="${d}" ${d===horizon.payday?'selected':''}>${d===0?local('Akhir bulan (bawaan)','Month end (default)'):d}</option>`).join('')}</select><small>${local('Tanggal 25–31 atau akhir bulan. Bulan pendek menyesuaikan otomatis.','Choose day 25–31 or month end. Shorter months adjust automatically.')}</small></details>`;
  const bindCycle=()=>{
    bindCapture(card);
    const select=card.querySelector('#safe-spend-payday');
    if(!select)return;
    select.onchange=async()=>{
      if(workspaceKey()!==workspace||!card.isConnected)return;
      const previous=state.settings.payday,value=normalizePayday(select.value);
      if(value===normalizePayday(previous))return;
      select.disabled=true;
      state.settings.payday=value;
      try {await saveSettings();}
      catch {
        if(workspaceKey()===workspace&&state.settings.payday===value)state.settings.payday=previous;
        if(card.isConnected&&workspaceKey()===workspace){select.value=normalizePayday(previous);select.disabled=false;toast(local('Tanggal belum tersimpan. Coba lagi.','Payday could not be saved. Try again.'));}
        return;
      }
      if(card.isConnected&&workspaceKey()===workspace)render();
    };
  };
  const links=(primaryRoute='budgets',primaryLabel=local('Atur anggaran','Edit budget'))=>`<div class="safe-spend-links"><a href="#${primaryRoute}" class="btn soft">${primaryLabel}${ic('right')}</a>${demo?'':`<a href="#settings" class="link">${local('Dompet cadangan','Reserve wallets')}</a>`}</div>`;
  const showHidden=()=>{
    card.dataset.state="hidden";
    body.innerHTML=`${period}<p class="safe-spend-limited">${local('Nominal disembunyikan.','Amounts hidden.')}</p><button type="button" id="safe-spend-reveal" class="btn soft">${local('Tampilkan nominal','Reveal amounts')}</button>${homeCapture()}${cycleControl}`;
    card.querySelector('#safe-spend-reveal').onclick=toggleHidden;
    bindCycle();
    mountDecisions(page,date,null,null);
  };
  if(isHidden()){showHidden();return;}
  let rules;
  try {rules=(await getKV('automation'))??[];}catch{rules=null;}
  if(!card.isConnected||workspaceKey()!==workspace||today()!==date)return;
  if(isHidden()){showHidden();return;}
  const grouped=new Map();
  for(const [key,value] of Object.entries(state.mbudgets[month]||{})){
    const name=key.split('::')[0];grouped.set(name,(grouped.get(name)||0)+value);
  }
  const groups=[...grouped].map(([name,value])=>({
    name,type:groupType(name),amount:state.budgetCaps[month]?.[name]>0?Math.min(value,state.budgetCaps[month][name]):value
  }));
  const plan=safeDailySpend({date,payday:state.settings.payday,items:state.items,groups,assets:state.assets,
    debtPlan:state.budgetDebtPlans[month]||0,plannedFunds:state.budgetFunds[month]??null,goals:state.goals,
    protectedWallets:emergencyWallets(),privateWallets:state.privateWallets,sharedWorkspace:state.sharedWorkspace,rules});
  const priorityCount=mountDecisions(page,date,rules,plan)||0;
  const disclaimerText=local('Cek saldo dan tagihan yang belum tercatat sebelum belanja. Pemasukan mendatang tidak diasumsikan tersedia.','Check balances and unrecorded bills before spending. Future income is not assumed available.');
  const disclaimer=`<p class="safe-spend-note">${ic('info')}<span>${local('Estimasi dari data tercatat, bukan jaminan.','Estimate from recorded data, not a guarantee.')}</span></p>`;
  if(plan.status!=='ready'){
    const msg={
      budget:local('Buat anggaran belanja bulan ini dulu.',"Set this month's spending budget first."),
      wallet:local('Catat saldo awal atau pemasukan agar saldo dompet diketahui.','Record an opening balance or income so wallet funds are known.'),
      debt:local('Ada utang tanpa tenggat atau rencana cicilan. Lengkapi rencananya dulu untuk memperkirakan jatah belanja.','Debt has no due date or monthly repayment plan. Complete the plan before estimating spending.'),
      schedule:local('Jadwal tagihan belum dapat diperiksa. Coba buka kembali Beranda.','Bill schedules could not be checked. Reopen Home to try again.'),
      amount:local('Jumlah catatan terlalu besar untuk dihitung dengan aman. Periksa nominal.','Recorded totals are too large to calculate safely. Check amounts.')
    }[plan.status];
    card.dataset.state='setup';
    const [route,label]=({
      budget:['budgets',local('Buat anggaran','Create budget')],
      wallet:['wallets',local('Kelola dompet','Manage wallets')],
      debt:['budgets',local('Atur rencana cicilan','Plan repayments')],
      schedule:['automation',local('Periksa jadwal','Review schedules')],
      amount:['tx',local('Periksa transaksi','Review transactions')]
    })[plan.status]||['budgets',local('Atur anggaran','Edit budget')];
    body.innerHTML=`${period}<div class="safe-spend-setup"><span class="safe-spend-state-icon">${ic('info')}</span><div><strong class="safe-spend-limited" id="safe-spend-amount">${local('Belum dapat dihitung','Not enough data')}</strong><p>${msg}</p></div></div>${homeCapture()}${links(route,label)}${cycleControl}${disclaimer}`;
    bindCycle();
    return;
  }
  const line=(name,value)=>`<div><dt>${name}</dt><dd>${money(value)}</dd></div>`;
  card.dataset.state=plan.daily>0?'ready':'limited';
  const badge=plan.daily>0?local('Estimasi tersedia','Estimate available'):local('Perlu ditinjau','Review needed');
  const stat=(icon,label,value,caption='')=>`<div class="safe-spend-stat"><span class="safe-spend-stat-icon">${ic(icon)}</span><span>${label}<b>${money(value)}</b>${caption?`<small>${caption}</small>`:''}</span></div>`;
  const cashLeft=Math.max(0,plan.cash-plan.reserves), budgetLeft=Math.max(0,plan.budgetLeft);
  const equal=cashLeft===budgetLeft;
  const basis=equal?local('Saldo setelah komitmen dan sisa anggaran sama','Balance after commitments and budget remaining are equal')
    :budgetLeft<cashLeft?local('Sisa anggaran lebih kecil daripada saldo setelah komitmen','Budget remaining is lower than the balance after commitments')
    :local('Saldo setelah komitmen lebih kecil daripada sisa anggaran','Balance after commitments is lower than budget remaining');
  const billNotice=plan.bills===0?`<div class="safe-spend-bill-hint"><div><b>${local('Belum ada tagihan tercatat','No upcoming bills recorded')}</b><small>${local('Bukan berarti tidak ada tagihan.','This does not mean there are no bills.')}</small></div><button class="btn soft" type="button" id="safe-spend-add-bill">${ic('plus')}${local('Tambah tagihan','Add bill')}</button></div>`:'';
  body.innerHTML=`
    <div class="safe-spend-result-panel"><div class="safe-spend-status-line"><span class="safe-spend-status">${ic(plan.daily>0?'calc':'alert')}${badge}</span>${priorityCount?`<button class="decision-jump" type="button" data-decision-priority>${priorityCount} ${local('perlu ditinjau','to review')} ${ic('right')}</button>`:''}</div>
    <div class="safe-spend-result"><strong id="safe-spend-amount">${money(plan.daily)}</strong><span>/ ${local('hari','day')}</span></div>${period}${disclaimer}</div>
    ${homeCapture()}
    ${plan.bills>0?`<a href="#automation" class="safe-spend-commitment">${ic('clock')} ${local('Tagihan tercatat','Recorded bills')} <b>${money(plan.bills)}</b>${ic('right')}</a>`:''}
    ${billNotice}
    ${plan.daily===0?`<p class="safe-spend-caption">${local('Tidak ada ruang belanja harian dari saldo dan rencana tercatat. Tinjau kebutuhan serta komitmen dahulu.','Recorded balances and plans leave no daily spending room. Review essentials and commitments first.')}</p>`:''}
    <div class="safe-spend-disclosures"><details class="safe-spend-detail"><summary>${local('Dari mana angka ini?','How is this calculated?')}</summary>
    <div class="safe-spend-stats">
      ${stat('calc',local('Dasar hitungan','Calculation basis'),plan.available,basis)}
      ${stat('shield',local('Cadangan tercatat','Recorded reserves'),plan.reserves,plan.reserves===0?local('Belum ada komitmen tercatat untuk dicadangkan','No recorded commitments to reserve'):'')}
    </div>
      <dl>
      ${line(local('Saldo dompet yang dipakai','Eligible recorded wallet balance'),plan.cash)}
      ${line(local('Tagihan / belanja terjadwal','Scheduled bills / spending'),plan.bills)}
      ${line(local('Cadangan cicilan','Debt repayment reserve'),plan.debtReserve)}
      ${line(local('Cadangan tabungan','Savings reserve'),plan.savingReserve)}
      ${line(local('Cadangan berbagi','Giving reserve'),plan.givingReserve)}
      ${plan.otherReserve?line(local('Penyesuaian terjadwal','Scheduled adjustments'),plan.otherReserve):''}
      ${equal?line(local('Saldo setelah komitmen = sisa batas anggaran','Balance after commitments = remaining budget'),cashLeft):
        line(local('Saldo setelah komitmen','Balance after commitments'),cashLeft)+line(local('Sisa batas anggaran belanja','Remaining spending budget ceiling'),budgetLeft)}
      </dl><small>${local('Mengambil batas terendah antara sisa saldo dan anggaran, lalu dibagi jumlah hari. Dompet dana darurat serta tujuan transfer tabungan yang dianggarkan tidak dihitung. Komitmen sejenis yang mungkin tumpang tindih memakai nilai terbesar.', 'Uses the lower of remaining cash and budget, divided by days. Emergency wallets and destinations of budgeted savings transfers are excluded. Potentially overlapping commitments of the same kind use the larger amount.')}</small>
      ${plan.crossMonth?`<small>${local('Jadwal melewati akhir bulan. Tidak menambahkan dana atau anggaran bulan depan; memakai sisa anggaran bulan ini sebagai batas konservatif.', "The cycle crosses month end. No next-month funds or budget are added; the current month's remaining budget acts as a conservative ceiling.")}</small>`:''}
    <small>${disclaimerText}</small></details>${cycleControl}</div>${links('budgets',local('Lihat anggaran','View budget'))}`;
  const addBill=card.querySelector('#safe-spend-add-bill');
  if(addBill)addBill.onclick=()=>{
    if(!card.isConnected||workspaceKey()!==workspace)return;
    // A future-dated expense is one-time, not a Premium automation; save only after review.
    openTxSheet(null,{mode:'expense',date:shiftDay(today(),1),wallet:allWallets()[0]?.[0]||'Tunai'});
    toast(local('Pilih tanggal jatuh tempo tagihan, isi nominal, lalu periksa sebelum menyimpan.',"Choose the bill's due date, enter the amount, and review before saving."));
  };
  bindCycle();
}

// ---------- Decision centre: recorded activity, separate from future commitments ----------
const decisionLedger=()=>state.items.filter(t=>!state.sharedWorkspace||!privateEntry(t));
const shortDate=d=>new Date(d+'T12:00:00').toLocaleDateString(locale(),{day:'numeric',month:'short'});
const maskedDecision=()=>`<p class="decision-note">${local('Nominal dan rincian disembunyikan.','Amounts and details are hidden.')}</p>`;
const decisionLink=(icon,title,detail,href,attrs='')=>`<a class="decision-row" href="${href}" ${attrs}><span class="decision-icon">${ic(icon)}</span><span><b>${title}</b><small>${detail}</small></span>${ic('right')}</a>`;
const emptyDecision=(icon,title,description)=>`<div class="decision-empty">${ic(icon)}<div><b>${title}</b><p>${description}</p></div></div>`;
function decisionPanels(){
  return `<aside class="home-today" aria-label="${local('Fokus keuangan','Financial focus')}">
    <section class="card decision-panel" id="home-priorities"><div class="card-head"><h2 data-sentence-case>${local('Perlu ditinjau','Needs attention')}</h2><span class="decision-count" aria-live="polite"></span></div><div class="decision-priority-body" aria-live="polite"><p class="decision-note">${local('Memeriksa catatanmu…','Checking your records…')}</p></div></section>
    ${dailyReviewCard()}
    <button type="button" id="week-review-open" class="card review-link week-review-link">${ic('calendar')}<span><b>${lang === 'en' ? 'Weekly financial review' : 'Review keuangan mingguan'}</b><small>${lang === 'en' ? 'See spending and your next steps' : 'Lihat belanja dan langkah berikutnya'}</small></span>${ic('right')}</button>
    <details class="home-secondary-activity"><summary>${ic('list')}<span>${local('Riwayat & komitmen','History & commitments')}</span>${ic('chev')}</summary>
    ${recentDecisionCard()}
    <section class="card decision-panel" id="home-timeline"><div class="card-head"><h2>${local('Komitmen terdekat','Upcoming commitments')}</h2><a class="link" href="#summary">${local('Kalender','Calendar')}</a></div><div class="decision-timeline-body"><p class="decision-note">${local('Memeriksa tanggal…','Checking dates…')}</p></div></section></details>
  </aside>`;
}
function upcomingCommitments(ledger,rules,date,through){
  const ids=new Set(ledger.map(t=>t.id));
  const rows=ledger.filter(t=>t.type==='expense'&&calendarDate(t.date)&&t.date>date&&t.date<=through&&t.amount>0)
    .map(t=>({name:t.note||t.subcategory||t.category,date:t.date,amount:t.amount,kind:'future'}));
  // Display only the next recorded recurring date and omit already-recorded automatic entries.
  if((hasAutomation||demo)&&Array.isArray(rules))for(const r of rules)
    if(validRule(r)&&r.active&&r.next<=through&&(!r.end||r.next<=r.end)
      &&(!state.sharedWorkspace||(!state.privateWallets.includes(r.wallet)&&r.privacy!=='private'))&&!ids.has('auto-'+r.id+'-'+r.next))
      rows.push({name:r.name,date:r.next,amount:r.amount,kind:'rule'});
  // A debt asset due date is not necessarily an instalment amount: label the remaining balance.
  if(!state.sharedWorkspace)for(const a of state.assets)
    if(a.kind==='utang'&&Number.isFinite(a.value)&&a.value>0&&calendarDate(a.due)&&a.due<=through)
      rows.push({name:a.name,date:a.due,amount:a.value,kind:'debt'});
  return rows.sort((a,b)=>a.date.localeCompare(b.date)||String(a.name).localeCompare(String(b.name)));
}
function mountDecisions(page,date,rules,plan){
  const priority=$('.decision-priority-body',page),timeline=$('.decision-timeline-body',page);
  if(!priority||!timeline)return;
  const count=$('.decision-count',page);
  if(isHidden()){priority.innerHTML=timeline.innerHTML=maskedDecision();count.textContent='';return 0;}
  const ledger=decisionLedger(),through=shiftDay(date,6),month=date.slice(0,7);
  const obligations=upcomingCommitments(ledger,rules,date,through),attention=[];
  if(plan?.status!=='ready'){
    const x=({budget:['target','budgets',local('Buat anggaran','Create a budget'),local('Siapkan batas belanja bulan ini.','Set this month’s spending limit.')],
      wallet:['wallet','wallets',local('Lengkapi saldo dompet','Complete wallet balances'),local('Periksa saldo awal dan pemasukan.','Check opening balances and income.')],
      debt:['wallet','budgets',local('Atur rencana cicilan','Plan debt repayment'),local('Ada utang tanpa tenggat atau rencana cicilan.','Debt has no due date or repayment plan.')],
      amount:['alert','tx',local('Periksa nominal','Review amounts'),local('Jumlah terlalu besar untuk dihitung dengan aman.','Amounts are too large to calculate safely.')],
      schedule:['clock','automation',local('Periksa jadwal','Check schedules'),local('Jadwal belum dapat diperiksa.','Schedules could not be checked.')]}[plan?.status]);
    if(x)attention.push(decisionLink(x[0],x[2],x[3],'#'+x[1]));
  }else if(plan.daily===0)attention.push(decisionLink('alert',local('Periksa ruang belanja','Review spending room'),local('Estimasi belanja harian saat ini nol.','Today’s spending estimate is zero.'),'#budgets'));
  const urgent=obligations.filter(o=>o.date<=shiftDay(date,2));
  if(urgent.length){
    const first=urgent[0];
    attention.push(decisionLink('clock',local('Tinjau komitmen terdekat','Review upcoming commitments'),
      esc(first.name)+' · '+esc(shortDate(first.date))+' · '+urgent.length+' '+local('catatan','records'),
      '#home-timeline','data-decision-timeline'));
  }
  if(state.settings.budgetAlerts){
    // Same budget amounts and categories, but as-of today, not future-dated spending.
    const actual=ledger.filter(t=>calendarDate(t.date)&&t.date.startsWith(month)&&t.date<=date);
    const row=alertRows(month).filter(r=>r.amount>0).map(r=>({...r,spent:groupItems(actual,r.cat).filter(t=>!r.sub||t.subcategory===r.sub).reduce((sum,t)=>sum+t.amount,0)}))
      .map(r=>({...r,pct:r.spent/r.amount})).filter(r=>r.pct>0&&r.pct*100>=state.settings.alertAt).sort((a,b)=>b.pct-a.pct)[0];
    if(row)attention.push(decisionLink('target',local(row.pct>1?'Anggaran lewat batas':'Anggaran mendekati batas',row.pct>1?'Budget exceeded':'Budget near limit'),
      esc(rowName(row))+' · '+Math.round(row.pct*100)+'% · '+local('s.d. hari ini','through today'),
      '#tx',`data-decision-cat="${esc(row.cat)}" data-decision-sub="${esc(row.sub||'')}" data-decision-month="${month}" data-decision-date="${date}"`));
  }
  count.textContent=attention.length?String(attention.length):'';
  priority.innerHTML=attention.length?`<div class="decision-rows">${attention[0]}${attention.length>1?`<details class="decision-more"><summary>${local('Lihat','View')} ${attention.length-1} ${local('prioritas lainnya','more priorities')} ${ic('chev')}</summary>${attention.slice(1).join('')}</details>`:''}</div>`:
    emptyDecision('check',local('Belum ada prioritas dari catatan ini','No priorities from these records'),local('Cocokkan transaksi dan tagihan. Catatan yang belum masuk tidak ikut diperiksa.','Check transactions and bills. Unrecorded commitments are not checked.'))+`<a href="#tx" class="link decision-review-link">${local('Tinjau transaksi','Review transactions')} ${ic('right')}</a>`;
  const kind={future:local('Pengeluaran bertanggal mendatang','Future-dated expense'),rule:local('Jadwal berulang berikutnya','Next recurring date'),debt:local('Sisa utang tercatat','Recorded debt balance')};
  const rows=obligations.slice(0,3).map(o=>{
    const href=o.kind==='debt'?'#assets':o.kind==='rule'?'#automation':'#tx';
    const attr=o.kind==='future'?`data-decision-date="${o.date}" data-decision-type="expense"`:'';
    const due=o.kind!=='future'&&o.date<=date?`<em class="decision-due">${local('Tenggat perlu ditinjau','Due date to review')}</em>`:'';
    return `<a class="timeline-row" href="${href}" ${attr}><time datetime="${o.date}">${esc(shortDate(o.date))}</time><span><b>${esc(o.name||kind[o.kind])}</b><small>${kind[o.kind]}${due}</small></span><strong>${money(o.amount)}</strong>${ic('right')}</a>`;
  });
  timeline.innerHTML=`<p class="decision-note">${local('7 hari ke depan + tenggat lama','Next 7 days + past due dates')} · ${shortDate(date)}–${shortDate(through)}</p>
    ${rows.length?`<div class="timeline-list">${rows.join('')}</div>`:emptyDecision('calendar',local('Belum ada komitmen tercatat','No commitments recorded'),local('Tambahkan jadwal tagihan.','Add a bill schedule.'))}
    ${obligations.length>3?`<p class="decision-note">${obligations.length-3} ${local('catatan lainnya. Lihat transaksi, aset, atau otomasi.','more records. See transactions, assets or automation.')}</p>`:''}
    ${rules===null?`<p class="decision-note">${local('Jadwal berulang belum dapat dibaca.','Recurring schedules could not be read.')}</p>`:''}
    <div class="timeline-footer"><button class="btn soft" type="button" data-decision-add>${ic('plus')} ${local('Catat tagihan','Record a bill')}</button>${(demo||hasAutomation)?`<a href="#automation" class="link">${local('Otomasi','Automation')}</a>`:''}</div>
    <details class="visual-info"><summary>${ic('info')}${local('Tentang komitmen','About commitments')}</summary><small class="decision-note">${local('Rencana, bukan saldo pasti. Komitmen terkait bisa merujuk pada kewajiban yang sama.','Planned records, not a guaranteed balance. Related commitments can refer to the same obligation.')}</small></details>`;
  return attention.length;
}
function recordedHistory(date,ledger){
  if(isHidden())return maskedDecision();
  const days=recordedDailyExpenses(ledger,date),total=days.reduce((sum,d)=>sum+d.total,0),scale=Math.max(0,...days.map(d=>d.total));
  const dayLabel=iso=>new Date(iso+'T12:00:00').toLocaleDateString(locale(),{weekday:'short'});
  if(!days.some(d=>d.recordedDays))return emptyDecision('chart',local('Belum ada catatan 7 hari ini','No records in the last 7 days'),local('Catat transaksi terlebih dahulu.','Record your transactions first.'));
  return `<div class="history-total"><strong>${money(total)}</strong><span>${local('Pengeluaran tercatat','Recorded expenses')}</span></div><div class="history-bars" aria-label="${local('Pengeluaran harian tercatat, bukan patokan harian','Recorded daily expenses, not daily allowances')}">
    ${days.map(d=>`<a class="history-day" href="#tx" data-decision-date="${d.date}" data-decision-type="expense" aria-label="${esc(shortDate(d.date)+' · '+(d.recordedDays?money(d.total):local('Belum tercatat','No records')))}"><span class="history-value">${d.recordedDays?esc(compact(d.total)):'–'}</span><span class="history-bar"><i style="height:${scale?Math.max(d.total>0?3:0,d.total/scale*100):0}%"></i></span><b>${esc(dayLabel(d.date))}</b><small>${Number(d.date.slice(-2))}</small></a>`).join('')}
  </div><p class="decision-note">${local('Tanda – berarti tidak ada catatan normal pada hari itu, bukan pengeluaran pasti nol. Hari ini mungkin belum lengkap.','– means no normal records that day, not necessarily zero spending. Today may be incomplete.')}</p>`;
}
function recordedMonth(date,ledger){
  if(isHidden())return maskedDecision();
  const ym=date.slice(0,7),prev=shiftMonth(ym,-1),elapsed=Number(date.slice(-2));
  const current=ledger.filter(t=>t.date.startsWith(ym)&&t.date<=date);
  const income=current.filter(isIncome).reduce((sum,t)=>sum+t.amount,0),expense=current.filter(isExpense).reduce((sum,t)=>sum+t.amount,0);
  const line=(label,value)=>`<div><span>${label}</span><b>${money(value)}</b></div>`;
  const prevThrough=prev+'-'+String(elapsed).padStart(2,'0');
  const previous=elapsed<=daysInMonth(prev)?ledger.filter(t=>t.date.startsWith(prev)&&t.date<=prevThrough&&isExpense(t)):[];
  const prevExpense=previous.reduce((sum,t)=>sum+t.amount,0);
  const comparison=current.some(isExpense)&&previous.length&&prevExpense>0
    ?`<p class="month-comparison">${local('Bulan lalu (hari setara)','Last month (same days)')}: <b>${money(prevExpense)}</b><br>${local('Selisih tercatat','Recorded difference')}: <b>${money(expense-prevExpense,{sign:true})}</b></p>`
    :`<p class="decision-note">${local('Data pembanding belum cukup.','Not enough comparable data.')}</p>`;
  return `<p class="decision-note">${esc(monthName(ym))} · ${local('s.d.','through')} ${esc(shortDate(date))}</p><div class="month-recorded-list">${line(local('Pemasukan','Income'),income)}${line(local('Pengeluaran','Expenses'),expense)}${line(local('Arus kas bersih','Net cash flow'),income-expense)}</div>${comparison}`;
}
function recentDecisionCard(){
  const date=today(),recent=decisionLedger().filter(t=>t.date<=date).slice(0,3);
  return `<section class="card decision-panel" id="home-recent"><div class="card-head"><h2>${tr('Transaksi terakhir')}</h2><a class="link" href="#tx">${tr('Lihat semua')}</a></div>${isHidden()?maskedDecision():recent.length?`<div class="tx-list">${recent.map(txRow).join('')}</div>`:`<p class="decision-note">${local('Belum ada transaksi yang tercatat s.d. hari ini.','No transactions recorded through today.')}</p>`}</section>`;
}
function supportingDecisions(){
  const ledger=decisionLedger(),date=today();
  return `<div class="home-support-grid">
    <section class="card decision-panel" id="home-history"><div class="card-head"><h2>${local('Belanja 7 hari terakhir','Last 7 days of spending')}</h2><a href="#tx" data-decision-from="${shiftDay(date,-6)}" data-decision-date="${date}" data-decision-type="expense" class="link">${local('Detail','Details')}</a></div>${recordedHistory(date,ledger)}</section>
    <section class="card decision-panel" id="home-month-recorded"><div class="card-head"><h2>${local('Arus kas tercatat','Recorded cash flow')}</h2><a href="#reports" class="link">${tr('Laporan')}</a></div>${recordedMonth(date,ledger)}</section>
  </div>`;
}
const decisionBindings=new WeakMap();
function bindDecisions(page){
  const workspace=workspaceKey();
  decisionBindings.get(page)?.abort();
  const controller=new AbortController();decisionBindings.set(page,controller);
  page.addEventListener('click',e=>{
    const link=e.target.closest('[data-decision-date],[data-decision-timeline],[data-decision-add],[data-decision-priority]');
    if(!link||!page.contains(link)||workspaceKey()!==workspace)return;
    if(link.hasAttribute('data-decision-priority')){
      const target=$('#home-priorities',page);target?.scrollIntoView({block:'center'});target?.querySelector('a')?.focus({preventScroll:true});return;
    }
    if(link.hasAttribute('data-decision-timeline')){
      $('.home-secondary-activity',page).open=true;
      e.preventDefault();const timeline=$('#home-timeline',page);timeline?.scrollIntoView({block:'center'});timeline?.querySelector('a')?.focus({preventScroll:true});return;
    }
    if(link.hasAttribute('data-decision-add')){
      openTxSheet(null,{mode:'expense',date:shiftDay(today(),1),wallet:allWallets().find(([w])=>!state.sharedWorkspace||!state.privateWallets.includes(w))?.[0]||'Tunai'});
      toast(local('Pilih tanggal jatuh tempo dan periksa sebelum menyimpan.','Choose the due date and review before saving.'));return;
    }
    resetFilter();const d=link.dataset.decisionDate;
    Object.assign(state.filter,{from:link.dataset.decisionFrom||(link.dataset.decisionMonth?link.dataset.decisionMonth+'-01':d),to:d,
      ...(link.dataset.decisionCat?{cat:link.dataset.decisionCat,sub:link.dataset.decisionSub,month:link.dataset.decisionMonth,type:'expense'}:{type:link.dataset.decisionType||''})});
    state.txView='list';
  },{signal:controller.signal});
}

const quickButtons = `<button class="btn soft" id="income-now">${ic("down")}${tr('Pemasukan')}</button><button class="btn soft" id="expense-now">${ic("up")}${tr('Pengeluaran')}</button><button type="button" class="btn soft" id="home-quick-entry">${ic('spark')}${lang === 'en' ? 'Quick entry' : 'Catat cepat'}</button>`;
function bindQuick(page) {
  const wallet = allWallets()[0]?.[0] || 'Tunai';
  $('#income-now', page).onclick = () => openTxSheet(null, { mode:'income', wallet, category:'Pemasukan', subcategory:'Gaji' });
  $('#expense-now', page).onclick = () => openTxSheet(null, { mode:'expense', wallet });
  $('#home-quick-entry', page).onclick = () => import('./transaction-form.js').then(m => m.openQuickTxSheet());
}
export function renderHome(page) {
  const existingMore=page.querySelector('#home-more-info')?.open;
  const existingActivity=page.querySelector('.home-secondary-activity')?.open;
  if (!state.items.length) {
    const month = alertMonth();
    page.innerHTML = `${safeSpendCard()}${dailyReviewCard()}<section class="card first-entry">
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
    mountSafeSpend(page);
    mountDailyReview(page,{viewDay:date=>{resetFilter();Object.assign(state.filter,{from:date,to:date});state.txView="list";location.hash="tx";},addDay:date=>openTxSheet(null,{date})});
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
  const charity = demo || !requiredPlan('zakat',state.startedFree);
  const z = charity ? tracking() : null;
  const zakat = charity ? zakatCard(false, z) : '';
  const status = !charity ? 'Premium' : z.due ? 'Haul · ' + new Date(z.due+'T12:00:00').toLocaleDateString(locale(),{dateStyle:'medium'}) : !z.fresh ? tr("Periksa harga emas") : z.wealth >= z.nisab ? tr("Nisab tercapai") : tr("Belum mencapai nisab");

  page.innerHTML = `
    <div class="home-decision-grid">${safeSpendCard()}${decisionPanels()}</div>
    <details class="home-more-info" id="home-more-info"><summary>${ic('chart')}<span>${local('Ringkasan & analisis lebih lengkap','More summaries & analysis')}</span>${ic('chev')}</summary>
    ${supportingDecisions()}
    <p class="decision-context-note">${!isHidden()&&decisionLedger().some(t=>t.date>today())?local('Ringkasan buku di bawah mencakup transaksi bertanggal mendatang, berbeda dari arus kas tercatat s.d. hari ini.','The ledger summary below includes future-dated transactions, unlike recorded cash flow through today.'):local('Ringkasan saldo buku dan anggaran tersimpan.','Ledger balance and saved budget summary.')}</p>
    <div class="overview-head">${heroHtml(ym, s)}${overview(ym)}</div>
    <div class="overview-body view-content">
      <div class="ledger-tools"><div class="quick-actions">${quickButtons}</div><a id="home-zakat" href="#zakat">${ic("gift")}<span><b>${tr('Zakat & Kebaikan')}</b><small>${status}</small></span>${ic("right")}</a></div>
      ${familySnapshot(ym, s)}


      ${moduleLauncher()}
    </div>
    <section class="card wallet-view view-content">
      <div class="card-head"><h2>${tr('Dompet')} · ${wallets.length}</h2><a class="link" href="#wallets">${tr('Kelola')} →</a></div>
      <div class="wallet-grid">${wallets.map(([w, v]) => `<a href="#tx" data-wallet="${esc(w)}">
        <span class="wallet-badge">${avText(w,true)}</span><span>${esc(w)}<b class="${v < 0 ? 'neg' : ''}">${money(v)}</b></span>${ic('right')}
      </a>`).join('')}</div>
    </section>
    <div class="view-content analysis-view">
    <div class="home-metrics">
      <a class="stat" href="#reports"><span>${ic('chart')}${tr('Arus kas bersih')}</span><b>${money(s.income - s.expense)}</b></a>
      <a class="stat" href="#reports"><span>${ic('list')}${tr('Rata-rata pengeluaran harian')}</span><b>${money(Math.round(avg))}</b></a>
    </div>
    ${hasAdvisor && !demo && !requiredPlan('advisor',state.startedFree) ? advisorCard(ym) : ''}
    ${prev.expense ? `<div class="insight"><span class="mi">${ic('spark')}</span><p>${tr('Pengeluaran {m} {dir} {p} dibanding bulan lalu. Rata-rata {avg} per hari.', {
      m: monthName(ym, 'long').split(' ')[0], dir: change >= 0 ? tr('naik') : tr('turun'),
      p: `<b>${Math.abs(Math.round(change * 100))}%</b>`, avg: `<b>${money(avg)}</b>`,
    })}</p></div>` : ''}
    ${(() => {
      const donut = donutCard(s.items.filter(isExpense), 'Pengeluaran bulan ini', 'subcategory', periodFor('month', ym));
      const bud = `<div class="card"><div class="card-head"><h2>${tr('Anggaran')}</h2><a class="link" href="#budgets">${tr(budgets.length ? 'Kelola' : 'Atur')}</a></div>
        ${budgets.length ? budgets.map(budgetRowHtml).join('') : `<p class="muted small">${tr('Belum ada anggaran. Atur batas belanja bulanan per kategori supaya pengeluaran lebih terkendali.')}</p>`}</div>`;
      return `<div class="chart-pair">${donut}${bud}</div>`;
    })()}
    </div>
    <div class="view-content duo ${zakat ? '' : 'single'}">${habitCard()}<div>${zakat}${charity?homeGiving():''}</div></div></details>`;
  const views = sectionPicker('dashboardView', ['Ringkasan', 'Dompet', 'Analisis', 'Kebiasaan'],
    $$('.view-content', page).map(panel => [panel]));
  views.classList.add('view-switch');
  if(existingMore) $('#home-more-info',page).open=true;
  if(existingActivity) $('.home-secondary-activity',page).open=true;
  $('#week-review-open', page)?.addEventListener('click', () => {
    $('#home-more-info',page).open=true;
    views.children[3]?.click();
    const review = $('#week-review', page);
    if (review) { review.open = true; review.querySelector('summary')?.focus({preventScroll:true}); review.scrollIntoView({block:'start'}); }
  });
  $$('[data-week-tx]', page).forEach(link => link.addEventListener('click', () => {
    resetFilter(); const now = today(); Object.assign(state.filter, {from:shiftDay(now,-6), to:now});
  }));
  mountSafeSpend(page);
  mountDailyReview(page,{viewDay:date=>{resetFilter();Object.assign(state.filter,{from:date,to:date});state.txView="list";location.hash="tx";},addDay:date=>openTxSheet(null,{date})});
  firstBudget(page, ym);
  mountPurchase(page, ym, openTxSheet);
  bindDecisions(page);
  if (hasAdvisor && !demo && !requiredPlan('advisor',state.startedFree)) bindAdvisor(page, s, ym);
  bindTxRows($('.overview-body', page));
  bindTxRows($('#home-recent',page));
  $$('[data-wallet]', page).forEach((a) => a.addEventListener('click', () => { resetFilter(); state.filter.wallet = a.dataset.wallet; }));
  $$('[data-home-budget-cat]', page).forEach(link => link.addEventListener('click', () => {
    resetFilter();
    Object.assign(state.filter,{month:link.dataset.homeBudgetMonth,cat:link.dataset.homeBudgetCat,sub:link.dataset.homeBudgetSub,type:'expense'});
    state.txView='list';
  }));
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
