// Sheets used by the Aset page: debts & receivables, wallets, assets.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr } from '../core/i18n.js';
import { money, num, today } from '../core/format.js';
import { newId } from '../core/model.js';
import { allWallets, LOAN_CAT, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { adjustWallet, ASSET_KINDS, groupOf, GROUPS, saveAssets } from './assets.js';
import { moneyInput, readMoney } from './goals.js';
import { saveTx } from './transaction-form.js';
import { resetFilter } from './transactions.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

// ---------- debts & receivables ----------
export async function loanCashTx(x, amount, wallet, kind) {
  // kind: 'open' (money moves when the loan starts) or 'pay' (repayment)
  if (!wallet || !amount) return;
  const debt = x.kind === 'utang';
  const incoming = kind === 'open' ? debt : !debt; // borrowing or being repaid brings money in
  await saveTx({ id: newId(), createdAt: Date.now(), type: incoming ? 'income' : 'expense', amount, date: today(),
    category: LOAN_CAT, subcategory: debt ? 'Utang' : 'Piutang', wallet, toWallet: '',
    note: `${tr(kind === 'open' ? (debt ? 'Pinjam dari' : 'Pinjamkan ke') : (debt ? 'Bayar utang ke' : 'Terima bayaran dari'))} ${x.name}` });
}
export function walletPick(id, selected) {
  return `<div class="hscroll" id="${id}"><button type="button" class="wpill" data-v="" aria-pressed="${!selected}">${tr('Tidak dicatat')}</button>${allWallets().map(([w]) => `<button type="button" class="wpill" data-v="${esc(w)}" aria-pressed="${selected === w}">${ic('wallet')}${esc(w)}</button>`).join('')}</div>`;
}
export function bindWalletPick(root, id, onPick) {
  $$(`#${id} .wpill`, root).forEach((b) => b.onclick = () => { $$(`#${id} .wpill`, root).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); onPick(b.dataset.v); });
}
export function openLoanSheet(x) {
  const sheet = $('#sheet');
  let kind = x?.kind || 'utang';
  let wallet = '';
  const draw = () => {
    const debt = kind === 'utang';
    sheet.innerHTML = `<form class="sheet-in" id="lf"><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(x ? 'Ubah utang/piutang' : 'Tambah utang/piutang')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      <div class="seg type" id="lkind"><button type="button" data-v="utang" data-t="expense" aria-pressed="${debt}">${tr('Utang (saya pinjam)')}</button><button type="button" data-v="piutang" aria-pressed="${!debt}">${tr('Piutang (saya pinjamkan)')}</button></div>
      <label class="field"><span>${tr(debt ? 'Pinjam dari siapa?' : 'Dipinjamkan ke siapa?')}</span><input id="lname" value="${esc(x?.name || '')}" placeholder="${tr(debt ? 'mis. Bank BSI, Pak Ahmad' : 'mis. Adik, Teman kantor')}" autocomplete="off"></label>
      <label class="amount-in ${debt ? 'expense' : 'income'}"><span>Rp</span><input id="lval" inputmode="numeric" placeholder="0" value="${x ? num(x.value) : ''}" aria-label="${tr('Sisa yang belum dibayar')}"></label>
      <p class="muted small" style="text-align:center;margin-top:-8px">${tr(x ? 'Sisa yang belum dibayar' : 'Jumlah pinjaman')}${x?.original ? ` · ${tr('awal {x}', { x: money(x.original, { force: true }) })}` : ''}</p>
      <div class="row"><label class="field"><span>${tr('Jatuh tempo (opsional)')}</span><input type="date" id="ldue" value="${x?.due || ''}"></label>
        <label class="field"><span>${tr('Catatan (opsional)')}</span><input id="lnote" value="${esc(x?.note || '')}" autocomplete="off"></label></div>
      ${x ? '' : `<div class="field"><span>${tr(debt ? 'Uangnya masuk ke dompet' : 'Uangnya keluar dari dompet')}</span>${walletPick('lwallet', wallet)}</div>`}
      <p class="error" id="lerr"></p>
      ${x && x.value > 0 ? `<div class="actions"><button type="button" class="btn soft" id="lpay">${ic(debt ? 'up' : 'down')}${tr(debt ? 'Bayar cicilan' : 'Terima pembayaran')}</button><button type="button" class="btn ghost" id="lpaid">✓ ${tr('Tandai lunas')}</button></div>` : ''}
      ${x?.history?.length ? `<details class="paid"><summary>${tr('Riwayat pembayaran ({n})', { n: x.history.length })}</summary>${x.history.map((h) => `<div class="hist"><span>${esc(h.date)}</span><b>${money(h.amount, { force: true })}</b></div>`).join('')}</details>` : ''}
      <div class="actions">${x ? `<button type="button" class="btn danger" id="ldel">${ic('trash')}</button>` : ''}<button class="btn primary" type="submit">${tr('Simpan')}</button></div></form>`;
    $('[data-close]', sheet).onclick = () => sheet.close();
    moneyInput($('#lval', sheet));
    $$('#lkind button', sheet).forEach((b) => b.onclick = () => {
      const n = $('#lname', sheet).value, v = $('#lval', sheet).value, d = $('#ldue', sheet).value, no = $('#lnote', sheet).value;
      kind = b.dataset.v; draw();
      $('#lname', sheet).value = n; $('#lval', sheet).value = v; $('#ldue', sheet).value = d; $('#lnote', sheet).value = no;
    });
    if (!x) bindWalletPick(sheet, 'lwallet', (w) => (wallet = w));
    $('#ldel', sheet)?.addEventListener('click', async () => {
      if (!confirm(tr('Hapus item ini?'))) return;
      state.assets = state.assets.filter((a) => a.id !== x.id); await saveAssets(); sheet.close(); render();
    });
    $('#lpay', sheet)?.addEventListener('click', () => openLoanPaySheet(x));
    $('#lpaid', sheet)?.addEventListener('click', () => openLoanPaySheet(x, true));
    $('#lf', sheet).onsubmit = async (e) => {
      e.preventDefault();
      const name = $('#lname', sheet).value.trim();
      const value = readMoney($('#lval', sheet));
      if (!name) return void ($('#lerr', sheet).textContent = tr('Nama wajib diisi.'));
      if (!x && !value) return void ($('#lerr', sheet).textContent = tr('Jumlah harus lebih dari 0.'));
      const item = { ...(x || {}), id: x?.id || newId(), name, value, kind, debt: kind === 'utang', due: $('#ldue', sheet).value, note: $('#lnote', sheet).value.trim(),
        original: x?.original || value, history: x?.history || [], wallet: x?.wallet || wallet, updatedAt: Date.now() };
      if (x) state.assets[state.assets.findIndex((a) => a.id === x.id)] = item; else state.assets.push(item);
      await saveAssets();
      if (!x) await loanCashTx(item, value, wallet, 'open');
      sheet.close(); toast(tr('Tersimpan')); render();
    };
  };
  draw();
  sheet.showModal();
}
export function openLoanPaySheet(x, full = false) {
  const sheet = $('#sheet');
  const debt = x.kind === 'utang';
  let wallet = x.wallet && allWallets().some(([w]) => w === x.wallet) ? x.wallet : '';
  sheet.innerHTML = `<form class="sheet-in" id="lpf"><div class="grab"></div>
    <div class="sheet-head"><h2>${esc(x.name)}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="muted small">${tr('Sisa')}: <b style="color:var(--text)">${money(x.value, { force: true })}</b></p>
    <label class="amount-in ${debt ? 'expense' : 'income'}"><span>Rp</span><input id="pamt" inputmode="numeric" value="${num(full ? x.value : 0) === '0' ? '' : num(full ? x.value : 0)}" placeholder="0" aria-label="${tr('Jumlah')}"></label>
    <div class="field"><span>${tr(debt ? 'Dibayar dari dompet' : 'Diterima di dompet')}</span>${walletPick('pwallet', wallet)}</div>
    <button class="btn primary block" type="submit">${tr(debt ? 'Catat pembayaran' : 'Catat penerimaan')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  moneyInput($('#pamt', sheet));
  bindWalletPick(sheet, 'pwallet', (w) => (wallet = w));
  $('#lpf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const amt = Math.min(readMoney($('#pamt', sheet)), x.value);
    if (!amt) return;
    x.value -= amt;
    x.history = [...(x.history || []), { date: today(), amount: amt }];
    x.updatedAt = Date.now();
    await saveAssets();
    await loanCashTx(x, amt, wallet, 'pay');
    sheet.close();
    toast(x.value <= 0 ? tr('Lunas!') : tr('Pembayaran dicatat'));
    render();
  };
  sheet.showModal();
  $('#pamt', sheet).focus();
}

export function openWalletActions(name) {
  const sheet = $('#sheet');
  const bal = allWallets().find(([w]) => w === name)?.[1] || 0;
  sheet.innerHTML = `<form class="sheet-in" id="waf"><div class="grab"></div>
    <div class="sheet-head"><h2>${esc(name)}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="muted small">${tr('Saldo di aplikasi')}: <b style="color:var(--text)">${money(bal, { force: true })}</b></p>
    <label class="field"><span>${tr('Saldo sebenarnya sekarang')}</span><input id="wactual" inputmode="numeric" value="${num(Math.max(0, bal))}"></label>
    <p class="muted small">${tr('Selisihnya dicatat sebagai "Penyesuaian Saldo" dan tidak dihitung sebagai pemasukan atau pengeluaran.')}</p>
    <div class="actions"><button type="button" class="btn ghost" id="wtx">${ic('list')}${tr('Transaksi')}</button><button class="btn primary" type="submit">${tr('Simpan saldo')}</button></div></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  moneyInput($('#wactual', sheet));
  $('#wtx', sheet).onclick = () => { sheet.close(); resetFilter(); state.filter.wallet = name; location.hash = 'tx'; };
  $('#waf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const changed = await adjustWallet(name, readMoney($('#wactual', sheet)));
    sheet.close();
    toast(tr(changed ? 'Saldo disesuaikan' : 'Saldo sudah sesuai'));
    render();
  };
  sheet.showModal();
  $('#wactual', sheet).select();
}

