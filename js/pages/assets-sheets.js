// Sheets used by the Aset page: debts & receivables, wallets, assets.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr, locale } from '../core/i18n.js';
import { money, num, today } from '../core/format.js';
import { newId } from '../core/model.js';
import { allWallets, LOAN_CAT, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { adjustWallet, ASSET_KINDS, groupOf, GROUPS, saveAssets } from './assets.js';
import { moneyInput, readMoney } from './goals.js';
import { saveTx } from './transaction-form.js';
import { resetFilter } from './transactions.js';
import { ic } from '../ui/icons.js';
import { fxPreview, bindFxPreview } from '../features/fx-preview.js';
import { financialLogo, financialPicker, bindFinancialPickers, walletNameFromPicker } from '../ui/financial-picker.js';
import { antamPrice, DINAR_GRAMS, GOLD_TYPES, goldPrice, goldValue, KARAT } from '../services/gold.js';
import { syncGold } from './assets.js';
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
  return `<div class="hscroll" id="${id}"><button type="button" class="wpill" data-v="" aria-pressed="${!selected}">${tr('Tidak dicatat')}</button>${allWallets().map(([w]) => `<button type="button" class="wpill" data-v="${esc(w)}" aria-pressed="${selected === w}">${financialLogo(w,ic('wallet'))}${esc(w)}</button>`).join('')}</div>`;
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
  const canMakePrivate = cloud.isFamilyWorkspace() && !state.privateWallets.includes(name);
  sheet.innerHTML = `<form class="sheet-in" id="waf"><div class="grab"></div>
    <div class="sheet-head"><h2 class="financial-wallet-title">${financialLogo(name)}${esc(name)}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="muted small">${tr('Saldo di aplikasi')}: <b style="color:var(--text)">${money(bal, { force: true })}</b></p>
    ${canMakePrivate ? `<label class="auto-copy"><span class="txt"><b>${tr('Jadikan dompet pribadi')}</b><small>${tr('Transaksi terdahulu di dompet ini juga akan dipindahkan ke ruang pribadi.')}</small></span><span class="switch"><input type="checkbox" id="wprivate"><i></i></span></label>` : ''}
    <label class="field"><span>${tr('Saldo sebenarnya sekarang')}</span><input id="wactual" inputmode="numeric" value="${num(Math.max(0, bal))}"></label>
    <p class="muted small">${tr('Selisihnya dicatat sebagai "Penyesuaian Saldo" dan tidak dihitung sebagai pemasukan atau pengeluaran.')}</p>
    <div class="actions"><button type="button" class="btn ghost" id="wtx">${ic('list')}${tr('Transaksi')}</button><button class="btn primary" type="submit">${tr('Simpan saldo')}</button></div></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  moneyInput($('#wactual', sheet));
  $('#wtx', sheet).onclick = () => { sheet.close(); resetFilter(); state.filter.wallet = name; location.hash = 'tx'; };
  $('#waf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    if (canMakePrivate && $('#wprivate', sheet).checked) {
      const affected = state.items.filter((item) => item.wallet === name || item.toWallet === name);
      if (affected.length && !confirm(tr('Pindahkan {n} transaksi beserta dompet ini ke ruang pribadi? Anggota keluarga tidak akan melihatnya lagi.', { n: affected.length }))) return;
      if (affected.length && !navigator.onLine) return void toast(tr('Sambungkan internet untuk memindahkan transaksi bersama ke ruang pribadi.'));
      try {
        for (const item of affected) await saveTx({ ...item, privacy: 'private' }, item);
      } catch (err) {
        toast(tr('Sebagian transaksi belum dapat dipindahkan: ') + (err.message || err));
        render();
        return;
      }
      state.privateWallets.push(name);
      state.extraWallets = state.extraWallets.filter((wallet) => wallet !== name);
      await db.setKV('wallets', state.extraWallets);
      await cloud.savePrivateWallets(state.privateWallets);
      cloud.saveMeta();
      sheet.close();
      toast(tr('Dompet dipindahkan ke ruang pribadi'));
      render();
      return;
    }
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

export function openAssetSheet(x, startGroup = 'likuid', initialKind = '') {
  const sheet = $('#sheet');
  let group = x ? groupOf(x) : startGroup;
  let kind = x?.kind || initialKind || ASSET_KINDS.find(([, , g]) => g === group)[0];
  let follow = x?.follow !== false;
  let karat = x?.karat || 24;
  let gtype = initialKind === "emas" ? "simpanan" : x?.goldType || (x?.karat && x.karat !== 24 ? 'perhiasan' : 'batangan');
  let basis = x?.basis === 'buyback' ? 'buyback' : 'sell';
  const draw = () => {
    const name = $('#aname', sheet)?.value ?? x?.name ?? '';
    const val = $('#aval', sheet)?.value ?? (x ? num(x.value) : '');
    const grams = $('#agram', sheet)?.value ?? (x?.grams && x.goldType !== 'dinar' ? String(x.grams).replace('.', ',') : '');
    const coins = $('#acoin', sheet)?.value ?? (x?.coins ? String(x.coins) : '');
    const shop = $('#ashop', sheet)?.value ?? (x?.shopPrice ? num(x.shopPrice) : '');
    const gold = kind === 'emas';
    const dinar = gtype === 'dinar';
    const g = goldPrice();
    const gd = g ? new Date(g.date + 'T00:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) : '';
    // bars follow Antam's own price when the hourly price file has it; no shop price needed then
    const an = gtype === 'batangan' ? antamPrice() : null;
    const ad = an?.date ? new Date(an.date + 'T00:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) : gd;
    sheet.innerHTML = `<form class="sheet-in" id="asf"><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(x ? 'Ubah aset' : 'Tambah aset')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      ${!x?`<button type="button" class="financial-direct-wallet" id="asset-add-account">${ic("wallet")}<span>Bank / e-wallet<small>${locale()==="en-GB"?"Record as a wallet":"Catat sebagai dompet"}</small></span>${ic("list")}</button>`:""}
      <div class="seg" id="agroup">${Object.entries(GROUPS).map(([g, l]) => `<button type="button" data-v="${g}" aria-pressed="${group === g}">${tr(l)}</button>`).join('')}</div>
      <p class="muted small">${tr(group === 'likuid' ? 'Aset likuid bisa dicairkan dengan cepat, misalnya deposito, emas, saham, reksa dana.' : 'Aset tetap dipakai jangka panjang dan tidak mudah dijual, misalnya rumah, tanah, kendaraan.')}</p>
      <div class="row">
        <label class="field"><span>${tr('Jenis')}</span><select id="akind">${ASSET_KINDS.filter(([, , g]) => g === group).map(([k, l]) => `<option value="${k}" ${k === kind ? 'selected' : ''}>${tr(l)}</option>`).join('')}</select></label>
        <label class="field"><span>${tr('Nama')}</span><input id="aname" value="${esc(name)}" placeholder="${tr(group === 'likuid' ? 'mis. Emas Antam 10 gr' : 'mis. Rumah Bekasi')}" autocomplete="off"></label>
      </div>
      ${kind==="deposito"?financialPicker("aname",{banksOnly:true}):""}
      ${gold ? `<div class="gold-box">
        <div class="field"><span>${tr('Jenis emas')}</span><div class="seg" id="agtype">${GOLD_TYPES.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${gtype === k}">${tr(l)}</button>`).join('')}</div></div>
        ${dinar
          ? `<label class="field"><span>${tr('Jumlah keping')}</span><input id="acoin" inputmode="text" placeholder="${tr('mis. 1, 1/2, 1/4 atau 0.5')}" value="${esc(coins)}" autocomplete="off"><small class="muted">${tr('1 dinar = 4,25 gram emas 22 karat (91,7%).')}</small></label>`
          : `<div class="row"><label class="field"><span>${tr('Berat (gram)')}</span><input id="agram" inputmode="decimal" placeholder="mis. 10" value="${esc(grams)}" autocomplete="off"></label>
            ${gtype === 'simpanan' ? `<label class="field"><span>Kadar karat</span><select id="akarat">${Array.from({length:24},(_,i)=>24-i).map(k=>`<option value="${k}" ${k===karat?'selected':''}>${k}K</option>`).join('')}</select></label>` : gtype === 'perhiasan' ? `<label class="field"><span>${tr('Kadar')}</span><select id="akarat">${Object.keys(KARAT).sort((a, b) => b - a).map((k) => `<option value="${k}" ${Number(k) === karat ? 'selected' : ''}>${k}K</option>`).join('')}</select></label>` : `<div class="field"><span>${tr('Kadar')}</span><div class="fixed-val">24K (99,99%)</div></div>`}</div>`}
        <label class="auto-copy"><span class="txt"><b>${tr('Ikuti harga emas harian')}</b><small id="amkt">${g ? '' : tr('Harga diambil otomatis saat online.')}</small></span>
          <span class="switch"><input type="checkbox" id="afollow" ${follow ? 'checked' : ''}><i></i></span></label>
        ${follow && an ? `<div class="field"><span>${tr('Hitung nilai dengan')}</span><div class="seg" id="abasis">${[['sell', tr('Harga jual Antam')], ['buyback', tr('Harga buyback')]].map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${basis === k}" ${k === 'buyback' && !an.buyback ? 'disabled' : ''}>${l}</button>`).join('')}</div>
            <small class="muted">${tr('Antam {d}: jual {s}/gram · buyback {b}/gram', { d: ad, s: money(an.sell, { force: true }), b: an.buyback ? money(an.buyback, { force: true }) : '–' })}${an.estimated ? ' · ' + tr('perkiraan') : ''}</small></div>
          <details class="explain"><summary>${ic('info')}${tr('Jual atau buyback?')}</summary>
            <p>${tr('Harga jual adalah harga yang Anda bayar untuk membeli emas di Logam Mulia hari ini. Harga buyback adalah yang dibayar Antam bila Anda menjual emas kembali, biasanya lebih rendah. Pilih buyback kalau ingin tahu nilai yang benar-benar bisa dicairkan.')}</p>
            <p>${tr('Harga diambil dari Logam Mulia setiap jam dan dihitung dari harga 1 gram dikali berat. Kalau halaman Antam tidak bisa dibaca, aplikasi memakai perkiraan dari harga emas dunia dengan selisih terakhir yang diketahui.')}</p></details>`
        : follow ? `<label class="field"><span>${tr(dinar ? 'Harga beli di penjual hari ini, per keping (opsional)' : 'Harga di toko hari ini, per gram (opsional)')}</span>
            <input id="ashop" inputmode="numeric" placeholder="${tr(dinar ? 'mis. harga 1 dinar di Gerai Dinar' : 'mis. harga 1 gram di Logam Mulia')}" value="${esc(shop)}" autocomplete="off">
            <small class="muted" id="aprem-line"></small></label>
          <details class="explain"><summary>${ic('info')}${tr('Kenapa harga toko berbeda?')}</summary>
            <p>${tr('Harga pasar adalah harga emas dunia hari ini, dirupiahkan, per gram emas murni. Harga di Antam, Logam Mulia, atau penjual dinar biasanya lebih tinggi karena ada ongkos cetak, sertifikat, dan keuntungan penjual. Harga buyback (saat Anda menjual) biasanya lebih rendah.')}</p>
            <p>${tr('Isi harga toko sekali saja. Aplikasi menghitung selisihnya dalam persen, lalu setiap hari nilai emas Anda ikut naik-turun harga pasar dengan selisih yang sama. Kosongkan kalau cukup pakai harga pasar.')}</p></details>` : ''}
      </div>` : ''}
      ${gold && follow ? `<div class="gold-est"><span class="small muted">${tr('Nilai saat ini (otomatis)')}</span><b id="aest">–</b></div>`
        : `<label class="amount-in"><span>Rp</span><input id="aval" inputmode="numeric" placeholder="0" value="${esc(val)}" aria-label="${tr('Nilai saat ini')}"></label>
      <p class="muted small" style="text-align:center">${tr('Nilai saat ini')}</p>`}
      <p class="error" id="aerr"></p>
      <div class="actions">${x ? `<button type="button" class="btn danger" id="adel">${ic('trash')}${tr('Hapus')}</button>` : ''}<button class="btn primary" type="submit">${tr('Simpan')}</button></div></form>`;
    bindFinancialPickers(sheet);
    $('#asset-add-account',sheet)?.addEventListener('click',()=>openWalletSheet());
    $('[data-close]', sheet).onclick = () => sheet.close();
    if ($('#aval', sheet)) moneyInput($('#aval', sheet));
    if ($('#ashop', sheet)) moneyInput($('#ashop', sheet));
    const dec = (el) => Number(String(el?.value || '').replace(/\s/g, '').replace(',', '.')) || 0;
    const dinarCount = (el) => {
      const raw = String(el?.value || '').replace(/\s/g, '').replace(',', '.');
      if (!raw) return 0;
      const parts = raw.split('/');
      const n = Number(parts[0]);
      if (parts.length === 1) return Number.isFinite(n) && n > 0 ? n : 0;
      if (parts.length !== 2) return 0;
      const denominator = Number(parts[1]);
      const fraction = n / denominator;
      return Number.isFinite(n) && n > 0 && Number.isFinite(denominator) && denominator > 0 && Number.isFinite(fraction) ? fraction : 0;
    };
    // what the form describes right now
    const spec = () => {
      const purity = dinar ? 22 : gtype === 'batangan' ? 24 : karat;
      const n = dinarCount($('#acoin', sheet));
      return { goldType: gtype, karat: purity, coins: dinar ? n : 0, grams: dinar ? n * DINAR_GRAMS : dec($('#agram', sheet)) };
    };
    // market price of one unit (1 gram, or 1 dinar) of this gold
    const unitMarket = () => { const g = goldPrice(); return g ? g.perGram * (gtype === 'simpanan' ? karat / 24 : KARAT[dinar ? 22 : gtype === 'perhiasan' ? karat : 24]) * (dinar ? DINAR_GRAMS : 1) : 0; };
    const premium = () => {
      const sp = readMoney($('#ashop', sheet) || { value: '' });
      const um = unitMarket();
      if (!sp) return x?.shopPrice ? 0 : x?.premium || 0; // a % saved by v5.5 stays until a shop price is entered
      if (!um) return x?.premium || 0;
      return (sp / um - 1) * 100; // kept exact so today's value equals the shop price
    };
    const fmtP = (p) => `${p >= 0 ? '+' : '−'}${(Math.round(Math.abs(p) * 10) / 10).toString().replace('.', locale().startsWith('id') ? ',' : '.')}%`;
    const est = () => {
      const um = unitMarket();
      const mk = $('#amkt', sheet);
      if (mk && an) mk.innerHTML = tr('Harga Antam {d}: {x} per gram', { d: ad, x: money(basis === 'buyback' && an.buyback ? an.buyback : an.sell, { force: true }) }) + (an.estimated ? ' · ' + tr('perkiraan') : '');
      else if (mk && g) mk.innerHTML = tr(dinar ? 'Harga pasar {d}: {x} per keping' : 'Harga pasar {d}: {x} per gram', { d: gd, x: money(Math.round(um), { force: true }) });
      const pl = $('#aprem-line', sheet);
      if (pl) pl.textContent = readMoney($('#ashop', sheet)) && um ? tr('Selisih {p} dari harga pasar. Selisih ini dipakai terus setiap hari.', { p: fmtP(premium()) }) : '';
      const el = $('#aest', sheet); if (!el) return;
      const sp = spec();
      const v = goldValue({ ...sp, basis, premium: premium() });
      el.innerHTML = v != null ? money(v, { force: true }) : (sp.grams ? tr('menunggu harga…') : '–');
    };
    est();
    ['#agram', '#acoin', '#ashop'].forEach((s) => $(s, sheet)?.addEventListener('input', est));
    $('#akarat', sheet)?.addEventListener('change', (e) => { karat = Number(e.target.value); est(); });
    $$('#agtype button', sheet).forEach((b) => b.onclick = () => { if (gtype !== b.dataset.v) { gtype = b.dataset.v; if (gtype !== 'perhiasan') karat = 24; draw(); } });
    $$('#abasis button', sheet).forEach((b) => b.onclick = () => { basis = b.dataset.v; $$('#abasis button', sheet).forEach((o) => o.setAttribute('aria-pressed', o === b)); est(); });
    $('#afollow', sheet)?.addEventListener('change', (e) => { follow = e.target.checked; draw(); });
    if (gold && follow && !goldPrice()) syncGold(true).then(() => { if (sheet.open && goldPrice()) draw(); });
    $$('#agroup button', sheet).forEach((b) => b.onclick = () => {
      if (group === b.dataset.v) return;
      group = b.dataset.v; kind = ASSET_KINDS.find(([, , g]) => g === group)[0]; draw();
    });
    $('#akind', sheet).onchange = (e) => { kind = e.target.value; draw(); };
    $('#adel', sheet)?.addEventListener('click', async () => {
      if (!confirm(tr('Hapus item ini?'))) return;
      state.assets = state.assets.filter((a) => a.id !== x.id); await saveAssets(); sheet.close(); render();
    });
    $('#asf', sheet).onsubmit = async (e) => {
      e.preventDefault();
      const nm = $('#aname', sheet).value.trim();
      if (!nm) return void ($('#aerr', sheet).textContent = tr('Nama wajib diisi.'));
      const item = { id: x?.id || newId(), name: nm, value: 0, kind, group, updatedAt: Date.now() };
      if (kind === 'emas') {
        Object.assign(item, spec(), { follow });
        if (gtype==='simpanan' && (!Number.isFinite(item.grams) || item.grams<=0)) return void ($('#aerr', sheet).textContent=tr('Isi berat emas dalam gram.'));
        if (follow) {
          if (!(item.grams > 0)) return void ($('#aerr', sheet).textContent = tr(dinar ? 'Isi jumlah keping dinar.' : 'Isi berat emas dalam gram.'));
          item.premium = an ? x?.premium || 0 : premium();
          item.shopPrice = an ? x?.shopPrice || 0 : readMoney($('#ashop', sheet)) || 0;
          if (gtype === 'batangan') item.basis = basis;
          // no price yet (offline): keep the last value until the price arrives
          item.value = goldValue(item) ?? x?.value ?? 0;
          item.priceDate = (an?.date || goldPrice()?.date) || '';
        } else item.value = readMoney($('#aval', sheet));
      } else item.value = readMoney($('#aval', sheet));
      if (x) state.assets[state.assets.findIndex((a) => a.id === x.id)] = item; else state.assets.push(item);
      await saveAssets(); sheet.close(); toast(tr('Tersimpan')); render();
    };
  };
  draw();
  sheet.showModal();
}

export function openWalletSheet() {
  const sheet = $('#sheet');
  const familyWorkspace = cloud.isFamilyWorkspace();
  sheet.innerHTML = `<form class="sheet-in" id="wf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Tambah dompet')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    ${financialPicker("wname")}
    <label class="field"><span>${tr('Nama dompet')}</span><input id="wname" placeholder="${tr('mis. BRI, GoPay, Tabungan')}" autocomplete="off"></label>
    <label class="field"><span>${tr('Saldo awal (opsional)')}</span><div class="wallet-opening-amount"><span>IDR · Rp</span><input id="wbal" inputmode="numeric" placeholder="0" autocomplete="off"></div></label>
    <p class="wallet-currency-note muted small">${locale()==='en-GB'?'Wallets currently use IDR. Native foreign-currency balances and rates are not active yet.':'Dompet saat ini memakai IDR. Saldo valas dan kurs otomatis belum aktif.'}</p>
    ${fxPreview()}
    <button type="button" class="link wallet-debt-link" id="wallet-debt-link">${ic('file')}${locale()==='en-GB'?'Credit card or PayLater? Record as debt.':'Kartu kredit atau PayLater? Catat sebagai utang.'}</button>
    ${familyWorkspace ? `<label class="auto-copy"><span class="txt"><b>${tr('Dompet pribadi')}</b><small>${tr('Dompet dan transaksi saldonya hanya terlihat oleh Anda.')}</small></span><span class="switch"><input type="checkbox" id="wprivate"><i></i></span></label>` : ''}
    <p class="error" id="werr"></p>
    <button class="btn primary block" type="submit">${tr('Simpan')}</button></form>`;
  bindFinancialPickers(sheet);
  bindFxPreview(sheet);
  $('[data-close]', sheet).onclick = () => sheet.close();
  $('#wallet-debt-link',sheet).onclick=()=>{sheet.close();openLoanSheet(null);};
  $('#wbal', sheet).oninput = (e) => { const d = e.target.value.replace(/\D/g, ''); e.target.value = d ? num(Number(d)) : ''; };
  $('#wf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const name = walletNameFromPicker($('#wname', sheet));
    if (!name) return void ($('#werr', sheet).textContent = tr('Nama dompet wajib diisi.'));
    if ([...allWallets().map(([w]) => w), ...state.privateWallets].some((w) => w.toLowerCase() === name.toLowerCase())) return void ($('#werr', sheet).textContent = tr('Dompet ini sudah ada.'));
    const bal = Number($('#wbal', sheet).value.replace(/\D/g, '')) || 0;
    const privateWallet = familyWorkspace && $('#wprivate', sheet)?.checked;
    if (privateWallet) {
      state.privateWallets.push(name);
      await cloud.savePrivateWallets(state.privateWallets);
    } else {
      state.extraWallets.push(name);
      await db.setKV('wallets', state.extraWallets);
      cloud.saveMeta();
    }
    if (bal) await saveTx({ id: newId(), createdAt: Date.now(), type: 'income', amount: bal, date: today(), category: 'Saldo Awal', subcategory: 'Saldo Awal', wallet: name, toWallet: '', note: tr('Saldo awal'), ...(privateWallet ? { privacy: 'private' } : {}) });
    sheet.close();
    toast(tr('Dompet ditambahkan'));
    render();
  };
  sheet.showModal();
  $('[data-wallet-type]',sheet).focus();
}
