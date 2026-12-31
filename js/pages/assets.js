// Aset page: liquid / fixed assets, net worth.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr, locale, lang } from '../core/i18n.js';
import { main } from '../app.js';
import { colorOf, isHidden, money, today } from '../core/format.js';
import { newId } from '../core/model.js';
import { clamp01 } from '../core/periods.js';
import { allWallets, saveSettings, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { render, toast } from '../ui/shell.js';
import { openAdjustAll, openAssetSheet, openLoanSheet, openWalletActions, openWalletSheet } from './assets-sheets.js';
import { openTxSheet, saveTx } from './transaction-form.js';
import { resetFilter } from './transactions.js';
import { ic } from '../ui/icons.js';
import { financialLogo, financialBrand } from '../ui/financial-picker.js';
import { antamPrice, applyGold, DINAR_GRAMS, goldChange, goldPrice, goldValue, hasGoldAssets, refreshGold } from '../services/gold.js';

// ---------- assets (liquid, fixed, debts & receivables) ----------
export const ADJ = 'Penyesuaian Saldo';
export const ASSET_KINDS = [
  ['deposito', 'Deposito', 'likuid'], ['investasi', 'Saham & reksa dana', 'likuid'], ['emas', 'Emas', 'likuid'], ['kripto', 'Kripto', 'likuid'], ['likuid', 'Lainnya (likuid)', 'likuid'],
  ['properti', 'Properti & tanah', 'tetap'], ['kendaraan', 'Kendaraan', 'tetap'], ['elektronik', 'Elektronik & perabot', 'tetap'], ['lainnya', 'Lainnya (tetap)', 'tetap'],
];
export const GROUPS = { likuid: 'Aset likuid', tetap: 'Aset tetap' };
export const isLoan = (x) => x.kind === 'utang' || x.kind === 'piutang';
export const groupOf = (x) => x.group || ASSET_KINDS.find(([k]) => k === x.kind)?.[2] || 'tetap';
export const kindLabel = (k) => tr(ASSET_KINDS.find(([x]) => x === k)?.[1] || 'Lainnya');
export const assetIcon = { deposito: 'lock', investasi: 'chart', emas: 'spark', kripto: 'spark', likuid: 'drop', properti: 'home', kendaraan: 'swap', elektronik: 'phone', lainnya: 'box', piutang: 'file', utang: 'alert' };
export function netWorth() {
  const cash = allWallets().reduce((a, [, v]) => a + v, 0);
  const own = state.assets.filter((x) => !isLoan(x));
  const liquidOther = own.filter((x) => groupOf(x) === 'likuid').reduce((a, x) => a + x.value, 0);
  const fixed = own.filter((x) => groupOf(x) === 'tetap').reduce((a, x) => a + x.value, 0);
  const receivable = state.assets.filter((x) => x.kind === 'piutang').reduce((a, x) => a + x.value, 0);
  const debt = state.assets.filter((x) => x.kind === 'utang').reduce((a, x) => a + x.value, 0);
  const liquid = cash + liquidOther;
  return { cash, liquidOther, liquid, fixed, other: liquidOther + fixed, receivable, debt, total: liquid + fixed + receivable - debt };
}
export const saveAssets = async () => { await db.setKV('assets', state.assets); cloud.saveMeta(); };

// gold assets follow the daily market price (js/services/gold.js); returns true when a value changed
export async function syncGold(force = false) {
  // the price is also needed for the zakat nisab (85 g of gold)
  if (!force && !hasGoldAssets() && state.sharedWorkspace) return false;
  const fresh = await refreshGold(force);
  if (applyGold()) { await saveAssets(); return true; }
  return fresh;
}
const fmtPct = (p) => `${p >= 0 ? '▲' : '▼'} ${Math.abs(p * 100).toFixed(1).replace('.', locale().startsWith('id') ? ',' : '.')}%`;
export function goldLine() {
  const g = goldPrice();
  if (!g) return '';
  const ch = goldChange();
  const an = antamPrice();
  const d = new Date((an?.date || g.date) + 'T00:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  return `<div class="gold-line"><span class="gl-ic">${ic('spark')}</span><span class="gl-txt"><b>${tr('Harga emas {d}', { d })}</b><small>${an ? tr('Antam: jual {s} · buyback {b} /gram', { s: money(an.sell, { force: true }), b: an.buyback ? money(an.buyback, { force: true }) : '–' }) + (an.estimated ? ' (' + tr('perkiraan') + ')' : '') + (g.perGram ? '<br>' : '') : ''}${g.perGram ? tr('Pasar: {x}/gram (24K)', { x: money(g.perGram, { force: true }) }) : ''}${state.assets.some((a) => a.goldType === 'dinar') ? ' · ' + tr('dinar {x}/keping', { x: money(goldValue({ grams: DINAR_GRAMS, karat: 22 }), { force: true }) }) : ''}</small></span>
    ${ch ? `<span class="gl-ch ${ch >= 0 ? 'pos' : 'neg'}">${fmtPct(ch)}</span>` : ''}<button class="icon-btn flat" id="gold-refresh" aria-label="${tr('Perbarui harga emas')}">${ic('refresh')}</button></div>`;
}

export async function adjustWallet(wallet, actual, date = today()) {
  const cur = allWallets().find(([w]) => w === wallet)?.[1] || 0;
  const diff = Math.round(actual - cur);
  if (!diff) return false;
  const item = { id: newId(), createdAt: Date.now(), type: diff > 0 ? 'income' : 'expense', amount: Math.abs(diff), date,
    category: ADJ, subcategory: ADJ, wallet, toWallet: '', note: tr('Penyesuaian saldo') };
  await saveTx(item);
  return true;
}

// The existing #wallets deep link now opens a dedicated view of the same ledger.
export function renderWallets(page) {
  const l = (id,en) => lang==='en'?en:id;
  const wallets = allWallets();
  const total = wallets.reduce((sum,[,balance])=>sum+balance,0);
  const kind=name=>financialBrand(name)?.[2]||(/^(?:tunai|cash)(?:\b| · )/i.test(name)?'cash':/^(?:dompet digital|e-wallet|ewallet)\b/i.test(name)?'ewallet':/^bank\b/i.test(name)?'bank':'other');
  const kinds=[['all',l('Semua','All')],['bank',l('Bank','Banks')],['ewallet','E-wallet'],['cash',l('Tunai','Cash')],['other',l('Lainnya','Other')]];
  page.innerHTML = `<div class="wallet-workspace">
    <section class="hero wallet-daily-hero">
      <div class="wallet-daily-top"><span class="lbl">${l('Total saldo tercatat','Total recorded balance')}</span><span class="wallet-daily-count">${wallets.length} ${l('dompet','wallets')}</span></div>
      <strong class="big" id="wallet-daily-total">${money(total)}</strong>
      <div class="wallet-daily-bottom"><small>${l('Saldo buku, bukan patokan belanja aman.','Ledger balance, not a safe spending guide.')}</small><a href="#home">${l('Patokan harian','Daily guide')} ${ic('right')}</a></div>
    </section>
    <section class="card wallet-daily-list">
      <header><div><h2>${l('Kas & rekening','Cash & accounts')}</h2><small class="muted">${l('Tanpa koneksi bank langsung','No direct bank connection')}</small></div>
      <button type="button" class="btn primary" id="add-wallet">${ic('plus')}${l('Tambah dompet','Add wallet')}</button></header>
      ${wallets.length?`<div class="wallet-daily-tabs" role="group" aria-label="${l('Jenis dompet','Wallet types')}">${kinds.map(([key,label])=>`<button type="button" data-wallet-filter="${key}" aria-pressed="${key==='all'}">${label} <small>${key==='all'?wallets.length:wallets.filter(([name])=>kind(name)===key).length}</small></button>`).join('')}</div><div class="wallet-daily-grid">${wallets.map(([name,balance])=>`<article class="wallet-daily-card" data-wallet-kind="${kind(name)}"><button type="button" class="wallet-daily-name" data-wallet-manage="${esc(name)}"><span class="av">${financialLogo(name,ic('wallet'))}</span><span><b>${esc(name)}</b><small>${l('Saldo tercatat','Recorded balance')}</small></span><span class="wallet-daily-more">${ic('chev')}</span></button><strong class="wallet-daily-amount ${balance<0?'neg':''}">${money(balance)}</strong><div class="wallet-daily-actions"><button type="button" data-wallet-history="${esc(name)}">${ic('list')}${l('Riwayat','History')}</button><button type="button" data-wallet-entry="${esc(name)}">${ic('plus')}${l('Catat','Record')}</button></div></article>`).join('')}</div>`:`<div class="wallet-daily-empty"><span>${ic('wallet')}</span><h3>${l('Belum ada dompet','No wallets yet')}</h3><p>${l('Tambahkan uang tunai, rekening bank atau e-wallet.','Add cash, a bank account or an e-wallet.')}</p></div>`}
      <p class="wallet-filter-empty small muted" hidden>${l('Tidak ada dompet jenis ini.','No wallets of this type.')}</p>
      <footer><button type="button" class="link" id="adjust-all" ${wallets.length?'':'disabled'}>${ic('edit')}${tr('Sesuaikan saldo')}</button><a href="#assets" class="link">${l('Aset & kekayaan bersih','Assets & net worth')} ${ic('right')}</a></footer>
    </section></div>`;
  const tabs=$$('[data-wallet-filter]',page);
  tabs.forEach(b=>b.onclick=()=>{tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===b)));$$('[data-wallet-kind]',page).forEach(card=>card.hidden=b.dataset.walletFilter!=='all'&&card.dataset.walletKind!==b.dataset.walletFilter);const empty=$('.wallet-filter-empty',page);if(empty)empty.hidden=$$('[data-wallet-kind]:not([hidden])',page).length>0;});
  $('#add-wallet',page).onclick = openWalletSheet;
  $('#adjust-all',page).onclick = openAdjustAll;
  $$('[data-wallet-manage]',page).forEach(b=>b.onclick=()=>openWalletActions(b.dataset.walletManage));
  $$('[data-wallet-history]',page).forEach(b=>b.onclick=()=>{
    resetFilter(); state.filter.wallet=b.dataset.walletHistory; state.txView='list'; state.shown=120; location.hash='tx';
  });
  $$('[data-wallet-entry]',page).forEach(b=>b.onclick=()=>openTxSheet(null,{wallet:b.dataset.walletEntry}));
}

export const grpOpen = { cash: true, likuid: true, tetap: true, loan: true };
export function renderAssets(page) {
  const local = (id, en) => lang === 'en' ? en : id;
  const w = allWallets();
  const nw = netWorth();
  const own = state.assets.filter((x) => !isLoan(x));
  const liquid = own.filter((x) => groupOf(x) === 'likuid').sort((a, b) => b.value - a.value);
  const fixed = own.filter((x) => groupOf(x) === 'tetap').sort((a, b) => b.value - a.value);
  const loans = state.assets.filter(isLoan);
  const open = loans.filter((x) => x.value > 0).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const paid = loans.filter((x) => x.value <= 0);
  const hidden = isHidden();
  const gross = Math.max(0, nw.liquid) + nw.fixed + nw.receivable;
  const pct = (x) => (gross > 0 ? Math.max(0, x) / gross * 100 : 0);
  const dateShort = d => new Date(d).toLocaleDateString(locale(), { day:'numeric', month:'short', year:'numeric' });
  const dec = n => new Intl.NumberFormat(locale(), { maximumFractionDigits:3 }).format(n);
  const getGold = x => x.kind === 'emas' && x.grams > 0;
  const goldBasis = x => x.follow === false ? tr('nilai manual') :
    antamPrice() && (x.goldType || 'batangan') === 'batangan' && (x.karat || 24) === 24
      ? tr(x.basis === 'buyback' ? 'harga buyback Antam' : 'harga jual Antam') : tr('harga harian');
  const detailParts = x => {
    const result = [];
    if (getGold(x)) {
      // Quantity and purity can reveal the approximate value; keep them hidden along with the balance.
      if (!hidden) result.push(
        [local('Berat','Weight'), x.goldType==='dinar' ? local(dec(x.grams)+' g',dec(x.grams)+' g') : dec(x.grams)+' g'],
        ...(x.goldType==='dinar' ? [[local('Jumlah dinar','Dinar count'),dec(x.coins || x.grams / DINAR_GRAMS)]] : []),
        [local('Kadar','Purity'),(x.karat || 24)+'K']
      );
      result.push([local('Dasar penilaian','Valuation basis'),goldBasis(x)]);
      if (x.follow !== false && x.priceDate) result.push([local('Tanggal harga','Price date'),dateShort(x.priceDate+'T00:00:00')]);
    }
    if (x.updatedAt) result.push([local('Terakhir diperbarui','Last updated'),dateShort(x.updatedAt)]);
    return result;
  };
  const assetDetail = x => {
    if (!x) return '<div class="asset-empty-detail"><span class="asset-detail-icon">'+ic('box')+'</span><h2>'+local('Rincian aset','Asset details')+'</h2><p>'+local('Pilih atau tambah aset untuk melihat rinciannya.','Select or add an asset to see its details.')+'</p><button class="btn soft" type="button" data-detail-add>'+ic('plus')+local('Tambah aset','Add asset')+'</button></div>';
    const c = colorOf(x.name), ch = !hidden && getGold(x) && x.follow !== false ? goldChange(x) : 0;
    const lines = detailParts(x).map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('');
    return '<div class="asset-detail-heading"><span class="asset-detail-icon" style="background:'+c+'22;color:'+c+'">'+(x.kind==='deposito'||x.kind==='likuid'?financialLogo(x.name,ic(assetIcon[x.kind]||'box')):ic(assetIcon[x.kind]||'box'))+'</span><div><h2>'+esc(x.name)+'</h2><p>'+esc(tr(GROUPS[groupOf(x)]))+' · '+esc(kindLabel(x.kind))+'</p></div></div>'+
      '<div class="asset-detail-balance"><small>'+tr('Nilai saat ini')+'</small><strong>'+money(x.value)+'</strong>'+
      (ch?'<small class="'+(ch>=0?'pos':'neg')+'">'+fmtPct(ch)+' '+local('vs harga sebelumnya','vs previous price')+'</small>':'')+'</div>'+
      (lines?'<dl class="asset-detail-facts">'+lines+'</dl>':'')+
      '<button type="button" class="btn primary asset-edit" data-detail-edit>'+ic('edit')+local('Ubah aset','Edit asset')+'</button>';
  };
  const row = (x) => {
    const c = colorOf(x.name);
    const gold = getGold(x);
    const ch = !hidden && gold && x.follow !== false ? goldChange(x) : 0;
    const sm = gold && !hidden
      ? (x.goldType === 'dinar' ? tr('{n} keping dinar', { n: dec(x.coins || x.grams / DINAR_GRAMS) }) : dec(x.grams)+' g · '+(x.karat || 24)+'K') + ' · ' + goldBasis(x)
      : kindLabel(x.kind);
    return '<button type="button" class="wallet-card asset-pick-row" data-asset="'+esc(x.id)+'" aria-pressed="false"><span class="av" style="background:'+c+'22;color:'+c+'">'+(x.kind==='deposito'||x.kind==='likuid'?financialLogo(x.name,ic(assetIcon[x.kind]||'box')):ic(assetIcon[x.kind]||'box'))+'</span>'+
      '<span class="main"><span class="nm">'+esc(x.name)+'</span><span class="sm">'+esc(sm)+'</span></span>'+
      '<span class="val"><b>'+money(x.value)+'</b>'+(ch?'<small class="'+(ch>=0?'pos':'neg')+'">'+fmtPct(ch)+'</small>':'')+'</span><span class="asset-row-arrow">'+ic('chev')+'</span></button>';
  };
  const walletRow = ([name, v]) => {
    const c = colorOf(name);
    return '<button type="button" class="wallet-card" data-w="'+esc(name)+'"><span class="av" style="background:'+c+'22;color:'+c+'">'+financialLogo(name,ic('wallet'))+'</span>'+
      '<span class="main"><span class="nm">'+esc(name)+'</span></span><b class="'+(v<0?'neg':'')+'">'+money(v)+'</b><span class="asset-row-arrow">'+ic('chev')+'</span></button>';
  };
  const loanRow = (x) => {
    const debt = x.kind === 'utang';
    const overdue = x.value > 0 && x.due && x.due < today();
    const p = x.original ? clamp01(1 - x.value / x.original) : 0;
    const tone = debt?'expense':'income';
    return '<button type="button" class="wallet-card loan" data-loan="'+esc(x.id)+'"><span class="av" style="background:var(--'+tone+'-soft);color:var(--'+tone+')">'+ic(debt?'up':'down')+'</span>'+
      '<span class="main"><span class="nm">'+esc(x.name)+'</span><span class="sm"><span class="tagx '+(debt?'neg':'pos')+'">'+tr(debt?'Utang':'Piutang')+'</span>'+
      (x.value<=0?' · '+tr('Lunas'):x.due?' · <span class="'+(overdue?'neg':'')+'">'+tr(overdue?'Lewat tempo {d}':'Jatuh tempo {d}',{d:dateShort(x.due+'T00:00:00')})+'</span>':'')+'</span>'+
      (!hidden && x.original && x.value>0 && p>0?'<span class="progress" style="display:block;margin-top:6px"><i style="width:'+(p*100)+'%;background:var(--'+tone+')"></i></span>':'')+'</span>'+
      '<b class="'+(debt?'neg':'pos')+'">'+(x.value<=0?'—':debt?money(-x.value):money(x.value))+'</b><span class="asset-row-arrow">'+ic('chev')+'</span></button>';
  };
  const group = (key, icon, title, sub, total, body) => '<details class="grp" data-grp="'+key+'" '+(grpOpen[key]?'open':'')+'>'+
    '<summary><span class="gi">'+ic(icon)+'</span><span class="gt"><b>'+tr(title)+'</b><small>'+sub+'</small></span><span class="gv">'+total+'</span><span class="chev">'+ic('chev')+'</span></summary>'+
    '<div class="grp-body">'+body+'</div></details>';
  const composition = [
    ['l',tr('Likuid'),nw.liquid],['f',tr('Tetap'),nw.fixed],['r',tr('Piutang'),nw.receivable]
  ];
  const legend = composition.map(([tone,label,value])=>'<div><span><i class="asset-dot '+tone+'"></i>'+label+'</span><strong>'+money(value)+'</strong>'+
    (!hidden && gross>0?'<small>'+new Intl.NumberFormat(locale(),{maximumFractionDigits:1}).format(pct(value))+'%</small>':'')+'</div>').join('');
  page.innerHTML =
    '<div class="asset-workspace">'+
      '<div class="asset-main">'+
        '<section class="hero asset-hero"><div class="asset-hero-head"><div class="lbl">'+tr('Kekayaan bersih')+'</div><button type="button" class="asset-hero-add" data-hero-add>'+ic('plus')+local('Tambah aset','Add asset')+'</button></div>'+
          '<div class="big">'+money(nw.total)+'</div><div class="asset-hero-count">'+local('Kekayaan bersih, bukan saldo belanja.','Net worth, not spendable cash.')+'</div><div class="asset-hero-count">'+own.length+' '+local('aset','assets')+' · '+w.length+' '+local('dompet','wallets')+'</div>'+
        '</section>'+
        '<section class="card asset-composition"><div class="asset-composition-head"><h2>'+local('Komposisi aset','Asset composition')+'</h2>'+
          '<details class="asset-explain"><summary aria-label="'+local('Cara menghitung kekayaan bersih','How net worth is calculated')+'">'+ic('info')+'<span>'+local('Cara hitung','Calculation')+'</span></summary>'+
          '<div class="asset-explain-body"><p class="asset-total-formula">'+local('Aset likuid + aset tetap + piutang - utang','Liquid assets + fixed assets + receivables - debt')+'</p>'+
          '<p class="asset-history-note">'+local('Saldo dan nilai aset tercatat saat ini. Riwayat kekayaan bersih belum tersedia.','Current recorded balances and asset values. Net worth history is not available yet.')+'</p></div></details></div>'+
          (hidden?'<p class="asset-private-note">'+local('Nominal dan komposisi disembunyikan.','Amounts and composition are hidden.')+'</p>':
          gross>0?'<div class="asset-mix-label">'+local('Aset positif sebelum utang','Positive assets before debt')+'</div><div class="asset-mix" aria-hidden="true">'+composition.filter(([, ,v])=>pct(v)>0).map(([tone,,v])=>'<i class="'+tone+'" style="width:'+pct(v)+'%"></i>').join('')+'</div>':'')+
          '<div class="asset-legend">'+legend+'</div>'+
          '<div class="asset-debt-line"><span><i class="asset-dot d"></i>'+tr('Utang')+'</span><strong class="neg">'+money(nw.debt ? -nw.debt : 0)+'</strong></div>'+
        '</section>'+
        '<div class="overview-cards asset-cards">'+
          group('cash','wallet','Kas & rekening',w.length+' '+local('dompet','wallets'),money(nw.cash),
            '<div class="sub-head" id="asset-wallet-heading"><a class="link" href="#wallets">'+local('Kelola dompet','Manage wallets')+'</a><button class="link" id="adjust-all">'+tr('Sesuaikan saldo')+'</button></div>'+
            '<div class="list-gap">'+w.map(walletRow).join('')+'</div><div class="btn-row"><button class="btn ghost" id="add-wallet">'+ic('plus')+tr('Dompet')+'</button></div>')+
          group('likuid','drop','Aset likuid',liquid.length+' '+local('aset','assets'),money(nw.liquidOther),
            (liquid.length?(!hidden && liquid.some(x=>x.kind==='emas')?goldLine():'')+
              '<div class="list-gap">'+liquid.map(row).join('')+'</div>':'<p class="muted small">'+local('Belum ada aset likuid.','No liquid assets yet.')+'</p>')+
            '<div class="btn-row"><button class="btn ghost" data-new="likuid">'+ic('plus')+tr('Aset likuid')+'</button></div>')+
          group('tetap','box','Aset tetap',fixed.length+' '+local('aset','assets'),money(nw.fixed),
            '<div class="list-gap">'+(fixed.map(row).join('')||'<p class="asset-empty-state muted small">'+local('Belum ada aset tetap.','No fixed assets yet.')+'</p>')+'</div>'+
            '<div class="btn-row"><button class="btn ghost" data-new="tetap">'+ic('plus')+tr('Aset tetap')+'</button></div>')+
          group('loan','swap','Utang & Piutang',tr('{n} belum lunas',{n:open.length}),'<span class="'+(nw.receivable-nw.debt<0?'neg':'pos')+'">'+money(nw.receivable-nw.debt,{sign:true})+'</span>',
            '<div class="asset-loan-totals"><div><span>'+tr('Utang saya')+'</span><b class="neg">'+money(nw.debt)+'</b></div><div><span>'+tr('Piutang saya')+'</span><b class="pos">'+money(nw.receivable)+'</b></div></div>'+
            '<div class="list-gap">'+(open.map(loanRow).join('')||'<p class="asset-empty-state muted small">'+local('Belum ada utang atau piutang.','No debts or receivables yet.')+'</p>')+
            (paid.length?'<details class="paid"><summary>'+tr('Sudah lunas ({n})',{n:paid.length})+'</summary><div class="list-gap">'+paid.map(loanRow).join('')+'</div></details>':'')+'</div>'+
            '<div class="btn-row"><button class="btn ghost" data-newloan="1">'+ic('plus')+tr('Utang / piutang')+'</button></div>')+
        '</div>'+
      '</div>'+
      '<aside class="card asset-detail-panel" id="asset-detail-panel" aria-live="polite" aria-label="'+local('Rincian aset','Asset details')+'"></aside>'+
      '<dialog class="sheet asset-preview-dialog" id="asset-preview-dialog" aria-labelledby="asset-preview-title"><div class="sheet-in"><div class="grab"></div><div class="sheet-head"><h2 id="asset-preview-title">'+local('Rincian aset','Asset details')+'</h2><button type="button" class="icon-btn flat" data-preview-close aria-label="'+tr('Tutup')+'">'+ic('close')+'</button></div><div class="asset-detail-mobile"></div></div></dialog>'+
    '</div>';
  const detailPanel = $('#asset-detail-panel',page);
  const detailDialog = $('#asset-preview-dialog',page);
  const wide = () => matchMedia('(min-width:1150px)').matches;
  function showEditor(x,group) {
    // The existing editor preserves fields during internal redraws; start each new
    // interaction with a clean, closed sheet so an earlier asset's inputs cannot carry over.
    const editor=$('#sheet');
    if(editor && !editor.open) editor.replaceChildren();
    openAssetSheet(x,group);
  }
  function renderDetail(container,x) {
    container.innerHTML=assetDetail(x);
    $('[data-detail-add]',container)?.addEventListener('click',()=>showEditor(null,'likuid'));
    $('[data-detail-edit]',container)?.addEventListener('click',()=>{
      // Re-find the record at action time. Existing editor controls all changes.
      const current=state.assets.find(a=>a.id===x.id && !isLoan(a));
      if (!current) return;
      if(detailDialog.open) detailDialog.close();
      showEditor(current);
    });
  }
  function choose(x,{makeModal=false}={}) {
    const id=x?.id;
    $$('[data-asset]',page).forEach(b=>{
      const selected=wide() && b.dataset.asset===id;
      b.setAttribute('aria-pressed',String(selected));
    });
    renderDetail(detailPanel,x);
    if(makeModal) {
      renderDetail($('.asset-detail-mobile',detailDialog),x);
      detailDialog.showModal();
    }
  }
  // Selection stays in the current rendered page. A workspace/privacy render cannot retain stale details.
  choose(liquid[0] || fixed[0]);
  $('[data-preview-close]',detailDialog).onclick=()=>detailDialog.close();
  $$('details.grp', page).forEach((d) => d.addEventListener('toggle', () => { grpOpen[d.dataset.grp] = d.open; }));
  $$('[data-w]', page).forEach((b) => b.addEventListener('click', () => openWalletActions(b.dataset.w)));
  $('[data-hero-add]',page).onclick=()=>showEditor(null,'likuid');
  $('#add-wallet',page).onclick = openWalletSheet;
  $('#adjust-all',page).onclick = openAdjustAll;
  $$('[data-new]', page).forEach((b) => b.onclick = () => showEditor(null, b.dataset.new));
  $$('[data-newloan]', page).forEach((b) => b.onclick = () => openLoanSheet(null));
  $$('[data-asset]', page).forEach((b) => b.onclick = () => {
    const x=state.assets.find(a=>a.id===b.dataset.asset && !isLoan(a));
    if(x) choose(x,{makeModal:!wide()});
  });
  $$('[data-loan]', page).forEach((b) => b.onclick = () => openLoanSheet(state.assets.find((x) => x.id === b.dataset.loan)));
  $('#gold-refresh', page)?.addEventListener('click', async (e) => {
    e.currentTarget.classList.add('spin');
    const before = goldPrice()?.fetchedAt;
    await syncGold(true);
    render();
    toast(goldPrice() && goldPrice().fetchedAt !== before ? tr('Harga emas diperbarui') : tr('Harga emas belum bisa diambil. Coba lagi saat online.'));
  });
  // A stale gold price follows the existing fetch/refresh policy.
  if (hasGoldAssets()) syncGold().then((c) => { if (c && location.hash.slice(1) === 'assets') render(); });
}
