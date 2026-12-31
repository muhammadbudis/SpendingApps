import { demo } from '../config/demo.js';
// Editable monthly plan. Drafts stay separate from the saved budget and transactions.
import { lang, t as tr } from '../core/i18n.js';
import { state, inMonth, isExpense, sum, monthStats } from '../core/state.js';
import { isGivingGroup, debtSummary, payoffMonths, afterDebt } from './payday-plan.js';
import { dailyPlan } from './daily.js';
import { today, money, num, shiftMonth, isHidden } from '../core/format.js';
import { LIMITS, safeKey } from '../core/sanitize.js';
import { esc } from '../core/utils.js';
import * as db from '../core/db.js';
import { ic } from '../ui/icons.js';
import { planningJourney } from '../ui/planning-journey.js';
import { render, toast } from '../ui/shell.js';
import { catSubs } from './categories.js';
import { monthBudget, prevBudgetMonth, isSavingGroup, allocatedTo, budgetRows, statusClass } from './budget-model.js';
import { budgetMonthNav, budgetGroups, sourceValues, renderBudgetOverview, desktopBudgetOrder, mountBudgetColumnRail } from '../pages/budgets.js';
import * as cloud from '../services/cloud.js';
import { alertRows, rowName, checkBudgets } from './budget-alerts.js';
import { eventCount } from '../services/metrics.js';
import { downloadBudgetTemplate, pickBudgetFile } from './budget-import.js';

const l = (id, en) => lang === 'en' ? en : id;
const drafts = new Map();
export const budgetDraftPending = ym => !!drafts.get(`${db.workspaceKey()}:${ym}`)?.dirty;
let unloadBound = false;
let plannerLayoutBinding;
const snapshot = ym => JSON.stringify([monthBudget(ym), state.budgetCaps[ym] || {}, state.budgetFunds[ym] ?? '', state.budgetDebtPlans[ym] ?? '']);
const rowsFrom = values => Object.entries(values).map(([key, amount]) => ({ key, value: String(amount) }));
// A starting point for editing, not a financial recommendation.
export function starterSplit(groups) {
  const needs = groups.find(g => /^(kebutuhan|needs?)$/i.test(g));
  const wants = groups.find(g => /^(keinginan|wants?)$/i.test(g));
  const savings = groups.find(g => /^(tabungan|savings?)$/i.test(g));
  const giving = groups.find(g => /^(berbagi|giving|zakat & kebaikan)$/i.test(g));
  if (!needs || !wants || !savings) return [];
  return giving ? [[needs,60],[wants,20],[savings,15],[giving,5]] : [[needs,60],[wants,20],[savings,20]];
}
export function starterAmounts(split, funds) {
  if (!Number.isSafeInteger(funds) || funds <= 0 || !split.length) return {};
  const values = Object.create(null);
  let used = 0;
  split.forEach(([key, pct], i) => {
    const amount = i === split.length - 1 ? funds - used : Math.floor(funds * pct / 100);
    if (amount > 0) values[key] = amount;
    used += amount;
  });
  return values;
}
export function plannerAmount(value, optional = false) {
  const raw = String(value).trim();
  if (!raw) return optional ? null : NaN;
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+)$/.test(raw)) return NaN;
  const amount = Number(raw.replace(/[.,]/g, ''));
  return Number.isSafeInteger(amount) && amount <= LIMITS.amount && amount >= 0 ? amount : NaN;
}

