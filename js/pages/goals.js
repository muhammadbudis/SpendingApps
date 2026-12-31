// Target Tabungan (savings goals) page: summary, "dorong tabungan" boosts, goal cards.
// The numbers (plan, streak, boosts) live in js/features/goals-model.js.
import { openTxSheet } from './transaction-form.js';
import { demo } from '../config/demo.js';
import { requiredPlan } from '../config/edition.js';
import { catGroups, catSubs } from '../features/categories.js';
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr, lang } from '../core/i18n.js';
import { colorOf, money, monthName, num, today } from '../core/format.js';
import { newId } from '../core/model.js';
import { clamp01 } from '../core/periods.js';
import { saveSettings, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { ring } from '../features/health.js';
import { addToGoal, boosts, boostSettings, depositedIn, goalStatus, isDone, monthDeposits, monthsLeft, planOf, remaining, streak, suggestGoal, ym } from '../features/goals-model.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

const l = (id,en) => lang === 'en' ? en : id;
const goalPriority = g => ({late:0,short:1,none:2,ok:3})[goalStatus(g).kind] ?? 4;
const pctOf = (g) => Math.round(clamp01(g.saved / Math.max(1, g.target)) * 100);

function boostRow(b) {
  let title, desc;
  if (b.key === 'pay') { title = tr('Sisihkan dari gajian ({p}%)', { p: b.pct }); desc = tr('Pemasukan bulan ini {i}. Sisihkan {t} di awal, sebelum terpakai.', { i: money(b.income), t: money(b.target) }); }
  if (b.key === 'sisa') { title = tr('Sisa anggaran {m}', { m: monthName(b.month) }); desc = tr('{x} tidak terpakai bulan lalu. Pindahkan ke tabungan supaya tidak habis tanpa terasa.', { x: money(b.unused) }); }
  if (b.key === 'bulat') { title = tr('Pembulatan belanja'); desc = tr('Setiap pengeluaran dibulatkan ke {s}. Selisihnya bulan ini {x}.', { s: money(b.step, { force: true }), x: money(b.total) }); }
  if (b.key === 'c52') { title = tr('Tantangan 52 minggu (ke-{w})', { w: b.week }); desc = tr('Setor naik tiap minggu. Minggu ini {x}.', { x: money(b.full) }); }
  return `<div class="boost ${b.done ? 'done' : ''}"><span class="bi">${ic(b.icon)}</span>
    <span class="bt"><b>${title}</b><small>${desc}</small></span>
    ${b.done ? `<span class="bdone">${ic('check')}${tr('Beres')}</span>` : `<button class="btn soft sm" data-boost="${b.key}">${tr('Setor {x}', { x: money(b.amount) })}</button>`}</div>`;
}

function goalCard(g) {
  const pct = pctOf(g);
  const c = colorOf(g.name);
  const s = goalStatus(g);
  const plan = planOf(g);
  const got = depositedIn(g, ym());
  const st = streak(g);
  const chips = [
    g.deadline ? `<span class="gchip">${ic('calendar')}${monthName(g.deadline, 'short')}</span>` : '',
    s.kind === 'ok' ? `<span class="gchip pos">${ic('check')}${tr('Bulan ini beres')}</span>` : '',
    s.kind === 'short' ? `<span class="gchip warn">${tr('Kurang {x} bulan ini', { x: money(s.gap) })}</span>` : '',
    s.kind === 'late' ? `<span class="gchip neg">${tr('Lewat tenggat')}</span>` : '',
    st >= 2 ? `<span class="gchip fire">${ic('flame')}${tr('{n} bulan beruntun', { n: st })}</span>` : '',
  ].join('');
  const eta = plan > 0 ? Math.ceil(remaining(g) / plan) : 0;
  const foot = plan > 0
    ? tr('Sisa {x} · sekitar {n} bulan lagi', { x: money(remaining(g)), n: eta })
    : g.deadline ? tr('Sisa {x}', { x: money(remaining(g)) }) : tr('Sisa {x}. Isi setoran per bulan supaya ada rencana.', { x: money(remaining(g)) });
  return `<div class="card goal" data-goal-status="${s.kind}"><div class="goal-top">${ring(pct, c, 64).replace('>'+pct+'</b>', '>'+pct+'%</b>')}
      <div class="main"><h3>${esc(demo ? tr(g.name) : g.name)}</h3><p class="muted small">${money(g.saved)} / ${money(g.target)}</p></div>
      <button class="icon-btn flat" data-edit="${esc(g.id)}" aria-label="${tr('Ubah')}">${ic('edit')}</button></div>
    ${chips ? `<div class="gchips">${chips}</div>` : ''}
    ${g.day ? `<p class="goal-reminder">${ic('calendar')} ${l('Jadwal pengingat setor: tanggal','Deposit reminder: day')} ${Number(g.day)} ${l('setiap bulan','of every month')}</p>` : ''}
    ${plan > 0 ? `<div class="gmonth"><div class="gm-row"><span>${tr('Setoran bulan ini')}</span><b>${money(Math.max(0, got))} / ${money(plan)}</b></div>
      <div class="progress"><i style="width:${clamp01(got / plan) * 100}%;background:${c}"></i></div></div>` : ''}
    <div class="gfoot"><span class="small muted">${foot}</span><button class="btn soft sm" data-add="${esc(g.id)}">${ic('plus')}${tr('Setor')}</button></div></div>`;
}

export function renderGoals(page) {
  const goals = state.goals;

  const open = goals.filter((g) => !isDone(g)).sort((a,b) => goalPriority(a)-goalPriority(b));
  const attention = open.filter(g => goalPriority(g) <= 1).length;
  const done = goals.filter(isDone);
  const totalT = goals.reduce((a, g) => a + g.target, 0);
  const totalS = goals.reduce((a, g) => a + Math.min(g.saved, g.target), 0);
  const m = ym();
  const planAll = open.reduce((a, g) => a + planOf(g), 0);
  const gotAll = monthDeposits(m);
  const bs = boosts();
  const gap = open.reduce((a,g)=>a+Math.max(0,goalStatus(g).gap||0),0);
  page.innerHTML = goals.length ? `
    <section class="hero p1-goal-hero">${gap ? `<div class="lbl">${l('Kekurangan setoran bulan ini','Remaining deposits this month')}</div><div class="big p1-goal-gap">${money(gap)}</div>` : ''}<div class="lbl">${tr('Total terkumpul')}</div><div class="${gap?'p1-goal-total':'big'}" style="margin-bottom:10px">${money(totalS)}</div>
      <div class="progress" style="background:rgb(255 255 255 / .2)"><i style="width:${(totalS / Math.max(1, totalT)) * 100}%;background:#fff"></i></div>
      <div class="small" style="opacity:.88;margin:8px 0 14px">${tr('{p}% dari total target {t}', { p: Math.round((totalS / Math.max(1, totalT)) * 100), t: money(totalT) })}</div>
      <div class="split four">
        <div class="pill"><div><span>${tr('Disetor bulan ini')}</span><b>${money(gotAll)}</b></div></div>
        <div class="pill"><div><span>${tr('Rencana per bulan')}</span><b>${planAll ? money(planAll) : '–'}</b></div></div>
        <div class="pill"><div><span>${tr('Target berjalan')}</span><b>${open.length}</b></div></div>
        <div class="pill"><div><span>${tr('Tercapai')}</span><b>${done.length}</b></div></div>
      </div></section>
    ${open.length ? `<h2 class="section-title goals-list-title">${tr('Sedang berjalan')}</h2>${attention ? `<p class="goals-attention">${ic('alert')} <span>${attention} ${l('target perlu perhatian bulan ini',attention === 1 ? 'goal needs attention this month' : 'goals need attention this month')}</span></p>` : ''}<div class="goal-grid">${open.map(goalCard).join('')}</div>` : ''}
    ${open.length ? `<section class="card boosts"><div class="card-head"><div><h3>${ic('flame')}${tr('Dorong tabungan')}</h3><p class="muted small">${tr('Cara kecil supaya tabungan bertambah lebih cepat.')}</p></div>
        <button class="btn ghost sm" id="boost-set">${ic('settings')}${tr('Atur')}</button></div>
      ${bs.length ? `<div class="boost-list">${bs.map(boostRow).join('')}</div>` : `<p class="small muted">${tr('Belum ada saran bulan ini. Saran muncul setelah gajian dicatat, atau aktifkan pembulatan dan tantangan 52 minggu di Atur.')}</p>`}
    </section>` : ''}
    ${done.length ? `<details class="card goals-done" ${open.length ? '' : 'open'}><summary><span>${ic('check')}${tr('Sudah tercapai ({n})', { n: done.length })}</span>${ic('chev')}</summary>
      <div class="gdone-list">${done.map((g) => `<button class="gdone" data-edit="${esc(g.id)}"><span class="dot" style="background:${colorOf(g.name)}"></span><span class="nm">${esc(demo ? tr(g.name) : g.name)}</span><b>${money(g.target)}</b></button>`).join('')}</div></details>` : ''}
  ` : `<div class="card empty"><div class="art">${ic('flag')}</div><h3>${tr('Belum ada target')}</h3><p class="small">${tr('Buat target tabungan, misalnya dana darurat, kurban, atau sekolah anak, lalu pantau progresnya.')}</p>
      <button class="btn primary" id="add-goal" style="margin-top:12px">${ic('plus')}${tr('Buat target')}</button></div>`;
  const examples = [
    ['emergency','shield',l('Dana darurat','Emergency fund')],
    ['vehicle','calendar',l('Pajak & servis kendaraan','Vehicle tax & servicing')],
    ['school','flag',l('Biaya sekolah','School expenses')],
    ['travel','home',l('Mudik & liburan','Holiday travel')]
  ];
  page.insertAdjacentHTML('beforeend', `<section class="journey-practice" aria-labelledby="goal-idea-title"><h3 id="goal-idea-title">${l('Siapkan biaya sebelum waktunya','Save for costs before they arrive')}</h3><p>${demo?l('Contoh target yang bisa dibuat di ruang pribadi. Penyimpanan target terkunci dalam demo.','Example goals to create in your personal workspace. Saving goals is locked in the demo.'):l('Pilih contoh untuk mengisi nama saja. Kamu menentukan target, tenggat, dan setoran sendiri.','Choose an example to fill only its name. You set the target, deadline and contribution.')}</p><div class="journey-examples">${examples.map(([key,icon,name])=>`<button type="button" data-goal-example="${key}" ${demo?'disabled':''}>${ic(icon)}${name}</button>`).join('')}</div><p style="margin:12px 0 0">${l('Target membantu merencanakan dana; tidak otomatis menambah saldo atau anggaran.','A goal plans your funds; it does not automatically add a balance or budget.')}</p><div class="journey-examples" style="margin-top:8px"><a href="#budgets">${ic('wallet')}${l('Hubungkan dengan anggaran','Review the budget')}</a><a href="#zakat">${ic('gift')}${l('Cek zakat & berbagi','Review zakat & giving')}</a></div></section>`);
  if(!demo) $$('[data-goal-example]',page).forEach(btn=>btn.onclick=()=>{
    if(requiredPlan('goals',state.startedFree))return;
    const example=examples.find(x=>x[0]===btn.dataset.goalExample);
    if(example)openGoalSheet(undefined,{name:example[2]});
  });
  $('#add-goal', page)?.addEventListener('click', () => openGoalSheet());
  $('#boost-set', page)?.addEventListener('click', openBoostSettings);
  $$('[data-edit]', page).forEach((b) => b.onclick = () => openGoalSheet(state.goals.find((g) => g.id === b.dataset.edit)));
  $$('[data-add]', page).forEach((b) => b.onclick = () => openGoalFundSheet(state.goals.find((g) => g.id === b.dataset.add)));
  $$('[data-boost]', page).forEach((b) => b.onclick = () => {
    const x = bs.find((y) => y.key === b.dataset.boost);
    openGoalFundSheet(null, { amount: x.amount, src: x.src, ref: x.ref, label: b.closest('.boost').querySelector('b').textContent });
  });
}
export const saveGoals = async () => { await db.setKV('goals', state.goals); cloud.saveMeta(); };
export function moneyInput(el) { el.oninput = (e) => { const d = e.target.value.replace(/\D/g, ''); e.target.value = d ? num(Number(d)) : ''; }; }
export const readMoney = (el) => Number(el.value.replace(/\D/g, '')) || 0;

export function openGoalSheet(g, preset = {}) {
  const sheet = $('#sheet');
  const days = [0, 1, 5, 10, 15, 20, 25, 28];
  sheet.innerHTML = `<form class="sheet-in" id="gf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr(g ? 'Ubah target' : 'Buat target')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <label class="field"><span>${tr('Nama target')}</span><input id="gname" value="${esc(g?.name || preset.name || '')}" placeholder="${tr('mis. Dana darurat, Kurban 2027')}" autocomplete="off"></label>
    <div class="row"><label class="field"><span>${tr('Target (Rp)')}</span><input id="gtarget" inputmode="numeric" value="${g ? num(g.target) : ''}" placeholder="0"></label>
      <label class="field"><span>${tr('Sudah terkumpul')}</span><input id="gsaved" inputmode="numeric" value="${g ? num(g.saved) : ''}" placeholder="0"></label></div>
    <label class="field"><span>${tr('Tenggat (opsional)')}</span><input id="gdead" type="month" value="${g?.deadline || ''}"></label>
    <div class="row"><label class="field"><span>${tr('Setoran per bulan')}</span><input id="gplan" inputmode="numeric" value="${g?.plan ? num(g.plan) : ''}" placeholder="${tr('otomatis')}"><small class="muted" id="gplan-hint"></small></label>
      <label class="field"><span>${tr('Ingatkan setor tiap tanggal')}</span><select id="gday">${days.map((d) => `<option value="${d}" ${Number(g?.day || 0) === d ? 'selected' : ''}>${d ? d : tr('Tidak')}</option>`).join('')}</select></label></div>
    <p class="error" id="gerr"></p>
    <div class="actions">${g ? `<button type="button" class="btn danger" id="gdel">${ic('trash')}${tr('Hapus')}</button>` : ''}<button class="btn primary" type="submit">${tr('Simpan')}</button></div></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  ['#gtarget', '#gsaved', '#gplan'].forEach((s) => moneyInput($(s, sheet)));
  // what the deadline asks per month, as a hint (and the plan used when the field stays empty)
  const hint = () => {
    const t = readMoney($('#gtarget', sheet)), sv = readMoney($('#gsaved', sheet)), dl = $('#gdead', sheet).value;
    const left = dl ? monthsLeft({ deadline: dl }) : 0;
    $('#gplan-hint', sheet).textContent = t > sv && left > 0 ? tr('Tenggat butuh {x}/bulan', { x: money(Math.ceil((t - sv) / left / 1000) * 1000, { force: true }) }) : '';
  };
  ['#gtarget', '#gsaved', '#gdead'].forEach((s) => $(s, sheet).addEventListener('input', hint)); hint();
  $('#gdel', sheet)?.addEventListener('click', async () => {
    if (!confirm(tr('Hapus target ini?'))) return;
    state.goals = state.goals.filter((x) => x.id !== g.id); await saveGoals(); sheet.close(); render();
  });
  $('#gf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#gname', sheet).value.trim();
    const target = readMoney($('#gtarget', sheet));
    if (!name) return void ($('#gerr', sheet).textContent = tr('Nama target wajib diisi.'));
    if (!target) return void ($('#gerr', sheet).textContent = tr('Jumlah harus lebih dari 0.'));
    const item = { ...(g || {}), id: g?.id || newId(), name, target, saved: readMoney($('#gsaved', sheet)), deadline: $('#gdead', sheet).value, plan: readMoney($('#gplan', sheet)), day: Number($('#gday', sheet).value) || 0 };
    if (g) state.goals[state.goals.findIndex((x) => x.id === g.id)] = item; else state.goals.push(item);
    await saveGoals(); sheet.close(); toast(tr('Target disimpan')); render();
  };
  sheet.showModal();
}

// add or take money; g may be null (from a boost): then the user picks the goal
export function openGoalFundSheet(g, preset = {}) {
  const sheet = $('#sheet');
  const open = state.goals.filter((x) => !isDone(x));
  let pick = g || suggestGoal() || state.goals[0];
  let dir = 1;
  sheet.innerHTML = `<form class="sheet-in" id="gff"><div class="grab"></div>
    <div class="sheet-head"><h2>${esc(g ? g.name : preset.label || tr('Setor ke target'))}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    ${g ? `<div class="seg" id="gmode"><button type="button" data-v="1" aria-pressed="true">${tr('Tambah dana')}</button><button type="button" data-v="-1" aria-pressed="false">${tr('Ambil dana')}</button></div>`
      : `<div class="field"><span>${tr('Masuk ke target')}</span><div class="pick" id="gpick">${open.map((x) => `<button type="button" data-v="${esc(x.id)}" aria-pressed="${x === pick}">${esc(x.name)}</button>`).join('')}</div></div>`}
    <label class="amount-in"><span>Rp</span><input id="gamt" inputmode="numeric" placeholder="0" value="${preset.amount ? num(preset.amount) : ''}" aria-label="${tr('Jumlah')}"></label>
    <button class="btn soft" id="goal-transfer" type="button">${tr('Catat transfer antar dompet')}</button>
    <p class="small muted" style="text-align:center">${tr('Jangan lupa pindahkan uangnya juga ke rekening tabungan.')}</p>
    <button class="btn primary block" type="submit">${tr('Simpan')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  moneyInput($('#gamt', sheet));
  $$('#gmode button', sheet).forEach((b) => b.onclick = () => { dir = Number(b.dataset.v); $$('#gmode button', sheet).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
  $$('#gpick button', sheet).forEach((b) => b.onclick = () => { pick = state.goals.find((x) => x.id === b.dataset.v); $$('#gpick button', sheet).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
  const transfer = $('#goal-transfer', sheet);
  $('#gmode', sheet)?.addEventListener('click', () => { transfer.hidden = dir < 0; });
  transfer.onclick = () => {
    if (!pick) return;
    const groups = catGroups('transfer');
    const group = groups.find(g => catSubs(g.name).includes(pick.name)) || groups[0];
    const amount = readMoney($('#gamt', sheet));
    sheet.close();
    openTxSheet(null, { mode: 'saving', category: group?.name || 'Tabungan', subcategory: pick.name, amount });
  };
  $('#gff', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const v = readMoney($('#gamt', sheet));
    if (!v || !pick) return;
    const hit = addToGoal(pick, dir * v, dir > 0 ? preset.src : '', dir > 0 ? preset.ref : '');
    await saveGoals(); sheet.close();
    toast(hit === 100 ? tr('Target {g} tercapai!', { g: pick.name }) : hit ? tr('Mantap! {g} sudah {p}%', { g: pick.name, p: hit }) : tr('Tersimpan ke {g}', { g: pick.name }));
    render();
  };
  sheet.showModal();
  $('#gamt', sheet).focus();
}

function openBoostSettings() {
  const sheet = $('#sheet');
  const s = boostSettings();
  const seg = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
  const rp = (n) => (n >= 1000 ? `${n / 1000}rb` : String(n));
  sheet.innerHTML = `<form class="sheet-in" id="bsf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Atur dorongan tabungan')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <div class="field"><span>${tr('Sisihkan dari gajian')}</span>${seg('bs-pct', [[0, tr('Tidak')], [5, '5%'], [10, '10%'], [20, '20%'], [30, '30%']], s.savePct)}
      <small class="muted">${tr('Saat pemasukan bulan ini tercatat, aplikasi menyarankan dan mengingatkan menyisihkan sekian persen dulu.')}</small></div>
    <div class="field"><span>${tr('Pembulatan belanja')}</span>${seg('bs-round', [[0, tr('Tidak')], [1000, rp(1000)], [5000, rp(5000)], [10000, rp(10000)]], s.roundStep)}
      <small class="muted">${tr('Belanja Rp 23.500 dibulatkan ke Rp 25.000: selisih Rp 1.500 disarankan masuk tabungan.')}</small></div>
    <div class="field"><span>${tr('Tantangan 52 minggu')}</span>${seg('bs-c52', [[0, tr('Tidak')], [5000, rp(5000)], [10000, rp(10000)], [20000, rp(20000)]], s.c52)}
      <small class="muted">${tr('Minggu ke-1 setor 1×, minggu ke-2 setor 2×, dan seterusnya. Dengan 10rb, setahun terkumpul Rp 13.780.000.')}</small></div>
    <label class="auto-copy"><span class="txt"><b>${tr('Sisa anggaran bulan lalu')}</b><small>${tr('Sarankan memindahkan anggaran yang tidak terpakai ke tabungan.')}</small></span>
      <span class="switch"><input type="checkbox" id="bs-left" ${s.leftover ? 'checked' : ''}><i></i></span></label>
    <label class="auto-copy"><span class="txt"><b>${tr('Notifikasi tabungan')}</b><small>${tr('Ingatkan di tanggal setor tiap target dan saat gajian masuk (kalau notifikasi aktif).')}</small></span>
      <span class="switch"><input type="checkbox" id="bs-notify" ${state.settings.notifyGoals !== false ? 'checked' : ''}><i></i></span></label>
    <button class="btn primary block" type="submit">${tr('Simpan')}</button></form>`;
  const val = { savePct: s.savePct, roundStep: s.roundStep, c52: s.c52 };
  const bind = (id, k) => $$(`#${id} button`, sheet).forEach((b) => b.onclick = () => { val[k] = Number(b.dataset.v); $$(`#${id} button`, sheet).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
  bind('bs-pct', 'savePct'); bind('bs-round', 'roundStep'); bind('bs-c52', 'c52');
  $('[data-close]', sheet).onclick = () => sheet.close();
  $('#bsf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    Object.assign(state.settings, val, { saveLeftover: $('#bs-left', sheet).checked, notifyGoals: $('#bs-notify', sheet).checked });
    await saveSettings();
    import('../features/notifications.js').then((m) => m.syncNotifySetup?.()).catch(() => {});
    sheet.close(); toast(tr('Tersimpan')); render();
  };
  sheet.showModal();
}
