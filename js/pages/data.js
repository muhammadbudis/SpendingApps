// Impor & Ekspor page: Excel import, CSV export, backup / restore.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr } from '../core/i18n.js';
import { monthName, num, today } from '../core/format.js';
import { newOnly, rowsToTransactions, toCsv, TYPES } from '../core/model.js';
import { load, months, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { readXlsx } from '../lib/xlsx-reader.js';
import { ic } from '../ui/icons.js';
import { render, renderNav, toast } from '../ui/shell.js';

// ---------- data ----------
export function renderData(page) {
  const ms = months();
  page.innerHTML = `
    <div class="card"><div class="card-head"><h2>${tr('Impor dari Excel')}</h2></div>
      <label class="drop" id="drop">${ic('upload')}<b>${tr('Pilih file .xlsx')}</b><span class="small">${tr('atau seret file ke sini')}</span>
        <input type="file" id="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label>
      <div class="spacer"></div>
      <div class="seg" id="imode" style="margin-top:12px"><button type="button" data-v="merge" aria-pressed="true">${tr('Gabungkan')}</button><button type="button" data-v="replace" aria-pressed="false">${tr('Ganti semua')}</button></div>
      <p class="muted small" style="margin-top:10px">${tr('Gabungkan akan melewati transaksi yang sudah ada, jadi aman untuk impor ulang file terbaru.')}</p>
      <p class="status" id="istatus" role="status" style="margin-top:10px"></p>
    </div>
    <div class="menu">
      <button id="csv"><span class="mi">${ic('file')}</span><span class="txt">${tr('Ekspor CSV')}<small>${tr('Kolom sama dengan export Excel')}</small></span><span class="chev">${ic('download')}</span></button>
      <button id="backup"><span class="mi">${ic('shield')}</span><span class="txt">${tr('Backup lengkap')}<small>${tr('Transaksi, anggaran, dompet (.json)')}</small></span><span class="chev">${ic('download')}</span></button>
      <label class="item"><span class="mi">${ic('upload')}</span><span class="txt">${tr('Pulihkan dari backup')}<small>${tr('Mengganti semua data dengan isi file backup')}</small></span><span class="chev">${ic('right')}</span><input type="file" id="restore" accept=".json,application/json" hidden></label>
    </div>
    <div class="card"><div class="card-head"><h2>${tr('Penyimpanan')}</h2></div>
      <p class="small muted">${state.items.length ? tr('{n} transaksi tersimpan di perangkat ini, dari {a} sampai {b}.', { n: num(state.items.length), a: monthName(ms.at(-1)), b: monthName(ms[0]) }) : tr('Belum ada data tersimpan.')}</p>
      <button class="btn danger block" id="wipe" style="margin-top:14px">${ic('trash')}${tr('Hapus semua data')}</button></div>`;
  let mode = 'merge';
  $$('#imode button', page).forEach((b) => b.addEventListener('click', () => { mode = b.dataset.v; $$('#imode button', page).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));
  const status = $('#istatus');
  const doImport = async (file) => {
    if (!file) return;
    if (mode === 'replace' && state.items.length && !confirm(tr('Ganti {n} transaksi yang ada dengan isi file ini?', { n: num(state.items.length) }))) return;
    status.textContent = tr('Membaca file…');
    try {
      const { rows, sheetName } = await readXlsx(await file.arrayBuffer());
      const { items, skipped } = rowsToTransactions(rows);
      if (!items.length) throw new Error('Tidak ada transaksi yang terbaca dari file ini.');
      let added = items;
      if (mode === 'replace') await db.clear(); else added = newOnly(state.items, items);
      await db.putMany(added);
      await load();
      if (mode === 'replace') cloud.replaceAll(state.items); else cloud.putMany(added);
      db.persist();
      const dup = items.length - added.length;
      status.innerHTML = `<span class="pos">✓</span> ` + esc(
        tr('Berhasil: {n} transaksi ditambahkan dari sheet "{s}"', { n: num(added.length), s: sheetName }) +
        (dup ? tr(', {n} sudah ada dan dilewati', { n: num(dup) }) : '') +
        (skipped.length ? tr(', {n} baris tidak valid (baris {rows})', { n: skipped.length, rows: skipped.slice(0, 5).join(', ') }) : '') + '.');
      toast(tr('Impor selesai'));
      renderNav();
    } catch (err) {
      status.innerHTML = `<span class="neg">${esc(tr('Gagal impor: ') + tr(err.message))}</span>`;
    }
  };
  $('#file').onchange = (e) => doImport(e.target.files[0]);
  const drop = $('#drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); doImport(e.dataTransfer.files[0]); });

  const download = (content, name, type) => {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([content], { type })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };
  $('#csv').onclick = () => download(toCsv(state.items), `catatan-belanja-${today()}.csv`, 'text/csv;charset=utf-8');
  $('#backup').onclick = () => download(JSON.stringify({ app: 'catatan-belanja', version: 2, exportedAt: new Date().toISOString(), transactions: state.items, budgets: state.budgets, mbudgets: state.mbudgets, budgetSubs: state.budgetSubs, cats: state.cats, wallets: state.extraWallets, goals: state.goals, assets: state.assets }, null, 1), `catatan-belanja-backup-${today()}.json`, 'application/json');
  $('#restore').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.transactions)) throw new Error(tr('File backup tidak valid.'));
      if (!confirm(tr('Ganti semua data dengan isi backup ({n} transaksi)?', { n: num(data.transactions.length) }))) return;
      const clean = data.transactions.filter((t) => t && t.id && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && TYPES[t.type] && Number.isFinite(t.amount));
      await db.clear();
      await db.putMany(clean);
      await db.setKV('budgets', data.budgets && typeof data.budgets === 'object' ? data.budgets : {});
      await db.setKV('mbudgets', data.mbudgets && typeof data.mbudgets === 'object' ? data.mbudgets : {});
      await db.setKV('budgetSubs', data.budgetSubs && typeof data.budgetSubs === 'object' ? data.budgetSubs : {});
      await db.setKV('cats', Array.isArray(data.cats) ? data.cats.filter((g) => g && g.name && Array.isArray(g.subs)) : []);
      await db.setKV('wallets', Array.isArray(data.wallets) ? data.wallets.filter((w) => typeof w === 'string') : []);
      await db.setKV('assets', Array.isArray(data.assets) ? data.assets.filter((a) => a && a.id && a.name && Number.isFinite(a.value)) : []);
      await db.setKV('goals', Array.isArray(data.goals) ? data.goals.filter((g) => g && g.id && g.name && Number.isFinite(g.target)) : []);
      await load();
      cloud.replaceAll(state.items);
      cloud.saveMeta();
      toast(tr('Backup dipulihkan'));
      render();
    } catch (err) {
      toast(tr('Gagal memulihkan: ') + err.message);
    }
  };
  $('#wipe').onclick = async () => {
    if (!state.items.length || !confirm(tr('Hapus semua transaksi dari perangkat ini? Tindakan ini tidak bisa dibatalkan.'))) return;
    await db.clear();
    state.items = [];
    cloud.replaceAll([]);
    toast(tr('Semua data dihapus'));
    render();
  };
}
