// Impor & Ekspor page: Excel / CSV import, CSV export, backup / restore.
import { checkFile, cleanItems, cleanMeta } from '../core/sanitize.js';
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr } from '../core/i18n.js';
import { monthName, num, today } from '../core/format.js';
import { newOnly, rowsToTransactions, toCsv } from '../core/model.js';
import { parseCsvRows } from '../core/csv.js';
import { load, months, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { readXlsx } from '../lib/xlsx-reader.js';
import { ic } from '../ui/icons.js';
import { render, renderNav, toast } from '../ui/shell.js';

// ---------- data ----------
export function renderData(page) {
  const ms = months();
  page.innerHTML = `
    <div class="card"><div class="card-head"><h2>${tr('Impor dari Excel / CSV')}</h2></div>
      <label class="drop" id="drop">${ic('upload')}<b>${tr('Pilih file .xlsx atau .csv')}</b><span class="small">${tr('atau seret file ke sini')}</span>
        <input type="file" id="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label>
      <p class="small muted" style="margin-top:10px">${tr('CSV memerlukan kolom Tanggal, Tipe, dan Jumlah; kolom lain opsional.')}</p>
      <div class="spacer"></div>
      <div class="seg" id="imode" style="margin-top:12px"><button type="button" data-v="merge" aria-pressed="true">${tr('Gabungkan')}</button><button type="button" data-v="replace" aria-pressed="false">${tr('Ganti semua')}</button></div>
      <p class="muted small" style="margin-top:10px">${tr('Gabungkan akan melewati transaksi yang sudah ada, jadi aman untuk impor ulang file terbaru.')}</p>
      <p class="status" id="istatus" role="status" style="margin-top:10px"></p>
    </div>
    <div class="menu">
      <button id="csv"><span class="mi">${ic('file')}</span><span class="txt">${tr('Ekspor CSV')}<small>${tr('Kolom sama dengan export Excel')}</small></span><span class="chev">${ic('download')}</span></button>
      <button id="backup"><span class="mi">${ic('shield')}</span><span class="txt">${tr('Backup lengkap')}<small>${tr('Transaksi, anggaran, aset, target, dompet, kategori, grup tag, acuan zakat, dan data Family Hub (.json)')}</small></span><span class="chev">${ic('download')}</span></button>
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
      const isCsv = /\.csv$/i.test(file.name);
      if (!isCsv && !/\.xlsx$/i.test(file.name)) throw new Error(tr('Pilih file .xlsx atau .csv.'));
      checkFile(file, isCsv ? 'csv' : 'xlsx');
      const { rows, sheetName } = isCsv
        ? { rows: parseCsvRows(await file.text()), sheetName: file.name }
        : await readXlsx(await file.arrayBuffer());
      const parsed = await rowsToTransactions(rows);
      let items = cleanItems(parsed.items), skipped = parsed.skipped;
      if (!items.length) throw new Error('Tidak ada transaksi yang terbaca dari file ini.');
      if (cloud.isFamilyWorkspace()) {
        if (items.some((item) => state.privateWallets.includes(item.wallet) || state.privateWallets.includes(item.toWallet))) {
          throw new Error(tr('File ini memakai dompet pribadi. Impor dari ruang pribadi agar datanya tidak dibagikan.'));
        }
        items = items.map((item) => ({ ...item, privacy: 'shared' }));
      }
      let added = items;
      if (mode === 'replace') await db.clear(); else added = newOnly(state.items, items);
      await db.putMany(added);
      await load();
      const cloudSaved = !cloud.currentUser() || (mode === 'replace' ? await cloud.replaceAll(state.items) : await cloud.putMany(added));
      if (!cloudSaved) throw new Error(tr('Gagal menyimpan transaksi ke cloud.'));
      db.persist();
      const dup = items.length - added.length;
      status.innerHTML = `<span class="pos">✓</span> ` + esc(
        tr('Berhasil: {n} transaksi ditambahkan dari file "{s}"', { n: num(added.length), s: sheetName }) +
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
  $('#backup').onclick = () => download(JSON.stringify({ app: 'catatan-belanja', version: 2, exportedAt: new Date().toISOString(), transactions: state.items.map((item) => cloud.isFamilyWorkspace() ? { ...item, privacy: 'shared' } : item), budgets: state.budgets, mbudgets: state.mbudgets, budgetSubs: state.budgetSubs, tagGroups: state.tagGroups, cats: state.cats, wallets: state.extraWallets, goals: state.goals, assets: state.assets, zakatConfig: state.zakat, familyData: state.familyData }, null, 1), `catatan-belanja-backup-${today()}.json`, 'application/json');
  $('#restore').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      checkFile(file, 'json');
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.transactions)) throw new Error(tr('File backup tidak valid.'));
      if (cloud.isFamilyWorkspace() && data.transactions.some((item) => item?.privacy !== 'shared')) {
        throw new Error(tr('Backup berisi data pribadi atau format lama. Buka ruang pribadi untuk memulihkannya agar tidak dibagikan.'));
      }
      if (!confirm(tr('Ganti semua data dengan isi backup ({n} transaksi)?', { n: num(data.transactions.length) }))) return;
      // every field is type-checked and length-limited; unknown or unsafe values are dropped
      const clean = cleanItems(data.transactions);
      const meta = cleanMeta(data);
      await db.clear();
      await db.putMany(clean);
      const metaKeys = ['budgets', 'mbudgets', 'budgetSubs', 'cats', 'wallets', 'assets', 'goals', 'zakatConfig', 'familyData'];
      if (Array.isArray(data.tagGroups)) metaKeys.push('tagGroups');
      await Promise.all(metaKeys.map((k) => db.setKV(k, meta[k])));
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
    const online = !!cloud.currentUser();
    const msg = online && cloud.isFamilyWorkspace()
      ? tr('Reset semua transaksi dan pengaturan bersama di workspace keluarga ini? Perubahan berlaku untuk seluruh anggota. Data pribadi Anda di ruang pribadi tidak ikut dihapus.')
      : online
      ? tr('Reset SEMUA data di perangkat ini DAN di cloud (akun {e})? Data keuangan, acuan zakat, agenda, perawatan rumah, jurnal, dan tautan Family Hub akan dihapus dari akun ini serta perangkat lain yang tersinkron. Tindakan ini tidak bisa dibatalkan. Pastikan perangkat lain memuat versi terbaru dan online agar salinan lama tidak kembali.', { e: cloud.currentUser().email || '' })
      : tr('Hapus semua data keuangan, zakat, dan Family Hub dari perangkat ini? Tindakan ini tidak bisa dibatalkan.');
    if (!confirm(msg)) return;
    toast(tr('Menghapus…'));
    if (online && !(await cloud.resetAll())) return void toast(tr('Gagal menghapus data di cloud. Cek internet lalu coba lagi.'));
    await db.clear();
    await Promise.all([
      db.setKV('budgets', {}), db.setKV('mbudgets', {}), db.setKV('budgetSubs', {}),
      db.setKV('cats', []), db.setKV('wallets', []), db.setKV('goals', []), db.setKV('assets', []),
      db.setKV('zakatConfig', cleanMeta({}).zakatConfig), db.setKV('familyData', cleanMeta({}).familyData),
      db.setKV('tagGroups', []),
    ]);
    await load();
    toast(tr(online ? 'Semua data dihapus dari perangkat ini dan cloud' : 'Semua data dihapus dari perangkat ini'));
    render();
  };
}
