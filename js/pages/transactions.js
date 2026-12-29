import { allocation } from '../ui/allocation.js';
// Transaksi page: list, per-category view, filter sheet.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { lang, t as tr } from '../core/i18n.js';
import { openQuickTxSheet, openTxSheet } from './transaction-form.js';
import { openShareInbox } from '../features/share-inbox.js';
import { captureInboxHtml, bindCaptureInbox } from '../features/capture-inbox.js';
import { telegramEntryHtml, telegramAvailabilityText } from '../features/telegram.js';
import { demo } from '../config/demo.js';
import { requiredPlan } from '../config/edition.js';
import { money, num, today } from '../core/format.js';
import { periodLabel } from '../core/periods.js';
import { periodBar } from '../ui/period-bar.js';
import { TYPES } from '../core/model.js';
import { allWallets, isExpense, isIncome, months, state, sum, uniq } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { txGroupView } from '../features/categories.js';
import { ic } from '../ui/icons.js';
import { emptyState, importBtn, render, route } from '../ui/shell.js';
import { bindTxRows, groupedList } from '../ui/widgets.js';

// ---------- transactions ----------

export function resetFilter() {
  Object.assign(state.filter, { month: '', type: '', cat: '', sub: '', wallet: '', tagGroup: '', from: '', to: '', q: '' });
  state.shown = 120;
}
export function filtered() {
  const f = state.filter;
  const q = f.q.trim().toLowerCase();
  return state.items.filter((t) => {
    if (f.month && !t.date.startsWith(f.month)) return false;
    if (f.from && t.date < f.from) return false;
    if (f.to && t.date > f.to) return false;
    if (f.type && t.type !== f.type) return false;
    if (f.cat && t.category !== f.cat) return false;
    if (f.sub && t.subcategory !== f.sub) return false;
    if (f.wallet && t.wallet !== f.wallet && t.toWallet !== f.wallet) return false;
    if (f.tagGroup) {
      const group = state.tagGroups.find((g) => g.name === f.tagGroup);
      if (!group || !group.tags.some((tag) => (t.tags || []).includes(tag))) return false;
    }
    if (q && !`${t.note} ${t.subcategory} ${t.category} ${t.wallet} ${t.amount} ${(t.tags || []).map((g) => '#' + g).join(' ')}`.toLowerCase().includes(q)) return false;
    return true;
  });
}
const quickEntry = () => `<button type="button" id="tx-quick" class="card quick-tx-trigger"><span class="quick-tx-mark">${ic("edit")}</span><span class="quick-tx-copy"><b>${lang === "en" ? "Quick entry" : "Catat cepat"}</b><small>${lang === "en" ? "Type groceries 50k, for example" : "Ketik belanja 50rb, misalnya"}</small></span>${ic("right")}</button>`;
const captureEntries = () => {
  // Staging retains its existing action; public/demo integration is only a small roadmap note.
  const active = !demo && !requiredPlan('integrations',state.startedFree) && telegramAvailabilityText()===tr('Uji coba');
  const roadmap=lang==='en'?'Coming soon - Not active':'Segera hadir - Belum aktif';
  const telegram=active?telegramEntryHtml():`<a id="tx-telegram-link" class="tx-telegram-note" href="#integrations">${ic('telegram')}<span>Telegram &middot; ${esc(roadmap)}</span>${ic('right')}</a>`;
  const l=(id,en)=>lang==='en'?en:id;
  return `<section class="card tx-inbox" aria-labelledby="tx-inbox-heading">
    <div class="tx-inbox-head"><div><h2 id="tx-inbox-heading">${l('Kotak masuk','Capture inbox')}</h2><p class="small muted">${l('Tinjau draf sebelum menjadi transaksi.','Review drafts before they become transactions.')}</p></div><span class="inbox-pill">${ic('lock')}${l('Tinjau dulu','Review first')}</span></div>
    <div class="capture-entries tx-inbox-methods">${quickEntry()}
      ${captureInboxHtml()}
      <button type="button" id="tx-inbox-share" class="card quick-tx-trigger" ${demo||state.sharedWorkspace?'disabled aria-disabled="true"':''}><span class="quick-tx-mark">${ic('receipt')}</span><span class="quick-tx-copy"><b>${l('Bagikan ke Ragad','Share to Ragad')}</b><small>${l('Tempel bukti, atau bagikan dari PWA Android','Paste proof, or share from installed Android PWA')}</small></span>${ic('right')}</button>
      <button type="button" id="tx-inbox-scan" class="card quick-tx-trigger" ${demo?'disabled aria-disabled="true"':''}><span class="quick-tx-mark">${ic('camera')}</span><span class="quick-tx-copy"><b>${l('Foto struk','Receipt photo')}</b><small>${demo?l('Terkunci di demo','Locked in demo'):l('Pindai, periksa, simpan','Scan, review, save')}</small></span>${ic('right')}</button>
      <a id="tx-inbox-import" class="card quick-tx-trigger" href="#data"><span class="quick-tx-mark">${ic('upload')}</span><span class="quick-tx-copy"><b>${l('Impor catatan','Import records')}</b><small>${l('Excel / CSV atau mutasi sederhana','Excel / CSV or simple statement')}</small></span>${ic('right')}</a>
    </div>
    <p class="small muted tx-inbox-note">${l('Draf sementara, tanpa sambungan bank.','Temporary drafts, no bank connection.')}</p>
    ${telegram}
  </section>`;
};
const bindQuickEntry = page => {
  bindCaptureInbox(page);
  $('#tx-quick',page).addEventListener('click',()=>openQuickTxSheet());
  $('#tx-inbox-share',page)?.addEventListener('click',()=>openShareInbox());
  const button=$('#tx-inbox-scan',page);
  button?.addEventListener('click',async()=>{
    if(demo||button.disabled)return;
    const workspace=db.workspaceKey(),session=cloud.sessionId();
    const mod=await import('../features/receipt/scan.js');
    if(button.isConnected&&route==='tx'&&workspace===db.workspaceKey()&&session===cloud.sessionId())mod.openScanSheet();
  });
};

