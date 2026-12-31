import { demo } from '../config/demo.js';
// Category catalog shared by transactions and budgets, Kelola kategori page.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr, lang } from '../core/i18n.js';
import { main } from '../app.js';
import { colorOf, initials, money, avText } from '../core/format.js';
import { TYPES } from '../core/model.js';
import { isAdjustment, saveSettings, sortItems, state, sum } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { groupSummary, monthBudget, statusClass } from './budget-model.js';
import { saveBudgets } from '../pages/budgets.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

const copy = (id,en) => lang === "en" ? en : id;

// ---------- category catalog (shared by transactions and budgets) ----------
// state.cats = [{ name, type: 'expense' | 'transfer' | 'income', hidden, subs: [{ name, hidden }] }]
export const DEFAULT_GROUPS = [['Kebutuhan', 'expense'], ['Keinginan', 'expense'], ['Tabungan', 'transfer'], ['Pemasukan', 'income']];
export const SYSTEM_CATS = new Set(['Penyesuaian Saldo', 'Utang & Piutang', 'Saldo Awal']);
export const GROUP_DESC = { Kebutuhan: 'Kebutuhan pokok: makan, tagihan, transportasi', Keinginan: 'Gaya hidup: hiburan, makan di luar, belanja', Tabungan: 'Target menabung bulan ini', Pemasukan: 'Gaji, bonus, hasil usaha' };
export const TYPE_LABEL = { expense: 'Pengeluaran', transfer: 'Tabungan / transfer', income: 'Pemasukan' };
export const catOf = (name) => state.cats.find((g) => g.name === name);
export const saveCats = async () => { await db.setKV('cats', state.cats); cloud.saveMeta(); };
// add any category / sub category seen in transactions or budgets that the catalog does not know yet
export function ensureCats() {
  let changed = false;
  const add = (name, type) => {
    let g = catOf(name);
    if (!g) { g = { name, type, hidden: false, subs: [] }; state.cats.push(g); changed = true; }
    return g;
  };
  if (!state.cats.length) DEFAULT_GROUPS.forEach(([n, t]) => add(n, t));
  const counts = new Map();
  for (const t of state.items) {
    if (!t.category || SYSTEM_CATS.has(t.category)) continue;
    const k = `${t.type}\u0000${t.category}\u0000${t.subcategory || ''}`;
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  for (const [k] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    const [type, cat, sub] = k.split('\u0000');
    const g = add(cat, type);
    if (sub && !g.subs.some((s) => s.name === sub)) { g.subs.push({ name: sub, hidden: false }); changed = true; }
  }
  for (const [cat, subs] of Object.entries(state.budgetSubs || {})) {
    const g = add(cat, groupTypeGuess(cat));
    for (const sub of subs) if (!g.subs.some((s) => s.name === sub)) { g.subs.push({ name: sub, hidden: false }); changed = true; }
  }
  if (changed) db.setKV('cats', state.cats);
  return changed;
}
export const groupTypeGuess = (name) => DEFAULT_GROUPS.find(([n]) => n === name)?.[1] || 'expense';
export const catGroups = (type, all = false) => state.cats.filter((g) => (!type || g.type === type) && (all || !g.hidden));
export const catSubs = (name, all = false) => (catOf(name)?.subs || []).filter((s) => all || !s.hidden).map((s) => s.name);
export const txCount = (cat, sub) => state.items.filter((t) => t.category === cat && (sub == null || t.subcategory === sub)).length;

// rewrite transactions + budget keys when categories are renamed, moved or merged
export async function retagTx(match, change) {
  const list = state.items.filter(match);
  list.forEach(change);
  if (list.length) { await db.putMany(list); cloud.putMany(list); }
  return list.length;
}
export function retagBudgets(fn) {
  for (const [ym, caps] of Object.entries(state.budgetCaps)) {
    const next = Object.create(null);
    for (const [group, cap] of Object.entries(caps)) {
      const target = fn(group, '')?.[0];
      if (target) next[target] = (next[target] || 0) + cap;
    }
    state.budgetCaps[ym] = next;
  }
  for (const ym of Object.keys(state.mbudgets)) {
    const next = {};
    for (const [k, v] of Object.entries(state.mbudgets[ym])) {
      const [c, s] = k.split('::');
      const r = fn(c, s || '');
      if (!r) continue;
      const nk = r[1] ? `${r[0]}::${r[1]}` : r[0];
      next[nk] = (next[nk] || 0) + v;
    }
    state.mbudgets[ym] = next;
  }
}
// move (or merge) one sub category into another group, with its transactions and budgets
export async function moveSub(fromName, subName, toName) {
  const from = catOf(fromName), to = catOf(toName);
  if (!from || !to || from === to) return 0;
  const s = from.subs.find((x) => x.name === subName);
  const n = await retagTx((t) => t.category === fromName && t.subcategory === subName, (t) => { t.category = toName; });
  retagBudgets((c, x) => (c === fromName && x === subName ? [toName, subName] : [c, x]));
  from.subs = from.subs.filter((x) => x.name !== subName);
  if (!to.subs.some((x) => x.name === subName)) to.subs.push({ name: subName, hidden: !!s?.hidden });
  const bs = state.budgetSubs || {};
  if (bs[fromName]?.includes(subName)) {
    bs[fromName] = bs[fromName].filter((x) => x !== subName);
    bs[toName] = [...new Set([...(bs[toName] || []), subName])];
    db.setKV('budgetSubs', bs);
  }
  return n;
}

// Needs vs wants: obligations (sadaqah, zakat, family support, bills, school, health, work tools)
// recorded under a "wants" group are suggested for "Kebutuhan".
const ICON_CHOICES = ['🛒', '🍜', '☕', '⚡', '💧', '🌐', '📱', '🚗', '⛽', '🩺', '🍼', '🧺', '🎓', '🧾', '🤲', '🕌', '🤝', '👕', '💻', '💞', '👛', '🎉', '🏊', '👗', '🛋️', '🏠', '🧳', '💳', '☂️', '🎁', '💰', '📈', '🔄', '💼', '🐷', '🛡️', '⭐', '🐐', '🌾', '📜', '🧠', '🐱', '✂️', '🏋️', '📦'];
export const NEEDS_RX = /sedekah|zakat|infa[qk]|wakaf|sosial|santunan|nafkah|langganan|claude|listrik|internet|pulsa|paket data|sekolah|pendidikan|spp|kesehatan|obat|dokter|bpjs|cicilan|asuransi|transport|bensin|sewa|kontrakan|gas|galon|laundry/i;
export const needsGroup = () => catGroups('expense', true).find((g) => /^(kebutuhan|needs?)$/i.test(g.name));
export function needsSuggestions() {
  const needs = needsGroup();
  if (!needs) return [];
  const skip = new Set(state.settings.catSuggestSkip || []);
  return catGroups('expense', true).filter((g) => g !== needs && !SYSTEM_CATS.has(g.name))
    .flatMap((g) => g.subs.filter((s) => NEEDS_RX.test(s.name) && !skip.has(`${g.name}::${s.name}`)).map((s) => ({ g: g.name, sub: s.name, n: txCount(g.name, s.name) })));
}
function suggestCard() {
  const list = needsSuggestions();
  if (!list.length) return '';
  const needs = needsGroup().name;
  return `<section class="card cat-suggest">
    <div class="cs-head"><span class="mi">${ic('spark')}</span><div><h3>${tr('Rapikan kebutuhan & keinginan')}</h3>
      <small>${tr('Sub kategori ini berupa kewajiban atau kebutuhan rutin, tapi tercatat di Keinginan. Pilih yang mau dipindah ke {x}.', { x: tr(needs) })}</small></div></div>
    <div class="cs-list">${list.map((x, i) => `<label class="cs-row"><input type="checkbox" data-cs="${i}" checked><span class="av" style="background:${colorOf(x.sub)}22;color:${colorOf(x.sub)}">${avText(x.sub)}</span>
      <span class="cs-txt"><b>${esc(demo?tr(x.sub):x.sub)}</b><small>${esc(tr(x.g))} → ${esc(tr(needs))} · ${tr('{n} transaksi', { n: x.n })}${catOf(needs).subs.some((s) => s.name === x.sub) ? ' · ' + tr('digabung') : ''}</small></span></label>`).join('')}</div>
    <p class="small muted">${tr('Transaksi lama dan anggarannya ikut pindah. Bisa dipindah balik kapan saja lewat sub kategorinya.')}</p>
    <div class="actions"><button type="button" class="btn ghost" id="cs-skip">${tr('Abaikan')}</button><button type="button" class="btn primary" id="cs-go">${tr('Pindahkan ke {x}', { x: tr(needs) })}</button></div>
  </section>`;
}
function bindSuggest(page) {
  const list = needsSuggestions();
  const picked = () => $$('[data-cs]', page).filter((c) => c.checked).map((c) => list[c.dataset.cs]);
  $('#cs-go', page)?.addEventListener('click', async () => {
    const sel = picked();
    if (!sel.length) return toast(tr('Pilih minimal satu sub kategori.'));
    const to = needsGroup().name;
    if (!confirm(copy('Pindahkan kategori terpilih beserta transaksi lama dan anggarannya?','Move the selected categories along with their past transactions and budgets?'))) return;
    let n = 0;
    for (const x of sel) n += await moveSub(x.g, x.sub, to);
    // the unticked ones stay where they are and are not suggested again
    const left = list.filter((x) => !sel.includes(x)).map((x) => `${x.g}::${x.sub}`);
    if (left.length) { state.settings.catSuggestSkip = [...new Set([...(state.settings.catSuggestSkip || []), ...left])]; await saveSettings(); }
    afterCatChange(tr('{s} sub kategori dipindah ke {x} ({n} transaksi)', { s: sel.length, x: tr(to), n }));
  });
  $('#cs-skip', page)?.addEventListener('click', async () => {
    state.settings.catSuggestSkip = [...new Set([...(state.settings.catSuggestSkip || []), ...list.map((x) => `${x.g}::${x.sub}`)])];
    await saveSettings(); render();
  });
}
export async function afterCatChange(msg) {
  await Promise.all([saveCats(), saveBudgets()]);
  sortItems();
  if (msg) toast(msg);
  render();
}

export function renderCategories(page) {
  state.catTab ||= 'expense';
  const tab = state.catTab;
  const groups = catGroups(tab, true);
  const subRow = (g, s) => {
    const n = txCount(g.name, s.name);
    const dup = state.cats.filter((o) => o !== g && o.type === g.type && o.subs.some((x) => x.name === s.name)).map((o) => tr(o.name));
    const hint = dup.length ? ` · <span class="warnc">${tr('juga ada di {x}, ketuk untuk pindah/gabung', { x: dup.join(', ') })}</span>` : '';
    return `<div class="sub-row ${s.hidden ? 'is-hidden' : ''}">
      <button class="sr-main" data-sub="${esc(s.name)}" data-g="${esc(g.name)}"><span class="av" style="background:${colorOf(s.name)}22;color:${colorOf(s.name)}">${avText(s.name)}</span><span class="sr-txt"><span class="nm">${esc(demo ? tr(s.name) : s.name)}</span><small>${tr('{n} transaksi', { n })}${hint}</small></span></button>
      <button class="icon-btn flat sm" data-hidesub="${esc(s.name)}" data-g="${esc(g.name)}" aria-label="${tr(s.hidden ? 'Tampilkan' : 'Sembunyikan')}">${ic(s.hidden ? 'eyeoff' : 'eye')}</button></div>`;
  };
  page.innerHTML = `
    <section class="card category-toolbar" aria-label="${copy('Penyaring kategori','Category filters')}">
    <div class="seg type" id="ctab">${['expense', 'transfer', 'income'].map((x) => `<button type="button" data-v="${x}" aria-pressed="${tab === x}">${tr(x === 'transfer' ? 'Tabungan' : TYPES[x])}</button>`).join('')}</div>
    <details class="p1-help"><summary>${copy('Cara kerja kategori','How categories work')}</summary><p class="muted small">${tr('Kategori di sini dipakai di Tambah transaksi, Transaksi, dan Anggaran. Yang disembunyikan tidak muncul di pilihan, tapi transaksi lamanya tetap ada.')}</p></details>
    <div class="quick-actions category-tools">
      <input type="search" id="category-search" placeholder="${tr('Cari kategori')}" aria-label="${tr('Cari kategori')}">
      <label><input type="checkbox" id="hidden-only"> ${copy('Hanya disembunyikan','Hidden only')}</label>
    </div>
    </section>
    ${tab === 'expense' && needsSuggestions().length ? `<details class="p1-category-suggestions"><summary>${ic('spark')} ${tr('Rapikan kebutuhan & keinginan')} · ${needsSuggestions().length} ${ic('chev')}</summary>${suggestCard()}</details>` : ''}
    <h2 class="section-title category-list-label">${copy('Daftar kategori','Category list')} <small id="category-result-count">${groups.length}</small></h2>
    <p id="cat-search-empty" class="card empty" role="status" hidden>${copy('Tidak ada hasil. Coba pencarian atau penyaring lain.','No results. Try another search or filter.')}</p>
    ${groups.map((g) => `<section class="card cgroup ${g.hidden ? 'is-hidden' : ''}">
      <div class="cg-head"><div class="gt"><h2>${esc(tr(g.name))}${g.hidden ? ` <span class="tag small">${tr('Disembunyikan')}</span>` : ''}</h2><small>${tr('{n} sub kategori · {t} transaksi', { n: g.subs.length, t: txCount(g.name) })}</small></div>
        <button class="icon-btn flat" data-group="${esc(g.name)}" aria-label="${tr('Ubah kategori')}">${ic('settings')}</button></div>
      <div class="sub-list">${g.subs.map((s) => subRow(g, s)).join('') || `<p class="muted small">${tr('Belum ada sub kategori.')}</p>`}</div>
      <button class="btn ghost block" data-addsubc="${esc(g.name)}">${ic('plus')}${tr('Tambah sub kategori')}</button></section>`).join('') || `<p class="muted small">${tr('Belum ada kategori.')}</p>`}
    <button class="btn primary block" id="addgroup">${ic('plus')}${tr('Tambah kategori')}</button>`;
  const search = $('#category-search', page);
  const hiddenOnly = $('#hidden-only', page);
  function filterCategories() {
    const term = search.value.trim().toLowerCase();
    for (const group of $$('.cgroup', page)) {
      const match = $('h2', group).textContent.toLowerCase().includes(term);
      const visible = !hiddenOnly.checked || group.classList.contains('is-hidden');
      let hasSub = false;
      for (const row of $$('.sub-row', group)) {
        row.hidden = !(visible || row.classList.contains('is-hidden')) ||
          !(match || row.textContent.toLowerCase().includes(term));
        if (!row.hidden) hasSub = true;
      }
      group.hidden = !hasSub && !(match && visible);
    }
    $('#category-result-count',page).textContent = String($$('.cgroup',page).filter(group=>!group.hidden).length);
    $('#cat-search-empty', page).hidden = !(term || hiddenOnly.checked) || $$('.cgroup', page).some(group => !group.hidden);
  }
  search.oninput = filterCategories;
  hiddenOnly.onchange = filterCategories;
  $$('#ctab button', page).forEach((b) => b.onclick = () => { state.catTab = b.dataset.v; render(); });
  $$('[data-hidesub]', page).forEach((b) => b.onclick = async () => {
    const s = catOf(b.dataset.g).subs.find((x) => x.name === b.dataset.hidesub);
    s.hidden = !s.hidden; await saveCats(); render();
  });
  $$('[data-sub]', page).forEach((b) => b.onclick = () => openSubSheet(b.dataset.g, b.dataset.sub));
  $$('[data-addsubc]', page).forEach((b) => b.onclick = () => openSubSheet(b.dataset.addsubc, null));
  $$('[data-group]', page).forEach((b) => b.onclick = () => openGroupSheet(b.dataset.group));
  $('#addgroup', page).onclick = () => openGroupSheet(null, tab);
  bindSuggest(page);
}

export function openGroupSheet(name, type = 'expense') {
  const sheet = $('#sheet');
  const g = name ? catOf(name) : null;
  const used = g ? txCount(g.name) : 0;
  const others = g ? catGroups(g.type, true).filter((x) => x !== g) : [];
  sheet.innerHTML = `<form class="sheet-in" id="gf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr(g ? 'Ubah kategori' : 'Tambah kategori')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <label class="field"><span>${tr('Nama kategori')}</span><input id="gname" value="${esc(g?.name || '')}" placeholder="${tr('mis. Investasi, Sosial')}" autocomplete="off"></label>
    <label class="field"><span>${tr('Jenis')}</span><select id="gtype" ${g ? 'disabled' : ''}>${['expense', 'transfer', 'income'].map((x) => `<option value="${x}" ${(g?.type || type) === x ? 'selected' : ''}>${tr(TYPE_LABEL[x])}</option>`).join('')}</select></label>
    ${g ? `<label class="item-line"><span>${tr('Sembunyikan kategori ini')}<small>${tr('Tidak muncul di pilihan transaksi dan anggaran')}</small></span><span class="switch"><input type="checkbox" id="ghide" ${g.hidden ? 'checked' : ''}><i></i></span></label>` : ''}
    ${g ? `<details class="danger-zone"><summary>${ic('trash')}${tr('Hapus kategori')}</summary>
      <p class="category-risk-note small">${copy('Penghapusan dapat mengubah transaksi lama dan anggaran. Transaksi tidak ikut dihapus.','Deletion can change past transactions and budgets. Transactions are not deleted.')}</p>
      ${used ? `<p class="small muted">${tr('{n} transaksi memakai kategori ini. Pindahkan dulu ke kategori lain:', { n: used })}</p>
        <select id="gmove" class="input">${others.map((o) => `<option value="${esc(o.name)}">${esc(tr(o.name))}</option>`).join('')}</select>` : ''}
      <button type="button" class="btn danger block" id="gdel" ${used && !others.length ? 'disabled' : ''}>${ic('trash')}${tr(used ? 'Pindahkan & hapus' : 'Hapus')}</button></details>` : ''}
    <p class="error" id="gerr" role="alert"></p>
    <button class="btn primary block" type="submit">${tr('Simpan')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  $('#gf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const nm = $('#gname', sheet).value.trim();
    if (!nm) return void ($('#gerr', sheet).textContent = tr('Nama wajib diisi.'));
    if (catOf(nm) && catOf(nm) !== g) return void ($('#gerr', sheet).textContent = tr('Kategori ini sudah ada.'));
    if (!g) {
      state.cats.push({ name: nm, type: $('#gtype', sheet).value, hidden: false, subs: [] });
      sheet.close(); return afterCatChange(tr('Kategori ditambahkan'));
    }
    if (nm !== g.name && used && !confirm(copy('Ubah nama kategori pada transaksi lama dan anggaran terkait?','Rename this category in past transactions and associated budgets?'))) return;
    g.hidden = $('#ghide', sheet).checked;
    if (nm !== g.name) {
      const old = g.name;
      await retagTx((t) => t.category === old, (t) => { t.category = nm; });
      retagBudgets((c, s) => [c === old ? nm : c, s]);
      if (state.budgetSubs[old]) { state.budgetSubs[nm] = state.budgetSubs[old]; delete state.budgetSubs[old]; }
      g.name = nm;
    }
    sheet.close(); afterCatChange(tr('Kategori disimpan'));
  };
  $('#gdel', sheet)?.addEventListener('click', async () => {
    const to = $('#gmove', sheet)?.value;
    if (!confirm(tr(used ? 'Pindahkan {n} transaksi ke {x} lalu hapus kategori {y}?' : 'Hapus kategori {y}?', { n: used, x: tr(to || ''), y: tr(g.name) }))) return;
    if (used && to) {
      const tg = catOf(to);
      await retagTx((t) => t.category === g.name, (t) => { t.category = to; });
      for (const s of g.subs) if (!tg.subs.some((x) => x.name === s.name)) tg.subs.push(s);
    }
    retagBudgets((c, s) => (c === g.name ? (to ? [to, s] : null) : [c, s]));
    delete state.budgetSubs[g.name];
    state.cats = state.cats.filter((x) => x !== g);
    sheet.close(); afterCatChange(tr('Kategori dihapus'));
  });
  sheet.showModal();
  if (!g) $('#gname', sheet).focus();
}

export function openSubSheet(groupName, subName) {
  const sheet = $('#sheet');
  const g = catOf(groupName);
  const s = subName ? g.subs.find((x) => x.name === subName) : null;
  const used = s ? txCount(g.name, s.name) : 0;
  const sameType = catGroups(g.type, true);
  sheet.innerHTML = `<form class="sheet-in" id="sf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr(s ? 'Ubah sub kategori' : 'Tambah sub kategori')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <div class="row">
      <label class="field"><span>${tr('Kategori')}</span><select id="sgroup">${sameType.map((x) => `<option value="${esc(x.name)}" ${x === g ? 'selected' : ''}>${esc(tr(x.name))}</option>`).join('')}</select></label>
      <label class="field"><span>${tr('Nama sub kategori')}</span><input id="sname" value="${esc(s?.name || '')}" placeholder="${tr('mis. Listrik')}" autocomplete="off"></label>
    </div>
    <div class="field"><span>${tr('Ikon')}</span><div class="icon-pick" id="sicon">
      <button type="button" class="auto" data-ico="" aria-pressed="${!s?.icon}" title="${tr('Otomatis dari nama')}">${tr('Auto')}</button>
      ${ICON_CHOICES.map((e) => `<button type="button" data-ico="${e}" aria-pressed="${s?.icon === e}">${e}</button>`).join('')}</div></div>
    ${s && used ? `<p class="small muted">${tr('Mengganti nama atau memindah kategori juga mengubah {n} transaksi lama dan anggarannya.', { n: used })}</p>` : ''}
    ${s ? `<label class="item-line"><span>${tr('Sembunyikan sub kategori ini')}<small>${tr('Tidak muncul di pilihan transaksi dan anggaran')}</small></span><span class="switch"><input type="checkbox" id="shidden" ${s.hidden ? 'checked' : ''}><i></i></span></label>
    <details class="danger-zone"><summary>${ic('trash')}${tr('Hapus sub kategori')}</summary>
      <p class="category-risk-note small">${copy('Transaksi lama tetap ada. Anggaran sub kategori dapat berubah atau terhapus jika tidak dipindah.','Past transactions remain. Subcategory budgets may change or be removed if not moved.')}</p>
      ${used ? `<p class="small muted">${tr('{n} transaksi memakai sub kategori ini. Pindahkan ke:', { n: used })}</p>
        <select id="smove" class="input"><option value="">${tr('— Tanpa sub kategori —')}</option>${g.subs.filter((x) => x !== s).map((x) => `<option value="${esc(x.name)}">${esc(x.name)}</option>`).join('')}</select>` : ''}
      <button type="button" class="btn danger block" id="sdel">${ic('trash')}${tr(used ? 'Pindahkan & hapus' : 'Hapus')}</button></details>` : ''}
    <p class="error" id="serr" role="alert"></p>
    <button class="btn primary block" type="submit">${tr('Simpan')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  let icon = s?.icon || '';
  $$('#sicon button', sheet).forEach((b) => b.onclick = () => { icon = b.dataset.ico; $$('#sicon button', sheet).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
  $('#sf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const nm = $('#sname', sheet).value.trim();
    const tg = catOf($('#sgroup', sheet).value);
    if (!nm) return void ($('#serr', sheet).textContent = tr('Nama wajib diisi.'));
    const clash = tg.subs.find((x) => x.name === nm && x !== s);
    if (!s) {
      if (clash) return void ($('#serr', sheet).textContent = tr('Sub kategori ini sudah ada.'));
      tg.subs.push({ name: nm, hidden: false, ...(icon ? { icon } : {}) });
      sheet.close(); return afterCatChange(tr('Sub kategori ditambahkan'));
    }
    const hidden = $('#shidden', sheet).checked;
    if (tg !== g || nm !== s.name) {
      if (used && !confirm(copy('Ubah atau pindahkan sub kategori pada transaksi lama dan anggaran terkait?','Change or move this subcategory in past transactions and associated budgets?'))) return;
      const [oc, os] = [g.name, s.name];
      const n = await retagTx((t) => t.category === oc && t.subcategory === os, (t) => { t.category = tg.name; t.subcategory = nm; });
      retagBudgets((c, x) => (c === oc && x === os ? [tg.name, nm] : [c, x]));
      g.subs = g.subs.filter((x) => x !== s);
      if (clash) { clash.hidden = hidden; if (icon) clash.icon = icon; } else tg.subs.push({ name: nm, hidden, ...(icon ? { icon } : {}) });
      sheet.close(); return afterCatChange(clash ? tr('Digabung dengan {x} ({n} transaksi)', { x: nm, n }) : tr('Sub kategori disimpan'));
    }
    s.hidden = hidden;
    if (icon) s.icon = icon; else delete s.icon;
    sheet.close(); afterCatChange(tr('Sub kategori disimpan'));
  };
  $('#sdel', sheet)?.addEventListener('click', async () => {
    const to = $('#smove', sheet)?.value || '';
    if (!confirm(tr('Hapus sub kategori {x}?', { x: s.name }))) return;
    if (used) await retagTx((t) => t.category === g.name && t.subcategory === s.name, (t) => { t.subcategory = to; });
    retagBudgets((c, x) => (c === g.name && x === s.name ? (to ? [c, to] : null) : [c, x]));
    g.subs = g.subs.filter((x) => x !== s);
    if (state.budgetSubs[g.name]) state.budgetSubs[g.name] = state.budgetSubs[g.name].filter((x) => x !== s.name);
    sheet.close(); afterCatChange(tr('Sub kategori dihapus'));
  });
  sheet.showModal();
  if (!s) $('#sname', sheet).focus();
}

// transactions grouped the same way as budgets: category -> sub categories.
// With a month selected the budget numbers come from groupSummary(), the same function the Anggaran page uses,
// and the rows are in the same order: budgeted sub categories first, then "Belum ada anggaran".
export function txGroupView(list) {
  const f = state.filter;
  const ym = f.month || '';
  const plain = ym && !f.q && !f.wallet && !f.sub && !f.from && !f.to;
  const bud = ym ? monthBudget(ym) : {};
  const order = ['expense', 'transfer', 'income'];
  const byCat = new Map();
  for (const t of list) {
    if (isAdjustment(t) || t.category === 'Saldo Awal') continue;
    const key = t.category || tr(t.type === 'transfer' ? 'Pindah antar dompet' : 'Tanpa kategori');
    if (!byCat.has(key)) byCat.set(key, { name: key, type: catOf(key)?.type || t.type, items: [] });
    byCat.get(key).items.push(t);
  }
  // groups with a budget this month show up even without transactions, like on the budget page
  if (plain && (!f.type || f.type === 'expense' || f.type === 'transfer')) {
    for (const k of Object.keys(bud)) {
      const c = k.split('::')[0];
      if (!byCat.has(c) && (!f.cat || f.cat === c)) byCat.set(c, { name: c, type: catOf(c)?.type || 'expense', items: [] });
    }
  }
  const known = state.cats.map((g) => g.name);
  const groups = [...byCat.values()].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || (known.indexOf(a.name) + 1 || 999) - (known.indexOf(b.name) + 1 || 999));
  if (!groups.length) return `<p class="muted small">${tr('Tidak ada transaksi berkategori di daftar ini.')}</p>`;
  return groups.map((g) => {
    const total = sum(g.items);
    const gs = ym && g.type !== 'income' ? groupSummary(ym, g.name) : null;
    const hasBud = gs && gs.amount > 0;
    const cls = g.type === 'income' ? 'pos' : g.type === 'transfer' ? 'transfer' : 'neg';
    const icon = g.type === 'income' ? 'down' : g.type === 'transfer' ? (catOf(g.name) ? 'piggy' : 'swap') : g.name === 'Keinginan' ? 'heart' : 'home';
    const subs = new Map();
    for (const t of g.items) { const k = t.subcategory || ''; subs.set(k, (subs.get(k) || []).concat(t)); }
    if (plain && hasBud) for (const b of gs.list) if (b.sub && !subs.has(b.sub)) subs.set(b.sub, []);
    const entries = [...subs.entries()].map(([s, items]) => {
      const b = s ? bud[`${g.name}::${s}`] : 0;
      const v = sum(items);
      return { s, items, v, b, pct: b ? v / b : 0 };
    }).sort((a, b) => (!!b.b - !!a.b) || (a.b ? b.pct - a.pct : b.v - a.v));
    const rows = entries.map(({ s, items, v, b, pct }) => {
      const pcls = statusClass(pct, g.type === 'transfer');
      const c = colorOf(s || g.name);
      const meta = b
        ? `<span>${tr('{n} transaksi', { n: items.length })}</span><span class="${pcls === 'over' ? 'neg' : ''}">${v > b && g.type !== 'transfer' ? tr('Lewat {x}', { x: money(v - b) }) : tr('{p}% dari {x}', { p: Math.round(pct * 100), x: money(b) })}</span>`
        : `<span>${tr('{n} transaksi', { n: items.length })}</span><span>${ym && g.type !== 'income' ? tr('Belum ada anggaran') : Math.round((v / Math.max(1, total)) * 100) + '%'}</span>`;
      return `<button class="cat-row ${b || !ym || g.type === 'income' ? '' : 'unb'}" data-gcat="${esc(g.name)}" data-gsub="${esc(s)}"><span class="av" style="background:${c}22;color:${c}">${avText(s || g.name)}</span>
        <span class="main"><span class="top"><span class="nm">${esc(s ? (demo?tr(s):s) : tr('Tanpa sub kategori'))}</span><b class="${b ? cls : ''}">${money(v)}</b></span>
        ${b ? `<span class="progress ${pcls}" style="display:block"><i style="width:${Math.min(100, pct * 100)}%"></i></span>` : ''}
        <span class="meta">${meta}</span></span></button>`;
    }).join('');
    return `<details class="card txg" data-g="${esc(g.name)}" ${state.txOpen[g.name] ? 'open' : ''}><summary><div class="bg-head"><span class="gi g-${esc(g.name.toLowerCase())}">${ic(icon)}</span>
      <div class="gt"><h2>${esc(tr(g.name))}</h2><small>${tr('{n} transaksi', { n: g.items.length })}</small></div>
      <div class="gv"><b class="${cls}">${money(total)}</b>${hasBud ? `<small class="${gs.cls === 'over' ? 'neg' : ''}">${tr('{p}% dari anggaran', { p: Math.round(gs.pct * 100) })}</small>` : ''}</div><span class="chev">${ic('chev')}</span></div>
      ${hasBud ? `<span class="progress ${gs.cls}" style="display:block"><i style="width:${Math.min(100, gs.pct * 100)}%"></i></span>` : ''}</summary>
      <div class="bg-rows">${rows || `<p class="muted small" style="padding:0 6px">${tr('Belum ada transaksi bulan ini.')}</p>`}</div>
      ${ym && g.type !== 'income' && catOf(g.name) ? `<a class="link small txg-bud" href="#budgets" data-bmonth="${ym}">${ic('target')}${tr(hasBud ? 'Lihat anggaran {x}' : 'Atur anggaran {x}', { x: tr(g.name) })}</a>` : ''}</details>`;
  }).join('');
}
