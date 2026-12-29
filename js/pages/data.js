// Impor & Ekspor page: Excel / CSV import, CSV export, backup / restore.
import { checkFile, cleanItems, cleanMeta, calendarDate, restoreRules, LIMITS } from '../core/sanitize.js';
import * as db from '../core/db.js';
import { demo } from '../config/demo.js';
import * as cloud from '../services/cloud.js';
import { t as tr, lang } from '../core/i18n.js';
import { monthName, num, today } from '../core/format.js';
import { newOnly, rowsToTransactions, toCsv } from '../core/model.js';
import { parseCsvRows } from '../core/csv.js';
import { load, months, privateEntry, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { readXlsx } from '../lib/xlsx-reader.js';
import { ic } from '../ui/icons.js';
import { render, renderNav, toast } from '../ui/shell.js';

// ---------- data ----------
function exportItems() {
  return cloud.isFamilyWorkspace()
    ? state.items.filter(item => !privateEntry(item)).map(item => ({ ...item, privacy: 'shared' }))
    : state.items;
}

function validateEntries(input) {
  const cleaned = cleanItems(input);
  if (cleaned.length !== input.length || input.some(t => !calendarDate(t.date) ||
    !Number.isFinite(Number(t.amount)) || Math.abs(Number(t.amount)) > LIMITS.amount)) {
    throw new Error(tr('Data transaksi tidak valid, duplikat, atau melebihi batas.'));
  }
  return cleaned;
}

function validateMeta(data) {
  const meta = cleanMeta(data);
  const invalid = () => { throw new Error(tr('File backup tidak valid.')); };
  for (const key of Object.keys(meta)) {
    if (!Object.hasOwn(data, key)) {
      delete meta[key];
      continue;
    }
    const raw = data[key];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) !== Array.isArray(meta[key])) invalid();
    if (Array.isArray(raw) && raw.length !== meta[key].length) invalid();
  }
  if (meta.familyData) {
    for (const [key, rows] of Object.entries(meta.familyData)) {
      const raw = data.familyData[key];
      if (raw !== undefined && (!Array.isArray(raw) || rows.length !== raw.length)) invalid();
    }
  }
  for (const [month, entries] of Object.entries(data.mbudgets || {})) {
    if (!entries || typeof entries !== 'object' || Array.isArray(entries) ||
        !meta.mbudgets[month] || Object.keys(entries).length !== Object.keys(meta.mbudgets[month]).length) invalid();
  }
  if (meta.budgets && Object.keys(data.budgets).length !== Object.keys(meta.budgets).length) invalid();
  for (const key of ['budgetFunds','budgetDebtPlans']) if (meta[key] && Object.keys(data[key]).length !== Object.keys(meta[key]).length) invalid();
  if ('automation' in data) meta.automation = restoreRules(data.automation);
  return meta;
}

let busy = false;
async function withDataLock(task) {
  if (busy) return toast(tr('Tunggu hingga penyimpanan selesai.'));
  busy = true;
  const workspace = db.workspaceKey();
  const session = cloud.sessionId();
  const check = () => {
    if (workspace !== db.workspaceKey() || session !== cloud.sessionId()) throw new Error(tr('Ruang data berubah.'));
  };
  try {
    await task(check);
  } catch (error) {
    toast(error.message);
  } finally {
    busy = false;
  }
}

