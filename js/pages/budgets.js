import { allocation } from '../ui/allocation.js';
import { dailyPlan, normalizePayday } from '../features/daily.js';
import { budgetDraftPending, renderBudgetPlanner } from '../features/budget-planner.js';
// Anggaran (monthly budgets) page, the month editor, and the single-row sheet.
// Numbers come from js/features/budget-model.js, the same functions the Transaksi page uses.
import { demo } from '../config/demo.js';
import { LIMITS, safeKey } from '../core/sanitize.js';
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { lang, t as tr } from '../core/i18n.js';
import { isHidden, formatInput, colorOf, initials, money, monthName, monthShort, num, shiftMonth, today, avText, iconOf } from '../core/format.js';
import { inMonth, months, saveSettings, state, sum } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { alertRows, checkBudgets, notifyPermission, rowName } from '../features/budget-alerts.js';
import { allocatedTo, groupCap, budgetRowHtml, budgetRows, groupItems, groupSummary, groupType, hasBudget, isSavingGroup, monthBudget, prevBudgetMonth } from '../features/budget-model.js';
import { downloadBudgetTemplate, pickBudgetFile } from '../features/budget-import.js';
import { catOf, catSubs, GROUP_DESC, needsSuggestions, saveCats, TYPE_LABEL } from '../features/categories.js';
import { ic } from '../ui/icons.js';
import { monthOptions, periodBar } from '../ui/period-bar.js';
import { enableNotifications } from '../features/notifications.js';
import { render, toast } from '../ui/shell.js';

export { prevBudgetMonth };