export function openAdjustAll() {
  const sheet = $('#sheet');
  const w = allWallets();
  sheet.innerHTML = `<form class="sheet-in" id="aaf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Sesuaikan saldo')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="muted small">${tr('Isi saldo sebenarnya di setiap dompet, misalnya sesuai saldo di Budggt atau rekening bank. Selisihnya dicatat otomatis.')}</p>
    ${w.map(([name, v], i) => `<label class="field"><span>${esc(name)} <small class="muted">(${tr('di aplikasi')}: ${money(v, { force: true })})</small></span><input data-i="${i}" inputmode="numeric" value="${num(v)}"></label>`).join('')}
    <label class="field"><span>${tr('Tanggal penyesuaian')}</span><input type="date" id="adate" value="${today()}"></label>
    <button class="btn primary block" type="submit">${tr('Simpan semua')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  $$('input[data-i]', sheet).forEach((el) => {
    el.oninput = (e) => { const neg = e.target.value.trim().startsWith('-'); const d = e.target.value.replace(/\D/g, ''); e.target.value = d ? (neg ? '-' : '') + num(Number(d)) : neg ? '-' : ''; };
  });
  $('#aaf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const date = $('#adate', sheet).value || today();
    let n = 0;
    for (const el of $$('input[data-i]', sheet)) {
      const raw = el.value.trim();
      const val = (raw.startsWith('-') ? -1 : 1) * (Number(raw.replace(/\D/g, '')) || 0);
      if (await adjustWallet(w[Number(el.dataset.i)][0], val, date)) n++;
    }
    sheet.close();
    toast(tr('{n} dompet disesuaikan', { n }));
    render();
  };
  sheet.showModal();
}

export function openAssetSheet(x, startGroup = 'likuid') {
  const sheet = $('#sheet');
  let group = x ? groupOf(x) : startGroup;
  let kind = x?.kind || ASSET_KINDS.find(([, , g]) => g === group)[0];
  const draw = () => {
    const name = $('#aname', sheet)?.value ?? x?.name ?? '';
    const val = $('#aval', sheet)?.value ?? (x ? num(x.value) : '');
    sheet.innerHTML = `<form class="sheet-in" id="asf"><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(x ? 'Ubah aset' : 'Tambah aset')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      <div class="seg" id="agroup">${Object.entries(GROUPS).map(([g, l]) => `<button type="button" data-v="${g}" aria-pressed="${group === g}">${tr(l)}</button>`).join('')}</div>
      <p class="muted small">${tr(group === 'likuid' ? 'Aset likuid bisa dicairkan dengan cepat, misalnya deposito, emas, saham, reksa dana.' : 'Aset tetap dipakai jangka panjang dan tidak mudah dijual, misalnya rumah, tanah, kendaraan.')}</p>
      <div class="row">
        <label class="field"><span>${tr('Jenis')}</span><select id="akind">${ASSET_KINDS.filter(([, , g]) => g === group).map(([k, l]) => `<option value="${k}" ${k === kind ? 'selected' : ''}>${tr(l)}</option>`).join('')}</select></label>
        <label class="field"><span>${tr('Nama')}</span><input id="aname" value="${esc(name)}" placeholder="${tr(group === 'likuid' ? 'mis. Emas Antam 10 gr' : 'mis. Rumah Bekasi')}" autocomplete="off"></label>
      </div>
      <label class="amount-in"><span>Rp</span><input id="aval" inputmode="numeric" placeholder="0" value="${esc(val)}" aria-label="${tr('Nilai saat ini')}"></label>
      <p class="muted small" style="text-align:center">${tr('Nilai saat ini')}</p>
      <p class="error" id="aerr"></p>
      <div class="actions">${x ? `<button type="button" class="btn danger" id="adel">${ic('trash')}${tr('Hapus')}</button>` : ''}<button class="btn primary" type="submit">${tr('Simpan')}</button></div></form>`;
    $('[data-close]', sheet).onclick = () => sheet.close();
    moneyInput($('#aval', sheet));
    $$('#agroup button', sheet).forEach((b) => b.onclick = () => {
      if (group === b.dataset.v) return;
      group = b.dataset.v; kind = ASSET_KINDS.find(([, , g]) => g === group)[0]; draw();
    });
    $('#akind', sheet).onchange = (e) => { kind = e.target.value; };
    $('#adel', sheet)?.addEventListener('click', async () => {
      if (!confirm(tr('Hapus item ini?'))) return;
      state.assets = state.assets.filter((a) => a.id !== x.id); await saveAssets(); sheet.close(); render();
    });
    $('#asf', sheet).onsubmit = async (e) => {
      e.preventDefault();
      const nm = $('#aname', sheet).value.trim();
      const value = readMoney($('#aval', sheet));
      if (!nm) return void ($('#aerr', sheet).textContent = tr('Nama wajib diisi.'));
      const item = { id: x?.id || newId(), name: nm, value, kind, group, updatedAt: Date.now() };
      if (x) state.assets[state.assets.findIndex((a) => a.id === x.id)] = item; else state.assets.push(item);
      await saveAssets(); sheet.close(); toast(tr('Tersimpan')); render();
    };
  };
  draw();
  sheet.showModal();
}

export function openWalletSheet() {
  const sheet = $('#sheet');
  sheet.innerHTML = `<form class="sheet-in" id="wf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Tambah dompet')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <label class="field"><span>${tr('Nama dompet')}</span><input id="wname" placeholder="${tr('mis. BRI, GoPay, Tabungan')}" autocomplete="off"></label>
    <label class="field"><span>${tr('Saldo awal (opsional)')}</span><input id="wbal" inputmode="numeric" placeholder="0" autocomplete="off"></label>
    <p class="error" id="werr"></p>
    <button class="btn primary block" type="submit">${tr('Simpan')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  $('#wbal', sheet).oninput = (e) => { const d = e.target.value.replace(/\D/g, ''); e.target.value = d ? num(Number(d)) : ''; };
  $('#wf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#wname', sheet).value.trim();
    if (!name) return void ($('#werr', sheet).textContent = tr('Nama dompet wajib diisi.'));
    if (allWallets().some(([w]) => w.toLowerCase() === name.toLowerCase())) return void ($('#werr', sheet).textContent = tr('Dompet ini sudah ada.'));
    const bal = Number($('#wbal', sheet).value.replace(/\D/g, '')) || 0;
    state.extraWallets.push(name);
    await db.setKV('wallets', state.extraWallets);
    cloud.saveMeta();
    if (bal) await saveTx({ id: newId(), createdAt: Date.now(), type: 'income', amount: bal, date: today(), category: 'Saldo Awal', subcategory: 'Saldo Awal', wallet: name, toWallet: '', note: tr('Saldo awal') });
    sheet.close();
    toast(tr('Dompet ditambahkan'));
    render();
  };
  sheet.showModal();
  $('#wname', sheet).focus();
}
