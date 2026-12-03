// Add / edit transaction sheet: type tabs, quick date chips, amount with calculator,
// wallet and category chips (most used first, "Semua" for the rest), note and tags.
import { addToGoal } from '../features/goals-model.js';
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { locale, t as tr } from '../core/i18n.js';
import { colorOf, initials, money, monthName, num, shiftDay, shiftMonth, today, avText } from '../core/format.js';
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
    ? { tags: [], time: '', ...existing, mode: modeOf(existing) }
    : { mode: 'expense', date: today(), time: nowTime(), wallet: last?.wallet || '', category: '', subcategory: '', toWallet: '', note: '', amount: 0, tags: [], ...preset };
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
  const ui = { calc: false, all: false, more: { wallet: false, toWallet: false }, newWallet: '', newSub: '', newCat: false, tagIn: false, fee: '', next: false };

  const walletList = (field) => {
    const names = allWallets().map(([w]) => w);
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
        ? `<input class="tinline" id="tnew-${field}" autocomplete="off" placeholder="${tr('Nama dompet')}">`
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
    if ($('#tfee', sheet)) ui.fee = $('#tfee', sheet).value;
    if ($('#tnext', sheet)) ui.next = $('#tnext', sheet).checked;
    commitInputs();
  };
  const commitInputs = () => {
    const nw = ui.newWallet && $('#tnew-' + ui.newWallet, sheet)?.value.trim();
    if (nw) { v[ui.newWallet] = nw; if (ui.newWallet === 'wallet' && v.toWallet === nw) v.toWallet = ''; ui.newWallet = ''; }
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
      draw();
    });
    on('[data-more]', (b) => { read(); ui.more[b.dataset.more] = true; draw(); });
    on('[data-neww]', (b) => { read(); ui.newWallet = b.dataset.neww; draw(); $('#tnew-' + ui.newWallet, sheet)?.focus(); });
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
    };
    await saveTx(item, existing);
    const fee = Number(String(ui.fee).replace(/\D/g, '')) || 0;
    if (v.mode === 'transfer' && fee && !existing) {
      const cat = catGroups('expense').find((g) => g.name === 'Kebutuhan')?.name || catGroups('expense')[0]?.name || 'Kebutuhan';
      await saveTx({ id: newId(), createdAt: Date.now() + 1, type: 'expense', amount: fee, date, time: v.time || '', category: cat, subcategory: tr('Biaya transfer'),
        wallet: v.wallet, toWallet: '', note: tr('Biaya transfer ke {w}', { w: v.toWallet }), tags: v.tags });
    }
    // a saving into a target also fills that target
    const goal = v.mode === 'saving' && !existing && (state.goals || []).find((g) => g.name === v.subcategory);
    if (goal) { addToGoal(goal, v.amount, 'tx'); await db.setKV('goals', state.goals); cloud.saveMeta(); }
    sheet.close();
    toast(goal ? tr('Ditambahkan ke target {g}', { g: goal.name }) : tr(existing ? 'Transaksi diperbarui' : 'Transaksi disimpan'));
    render();
    if (item.type === 'expense') checkBudgets(item.date.slice(0, 7), item);
    if (item.type === 'income') import('../features/notifications.js').then((m) => m.runChecks()); // payday: zakat / sadaqah reminder
  }

  draw();
  sheet.showModal();
  if (!existing) $('#tamount', sheet).focus();
}