// ---------- data helpers ----------
export const saveBudgets = async () => {
  for (const [ym, m] of Object.entries(state.mbudgets)) if (!Object.keys(m).length) delete state.mbudgets[ym];
  await Promise.all([db.setKV('mbudgets', state.mbudgets), db.setKV('budgetFunds', state.budgetFunds), db.setKV('budgetDebtPlans', state.budgetDebtPlans), db.setKV('budgetCaps', state.budgetCaps), db.setKV('budgetSubs', state.budgetSubs)]);
  cloud.saveMeta();
};
export const budgetTotal = (ym, saving = false) => budgetRows(ym).filter((b) => b.saving === saving).reduce((a, b) => a + b.amount, 0);
export const groupSubs = (cat) => catSubs(cat);
export const addSub = (cat, sub) => { const g = catOf(cat); if (g && !g.subs.some((x) => x.name === sub)) g.subs.push({ name: sub, hidden: false }); };
export function budgetGroups(ym) {
  const visible = state.cats.filter((g) => g.type !== 'income' && !g.hidden).map((g) => g.name);
  const used = Object.keys(monthBudget(ym)).map((k) => k.split('::')[0]);
  return [...new Set([...visible, ...used])];
}
// A fixed presentation order for wide layouts; does not alter stored category order.
export function desktopBudgetOrder(names) {
  const ranks=new Map([['kebutuhan',0],['needs',0],['keinginan',1],['wants',1],['tabungan',2],['savings',2],['transfer',3]]);
  const rank=name=>ranks.get(String(name).toLowerCase())??4;
  return [...names].sort((a,b)=>rank(a)-rank(b));
}
export function budgetColumnStyle(count){
  const n=Math.max(1,count);return '--budget-columns:'+n+';--budget-visible:'+Math.min(4,n);
}
// Controls only appear when the desktop rail actually overflows.
const railFrames = new WeakMap();
export function mountBudgetColumnRail(rail){
  if(!rail)return;
  const pending=railFrames.get(rail);if(pending)cancelAnimationFrame(pending);
  const prev=rail.previousElementSibling;
  if(prev?.classList.contains('budget-rail-tools'))prev.remove();
  rail.onscroll=null;rail.removeAttribute('tabindex');
  if(!matchMedia('(min-width: 900px)').matches)return;
  railFrames.set(rail,requestAnimationFrame(()=>{
    railFrames.delete(rail);
    if(!rail.isConnected||rail.scrollWidth<=rail.clientWidth+3)return;
    const en=lang==='en',tools=document.createElement('div');
    tools.className='budget-rail-tools';
    tools.innerHTML=`<small>${en?'More categories to the right':'Kategori lain tersedia di samping'}</small><div><button type="button" data-rail-prev aria-label="${en?'Previous categories':'Kategori sebelumnya'}">${ic('left')}</button><button type="button" data-rail-next aria-label="${en?'Next categories':'Kategori berikutnya'}">${ic('right')}</button></div>`;
    rail.before(tools);rail.tabIndex=0;
    const back=tools.querySelector('[data-rail-prev]'),next=tools.querySelector('[data-rail-next]');
    const update=()=>{back.disabled=rail.scrollLeft<=2;next.disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-2;};
    const move=dir=>rail.scrollBy({left:dir*Math.max(216,rail.firstElementChild?.clientWidth||216),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    back.onclick=()=>move(-1);next.onclick=()=>move(1);rail.onscroll=update;update();
  }));
}
const round1k = (v) => Math.round(v / 1000) * 1000;
const spendIn = (ym, cat, sub) => sum(groupItems(inMonth(ym), cat).filter((t) => !sub || t.subcategory === sub));
export function avgSpend(cat, sub, before = today().slice(0, 7)) {
  const vals = [1, 2, 3].map((i) => spendIn(shiftMonth(before, -i), cat, sub));
  const used = vals.filter(Boolean).length;
  return used ? round1k(vals.reduce((a, b) => a + b, 0) / used) : 0;
}

// the three ways to fill a month automatically
export const SOURCES = {
  copy: { label: 'Anggaran {m}', short: 'Anggaran {s}', hint: 'Sama persis dengan anggaran {m}' },
  last: { label: 'Pengeluaran {m}', short: 'Terpakai {s}', hint: 'Sesuai yang benar-benar terpakai di {m}' },
  avg: { label: 'Rata-rata 3 bulan', short: 'Rata-rata 3 bln', hint: 'Rata-rata pengeluaran 3 bulan terakhir' },
};
export function sourceValues(ym, src) {
  const out = {};
  if (src === 'copy') { const p = prevBudgetMonth(ym); if (p) Object.assign(out, monthBudget(p)); return out; }
  const last = shiftMonth(ym, -1);
  for (const g of budgetGroups(ym)) {
    for (const s of groupSubs(g)) {
      const v = src === 'last' ? round1k(spendIn(last, g, s)) : avgSpend(g, s, ym);
      if (v) out[`${g}::${s}`] = v;
    }
  }
  return out;
}
const sourceLabel = (ym, src, key = 'label') => { const m = src === 'copy' ? prevBudgetMonth(ym) : shiftMonth(ym, -1); return tr(SOURCES[src][key], { m: monthName(m), s: monthShort(m) }); };

// "Salin otomatis tiap tanggal 1": the current month gets last month's budget the first time the app opens
export async function autoCopyBudget() {
  const ym = today().slice(0, 7);
  if (!state.settings.budgetAutoCopy || hasBudget(ym)) return false;
  const prev = prevBudgetMonth(ym);
  if (!prev) return false;
  const caps = { ...state.budgetCaps[prev], ...state.budgetCaps[ym] };
  if (Object.entries(caps).some(([g, limit]) => allocatedTo(monthBudget(prev), g) > limit)) return false;
  state.budgetCaps[ym] = caps;
  state.mbudgets[ym] = { ...monthBudget(prev) };
  await saveBudgets();
  toast(tr('Anggaran {m} otomatis disalin dari {p}', { m: monthName(ym), p: monthName(prev) }));
  return true;
}

// ---------- page ----------
export function budgetMonthNav() {
  const cur = today().slice(0, 7);
  const first = [months().at(-1), ...Object.keys(state.mbudgets)].filter(Boolean).sort()[0] || cur;
  const last = shiftMonth(cur, 1);
  const m = state.bmonth;
  return periodBar({ id: 'bpbar', month: m, canPrev: m > first, canNext: m < last, options: monthOptions(first < m ? first : m, last > m ? last : m) });
}
const autoSwitch = () => `<label class="auto-copy"><span class="txt"><b>${tr('Salin otomatis tiap tanggal 1')}</b><small>${tr('Anggaran bulan baru langsung diisi dari bulan sebelumnya. Tetap bisa diubah.')}</small></span>
  <span class="switch"><input type="checkbox" id="bauto" ${state.settings.budgetAutoCopy ? 'checked' : ''}><i></i></span></label>`;

function setupCard(ym) {
  const prev = prevBudgetMonth(ym);
  const last = shiftMonth(ym, -1);
  const hasLast = inMonth(last).length > 0;
  const opt = (src, icon, sub, primary) => `<button class="btn ${primary ? 'primary' : 'ghost'}" data-src="${src}">${ic(icon)}<span>${sourceLabel(ym, src)}<small>${sub}</small></span></button>`;
  return `<div class="card setup">
    <div class="art">${ic('target')}</div>
    <h3>${tr('Anggaran {m} belum dibuat', { m: monthName(ym, 'long') })}</h3>
    <p class="small muted">${tr('Pilih cara mengisinya. Semua angka bisa dicek dan diubah dulu sebelum disimpan.')}</p>
    <div class="setup-actions">
      ${prev ? opt('copy', 'copy', tr('{n} pos · {x}', { n: Object.keys(monthBudget(prev)).length, x: money(budgetTotal(prev) + budgetTotal(prev, true)) }), true) : ''}
      ${hasLast ? opt('last', 'list', tr('Sesuai yang benar-benar terpakai di {m}', { m: monthName(last) }), !prev) : ''}
      ${opt('avg', 'spark', tr('Rata-rata pengeluaran 3 bulan terakhir'), !prev && !hasLast)}
      <button class="btn ghost" data-src="">${ic('edit')}<span>${tr('Isi manual')}<small>${tr('Mulai dari kosong')}</small></span></button>
    </div>
    ${autoSwitch()}</div>`;
}

function groupCard(ym, g) {
  const s = groupSummary(ym, g);
  const detailRows = s.list;
  const unbudgeted = s.unbudgeted;
  const desc = GROUP_DESC[g] || tr(TYPE_LABEL[groupType(g)]);
  const unb = unbudgeted.map((u) => {
    const name = u.sub ? (demo ? tr(u.sub) : u.sub) : tr('Tanpa sub kategori');
    const c = colorOf(name);
    return `<button class="cat-row unb" data-addbud="${esc(g)}" data-sub="${esc(u.sub)}"><span class="av" style="background:${c}22;color:${c}">${avText(name)}</span>
      <span class="main"><span class="top"><span class="nm">${esc(name)}</span><b>${money(u.spent)}</b></span>
      <span class="meta"><span>${tr('Belum ada anggaran')}</span>${u.sub ? `<span class="link-ish">＋ ${tr('Atur')}</span>` : ''}</span></span></button>`;
  }).join('');
  // status shown on the closed card, so nothing important hides behind the toggle
  const over = s.saving ? 0 : s.list.filter((b) => b.pct > 1).length;
  const warn = s.saving ? 0 : s.list.filter((b) => b.pct <= 1 && b.pct * 100 >= state.settings.alertAt).length;
  const chips = [
    `<span>${tr('{n} pos', { n: s.list.length })}</span>`,
    over ? `<span class="neg">● ${tr('{n} lewat batas', { n: over })}</span>` : '',
    warn ? `<span class="warnc">● ${tr('{n} hampir habis', { n: warn })}</span>` : '',
  ].join('');
  return `<details class="card bgroup" data-g="${esc(g)}" ${groupOpen(g) ? 'open' : ''}>
    <summary class="bg-sum"><div class="bg-head"><span class="gi g-${esc(g.toLowerCase())}">${iconOf(g) ? `<b class="emo">${iconOf(g)}</b>` : ic(s.saving ? 'piggy' : 'home')}</span>
      <div class="gt"><h2>${esc(tr(g))}</h2><small>${desc ? tr(desc) : ''}</small></div>
      <div class="gv"><b class="${s.cls === 'over' ? 'neg' : ''}">${isHidden()?'':s.amount ? Math.round(s.pct * 100) + '%' : '–'}</b></div>
      <span class="bg-chev">${ic('chev')}</span></div>
    ${s.amount ? `${isHidden()?'':`<span class="progress ${s.cls}" style="display:block"><i style="width:${Math.min(100, s.pct * 100)}%"></i></span>`}
    <div class="meta small"><span>${tr(s.saving ? 'Terkumpul {a} dari {b}' : 'Terpakai {a} dari {b}', { a: money(s.spent), b: money(s.amount) })}</span></div>
    <div class="bg-balance ${s.amount - s.spent < 0 ? 'neg' : 'pos'}"><span>${tr(s.saving ? (s.amount - s.spent > 0 ? 'Kurang {x}' : 'Target tercapai') : (s.amount - s.spent < 0 ? 'Melebihi alokasi {x}' : 'Sisa alokasi {x}'), { x: money(Math.abs(s.amount - s.spent)) })}</span></div>` : ''}
    ${groupCap(ym, g) ? `<div class="small muted">${tr('Maksimum kategori')} · ${money(groupCap(ym, g))}</div>` : ''}
    <div class="bg-chips small">${chips}</div></summary>
    <div class="bg-body"><div class="bg-rows">${rowsHtml(detailRows, g)}${unb ? (detailRows.length ? `<details class="unb-box" ${state.bUnbOpen?.[g] ? 'open' : ''} data-unb="${esc(g)}"><summary><span>${tr('{n} sub kategori belum dianggarkan', { n: unbudgeted.length })}</span><b>${money(unbudgeted.reduce((a, u) => a + u.spent, 0))}</b></summary>${unb}</details>` : unb) : ''}${!detailRows.length && !unb ? `<p class="muted small">${tr('Belum ada pos anggaran di grup ini.')}</p>` : ''}</div>
    <button class="link small addsub" data-addsub="${esc(g)}">${ic('plus')}${tr('Tambah pos anggaran')}</button></div>
  </details>`;
}
// the 5 rows that need attention first (list is sorted fullest first), the rest behind "Tampilkan n lainnya"
const SHOW = 5;

function rowsHtml(list, g) {
  if (list.length <= SHOW + 1) return list.map(budgetRowHtml).join('');
  return list.slice(0, SHOW).map(budgetRowHtml).join('') + `<details class="more-rows" data-more="${esc(g)}" ${state.bMoreOpen?.[g] ? 'open' : ''}>
    <summary><span class="sh">${tr('Tampilkan {n} pos lainnya', { n: list.length - SHOW })}</span><span class="hd">${tr('Sembunyikan')}</span>${ic('chev')}</summary>${list.slice(SHOW).map(budgetRowHtml).join('')}</details>`;
}
// open / closed per group, remembered on this device (closed by default: the page starts as a short overview)
const OPEN_KEY = 'budgetOpen';
function groupOpen(g) { try { return JSON.parse(localStorage.getItem(OPEN_KEY) || '{}')[g] ?? false; } catch { return false; } }
function setGroupOpen(g, open) {
  try { const o = JSON.parse(localStorage.getItem(OPEN_KEY) || '{}'); o[g] = open; localStorage.setItem(OPEN_KEY, JSON.stringify(o)); } catch {}
}

function dailyBudgetHint(month, groups) {
  const payday = normalizePayday(state.settings.payday);
  const plan = dailyPlan(groups, month, today(), 0, payday);
  if (!plan) return '';
  const { daily, days: daysLeft } = plan;
  const suffix = payday ? (lang === 'en' ? ` (until payday ${payday})` : ` (hingga gajian tgl ${payday})`) : '';
  return `<p class="small">${tr(daysLeft===1?'Patokan harian {amount} · 1 hari tersisa termasuk hari ini':'Patokan harian {amount} · {days} hari tersisa termasuk hari ini', { amount: money(daily), days: daysLeft })}${suffix}</p>`;
}

export function renderBudgets(page) {
  state.bmonth ||= today().slice(0, 7);
  if (hasBudget(state.bmonth) && !budgetDraftPending(state.bmonth) && page.querySelector('.bp-workspace')?.dataset.month!==state.bmonth) return renderBudgetOverview(page, { daily: true });
  return renderBudgetPlanner(page);
}

let overviewLayoutBinding;
export function renderBudgetOverview(page, { daily = false } = {}) {
  overviewLayoutBinding?.abort();
  state.bmonth ||= today().slice(0, 7);
  const ym = state.bmonth;
  const rows = budgetRows(ym);
  const notifOff = !demo && state.settings.budgetAlerts && !(state.settings.notify && notifyPermission() === 'granted') && notifyPermission() !== 'unsupported';
  const groups = budgetGroups(ym).map((g) => groupSummary(ym, g));
  const exp = groups.filter((g) => !g.saving && g.amount), sav = groups.filter((g) => g.saving && g.amount);
  const tb = exp.reduce((a, g) => a + g.amount, 0), ts = exp.reduce((a, g) => a + g.spent, 0);
  const sb = sav.reduce((a, g) => a + g.amount, 0), ss = sav.reduce((a, g) => a + g.spent, 0);
  const r = alertRows(ym).filter((b) => b.pct * 100 >= state.settings.alertAt);
  const label = (id, en) => lang === 'en' ? en : id;
  const gaps = groups.filter(g => !g.saving).flatMap(g => g.unbudgeted.map(u => ({ ...u, cat:g.cat }))).sort((a,b) => b.spent - a.spent);
  const alerts = r.sort((a,b) => b.pct - a.pct);
  // Reuse the exact planner definition: saved item allocations + planned debt.
  // No wallet balance is assumed; unknown funds do not mean zero unallocated.
  const planned=Object.values(monthBudget(ym)).reduce((a,n)=>a+n,0)+(state.budgetDebtPlans[ym]||0);
  const funds=state.budgetFunds[ym];
  const known=Number.isFinite(funds);
  const delta=known?funds-planned:null;
  const fundSummary=`<section class="budget-fund-summary" aria-label="${label('Alokasi dana rencana','Planned fund allocation')}">
    <div><small>${label('Dana rencana','Planned funds')}</small><b data-budget-funds>${known?money(funds):label('Belum diisi','Not set')}</b></div>
    <div><small>${label('Dialokasikan','Allocated')}</small><b data-budget-allocated>${money(planned)}</b></div>
    <div class="budget-fund-remaining ${delta<0?'neg':''}"><small>${delta<0?label('Melebihi dana','Over available funds'):label('Belum dialokasikan','Unallocated')}</small><b data-budget-unallocated>${known?money(Math.abs(delta)):'–'}</b></div>
    <button class="btn ghost" id="budget-funds-edit">${ic('edit')}${known?label('Ubah dana','Edit funds'):label('Isi dana','Set funds')}</button>
  </section>`;
  // Sort a presentation-only copy; the accounting and stored category order are unchanged.
  const priority = g => alerts.find(a => a.cat === g.cat)?.pct || 0;
  const orderedGroups = matchMedia('(min-width: 900px)').matches ? desktopBudgetOrder(groups.map(g=>g.cat)).map(name=>groups.find(g=>g.cat===name)) : [...groups].sort((a,b) => priority(b) - priority(a));
  const used = Math.round(ts / Math.max(1,tb) * 100);
  const body = `<div class="budget-workspace">
    ${!rows.length ? setupCard(ym) : ''}
    <section class="hero plan-hero" ${rows.length ? "" : "hidden"}><div class="hero-top"><div><div class="lbl">${tr(tb - ts < 0 ? 'Anggaran belanja terlewati' : 'Sisa anggaran belanja')}</div><div class="big">${money(Math.abs(tb - ts))}</div></div>
      <button class="btn hero-btn" id="${daily?'bp-edit-saved':'bedit'}">${ic('edit')}${daily?label('Ubah anggaran','Edit budget'):tr('Ubah')}</button></div>
    ${tb ? `<div class="plan-used"><span>${tr('Terpakai {a} dari {b}', { a: money(ts), b: money(tb) })}</span><b>${isHidden() ? '' : used + '%'}</b></div>
    <div class="progress"><i style="width:${isHidden() ? 0 : Math.min(100,used)}%"></i></div>${dailyBudgetHint(ym,exp)}` : ''}
    ${sb ? `<p class="small">${tr('Tabungan {a} dari {b}', { a: money(ss), b: money(sb) })}</p>` : ''}</section>
    ${daily && rows.length?fundSummary:''}
    ${daily?`<details class="budget-allocation-disclosure"><summary>${ic('chart')}${label('Komposisi tiga kategori','Three-category breakdown')}${ic('chev')}</summary>${allocation(inMonth(ym),{explain:true,scope:monthName(ym)+' | '+label('Realisasi transaksi','Recorded transactions')})}</details>`:''}
    ${daily?'':allocation(inMonth(ym),{explain:true,scope:monthName(ym)+' | '+label('Realisasi transaksi','Recorded transactions')})}
    <div class="plan-tabs">
      <button data-plan="all" aria-pressed="true">${tr('Semua')}</button>
      <button data-plan="alerts" aria-pressed="false">${label('Perlu dicek','Review')} <b>${alerts.length}</b></button>
      <button data-plan="gaps" aria-pressed="false">${label('Tanpa pos','Unbudgeted')} <b>${gaps.length}</b></button>
    </div>
    <section class="card plan-list" data-panel="alerts" hidden>
      <h2>${label('Hampir habis & lewat batas','Near or over budget')}</h2>
      <p class="muted small">${alerts.length ? label('Pilih pos untuk melihat transaksinya.','Choose a budget to view transactions.') : label('Belum ada pos yang mencapai batas peringatan.','No budget alerts yet.')}</p>
      ${alerts.map(b => `<button data-spending="${esc(b.cat)}" data-sub="${esc(b.sub || '')}">
        <span>${esc(b.group ? tr(b.cat) : rowName(b))}<small>${b.group || !b.sub ? tr('Total') : esc(tr(b.cat))}</small></span>
        <strong class="${b.pct > 1 ? 'neg' : ''}">${label(b.pct > 1 ? 'Lebih' : 'Sisa', b.pct > 1 ? 'Over' : 'Left')} ${money(Math.abs(b.spent-b.amount))}</strong>${ic('right')}</button>`).join('')}
    </section>
    <section class="card plan-list" data-panel="gaps" hidden>
      <h2>${label('Belanja tanpa anggaran khusus','Spending without a budget')}</h2>
      <p class="muted small">${gaps.length ? label('Belanja ini bisa sudah masuk total kategori.','These amounts may already count toward category totals.') : label('Tidak ada belanja tanpa anggaran.','All spending is covered.')}</p>
      ${gaps.map(b => `<button data-addbud="${esc(b.cat)}" data-sub="${esc(b.sub)}"><span>${esc(b.sub ? (demo ? tr(b.sub) : b.sub) : tr(b.cat))}<small>${b.sub ? esc(tr(b.cat)) : label('Lihat transaksi','View transactions')}</small></span><strong>${money(b.spent)}</strong>${ic(b.sub ? 'plus' : 'right')}</button>`).join('')}
    </section>
    <div class="budget-register" data-panel="all">
    <div class="bgrid overview-cards budget-columns" style="${budgetColumnStyle(orderedGroups.length)}">${orderedGroups.map((g) => groupCard(ym, g.cat)).join('')}</div>
    ${(() => { const n = needsSuggestions().length; return n ? `<a class="insight cs-hint" href="#categories"><span class="mi">${ic('spark')}</span><p>${tr('{n} sub kategori di Keinginan sepertinya termasuk kebutuhan (mis. sedekah, nafkah, langganan kerja).', { n })} <b>${tr('Rapikan')} →</b></p></a>` : ''; })()}
    </div></div>`;
  const nav = budgetMonthNav();
  page.innerHTML = `${nav.html}
    ${body}
    ${notifOff ? `<button class="alert warn" id="bnotif"><span class="mi">${ic('bell')}</span><span class="txt"><b>${tr('Aktifkan notifikasi anggaran')}</b><small>${tr('Dapat pemberitahuan di HP saat sub kategori hampir habis atau lewat batas, dan saat bulan baru dimulai.')}</small></span><span class="chev">${ic('right')}</span></button>` : ''}
    <details class="card plan-tools"><summary>${label("Impor & kelola kategori","Import & manage categories")}</summary>
    ${daily?`<button type="button" class="btn ghost block" id="budget-bulk-editor">${ic('edit')}${label('Editor semua pos','Edit all items')}</button>`:''}
    <div class="bimport-row"><button type="button" class="btn ghost" id="bimport">${ic('upload')}${tr('Impor anggaran')}</button><button type="button" class="btn ghost" id="btpl">${ic('download')}${tr('Unduh template')}</button></div>
    <p class="small muted bimport-note">${tr('Impor dari Excel / CSV dengan kolom Kategori, Sub Kategori, Anggaran. Hanya anggaran {m} yang diisi, transaksi tidak berubah.', { m: monthName(ym) })}</p>
    <a class="btn ghost block" href="#categories">${ic('grid')}${tr('Kelola kategori & sub kategori')}</a></details>`;
  const rail=page.querySelector('.budget-columns');
  const layoutMedia=matchMedia('(min-width: 900px)');
  overviewLayoutBinding=new AbortController();
  const layoutBinding=overviewLayoutBinding;
  const syncOrder=()=>{
    if(!rail.isConnected){layoutBinding.abort();return;}
    const active=rail.contains(document.activeElement)?document.activeElement:null;
    const names=layoutMedia.matches?desktopBudgetOrder(groups.map(g=>g.cat)):[...groups].sort((a,b)=>priority(b)-priority(a)).map(g=>g.cat);
    const cards=new Map([...rail.children].map(el=>[el.dataset.g,el]));
    for(const name of names){const el=cards.get(name);if(el)rail.append(el);}
    active?.focus({preventScroll:true});mountBudgetColumnRail(rail);
  };
  layoutMedia.addEventListener('change',syncOrder,{signal:layoutBinding.signal});
  window.addEventListener('resize',()=>{if(!rail.isConnected){layoutBinding.abort();return;}mountBudgetColumnRail(rail);},{signal:layoutBinding.signal});
  mountBudgetColumnRail(rail);
  page.querySelectorAll('[data-plan]').forEach(btn => btn.onclick = () => {
    page.querySelectorAll('[data-plan]').forEach(button => button.setAttribute('aria-pressed',String(button === btn)));
    page.querySelectorAll('[data-panel]').forEach(panel => panel.hidden = panel.dataset.panel !== btn.dataset.plan);
    if(btn.dataset.plan==='all')mountBudgetColumnRail(page.querySelector('.budget-columns'));
  });
  nav.bind(page, {
    onPrev: () => { state.bmonth = shiftMonth(state.bmonth, -1); render(); },
    onNext: () => { state.bmonth = shiftMonth(state.bmonth, 1); render(); },
    onSelect: (v) => { state.bmonth = v; render(); },
  });
  $$('[data-spending]', page).forEach(button => {
    button.onclick = () => showTx(ym, button.dataset.spending, button.dataset.sub);
  });
  $('#bnotif', page)?.addEventListener('click', async () => { await enableNotifications(); render(); });
  $('#bedit', page)?.addEventListener('click', () => openBudgetEditor(ym));
  $('#bp-edit-saved',page)?.addEventListener('click',()=>renderBudgetPlanner(page));
  $('#budget-funds-edit',page)?.addEventListener('click',()=>{renderBudgetPlanner(page);$('#bp-funds',page)?.focus();});
  $('#budget-bulk-editor',page)?.addEventListener('click',()=>openBudgetEditor(ym));
  $('#bimport', page).onclick = () => pickBudgetFile(ym);
  $('#btpl', page).onclick = () => downloadBudgetTemplate(ym);
  $$('[data-src]', page).forEach((b) => b.onclick = () => openBudgetEditor(ym, b.dataset.src));
  $('#bauto', page)?.addEventListener('change', async (e) => { state.settings.budgetAutoCopy = e.target.checked; await saveSettings(); });
  $$('[data-addsub]', page).forEach((b) => b.onclick = () => openBudgetSheet(ym, null, b.dataset.addsub));
  $$('[data-addbud]', page).forEach((b) => b.onclick = () => b.dataset.sub ? openBudgetSheet(ym, null, b.dataset.addbud, b.dataset.sub) : showTx(ym, b.dataset.addbud, ''));
  $$('[data-budget]', page).forEach((b) => b.addEventListener('click', () => openBudgetSheet(ym, b.dataset.budget)));
  $$('[data-more]', page).forEach((d) => d.addEventListener('toggle', () => { (state.bMoreOpen ||= {})[d.dataset.more] = d.open; }));
  $$('details.bgroup', page).forEach((d) => d.addEventListener('toggle', () => setGroupOpen(d.dataset.g, d.open)));
  $$('[data-unb]', page).forEach((d) => d.addEventListener('toggle', () => { (state.bUnbOpen ||= {})[d.dataset.unb] = d.open; }));
}

// open the transactions list filtered on one budget row
export function showTx(ym, cat, sub) {
  Object.assign(state.filter, { month: ym, type: '', cat, sub: sub || '', wallet: '', tagGroup: '', from: '', to: '', q: '' });
  state.txView = 'list';
  $('#sheet').open && $('#sheet').close();
  location.hash = 'tx';
}

const displayAmount = value => money(value, { force: true });
const capError = () => tr('Maksimum per nominal {x}', { x: displayAmount(LIMITS.amount) });

// ---------- one budget row: add / edit / delete ----------
export function openBudgetSheet(ym, key, group = 'Kebutuhan', presetSub = '') {
  const sheet = $('#sheet');
  let [cat, sub] = key ? key.split('::') : [group, presetSub];
  sub = sub || '';
  let amount = key ? monthBudget(ym)[key] : 0;
  let fresh = false;
  const draw = () => {
    const taken = new Set(Object.keys(monthBudget(ym)).filter((k) => k !== key));
    const subs = groupSubs(cat).filter((s) => !taken.has(`${cat}::${s}`));
    if (sub && !fresh && !subs.includes(sub)) subs.unshift(sub);
    const saving = isSavingGroup(cat);
    const last = shiftMonth(ym, -1);
    const prev = prevBudgetMonth(ym);
    const hints = (sub || !fresh) ? [
      prev && monthBudget(prev)[sub ? `${cat}::${sub}` : cat] ? [tr('Anggaran {m}', { m: monthShort(prev) }), monthBudget(prev)[sub ? `${cat}::${sub}` : cat]] : null,
      [tr('Terpakai {m}', { m: monthShort(last) }), round1k(spendIn(last, cat, sub))],
      [tr('Rata-rata 3 bln'), avgSpend(cat, sub, ym)],
    ].filter((h) => h && h[1]) : [];
    const spentNow = key ? spendIn(ym, cat, sub) : 0;
    sheet.innerHTML = `<form class="sheet-in" id="bf"><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(key ? 'Ubah anggaran' : 'Tambah anggaran')} · ${monthName(ym)}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      <div class="row">
        <label class="field"><span>${tr('Grup')}</span><select id="bcat">${budgetGroups(ym).map((g) => `<option value="${esc(g)}" ${g === cat ? 'selected' : ''}>${esc(tr(g))}</option>`).join('')}</select></label>
        <label class="field"><span>${tr('Sub kategori')}</span><select id="bsub">
          <option value="" ${!sub && !fresh ? 'selected' : ''}>${tr('Semua (total grup)')}</option>
          ${subs.map((s) => `<option value="${esc(s)}" ${s === sub && !fresh ? 'selected' : ''}>${esc(s)}</option>`).join('')}
          <option value="__new" ${fresh ? 'selected' : ''}>＋ ${tr('Sub kategori baru…')}</option></select>
          ${fresh ? `<input id="bsubnew" class="input" style="margin-top:8px" placeholder="${tr('Nama sub kategori')}" value="${esc(sub)}" autocomplete="off">` : ''}</label>
      </div>
      <label class="amount-in ${saving ? 'income' : 'expense'}"><span>Rp</span><input id="bamt" inputmode="numeric" placeholder="0" value="${amount ? num(amount) : ''}" aria-label="${tr(saving ? 'Target bulan ini' : 'Batas bulan ini')}"></label>
      <p class="muted small" style="text-align:center">${tr(saving ? 'Target menabung bulan ini' : 'Batas belanja bulan ini')}${key ? ' · ' + tr('terpakai {x}', { x: money(spentNow) }) : ''}</p>
      ${hints.length ? `<div class="quickfill"><span class="small muted">${tr('Isi cepat')}</span>${hints.map(([l, v]) => `<button type="button" class="qf" data-v="${v}"><small>${esc(l)}</small><b>${money(v, { force: true })}</b></button>`).join('')}</div>` : ''}
      <p class="small cap-note" id="remaining" aria-live="polite"></p>
      <p class="error" id="berr" role="alert"></p>
      <div class="actions">${key ? `<button type="button" class="btn danger" id="bdel">${ic('trash')}${tr('Hapus')}</button>` : ''}<button class="btn primary" type="submit">${tr('Simpan')}</button></div>
      ${key ? `<button type="button" class="link small inline-ic" id="btx" style="align-self:center">${ic('list')}${tr('Lihat transaksinya')}</button>` : ''}</form>`;
    const readAmt = () => (amount = Number($('#bamt', sheet).value.replace(/\D/g, '')) || 0);
    const readSub = () => { if (fresh) sub = ($('#bsubnew', sheet)?.value || '').trim(); };
    $('[data-close]', sheet).onclick = () => sheet.close();
    $('#bcat', sheet).onchange = (e) => { readAmt(); cat = e.target.value; sub = ''; fresh = false; draw(); };
    $('#bsub', sheet).onchange = (e) => { readAmt(); fresh = e.target.value === '__new'; sub = fresh ? '' : e.target.value; draw(); if (fresh) $('#bsubnew', sheet).focus(); };
    const input = $('#bamt', sheet);
    const update = () => {
      const cap = groupCap(ym, cat);
      const available = cap - allocatedTo(monthBudget(ym), cat, key);
      const over = readAmt() > LIMITS.amount || (cap && amount > available);
      const hint = $('#remaining', sheet);
      hint.hidden = !cap && !over;
      hint.textContent = amount > LIMITS.amount ? capError() : tr('Maksimum pos ini {x}', { x: displayAmount(Math.max(0, available)) });
      hint.classList.toggle('neg', !!over);
      input.setAttribute('aria-invalid', String(!!over));
      $('#berr', sheet).textContent = '';
      return !over;
    };
    input.oninput = () => { formatInput(input); update(); };
    $$('.qf', sheet).forEach(b => b.onclick = () => { input.value = num(Number(b.dataset.v)); update(); });
    update();
    $('#btx', sheet)?.addEventListener('click', () => showTx(ym, cat, sub));
    $('#bdel', sheet)?.addEventListener('click', async () => {
      delete state.mbudgets[ym][key];
      await saveBudgets(); sheet.close(); toast(tr('Anggaran dihapus')); render();
    });
    $('#bf', sheet).onsubmit = async (e) => {
      e.preventDefault();
      if (!update()) return input.focus();
      readSub();
      if (sub.includes('::')) return void ($('#berr', sheet).textContent = tr('Nama tidak boleh mengandung ::'));
      if (fresh && !sub) return void ($('#berr', sheet).textContent = tr('Nama sub kategori wajib diisi.'));
      if (!amount) return void ($('#berr', sheet).textContent = tr('Jumlah harus lebih dari 0.'));
      if (!safeKey(sub ? `${cat}::${sub}` : cat)) return void ($('#berr', sheet).textContent = tr('Nama sub kategori tidak valid.'));
      const nk = sub ? `${cat}::${sub}` : cat;
      if (nk !== key && monthBudget(ym)[nk] != null) return void ($('#berr', sheet).textContent = tr('Sub kategori ini sudah punya anggaran bulan ini.'));
      if (sub && !groupSubs(cat).includes(sub)) { addSub(cat, sub); await saveCats(); }
      state.mbudgets[ym] ||= {};
      if (key) delete state.mbudgets[ym][key];
      state.mbudgets[ym][nk] = amount;
      await saveBudgets(); sheet.close(); toast(tr('Anggaran disimpan')); render();
      if (ym === today().slice(0, 7)) checkBudgets(ym);
    };
  };
  draw();
  sheet.showModal();
}

// ---------- the whole month: fill automatically, then review and save ----------
export function openBudgetEditor(ym, startSource) {
  const sheet = $('#sheet');
  const cur = monthBudget(ym);
  const copy = (id, en) => lang === 'en' ? en : id;
  const groups = matchMedia('(min-width: 900px)').matches?desktopBudgetOrder(budgetGroups(ym)):budgetGroups(ym);
  const prev = prevBudgetMonth(ym);
  const last = shiftMonth(ym, -1);
  const caps = { ...(startSource === 'copy' ? state.budgetCaps[prev] : {}), ...state.budgetCaps[ym] };
  const prevB = prev ? monthBudget(prev) : {};
  const lastSpend = (g, s) => round1k(spendIn(last, g, s));
  // start values: what is saved, or the chosen source for an empty month
  let src = startSource || '';
  let values = hasBudget(ym) && !startSource ? { ...cur } : startSource ? sourceValues(ym, startSource) : {};
  const subsOf = (g) => [...new Set([...groupSubs(g), ...Object.keys({ ...cur, ...prevB }).filter((k) => k.startsWith(g + '::')).map((k) => k.split('::')[1])])];
  const fieldHtml = (g, s) => {
    const k = `${g}::${s}`;
    const pv = prevB[k], ls = lastSpend(g, s), av = avgSpend(g, s, ym);
    const hint = [pv ? tr('Anggaran {m} {x}', { m: monthShort(prev), x: num(pv) }) : '', ls ? tr('Terpakai {m} {x}', { m: monthShort(last), x: num(ls) }) : (av ? tr('Rata-rata {x}', { x: num(av) }) : '')].filter(Boolean).join(' · ');
    return `<label class="brow"><span class="nm">${esc(s)}${hint ? `<small>${hint}</small>` : ''}</span>
      <input data-k="${esc(k)}" inputmode="numeric" placeholder="0" value="${values[k] ? num(values[k]) : ''}" autocomplete="off"></label>`;
  };
  const groupHtml = (g) => {
    const subs = subsOf(g).filter(Boolean);
    const main = subs.filter((s) => { const k = `${g}::${s}`; return values[k] || prevB[k] || lastSpend(g, s) || avgSpend(g, s, ym); });
    if (!main.length) main.push(...subs.slice(0, 3));
    const rest = subs.filter((s) => !main.includes(s));
    return `<details class="bulk-g" data-group="${esc(g)}" open><summary>
      <span class="gname"><b>${esc(tr(g))}</b><small data-status></small></span>
      <b class="gsum" data-gt="${esc(g)}"></b>${ic('chev')}</summary>
      <details class="cap-options" ${caps[g] ? 'open' : ''}><summary>${copy('Batas kategori (opsional)', 'Category limit (optional)')}</summary>
      <div class="cap-panel">
        <label class="brow"><span>${tr('Maksimum kategori')}<small>Rp</small></span>
          <input data-cap inputmode="numeric" autocomplete="off" placeholder="${tr('Tanpa batas')}" value="${caps[g] ? num(caps[g]) : ''}"></label>
        <progress max="1" value="0" aria-label="${esc(tr(g))}"></progress>
        <small data-balance aria-live="polite"></small>
      </div></details>
      <div class="bulk-rows">
      ${cur[g] || prevB[g] ? `<label class="brow"><span>${tr('Semua (total grup)')}</span><input inputmode="numeric" data-k="${esc(g)}" value="${values[g] ? num(values[g]) : ''}" placeholder="0"></label>` : ''}
      ${main.map((s) => fieldHtml(g, s)).join('')}
      ${rest.length ? `<details class="more-subs"><summary>${tr('{n} sub kategori lain', { n: rest.length })}</summary>${rest.map((s) => fieldHtml(g, s)).join('')}</details>` : ''}
      ${!subs.length ? `<p class="muted small">${tr('Belum ada sub kategori.')}</p>` : ''}
      <div class="newsubs" data-newg="${esc(g)}"></div>
      <button type="button" class="link small" data-addnew="${esc(g)}">${ic('plus')}${tr('Sub kategori baru')}</button></div></details>`;
  };
  const srcBtn = (k) => (k === 'copy' && !prev) || (k === 'last' && !inMonth(last).length) ? '' : `<button type="button" data-fill="${k}" aria-pressed="${src === k}">${sourceLabel(ym, k, 'short')}</button>`;
  sheet.innerHTML = `<form class="sheet-in beditor" id="bbf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Anggaran {m}', { m: monthName(ym) })}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <label class="budget-choice">${copy('Pilih kategori', 'Choose a category')}
      <select id="budget-group" class="input">${groups.map((g,i)=>`<option value="${i}">${esc(tr(g))}</option>`).join('')}
      <option value="all">${copy('Semua kategori', 'All categories')}</option></select>
    </label>
    <p class="small muted">${copy('Isi nominal per pos. Pindah kategori untuk mengedit yang lain, lalu simpan sekali.', 'Enter amounts by item. Switch categories to edit more, then save once.')}</p>
    <div class="bulk-g-columns" data-view="single" style="${budgetColumnStyle(groups.length)}">${groups.map(groupHtml).join('')}</div>
    <details class="budget-extra" ${src ? 'open' : ''}><summary>${copy('Isi otomatis & pengaturan bulan ini', 'Autofill & monthly settings')}</summary>
    <div class="fillbox"><span class="small muted">${tr('Isi otomatis dari')}</span>
      <div class="pick" id="bfill">${['copy', 'last', 'avg'].map(srcBtn).join('')}<button type="button" data-fill="clear">${tr('Kosongkan')}</button></div>
      <p class="small muted" id="bfillhint">${src ? sourceLabel(ym, src, 'hint') : tr('Isi batas per sub kategori. Kosongkan yang tidak perlu dianggarkan.')}</p></div>
    ${autoSwitch()}
    ${hasBudget(ym) || state.budgetCaps[ym] ? `<button type="button" class="link small" id="bclear" style="align-self:center;color:var(--expense)">${ic('trash')}${tr('Hapus anggaran {m}', { m: monthName(ym) })}</button>` : ''}
    </details><p class="error" role="alert" id="bberr"></p>
    <div class="bfoot"><small id="cap-live" aria-live="polite" hidden></small><div class="tot"><span class="small muted">${tr('Total belanja')}</span><b id="btot"></b><span class="small muted" id="bsav"></span></div>
      <button class="btn primary" type="submit">${tr('Simpan')}</button></div></form>`;
  const chooser = $('#budget-group', sheet);
  const panels = $$('.bulk-g', sheet);
  if (matchMedia('(min-width: 900px)').matches) chooser.value = 'all';
  const showGroup = () => {
    $('.bulk-g-columns',sheet).dataset.view=chooser.value==='all'?'all':'single';
    panels.forEach((panel, i) => {
      panel.hidden = chooser.value !== 'all' && Number(chooser.value) !== i;
      if (!panel.hidden) panel.open = true;
    });
    mountBudgetColumnRail($('.bulk-g-columns',sheet));
  };
  chooser.onchange = showGroup;
  showGroup();
  function revealGroup(panel) {
    if (chooser.value !== 'all') {
      chooser.value = String(panels.indexOf(panel));
      showGroup();
    }
    panel.open = true;
    $('.cap-options', panel).open = true;
  }
  const val = (el) => Number((el?.value || '').replace(/\D/g, '')) || 0;
  const totals = () => {
    let tExp = 0, tSav = 0;
    const limits = Object.create(null);
    for (const box of $$('.bulk-g', sheet)) {
      const g = box.dataset.group;
      const limit = $('[data-cap]', box);
      const cap = val(limit);
      if (cap) limits[g] = cap;
      const rows = $$('input[data-k], input[data-amt]', box);
      const t = rows.reduce((a, el) => a + val(el), 0);
      const invalid = [limit, ...rows].find(el => val(el) > LIMITS.amount || el.value.replace(/\D/g, '').length > 14);
      const over = cap > 0 && t > cap;
      const error = limit.value && !cap ? tr('Jumlah harus lebih dari 0.') : invalid ? capError() : over ? tr('Melebihi batas {x}', { x: displayAmount(t - cap) }) : '';
      box.classList.toggle('over-cap', !!error);
      $('[data-gt]', box).textContent = invalid ? '—' : displayAmount(t);
      $('[data-status]', box).textContent = error || tr(isSavingGroup(g) ? 'Target menabung' : 'Batas belanja');
      $('[data-balance]', box).textContent = error || (cap ? tr('Sisa alokasi {x}', { x: displayAmount(cap - t) }) : tr('Tanpa batas'));
      const meter = $('progress', box);
      meter.hidden = !cap;
      meter.value = cap ? Math.min(1, t / cap) : 0;
      for (const el of [limit, ...rows]) el.setAttribute('aria-invalid', String(el === invalid || !!over || (el === limit && !!error)));
      if (isSavingGroup(g)) tSav += t; else tExp += t;
    }
    $('#btot', sheet).textContent = Number.isSafeInteger(tExp) ? displayAmount(tExp) : '—';
    $('#bsav', sheet).innerHTML = tSav ? tr('Tabungan {x}', { x: money(tSav, { force: true }) }) : '';
    const active = document.activeElement;
    const panel = active?.closest('.bulk-g');
    const live = $('#cap-live', sheet);
    live.hidden = !panel || !active.matches('[data-k], [data-amt]') || !limits[panel.dataset.group];
    if (!live.hidden) {
      const fields = $$('input[data-k], input[data-amt]', panel);
      const max = limits[panel.dataset.group] - fields.reduce((sum, el) => sum + (el === active ? 0 : val(el)), 0);
      live.classList.toggle('neg', panel.classList.contains('over-cap'));
      live.textContent = panel.classList.contains('over-cap') ? $('[data-status]', panel).textContent :
        tr('Maksimum pos ini {x}', { x: displayAmount(max) });
    }
    return limits;
  };
  $('#bbf', sheet).addEventListener('focusin', totals);
  $('#bbf', sheet).addEventListener('input', (e) => { if (e.target.matches('input[inputmode="numeric"]')) { formatInput(e.target); totals(); $('#bberr', sheet).textContent = ''; } });
  $$('[data-fill]', sheet).forEach((b) => b.onclick = () => {
    if ($$('input[data-k], input[data-amt]', sheet).some(el => el.value) &&
        !confirm(copy('Ganti nominal di semua kategori bulan ini?', 'Replace amounts across all categories this month?'))) return;
    chooser.value = 'all';
    showGroup();
    src = b.dataset.fill === 'clear' ? '' : b.dataset.fill;
    const v = src ? sourceValues(ym, src) : {};
    $$('input[data-k]', sheet).forEach((el) => { el.value = v[el.dataset.k] ? num(v[el.dataset.k]) : ''; });
    if (src === 'copy') {
      for (const box of $$('.bulk-g', sheet)) {
        const limit = $('[data-cap]', box);
        const previous = groupCap(prev, box.dataset.group);
        if (!limit.value && previous) { limit.value = num(previous); $('.cap-options', box).open = true; }
      }
    }
    if (!src) $$('[data-amt]', sheet).forEach(el => { el.value = ''; });
    // show hidden rows that just got a value
    $$('.more-subs', sheet).forEach((d) => { if ($$('input[data-k]', d).some((el) => el.value)) d.open = true; });
    $$('[data-fill]', sheet).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.fill === src)));
    $('#bfillhint', sheet).textContent = src ? sourceLabel(ym, src, 'hint') : tr('Isi batas per sub kategori. Kosongkan yang tidak perlu dianggarkan.');
    values = v;
    totals();
  });
  $$('[data-addnew]', sheet).forEach((b) => b.onclick = () => {
    const box = $(`[data-newg="${CSS.escape(b.dataset.addnew)}"]`, sheet);
    box.insertAdjacentHTML('beforeend', `<div class="brow newrow"><input class="input" data-name placeholder="${tr('Nama sub kategori')}" autocomplete="off"><input data-amt aria-label="${tr('Anggaran')}" inputmode="numeric" placeholder="0" autocomplete="off"></div>`);
    box.lastElementChild.querySelector('[data-name]').focus();
  });
  $('[data-close]', sheet).onclick = () => sheet.close();
  $('#bauto', sheet).onchange = async (e) => { state.settings.budgetAutoCopy = e.target.checked; await saveSettings(); };
  $('#bclear', sheet)?.addEventListener('click', async () => {
    if (!confirm(tr('Hapus semua anggaran {m}?', { m: monthName(ym) }))) return;
    delete state.mbudgets[ym]; delete state.budgetCaps[ym]; await saveBudgets(); sheet.close(); render();
  });
  totals();
  $('#bbf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const next = {};
    const limits = totals();
    const problem = $('.over-cap', sheet);
    if (problem) {
      revealGroup(problem);
      problem.scrollIntoView({ block: 'start' });
      const field = $('[aria-invalid="true"]', problem);
      const more = field.closest('details.more-subs');
      if (more) more.open = true;
      field.focus();
      return;
    }
    $$('input[data-k]', sheet).forEach((el) => { const v = val(el); if (v) next[el.dataset.k] = v; });
    const additions = [];
    for (const row of $$('.newrow', sheet)) {
      const g = row.closest('[data-newg]').dataset.newg;
      const name = row.querySelector('[data-name]').value.trim();
      const v = val(row.querySelector('[data-amt]'));
      if (!name && !v) continue;
      const key = `${g}::${name}`;
      const error = !name ? tr('Nama sub kategori wajib diisi.')
        : !v ? tr('Isi jumlah untuk sub kategori baru "{x}".', { x: name })
        : name.includes('::') || !safeKey(key) ? tr('Nama sub kategori tidak valid.')
        : next[key] ? tr('Sub kategori ini sudah punya anggaran bulan ini.') : '';
      if (error) {
        revealGroup(row.closest('.bulk-g'));
        $('#bberr', sheet).textContent = error;
        row.querySelector(name && !v ? '[data-amt]' : '[data-name]').focus();
        return;
      }
      next[key] = v;
      additions.push([g, name]);
    }
    if (!Object.keys(next).length && !Object.keys(limits).length) return void ($('#bberr', sheet).textContent = tr('Isi minimal satu anggaran.'));
    state.mbudgets[ym] = next;
    if (Object.keys(limits).length) state.budgetCaps[ym] = limits;
    else delete state.budgetCaps[ym];
    for (const [g, name] of additions) addSub(g, name);
    if (additions.length) await saveCats();
    await saveBudgets(); sheet.close(); toast(tr('Anggaran {m} disimpan', { m: monthName(ym) })); render();
    if (ym === today().slice(0, 7)) checkBudgets(ym);
  };
  sheet.showModal();
}
// old name, still used by older links
export const openBudgetBulk = (ym) => openBudgetEditor(ym);
