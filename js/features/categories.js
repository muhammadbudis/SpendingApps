// Category catalog shared by transactions and budgets, Kelola kategori page.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr } from '../core/i18n.js';
import { main } from '../app.js';
import { colorOf, initials, money } from '../core/format.js';
import { TYPES } from '../core/model.js';
import { isAdjustment, sortItems, state, sum } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { monthBudget } from './budget-model.js';
import { saveBudgets } from '../pages/budgets.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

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
    return `<div class="sub-row ${s.hidden ? 'is-hidden' : ''}"><button class="sr-main" data-sub="${esc(s.name)}" data-g="${esc(g.name)}"><span class="nm">${esc(s.name)}</span><small>${tr('{n} transaksi', { n })}${(() => { const dup = state.cats.filter((o) => o !== g && o.subs.some((x) => x.name === s.name)).map((o) => tr(o.name)); return dup.length ? ` · <span class="warnc">${tr('juga ada di {x}, ketuk untuk pindah/gabung', { x: dup.join(', ') })}</span>` : ''; })()}</small></button>
      <button class="icon-btn flat sm" data-hidesub="${esc(s.name)}" data-g="${esc(g.name)}" aria-label="${tr(s.hidden ? 'Tampilkan' : 'Sembunyikan')}">${ic(s.hidden ? 'eyeoff' : 'eye')}</button></div>`;
  };
  page.innerHTML = `
    <div class="seg type" id="ctab">${['expense', 'transfer', 'income'].map((x) => `<button type="button" data-v="${x}" aria-pressed="${tab === x}">${tr(x === 'transfer' ? 'Tabungan' : TYPES[x])}</button>`).join('')}</div>
    <p class="muted small">${tr('Kategori di sini dipakai di Tambah transaksi, Transaksi, dan Anggaran. Yang disembunyikan tidak muncul di pilihan, tapi transaksi lamanya tetap ada.')}</p>
    ${groups.map((g) => `<section class="card cgroup ${g.hidden ? 'is-hidden' : ''}">
      <div class="cg-head"><div class="gt"><h2>${esc(tr(g.name))}${g.hidden ? ` <span class="tag small">${tr('Disembunyikan')}</span>` : ''}</h2><small>${tr('{n} sub kategori · {t} transaksi', { n: g.subs.length, t: txCount(g.name) })}</small></div>
        <button class="icon-btn flat" data-group="${esc(g.name)}" aria-label="${tr('Ubah kategori')}">${ic('settings')}</button></div>
      <div class="sub-list">${g.subs.map((s) => subRow(g, s)).join('') || `<p class="muted small">${tr('Belum ada sub kategori.')}</p>`}</div>
      <button class="btn ghost block" data-addsubc="${esc(g.name)}">${ic('plus')}${tr('Tambah sub kategori')}</button></section>`).join('') || `<p class="muted small">${tr('Belum ada kategori.')}</p>`}
    <button class="btn primary block" id="addgroup">${ic('plus')}${tr('Tambah kategori')}</button>`;
  $$('#ctab button', page).forEach((b) => b.onclick = () => { state.catTab = b.dataset.v; render(); });
  $$('[data-hidesub]', page).forEach((b) => b.onclick = async () => {
    const s = catOf(b.dataset.g).subs.find((x) => x.name === b.dataset.hidesub);
    s.hidden = !s.hidden; await saveCats(); render();
  });
  $$('[data-sub]', page).forEach((b) => b.onclick = () => openSubSheet(b.dataset.g, b.dataset.sub));
  $$('[data-addsubc]', page).forEach((b) => b.onclick = () => openSubSheet(b.dataset.addsubc, null));
  $$('[data-group]', page).forEach((b) => b.onclick = () => openGroupSheet(b.dataset.group));
  $('#addgroup', page).onclick = () => openGroupSheet(null, tab);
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
    ${g ? `<details class="danger-zone"><summary>${tr('Hapus kategori')}</summary>
      ${used ? `<p class="small muted">${tr('{n} transaksi memakai kategori ini. Pindahkan dulu ke kategori lain:', { n: used })}</p>
        <select id="gmove" class="input">${others.map((o) => `<option value="${esc(o.name)}">${esc(tr(o.name))}</option>`).join('')}</select>` : ''}
      <button type="button" class="btn danger block" id="gdel" ${used && !others.length ? 'disabled' : ''}>${ic('trash')}${tr(used ? 'Pindahkan & hapus' : 'Hapus')}</button></details>` : ''}
    <p class="error" id="gerr"></p>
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
    ${s && used ? `<p class="small muted">${tr('Mengganti nama atau memindah kategori juga mengubah {n} transaksi lama dan anggarannya.', { n: used })}</p>` : ''}
    ${s ? `<label class="item-line"><span>${tr('Sembunyikan sub kategori ini')}<small>${tr('Tidak muncul di pilihan transaksi dan anggaran')}</small></span><span class="switch"><input type="checkbox" id="shidden" ${s.hidden ? 'checked' : ''}><i></i></span></label>
    <details class="danger-zone"><summary>${tr('Hapus sub kategori')}</summary>
      ${used ? `<p class="small muted">${tr('{n} transaksi memakai sub kategori ini. Pindahkan ke:', { n: used })}</p>
        <select id="smove" class="input"><option value="">${tr('— Tanpa sub kategori —')}</option>${g.subs.filter((x) => x !== s).map((x) => `<option value="${esc(x.name)}">${esc(x.name)}</option>`).join('')}</select>` : ''}
      <button type="button" class="btn danger block" id="sdel">${ic('trash')}${tr(used ? 'Pindahkan & hapus' : 'Hapus')}</button></details>` : ''}
    <p class="error" id="serr"></p>
    <button class="btn primary block" type="submit">${tr('Simpan')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  $('#sf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const nm = $('#sname', sheet).value.trim();
    const tg = catOf($('#sgroup', sheet).value);
    if (!nm) return void ($('#serr', sheet).textContent = tr('Nama wajib diisi.'));
    const clash = tg.subs.find((x) => x.name === nm && x !== s);
    if (!s) {
      if (clash) return void ($('#serr', sheet).textContent = tr('Sub kategori ini sudah ada.'));
      tg.subs.push({ name: nm, hidden: false });
      sheet.close(); return afterCatChange(tr('Sub kategori ditambahkan'));
    }
    const hidden = $('#shidden', sheet).checked;
    if (tg !== g || nm !== s.name) {
      const [oc, os] = [g.name, s.name];
      const n = await retagTx((t) => t.category === oc && t.subcategory === os, (t) => { t.category = tg.name; t.subcategory = nm; });
      retagBudgets((c, x) => (c === oc && x === os ? [tg.name, nm] : [c, x]));
      g.subs = g.subs.filter((x) => x !== s);
      if (clash) clash.hidden = hidden; else tg.subs.push({ name: nm, hidden });
      sheet.close(); return afterCatChange(clash ? tr('Digabung dengan {x} ({n} transaksi)', { x: nm, n }) : tr('Sub kategori disimpan'));
    }
    s.hidden = hidden;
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

// transactions grouped the same way as budgets: category -> sub categories
export function txGroupView(list) {
  const f = state.filter;
  const ym = f.month || '';
  const bud = ym ? monthBudget(ym) : {};
  const order = ['expense', 'transfer', 'income'];
  const byCat = new Map();
  for (const t of list) {
    if (isAdjustment(t) || t.category === 'Saldo Awal') continue;
    const key = t.category || tr(t.type === 'transfer' ? 'Pindah antar dompet' : 'Tanpa kategori');
    if (!byCat.has(key)) byCat.set(key, { name: key, type: t.type, items: [] });
    byCat.get(key).items.push(t);
  }
  const known = state.cats.map((g) => g.name);
  const groups = [...byCat.values()].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || (known.indexOf(a.name) + 1 || 999) - (known.indexOf(b.name) + 1 || 999));
  if (!groups.length) return `<p class="muted small">${tr('Tidak ada transaksi berkategori di daftar ini.')}</p>`;
  return groups.map((g) => {
    const total = sum(g.items);
    const subs = new Map();
    for (const t of g.items) { const k = t.subcategory || ''; subs.set(k, (subs.get(k) || []).concat(t)); }
    const gBudget = Object.entries(bud).filter(([k]) => k.split('::')[0] === g.name).reduce((a, [, v]) => a + v, 0);
    const cls = g.type === 'income' ? 'pos' : g.type === 'transfer' ? 'transfer' : 'neg';
    const icon = g.type === 'income' ? 'down' : g.type === 'transfer' ? (catOf(g.name) ? 'piggy' : 'swap') : g.name === 'Keinginan' ? 'heart' : 'home';
    const rows = [...subs.entries()].sort((a, b) => sum(b[1]) - sum(a[1])).map(([s, items]) => {
      const v = sum(items);
      const b = s ? bud[`${g.name}::${s}`] : 0;
      const pct = b ? v / b : 0;
      const pcls = g.type === 'transfer' ? 'save' : pct > 1 ? 'over' : pct * 100 >= state.settings.alertAt ? 'warn' : '';
      const c = colorOf(s || g.name);
      return `<button class="cat-row" data-gcat="${esc(g.name)}" data-gsub="${esc(s)}"><span class="av" style="background:${c}22;color:${c}">${esc(initials(s || g.name))}</span>
        <span class="main"><span class="top"><span class="nm">${esc(s || tr('Tanpa sub kategori'))}</span><b class="${cls}">${money(v)}</b></span>
        ${b ? `<span class="progress ${pcls}" style="display:block"><i style="width:${Math.min(100, pct * 100)}%"></i></span>` : ''}
        <span class="meta"><span>${tr('{n} transaksi', { n: items.length })}</span>${b ? `<span>${tr('{p}% dari anggaran {x}', { p: Math.round(pct * 100), x: money(b) })}</span>` : `<span>${Math.round((v / Math.max(1, total)) * 100)}%</span>`}</span></span></button>`;
    }).join('');
    const gp = gBudget ? total / gBudget : 0;
    return `<details class="card txg" data-g="${esc(g.name)}" ${state.txOpen[g.name] ? 'open' : ''}><summary class="bg-head"><span class="gi g-${esc(g.name.toLowerCase())}">${ic(icon)}</span>
      <div class="gt"><h2>${esc(tr(g.name))}</h2><small>${tr('{n} transaksi', { n: g.items.length })}${gBudget ? ' · ' + tr('{p}% dari anggaran', { p: Math.round(gp * 100) }) : ''}</small></div>
      <div class="gv"><b class="${cls}">${money(total)}</b></div><span class="chev">${ic('right')}</span></summary>
      <div class="bg-rows">${rows}</div></details>`;
  }).join('');
}