export function renderTx(page) {
  if (!state.items.length) {
    const l = (id,en) => lang === 'en' ? en : id;
    page.innerHTML = `${captureEntries()}<section class="card empty tx-first"><div class="art">${ic('wallet')}</div><h3>${l('Mulai catatan pertamamu','Make your first record')}</h3><p class="small">${l('Pilih uang masuk atau belanja hari ini. Kamu bisa mulai dari satu transaksi saja.', 'Choose income or spending today. Start with just one transaction.')}</p><div class="tx-first-actions"><button type="button" class="btn primary" data-first-tx="income">${ic('down')}${l('Pemasukan','Income')}</button><button type="button" class="btn soft" data-first-tx="expense">${ic('up')}${l('Pengeluaran','Expense')}</button></div><div class="tx-first-import">${importBtn()}</div></section>`;
    bindQuickEntry(page);
    $$('[data-first-tx]', page).forEach(button => button.onclick = () => openTxSheet(null, { mode: button.dataset.firstTx }));
    return;
  }
  const f = state.filter;
  const ms = months();
  // open on this month, like Beranda, Laporan and Anggaran
  if (!state.txMonthInit) { state.txMonthInit = true; if (!f.month && !f.from && !f.to) f.month = ms.includes(today().slice(0, 7)) ? today().slice(0, 7) : ms[0] || ''; }
  if (f.month && !ms.includes(f.month)) ms.push(f.month);
  ms.sort().reverse();
  const mi = ms.indexOf(f.month);
  const bar = periodBar({
    id: 'txp', month: f.month,
    label: f.from && f.to ? periodLabel(f) : (f.from || f.to) ? `${f.from || '…'} – ${f.to || '…'}` : '',
    canPrev: f.month ? mi < ms.length - 1 : ms.length > 0, canNext: !!f.month && mi > 0,
    options: ms, allMonths: true,
  });
  const advanced = f.type || f.cat || f.sub || f.wallet || f.tagGroup || f.from || f.to;
  const chips = [
    f.type && ['type', tr(TYPES[f.type])],
    f.cat && ['cat', f.cat],
    f.sub && ['sub', f.sub],
    f.wallet && ['wallet', f.wallet],
    f.tagGroup && ['tagGroup', f.tagGroup],
    (f.from || f.to) && ['range', `${f.from || '…'} – ${f.to || '…'}`],
  ].filter(Boolean);
  const searching = state.txSearch || f.q;
  const grp = state.txView === 'group';
  page.innerHTML = `
    ${captureEntries()}
    <div class="transaction-controls">
      ${bar.html}
      <div class="txbar">
        <a class="icon-btn" href="#wallets" title="${tr('Dompet')}" aria-label="${tr('Dompet')}">${ic('wallet')}</a>
        <button class="icon-btn ${searching ? 'on' : ''}" id="search-btn" aria-label="${tr('Cari')}">${ic('search')}</button>
        <button class="icon-btn ${grp ? 'on' : ''}" id="view-btn" aria-label="${tr(grp ? 'Tampilan daftar' : 'Tampilan per kategori')}">${ic(grp ? 'list' : 'grid')}</button>
        <button class="icon-btn ${advanced ? 'badge-dot' : ''}" id="filter-btn" aria-label="${tr('Filter')} ${chips.length}">${ic('filter')}${chips.length ? `<small>${chips.length}</small>` : ''}</button>
      </div>
    </div>
    ${searching ? `<label class="search">${ic('search')}<span class="sr">${tr('Cari')}</span><input id="q" type="search" placeholder="${tr('Cari catatan, kategori, dompet…')}" value="${esc(f.q)}"></label>` : ''}
    ${chips.length ? `<div class="chips">${chips.map(([k, v]) => `<button class="chip x" data-clear="${k}">${esc(v)}${ic('close')}</button>`).join('')}</div>` : ''}
    <div id="tx-body"></div>`;
  bindQuickEntry(page);
  const body = $('#tx-body');
  const draw = () => {
    const list = filtered();
    const inc = sum(list.filter(isIncome)), exp = sum(list.filter(isExpense));
    body.innerHTML = list.length
      ? `<div class="sumline"><div><span>${tr('Pengeluaran')}</span><b class="neg">${money(exp)}</b></div><div><span>${tr('Pemasukan')}</span><b class="pos">${money(inc)}</b></div><div><span>${tr('Transaksi')}</span><b>${num(list.length)}</b></div></div>
         ${allocation(list,{explain:true})}
    ${grp ? txGroupView(list) : groupedList(list.slice(0, state.shown)) + (list.length > state.shown ? `<button class="btn ghost block" id="more">${tr('Tampilkan lebih banyak')}</button>` : '')}`
      : `<div class="card empty"><div class="art">${ic('search')}</div><h3>${tr('Tidak ada hasil')}</h3><p class="small">${tr('Coba ubah kata kunci atau filter.')}</p></div>`;
    $('#more', body)?.addEventListener('click', () => { state.shown += 120; draw(); });
    $$('[data-gcat]', body).forEach((b) => b.onclick = () => { f.cat = b.dataset.gcat; f.sub = b.dataset.gsub; state.txView = 'list'; state.shown = 120; render(); });
    $$('[data-bmonth]', body).forEach((a) => a.onclick = () => { state.bmonth = a.dataset.bmonth; });
    $$('details.txg', body).forEach((d) => d.addEventListener('toggle', () => { state.txOpen[d.dataset.g] = d.open; }));
  };
  draw();
  bindTxRows(body);
  let timer;
  $('#q')?.addEventListener('input', (e) => { clearTimeout(timer); timer = setTimeout(() => { f.q = e.target.value; state.shown = 120; draw(); }, 160); });
  const setMonth = (m) => { f.month = m; f.from = f.to = ''; state.shown = 120; render(); };
  bar.bind(page, {
    onSelect: setMonth,
    onPrev: () => setMonth(f.month ? ms[mi + 1] : ms[0]),
    onNext: () => setMonth(ms[mi - 1]),
  });
  $('#search-btn').onclick = () => { state.txSearch = !searching; if (!state.txSearch) f.q = ''; render(); if (state.txSearch) $('#q')?.focus(); };
  $('#view-btn').onclick = () => { state.txView = grp ? 'list' : 'group'; render(); };
  $$('[data-clear]').forEach((c) => c.addEventListener('click', () => {
    const k = c.dataset.clear;
    if (k === 'range') f.from = f.to = ''; else f[k] = '';
    if (k === 'cat') f.sub = '';
    render();
  }));
  $('#filter-btn').onclick = openFilterSheet;
}