export function renderData(page) {
  const ms = months();
  const text = (id,en) => lang === 'en' ? en : id;
  page.innerHTML = `
    <section class="card data-import-card"><div class="card-head"><h2>${tr('Impor dari Excel / CSV')}</h2></div>
      <p class="small muted">${tr('CSV memerlukan kolom Tanggal, Tipe, dan Jumlah; kolom lain opsional.')}</p>
      <div class="field data-import-mode"><span>${text('Cara memasukkan transaksi','How to import transactions')}</span>
      <div class="seg" id="imode"><button type="button" data-v="merge" aria-pressed="true">${tr('Gabungkan')}</button><button type="button" data-v="replace" aria-pressed="false">${tr('Ganti semua')}</button></div></div>
      <p id="import-merge-hint" class="muted small">${tr('Gabungkan akan melewati transaksi yang sudah ada, jadi aman untuk impor ulang file terbaru.')}</p>
      <div id="import-replace-warning" class="data-risk-note" role="status" hidden><span>${ic('alert')}</span><div><b>${text('Perhatian: transaksi lama akan diganti','Warning: existing transactions will be replaced')}</b><p>${text('Unduh cadangan dulu. Anda akan diminta konfirmasi sebelum mengganti transaksi yang sudah ada.','Download a backup first. You will be asked to confirm before replacing existing transactions.')}</p></div></div>
      <label class="drop" id="drop" role="button" tabindex="${demo ? -1 : 0}" aria-controls="file" ${demo ? 'aria-disabled="true"' : ''}>${ic('upload')}<b>${tr('Pilih file .xlsx atau .csv')}</b><span class="small">${tr('atau seret file ke sini')}</span>
        <input type="file" id="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label>
      <p class="status" id="istatus" role="status"></p>
    </section>
    <h2 class="section-title">${tr('Cadangan dan ekspor')}</h2>
    <div class="card data-portability-note"><span aria-hidden="true">${ic('shield')}</span><div><b>${text('Data tetap milikmu','Your data stays yours')}</b><p class="small muted">${text('CSV untuk transaksi; JSON untuk cadangan lengkap ruang aktif. File unduhan bisa berisi catatan dan nominal yang sensitif, termasuk saat privasi tampilan aktif. Simpan di perangkat tepercaya.','CSV for transactions; JSON for a complete backup of the active workspace. Downloads may contain sensitive records and amounts, even when display privacy is on. Keep files on a trusted device.')}</p></div></div>
    <div class="menu data-export-menu">
      <button id="csv"><span class="mi">${ic('file')}</span><span class="txt">${tr('Ekspor CSV')}<small>${tr('Kolom sama dengan export Excel')}</small></span><span class="chev">${ic('download')}</span></button>
      <button id="backup"><span class="mi">${ic('shield')}</span><span class="txt">${tr('Backup lengkap')}<small>${tr('Transaksi, anggaran, aset, target, dompet, kategori, grup tag, acuan zakat, dan data Family Hub (.json)')}</small></span><span class="chev">${ic('download')}</span></button>
    </div>
    <section class="card"><div class="card-head"><h2>${tr('Penyimpanan')}</h2></div>
      <p class="small muted">${state.items.length ? tr('{n} transaksi tersimpan di perangkat ini, dari {a} sampai {b}.', { n: num(state.items.length), a: monthName(ms.at(-1)), b: monthName(ms[0]) }) : tr('Belum ada data tersimpan.')}</p>
    </section>
    <section class="card data-risk-zone" aria-labelledby="data-risk-title"><div class="data-risk-title"><span>${ic('alert')}</span><div><h2 id="data-risk-title">${text('Zona tindakan berisiko','Danger zone')}</h2><p class="small muted">${text('Buat cadangan sebelum melanjutkan. Tindakan di bawah dapat mengubah atau menghapus isi ruang ini.','Back up first. The actions below can replace or remove data in this workspace.')}</p></div></div>
      <div class="data-risk-action"><div><h3>${tr('Pulihkan dari backup')}</h3><p class="small muted">${text('Mengganti data ruang ini dengan isi cadangan .json. Tinjau konfirmasi sebelum melanjutkan.','Replace this workspace with a .json backup. Review the confirmation before proceeding.')}</p></div>
      <label class="btn ghost data-restore-trigger" role="button" tabindex="${demo ? -1 : 0}" aria-controls="restore" ${demo ? 'aria-disabled="true"' : ''}>${ic('upload')}${text('Pilih file cadangan','Choose backup file')}<input type="file" id="restore" accept=".json,application/json" hidden></label></div>
      <details class="reset-panel"><summary>${ic('trash')}${tr('Hapus semua data')} &middot; ${tr(cloud.isFamilyWorkspace() ? 'Keluarga' : 'Pribadi')}</summary>
      <p class="small muted">${text('Data ruang aktif dapat terhapus permanen. Jika tersinkron, perubahan juga bisa berlaku di cloud dan perangkat lain.','Data in this workspace may be permanently removed. If synced, changes may also affect the cloud and other devices.')}</p>
      <button class="btn danger block" id="wipe">${ic('trash')}${text('Konfirmasi hapus semua data','Confirm removal of all data')}</button></details>
    </section>`;
  if(demo){
    page.querySelectorAll('button,input').forEach(el=>{el.disabled=true;el.title=tr('Terkunci di demo');});
    return; // No drop/input/restore/export handlers for preview files.
  }
  let mode = 'merge';
  $$('#imode button', page).forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.v;
    $$('#imode button', page).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    $('#import-replace-warning', page).hidden = mode !== 'replace';
    $('#import-merge-hint', page).hidden = mode === 'replace';
  }));
  // Native file inputs retain existing change handlers. Keyboard opens the same picker.
  $$('[role=button][aria-controls]', page).forEach(label => label.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    document.getElementById(label.getAttribute('aria-controls'))?.click();
  }));
  const status = $('#istatus');
  const doImport = file => withDataLock(async check => {
    const replace = mode === 'replace';
    if (!file) return;
    if (replace && state.items.length && !confirm(tr('Ganti {n} transaksi yang ada dengan isi file ini?', { n: num(state.items.length) }))) return;
    status.textContent = tr('Membaca file…');
    try {
      const isCsv = /\.csv$/i.test(file.name);
      if (!isCsv && !/\.xlsx$/i.test(file.name)) throw new Error(tr('Pilih file .xlsx atau .csv.'));
      checkFile(file, isCsv ? 'csv' : 'xlsx');
      const { rows, sheetName } = isCsv
        ? { rows: parseCsvRows(await file.text()), sheetName: file.name }
        : await readXlsx(await file.arrayBuffer());
      const parsed = await rowsToTransactions(rows);
      check();
      const skipped = parsed.skipped;
      if (replace && skipped.length) throw new Error(tr('Perbaiki baris yang tidak valid sebelum mengganti data.'));
      let items = validateEntries(parsed.items);
      if (!items.length) throw new Error('Tidak ada transaksi yang terbaca dari file ini.');
      if (cloud.isFamilyWorkspace()) {
        if (items.some((item) => state.privateWallets.includes(item.wallet) || state.privateWallets.includes(item.toWallet))) {
          throw new Error(tr('File ini memakai dompet pribadi. Impor dari ruang pribadi agar datanya tidak dibagikan.'));
        }
        items = items.map((item) => ({ ...item, privacy: 'shared' }));
      }
      const added = replace ? items : newOnly(state.items, items);
      if (!replace && state.items.length + added.length > LIMITS.items) throw new Error(tr('Terlalu banyak transaksi.'));
      await db.commitLedger(added, { replace, insertOnly: true });
      check();
      await load();
      check();
      const cloudSaved = !cloud.currentUser() || (replace ? await cloud.replaceAll(added) : await cloud.putMany(added));
      if (!cloudSaved) throw new Error(tr('Tersimpan lokal. Sinkronisasi cloud belum selesai.'));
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
  });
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
  $('#csv').onclick = () => download(toCsv(exportItems()), `catatan-belanja-${today()}.csv`, 'text/csv;charset=utf-8');
  $('#backup').onclick = () => withDataLock(async check => {
    const rules = await db.getKV('automation') || [];
    check();
    const automation = cloud.isFamilyWorkspace() ? rules.filter(r => !privateEntry(r)) : rules;
    const data = {
      app: 'catatan-belanja', version: 3, exportedAt: new Date().toISOString(),
      scope: cloud.isFamilyWorkspace() ? 'family' : 'personal',
      transactions: exportItems(), automation, budgets: state.budgets, mbudgets: state.mbudgets, budgetFunds: state.budgetFunds, budgetDebtPlans: state.budgetDebtPlans, budgetCaps: state.budgetCaps,
      budgetSubs: state.budgetSubs, tagGroups: state.tagGroups, cats: state.cats,
      wallets: state.extraWallets.filter(name => !cloud.isFamilyWorkspace() || !state.privateWallets.includes(name)),
      goals: state.goals, assets: state.assets, zakatConfig: state.zakat, familyData: state.familyData
    };
    download(JSON.stringify(data, null, 1), `catatan-belanja-backup-${today()}.json`, 'application/json');
  });
  $('#restore').onchange = e => withDataLock(async check => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      checkFile(file, 'json');
      const data = JSON.parse(await file.text());
      check();
      if (!data || !Array.isArray(data.transactions) || (data.app && data.app !== 'catatan-belanja') ||
          (data.version != null && ![1, 2, 3].includes(Number(data.version)))) {
        throw new Error(tr('File backup tidak valid.'));
      }
      const clean = validateEntries(data.transactions);
      const meta = validateMeta(data);
      if (cloud.isFamilyWorkspace() && (data.scope === 'personal' ||
          clean.some(item => item.privacy !== 'shared' || privateEntry(item)) ||
          meta.automation?.some(privateEntry) || meta.wallets?.some(name => state.privateWallets.includes(name)))) {
        throw new Error(tr('Backup berisi data pribadi atau format lama. Buka ruang pribadi untuk memulihkannya agar tidak dibagikan.'));
      }
      const prompt = tr('Ganti semua data dengan isi backup ({n} transaksi)?', { n: num(clean.length) });
      const notice = meta.automation?.length ? tr('Aturan yang dipulihkan akan dijeda.') : '';
      if (!confirm([prompt, notice].filter(Boolean).join(' '))) return;
      await db.commitLedger(clean, { replace: true, meta });
      check();
      await load();
      check();
      render();
      if (cloud.currentUser()) {
        const saved = await cloud.replaceAll(clean);
        check();
        if (!saved) return toast(tr('Tersimpan lokal. Sinkronisasi cloud belum selesai.'));
        cloud.saveMeta();
      }
      toast(tr('Backup dipulihkan'));
    } catch (err) {
      toast(tr('Gagal memulihkan: ') + err.message);
    }
  });
  $('#wipe').onclick = () => withDataLock(async check => {
    const online = !!cloud.currentUser();
    const msg = online && cloud.isFamilyWorkspace()
      ? tr('Reset semua transaksi dan pengaturan bersama di workspace keluarga ini? Perubahan berlaku untuk seluruh anggota. Data pribadi Anda di ruang pribadi tidak ikut dihapus.')
      : online
      ? tr('Reset SEMUA data di perangkat ini DAN di cloud (akun {e})? Data keuangan, acuan zakat, agenda, perawatan rumah, jurnal, dan tautan Family Hub akan dihapus dari akun ini serta perangkat lain yang tersinkron. Tindakan ini tidak bisa dibatalkan. Pastikan perangkat lain memuat versi terbaru dan online agar salinan lama tidak kembali.', { e: cloud.currentUser().email || '' })
      : tr('Hapus semua data keuangan, zakat, dan Family Hub dari perangkat ini? Tindakan ini tidak bisa dibatalkan.');
    if (!confirm(msg)) return;
    toast(tr('Menghapus…'));
    if (online && !(await cloud.resetAll())) return void toast(tr('Gagal menghapus data di cloud. Cek internet lalu coba lagi.'));
    check();
    await db.commitLedger([], { replace: true, meta: { ...cleanMeta({}), automation: [] } });
    check();
    await load();
    check();
    toast(tr(online ? 'Semua data dihapus dari perangkat ini dan cloud' : 'Semua data dihapus dari perangkat ini'));
    render();
  });
}
