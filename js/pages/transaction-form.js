// Add / edit transaction sheet: type tabs, quick date chips, amount with calculator,
// wallet and category chips (most used first, "Semua" for the rest), note and tags.
import { addToGoal } from '../features/goals-model.js';
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { locale, t as tr } from '../core/i18n.js';
import { colorOf, iconOf, initials, money, monthName, num, shiftDay, shiftMonth, today, avText } from '../core/format.js';
import { newId } from '../core/model.js';
import { allWallets, isAdjustment, sortItems, state } from '../core/state.js';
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

// ---------- add / edit ----------
export function openTxSheet(existing, preset = {}) {
  const sheet = $('#sheet');
  const last = state.items.find((t) => !isAdjustment(t));
  const v = existing
    ? { tags: [], time: '', ...existing, mode: modeOf(existing), privacy: existing.privacy || 'shared' }
    : { mode: 'expense', date: today(), time: nowTime(), wallet: last?.wallet || '', category: '', subcategory: '', toWallet: '', note: '', amount: 0, tags: [], ...preset, privacy: 'shared' };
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
      if (type === 'transfer' && catOf(t.category)?.type !== 'transfer') continue;
      const k = t.category + SEP + (t.subcategory || '');
      c.set(k, (c.get(k) || 0) + 1);
    }
    let pairs = [...c.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    if (!pairs.length) pairs = catGroups(type).flatMap((g) => catSubs(g.name).map((s) => g.name + SEP + s));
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
        ${catSubs(g.name).map((s) => pairChip(g.name + SEP + s)).join('')}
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
    sheet.innerHTML = `<form class="sheet-in txs" id="txf" novalidate><div class="grab"></div>
      <div class="sheet-head"><h2>${tr(existing ? 'Ubah transaksi' : 'Transaksi baru')}</h2><span class="hd-acts">
        ${existing ? '' : `<button type="button" class="tscan" id="tscan" title="${tr('Isi otomatis dari foto struk')}">${ic('camera')}<span>${tr('Scan struk')}</span></button>`}
        <button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></span></div>
      ${v.receipt ? receiptBanner(v.receipt) : ''}
      <div class="ttabs" id="ttype" role="tablist">${MODES.map(([k, label, icon]) => `<button type="button" role="tab" data-v="${k}" class="m-${k}" aria-pressed="${v.mode === k}" aria-label="${tr(label)}" title="${tr(label)}"><span class="ti">${ic(icon)}</span><span class="tl">${tr(label)}</span></button>`).join('')}</div>
      ${HINT[v.mode] ? `<p class="thint m-${v.mode}">${ic('bulb')}<span>${tr(HINT[v.mode])}</span></p>` : ''}
      ${dateBlock()}
      <div class="tsec"><span class="flabel">${tr('Jumlah')}</span>
        <div class="amt-row"><label class="amt-box m-${v.mode}"><span>Rp</span><input id="tamount" inputmode="${ui.calc ? 'none' : 'numeric'}" autocomplete="off" placeholder="0" value="${esc(amountText)}" aria-label="${tr('Jumlah')}"></label>
          <button type="button" class="calc-btn" id="tcalc" aria-pressed="${ui.calc}" aria-label="${tr('Kalkulator')}" title="${tr('Kalkulator')}">${ic('calc')}</button></div>
        ${ui.calc ? `<p class="calc-prev" id="tprev">${preview}</p><div class="calcpad" id="tpad">${pad.map((k) => `<button type="button" data-k="${k}" class="${/[÷×−+=]/.test(k) ? 'op' : k === 'C' || k === '⌫' ? 'fn' : ''}${k === '=' ? ' eq' : ''}">${k}</button>`).join('')}</div>` : ''}
      </div>
      ${v.mode === 'expense' ? walletChips('wallet', 'Dari dompet') + categoryBlock() + `<div id="timpact">${impactHtml(v, existing)}</div>` : ''}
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
  const fmtAmount = (el) => { const d = el.value.replace(/\D/g, ''); el.value = d ? num(Number(d)) : ''; };

  function bind() {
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
    read();
    const err = $('#terr', sheet);
    const fail = (m) => { err.textContent = tr(m); err.scrollIntoView({ block: 'nearest' }); };
    const type = typeOf(v.mode);
    if (!v.amount) return fail('Jumlah harus lebih dari 0.');
    if (!v.date) return fail('Tanggal wajib diisi.');
    if (!v.wallet) return fail('Pilih dompet.');
    if (type === 'transfer' && (!v.toWallet || v.toWallet === v.wallet)) return fail('Dompet asal dan tujuan tidak boleh sama.');
    if (v.mode === 'saving' && !v.category) return fail('Pilih target tabungan.');
    if (type !== 'transfer' && !v.category && !v.subcategory) return fail('Pilih kategori.');
    const date = v.mode === 'income' && ui.next ? shiftMonth(v.date.slice(0, 7), 1) + '-01' : v.date;
    const item = {
      id: existing?.id || newId(), createdAt: existing?.createdAt || Date.now(),
      type, amount: v.amount, date, time: v.time || '', category: v.category, subcategory: v.subcategory,
      wallet: v.wallet, toWallet: type === 'transfer' ? v.toWallet : '', note: v.note, tags: v.tags,
      ...(cloud.isFamilyWorkspace() ? { privacy: v.privacy } : {}),
    };
    try { await saveTx(item, existing); }
    catch (saveError) {
      err.textContent = tr('Gagal menyimpan: {error}', { error: saveError?.message || String(saveError) });
      err.scrollIntoView({ block: 'nearest' });
      return;
    }
    const fee = Number(String(ui.fee).replace(/\D/g, '')) || 0;
    if (v.mode === 'transfer' && fee && !existing) {
      const cat = catGroups('expense').find((g) => g.name === 'Kebutuhan')?.name || catGroups('expense')[0]?.name || 'Kebutuhan';
      await saveTx({ id: newId(), createdAt: Date.now() + 1, type: 'expense', amount: fee, date, time: v.time || '', category: cat, subcategory: tr('Biaya transfer'),
        wallet: v.wallet, toWallet: '', note: tr('Biaya transfer ke {w}', { w: v.toWallet }), tags: v.tags });
    }
    // a saving into a target also fills that target
    const goal = v.mode === 'saving' && v.privacy !== 'private' && !state.privateWallets.includes(v.wallet) && !state.privateWallets.includes(v.toWallet) && !existing && (state.goals || []).find((g) => g.name === v.subcategory);
    if (goal) { addToGoal(goal, v.amount, 'tx'); await db.setKV('goals', state.goals); cloud.saveMeta(); }
    sheet.close();
    toast(goal ? tr('Ditambahkan ke target {g}', { g: goal.name }) : tr(existing ? 'Transaksi diperbarui' : 'Transaksi disimpan'));
    render();
    if (item.privacy !== 'private' && item.type === 'expense') checkBudgets(item.date.slice(0, 7), item);
    if (item.privacy !== 'private' && item.type === 'income') import('../features/notifications.js').then((m) => m.runChecks()); // payday: zakat / sadaqah reminder
  }

  draw();
  sheet.showModal();
  if (!existing) $('#tamount', sheet).focus();
}

export function openBulkTxSheet() {
  const desktop = matchMedia('(min-width: 900px)');
  if (!desktop.matches) return;
  const sheet = $('#sheet');
  ensureCats();
  const last = state.items.find((t) => !isAdjustment(t));
  const walletNames = allWallets().map(([name]) => name);
  const defaultWallet = last?.wallet || '';
  const defaultDate = today();
  let nextRowId = 3;
  const categoryOptions = (mode) => {
    const type = mode === 'saving' ? 'transfer' : mode;
    const groups = catGroups(type).filter((g) => !SYSTEM_CATS.has(g.name));
    const pairs = groups.flatMap((group) => {
      const subs = catSubs(group.name);
      if (mode === 'saving') return subs.map((sub) => [group.name, sub]);
      return [[group.name, ''], ...subs.map((sub) => [group.name, sub])];
    });
    const placeholder = mode === 'saving' ? 'Pilih target tabungan' : '— Pilih kategori —';
    const optionsFor = (category, sub) => {
      const name = sub || category;
      const emoji = iconOf(name) || iconOf(category);
      const label = mode === 'saving' ? sub || tr(category) : sub ? `${tr(sub)} · ${tr(category)}` : tr(category);
      return `<option value="${esc(JSON.stringify([category, sub]))}">${emoji ? `${emoji} ` : ''}${esc(label)}</option>`;
    };
    const grouped = groups.map((group) => {
      const options = pairs.filter(([category]) => category === group.name)
        .map(([category, sub]) => optionsFor(category, sub)).join('');
      if (!options) return '';
      const emoji = iconOf(group.name);
      return `<optgroup label="${esc(`${emoji ? `${emoji} ` : ''}${tr(group.name)}`)}">${options}</optgroup>`;
    }).join('');
    const home = groups[0]?.name || 'Tabungan';
    const goalPairs = mode === 'saving' ? (state.goals || [])
      .filter((goal) => !pairs.some(([, sub]) => sub === goal.name))
      .map((goal) => [home, goal.name]) : [];
    const goalOptions = goalPairs.map(([category, sub]) => optionsFor(category, sub)).join('');
    const goalGroup = goalOptions ? `<optgroup label="${tr('Target tabungan')}">${goalOptions}</optgroup>` : '';
    return `<option value="">${tr(placeholder)}</option>${grouped}${goalGroup}`;
  };
  const pairFrom = (value) => {
    try {
      const pair = JSON.parse(value);
      return Array.isArray(pair) ? [pair[0] || '', pair[1] || ''] : ['', ''];
    } catch { return ['', '']; }
  };
  const rowMarkup = (id) => `<section class="bulk-row" data-row="${id}">
    <div class="bulk-row-head"><b data-row-label></b><button type="button" class="icon-btn flat bulk-remove" data-remove-row aria-label="${tr('Hapus baris')}" title="${tr('Hapus baris')}">${ic('trash')}</button></div>
    <label class="field bulk-cell" data-label="${tr('Tanggal')}"><span>${tr('Tanggal')}</span><input data-date type="date" value="${defaultDate}" aria-label="${tr('Tanggal')}"></label>
    <label class="field bulk-cell" data-label="${tr('Jumlah')}"><span>${tr('Jumlah')}</span><div class="bulk-amount"><span>Rp</span><input data-amount inputmode="numeric" autocomplete="off" placeholder="0" aria-label="${tr('Jumlah')}"></div></label>
    <label class="field bulk-cell" data-label="${tr('Tipe')}"><span>${tr('Tipe')}</span><select data-type aria-label="${tr('Tipe')}">
      <option value="expense">${tr('Pengeluaran')}</option><option value="income">${tr('Pemasukan')}</option>
      <option value="saving">${tr('Tabungan')}</option><option value="transfer">${tr('Transfer')}</option>
    </select></label>
    <label class="field bulk-cell" data-label="${tr('Dompet')}"><span>${tr('Dompet')}</span><input data-wallet list="bulk-wallet-list" value="${esc(defaultWallet)}" autocomplete="off" placeholder="${tr('Pilih atau ketik')}" aria-label="${tr('Dompet')}"></label>
    <div class="field bulk-cell bulk-target-cell" data-label="${tr('Kategori / To')}">
      <span>${tr('Kategori / To')}</span>
      <select data-category-pair aria-label="${tr('Kategori')}">${categoryOptions('expense')}</select>
      <input data-to-wallet list="bulk-wallet-list" autocomplete="off" placeholder="${tr('Ke dompet')}" aria-label="${tr('Ke dompet')}" hidden>
    </div>
    <label class="field bulk-cell bulk-cell-note" data-label="${tr('Catatan')}"><span>${tr('Catatan')}</span><input data-note autocomplete="off" placeholder="${tr('mis. Belanja sayur')}" aria-label="${tr('Catatan')}"></label>
  </section>`;
  const renumberRows = () => $$('.bulk-row', sheet).forEach((row, i) => {
    $('[data-row-label]', row).textContent = tr('Baris {n}', { n: i + 1 });
    $('[data-remove-row]', row).disabled = $$('.bulk-row', sheet).length === 1;
  });
  const updateRowMode = (row, reset = false) => {
    const mode = $('[data-type]', row).value;
    const category = $('[data-category-pair]', row);
    const toWallet = $('[data-to-wallet]', row);
    category.hidden = mode === 'transfer';
    toWallet.hidden = mode !== 'transfer' && mode !== 'saving';
    category.setAttribute('aria-label', tr(mode === 'saving' ? 'Target tabungan' : 'Kategori'));
    category.innerHTML = categoryOptions(mode);
    if (!reset) category.value = '';
    if (mode !== 'transfer' && mode !== 'saving') toWallet.value = '';
    const targetCell = $('.bulk-target-cell', row);
    targetCell.dataset.label = tr(mode === 'transfer' ? 'Ke dompet' : mode === 'saving' ? 'Target / Ke dompet' : 'Kategori');
  };

  sheet.innerHTML = `<form class="sheet-in txs bulk-txs" id="bulk-txf" novalidate>
    <div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Input transaksi massal')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="small muted bulk-desktop-note">${tr('Perlebar jendela untuk melanjutkan input massal.')}</p>
    <p class="small muted bulk-help">${tr('Isi detail berbeda di setiap baris. Baris kosong akan dilewati.')}</p>
    <div class="bulk-table-wrap"><div class="bulk-table">
      <div class="bulk-table-head"><span></span><span>${tr('Tanggal')}</span><span>${tr('Jumlah')}</span><span>${tr('Tipe')}</span><span>${tr('Dompet')}</span><span>${tr('Kategori / To')}</span><span>${tr('Catatan')}</span></div>
      <div class="bulk-rows" id="bulk-rows">${rowMarkup(0)}${rowMarkup(1)}${rowMarkup(2)}</div>
    </div></div>
    <datalist id="bulk-wallet-list">${walletNames.map((name) => `<option value="${esc(name)}">`).join('')}</datalist>
    <button type="button" class="btn ghost block bulk-add-row" id="bulk-add-row">${ic('plus')}${tr('Tambah baris')}</button>
    <div class="tfoot"><p class="error" id="bulk-error" role="alert"></p>
      <div class="actions"><button type="submit" class="btn primary">${tr('Simpan semua')}</button></div>
    </div>
  </form>`;
  renumberRows();

  const rows = $('#bulk-rows', sheet);
  rows.addEventListener('change', (event) => {
    const row = event.target.closest('.bulk-row');
    if (event.target.matches('[data-type]')) updateRowMode(row);
  });
  rows.addEventListener('click', (event) => {
    const remove = event.target.closest('[data-remove-row]');
    if (!remove) return;
    remove.closest('.bulk-row').remove();
    renumberRows();
  });
  rows.addEventListener('blur', (event) => {
    if (!event.target.matches('[data-amount]')) return;
    const digits = event.target.value.replace(/\D/g, '');
    event.target.value = digits ? num(Number(digits)) : '';
  }, true);
  $('#bulk-add-row', sheet).addEventListener('click', () => {
    rows.insertAdjacentHTML('beforeend', rowMarkup(nextRowId++));
    renumberRows();
    const row = rows.lastElementChild;
    row.scrollIntoView({ block: 'nearest' });
    $('[data-amount]', row).focus();
  });
  $('[data-close]', sheet).onclick = () => sheet.close();
  $('#bulk-txf', sheet).addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!desktop.matches) return;
    const error = $('#bulk-error', sheet);
    const saveButton = $('button[type="submit"]', sheet);
    const fail = (message, target) => {
      error.textContent = message;
      target?.focus();
      target?.scrollIntoView({ block: 'nearest' });
    };
    const items = [];
    for (const [index, row] of $$('.bulk-row', sheet).entries()) {
      const amountInput = $('[data-amount]', row);
      const amountText = amountInput.value.trim();
      const mode = $('[data-type]', row).value;
      const [category, subcategory] = mode === 'transfer' ? ['', ''] : pairFrom($('[data-category-pair]', row).value);
      const date = $('[data-date]', row).value;
      const wallet = $('[data-wallet]', row).value.trim();
      const toWallet = $('[data-to-wallet]', row).value.trim();
      const note = $('[data-note]', row).value.trim();
      const hasDetails = amountText || category || subcategory || toWallet || note || date !== defaultDate || mode !== 'expense' || wallet !== defaultWallet;
      if (!hasDetails) continue;
      const amount = Number(amountText.replace(/\D/g, '')) || 0;
      if (!amount) return fail(tr('Baris {n}: nominal harus lebih dari 0.', { n: index + 1 }), amountInput);
      if (!date) return fail(tr('Baris {n}: tanggal wajib diisi.', { n: index + 1 }), $('[data-date]', row));
      if (!wallet) return fail(tr('Baris {n}: pilih dompet.', { n: index + 1 }), $('[data-wallet]', row));
      if ((mode === 'expense' || mode === 'income' || mode === 'saving') && !category) {
        return fail(tr(mode === 'saving' ? 'Baris {n}: pilih target tabungan.' : 'Baris {n}: pilih kategori.', { n: index + 1 }), $('[data-category-pair]', row));
      }
      if ((mode === 'transfer' || mode === 'saving') && (!toWallet || toWallet === wallet)) {
        return fail(tr('Baris {n}: pilih dompet tujuan yang berbeda.', { n: index + 1 }), $('[data-to-wallet]', row));
      }
      items.push({
        id: newId(), createdAt: Date.now() + items.length, type: mode === 'saving' ? 'transfer' : mode, amount, date,
        category, subcategory, wallet, toWallet: mode === 'transfer' || mode === 'saving' ? toWallet : '', note, tags: [],
      });
    }
    if (!items.length) return fail(tr('Tambahkan setidaknya satu transaksi.'), $('[data-amount]', sheet));
    if (cloud.isFamilyWorkspace() && items.some((item) => state.privateWallets.includes(item.wallet) || state.privateWallets.includes(item.toWallet))) {
      return fail(tr('Transaksi memakai dompet pribadi. Tambahkan transaksi tersebut satu per satu agar tetap privat.'), $('[data-wallet]', sheet));
    }
    if (cloud.isFamilyWorkspace()) items.forEach((item) => { item.privacy = 'shared'; });

    error.textContent = '';
    saveButton.disabled = true;
    try {
      await db.putMany(items);
      state.items.push(...items);
      sortItems();
      if (ensureCats()) cloud.saveMeta();
      await cloud.putMany(items);
      let goalsChanged = false;
      for (const item of items) {
        if (item.type !== 'transfer') continue;
        const goal = (state.goals || []).find((g) => g.name === item.subcategory);
        if (goal) { addToGoal(goal, item.amount, 'tx'); goalsChanged = true; }
      }
      if (goalsChanged) { await db.setKV('goals', state.goals); cloud.saveMeta(); }
    } catch (e) {
      saveButton.disabled = false;
      error.textContent = tr('Gagal menyimpan: {error}', { error: e?.message || String(e) });
      error.scrollIntoView({ block: 'nearest' });
      return;
    }
    sheet.close();
    toast(tr('{n} transaksi disimpan', { n: items.length }));
    render();
    if (items.some((item) => item.type === 'expense')) await checkBudgets();
    if (items.some((item) => item.type === 'income')) import('../features/notifications.js').then((m) => m.runChecks());
  });
  sheet.showModal();
  $('[data-amount]', sheet).focus();
}

export async function saveTx(item, existing) {
  if (cloud.isFamilyWorkspace()) {
    item = { ...item, privacy: item.privacy === 'private' || state.privateWallets.includes(item.wallet) || state.privateWallets.includes(item.toWallet) ? 'private' : 'shared' };
    if (item.privacy === 'private') {
      if (state.privateWallets.includes(item.wallet) || state.privateWallets.includes(item.toWallet)) {
        await cloud.savePrivateWallets(state.privateWallets);
      }
      if (existing && existing.privacy !== 'private') {
        if (!navigator.onLine) throw new Error(tr('Sambungkan internet untuk memindahkan transaksi bersama ke ruang pribadi.'));
        if (!(await cloud.put(item, existing))) throw new Error(tr('Gagal memindahkan transaksi ke ruang pribadi.'));
        await db.putInNamespace('', item);
        await db.remove(existing.id);
        state.items = state.items.filter((t) => t.id !== existing.id);
      } else {
        await db.putInNamespace('', item);
        cloud.put(item, existing);
      }
      sortItems();
      return;
    }
  }
  await db.put(item);
  if (existing) state.items[state.items.findIndex((t) => t.id === existing.id)] = item; else state.items.push(item);
  sortItems();
  if (ensureCats()) cloud.saveMeta();
  cloud.put(item, existing);
}
export async function removeTx(id) {
  const existing = state.items.find((t) => t.id === id);
  await db.remove(id);
  state.items = state.items.filter((t) => t.id !== id);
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