export function openBulkTxSheet() {
  const sheet = $('#sheet');
  const last = state.items.find((t) => !isAdjustment(t));
  const walletNames = allWallets().map(([name]) => name);
  let type = 'expense';
  let nextRowId = 2;
  const categoryOptions = (selected = '') => {
    const groups = catGroups(type).filter((g) => !SYSTEM_CATS.has(g.name));
    return `<option value="">${tr('— Pilih kategori —')}</option>${groups.map((g) =>
      `<option value="${esc(g.name)}" ${g.name === selected ? 'selected' : ''}>${esc(tr(g.name))}</option>`).join('')}`;
  };
  const subcategoryOptions = (category, selected = '') => {
    const subs = catSubs(category);
    return `<option value="">${tr('— Tanpa sub kategori —')}</option>${subs.map((name) =>
      `<option value="${esc(name)}" ${name === selected ? 'selected' : ''}>${esc(name)}</option>`).join('')}`;
  };
  const rowMarkup = (id) => `<section class="bulk-row" data-row="${id}">
    <div class="bulk-row-head"><b data-row-label></b><button type="button" class="icon-btn flat bulk-remove" data-remove-row aria-label="${tr('Hapus baris')}" title="${tr('Hapus baris')}">${ic('trash')}</button></div>
    <div class="bulk-grid">
      <label class="field"><span>${tr('Jumlah')}</span><div class="bulk-amount"><span>Rp</span><input data-amount inputmode="numeric" autocomplete="off" placeholder="0" aria-label="${tr('Jumlah')}"></div></label>
      <label class="field"><span>${tr('Kategori')}</span><select data-category>${categoryOptions()}</select></label>
      <label class="field"><span>${tr('Sub kategori')}</span><select data-subcategory>${subcategoryOptions('')}</select></label>
      <label class="field"><span>${tr('Catatan')}</span><input data-note autocomplete="off" placeholder="${tr('mis. Belanja sayur')}"></label>
    </div>
  </section>`;
  const renumberRows = () => $$('.bulk-row', sheet).forEach((row, i) => {
    $('[data-row-label]', row).textContent = tr('Baris {n}', { n: i + 1 });
    $('[data-remove-row]', row).disabled = $$('.bulk-row', sheet).length === 1;
  });
  const updateCategoryRows = () => $$('.bulk-row', sheet).forEach((row) => {
    const category = $('[data-category]', row);
    const selected = category.value;
    category.innerHTML = categoryOptions(selected);
    const subcategory = $('[data-subcategory]', row);
    const selectedSub = subcategory.value;
    subcategory.innerHTML = subcategoryOptions(category.value, selectedSub);
  });
  const updateSubcategory = (row) => {
    const category = $('[data-category]', row);
    const subcategory = $('[data-subcategory]', row);
    const selected = subcategory.value;
    subcategory.innerHTML = subcategoryOptions(category.value, selected);
  };

  sheet.innerHTML = `<form class="sheet-in txs bulk-txs" id="bulk-txf" novalidate>
    <div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Tambah banyak')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="small muted bulk-help">${tr('Jenis, tanggal, dan dompet berlaku untuk semua baris. Untuk transfer atau tabungan, gunakan tambah transaksi biasa.')}</p>
    <div class="bulk-shared">
      <label class="field"><span>${tr('Jenis transaksi')}</span><select id="bulk-type">
        <option value="expense">${tr('Pengeluaran')}</option><option value="income">${tr('Pemasukan')}</option>
      </select></label>
      <label class="field"><span>${tr('Tanggal')}</span><input id="bulk-date" type="date" value="${today()}"></label>
      <label class="field"><span>${tr('Dompet')}</span><input id="bulk-wallet" list="bulk-wallet-list" value="${esc(last?.wallet || '')}" autocomplete="off" placeholder="${tr('Pilih atau ketik')}">
        <datalist id="bulk-wallet-list">${walletNames.map((name) => `<option value="${esc(name)}">`).join('')}</datalist></label>
    </div>
    <div class="bulk-rows-head"><b>${tr('Baris transaksi')}</b><span class="small muted">${tr('Baris kosong akan dilewati.')}</span></div>
    <div class="bulk-rows" id="bulk-rows">${rowMarkup(0)}${rowMarkup(1)}</div>
    <button type="button" class="btn ghost block bulk-add-row" id="bulk-add-row">${ic('plus')}${tr('Tambah baris')}</button>
    <div class="tfoot"><p class="error" id="bulk-error" role="alert"></p>
      <div class="actions"><button type="submit" class="btn primary">${tr('Simpan semua transaksi')}</button></div>
    </div>
  </form>`;
  renumberRows();

  const rows = $('#bulk-rows', sheet);
  $('#bulk-type', sheet).addEventListener('change', (event) => {
    type = event.target.value;
    updateCategoryRows();
  });
  rows.addEventListener('change', (event) => {
    if (event.target.matches('[data-category]')) updateSubcategory(event.target.closest('.bulk-row'));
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
    const error = $('#bulk-error', sheet);
    const saveButton = $('button[type="submit"]', sheet);
    const fail = (message, target) => {
      error.textContent = message;
      target?.focus();
      target?.scrollIntoView({ block: 'nearest' });
    };
    const date = $('#bulk-date', sheet).value;
    const wallet = $('#bulk-wallet', sheet).value.trim();
    if (!date) return fail(tr('Tanggal wajib diisi.'), $('#bulk-date', sheet));
    if (!wallet) return fail(tr('Pilih dompet.'), $('#bulk-wallet', sheet));

    const items = [];
    for (const [index, row] of $$('.bulk-row', sheet).entries()) {
      const amountInput = $('[data-amount]', row);
      const amountText = amountInput.value.trim();
      const category = $('[data-category]', row).value;
      const subcategory = $('[data-subcategory]', row).value;
      const note = $('[data-note]', row).value.trim();
      if (!amountText && !category && !subcategory && !note) continue;
      const amount = Number(amountText.replace(/\D/g, '')) || 0;
      if (!amount) return fail(tr('Baris {n}: nominal harus lebih dari 0.', { n: index + 1 }), amountInput);
      if (!category) return fail(tr('Baris {n}: pilih kategori.', { n: index + 1 }), $('[data-category]', row));
      items.push({
        id: newId(), createdAt: Date.now() + items.length, type, amount, date,
        category, subcategory, wallet, toWallet: '', note, tags: [],
      });
    }
    if (!items.length) return fail(tr('Tambahkan setidaknya satu transaksi.'), $('[data-amount]', sheet));

    error.textContent = '';
    saveButton.disabled = true;
    try {
      await db.putMany(items);
      state.items.push(...items);
      sortItems();
      if (ensureCats()) cloud.saveMeta();
      await cloud.putMany(items);
    } catch (e) {
      saveButton.disabled = false;
      error.textContent = tr('Gagal menyimpan: {error}', { error: e?.message || String(e) });
      error.scrollIntoView({ block: 'nearest' });
      return;
    }
    sheet.close();
    toast(tr('{n} transaksi disimpan', { n: items.length }));
    render();
    if (type === 'expense') await checkBudgets();
    if (type === 'income') import('../features/notifications.js').then((m) => m.runChecks());
  });
  sheet.showModal();
  $('[data-amount]', sheet).focus();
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