export function renderBudgetPlanner(page) {
  plannerLayoutBinding?.abort();
  state.bmonth ||= today().slice(0, 7);
  const ym = state.bmonth;
  const workspace = db.workspaceKey();
  const draftKey = `${workspace}:${ym}`;
  const groups = budgetGroups(ym);
  const previous = prevBudgetMonth(ym);
  const starter = starterSplit(groups);
  const hasAverage = Object.keys(sourceValues(ym, 'avg')).length > 0;
  const income = monthStats(ym).income;
  const debt = debtSummary(state.assets, ym, today());
  let draft = drafts.get(draftKey);
  if (!draft || !draft.dirty) {
    draft = { rows: rowsFrom(monthBudget(ym)), caps: { ...state.budgetCaps[ym] }, funds: String(state.budgetFunds[ym] ?? ''), debt: String(state.budgetDebtPlans[ym] ?? ''), base: snapshot(ym), dirty: false, auto: !!state.settings.budgetAutoCopy };
    drafts.set(draftKey, draft);
  }
  if (!unloadBound) {
    window.addEventListener('beforeunload', event => {
      if ([...drafts.values()].some(d => d.dirty)) { event.preventDefault(); event.returnValue = ''; }
    });
    unloadBound = true;
  }
  const nav = budgetMonthNav();
  // This is the saved-month alert view, not the draft plan or a new calculation.
  const attention = alertRows(ym).filter(row => row.pct > 1 || row.pct * 100 >= state.settings.alertAt).sort((a,b) => b.pct-a.pct);
  const savedUsage = new Map(budgetRows(ym).map(row => [row.key, row]));
  page.innerHTML = `<section class="bp-workspace" data-month="${ym}">
    <div class="bp-toolbar">${nav.html}<div class="bp-toolbar-actions">
      <button type="button" class="btn ghost" id="bp-review">${ic('chart')}${l('Lihat pemakaian', 'View spending')}</button>
    </div></div>
    ${attention.length ? `<details class="bp-attention bp-attention-compact" aria-labelledby="bp-attention-title">
      <summary class="bp-attention-heading"><span class="bp-attention-icon" aria-hidden="true">${ic('alert')}</span><b id="bp-attention-title">${l('Perlu perhatian','Needs attention')} (${attention.length})</b>${ic('chev')}</summary><div class="bp-attention-body"><p>${l('Pemakaian anggaran tersimpan, bukan perubahan draf.','Saved budget usage, not draft changes.')}</p>
      <ul>${attention.slice(0,3).map(row => `<li><span>${esc(rowName(row))}</span><b class="${row.pct > 1 ? 'neg' : 'warnc'}">${row.pct > 1 ? l('Lewat batas','Over budget') : l('Mendekati batas','Near limit')}${isHidden() ? '' : ' &middot; '+Math.round(row.pct*100)+'%'}</b></li>`).join('')}</ul>
      <button type="button" class="btn soft bp-attention-review">${l('Tinjau semua','Review all')} (${attention.length}) ${ic('right')}</button>
    </div></details>` : ''}
    <form id="bp-form" class="bp-grid" novalidate><fieldset class="bp-fields">
      <section class="bp-live" aria-label="${l('Dana dan sisa anggaran', 'Funds and remaining budget')}">
        <div id="bp-live-balance" class="bp-live-balance" role="status"><span id="bp-live-label"></span><strong id="bp-live-value"></strong><small id="bp-live-context"></small></div>
        <div class="bp-live-funds">
          <label class="bp-funds" for="bp-funds">${l('Dana rencana', 'Planned funds')}</label>
          <div class="bp-currency"><span>Rp</span><input id="bp-funds" inputmode="numeric" placeholder="${l('Isi jumlah dana', 'Enter available funds')}" value="${draft.funds ? num(plannerAmount(draft.funds)) : ''}" aria-describedby="bp-funds-help"></div>
          <p id="bp-funds-help" class="bp-help">${l('Masukkan dana rencana, bukan saldo rekening.', 'Enter planned funds, not account balance.')}</p>
          <button type="button" class="link bp-funds-income" id="bp-use-income" ${income > 0 ? '' : 'disabled'}>${l('Pakai pemasukan tercatat', 'Use recorded income')}</button>
        </div>
        <figure class="bp-allocation" id="bp-allocation" hidden>
          <figcaption><b>${l('Komposisi rencana','Plan breakdown')}</b><span id="bp-allocation-note"></span></figcaption>
          <div class="bp-allocation-track" aria-hidden="true">${['expense','debt','savings','giving','remaining'].map(key=>`<i data-bp-segment="${key}"></i>`).join('')}</div>
          <ul aria-hidden="true"><li data-bp-legend="expense">${l('Belanja','Spending')}</li><li data-bp-legend="debt">${l('Cicilan','Repayment')}</li><li data-bp-legend="savings">${l('Tabungan','Savings')}</li><li data-bp-legend="giving">${l('Berbagi','Giving')}</li><li data-bp-legend="remaining">${l('Belum dialokasikan','Unallocated')}</li></ul>
        </figure>
        <p id="bp-live-status" class="bp-live-status"></p><p id="bp-live-error" class="bp-live-error" role="alert"></p>
        <button type="submit" id="bp-save-quick" class="btn primary bp-save-quick" hidden>${l('Simpan', 'Save')}</button>
      </section>
      <section class="bp-panel bp-plan"><header class="bp-plan-heading"><div><h2>${l('Pos anggaran', 'Budget items')} <small id="bp-item-count"></small></h2></div><button type="button" class="btn primary bp-add" id="bp-add">${ic('plus')}${l('Tambah pos', 'Add item')}</button></header>
        <div class="bp-columns" aria-hidden="true"><span>${l('Pos anggaran', 'Budget item')}</span><span>${l('Anggaran bulanan', 'Monthly budget')}</span></div>
        <div id="bp-rows"></div>
        <details class="bp-disclosure bp-planning-tools"><summary><span>${l('Rencana gaji, utang & berbagi','Payday, debt & giving')}</span>${ic('chev')}</summary><div class="bp-disclosure-body">
        <div class="bp-quick"><b>${l('Rencana gajian keluarga', 'Household payday plan')}</b>
          <div class="bp-income"><span>${l('Pemasukan bulan ini tercatat', 'Recorded income this month')}</span><b>${money(income)}</b></div>
          <section class="bp-debt"><header><h3>${l('Target bebas utang', 'Debt-free target')}</h3><a href="#assets" class="link">${l('Kelola utang', 'Manage debts')}</a></header>
            <div class="bp-debt-stats"><div><small>${l('Sisa utang tercatat saat ini', 'Recorded debt outstanding now')}</small><b>${debt.recorded ? money(debt.balance) : l('Belum tercatat', 'Not recorded')}</b></div><div><small>${l('Cicilan tercatat bulan ini', 'Recorded repayments this month')}</small><b>${money(debt.paid)}</b></div></div>
            <label class="bp-funds" for="bp-debt">${l('Rencana cicilan bulan ini (opsional)', 'Planned debt repayment this month (optional)')}</label><div class="bp-currency"><span>Rp</span><input id="bp-debt" inputmode="numeric" placeholder="0" value="${draft.debt ? num(plannerAmount(draft.debt)) : ''}" aria-describedby="bp-debt-hint"></div>
            <p class="bp-help" id="bp-debt-progress" hidden></p>
            <p class="bp-help" id="bp-debt-hint"></p>
          </section>
          <p>${l('Pilih rancangan awal dan sesuaikan nominalnya sebelum menyimpan.', 'Choose a starting point and adjust amounts before saving.')}</p>
          <div class="bp-extra-actions">
            <button type="button" class="btn ghost" id="bp-starter" ${starter.length ? '' : 'hidden'}>${ic('spark')}${l('Template', 'Template')} ${starter.map(([,pct]) => pct).join('/')}</button>
            <button type="button" class="btn ghost" data-source="avg" ${hasAverage ? '' : 'hidden'}>${l('Rata-rata 3 bulan', 'Three-month average')}</button>
          </div>
          <small ${starter.length ? '' : 'hidden'}>${esc(starter.map(([group,pct]) => tr(group) + ' ' + pct + '%').join(' · '))}</small>
        </div>
        <div class="journey-practice journey-compact"><h3>${l('Pisahkan tagihan dan biaya masa depan','Separate bills from future costs')}</h3><p>${l('Tagihan bulanan dapat dijadwalkan. Biaya tidak bulanan seperti pajak kendaraan, servis, sekolah, atau mudik cocok dijadikan target tabungan. Jangan menghitung alokasi yang sama dua kali.','Schedule monthly bills. Non-monthly costs such as vehicle tax, servicing, school and holiday travel can be savings goals. Avoid counting the same allocation twice.')}</p><div class="journey-examples"><a href="#automation">${ic('calendar')}${l('Jadwalkan tagihan','Schedule bills')}</a><a href="#goals">${ic('flag')}${l('Rencanakan biaya besar','Plan future costs')}</a></div></div>
        <div class="bp-payday-giving"><div><b>${l('Zakat & berbagi', 'Zakat & giving')}</b><p class="bp-help">${l('Sisihkan sesuai kemampuan atau hasil pemeriksaan zakat. Ini rencana, bukan pembayaran atau penetapan kewajiban.', 'Allocate according to your means or a verified zakat assessment. This is a plan, not a payment or obligation calculation.')}</p></div><div class="bp-payday-actions"><button type="button" id="bp-add-giving" class="btn ghost">${l('Tambah pos berbagi', 'Add giving item')}</button><a class="link" href="#zakat">${l('Cek zakat & haul', 'Check zakat & haul')}</a></div></div>
        </div></details>
        <details class="bp-advanced bp-disclosure"><summary><span>${l('Pengaturan lanjutan', 'Advanced settings')}</span>${ic('chev')}</summary><div class="bp-disclosure-body">
          <p class="bp-help">${l('Batas kategori hanya membatasi jumlah pos di dalamnya, bukan menambah total anggaran.', 'Category limits constrain the items within them; they do not add to your budget.')}</p>
          <div class="bp-caps">${[...new Set([...groups, ...Object.keys(draft.caps)])].map(g => `<label><span>${esc(tr(g))}</span><input inputmode="numeric" data-cap="${esc(g)}" placeholder="${l('Tanpa batas', 'No limit')}" value="${draft.caps[g] ? num(plannerAmount(draft.caps[g])) : ''}"></label>`).join('')}</div>
          <div class="bp-extra-actions">
      ${previous ? `<button type="button" class="btn ghost" data-source="copy">${ic('copy')}${l('Salin anggaran sebelumnya', 'Copy previous budget')}</button>` : ''}
<button type="button" class="btn ghost" data-source="last">${l('Dari belanja bulan lalu', 'Use last month’s spending')}</button></div>
          <label class="bp-auto"><input type="checkbox" id="bp-auto" ${draft.auto ? 'checked' : ''}>${l('Salin anggaran otomatis setiap bulan', 'Copy the budget automatically each month')}</label>
          <div class="bp-extra-actions"><button type="button" class="btn ghost" id="bp-import">${l('Impor anggaran', 'Import budget')}</button><button type="button" class="btn ghost" id="bp-template">${l('Unduh template', 'Download template')}</button><a href="#categories">${l('Kelola kategori', 'Manage categories')} →</a></div>
        </div></details>
      </section>
      <aside class="bp-panel bp-summary"><h2>${l('Rincian rencana', 'Plan details')}</h2>

        <dl><div><dt>${l('Belanja & tagihan', 'Spending & bills')}</dt><dd id="bp-expense"></dd></div><div id="bp-giving-line"><dt>${l('Zakat & berbagi', 'Zakat & giving')}</dt><dd id="bp-giving"></dd></div><div id="bp-debt-line"><dt>${l('Rencana cicilan utang', 'Planned debt repayment')}</dt><dd id="bp-debt-total"></dd></div><div id="bp-saving-line"><dt>${l('Tabungan', 'Savings')}</dt><dd id="bp-saving"></dd></div><div class="bp-total"><dt>${l('Total anggaran', 'Total budget')}</dt><dd id="bp-total"></dd></div><div id="bp-remaining-line"><dt id="bp-remaining-label"></dt><dd id="bp-remaining"></dd></div></dl>
        <p class="bp-help" id="bp-advice"></p>
        <section id="bp-insights" class="bp-insights" hidden><div id="bp-daily-line" hidden><span>${l('Patokan per hari dari anggaran', 'Daily budget guide')}</span><strong id="bp-daily"></strong><small id="bp-daily-help"></small><a class="link" href="#home">${l('Cek estimasi dari saldo & komitmen', 'Check the balance & commitment estimate')} ${ic('right')}</a></div><details class="bp-insight-detail"><summary>${l('Catatan rencana', 'Plan notes')}</summary><p id="bp-saved-insight"></p></details></section>
        <p id="bp-error" class="bp-error"></p>
        <button type="submit" class="btn primary bp-save">${l('Simpan anggaran', 'Save budget')}</button>
        <div class="bp-couple"><b>${l('Bahas bersama pasangan', 'Review with your partner')}</b><p class="bp-help">${l('Ringkasan saja, tanpa akses akun atau sinkronisasi.', 'Summary only; no account access or sync.')}</p><button type="button" id="bp-couple-review" class="btn ghost" disabled>${l('Lihat ringkasan tersimpan', 'View saved summary')}</button></div>
        <p id="bp-status" class="bp-status" role="status"></p>
        <button type="button" class="bp-reset" id="bp-reset">${l('Batalkan perubahan', 'Discard changes')}</button>
      </aside>
    </fieldset></form>
    ${planningJourney('budgets',true)}
  </section>`;
  const $ = selector => page.querySelector(selector);
  const form = $('#bp-form');
  const rowsEl = $('#bp-rows');
  const errorEl = $('#bp-error');
  let saving = false;
  const touch = () => { draft.dirty = true; errorEl.textContent = ''; $('#bp-live-error').textContent=''; update(); };
  function update() {
    let expense = 0, savings = 0, giving = 0;
    for (const row of draft.rows) {
      const amount = plannerAmount(row.value);
      if (Number.isFinite(amount)) {
        const cat = row.key.split('::')[0];
        if (isSavingGroup(cat)) savings += amount;
        else if (isGivingGroup(cat)) giving += amount;
        else expense += amount;
      }
    }
    const plannedDebt = plannerAmount(draft.debt, true);
    const debtAllocation = Number.isFinite(plannedDebt) ? plannedDebt : 0;
    const total = expense + savings + giving + debtAllocation;
    const funds = plannerAmount(draft.funds, true);
    $('#bp-expense').textContent = money(expense, { force: true });
    $('#bp-saving').textContent = money(savings, { force: true });
    $('#bp-saving-line').hidden = !savings;
    $('#bp-giving').textContent = money(giving,{force:true});
    $('#bp-giving-line').hidden = !giving;
    $('#bp-debt-total').textContent = money(debtAllocation,{force:true});
    $('#bp-debt-line').hidden = !debtAllocation;
    $('#bp-total').textContent = money(total, { force: true });
    const hasFunds = funds !== null && Number.isFinite(funds);
    $('#bp-remaining-line').hidden = !hasFunds;
    $('#bp-remaining-label').textContent = funds < total ? l('Melebihi dana', 'Over available funds') : l('Belum dialokasikan', 'Unallocated');
    $('#bp-remaining').textContent = hasFunds ? money(Math.abs(funds - total), { force: true }) : '';
    $('#bp-remaining').className = funds < total ? 'neg' : 'pos';
    $('#bp-advice').textContent = hasFunds && funds < total ? l('Rencana melebihi dana. Sesuaikan nominal.', 'Plan exceeds available funds. Review amounts.') : '';
    const invalid = draft.rows.some(row => row.value.trim() && !Number.isFinite(plannerAmount(row.value))) || (draft.funds.trim() && !Number.isFinite(funds)) || (draft.debt.trim() && !Number.isFinite(plannedDebt));
    // The chart describes the draft, not cash already received or spent.
    const figure=$('#bp-allocation');
    const complete=!draft.rows.some(row=>!(plannerAmount(row.value)>0));
    const max=Math.max(hasFunds?funds:0,total);
    const show=!isHidden()&&!invalid&&complete&&Number.isSafeInteger(max)&&max>0;
    figure.hidden=!show;
    const over=hasFunds&&total>funds;
    figure.dataset.state=over?'over':'normal';
    const parts={expense,debt:debtAllocation,savings,giving,remaining:hasFunds?Math.max(0,funds-total):0};
    for(const [key,value] of Object.entries(parts)){
      const segment=figure.querySelector('[data-bp-segment="'+key+'"]');
      segment.style.flexBasis=show?(value/max*100)+'%':'0%';
      figure.querySelector('[data-bp-legend="'+key+'"]').hidden=!show||!value;
    }
    $('#bp-allocation-note').textContent=!show?'':!hasFunds?l('Dana belum diisi','Funds not entered'):over?l('Melebihi dana','Over available funds'):l('Dana teralokasi','Allocated funds')+' · '+(funds?Math.round(total/funds*100):0)+'%';
    const liveLabel = !hasFunds ? l('Total rencana', 'Planned total') : funds < total ? l('Melebihi dana', 'Over available funds') : l('Belum dialokasikan', 'Unallocated');
    $('#bp-live-label').textContent = invalid ? l('Periksa nominal', 'Check amounts') : liveLabel;
    $('#bp-live-value').textContent = invalid ? '–' : money(hasFunds ? Math.abs(funds - total) : total, { force: true });
    $('#bp-live-context').textContent = invalid ? '' : hasFunds ? l('Rencana: ', 'Planned: ') + money(total,{force:true}) : l('Sisa dana belum diketahui', 'Unallocated funds unknown');
    // Group subtotals are the same draft row amounts already included in the plan.
    rowsEl.querySelectorAll('[data-bp-group-total]').forEach(el=>{
      const amounts=draft.rows.filter(row=>row.key.split('::')[0]===el.dataset.bpGroupTotal).map(row=>plannerAmount(row.value));
      el.textContent=amounts.some(n=>!Number.isFinite(n))?'–':isHidden()?'•••••':money(amounts.reduce((a,n)=>a+n,0));
    });
    $('#bp-live-balance').classList.toggle('is-over', !invalid && hasFunds && funds < total);
    $('#bp-live-balance').classList.toggle('is-unallocated', !invalid && hasFunds && funds >= total);
    const months = payoffMonths(debt.balance,debtAllocation);
    const hint = $('#bp-debt-hint');
    const progress = $('#bp-debt-progress');
    progress.hidden = !debtAllocation;
    progress.textContent = debt.paid >= debtAllocation
      ? l('Target cicilan bulan ini tercapai.', 'Monthly repayment target reached.')
      : l('Sisa target cicilan bulan ini: ', 'Monthly repayment target remaining: ') + money(Math.max(0,debtAllocation-debt.paid),{force:true});
    hint.textContent = !Number.isFinite(plannedDebt) && draft.debt.trim()
      ? l('Periksa nominal cicilan.', 'Check repayment amount.')
      : debt.recorded && debtAllocation > debt.balance + debt.paid && ym === today().slice(0,7)
        ? l('Rencana cicilan lebih besar dari utang tercatat dan pembayaran bulan ini. Periksa kembali nominal.','Repayment plan exceeds recorded debt plus this month’s repayments. Review the amount.')
      : months && ym === today().slice(0,7)
        ? l('Perkiraan ' + months + ' bulan menuju lunas dengan cicilan tetap, tanpa utang baru atau biaya tambahan.','Approximately ' + months + ' months at this repayment rate, without new debt or additional charges.')
        : l('Rencana cicilan mengurangi dana tersedia, tetapi tidak mengubah saldo atau mencatat pembayaran.','The repayment plan uses available funds, but does not change balances or record a payment.');
    $('#bp-add-giving').textContent = draft.rows.some(row=>isGivingGroup(row.key.split('::')[0])) ? l('Lihat pos berbagi','View giving item') : l('Tambah pos berbagi','Add giving item');
    const saved = !draft.dirty && (draft.rows.length > 0 || debtAllocation > 0);
    $('#bp-couple-review').disabled = !saved;
    $('#bp-couple-review').onclick = () => showCoupleSummary({funds:hasFunds?funds:null,expense,savings,giving,debtAllocation,total});
    $('#bp-insights').hidden = !saved;
    $('#bp-saved-insight').textContent = hasFunds && funds < total
      ? l('Rencana melebihi dana. Kurangi pos sebelum menganggap anggaran ini terpenuhi.', 'Your plan exceeds available funds. Reduce allocations before treating the plan as funded.')
      : hasFunds && funds > total
        ? l('Ada dana belum dialokasikan. Pertimbangkan dana darurat, target tabungan, atau berbagi sesuai prioritasmu.', 'Some funds are unallocated. Consider emergency savings, savings goals or giving according to your priorities.')
        : hasFunds ? l('Seluruh dana sudah dialokasikan. Pantau pemakaian agar rencana tetap sesuai.', 'All funds have been allocated. Monitor spending to stay on track.')
        : l('Anggaran tersimpan. Isi dana tersedia jika ingin mengetahui apakah rencana sesuai dengan dana bulan ini.', 'Budget saved. Add available funds to compare the plan with this month’s funds.');
    // A monthly budget cannot reliably estimate a payday cycle that crosses months.
    // Subtract all recorded expenses, including categories with no dedicated budget.
    const plan = saved && !(hasFunds && funds < total)
      ? dailyPlan([{amount: expense, spent: sum(inMonth(ym).filter(t=>isExpense(t) && !isGivingGroup(t.category))) + Math.max(0,sum(inMonth(ym).filter(t=>isExpense(t) && isGivingGroup(t.category)))-giving) + Math.max(0,debt.paid-debtAllocation)}], ym, today())
      : null;
    $('#bp-daily-line').hidden = !plan;
    if (plan) {
      $('#bp-daily').textContent = money(plan.daily, { force: true });
      $('#bp-daily-help').textContent = l(plan.days + ' hari sampai akhir bulan. Bukan saldo rekening; sisihkan tagihan yang belum tercatat.', plan.days + ' days to month-end. Not an account balance; reserve unrecorded bills.');
    }
    $('#bp-live-status').textContent=draft.dirty?l('Belum disimpan','Unsaved'):l('Tidak ada perubahan','No changes');
    $('#bp-status').textContent = draft.dirty ? l('Perubahan belum disimpan', 'Unsaved changes') : l('Tidak ada perubahan yang belum disimpan', 'No unsaved changes');
    $('#bp-status').hidden = !draft.dirty;
    $('#bp-item-count').textContent = draft.rows.length ? String(draft.rows.length) : '';
    $('#bp-live-status').hidden = !draft.dirty;
    $('#bp-reset').hidden = !draft.dirty;
    $('#bp-save-quick').hidden = !draft.dirty;
    // Usage refers only to unchanged, saved rows, never to unfinished draft allocations.
    rowsEl.querySelectorAll('[data-bp-usage]').forEach(el => {
      const row = draft.rows[Number(el.dataset.bpUsage)];
      el.hidden = !row || isHidden() || plannerAmount(row.value) !== savedUsage.get(row.key)?.amount;
    });
  }
  function showCoupleSummary(parts) {
    // Preview is local and aggregate-only. Only copy on an explicit user click.
    const amt = n => money(n,{force:true});
    const title = l('Rencana gajian keluarga', 'Household payday plan') + ' • ' + ym;
    const lines = [
      title,
      l('Dana tersedia', 'Available funds') + ': ' + (parts.funds===null ? l('Belum diisi','Not entered') : amt(parts.funds)),
      l('Belanja & tagihan','Spending & bills')+': '+amt(parts.expense),
      l('Tabungan','Savings')+': '+amt(parts.savings),
      l('Cicilan utang','Debt repayment')+': '+amt(parts.debtAllocation),
      l('Zakat & berbagi','Zakat & giving')+': '+amt(parts.giving),
      l('Total alokasi','Total allocation')+': '+amt(parts.total)
    ];
    if(parts.funds!==null) lines.push(l(parts.funds<parts.total?'Melebihi dana':'Belum dialokasikan',parts.funds<parts.total?'Over available funds':'Unallocated')+': '+amt(Math.abs(parts.funds-parts.total)));
    lines.push(l('Rencana saja. Belum merupakan transaksi atau pembayaran.','Plan only. Not a transaction or payment.'));
    const d=document.createElement('dialog');d.className='bp-picker bp-review-dialog';d.setAttribute('aria-labelledby','bp-couple-title');
    d.innerHTML = `<form method="dialog"><header><h2 id="bp-couple-title">${l('Ringkasan untuk pasangan','Summary for your partner')}</h2><button type="submit" class="icon-btn flat" aria-label="${l('Tutup','Close')}">${ic('close')}</button></header><p class="bp-help">${l('Berisi total nominal rencana, tanpa nama rekening atau transaksi. Tidak dikirim otomatis.','Contains plan totals, no account names or transactions. Nothing is sent automatically.')}</p><textarea aria-label="${l('Ringkasan','Summary')}" id="bp-couple-text" readonly rows="9"></textarea><button type="button" class="btn primary" id="bp-copy-summary">${l('Salin ringkasan','Copy summary')}</button><small role="status"></small></form>`;
    document.body.append(d);
    const area=d.querySelector('textarea');area.value=lines.join('\n');
    d.querySelector('#bp-copy-summary').onclick=async()=>{
      try { await navigator.clipboard.writeText(area.value);d.querySelector('[role=status]').textContent=l('Ringkasan disalin.','Summary copied.'); }
      catch {area.focus();area.select();d.querySelector('[role=status]').textContent=l('Pilih dan salin teks secara manual.','Select and copy the text manually.');}
    };
    d.onclose=()=>{d.remove();$('#bp-couple-review')?.focus();};d.showModal();
  }
  function formatField(input) {
    // Group whole rupiah without changing digits or accepting negative/mixed input.
    const separator=lang==='en'?',':'.';
    const other=lang==='en'?'.':',';
    if (/^[\d.,]*$/.test(input.value) && !input.value.includes(other)) {
      const digits=input.value.replace(/[.,]/g,'').replace(/^0+(?=\d)/,'');
      input.value=digits.replace(/\B(?=(\d{3})+(?!\d))/g,separator);
    } else {
      const amount=plannerAmount(input.value);
      if(Number.isFinite(amount))input.value=num(amount);
    }
  }
  const desktopMedia = matchMedia('(min-width: 900px)');
  let desktopColumns = desktopMedia.matches;
  const closedGroups = new Set();
  const revealRow = i => {
    const field = rowsEl.querySelector('[data-row="'+i+'"]');
    if (field) {
      const group = field.closest('.bp-edit-group,.bp-mobile-group');
      if(group){group.open=true;closedGroups.delete(group.dataset.category);}
      field.focus();
    }
  };
  function drawRows() {
    const htmlRows = draft.rows.map((row, i) => {
      const [cat, sub] = row.key.split('::');
      const value = plannerAmount(row.value);
      const saved = !isHidden() ? savedUsage.get(row.key) : null;
      const pct = saved ? Math.round(saved.pct * 100) : 0;
      const usage = saved ? `<span class="bp-row-usage" data-bp-usage="${i}" ${value !== saved.amount ? 'hidden' : ''}><span class="bp-row-used ${statusClass(saved.pct,saved.saving)}">${saved.saving ? l('Terkumpul','Saved') : l('Terpakai','Used')} ${pct}%</span><span class="progress ${statusClass(saved.pct,saved.saving)}" aria-hidden="true"><i style="width:${Math.min(100,pct)}%"></i></span></span>` : '';
      return `<div class="bp-row"><div class="bp-row-name"><span class="bp-row-icon">${ic(isSavingGroup(cat) ? 'piggy' : 'wallet')}</span><label for="bp-amount-${i}"><b>${esc(sub ? (demo ? tr(sub) : sub) : tr(cat))}</b><small>${esc(tr(cat))}${!sub ? ' · ' + l('Anggaran kategori', 'Category budget') : ''}</small>${usage}</label></div><div class="bp-currency"><span>Rp</span><input id="bp-amount-${i}" data-row="${i}" inputmode="numeric" placeholder="0" value="${esc(Number.isFinite(value) ? num(value) : row.value)}"></div><button type="button" class="bp-remove" data-remove="${i}" aria-label="${esc(l('Hapus pos ', 'Remove item ') + (sub || tr(cat)))}">${ic('close')}</button></div>`;
    });
    const categories = desktopBudgetOrder([...new Set([...groups,...draft.rows.map(row=>row.key.split('::')[0])])]);
    rowsEl.classList.toggle('bp-edit-columns',desktopColumns&&!!draft.rows.length);
    rowsEl.classList.toggle('bp-edit-mobile',!desktopColumns&&!!draft.rows.length);
    rowsEl.style.setProperty('--budget-columns',Math.max(1,categories.length));
    rowsEl.style.setProperty('--budget-visible',Math.max(1,Math.min(4,categories.length)));
    rowsEl.innerHTML = draft.rows.length
      ? desktopColumns
        ? categories.map(cat=>{
          const indices = draft.rows.map((row,i)=>row.key.split('::')[0]===cat?i:-1).filter(i=>i!==-1);
          return `<details class="bp-edit-group" data-category="${esc(cat)}" ${closedGroups.has(cat)?'':'open'}><summary><span><b>${esc(tr(cat))}</b><small>${indices.length} ${l('pos','items')}</small><strong class="bp-group-total" data-bp-group-total="${esc(cat)}"></strong></span>${ic('chev')}</summary><div class="bp-group-rows">${indices.map(i=>htmlRows[i]).join('')||`<p class="muted small">${l('Belum ada pos','No items yet')}</p>`}</div></details>`;
        }).join('')
        : categories.map(cat=>{
          const indices=draft.rows.map((row,i)=>row.key.split('::')[0]===cat?i:-1).filter(i=>i!==-1);
          if(!indices.length)return '';
          return `<details class="bp-mobile-group" data-category="${esc(cat)}" ${closedGroups.has(cat)?'':'open'}><summary><span><b>${esc(tr(cat))}</b><small>${indices.length} ${l('pos','items')}</small></span><strong class="bp-group-total" data-bp-group-total="${esc(cat)}"></strong>${ic('chev')}</summary><div class="bp-group-rows">${indices.map(i=>htmlRows[i]).join('')}</div></details>`;
        }).join('')
      : `<div class="bp-empty">${ic('target')}<b>${l('Mulai dari kebutuhan terdekat', 'Start with your everyday needs')}</b><p>${l('Tambahkan pos seperti makan, transportasi, atau tagihan. Cukup isi yang kamu perlukan.', 'Add food, transport, or bills. Include only the items you need.')}</p></div>`;
    rowsEl.querySelectorAll('[data-bp-group-total]').forEach(el=>{const amounts=draft.rows.filter(row=>row.key.split('::')[0]===el.dataset.bpGroupTotal).map(row=>plannerAmount(row.value));el.textContent=amounts.some(n=>!Number.isFinite(n))?'–':isHidden()?'•••••':money(amounts.reduce((a,n)=>a+n,0));});
    mountBudgetColumnRail(rowsEl);
    rowsEl.querySelectorAll('.bp-edit-group,.bp-mobile-group').forEach(group=>group.addEventListener('toggle',()=>{if(!group.isConnected)return;if(group.open)closedGroups.delete(group.dataset.category);else closedGroups.add(group.dataset.category);}));
    rowsEl.querySelectorAll('[data-row]').forEach(input => input.oninput = () => { formatField(input); draft.rows[Number(input.dataset.row)].value = input.value; input.removeAttribute('aria-invalid'); touch(); });
    rowsEl.querySelectorAll('[data-remove]').forEach(button => button.onclick = () => { const i = Number(button.dataset.remove); draft.rows.splice(i, 1); touch(); drawRows(); const next=rowsEl.querySelector(`[data-remove="${Math.min(i, draft.rows.length - 1)}"]`);if(next){const group=next.closest('.bp-edit-group,.bp-mobile-group');if(group)group.open=true;next.focus();}else $('#bp-add').focus(); });
  }
  plannerLayoutBinding=new AbortController();
  const layoutBinding=plannerLayoutBinding;
  desktopMedia.addEventListener('change',()=>{
    if(!form.isConnected){layoutBinding.abort();return;}
    const focused=rowsEl.contains(document.activeElement)?document.activeElement:null;
    const index=focused?.dataset.row,selection=index!=null?[focused.selectionStart,focused.selectionEnd]:null;
    desktopColumns=desktopMedia.matches;drawRows();
    if(index!=null){revealRow(index);const input=rowsEl.querySelector('[data-row="'+index+'"]');if(selection&&input)input.setSelectionRange(...selection);}
  },{signal:layoutBinding.signal});
  window.addEventListener('resize',()=>{if(!form.isConnected){layoutBinding.abort();return;}mountBudgetColumnRail(rowsEl);},{signal:layoutBinding.signal});
  const discardOK = () => !draft.dirty || confirm(l('Buang perubahan yang belum disimpan?', 'Discard unsaved changes?'));
  $('#bp-reset').onclick = () => { if (discardOK()) { drafts.delete(draftKey); renderBudgetPlanner(page); } };
  nav.bind(page, { onPrev: () => { state.bmonth = shiftMonth(ym, -1); render(); }, onNext: () => { state.bmonth = shiftMonth(ym, 1); render(); }, onSelect: value => { state.bmonth = value; render(); } });
  $('#bp-funds').oninput = event => { formatField(event.target); draft.funds = event.target.value; event.target.removeAttribute('aria-invalid'); touch(); };
  $('#bp-debt').oninput = event => { formatField(event.target); draft.debt = event.target.value; event.target.removeAttribute('aria-invalid'); touch(); };
  $('#bp-use-income').onclick = () => {
    if (income <= 0) return;
    if (draft.funds && plannerAmount(draft.funds,true) !== income && !confirm(l('Ganti dana tersedia dengan pemasukan tercatat bulan ini?','Replace available funds with this month’s recorded income?'))) return;
    draft.funds = String(income);$('#bp-funds').value=num(income);touch();
  };
  $('#bp-add-giving').onclick = () => {
    let i=draft.rows.findIndex(row=>isGivingGroup(row.key.split('::')[0]));
    if(i<0){draft.rows.push({key:'Berbagi',value:''});i=draft.rows.length-1;touch();drawRows();}
    revealRow(i);
  };
  page.querySelectorAll('[data-cap]').forEach(input => input.oninput = () => { formatField(input); draft.caps[input.dataset.cap] = input.value; input.removeAttribute('aria-invalid'); touch(); });
  $('#bp-auto').onchange = event => { draft.auto = event.target.checked; touch(); };
  page.querySelectorAll('[data-source]').forEach(button => button.onclick = () => {
    const values = sourceValues(ym, button.dataset.source);
    if (!Object.keys(values).length) { toast(l('Belum ada data untuk mengisi otomatis.', 'No data available for autofill.')); return; }
    if (draft.rows.length && !confirm(l('Ganti daftar dan nominal dengan sumber ini? Perubahan baru disimpan saat kamu menekan Simpan anggaran.', 'Replace the list and amounts with this source? Changes are saved only when you select Save budget.'))) return;
    draft.rows = rowsFrom(values);
    if (button.dataset.source === 'copy') {
      draft.caps = { ...state.budgetCaps[previous] };
      page.querySelectorAll('[data-cap]').forEach(input => { input.value = draft.caps[input.dataset.cap] ? num(draft.caps[input.dataset.cap]) : ''; });
    }
    touch(); drawRows();
  });
  $('#bp-starter').onclick = () => {
    const funds = plannerAmount(draft.funds, true);
    if (!Number.isFinite(funds) || funds <= 0) {
      toast(l('Isi dana tersedia lebih dari Rp0 untuk membuat template.', 'Enter available funds above Rp0 to create a template.'));
      $('#bp-funds').focus(); return;
    }
    if (draft.rows.length && !confirm(l('Ganti rencana dengan template? Kamu masih bisa mengubah nominal sebelum menyimpan.', 'Replace the plan with the template? You can edit amounts before saving.'))) return;
    const rawDebt=plannerAmount(draft.debt,true);
    const available=afterDebt(funds,rawDebt===null?0:rawDebt);
    if(available===null || available<=0){toast(l('Periksa cicilan dan dana yang tersisa untuk template.','Check debt repayment and funds left for the template.'));return;}
    draft.rows = rowsFrom(starterAmounts(starter, available));
    touch(); drawRows();
    revealRow(0);
  };
  $('#bp-template').onclick = () => downloadBudgetTemplate(ym);
  $('#bp-import').onclick = () => { if (discardOK()) { draft.dirty = false; drafts.delete(draftKey); pickBudgetFile(ym); } };
  const reviewSpending = (alerts = false) => {
    if (!discardOK()) return;
    drafts.delete(draftKey);
    renderBudgetOverview(page);
    const back = document.createElement('button');
    back.className = 'btn ghost bp-back'; back.textContent = l('← Kembali ke rencana anggaran', '← Back to budget planning');
    back.onclick = () => renderBudgetPlanner(page); page.prepend(back);
    if (alerts) page.querySelector('[data-plan=alerts]')?.click();
  };
  $('#bp-review').onclick = () => reviewSpending();
  $('.bp-attention-review')?.addEventListener('click', () => reviewSpending(true));
  $('#bp-add').onclick = () => {
    const dialog = document.createElement('dialog'); dialog.className = 'bp-picker'; dialog.setAttribute('aria-labelledby', 'bp-picker-title');
    const options = groups.flatMap(g => [...catSubs(g).map(s => `${g}::${s}`), g]).filter(key => !draft.rows.some(row => row.key === key));
    dialog.innerHTML = `<form><header><h2 id="bp-picker-title">${l('Tambah pos anggaran', 'Add a budget item')}</h2><button type="button" data-close class="icon-btn flat" aria-label="${l('Tutup', 'Close')}">${ic('close')}</button></header><label>${l('Pilih pos', 'Choose an item')}<select id="bp-choice">${options.map(key => { const [g,s] = key.split('::'); return `<option value="${esc(key)}">${esc(s ? `${demo?tr(s):s} · ${tr(g)}` : `${tr(g)} (${l('total kategori', 'whole category')})`)}</option>`; }).join('')}<option value="__new">${l('+ Buat pos baru', '+ Create new item')}</option></select></label><div id="bp-new-fields" hidden><label>${l('Nama pos', 'Item name')}<input id="bp-new-name" maxlength="200" placeholder="${l('Contoh: Makan & minum', 'Example: Food & drinks')}"></label><label>${l('Kategori', 'Category')}<select id="bp-new-group">${groups.map(g => `<option value="${esc(g)}">${esc(tr(g))}</option>`).join('')}</select></label></div><p class="bp-error" role="alert"></p><button type="submit" class="btn primary">${l('Tambahkan', 'Add item')}</button></form>`;
    document.body.append(dialog);
    const choice = dialog.querySelector('#bp-choice');
    const toggle = () => { dialog.querySelector('#bp-new-fields').hidden = choice.value !== '__new'; };
    choice.onchange = toggle; toggle();
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    dialog.onclose = () => { dialog.remove(); $('#bp-add')?.focus(); };
    dialog.querySelector('form').onsubmit = event => {
      event.preventDefault();
      const name = dialog.querySelector('#bp-new-name').value.trim();
      const cat = dialog.querySelector('#bp-new-group').value;
      const key = choice.value === '__new' ? `${cat}::${name}` : choice.value;
      if (choice.value === '__new' && (!name || !cat || name.includes('::') || !safeKey(name) || !safeKey(key))) { dialog.querySelector('.bp-error').textContent = l('Isi nama pos yang valid dan pilih kategori.', 'Enter a valid item name and choose a category.'); return; }
      if (draft.rows.some(row => row.key === key)) { dialog.querySelector('.bp-error').textContent = l('Pos ini sudah ada di daftar.', 'This item is already on the list.'); return; }
      draft.rows.push({ key, value: '' }); touch(); drawRows(); dialog.close();
      revealRow(draft.rows.length - 1);
    };
    dialog.showModal();
  };
  form.onsubmit = async event => {
    event.preventDefault(); if (saving) return;
    const fail = (message, input) => { errorEl.textContent = message; $('#bp-live-error').textContent=message; if (input) { input.closest('details')?.setAttribute('open', ''); input.setAttribute('aria-invalid', 'true'); input.focus(); } };
    if (db.workspaceKey() !== workspace) return fail(l('Ruang kerja berubah. Buka ulang Anggaran.', 'Workspace changed. Reopen Budgets.'));
    if (snapshot(ym) !== draft.base) return fail(l('Anggaran tersimpan telah berubah. Batalkan perubahan untuk memuat versi terbaru.', 'The saved budget has changed. Discard this draft to load the latest version.'));
    const next = Object.create(null), caps = Object.create(null);
    for (const [i, row] of draft.rows.entries()) {
      const amount = plannerAmount(row.value);
      if (!Number.isFinite(amount) || amount <= 0) return fail(l('Isi nominal lebih dari 0 untuk setiap pos, atau hapus pos yang tidak diperlukan.', 'Enter a positive amount for every item, or remove unused items.'), $(`#bp-amount-${i}`));
      if (!safeKey(row.key) || Object.hasOwn(next, row.key)) return fail(l('Ada pos tidak valid atau ganda.', 'An item is invalid or duplicated.'));
      next[row.key] = amount;
    }
    for (const input of page.querySelectorAll('[data-cap]')) {
      const amount = plannerAmount(input.value, true);
      if (amount === null) continue;
      if (!Number.isFinite(amount) || amount <= 0 || allocatedTo(next, input.dataset.cap) > amount) return fail(l('Batas kategori harus lebih dari 0 dan cukup untuk jumlah pos di dalamnya.', 'A category limit must be positive and cover all its items.'), input);
      caps[input.dataset.cap] = amount;
    }
    const funds = plannerAmount(draft.funds, true);
    if (funds !== null && (!Number.isFinite(funds) || funds < 0)) return fail(l('Dana tersedia harus berupa nominal yang valid.', 'Enter a valid available-funds amount.'), $('#bp-funds'));
    const plannedDebt = plannerAmount(draft.debt,true);
    if(plannedDebt !== null && (!Number.isFinite(plannedDebt) || plannedDebt < 0)) return fail(l('Masukkan nominal cicilan yang valid.','Enter a valid repayment amount.'),$('#bp-debt'));
    if (!draft.rows.length && Object.keys(monthBudget(ym)).length && !confirm(l('Simpan daftar kosong dan hapus anggaran bulan ini?', 'Save an empty list and remove this month’s budget?'))) return;
    saving = true; $('.bp-fields').disabled = true;
    try {
      const budgets = { ...state.mbudgets, [ym]: next };
      if (!Object.keys(next).length) delete budgets[ym];
      const allCaps = { ...state.budgetCaps, [ym]: caps };
      const allFunds = { ...state.budgetFunds };
      if (funds === null) delete allFunds[ym]; else allFunds[ym] = funds;
      const allDebtPlans={...state.budgetDebtPlans};
      if(plannedDebt===null || plannedDebt===0)delete allDebtPlans[ym];else allDebtPlans[ym]=plannedDebt;
      const settings = { ...state.settings, budgetAutoCopy: draft.auto };
      const cats = structuredClone(state.cats);
      for (const key of Object.keys(next)) {
        const [g, sub] = key.split('::');
        let cat = cats.find(c => c.name === g);
        if(!cat && g==='Berbagi'){cat={name:g,type:'expense',hidden:false,subs:[]};cats.push(cat);}
        if (cat && sub && !cat.subs.some(s => s.name === sub)) cat.subs.push({ name: sub, hidden: false });
      }
      await db.commitLedger([], { meta: { mbudgets: budgets, budgetCaps: allCaps, budgetFunds: allFunds, budgetDebtPlans: allDebtPlans, cats, settings } });
      draft.dirty = false; drafts.delete(draftKey);
      if (db.workspaceKey() !== workspace) return;
      state.mbudgets = budgets; state.budgetCaps = allCaps; state.budgetFunds = allFunds; state.budgetDebtPlans=allDebtPlans;
      state.settings = settings; state.cats = cats;
      cloud.saveMeta();
      if (Object.keys(next).length || plannedDebt>0) eventCount('budget_saved');
      toast(l('Anggaran disimpan', 'Budget saved'));
      if (page.isConnected && state.bmonth === ym && location.hash === '#budgets') renderBudgetPlanner(page);
      if (ym === today().slice(0, 7)) checkBudgets(ym);
    } catch {
      fail(l('Belum berhasil menyimpan. Perubahanmu masih ada; coba lagi.', 'Could not save. Your draft is still here; please retry.'));
    } finally { saving = false; const fields = $('.bp-fields'); if (fields) fields.disabled = false; }
  };
  drawRows(); update();
}
