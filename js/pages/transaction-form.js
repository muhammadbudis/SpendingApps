// Add / edit transaction sheet.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr } from '../core/i18n.js';
import { num, today } from '../core/format.js';
import { newId, TYPES } from '../core/model.js';
import { allWallets, isAdjustment, sortItems, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { checkBudgets } from '../features/budget-alerts.js';
import { catGroups, catSubs, ensureCats } from '../features/categories.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

// ---------- add / edit ----------
export function openTxSheet(existing, preset = {}) {
  const sheet = $('#sheet');
  const last = state.items.find((t) => !isAdjustment(t));
  const v = existing
    ? { ...existing }
    : { type: 'expense', date: today(), wallet: last?.wallet || '', category: '', subcategory: '', toWallet: '', note: '', amount: 0, ...preset };
  const NEW = '__new';
  const fresh = { cat: false, sub: false, wallet: false, toWallet: false };
  const byCount = (arr) => { const m = new Map(); for (const x of arr) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id')).map(([k]) => k); };
  const opt = (val, label, cur) => `<option value="${esc(val)}" ${val === cur ? 'selected' : ''}>${esc(label)}</option>`;
  const select = (id, list, cur, placeholder, newLabel, isNew, newPh) => {
    const c = isNew ? NEW : cur;
    return `<select id="${id}">${opt('', placeholder, c)}${list.map((x) => opt(x, x, c)).join('')}<option value="${NEW}" ${isNew ? 'selected' : ''}>＋ ${esc(newLabel)}</option></select>
    ${isNew ? `<input id="${id}-new" class="input" style="margin-top:8px" autocomplete="off" placeholder="${esc(newPh)}" value="${esc(cur)}">` : ''}`;
  };
  const draw = () => {
    const pool = state.items.filter((t) => t.type === v.type && !isAdjustment(t));
    let cats = catGroups(v.type).map((g) => g.name);
    if (v.category && !fresh.cat && !cats.includes(v.category)) cats = [v.category, ...cats];
    let subs = catSubs(v.category);
    if (v.subcategory && !fresh.sub && !subs.includes(v.subcategory)) subs = [v.subcategory, ...subs];
    const wallets = allWallets().map(([w]) => w);
    if (v.wallet && !fresh.wallet && !wallets.includes(v.wallet)) wallets.unshift(v.wallet);
    const walletSel = (field, label, list) => `<label class="field"><span>${tr(label)}</span>${select('t-' + field, list, v[field], tr('— Pilih dompet —'), tr('Dompet baru…'), fresh[field], tr('Nama dompet'))}</label>`;
    const catSel = `<label class="field"><span>${tr(v.type === 'transfer' ? 'Kategori (opsional)' : 'Kategori')}</span>${select('t-category', cats, v.category, tr('— Pilih kategori —'), tr('Kategori baru…'), fresh.cat, tr('Nama kategori'))}</label>`;
    const subSel = (v.category || fresh.cat)
      ? `<label class="field"><span>${tr('Sub kategori')}</span>${select('t-subcategory', subs, v.subcategory, tr('— Tanpa sub kategori —'), tr('Sub kategori baru…'), fresh.sub, tr('Nama sub kategori'))}</label>`
      : `<label class="field"><span>${tr('Sub kategori')}</span><select disabled><option>${tr('Pilih kategori dulu')}</option></select></label>`;
    const dateF = `<label class="field"><span>${tr('Tanggal')}</span><input type="date" id="tdate" value="${v.date}"></label>`;
    sheet.innerHTML = `<form class="sheet-in" id="txf" novalidate><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(existing ? 'Ubah transaksi' : 'Tambah transaksi')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      <div class="seg type" id="ttype">${['expense', 'income', 'transfer'].map((x) => `<button type="button" data-v="${x}" aria-pressed="${v.type === x}">${tr(TYPES[x])}</button>`).join('')}</div>
      <label class="amount-in ${v.type}"><span>Rp</span><input id="tamount" inputmode="numeric" autocomplete="off" placeholder="0" value="${v.amount ? num(v.amount) : ''}" aria-label="${tr('Jumlah')}"></label>
      ${v.type === 'transfer'
        ? `<div class="row">${walletSel('wallet', 'Dari dompet', wallets)}${walletSel('toWallet', 'Ke dompet', wallets.filter((w) => w !== v.wallet))}</div>
           <div class="row">${catSel}${dateF}</div>`
        : `<div class="row">${catSel}${subSel}</div>
           <div class="row">${walletSel('wallet', 'Dompet', wallets)}${dateF}</div>`}
      <label class="field"><span>${tr('Catatan (opsional)')}</span><input id="tnote" value="${esc(v.note)}" autocomplete="off" placeholder="${tr('mis. Belanja sayur')}"></label>
      <p class="error" id="terr" role="alert"></p>
      <div class="actions">
        ${existing ? `<button type="button" class="btn danger" id="tdel" aria-label="${tr('Hapus')}">${ic('trash')}</button><button type="button" class="btn ghost" id="tdup">${ic('copy')}${tr('Duplikat')}</button>` : ''}
        <button type="submit" class="btn primary">${tr('Simpan')}</button>
      </div>
    </form>`;
    const FLAG = { category: 'cat', subcategory: 'sub', wallet: 'wallet', toWallet: 'toWallet' };
    const read = () => {
      v.amount = Number($('#tamount', sheet).value.replace(/\D/g, '')) || 0;
      v.date = $('#tdate', sheet).value || v.date;
      v.note = $('#tnote', sheet).value.trim();
      for (const [field, flag] of Object.entries(FLAG)) {
        const s = $('#t-' + field, sheet);
        if (!s) continue;
        v[field] = fresh[flag] ? ($('#t-' + field + '-new', sheet)?.value || '').trim() : s.value === NEW ? '' : s.value;
      }
    };
    $('#tamount', sheet).addEventListener('input', (e) => {
      const d = e.target.value.replace(/\D/g, '');
      e.target.value = d ? num(Number(d)) : '';
    });
    $$('#ttype button', sheet).forEach((b) => b.addEventListener('click', () => {
      read();
      if (v.type !== b.dataset.v) { v.type = b.dataset.v; v.category = ''; v.subcategory = ''; fresh.cat = fresh.sub = false; }
      draw();
    }));
    for (const [field, flag] of Object.entries(FLAG)) {
      $('#t-' + field, sheet)?.addEventListener('change', (e) => {
        read();
        fresh[flag] = e.target.value === NEW;
        v[field] = fresh[flag] ? '' : e.target.value;
        if (field === 'category') { v.subcategory = ''; fresh.sub = false; }
        if (field === 'wallet' && v.toWallet === v.wallet) v.toWallet = '';
        draw();
        if (fresh[flag]) $('#t-' + field + '-new', sheet)?.focus();
      });
    }
    $('[data-close]', sheet).onclick = () => sheet.close();
    $('#txf', sheet).addEventListener('submit', async (e) => {
      e.preventDefault();
      read();
      const err = $('#terr', sheet);
      if (!v.amount) return void (err.textContent = tr('Jumlah harus lebih dari 0.'));
      if (!v.date) return void (err.textContent = tr('Tanggal wajib diisi.'));
      if (!v.wallet) return void (err.textContent = tr('Pilih dompet.'));
      if (v.type === 'transfer' && (!v.toWallet || v.toWallet === v.wallet)) return void (err.textContent = tr('Dompet asal dan tujuan tidak boleh sama.'));
      if (v.type !== 'transfer' && !v.category && !v.subcategory) return void (err.textContent = tr('Pilih kategori.'));
      const item = {
        id: existing?.id || newId(), createdAt: existing?.createdAt || Date.now(),
        type: v.type, amount: v.amount, date: v.date, category: v.category, subcategory: v.subcategory,
        wallet: v.wallet, toWallet: v.type === 'transfer' ? v.toWallet : '', note: v.note,
      };
      await saveTx(item, existing);
      sheet.close();
      toast(tr(existing ? 'Transaksi diperbarui' : 'Transaksi disimpan'));
      render();
      if (item.type === 'expense') checkBudgets(item.date.slice(0, 7), item);
    });
    $('#tdel', sheet)?.addEventListener('click', async () => {
      if (!confirm(tr('Hapus transaksi ini?'))) return;
      await removeTx(existing.id);
      sheet.close();
      toast(tr('Transaksi dihapus'));
      render();
    });
    $('#tdup', sheet)?.addEventListener('click', () => {
      read();
      sheet.close();
      const { id, createdAt, ...rest } = v;
      openTxSheet(null, { ...rest, date: today() });
    });
  };
  draw();
  sheet.showModal();
  if (!existing) $('#tamount', sheet).focus();
}
export async function saveTx(item, existing) {
  await db.put(item);
  if (existing) state.items[state.items.findIndex((t) => t.id === existing.id)] = item; else state.items.push(item);
  sortItems();
  if (ensureCats()) cloud.saveMeta();
  cloud.put(item);
}
export async function removeTx(id) {
  await db.remove(id);
  state.items = state.items.filter((t) => t.id !== id);
  cloud.remove(id);
}