export function openFilterSheet() {
  const f = { ...state.filter };
  const sheet = $('#sheet');
  let groups = state.tagGroups.map((g) => ({ ...g, tags: [...g.tags], originalName: g.name }));
  const availableTags = uniq([...state.items.flatMap((t) => t.tags || []), ...groups.flatMap((g) => g.tags)]);
  const readGroups = () => $$('.tag-group-edit', sheet).map((el) => ({
    originalName: groups[Number(el.dataset.index)]?.originalName || '',
    name: $('[data-group-name]', el).value.trim(),
    tags: $$('[data-group-tag]:checked', el).map((input) => input.value),
  }));
  const updateTagGroupOptions = () => {
    const editedGroups = readGroups();
    $$('#ftaggroup option', sheet).slice(1).forEach((option, index) => {
      const group = editedGroups[index];
      if (!group) return;
      option.value = group.originalName || group.name;
      option.textContent = `${group.name} (${group.tags.length})`;
      option.disabled = !group.name || !group.tags.length;
    });
  };
  const opts = (vals, cur, all) => `<option value="">${tr(all)}</option>` + vals.map((v) => `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('');
  const draw = () => {
    const groupsOpen = $('.tag-groups-editor', sheet)?.open || false;
    const selectedGroup = groups.find((g) => g.originalName === f.tagGroup || g.name === f.tagGroup);
    if (f.tagGroup && !selectedGroup) f.tagGroup = '';
    sheet.innerHTML = `<form class="sheet-in" method="dialog"><div class="grab"></div>
      <div class="sheet-head"><h2>${tr('Filter')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      <div class="seg type" id="ftype">${['', 'expense', 'income', 'transfer'].map((v) => `<button type="button" data-v="${v}" aria-pressed="${f.type === v}">${tr(v ? TYPES[v] : 'Semua')}</button>`).join('')}</div>
      <label class="field"><span>${tr('Kategori')}</span><select id="fcat">${opts([...new Set([...state.cats.map((g) => g.name), ...uniq(state.items.map((t) => t.category))])], f.cat, 'Semua kategori')}</select></label>
      <label class="field"><span>${tr('Sub kategori')}</span><select id="fsub">${opts(uniq(state.items.filter((t) => !f.cat || t.category === f.cat).map((t) => t.subcategory)), f.sub, 'Semua sub kategori')}</select></label>
      <label class="field"><span>${tr('Dompet')}</span><select id="fwallet">${opts(allWallets().map(([w]) => w), f.wallet, 'Semua dompet')}</select></label>
      <label class="field"><span>${tr('Grup tag')}</span><select id="ftaggroup"><option value="">${tr('Semua grup tag')}</option>${groups.map((g) => `<option value="${esc(g.name)}" ${g.name === selectedGroup?.name ? 'selected' : ''} ${g.tags.length ? '' : 'disabled'}>${esc(g.name)} (${g.tags.length})</option>`).join('')}</select></label>
      <p class="small muted">${tr('Transaksi yang memiliki salah satu tag dalam grup akan tampil.')}</p>
      <details class="tag-groups-editor" ${groupsOpen ? 'open' : ''}><summary>${tr('Kelola grup tag')}</summary><div class="tag-groups-list">
        ${groups.map((g, i) => `<section class="tag-group-edit" data-index="${i}">
          <div class="tag-group-head"><label class="field"><span>${tr('Nama grup')}</span><input data-group-name value="${esc(g.name)}" maxlength="80"></label><button type="button" class="link" data-remove-group="${i}">${tr('Hapus')}</button></div>
          <div class="tag-group-choices"><span class="flabel">${tr('Pilih tag')}</span>${availableTags.length
            ? `<div class="tag-choice-list">${availableTags.map((tag) => `<label class="tag-choice"><input type="checkbox" data-group-tag value="${esc(tag)}" ${g.tags.includes(tag) ? 'checked' : ''}><span>#${esc(tag)}</span></label>`).join('')}</div>`
            : `<p class="small muted">${tr('Belum ada tag pada transaksi.')}</p>`}</div>
        </section>`).join('')}
        <button type="button" class="btn ghost block" id="tag-group-add">${ic('plus')}${tr('Tambah grup')}</button>
        <p class="error" id="tag-group-error" role="alert"></p>
      </div></details>
      <div class="row"><label class="field"><span>${tr('Dari tanggal')}</span><input type="date" id="ffrom" value="${f.from}"></label>
      <label class="field"><span>${tr('Sampai tanggal')}</span><input type="date" id="fto" value="${f.to}"></label></div>
      <div class="actions"><button type="button" class="btn ghost" id="freset">${tr('Reset')}</button><button type="button" class="btn primary" id="fapply">${tr('Terapkan')}</button></div>
    </form>`;
    $$('#ftype button', sheet).forEach((b) => b.addEventListener('click', () => { groups = readGroups(); f.type = b.dataset.v; draw(); }));
    $('#fcat', sheet).onchange = (e) => { groups = readGroups(); f.cat = e.target.value; f.sub = ''; draw(); };
    $('#fsub', sheet).onchange = (e) => (f.sub = e.target.value);
    $('#fwallet', sheet).onchange = (e) => (f.wallet = e.target.value);
    $('#ftaggroup', sheet).onchange = (e) => (f.tagGroup = e.target.value);
    $('#ffrom', sheet).onchange = (e) => (f.from = e.target.value);
    $('#fto', sheet).onchange = (e) => (f.to = e.target.value);
    $$('[data-group-name]', sheet).forEach((input) => {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') e.preventDefault();
      });
      input.addEventListener('input', updateTagGroupOptions);
    });
    $$('[data-group-tag]', sheet).forEach((input) => input.addEventListener('change', updateTagGroupOptions));
    $('#tag-group-add', sheet).onclick = () => {
      groups = readGroups();
      groups.push({ name: '', tags: [], originalName: '' });
      draw();
      $$('.tag-group-edit [data-group-name]', sheet).at(-1)?.focus();
    };
    $$('[data-remove-group]', sheet).forEach((b) => b.onclick = () => {
      groups = readGroups();
      const removed = groups.splice(Number(b.dataset.removeGroup), 1)[0];
      if (removed && [removed.name, removed.originalName].includes(f.tagGroup)) f.tagGroup = '';
      draw();
    });
    $('[data-close]', sheet).onclick = () => sheet.close();
    $('#freset', sheet).onclick = () => { const q = state.filter.q; resetFilter(); state.filter.q = q; sheet.close(); render(); };
    $('#fapply', sheet).onclick = async () => {
      const editedGroups = readGroups();
      const names = new Set();
      for (const group of editedGroups) {
        const key = group.name.toLocaleLowerCase();
        if (!group.name) {
          $('.tag-groups-editor', sheet).open = true;
          $('#tag-group-error', sheet).textContent = tr('Nama grup wajib diisi.');
          return;
        }
        if (names.has(key)) {
          $('.tag-groups-editor', sheet).open = true;
          $('#tag-group-error', sheet).textContent = tr('Nama grup sudah ada.');
          return;
        }
        names.add(key);
      }
      const selected = editedGroups.find((g) => g.originalName === f.tagGroup || g.name === f.tagGroup);
      const nextTagGroup = selected?.tags.length ? selected.name : '';
      const nextGroups = editedGroups.map(({ name, tags }) => ({ name, tags }));
      if (JSON.stringify(nextGroups) !== JSON.stringify(state.tagGroups)) {
        state.tagGroups = nextGroups;
        await db.setKV('tagGroups', state.tagGroups);
        cloud.saveMeta();
      }
      if (f.from || f.to) f.month = '';
      f.tagGroup = nextTagGroup;
      Object.assign(state.filter, f);
      state.shown = 120;
      sheet.close();
      if (route !== 'tx') location.hash = 'tx'; else render();
    };
  };
  draw();
  sheet.showModal();
}
