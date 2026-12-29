import { demo } from '../config/demo.js';
import { captureLocalEnabled } from '../config/capture.js';
import { captureLedgerId } from '../features/capture-protocol.js';
import { requiredPlan } from '../config/edition.js';
import { Z } from '../config/zakat-config.js';
import { givingFields, incomeResult } from '../features/giving.js';
import { tracking, observe } from '../features/zakat.js';
import { cleanGiving } from '../core/tracker-data.js';
import { eventCount } from '../services/metrics.js';
import { formatInput as fmtAmount } from '../core/format.js';
// Add / edit transaction sheet: type tabs, quick date chips, amount with calculator,
// wallet and category chips (most used first, "Semua" for the rest), note and tags.
import { addToGoal } from '../features/goals-model.js';
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { lang, locale, t as tr } from '../core/i18n.js';
import { parseQuickTransaction, parseQuickBatch, suggestQuickTransaction } from '../features/quick-transaction.js';
import { colorOf, iconOf, initials, isHidden, walletIcon, money, monthName, num, shiftDay, shiftMonth, today, avText } from '../core/format.js';
import { LIMITS, calendarDate } from '../core/sanitize.js';
import { parseCsvRows } from '../core/csv.js';
import { normalizeDate, newId } from '../core/model.js';
import { allWallets, isAdjustment, privateEntry, sortItems, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { checkBudgets } from '../features/budget-alerts.js';
import { budgetRows, hasBudget, statusClass } from '../features/budget-model.js';
import { catGroups, catOf, catSubs, ensureCats, SYSTEM_CATS } from '../features/categories.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

// the four tabs; "Tabungan" is stored as a transfer into a savings category
const MODES = [
  ['expense', 'Pengeluaran', 'arrowur', 'Tambah Pengeluaran'],
  ['income', 'Pemasukan', 'arrowdl', 'Tambah Pemasukan'],
  ['saving', 'Tabungan', 'piggy', 'Tambah Tabungan'],
  ['transfer', 'Transfer', 'swap', 'Tambah Transfer'],
];
const HINT = {
  saving: 'Pindahkan uang ke target tabunganmu',
  transfer: 'Transfer antar dompet atau pembayaran tagihan kartu kredit dan paylater',
};
const modeOf = (t) => (t.type !== 'transfer' ? t.type : catOf(t.category)?.type === 'transfer' ? 'saving' : 'transfer');
const typeOf = (mode) => (mode === 'saving' ? 'transfer' : mode);
const nowTime = () => new Date().toTimeString().slice(0, 5);
const SEP = '\u0001';

// ---------- calculator: + − × ÷ with precedence, no eval ----------
export function calc(expr) {
  const s = String(expr).replace(/[.\s]/g, '').replace(/,/g, '').replace(/[x×*]/gi, '*').replace(/[÷:/]/g, '/').replace(/[−–]/g, '-');
  if (s.length > 250) return 0;
  const tok = s.match(/\d+|[-+*/()]/g) || [];
  let i = 0;
  const peek = () => tok[i];
  const atom = () => {
    const x = tok[i++];
    if (x === '(') { const v = sum(); if (peek() === ')') i++; return v; }
    if (x === '-') return -atom();
    return Number(x) || 0;
  };
  const prod = () => { let v = atom(); while (peek() === '*' || peek() === '/') { const o = tok[i++]; const r = atom(); v = o === '*' ? v * r : r ? v / r : 0; } return v; };
  const sum = () => { let v = prod(); while (peek() === '+' || peek() === '-') { const o = tok[i++]; const r = prod(); v = o === '+' ? v + r : v - r; } return v; };
  const v = tok.length ? sum() : 0;
  return Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0;
}
const fmtExpr = (s) => String(s).replace(/[.,]/g, '').replace(/\d+/g, (d) => num(Number(d))).replace(/\s+/g, '');
const isExpr = (s) => /[-+x×*÷:/−]/i.test(String(s).replace(/^\s*-/, ''));

// Local parser never persists or calls AI. Single drafts open the normal sheet;
// multiple drafts use an explicit review and the existing atomic ledger commit.
export function openQuickTxSheet(initial = '') {
  if ($('#quick-tx-sheet') || $('#sheet').open) return;
  const session = cloud.sessionId(), workspace = db.workspaceKey();
  const trigger = document.activeElement;
  const l = (id, en) => lang === 'en' ? en : id;
  const d = document.createElement('dialog');
  d.id = 'quick-tx-sheet'; d.className = 'sheet quick-tx-dialog';
  d.setAttribute('aria-labelledby', 'quick-tx-title');
  const examples = [l('Belanja 50rb','Groceries 50k'), l('Kopi 18rb','Coffee 18k'), l('+ Gaji 5jt','+ Salary 5 million')];
  d.innerHTML = `<form class="sheet-in quick-tx-form" id="quick-tx-form" novalidate>
    <div class="grab"></div>
    <div class="sheet-head"><h2 id="quick-tx-title">${l("Catat cepat","Quick entry")}</h2><button type="button" class="icon-btn flat" data-quick-close aria-label="${tr("Tutup")}">${ic("close")}</button></div>
    <p class="muted small" id="quick-tx-help">${l("Ketik transaksi rupiah. Pisahkan hingga 5 transaksi dengan koma dan spasi, atau titik koma. Gunakan + untuk pemasukan. Periksa sebelum menyimpan.","Type transactions in rupiah. Separate up to 5 with comma and space, or semicolon. Use + for income. Review before saving.")}</p>
    <label class="quick-tx-field"><span class="flabel">${l("Catatan dan nominal","Note and amount")}</span><input id="quick-tx-input" class="quick-tx-input" type="text" maxlength="500" autocomplete="off" spellcheck="false" enterkeyhint="go" aria-describedby="quick-tx-help quick-tx-error" placeholder="${l("cth. belanja 50rb","e.g. groceries 50k")}"></label>
    <div class="quick-tx-examples" role="group" aria-label="${l('Contoh pencatatan','Entry examples')}"><span>${l('Coba contoh','Try an example')}</span>${examples.map(example => `<button type="button" class="chip" data-quick-example="${esc(example)}" aria-pressed="false">${esc(example)}</button>`).join('')}</div>
    <div class="quick-tx-preview" id="quick-tx-preview" role="status" aria-live="polite" aria-atomic="true"><span class="quick-tx-preview-mark">${ic('receipt')}</span><div><small>${l('Pratinjau','Preview')}</small><strong id="quick-tx-preview-result">${l('Nominal muncul di sini','Amount appears here')}</strong><span id="quick-tx-preview-note">${l('Draf saja, belum tersimpan.','Draft only, not saved.')}</span></div></div>
    <p class="quick-tx-local small">${ic("lock")}${l("Diproses di perangkat, tanpa AI. Belum ada transaksi tersimpan.","Processed on this device, without AI. Nothing has been saved.")}</p>
    <p class="error" id="quick-tx-error" role="alert"></p><div class="quick-tx-actions"><button type="submit" class="btn primary block">${l("Periksa detail","Review details")}${ic("right")}</button><button type="button" class="btn ghost block" id="quick-tx-full">${l('Formulir lengkap','Full transaction form')}</button></div>
  </form>`;
  const input = $('#quick-tx-input', d), err = $('#quick-tx-error', d);
  let continuing = false;
  d.onclose = () => { d.remove(); if (!continuing) (trigger?.isConnected ? trigger : $('#tx-quick'))?.focus({ preventScroll: true }); };
  d.onclick = e => { if (e.target === d) d.close(); };
  $('[data-quick-close]', d).onclick = () => d.close();
  $$('[data-quick-example]', d).forEach(b => b.onclick = () => { input.value = b.dataset.quickExample; input.dispatchEvent(new Event('input')); input.focus(); });
  const fallback = l('Nominal muncul di sini','Amount appears here');
  const updatePreview = () => {
    const batch = parseQuickBatch(input.value, lang, allWallets().map(([w])=>w).filter(w=>!state.privateWallets.includes(w)));
    const parsed = batch.ok && batch.drafts.length===1 ? batch.drafts[0] : {ok:false};
    const panel = $('#quick-tx-preview', d);
    panel.dataset.kind = batch.ok && batch.drafts.length>1 ? 'batch' : parsed.ok ? parsed.mode : 'empty';
    const amount = parsed.ok ? (isHidden() ? l('Nominal disembunyikan','Amount hidden') : `Rp${num(parsed.amount)}`) : fallback;
    $('#quick-tx-preview-result', d).textContent = batch.ok && batch.drafts.length>1 ? l(batch.drafts.length+' transaksi',batch.drafts.length+' transactions') : amount;
    $('#quick-tx-preview-note', d).textContent = parsed.ok ? `${parsed.mode === 'income' ? tr('Pemasukan') : tr('Pengeluaran')} · ${l('Belum disimpan','Not saved')}` : l('Draf saja, belum tersimpan.','Draft only, not saved.');
    $$('[data-quick-example]', d).forEach(b => b.setAttribute('aria-pressed', String(input.value === b.dataset.quickExample)));
  };
  input.oninput = () => { err.textContent = ''; input.removeAttribute('aria-invalid'); updatePreview(); };
  $('#quick-tx-full', d).onclick = () => {
    if (session !== cloud.sessionId() || workspace !== db.workspaceKey()) { d.close(); return; }
    continuing = true; d.close(); d.remove(); openTxSheet(null);
  };
  $('#quick-tx-form', d).onsubmit = e => {
    e.preventDefault();
    if (session !== cloud.sessionId() || workspace !== db.workspaceKey()) { d.close(); return; }
    const batch = parseQuickBatch(input.value, lang, allWallets().map(([w])=>w).filter(w=>!state.privateWallets.includes(w)));
    if(batch.ok && batch.drafts.length>1){
      if(state.sharedWorkspace || cloud.isFamilyWorkspace()){err.textContent=l('Di ruang keluarga, gunakan satu transaksi setiap kali.','In a family workspace, enter one transaction at a time.');return;}
      continuing=true; d.close(); d.remove(); openQuickBatchReview(batch.drafts); return;
    }
    const parsed = batch.ok ? batch.drafts[0] : batch;
    if (!parsed.ok) {
      const errors = {
        amount: l("Masukkan satu nominal, misalnya 50rb.", "Enter one amount, for example 50k."),
        wallet:l('Dompet tidak ditemukan atau ambigu. Pilih nama dompet yang tepat.','Wallet not found or ambiguous. Use its exact name.'),
        batch:l('Pisahkan maksimal 5 transaksi, tanpa baris kosong.','Separate up to 5 transactions, without empty entries.'),
        multiple: l("Ditemukan beberapa angka. Catat satu transaksi saja, tanpa tanggal atau jumlah barang.", "Several numbers found. Enter one transaction, without a date or quantity."),
        format: l("Format nominal belum jelas. Coba 50000, 50.000, 50rb, atau 1,5jt.", "Amount is unclear. Try 50000, 50,000, 50k, or 1.5 million."),
        range: l("Nominal harus lebih dari nol dan dalam batas transaksi.", "Enter a positive amount within the transaction limit."),
        note: l("Tambahkan catatan, misalnya makan 25rb.", "Add a note, for example lunch 25k."),
        fullForm: l("Untuk transfer, tabungan, utang, pemberian, penyesuaian, atau tanggal lain, gunakan formulir transaksi biasa.", "For transfers, savings, debt, giving, adjustments, or other dates, use the regular transaction form."),
      };
      err.textContent = errors[parsed.code] || errors.format; input.setAttribute('aria-invalid', 'true'); input.focus(); return;
    }
    const preset = suggestQuickTransaction(parsed, { cats: state.cats, items: state.items, wallets: allWallets().map(([w]) => w), privateWallets: state.privateWallets });
    continuing = true;
    d.close(); d.remove();
    openTxSheet(null, { ...preset, ...(parsed.wallet?{wallet:parsed.wallet}:{}), quickReview: true });
    eventCount('quick_entry_prepared');
  };
  document.body.append(d); d.showModal(); input.focus();
  if(typeof initial==='string' && initial.trim()){input.value=initial;updatePreview();$('#quick-tx-form',d).requestSubmit();}
  eventCount('quick_entry_opened');
}

function openQuickBatchReview(drafts) {
  const sheet=$('#sheet'), workspace=db.workspaceKey(), session=cloud.sessionId();
  if(sheet.open||state.sharedWorkspace||cloud.isFamilyWorkspace())return;
  const l=(id,en)=>lang==='en'?en:id;
  const wallets=()=>allWallets().map(([w])=>w).filter(w=>!state.privateWallets.includes(w));
  const categoryPairs=mode=>state.cats.filter(g=>g.type===mode&&!g.hidden&&!SYSTEM_CATS.has(g.name)&&g.name!=='Berbagi')
      .flatMap(g=>[{category:g.name,sub:'',label:tr(g.name)},...(g.subs||[]).filter(s=>!s.hidden).map(s=>({category:g.name,sub:s.name,label:tr(g.name)+' · '+tr(s.name)}))]);
  const keys=p=>JSON.stringify([p.category,p.sub||'']);
  const preset=drafts;
  let saving=false;
  const row=(p,i)=>{
    const hint=suggestQuickTransaction(p,{cats:state.cats,items:state.items,wallets:wallets(),privateWallets:state.privateWallets});
    const wallet=p.wallet||hint.wallet, selected=JSON.stringify([hint.category,hint.subcategory||'']);
    return `<fieldset class="quick-batch-row" data-mode="${p.mode}"><legend>${i+1}. ${p.mode==='expense'?tr('Pengeluaran'):tr('Pemasukan')}</legend>
    <label>${tr('Catatan')}<input required maxlength="500" data-q-note value="${esc(p.note)}"></label>
    <label>${tr('Jumlah')} (Rp)<input required inputmode="numeric" pattern="[0-9]+" data-q-amount value="${p.amount}"></label>
    <label>${tr('Kategori')}<select required data-q-cat><option value="">${l('Pilih kategori','Choose category')}</option>${categoryPairs(p.mode).map(pair=>`<option value="${esc(keys(pair))}" ${keys(pair)===selected?'selected':''}>${esc(pair.label)}</option>`).join('')}</select></label>
    <label>${tr('Dompet')}<select required data-q-wallet><option value="">${l('Pilih dompet','Choose wallet')}</option>${wallets().map(w=>`<option value="${esc(w)}" ${w===wallet?'selected':''}>${esc(w)}</option>`).join('')}</select></label></fieldset>`;
  };
  sheet.innerHTML=`<form id="quick-batch-form" class="sheet-in quick-batch-form" novalidate><div class="grab"></div><div class="sheet-head"><h2>${l('Periksa transaksi','Review transactions')} (${drafts.length})</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="muted small">${l('Semua draf bertanggal hari ini. Periksa kategori, dompet dan nominal. Tidak ada yang disimpan sampai kamu menekan Simpan semua.','All drafts are dated today. Review category, wallet and amount. Nothing is saved until you press Save all.')}</p>
    <div class="quick-batch-rows">${preset.map(row).join('')}</div>
    <output id="quick-batch-total" aria-live="polite"></output><p id="quick-batch-error" class="error" role="alert"></p>
    <button class="btn primary block" type="submit">${l('Simpan semua','Save all')} (${drafts.length})</button>
    <button type="button" class="btn ghost block" data-cancel>${tr('Batal')}</button></form>`;
  const form=$('#quick-batch-form',sheet), err=$('#quick-batch-error',sheet), submit=$('[type=submit]',form);
  const close=()=>{if(!saving)sheet.close()};
  const cancel=e=>{if(saving)e.preventDefault()};
  sheet.addEventListener('cancel',cancel);
  sheet.addEventListener('close',()=>sheet.removeEventListener('cancel',cancel),{once:true});
  $('[data-close]',form).onclick=close;$('[data-cancel]',form).onclick=close;
  const totals=()=>{const amounts={expense:0,income:0};for(const row of $$('.quick-batch-row',form)){const value=$('[data-q-amount]',row).value;const n=Number(value);if(/^\d+$/.test(value)&&n>0&&n<=LIMITS.amount)amounts[row.dataset.mode]+=n;}$('#quick-batch-total',form).textContent=`${tr('Pengeluaran')}: ${money(amounts.expense)} · ${tr('Pemasukan')}: ${money(amounts.income)}`;};
  form.oninput=()=>{err.textContent='';totals()};totals();
  const date=today();
  form.onsubmit=async e=>{
    e.preventDefault();
    if(saving)return;
    const current=()=>workspace===db.workspaceKey()&&session===cloud.sessionId()&&!state.sharedWorkspace&&!cloud.isFamilyWorkspace();
    if(!current()||date!==today()){err.textContent=l('Ruang atau tanggal berubah. Buka kembali pencatatan.','Workspace or date changed. Reopen quick entry.');return;}
    if(state.items.length+drafts.length>LIMITS.items){err.textContent=tr('Terlalu banyak transaksi.');return;}
    const items=[];
    for(const row of $$('.quick-batch-row',form)){
      const type=row.dataset.mode, note=$('[data-q-note]',row).value.trim(), amountField=$('[data-q-amount]',row), amount=Number(amountField.value), wallet=$('[data-q-wallet]',row).value;
      const choice=categoryPairs(type).find(p=>keys(p)===$('[data-q-cat]',row).value);
      const noteCheck=parseQuickTransaction((type==='income'?'+ ':'- ')+note+' '+amount,lang);
      if(!note||note.length>500||!noteCheck.ok||!Number.isSafeInteger(amount)||amount<=0||amount>LIMITS.amount||!/^\d+$/.test(amountField.value)||!choice||!wallets().includes(wallet)){
        err.textContent=l('Periksa catatan, nominal rupiah bulat, kategori biasa dan dompet pada setiap baris.','Check note, whole-rupiah amount, regular category and wallet in every row.');row.scrollIntoView({block:'nearest'});return;
      }
      items.push({id:newId(),createdAt:Date.now()+items.length,source:'bulk',type,note,amount,category:choice.category,subcategory:choice.sub,wallet,toWallet:'',date,time:nowTime(),tags:[]});
    }
    saving=true;submit.disabled=true;
    const first=!state.items.length;
    try {await db.commitLedger(items,{insertOnly:true});}
    catch{if(current()&&form.isConnected){saving=false;submit.disabled=false;err.textContent=l('Belum tersimpan. Coba lagi.','Not saved. Try again.');}return;}
    if(!current())return;
    state.items.push(...items);sortItems();
    sheet.close();
    toast(l(items.length+' transaksi tersimpan. Patokan belanja dihitung ulang.',items.length+' transactions saved. Spending guide recalculated.'));
    render();
    cloud.putMany(items).then(saved=>{if(!saved&&current())toast(tr('Tersimpan lokal. Sinkronisasi cloud belum selesai.'))}).catch(()=>{if(current())toast(tr('Tersimpan lokal. Sinkronisasi cloud belum selesai.'))});
    eventCount('transaction_saved');if(first)eventCount('first_transaction_created');
    if(items.some(i=>i.type==='expense'))await checkBudgets();
  };
  sheet.showModal();
}

// ---------- add / edit ----------
export function openTxSheet(existing, preset = {}) {
  const capture=preset.nativeCapture;
  if(capture && (existing||!captureLocalEnabled()||typeof capture.ledgerId!=='string'||!capture.ledgerId.startsWith('capture-test-')||captureLedgerId(capture.ledgerId.slice(13))!==capture.ledgerId||typeof capture.canSave!=='function'||typeof capture.onSaved!=='function'))return;
  const sheet = $('#sheet');
  const session = cloud.sessionId();
  const workspace = db.workspaceKey();
  let submitting = false;
  if(!capture)ensureCats();
  const last = state.items.find((t) => !isAdjustment(t));
  const v = existing
    ? { tags: [], time: '', ...existing, mode: modeOf(existing), privacy: existing.privacy || 'shared' }
    : { mode: 'expense', date: today(), time: nowTime(), wallet: last?.wallet || allWallets()[0]?.[0] || '', category: '', subcategory: '', toWallet: '', note: '', amount: 0, tags: [], ...preset, privacy: 'shared' };
  const givingAllowed = () => !demo && !requiredPlan('zakat',state.startedFree);
  // Keep archived ZIS fields editable on existing records; ordinary Free expenses still work.
  if(!existing?.zis && !givingAllowed()){delete v.zis;delete v.recipient;delete v.asnaf;delete v.haulRef;}
  if (!v.mode) v.mode = modeOf({ type: v.type || 'expense', category: v.category });
  let amountText = v.amount ? num(v.amount) : '';
  const noteCounts = new Map();
  for (const t of state.items) {
    const note = String(t.note || '').trim();
    if (note) noteCounts.set(note, (noteCounts.get(note) || 0) + 1);
  }
  const noteSuggestions = [...noteCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .map(([note]) => note);
  const ui = { calc: false, all: false, more: { wallet: false, toWallet: false }, newWallet: '', newWalletPrivate: false, newSub: '', newCat: false, tagIn: false, fee: '', next: false };

  const walletList = (field) => {
    const names = allWallets().map(([w]) => w);
    if (cloud.isFamilyWorkspace()) names.push(...state.privateWallets.filter((w) => !names.includes(w)));
    const used = new Map();
    for (const t of state.items) if (!isAdjustment(t) && t[field]) used.set(t[field], (used.get(t[field]) || 0) + 1);
    const list = names.sort((a, b) => (used.get(b) || 0) - (used.get(a) || 0));
    if (v[field] && !list.includes(v[field])) list.unshift(v[field]);
    return list;
  };
  const mini = (name, wallet = false) => { const c = colorOf(name); return `<i class="mini" style="background:${c}22;color:${c}">${avText(name, wallet)}</i>`; };
  const chip = (attrs, label, on, extra = '') => `<button type="button" class="tchip ${extra}" ${attrs} aria-pressed="${!!on}">${label}</button>`;

  const walletChips = (field, label) => {
    let list = walletList(field);
    if (field === 'toWallet') list = list.filter((w) => w !== v.wallet);
    const top = list.slice(0, 2);
    if (v[field] && !top.includes(v[field])) top.unshift(v[field]);
    const shown = ui.more[field] ? list : top;
    const rest = list.length - shown.length;
    const adding = ui.newWallet === field;
    return `<div class="tsec"><span class="flabel">${tr(label)}</span><div class="tchips" id="tw-${field}">
      ${shown.map((w) => chip(`data-w="${esc(w)}" data-f="${field}"`, `${mini(w, true)}${esc(w)}`, v[field] === w)).join('')}
      ${rest > 0 ? chip(`data-more="${field}"`, `+${rest}`, false, 'more') : ''}
      ${ui.more[field] || !list.length ? (adding
        ? `<input class="tinline" id="tnew-${field}" autocomplete="off" placeholder="${tr('Nama dompet')}">
          ${cloud.isFamilyWorkspace() ? `<label class="tprivate-wallet"><input type="checkbox" id="tnew-wallet-private" ${ui.newWalletPrivate ? 'checked' : ''}><span>${tr('Dompet pribadi')}</span></label>` : ''}`
        : chip(`data-neww="${field}"`, `${ic('plus')}${tr('Dompet baru')}`, false, 'more')) : ''}
    </div></div>`;
  };

  // most used category + sub pairs for this type
  const topPairs = (type) => {
    const c = new Map();
    for (const t of state.items) {
      if (t.type !== type || isAdjustment(t) || SYSTEM_CATS.has(t.category) || !t.category) continue;
      const group = catOf(t.category);
      if (!group || group.hidden || group.type !== type || group.subs.some(s => s.name === t.subcategory && s.hidden)) continue;
      const k = t.category + SEP + (t.subcategory || '');
      c.set(k, (c.get(k) || 0) + 1);
    }
    let pairs = [...c.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    if (!pairs.length) pairs = catGroups(type).flatMap(g => {
      const subs = catSubs(g.name);
      return (subs.length ? subs : ['']).map(sub => g.name + SEP + sub);
    });
    return pairs;
  };
  const pairChip = (k) => {
    const [cat, sub] = k.split(SEP);
    const name = sub || cat;
    return chip(`data-pair="${esc(k)}" title="${esc(cat)}"`, `${mini(name)}${esc(name)}`, v.category === cat && (v.subcategory || '') === (sub || ''));
  };
  const curPair = () => (v.category ? v.category + SEP + (v.subcategory || '') : '');

  const categoryBlock = () => {
    const type = typeOf(v.mode);
    const label = v.mode === 'income' ? 'Sumber pemasukan' : 'Kategori';
    let top = topPairs(type).slice(0, 4);
    const cur = curPair();
    if (cur && !top.includes(cur)) top = [cur, ...top.slice(0, 3)];
    const groups = catGroups(type);
    const panel = ui.all ? `<div class="tall" id="tall">${groups.map((g) => `<div class="tall-g"><b>${esc(tr(g.name))}</b><div class="tchips">
        ${pairChip(g.name + SEP)}${catSubs(g.name).map((s) => pairChip(g.name + SEP + s)).join('')}
        ${ui.newSub === g.name
          ? `<input class="tinline" id="tnewsub" data-g="${esc(g.name)}" autocomplete="off" placeholder="${tr('Nama sub kategori')}">`
          : chip(`data-newsub="${esc(g.name)}"`, `${ic('plus')}${tr('Baru')}`, false, 'more')}
      </div></div>`).join('')}
      <div class="tall-g">${ui.newCat
        ? `<input class="tinline" id="tnewcat" autocomplete="off" placeholder="${tr('Nama kategori')}">`
        : `<button type="button" class="link-ish" id="tnewcat-btn">${ic('plus')} ${tr('Kategori baru…')}</button>`}</div>
    </div>` : '';
    return `<div class="tsec"><span class="flabel">${tr(label)}${v.mode === 'transfer' ? ` <small>${tr('(opsional)')}</small>` : ''}</span>
      <div class="tchips" id="tcats">${top.map(pairChip).join('')}${chip('id="tall-btn"', `${ic('grid')}${tr(ui.all ? 'Ringkas' : 'Semua')}`, ui.all, 'more')}</div>${panel}</div>`;
  };

  const savingBlock = () => {
    const groups = catGroups('transfer');
    const pairs = groups.flatMap((g) => catSubs(g.name).map((s) => g.name + SEP + s));
    const home = groups[0]?.name || 'Tabungan';
    for (const g of state.goals || []) if (!pairs.some((k) => k.split(SEP)[1] === g.name)) pairs.push(home + SEP + g.name);
    const cur = curPair();
    if (cur && !pairs.includes(cur)) pairs.unshift(cur);
    return `<div class="tsec"><span class="flabel">${tr('Target tabungan')}</span><div class="tchips" id="tcats">
      ${pairs.map(pairChip).join('')}
      ${ui.newSub === home
        ? `<input class="tinline" id="tnewsub" data-g="${esc(home)}" autocomplete="off" placeholder="${tr('Nama target')}">`
        : chip(`data-newsub="${esc(home)}"`, `${ic('plus')}${tr('Baru')}`, false, 'more')}
    </div></div>`;
  };

  const dateBlock = () => {
    const td = today(); const yd = shiftDay(td, -1);
    const other = v.date !== td && v.date !== yd;
    const otherLabel = other ? new Date(v.date + 'T00:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: v.date.slice(0, 4) === td.slice(0, 4) ? undefined : 'numeric' }) : '';
    return `<div class="tdates">
      ${chip(`data-d="${td}"`, tr('Hari ini'), v.date === td, 'dchip')}
      ${chip(`data-d="${yd}"`, tr('Kemarin'), v.date === yd, 'dchip')}
      <label class="tchip dchip ${other ? '' : 'icon'}" aria-pressed="${other}" title="${tr('Pilih tanggal')}">${ic('calendar')}${esc(otherLabel)}
        <input type="date" id="tdate" value="${v.date}" aria-label="${tr('Tanggal')}"></label>
      <label class="tchip dchip time" title="${tr('Waktu')}">${ic('clock')}<span>${v.time || '--:--'}</span>
        <input type="time" id="ttime" value="${v.time || ''}" aria-label="${tr('Waktu')}"></label>
    </div>`;
  };

  const pad = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '000', '0', '⌫', '+', 'C', '='];

  let drawing = false;
  const draw = () => {
    drawing = true; // removing a focused input fires change/blur; ignore those while redrawing
    const scroll = sheet.scrollTop;
    const mode = MODES.find((m) => m[0] === v.mode);
    const preview = ui.calc && isExpr(amountText) ? `= ${money(calc(amountText), { force: true })}` : '';
    const nextYm = shiftMonth(v.date.slice(0, 7), 1);
    sheet.innerHTML = `<form class="sheet-in txs" id="txf" ${capture?'data-native-capture="true"':''} novalidate><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(existing ? 'Ubah transaksi' : 'Transaksi baru')}</h2><span class="hd-acts">
        ${existing || demo || preset.shareReview || capture ? '' : `<button type="button" class="tscan" id="tscan" title="${tr('Isi otomatis dari foto struk')}">${ic('camera')}<span>${tr('Scan struk')}</span></button>`}
        <button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></span></div>
      ${capture ? `<p class="quick-tx-review small">${ic('lock')}${lang==='en'?'Android test draft. Check amount, date, category and wallet before saving.':'Draf uji Android. Periksa nominal, tanggal, kategori, dan dompet sebelum menyimpan.'}</p>` : ''}
      ${!existing && preset.shareReview ? `<p class="quick-tx-review small">${ic('lock')}${lang==='en'?'Shared proof: confirm details; original proof is not attached.':'Bukti dibagikan: konfirmasi detail; bukti asli tidak dilampirkan.'}</p>` : ''}
      ${!existing && preset.quickReview ? `<p class="quick-tx-review small">${ic("check")}${lang === "en" ? "Check type, amount, date, category and wallet before saving." : "Periksa jenis, nominal, tanggal, kategori dan dompet sebelum menyimpan."}</p>` : ''}
      ${v.receipt ? receiptBanner(v.receipt) : ''}
      <div class="ttabs" id="ttype" role="tablist">${MODES.filter(([k])=>!capture||k==='expense'||k==='income').map(([k, label, icon]) => `<button type="button" role="tab" data-v="${k}" class="m-${k}" aria-pressed="${v.mode === k}" aria-label="${tr(label)}" title="${tr(label)}"><span class="ti">${ic(icon)}</span><span class="tl">${tr(label)}</span></button>`).join('')}</div>
      ${HINT[v.mode] ? `<p class="thint m-${v.mode}">${ic('bulb')}<span>${tr(HINT[v.mode])}</span></p>` : ''}
      ${dateBlock()}
      <div class="tsec"><span class="flabel">${tr('Jumlah')}</span>
        <div class="amt-row"><label class="amt-box m-${v.mode}"><span>Rp</span><input id="tamount" inputmode="${ui.calc ? 'none' : 'numeric'}" autocomplete="off" placeholder="0" value="${esc(amountText)}" aria-label="${tr('Jumlah')}"></label>
          <button type="button" class="calc-btn" id="tcalc" aria-pressed="${ui.calc}" aria-label="${tr('Kalkulator')}" title="${tr('Kalkulator')}">${ic('calc')}</button></div>
        ${ui.calc ? `<p class="calc-prev" id="tprev">${preview}</p><div class="calcpad" id="tpad">${pad.map((k) => `<button type="button" data-k="${k}" class="${/[÷×−+=]/.test(k) ? 'op' : k === 'C' || k === '⌫' ? 'fn' : ''}${k === '=' ? ' eq' : ''}">${k}</button>`).join('')}</div>` : ''}
      </div>
      ${v.mode === 'expense' ? walletChips('wallet', 'Dari dompet') + (v.zis ? '' : categoryBlock()) + (givingAllowed() || existing?.zis ? givingFields(v) : `<p class="small muted">${lang==='en'?'Dedicated giving records require Premium; ordinary expenses remain available.':'Catatan pemberian khusus memerlukan Premium; pengeluaran biasa tetap tersedia.'}</p>`) + `<div id="timpact">${impactHtml(v, existing)}</div>` : ''}
      ${v.mode === 'income' ? walletChips('wallet', 'Ke dompet') + `<label class="tnext"><input type="checkbox" id="tnext" ${ui.next ? 'checked' : ''}><span><b>${tr('Terapkan ke periode berikutnya')}</b><small>${tr('Ini akan terhitung di {m}', { m: monthName(nextYm) })}</small></span></label>` + categoryBlock() : ''}
      ${v.mode === 'saving' || v.mode === 'transfer' ? walletChips('wallet', 'Dari dompet') + `<div class="tarrow">${ic('down')}</div>` + walletChips('toWallet', 'Ke dompet') : ''}
      ${v.mode === 'saving' ? savingBlock() : ''}
      <div class="tsec"><span class="flabel">${tr('Catatan')}</span><input class="input" id="tnote" list="tnote-list" value="${esc(v.note)}" autocomplete="off" placeholder="${tr('cth. nasi goreng')}">
        <datalist id="tnote-list">${noteSuggestions.map((note) => `<option value="${esc(note)}">`).join('')}</datalist></div>
      ${v.mode === 'transfer' && !existing ? `<div class="tsec"><span class="flabel">${tr('Biaya')} <small>${tr('(opsional)')}</small></span><label class="amt-box small"><span>Rp</span><input id="tfee" inputmode="numeric" autocomplete="off" placeholder="0" value="${esc(ui.fee)}" aria-label="${tr('Biaya')}"></label></div>` : ''}
      <div class="tsec"><span class="flabel">${tr('Tag')}</span><div class="tchips" id="ttags">
        ${v.tags.map((g) => `<span class="tchip tag on">#${esc(g)}<button type="button" data-untag="${esc(g)}" aria-label="${tr('Hapus')}">${ic('close')}</button></span>`).join('')}
        ${ui.tagIn ? `<input class="tinline" id="ttag-in" list="ttag-list" autocomplete="off" placeholder="${tr('Nama tag')}"><datalist id="ttag-list">${[...new Set(state.items.flatMap((t) => t.tags || []))].filter((g) => !v.tags.includes(g)).map((g) => `<option value="${esc(g)}">`).join('')}</datalist>`
          : chip('id="ttag-add"', `${ic('plus')}${tr('Tambah tag')}`, false, 'more')}
      </div></div>
      ${cloud.isFamilyWorkspace() ? `<label class="auto-copy tx-privacy"><span class="txt"><b>${tr('Simpan transaksi secara pribadi')}</b><small>${tr('Transaksi ini hanya terlihat di ruang pribadi Anda, tidak di workspace keluarga.')}</small></span>
        <span class="switch"><input type="checkbox" id="tprivate" ${v.privacy === 'private' || state.privateWallets.includes(v.wallet) || state.privateWallets.includes(v.toWallet) ? 'checked' : ''} ${state.privateWallets.includes(v.wallet) || state.privateWallets.includes(v.toWallet) ? 'disabled' : ''}><i></i></span></label>` : ''}
      <div class="tfoot"><p class="error" id="terr" role="alert"></p>
        <div class="actions">
          ${existing ? `<button type="button" class="btn danger icon-only" id="tdel" aria-label="${tr('Hapus')}" title="${tr('Hapus')}">${ic('trash')}</button><button type="button" class="btn ghost icon-only" id="tdup" aria-label="${tr('Duplikat')}" title="${tr('Duplikat')}">${ic('copy')}</button>` : ''}
          <button type="submit" class="btn primary">${tr(existing ? 'Simpan Perubahan' : mode[3])}</button>
        </div></div>
    </form>`;
    drawing = false;
    sheet.scrollTop = scroll;
    bind();
  };

  // read typed fields back into v before a redraw
  const read = () => {
    amountText = $('#tamount', sheet).value;
    v.amount = calc(amountText);
    v.date = $('#tdate', sheet).value || v.date;
    v.time = $('#ttime', sheet).value || v.time;
    v.note = $('#tnote', sheet).value.trim();
    if ($('#zis-to',sheet)) v.recipient=$('#zis-to',sheet).value.trim();
    if ($('#zis-asnaf',sheet)) v.asnaf=$('#zis-asnaf',sheet).value;
    if ($('#zis-haul',sheet)) v.haulRef=$('#zis-haul',sheet).value;
    if ($('#tprivate', sheet)) v.privacy = $('#tprivate', sheet).checked ? 'private' : 'shared';
    if ($('#tfee', sheet)) ui.fee = $('#tfee', sheet).value;
    if ($('#tnext', sheet)) ui.next = $('#tnext', sheet).checked;
    commitInputs();
  };
  const commitInputs = () => {
    const nw = ui.newWallet && $('#tnew-' + ui.newWallet, sheet)?.value.trim();
    if (nw) {
      v[ui.newWallet] = nw;
      if (ui.newWallet === 'wallet' && v.toWallet === nw) v.toWallet = '';
      if (cloud.isFamilyWorkspace() && ui.newWalletPrivate) {
        if (!state.privateWallets.includes(nw)) state.privateWallets.push(nw);
        v.privacy = 'private';
      }
      ui.newWalletPrivate = false;
      ui.newWallet = '';
    }
    const ns = $('#tnewsub', sheet);
    if (ns?.value.trim()) { v.category = ns.dataset.g; v.subcategory = ns.value.trim(); ui.newSub = ''; ui.all = false; }
    const nc = $('#tnewcat', sheet)?.value.trim();
    if (nc) { v.category = nc; v.subcategory = ''; ui.newCat = false; ui.all = false; }
    const tg = $('#ttag-in', sheet)?.value.trim().replace(/^#/, '');
    if (tg) { if (!v.tags.includes(tg)) v.tags = [...v.tags, tg]; }
  };
  const redraw = (focus) => { read(); draw(); if (focus) $(focus, sheet)?.focus(); };

  function bind() {
    const kind=$('#zis-kind',sheet);
    if (kind) kind.onchange=()=>{
      read();
      v.zis=kind.value;
      v.category=v.zis?'Berbagi':'';
      v.subcategory=Z.kategori[v.zis]||'';
      draw();
    };
    const on = (sel, fn, ev = 'click') => $$(sel, sheet).forEach((el) => el.addEventListener(ev, (e) => fn(el, e)));
    const amt = $('#tamount', sheet);
    amt.addEventListener('input', () => {
      const box = $('#timpact', sheet);
      if (box) queueMicrotask(() => { v.amount = calc(amt.value); box.innerHTML = impactHtml(v, existing); });
      if (ui.calc) { amt.value = fmtExpr(amt.value.replace(/[^\d.,+\-x×*/÷:−() ]/gi, '')); $('#tprev', sheet).textContent = isExpr(amt.value) ? `= ${money(calc(amt.value), { force: true })}` : ''; } else fmtAmount(amt);
    });
    amt.addEventListener('keydown', (e) => { if (ui.calc && e.key === '=' ) { e.preventDefault(); amt.value = num(calc(amt.value)); $('#tprev', sheet).textContent = ''; } });
    on('#ttype button', (b) => {
      if (v.mode === b.dataset.v) return;
      read();
      const fromType = typeOf(v.mode);
      v.mode = b.dataset.v;
      if (v.mode!=='expense') v.zis='';
      if (typeOf(v.mode) !== fromType || v.mode === 'saving' || v.mode === 'transfer') { v.category = ''; v.subcategory = ''; }
      ui.all = false; ui.newSub = '';
      draw();
    });
    on('[data-d]', (b) => { read(); v.date = b.dataset.d; draw(); });
    const dateIn = $('#tdate', sheet);
    dateIn.addEventListener('click', () => { try { dateIn.showPicker(); } catch {} });
    dateIn.addEventListener('change', () => { if (dateIn.value) redraw(); });
    const timeIn = $('#ttime', sheet);
    timeIn.addEventListener('click', () => { try { timeIn.showPicker(); } catch {} });
    timeIn.addEventListener('change', () => { $('.time span', sheet).textContent = timeIn.value || '--:--'; });
    $('#tcalc', sheet).onclick = () => {
      read();
      ui.calc = !ui.calc;
      amountText = ui.calc ? (v.amount ? num(v.amount) : '') : v.amount ? num(v.amount) : '';
      draw();
      if (ui.calc) $('#tamount', sheet).focus();
    };
    on('#tpad button', (b) => {
      const k = b.dataset.k;
      let s = amt.value;
      if (k === 'C') s = '';
      else if (k === '⌫') s = s.slice(0, -1);
      else if (k === '=') s = String(calc(s) || '');
      else if (/[÷×−+]/.test(k)) s = s.replace(/[÷×−+]\s*$/, '') + (s ? k : '');
      else s += k;
      amt.value = fmtExpr(s);
      $('#tprev', sheet).textContent = isExpr(s) ? `= ${money(calc(s), { force: true })}` : '';
    });
    on('[data-w]', (b) => {
      read();
      const f = b.dataset.f;
      v[f] = b.dataset.w;
      if (f === 'wallet' && v.toWallet === v.wallet) v.toWallet = '';
      if (cloud.isFamilyWorkspace() && state.privateWallets.includes(b.dataset.w)) v.privacy = 'private';
      draw();
    });
    on('[data-more]', (b) => { read(); ui.more[b.dataset.more] = true; draw(); });
    on('[data-neww]', (b) => { read(); ui.newWallet = b.dataset.neww; draw(); $('#tnew-' + ui.newWallet, sheet)?.focus(); });
    $('#tnew-wallet-private', sheet)?.addEventListener('change', (e) => { ui.newWalletPrivate = e.target.checked; });
    on('[data-pair]', (b) => {
      read();
      const [cat, sub] = b.dataset.pair.split(SEP);
      const same = v.category === cat && (v.subcategory || '') === sub;
      v.category = same && v.mode === 'transfer' ? '' : cat;
      v.subcategory = same && v.mode === 'transfer' ? '' : sub;
      ui.all = false;
      draw();
    });
    $('#tall-btn', sheet)?.addEventListener('click', () => { read(); ui.all = !ui.all; ui.newSub = ''; ui.newCat = false; draw(); });
    on('[data-newsub]', (b) => { read(); ui.newSub = b.dataset.newsub; draw(); $('#tnewsub', sheet)?.focus(); });
    $('#tnewcat-btn', sheet)?.addEventListener('click', () => { read(); ui.newCat = true; draw(); $('#tnewcat', sheet)?.focus(); });
    $('#ttag-add', sheet)?.addEventListener('click', () => { read(); ui.tagIn = true; draw(); $('#ttag-in', sheet)?.focus(); });
    on('[data-untag]', (b) => { read(); v.tags = v.tags.filter((g) => g !== b.dataset.untag); draw(); });
    // Enter in an inline input commits it instead of submitting the form
    on('.tinline', (el, e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const tag = el.id === 'ttag-in';
      read();
      if (tag) ui.tagIn = !!el.value.trim(); // keep the box open for the next tag
      draw();
      if (tag && ui.tagIn) $('#ttag-in', sheet)?.focus();
    }, 'keydown');
    on('.tinline', (el) => { if (!drawing && el.id !== 'ttag-in' && el.value.trim()) redraw(); }, 'change');
    if ($('#tfee', sheet)) $('#tfee', sheet).addEventListener('input', (e) => fmtAmount(e.target));
    $('#tnext', sheet)?.addEventListener('change', (e) => { ui.next = e.target.checked; });
    $('[data-close]', sheet).onclick = () => sheet.close();
    $('#tscan', sheet)?.addEventListener('click', () => import('../features/receipt/scan.js').then((m) => m.openScanSheet()));
    $('#txf', sheet).addEventListener('submit', submit);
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
      openTxSheet(null, { ...rest, date: today(), time: nowTime() });
    });
  }

  async function submit(e) {
    e.preventDefault();
    if (submitting || session !== cloud.sessionId() || workspace !== db.workspaceKey() || (preset.shareReview||capture) && (demo || state.sharedWorkspace || cloud.isFamilyWorkspace()) || capture && (!captureLocalEnabled()||!capture.canSave())) return;
    read();
    const err = $('#terr', sheet);
    const fail = (m) => { err.textContent = tr(m); err.scrollIntoView({ block: 'nearest' }); };
    const type = typeOf(v.mode);
    if(capture && !['expense','income'].includes(type))return fail(lang==='en'?'Only income or expense can be saved from an Android test draft.':'Draf Android uji hanya untuk pemasukan atau pengeluaran.');
    if (!Number.isSafeInteger(v.amount) || v.amount <= 0) return fail('Jumlah harus lebih dari 0.');
    if (v.amount > LIMITS.amount) return fail('Nominal melebihi batas.');
    if (v.note.length > 500) return fail('Keterangan maksimal 500 karakter.');
    if (v.wallet.length > LIMITS.text || v.toWallet.length > LIMITS.text) return fail('Nama dompet terlalu panjang.');
    if (!calendarDate(v.date)) return fail('Tanggal wajib diisi.');
    if (!v.wallet) return fail('Pilih dompet.');
    if (type === 'transfer' && (!v.toWallet || v.toWallet === v.wallet)) return fail('Dompet asal dan tujuan tidak boleh sama.');
    if (v.mode === 'saving' && !v.category) return fail('Pilih target tabungan.');
    if (type !== 'transfer' && !v.category && !v.subcategory) return fail('Pilih kategori.');
    const date = v.mode === 'income' && ui.next ? shiftMonth(v.date.slice(0, 7), 1) + '-01' : v.date;
    const item = {
      ...(existing?.source === 'bulk' ? { source: 'bulk' } : {}),
      id: existing?.id || capture?.ledgerId || newId(), createdAt: existing?.createdAt || Date.now(),
      type, amount: v.amount, date, time: v.time || '', category: v.category, subcategory: v.subcategory,
      wallet: v.wallet, toWallet: type === 'transfer' ? v.toWallet : '', note: v.note, tags: v.tags,
      ...(cloud.isFamilyWorkspace() ? { privacy: v.privacy } : {}),
    };
    if (type==='expense' && v.zis) {
      if (!givingAllowed() && !existing?.zis) return fail(lang==='en'?'Dedicated giving records require Premium.':'Catatan pemberian khusus memerlukan Premium.');
      if (!v.recipient) return fail('Isi penerima atau kegiatan.');
      const giving=cleanGiving({...v,type});
      if (!giving.zis) return fail('Pilih salah satu dari delapan asnaf.');
      if (date>today()) return fail('Catat hanya pemberian yang sudah ditunaikan.');
      if (giving.haulRef && giving.haulRef>date) return fail('Tanggal haul tidak boleh setelah penunaian.');
      Object.assign(item,giving,{category:'Berbagi',subcategory:Z.kategori[giving.zis]});
    }
    const fee = v.mode === 'transfer' && !existing ? Number(String(ui.fee).replace(/\D/g, '')) : 0;
    if (state.items.length + (existing ? 0 : 1) + (fee ? 1 : 0) > LIMITS.items) return fail('Terlalu banyak transaksi.');
    if (!Number.isSafeInteger(fee) || fee > LIMITS.amount) return fail('Biaya transfer tidak valid.');
    if ((preset.shareReview||capture) && !existing) {
      // A repeated share can be legitimate; warn and let the owner decide.
      let latest;
      try { latest = await db.getAll(); } catch { return fail('Belum tersimpan. Coba lagi.'); }
      if (session !== cloud.sessionId() || workspace !== db.workspaceKey() || state.sharedWorkspace || cloud.isFamilyWorkspace() || !sheet.open || e.target!==$('#txf',sheet) || submitting) return;
      if (latest.some(t=>t.date===item.date && t.type===item.type && t.amount===item.amount && t.wallet===item.wallet) && !confirm(lang==='en'?'A matching date, amount, type and wallet already exists. Save another transaction?':'Tanggal, nominal, jenis dan dompet sama sudah tercatat. Simpan lagi?')) return;
    }
    if(capture&&(!captureLocalEnabled()||!capture.canSave()))return;
    const goal = v.mode === 'saving' && !existing && !privateEntry(item) &&
      state.goals.find(g => g.name === v.subcategory);
    const showImpact=givingAllowed() && !existing && type==='income' && !state.sharedWorkspace && state.settings.zakat!==false;
    const before=showImpact?tracking().wealth:0;
    const first=!state.items.length;
    submitting = true;
    try {
      await saveTx(item, existing, { fee, goal });
    } catch (error) {
      submitting = false;
      err.textContent = tr('Gagal menyimpan: {error}', { error: error.message || String(error) });
      err.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (session !== cloud.sessionId() || workspace !== db.workspaceKey()) return;
    if(capture && captureLocalEnabled() && capture.canSave())try{await capture.onSaved(item);}catch{/* A durable save is not rolled back by an ACK failure. */}
    if (session !== cloud.sessionId() || workspace !== db.workspaceKey()) return;
    if(capture&&!capture.canSave()&&!$('#txf[data-native-capture]',sheet)) {render();return;}
    sheet.close();
    toast(goal ? tr('Ditambahkan ke target {g}', { g: goal.name }) : tr(existing ? 'Transaksi diperbarui' : 'Transaksi disimpan'));
    render();
    if (item.privacy !== 'private' && item.type === 'expense') checkBudgets(item.date.slice(0, 7), item);
    if (!existing) eventCount('transaction_saved');
    if (first) eventCount('first_transaction_created');
    if (item.zis && !existing) eventCount('zis_recorded');
    if (showImpact) incomeResult(sheet,openTxSheet,before,item.wallet);
  }

  draw();
  sheet.showModal();
  if (!existing) $('#tamount', sheet).focus();
}

export function openBulkTxSheet() {
  const workspace = db.workspaceKey();
  const session = cloud.sessionId();
  const desktop = matchMedia('(min-width: 900px)');
  if (!desktop.matches) return;
  const sheet = $('#sheet');
  ensureCats();
  const last = state.items.find(t => !isAdjustment(t) && !(state.sharedWorkspace && privateEntry(t)));
  const wallets = allWallets().filter(([name]) => !state.sharedWorkspace || !state.privateWallets.includes(name));
  const defaultWallet = last?.wallet || '';
  const defaultDate = today();
  let nextRowId = 8;
  const categoryOptions = (mode) => {
    const type = mode === 'saving' ? 'transfer' : mode;
    const groups = catGroups(type).filter((g) => !SYSTEM_CATS.has(g.name));
    const pairs = groups.flatMap((group) => {
      const subs = catSubs(group.name);
      if (mode === 'saving') return subs.map((sub) => [group.name, sub]);
      return [[group.name, ''], ...subs.map((sub) => [group.name, sub])];
    });
    const home = groups[0]?.name || 'Tabungan';
    const goalPairs = mode === 'saving' ? (state.goals || [])
      .filter((goal) => !pairs.some(([, sub]) => sub === goal.name))
      .map((goal) => [home, goal.name]) : [];
    return [...pairs, ...goalPairs].map(([category, sub]) => ({
      category, sub, label: sub ? tr(sub) + ' · ' + tr(category) : tr(category)
    }));
  };
  const choices = Object.fromEntries(['expense','income','saving'].map(mode => [mode, categoryOptions(mode)]));
  function findCategory(mode, value) {
    const query = value.trim().toLowerCase();
    if (!query) return;
    const matches = choices[mode]?.filter(({ category, sub, label }) =>
      [label, sub || category, tr(sub || category)].some(name => name.toLowerCase() === query));
    if (matches?.length === 1) return matches[0];
  }
  const rowMarkup = (id) => `<section class="bulk-row" data-row="${id}">
    <label class="field bulk-cell" data-label="${tr('Tanggal')}"><span>${tr('Tanggal')}</span><input data-date type="date" value="${defaultDate}" aria-label="${tr('Tanggal')}"></label>
    <label class="field bulk-cell bulk-cell-note" data-label="${tr('Catatan')}"><span>${tr('Catatan')}</span><input data-note autocomplete="off" placeholder="${tr('mis. Belanja sayur')}" aria-label="${tr('Catatan')}"></label>
    <div class="field bulk-cell bulk-target-cell">
      <input data-category-pair list="bulk-expense" autocomplete="off" placeholder="${tr('Cari kategori')}" aria-label="${tr('Kategori')}">
      <input data-to-wallet list="bulk-wallet-list" placeholder="${tr('Ke dompet')}" aria-label="${tr('Ke dompet')}" hidden>
    </div>
    <label class="field bulk-cell" data-label="${tr('Dompet')}"><span>${tr('Dompet')}</span><input data-wallet list="bulk-wallet-list" value="${esc(defaultWallet)}" autocomplete="off" placeholder="${tr('Pilih atau ketik')}" aria-label="${tr('Dompet')}"></label>
    <label class="field bulk-cell" data-label="${tr('Jumlah')}"><span>${tr('Jumlah')}</span><div class="bulk-amount"><span>Rp</span><input data-amount inputmode="numeric" autocomplete="off" placeholder="0" aria-label="${tr('Jumlah')}"></div></label>

    <div class="bulk-row-head">
      <select data-type title="${tr('Tipe transaksi')}" aria-label="${tr('Tipe transaksi')}">
        <option value="expense">${tr('− Keluar')}</option><option value="income">${tr('+ Masuk')}</option>
        <option value="saving">${tr('Tabung')}</option><option value="transfer">Transfer</option>
      </select>
      <button type="button" data-copy title="${tr('Duplikasi')}" aria-label="${tr('Duplikasi')}">${ic('copy')}</button>
      <button type="button" data-remove-row title="${tr('Hapus')}" aria-label="${tr('Hapus')}">${ic('trash')}</button>
    </div>
  </section>`;
  const renumberRows = () => $$('.bulk-row', sheet).forEach((row, i) => {
    row.ariaLabel = tr('Baris {n}', { n: i + 1 });
    $('[data-remove-row]', row).disabled = row.parentElement.childElementCount === 1;
  });
  const updateRowMode = (row) => {
    const mode = $('[data-type]', row).value;
    const category = $('[data-category-pair]', row);
    const toWallet = $('[data-to-wallet]', row);
    category.hidden = mode === 'transfer';
    toWallet.hidden = mode !== 'transfer' && mode !== 'saving';
    category.setAttribute('aria-label', tr(mode === 'saving' ? 'Target tabungan' : 'Kategori'));
    category.setAttribute('list', 'bulk-' + mode);
    category.value = '';
    if (mode !== 'transfer' && mode !== 'saving') toWallet.value = '';
    const targetCell = $('.bulk-target-cell', row);
    targetCell.dataset.label = tr(mode === 'transfer' ? 'Ke dompet' : mode === 'saving' ? 'Target / Ke dompet' : 'Kategori');
  };

  sheet.innerHTML = `<form class="sheet-in txs bulk-txs" id="bulk-txf" novalidate>
    <div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Input transaksi massal')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="small muted bulk-desktop-note">${tr('Perlebar jendela untuk melanjutkan input massal.')}</p>
    <p class="small muted bulk-help">${tr('Tempel 5 kolom dari Excel atau CSV sesuai urutan tabel. Enter untuk pindah sel. Baris kosong dilewati.')}</p>
    <div class="bulk-table-wrap"><div class="bulk-table">
      <div class="bulk-table-head"><span>${tr('Tanggal')}</span><span>${tr('Keterangan')}</span><span>${tr('Kategori')}</span><span>${tr('Dompet')}</span><span>${tr('Nominal')}</span><span></span></div>
      <div class="bulk-rows" id="bulk-rows">${Array.from({length: nextRowId}, (_,i) => rowMarkup(i)).join('')}</div>
    </div></div>
    <datalist id="bulk-wallet-list">${wallets.map(([name,balance]) =>
      `<option value="${esc(name)}" label="${esc(walletIcon(name))} Rp ${isHidden() ? '•••••' : num(balance)}"></option>`).join('')}</datalist>
    ${Object.entries(choices).map(([mode,list]) => `<datalist id="bulk-${mode}">${list.map(entry =>
      `<option value="${esc(entry.label)}"></option>`).join('')}</datalist>`).join('')}
    <div class="bulk-summary"><button type="button" class="btn soft" id="bulk-add-row">${tr('+ Baris')}</button>
      <output id="bulk-total" aria-live="polite"></output></div>
    <div class="tfoot"><p class="error" id="bulk-error" role="alert"></p>
      <div class="actions"><button type="submit" class="btn primary">${tr('Simpan semua')}</button></div>
    </div>
  </form>`;
  renumberRows();

  const rows = $('#bulk-rows', sheet);
  const error = $('#bulk-error', sheet);
  function amountOf(text) {
    const value = text.trim().replace(/^Rp\s*/i, '');
    if (!/^(?:\d+|\d{1,3}(?:[.,]\d{3})+)(?:[.,]00)?$/.test(value)) return 0;
    const amount = Number(value.replace(/[.,]00$/, '').replace(/[.,]/g, ''));
    return amount <= 1e13 ? amount : 0;
  }
  function collect(validate = false) {
    const items = [];
    let firstError;
    for (const [index, row] of [...rows.children].entries()) {
      const value = key => $('[data-' + key + ']', row).value.trim();
      const mode = value('type');
      const date = value('date');
      const wallet = value('wallet');
      const toWallet = value('to-wallet');
      const note = value('note');
      const label = value('category-pair');
      const amount = amountOf(value('amount'));
      const pair = findCategory(mode, label);
      row.classList.remove('invalid');
      row.removeAttribute('title');
      if (!value('amount') && !label && !toWallet && !note && date === defaultDate &&
          mode === 'expense' && wallet === defaultWallet) continue;
      let problem;
      if (!calendarDate(date)) problem = ['date', tr('Isi tanggal yang valid.')];
      else if (mode !== 'transfer' && !pair) problem = ['category-pair', tr('Pilih kategori dari daftar.')];
      else if (note.length > 500) problem = ['note', tr('Keterangan maksimal 500 karakter.')];
      else if (wallet.length > LIMITS.text || toWallet.length > LIMITS.text) problem = ['wallet', tr('Nama dompet terlalu panjang.')];
      else if (!wallet) problem = ['wallet', tr('Pilih atau ketik dompet.')];
      else if (['saving','transfer'].includes(mode) && (!toWallet || toWallet === wallet))
        problem = ['to-wallet', tr('Pilih dompet tujuan berbeda.')];
      else if (!amount) problem = ['amount', tr('Masukkan nominal rupiah bulat positif.')];
      else if (cloud.isFamilyWorkspace() && [wallet,toWallet].some(w => state.privateWallets.includes(w)))
        problem = ['wallet', tr('Catat dompet pribadi satu per satu.')];
      if (problem) {
        if (validate || row.dataset.checked) {
          row.dataset.checked = 'yes';
          row.classList.add('invalid');
          row.title = tr('Baris {n}', { n: index + 1 }) + ' · ' + problem[1];
          firstError ||= { message: row.title, target: $('[data-' + problem[0] + ']', row) };
        }
        continue;
      }
      items.push({ type: mode === 'saving' ? 'transfer' : mode, amount, date,
        category: pair?.category || '', subcategory: pair?.sub || '', wallet, toWallet, note, tags: [] });
    }
    const total = items.reduce((sum, t) => sum + t.amount, 0);
    $('#bulk-total', sheet).textContent = tr('{n} siap · Total Rp{total}', { n: items.length, total: num(total) });
    error.textContent = firstError?.message || '';
    if (validate && firstError) firstError.target.focus();
    return firstError ? null : items;
  }
  const append = () => {
    rows.insertAdjacentHTML('beforeend', rowMarkup(nextRowId++));
    return rows.lastElementChild;
  };
  rows.addEventListener('input', event => {
    const input = event.target;
    if (input.matches('[data-amount]') && !event.isComposing) {
      const typed = event.inputType === 'insertText' && /^\d$/.test(event.data);
      if (/^\d+$/.test(input.value) || ((typed || event.inputType?.startsWith('delete')) && /^[\d.,]+$/.test(input.value))) fmtAmount(input);
    }
    if (event.target.matches('[data-type]')) updateRowMode(event.target.closest('.bulk-row'));
    collect();
  });
  rows.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const row = button.closest('.bulk-row');
    if (button.hasAttribute('data-copy')) {
      const copy = row.cloneNode(true);
      copy.dataset.row = nextRowId++;
      $('[data-type]', copy).value = $('[data-type]', row).value;
      row.after(copy);
      $('[data-note]', copy).focus();
    } else row.remove();
    renumberRows();
    collect();
  });
  rows.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !event.target.matches('input') || event.isComposing) return;
    event.preventDefault();
    const inputs = $$('input:not([hidden])', rows);
    const next = inputs[inputs.indexOf(event.target) + 1];
    if (next) next.focus();
    else $('#bulk-add-row', sheet).click();
  });
  rows.addEventListener('paste', event => {
    const text = event.clipboardData.getData('text/plain');
    if (text.length > 1000000) {
      event.preventDefault();
      error.textContent = tr('Gunakan impor berkas untuk data besar.');
      return;
    }
    const data = parseCsvRows(text, text.includes('\t') ? '\t' : '');
    if (!data.length || (data.length === 1 && data[0].length < 5)) return;
    event.preventDefault();
    if (/^(tanggal|date)$/i.test(data[0][0])) data.shift();
    if (data.length > 1000) {
      error.textContent = tr('Gunakan impor berkas untuk data besar.');
      return;
    }
    if (data.some(cols => cols.length !== 5)) {
      error.textContent = tr('Tempel tepat 5 kolom sesuai urutan tabel.');
      return;
    }
    let row = event.target.closest('.bulk-row');
    const start = [...rows.children].indexOf(row);
    const targets = [...rows.children].slice(start, start + data.length);
    const occupied = targets.some(target => $$('input,select', target).some(field =>
      field.value !== (field.tagName === 'SELECT' ? 'expense' : field.defaultValue)));
    if (occupied && !confirm(tr('Timpa isi baris yang dipilih dengan transaksi pengeluaran?'))) return;
    for (const [date,note,category,wallet,amount] of data) {
      row ||= append();
      $('[data-type]', row).value = 'expense';
      updateRowMode(row);
      $('[data-date]', row).value = normalizeDate(date) || '';
      $('[data-note]', row).value = note;
      $('[data-category-pair]', row).value = category;
      $('[data-wallet]', row).value = wallet;
      $('[data-amount]', row).value = amount;
      row = row.nextElementSibling;
    }
    renumberRows();
    collect(true);
  });
  rows.addEventListener('blur', event => {
    if (!event.target.matches('[data-amount]')) return;
    const amount = amountOf(event.target.value);
    if (amount) event.target.value = num(amount);
  }, true);
  $('#bulk-add-row', sheet).onclick = () => {
    const row = append();
    renumberRows();
    $('[data-note]', row).focus();
  };
  collect();
  $('[data-close]', sheet).onclick = () => sheet.close();
  $('#bulk-txf', sheet).addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!desktop.matches) return;
    const saveButton = $('button[type="submit"]', sheet);
    const fail = (message, target) => {
      error.textContent = message;
      target?.focus();
      target?.scrollIntoView({ block: 'nearest' });
    };
    const items = collect(true);
    if (!items) return;
    if (!items.length) return fail(tr('Tambahkan setidaknya satu transaksi.'), $('[data-amount]', sheet));
    if (workspace !== db.workspaceKey() || session !== cloud.sessionId()) return fail(tr('Ruang data berubah.'));
    if (state.items.length + items.length > LIMITS.items) return fail(tr('Terlalu banyak transaksi.'));
    if (saveButton.disabled || !confirm(tr('Simpan {n} transaksi?', { n: items.length }))) return;
    items.forEach((item, index) => {
      item.id = newId();
      item.source = 'bulk';
      item.createdAt = Date.now() + index;
    });
    if (cloud.isFamilyWorkspace()) items.forEach((item) => { item.privacy = 'shared'; });

    error.textContent = '';
    saveButton.disabled = true;
    try {
      const goals = state.goals.map(g => ({ ...g }));
      let goalsChanged = false;
      for (const item of items) {
        if (item.type !== 'transfer' || !item.subcategory) continue;
        const goal = goals.find(g => g.name === item.subcategory);
        if (goal) {
          addToGoal(goal, item.amount, 'tx', item.id);
          goalsChanged = true;
        }
      }
      await db.commitLedger(items, { insertOnly: true, meta: goalsChanged ? { goals } : {} });
      if (workspace !== db.workspaceKey() || session !== cloud.sessionId()) return;
      state.items.push(...items);
      sortItems();
      if (goalsChanged) state.goals = goals;
      if (ensureCats() || goalsChanged) cloud.saveMeta();
    } catch (e) {
      saveButton.disabled = false;
      error.textContent = tr('Gagal menyimpan: {error}', { error: e?.message || String(e) });
      error.scrollIntoView({ block: 'nearest' });
      return;
    }
    sheet.close();
    cloud.putMany(items).then(saved => {
      if (!saved && session === cloud.sessionId()) toast(tr('Tersimpan lokal. Sinkronisasi cloud belum selesai.'));
    });
    toast(tr('{n} transaksi disimpan', { n: items.length }));
    render();
    if (items.some((item) => item.type === 'expense')) await checkBudgets();
    if (items.some((item) => item.type === 'income')) import('../features/notifications.js').then((m) => m.runChecks());
  });
  sheet.showModal();
  $('[data-amount]', sheet).focus();
}

export async function saveTx(item, existing, { fee = 0, goal } = {}) {
  const session = cloud.sessionId();
  const workspace = db.workspaceKey();
  const current = () => session === cloud.sessionId() && workspace === db.workspaceKey();
  const family = cloud.isFamilyWorkspace();
  if (family) item = { ...item, privacy: privateEntry(item) ? 'private' : 'shared' };
  const items = [item];
  if (fee) {
    const categories = catGroups('expense');
    const category = categories.find(g => g.name === 'Kebutuhan')?.name || categories[0]?.name || 'Kebutuhan';
    items.push({
      id: newId(), createdAt: item.createdAt + 1, type: 'expense', amount: fee,
      date: item.date, time: item.time, category, subcategory: tr('Biaya transfer'),
      wallet: item.wallet, toWallet: '', note: tr('Biaya transfer ke {w}', { w: item.toWallet }),
      tags: item.tags, ...(family ? { privacy: item.privacy } : {})
    });
  }
  if (family && item.privacy === 'private') {
    const personal = 'personal-' + cloud.currentUser().uid;
    if (state.privateWallets.includes(item.wallet) || state.privateWallets.includes(item.toWallet)) {
      await cloud.savePrivateWallets(state.privateWallets);
      if (!current()) return;
    }
    if (existing && existing.privacy !== 'private') {
      if (!navigator.onLine) throw new Error(tr('Sambungkan internet untuk memindahkan transaksi bersama ke ruang pribadi.'));
      if (!(await cloud.put(item, existing))) throw new Error(tr('Gagal memindahkan transaksi ke ruang pribadi.'));
      await db.putInNamespace(personal, item);
      if (!current()) return;
      await db.remove(existing.id);
      if (current()) state.items = state.items.filter(t => t.id !== existing.id);
    } else {
      await db.putManyInNamespace(personal, items);
      if (current()) cloud.putMany(items);
    }
    return;
  }
  const meta = {};
  if (goal) {
    meta.goals = state.goals.map(g => g === goal ? { ...g } : g);
    addToGoal(meta.goals.find(g => g.id === goal.id), item.amount, 'tx', item.id);
  }
  await db.commitLedger(items, { insertOnly: !existing, meta });
  if (!current()) return;
  if (goal) state.goals = meta.goals;
  const index = existing ? state.items.findIndex(t => t.id === existing.id) : -1;
  if (index >= 0) state.items[index] = item;
  else state.items.push(...items);
  sortItems();
  if (current() && !demo && !requiredPlan('zakat',state.startedFree) && !family && !state.zakat.tracker && !existing && item.type==='income') {
    await Promise.resolve(observe(true)).catch(()=>toast('Transaksi tersimpan. Pelacak belum tersimpan.'));
    if (!current()) return;
  }
  if (ensureCats() || goal) cloud.saveMeta();
  if (items.length > 1) cloud.putMany(items);
  else cloud.put(item, existing);
}
export async function removeTx(id) {
  const session = cloud.sessionId();
  const existing = state.items.find(t => t.id === id);
  if (!existing) return;
  if (cloud.isFamilyWorkspace() && existing.privacy === 'private') {
    await db.removeInNamespace('personal-' + cloud.currentUser().uid, id);
    if (session !== cloud.sessionId()) return;
  }
  await db.remove(id);
  if (session !== cloud.sessionId()) return;
  state.items = state.items.filter(t => t.id !== id);
  cloud.remove(id, existing);
}

// ---------- what this expense does to the budget and the wallet ----------
// Shown under the category for every expense, so a scanned receipt shows right away
// how much of "Belanja Harian" is left and what the bank / cash balance becomes.
function impactHtml(v, existing) {
  const ym = (v.date || today()).slice(0, 7);
  const amount = v.amount || 0;
  const parts = [];
  const rows = budgetRows(ym);
  const row = v.category && (rows.find((b) => b.key === `${v.category}::${v.subcategory || ''}`) || rows.find((b) => b.key === v.category));
  if (row) {
    // editing: the old amount is already in "spent"
    const counted = existing && existing.date.startsWith(ym) && existing.category === row.cat && (!row.sub || existing.subcategory === row.sub);
    const spent = row.spent - (counted ? existing.amount : 0);
    const after = row.amount - spent - amount;
    const pct = (spent + amount) / row.amount;
    parts.push(`<div class="ti-row"><span>${ic('target')}</span><div><b>${tr('Anggaran {s}', { s: esc(row.sub || row.cat) })}</b>
      <small>${tr('Sisa {a} dari {b}', { a: money(row.amount - spent), b: money(row.amount) })}${amount ? ` → <b class="${after < 0 ? 'neg' : ''}">${after < 0 ? tr('lebih {x}', { x: money(-after) }) : money(after)}</b>` : ''}</small>
      <span class="progress ${statusClass(pct)}"><i style="width:${Math.min(100, Math.round(pct * 100))}%"></i></span></div></div>`);
  } else if (v.category && hasBudget(ym)) {
    parts.push(`<div class="ti-row"><span>${ic('target')}</span><div><small>${tr('{s} belum punya anggaran di {m}', { s: esc(v.subcategory || v.category), m: monthName(ym) })}</small></div></div>`);
  }
  if (v.wallet) {
    const bal = new Map(allWallets()).get(v.wallet) || 0;
    const back = existing && existing.wallet === v.wallet ? existing.amount : 0;
    const now = bal + back;
    parts.push(`<div class="ti-row"><span>${ic('wallet')}</span><div><b>${tr('Saldo {w}', { w: esc(v.wallet) })}</b>
      <small>${money(now)}${amount ? ` → <b class="${now - amount < 0 ? 'neg' : ''}">${money(now - amount)}</b>` : ''}</small></div></div>`);
  }
  return parts.length ? `<div class="timpact">${parts.join('')}</div>` : '';
}

function receiptBanner(r) {
  const why = { history: 'kategori dari riwayatmu di toko ini', keyword: 'kategori ditebak dari isi struk', ai: 'dibaca Claude AI', budget: 'kategori dari anggaran bulan ini', guess: 'kategori tebakan, cek lagi', usage: 'kategori tebakan, cek lagi' }[r.reason] || '';
  const items = r.items || [];
  return `<div class="trcpt">${r.thumb ? `<img src="${r.thumb}" alt="">` : `<span class="ri">${ic('receipt')}</span>`}
    <div><b>${tr('Dari struk {m}', { m: esc(r.merchant || '') }).trim()}</b>
      <small>${[r.how === 'guess' ? tr('total perkiraan, cek lagi') : '', why && tr(why)].filter(Boolean).join(' · ')}</small>
      ${items.length ? `<details><summary>${tr('{n} item', { n: items.length })}</summary><ul>${items.map((i) => `<li><span>${esc(i.name)}</span><b>${num(i.amount)}</b></li>`).join('')}</ul></details>` : ''}
    </div></div>`;
}
