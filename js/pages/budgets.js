// Anggaran (monthly budgets) page and its sheets.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr } from '../core/i18n.js';
import { money, monthName, num, shiftMonth, today } from '../core/format.js';
import { inMonth, months, saveSettings, state, sum } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { alertRows, checkBudgets, notify, notifyPermission } from '../features/budget-alerts.js';
import { budgetRowHtml, budgetRows, groupItems, groupType, hasBudget, isSavingGroup, monthBudget } from '../features/budget-model.js';
import { catOf, catSubs, GROUP_DESC, saveCats, TYPE_LABEL } from '../features/categories.js';
import { ic } from '../ui/icons.js';
import { enableNotifications } from '../features/notifications.js';
import { render, toast } from '../ui/shell.js';

// ---------- budgets ----------
export const saveBudgets = async () => {
  for (const [ym, m] of Object.entries(state.mbudgets)) if (!Object.keys(m).length) delete state.mbudgets[ym];
  await Promise.all([db.setKV('mbudgets', state.mbudgets), db.setKV('budgetSubs', state.budgetSubs)]);
  cloud.saveMeta();
};
// latest month before ym that has a budget
export const prevBudgetMonth = (ym) => Object.keys(state.mbudgets).filter((m) => m < ym && hasBudget(m)).sort().at(-1) || '';
export const budgetTotal = (ym, saving = false) => budgetRows(ym).filter((b) => b.saving === saving).reduce((a, b) => a + b.amount, 0);
// subcategories known for a group: from transactions, custom ones, and ones used in budgets
export const groupSubs = (cat) => catSubs(cat);
export const addSub = (cat, sub) => { const g = catOf(cat); if (g && !g.subs.some((x) => x.name === sub)) g.subs.push({ name: sub, hidden: false }); };
export function budgetGroups(ym) {
  const visible = state.cats.filter((g) => g.type !== 'income' && !g.hidden).map((g) => g.name);
  const used = Object.keys(monthBudget(ym)).map((k) => k.split('::')[0]);
  return [...new Set([...visible, ...used])];
}
export function avgSpend(cat, sub, before = today().slice(0, 7)) {
  const ms = [1, 2, 3].map((i) => shiftMonth(before, -i));
  const vals = ms.map((m) => sum(groupItems(inMonth(m), cat).filter((t) => !sub || t.subcategory === sub)));
  const used = vals.filter(Boolean).length;
  return used ? Math.round(vals.reduce((a, b) => a + b, 0) / used / 1000) * 1000 : 0;
}
export function budgetMonthNav() {
  const cur = today().slice(0, 7);
  const first = [months().at(-1), ...Object.keys(state.mbudgets)].filter(Boolean).sort()[0] || cur;
  const m = state.bmonth;
  return `<div class="month-nav"><button class="icon-btn" id="bprev" aria-label="${tr('Bulan sebelumnya')}" ${m <= first ? 'disabled' : ''}>${ic('left')}</button>
    <b>${monthName(m)}${m === cur ? ` <span class="tag small">${tr('Bulan ini')}</span>` : ''}</b><button class="icon-btn" id="bnext" aria-label="${tr('Bulan berikutnya')}" ${m >= shiftMonth(cur, 1) ? 'disabled' : ''}>${ic('right')}</button></div>`;
}
export function renderBudgets(page) {
  state.bmonth ||= today().slice(0, 7);
  const ym = state.bmonth;
  const rows = budgetRows(ym);
  const prev = prevBudgetMonth(ym);
  const notifOff = state.settings.budgetAlerts && !(state.settings.notify && notifyPermission() === 'granted') && notifyPermission() !== 'unsupported';
  let body;
  if (!rows.length) {
    body = `<div class="card setup">
      <div class="art">${ic('target')}</div>
      <h3>${tr('Anggaran {m} belum dibuat', { m: monthName(ym, 'long') })}</h3>
      <p class="small muted">${tr('Setiap tanggal 1, buat anggaran untuk bulan itu. Salin dari bulan sebelumnya atau isi sendiri per sub kategori.')}</p>
      <div class="setup-actions">
        ${prev ? `<button class="btn primary" id="bcopy">${ic('copy')}<span>${tr('Salin dari {m}', { m: monthName(prev) })}<small>${tr('{n} pos · {x}', { n: Object.keys(monthBudget(prev)).length, x: money(budgetTotal(prev) + budgetTotal(prev, true)) })}</small></span></button>` : ''}
        <button class="btn ${prev ? 'ghost' : 'primary'}" id="bmanual">${ic('plus')}<span>${tr('Buat manual')}<small>${tr('Isi per sub kategori, ada saran rata-rata 3 bulan')}</small></span></button>
      </div></div>`;
  } else {
    const exp = rows.filter((b) => !b.saving), sav = rows.filter((b) => b.saving);
    const tb = exp.reduce((a, b) => a + b.amount, 0), ts = sum(budgetGroups(ym).filter((g) => !isSavingGroup(g)).flatMap((g) => groupItems(inMonth(ym), g)));
    const sb = sav.reduce((a, b) => a + b.amount, 0), ss = sav.reduce((a, b) => a + b.spent, 0);
    const groupCard = (g) => {
      const list = rows.filter((b) => b.cat === g);
      const saving = isSavingGroup(g);
      const amount = list.reduce((a, b) => a + b.amount, 0);
      const all = groupItems(inMonth(ym), g);
      const spent = saving ? list.reduce((a, b) => a + b.spent, 0) : sum(all);
      const budgeted = new Set(list.map((b) => b.sub));
      const outside = list.some((b) => !b.sub) ? 0 : sum(all.filter((t) => !budgeted.has(t.subcategory)));
      const pct = amount ? spent / amount : 0;
      const cls = saving ? 'save' : pct > 1 ? 'over' : pct * 100 >= state.settings.alertAt ? 'warn' : '';
      const desc = GROUP_DESC[g] || tr(TYPE_LABEL[groupType(g)]);
      return `<section class="card bgroup" data-g="${esc(g)}">
        <div class="bg-head"><span class="gi g-${esc(g.toLowerCase())}">${ic(saving ? 'piggy' : g === 'Keinginan' ? 'heart' : 'home')}</span>
          <div class="gt"><h2>${esc(tr(g))}</h2><small>${desc ? tr(desc) : ''}</small></div>
          <div class="gv"><b class="${cls === 'over' ? 'neg' : ''}">${amount ? Math.round(pct * 100) + '%' : '–'}</b></div></div>
        ${amount ? `<span class="progress ${cls}" style="display:block"><i style="width:${Math.min(100, pct * 100)}%"></i></span>
        <div class="meta small"><span>${tr(saving ? 'Terkumpul {a} dari {b}' : 'Terpakai {a} dari {b}', { a: money(spent), b: money(amount) })}</span></div>` : ''}
        <div class="bg-rows">${list.map(budgetRowHtml).join('') || `<p class="muted small">${tr('Belum ada pos anggaran di grup ini.')}</p>`}</div>
        ${outside ? `<p class="small muted outside">${ic('info')}${tr('{x} terpakai di sub kategori tanpa anggaran', { x: money(outside) })}</p>` : ''}
        <button class="btn ghost block" data-addsub="${esc(g)}">${ic('plus')}${tr('Tambah sub kategori')}</button>
      </section>`;
    };
    body = `<section class="hero"><div class="lbl">${tr('Sisa anggaran belanja')}</div><div class="big" style="margin-bottom:10px">${money(tb - ts)}</div>
      <div class="progress" style="background:rgb(255 255 255 / .2)"><i style="width:${Math.min(100, (ts / Math.max(1, tb)) * 100)}%;background:#fff"></i></div>
      <div class="small" style="opacity:.88;margin-top:8px">${tr('Terpakai {a} dari {b}', { a: money(ts), b: money(tb) })}${sb ? ' · ' + tr('Tabungan {a} dari {b}', { a: money(ss), b: money(sb) }) : ''}</div></section>
      ${(() => { const r = alertRows(ym).filter((b) => b.pct * 100 >= state.settings.alertAt); const o = r.filter((b) => b.pct > 1).length; return r.length ? `<div class="bsum"><span class="neg">● ${tr('{n} lewat batas', { n: o })}</span><span class="warnc">● ${tr('{n} hampir habis', { n: r.length - o })}</span></div>` : ''; })()}
      ${budgetGroups(ym).map(groupCard).join('')}
      <div class="btn-row"><button class="btn ghost" id="bmanual">${ic('list')}${tr('Ubah semua')}</button>${prev ? `<button class="btn ghost" id="bcopy">${ic('copy')}${tr('Salin ulang dari {m}', { m: monthName(prev) })}</button>` : ''}</div>
      <button class="link small" id="bclear" style="align-self:center;color:var(--expense)">${tr('Hapus anggaran {m}', { m: monthName(ym) })}</button>`;
  }
  page.innerHTML = `${budgetMonthNav()}
    ${notifOff ? `<button class="alert warn" id="bnotif"><span class="mi">${ic('bell')}</span><span class="txt"><b>${tr('Aktifkan notifikasi anggaran')}</b><small>${tr('Dapat pemberitahuan di HP saat sub kategori hampir habis atau lewat batas, dan saat bulan baru dimulai.')}</small></span><span class="chev">${ic('right')}</span></button>` : ''}
    ${body}
    <a class="btn ghost block" href="#categories">${ic('grid')}${tr('Kelola kategori & sub kategori')}</a>`;
  $('#bprev', page).onclick = () => { state.bmonth = shiftMonth(state.bmonth, -1); render(); };
  $('#bnext', page).onclick = () => { state.bmonth = shiftMonth(state.bmonth, 1); render(); };
  $('#bnotif', page)?.addEventListener('click', async () => { await enableNotifications(); render(); });
  $('#bcopy', page)?.addEventListener('click', async () => {
    if (rows.length && !confirm(tr('Ganti anggaran {m} dengan salinan dari {p}?', { m: monthName(ym), p: monthName(prev) }))) return;
    state.mbudgets[ym] = { ...monthBudget(prev) };
    await saveBudgets(); toast(tr('Anggaran disalin dari {m}', { m: monthName(prev) })); render();
  });
  $('#bmanual', page)?.addEventListener('click', () => openBudgetBulk(ym));
  $('#bclear', page)?.addEventListener('click', async () => {
    if (!confirm(tr('Hapus semua anggaran {m}?', { m: monthName(ym) }))) return;
    delete state.mbudgets[ym]; await saveBudgets(); render();
  });
  $$('[data-addsub]', page).forEach((b) => b.onclick = () => openBudgetSheet(ym, null, b.dataset.addsub));
  $$('[data-budget]', page).forEach((b) => b.addEventListener('click', () => openBudgetSheet(ym, b.dataset.budget)));
  $$('[data-alert]', page).forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.alert;
    if (!k.startsWith('group:')) openBudgetSheet(ym, k);
  }));
}
// one sub category budget: add / edit / delete
export function openBudgetSheet(ym, key, group = 'Kebutuhan') {
  const sheet = $('#sheet');
  let [cat, sub] = key ? key.split('::') : [group, ''];
  sub = sub || '';
  let amount = key ? monthBudget(ym)[key] : 0;
  let fresh = false;
  const draw = () => {
    const taken = new Set(Object.keys(monthBudget(ym)).filter((k) => k !== key));
    const subs = groupSubs(cat).filter((s) => !taken.has(`${cat}::${s}`));
    const sug = (sub || !fresh) ? avgSpend(cat, sub, ym) : 0;
    const saving = isSavingGroup(cat);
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
      <p class="muted small" style="text-align:center">${tr(saving ? 'Target menabung bulan ini' : 'Batas belanja bulan ini')}</p>
      ${sug ? `<button type="button" class="btn soft" id="bsug">${ic('spark')}${tr('Pakai rata-rata 3 bulan: {x}', { x: money(sug, { force: true }) })}</button>` : ''}
      <p class="error" id="berr"></p>
      <div class="actions">${key ? `<button type="button" class="btn danger" id="bdel">${ic('trash')}${tr('Hapus')}</button>` : ''}<button class="btn primary" type="submit">${tr('Simpan')}</button></div></form>`;
    const readAmt = () => (amount = Number($('#bamt', sheet).value.replace(/\D/g, '')) || 0);
    const readSub = () => { if (fresh) sub = ($('#bsubnew', sheet)?.value || '').trim(); };
    $('[data-close]', sheet).onclick = () => sheet.close();
    $('#bcat', sheet).onchange = (e) => { readAmt(); cat = e.target.value; sub = ''; fresh = false; draw(); };
    $('#bsub', sheet).onchange = (e) => { readAmt(); fresh = e.target.value === '__new'; sub = fresh ? '' : e.target.value; draw(); if (fresh) $('#bsubnew', sheet).focus(); };
    $('#bamt', sheet).oninput = (e) => { const d = e.target.value.replace(/\D/g, ''); e.target.value = d ? num(Number(d)) : ''; };
    $('#bsug', sheet)?.addEventListener('click', () => { amount = sug; $('#bamt', sheet).value = num(sug); });
    $('#bdel', sheet)?.addEventListener('click', async () => {
      delete state.mbudgets[ym][key];
      await saveBudgets(); sheet.close(); toast(tr('Anggaran dihapus')); render();
    });
    $('#bf', sheet).onsubmit = async (e) => {
      e.preventDefault();
      readAmt(); readSub();
      if (fresh && !sub) return void ($('#berr', sheet).textContent = tr('Nama sub kategori wajib diisi.'));
      if (!amount) return void ($('#berr', sheet).textContent = tr('Jumlah harus lebih dari 0.'));
      const nk = sub ? `${cat}::${sub}` : cat;
      if (nk !== key && monthBudget(ym)[nk] != null) return void ($('#berr', sheet).textContent = tr('Sub kategori ini sudah punya anggaran bulan ini.'));
      if (fresh && sub) { addSub(cat, sub); await saveCats(); }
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

// all sub categories at once (manual monthly setup)
export function openBudgetBulk(ym) {
  const sheet = $('#sheet');
  const cur = monthBudget(ym);
  const groups = budgetGroups(ym);
  const rowsOf = (g) => [...new Set([...groupSubs(g), ...Object.keys(cur).filter((k) => k.startsWith(g + '::')).map((k) => k.split('::')[1])])];
  const field = (g, s) => {
    const k = `${g}::${s}`;
    const sug = avgSpend(g, s, ym);
    return `<label class="brow"><span class="nm">${esc(s)}${sug ? `<small>${tr('rata-rata {x}', { x: money(sug, { force: true }) })}</small>` : ''}</span>
      <input data-k="${esc(k)}" data-sug="${sug}" inputmode="numeric" placeholder="0" value="${cur[k] ? num(cur[k]) : ''}" autocomplete="off"></label>`;
  };
  sheet.innerHTML = `<form class="sheet-in" id="bbf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Anggaran {m}', { m: monthName(ym) })}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="muted small">${tr('Isi batas per sub kategori. Kosongkan yang tidak perlu dianggarkan.')}</p>
    <button type="button" class="btn soft" id="bfill">${ic('spark')}${tr('Isi yang kosong dengan rata-rata 3 bulan')}</button>
    ${groups.map((g) => `<details class="bulk-g" ${isSavingGroup(g) ? '' : 'open'}><summary><b>${esc(tr(g))}</b><span class="muted small" data-gt="${esc(g)}"></span></summary>
      <div class="bulk-rows">${rowsOf(g).map((s) => field(g, s)).join('') || `<p class="muted small">${tr('Belum ada sub kategori.')}</p>`}</div>
      <div class="row newsub"><input class="input" data-newsub="${esc(g)}" placeholder="${tr('Sub kategori baru')}" autocomplete="off"><input class="input" data-newamt="${esc(g)}" inputmode="numeric" placeholder="Rp 0" autocomplete="off"></div></details>`).join('')}
    <p class="error" id="bberr"></p>
    <button class="btn primary block" type="submit">${tr('Simpan anggaran')}</button></form>`;
  const fmt = (el) => { const d = el.value.replace(/\D/g, ''); el.value = d ? num(Number(d)) : ''; };
  const totals = () => groups.forEach((g) => {
    const t = $$(`input[data-k^="${CSS.escape(g)}::"]`, sheet).reduce((a, el) => a + (Number(el.value.replace(/\D/g, '')) || 0), 0) + (Number($(`[data-newamt="${CSS.escape(g)}"]`, sheet)?.value.replace(/\D/g, '')) || 0);
    $(`[data-gt="${CSS.escape(g)}"]`, sheet).textContent = t ? money(t, { force: true }) : '';
  });
  $$('input[inputmode="numeric"]', sheet).forEach((el) => el.addEventListener('input', () => { fmt(el); totals(); }));
  totals();
  $('[data-close]', sheet).onclick = () => sheet.close();
  $('#bfill', sheet).onclick = () => { $$('input[data-k]', sheet).forEach((el) => { if (!el.value && Number(el.dataset.sug)) el.value = num(Number(el.dataset.sug)); }); totals(); };
  $('#bbf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const next = {};
    // keep group-level budgets (no sub) that are not shown as rows
    for (const [k, v] of Object.entries(cur)) if (!k.includes('::')) next[k] = v;
    $$('input[data-k]', sheet).forEach((el) => { const v = Number(el.value.replace(/\D/g, '')) || 0; if (v) next[el.dataset.k] = v; });
    for (const g of groups) {
      const name = $(`[data-newsub="${CSS.escape(g)}"]`, sheet).value.trim();
      const v = Number($(`[data-newamt="${CSS.escape(g)}"]`, sheet).value.replace(/\D/g, '')) || 0;
      if (name && v) { next[`${g}::${name}`] = v; addSub(g, name); }
      else if (name && !v) return void ($('#bberr', sheet).textContent = tr('Isi jumlah untuk sub kategori baru "{x}".', { x: name }));
    }
    if (!Object.keys(next).length) return void ($('#bberr', sheet).textContent = tr('Isi minimal satu anggaran.'));
    state.mbudgets[ym] = next;
    await saveCats();
    await saveBudgets(); sheet.close(); toast(tr('Anggaran {m} disimpan', { m: monthName(ym) })); render();
    if (ym === today().slice(0, 7)) checkBudgets(ym);
  };
  sheet.showModal();
}
