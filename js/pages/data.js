// Impor & Ekspor page: Excel / CSV import, CSV export, backup / restore.
import { checkFile, cleanItems, cleanMeta, calendarDate, restoreRules, LIMITS } from '../core/sanitize.js';
import * as db from '../core/db.js';
import { demo } from '../config/demo.js';
import * as cloud from '../services/cloud.js';
import { t as tr, lang } from '../core/i18n.js';
import { isHidden, monthName, money, num, today } from '../core/format.js';
import { TYPES, rowsToTransactions, toCsv } from '../core/model.js';
import { parseCsvRows } from '../core/csv.js';
import { BANK_TEMPLATE, parseStatementCsv, unseenImportedItems } from '../features/import-review.js';
import { allWallets, load, months, privateEntry, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { readXlsx } from '../lib/xlsx-reader.js';
import { encryptionAvailable, isEncryptedBackup, validateEncryptedBackup, validBackupPassword, encryptBackup, decryptBackup } from '../features/encrypted-backup.js';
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

// Backup password stays in memory only. The sheet is tied to this render and
// workspace; navigating away or changing session invalidates the operation.
function backupPassword(mode, text, check, anchor) {
  if (!encryptionAvailable()) throw new Error(text('Cadangan terenkripsi perlu browser yang mendukung Web Crypto pada koneksi aman.', 'Encrypted backup requires Web Crypto in a secure browser context.'));
  const create = mode === 'export';
  const dialog = document.createElement('dialog');
  dialog.id = 'backup-password-dialog';
  dialog.className = 'sheet ui-sheet data-password-sheet';
  dialog.setAttribute('aria-labelledby', 'backup-password-title');
  dialog.innerHTML = '<form class="sheet-in" novalidate autocomplete="off"><div class="grab"></div>' +
    '<header class="sheet-head"><h2 id="backup-password-title">' + (create ? text('Lindungi file cadangan', 'Protect the backup file') : text('Buka cadangan terenkripsi', 'Unlock encrypted backup')) + '</h2><button type="button" class="icon-btn" data-cancel aria-label="' + tr('Tutup') + '">' + ic('close') + '</button></header>' +
    '<p class="muted small">' + (create ? text('Gunakan frasa sandi unik (12–128 karakter), misalnya 5 kata acak. Jangan pakai PIN atau sandi akunmu.', 'Use a unique passphrase (12–128 characters), for example 5 random words. Do not use a PIN or account password.') : text('Masukkan sandi asli untuk membuka file di perangkat ini.', 'Enter the original passphrase to unlock the file on this device.')) + '</p>' +
    '<div class="data-password-warning">' + ic('alert') + '<p>' + text('Jika sandi hilang, Ragad tidak dapat memulihkan file. Ragad tidak menyimpan atau mengirim sandi.', 'If you lose the passphrase, Ragad cannot recover this file. Ragad does not store or send the passphrase.') + '</p></div>' +
    '<label class="field"><span>' + text('Frasa sandi', 'Passphrase') + '</span><input id="backup-password" type="password" autocomplete="new-password" autocapitalize="none" spellcheck="false" maxlength="128" aria-describedby="backup-password-error" required></label>' +
    (create ? '<label class="field"><span>' + text('Ulangi frasa sandi', 'Repeat the passphrase') + '</span><input id="backup-password-confirm" type="password" autocomplete="new-password" autocapitalize="none" spellcheck="false" maxlength="128" required></label>' : '') +
    '<p id="backup-password-error" class="error" role="alert"></p><div class="actions"><button class="btn ghost" type="button" data-cancel>' + tr('Batal') + '</button><button class="btn primary" type="submit">' + (create ? text('Enkripsi & unduh', 'Encrypt & download') : text('Buka file', 'Unlock file')) + '</button></div></form>';
  return new Promise(resolve => {
    const field=dialog.querySelector('#backup-password'), confirmation=dialog.querySelector('#backup-password-confirm');
    const error=dialog.querySelector('#backup-password-error');
    let settled=false;
    const guard=()=>{check();if(!anchor.isConnected || document.documentElement.dataset.route!=='data' || location.hash.slice(1).split('?')[0]!=='data') throw new Error(text('Halaman atau ruang data berubah.', 'Page or workspace changed.'));};
    const finish=(value=null)=>{
      if(settled)return;
      settled=true;
      field.value=''; if(confirmation)confirmation.value='';
      window.removeEventListener('hashchange',cancel);window.removeEventListener('pagehide',cancel);
      clearInterval(monitor);
      if(dialog.open)dialog.close();
      dialog.remove();
      if(anchor.isConnected)anchor.focus({preventScroll:true});
      resolve(value);
    };
    const cancel=()=>finish();
    // A cloud account change can happen without a hashchange. Poll only while this
    // modal is open, and re-check the exact context before accepting its input.
    const monitor=setInterval(()=>{try{guard();}catch{cancel();}},200);
    window.addEventListener('hashchange',cancel);
    window.addEventListener('pagehide',cancel);
    dialog.addEventListener('cancel',e=>{e.preventDefault();cancel();});
    dialog.addEventListener('close',cancel);
    dialog.querySelectorAll('[data-cancel]').forEach(button=>button.onclick=cancel);
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      try{guard();}catch{cancel();return;}
      const password=field.value;
      if(!validBackupPassword(password)){
        error.textContent=text('Gunakan 12–128 karakter untuk frasa sandi.', 'Use 12–128 characters for your passphrase.');field.focus();return;
      }
      if(create && confirmation.value!==password){
        error.textContent=text('Frasa sandi tidak cocok.', 'Passphrases do not match.');confirmation.focus();return;
      }
      finish(password);
    };
    try{guard();document.body.append(dialog);dialog.showModal();field.focus();}
    catch{cancel();}
  });
}

function backupCryptoMessage(error, text) {
  return ({
    'invalid-envelope':text('Format cadangan terenkripsi tidak valid atau belum didukung.', 'Invalid or unsupported encrypted backup format.'),
    'decrypt-failed':text('Sandi salah atau file rusak. Tidak ada data yang diubah.', 'Incorrect passphrase or damaged file. No data was changed.'),
    'crypto-unavailable':text('Enkripsi tidak tersedia di browser ini.', 'Encryption is unavailable in this browser.'),
    'backup-too-large':text('Data terlalu besar untuk cadangan terenkripsi (maks. 32 MB).', 'Data is too large for encrypted backup (max. 32 MB).'),
    'password':text('Frasa sandi harus 12–128 karakter.', 'Passphrase must be 12–128 characters.')
  })[error.code] || text('Cadangan terenkripsi gagal diproses. Tidak ada file baru yang diunduh.', 'Unable to process encrypted backup. No new file was downloaded.');
}

export function renderData(page) {
  const ms = months();
  const text = (id,en) => lang === 'en' ? en : id;
  page.innerHTML = `
    <section class="card data-import-card"><div class="card-head"><h2>${text('Impor & tinjau draf','Import & review drafts')}</h2><span class="inbox-pill">${ic('lock')}${text('Lokal','Local')}</span></div>
      <div class="import-steps" aria-label="${text('Langkah impor','Import steps')}"><span data-import-step="1" aria-current="step"><b>1</b> ${text('Pilih file','Choose file')}</span><span data-import-step="2"><b>2</b> ${text('Tinjau draf','Review drafts')}</span><span data-import-step="3"><b>3</b> ${text('Simpan','Save')}</span></div>
      <p class="small muted">${text('Pindah dari catatan lama tanpa mengulang input. File dibaca di perangkat ini; transaksi baru masuk ke catatan setelah kamu meninjau dan menekan simpan.','Move from another ledger without retyping. Files are read on this device; transactions enter your ledger only after you review and press save.')}</p>
      <label class="field"><span>${text('Format file','File format')}</span><select id="import-format"><option value="native">${text('Excel / CSV (Tanggal, Tipe, Jumlah)','Excel / CSV (Date, Type, Amount)')}</option><option value="bank">${text('Mutasi sederhana (CSV Debit / Kredit)','Simple statement (Debit / Credit CSV)')}</option></select></label>
      <p class="small muted" id="native-format-hint">${tr('CSV memerlukan kolom Tanggal, Tipe, dan Jumlah; kolom lain opsional.')} ${text('Ubah nama kolom ekspor aplikasi lain agar sesuai format Ragad.','Rename export columns from another app to match Ragad’s format.')}</p>
      <div id="bank-format-box" hidden>
        <label class="field"><span>${text('Dompet tujuan, ketik nama atau pilih','Destination wallet, type a name or choose')}</span><input id="bank-wallet" maxlength="200" autocomplete="off" list="bank-wallets" placeholder="${text('Contoh: Rekening utama','Example: Main bank')}"></label>
        <datalist id="bank-wallets">${allWallets().map(([name])=>name).filter(name=>!state.sharedWorkspace&&!cloud.isFamilyWorkspace()||!state.privateWallets.includes(name)).map(name=>`<option value="${esc(name)}"></option>`).join('')}</datalist>
        <p class="small muted">${text('Kolom Tanggal, Debit, Kredit wajib; Catatan dan Kategori opsional. Tanggal YYYY-MM-DD atau DD/MM/YYYY. Isi satu kolom nominal dengan rupiah bulat (contoh 35000), kosongkan kolom lain. Debit = pengeluaran, kredit = pemasukan. Transfer internal, utang, saldo awal, dan format bank lain tidak didukung template ini. Kategori kosong tidak ditebak.','Date, Debit and Credit columns are required; Note and Category are optional. Dates: YYYY-MM-DD or DD/MM/YYYY. Fill one amount column with whole rupiah (e.g. 35000), leave the other blank. Debit = expense, credit = income. Internal transfers, debt, opening balances and other bank formats are not supported by this template. Missing categories are not guessed.')}</p>
        <button type="button" class="btn ghost block" id="bank-template">${ic('download')}${text('Unduh template CSV kosong','Download blank CSV template')}</button>
      </div>
      <div class="field data-import-mode"><span>${text('Cara memasukkan transaksi','How to import transactions')}</span>
      <div class="seg" id="imode"><button type="button" data-v="merge" aria-pressed="true">${tr('Gabungkan')}</button><button type="button" data-v="replace" aria-pressed="false">${tr('Ganti semua')}</button></div></div>
      <p id="import-merge-hint" class="muted small">${tr('Gabungkan akan melewati transaksi yang sudah ada, jadi aman untuk impor ulang file terbaru.')}</p>
      <div id="import-replace-warning" class="data-risk-note" role="status" hidden><span>${ic('alert')}</span><div><b>${text('Perhatian: transaksi lama akan diganti','Warning: existing transactions will be replaced')}</b><p>${text('Unduh cadangan dulu. Anda akan diminta konfirmasi sebelum mengganti transaksi yang sudah ada.','Download a backup first. You will be asked to confirm before replacing existing transactions.')}</p></div></div>
      <label class="drop" id="drop" role="button" tabindex="${demo ? -1 : 0}" aria-controls="file" ${demo ? 'aria-disabled="true"' : ''}>${ic('upload')}<b>${tr('Pilih file .xlsx atau .csv')}</b><span class="small">${tr('atau seret file ke sini')}</span>
        <input type="file" id="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label>
      <div id="import-review" class="import-review" hidden aria-labelledby="import-review-title"></div>
      <p class="status" id="istatus" role="status"></p>
    </section>
    <h2 class="section-title">${tr('Cadangan dan ekspor')}</h2>
    <div class="card data-portability-note"><span aria-hidden="true">${ic('shield')}</span><div><b>${text('Data tetap milikmu','Your data stays yours')}</b><p class="small muted">${text('Cadangkan ruang aktif. Cadangan terenkripsi melindungi file unduhan, bukan data di browser atau sinkronisasi cloud. CSV dan JSON biasa tetap dapat dibaca siapa pun, termasuk saat privasi tampilan aktif.','Back up the current workspace. Encrypted backup protects the download file, not browser storage or cloud sync. CSV and plain JSON are readable by anyone, even when display privacy is on.')}</p></div></div>
    <h3 class="section-title p1-data-subtitle">${text('Ekspor laporan','Export reports')}</h3><div class="menu data-export-menu">
      <button id="csv"><span class="mi">${ic('file')}</span><span class="txt">${tr('Ekspor CSV')}<small>${tr('Kolom sama dengan export Excel')}</small></span><span class="chev">${ic('download')}</span></button>
    </div><h3 class="section-title p1-data-subtitle">${text('Cadangan lengkap','Full backups')}</h3><div class="menu data-export-menu">
      <button id="backup-encrypted"><span class="mi">${ic('lock')}</span><span class="txt">${text('Backup terenkripsi (.json)','Encrypted backup (.json)')}<small>${text('Direkomendasikan: lindungi file dengan frasa sandi. Maks. 32 MB.','Recommended: protect the file with a passphrase. Max. 32 MB.')}</small></span><span class="chev">${ic('download')}</span></button>
      <button id="backup"><span class="mi">${ic('shield')}</span><span class="txt">${text('Backup tanpa enkripsi (.json)','Unencrypted backup (.json)')}<small>${text('Cadangan lengkap yang bisa dibaca siapa pun. Simpan di tempat tepercaya.','Full backup readable by anyone. Store it somewhere trusted.')}</small></span><span class="chev">${ic('download')}</span></button>
    </div>
    <section class="card"><div class="card-head"><h2>${tr('Penyimpanan')}</h2></div>
      <p class="small muted">${state.items.length ? tr('{n} transaksi tersimpan di perangkat ini, dari {a} sampai {b}.', { n: num(state.items.length), a: monthName(ms.at(-1)), b: monthName(ms[0]) }) : tr('Belum ada data tersimpan.')}</p>
    </section>
    <section class="card data-risk-zone" aria-labelledby="data-risk-title"><div class="data-risk-title"><span>${ic('alert')}</span><div><h2 id="data-risk-title">${text('Zona tindakan berisiko','Danger zone')}</h2><p class="small muted">${text('Buat cadangan sebelum melanjutkan. Tindakan di bawah dapat mengubah atau menghapus isi ruang ini.','Back up first. The actions below can replace or remove data in this workspace.')}</p></div></div>
      <div class="data-risk-action"><div><h3>${tr('Pulihkan dari backup')}</h3><p class="small muted">${text('Pilih cadangan biasa atau terenkripsi (.json). Untuk file terenkripsi, masukkan frasa sandi terlebih dulu. Tinjau konfirmasi penggantian data sebelum melanjutkan.','Choose a plain or encrypted .json backup. Encrypted files require the passphrase first. Review the replacement confirmation before proceeding.')}</p></div>
      <label class="btn ghost data-restore-trigger" role="button" tabindex="${demo ? -1 : 0}" aria-controls="restore" ${demo ? 'aria-disabled="true"' : ''}>${ic('upload')}${text('Pilih file cadangan','Choose backup file')}<input type="file" id="restore" accept=".json,application/json" hidden></label></div>
      <details class="reset-panel"><summary>${ic('trash')}${tr('Hapus semua data')} &middot; ${tr(cloud.isFamilyWorkspace() ? 'Keluarga' : 'Pribadi')}</summary>
      <p class="small muted">${text('Data ruang aktif dapat terhapus permanen. Jika tersinkron, perubahan juga bisa berlaku di cloud dan perangkat lain.','Data in this workspace may be permanently removed. If synced, changes may also affect the cloud and other devices.')}</p>
      <button class="btn danger block" id="wipe">${ic('trash')}${text('Konfirmasi hapus semua data','Confirm removal of all data')}</button></details>
    </section>`;
  if(demo){
    page.querySelectorAll('button,input,select').forEach(el=>{el.disabled=true;el.title=tr('Terkunci di demo');});
    return; // No drop/input/restore/export handlers for preview files.
  }
  let mode = 'merge', revision = 0, draft = null, revealTimer;
  const review = $('#import-review',page), status = $('#istatus',page), fileInput=$('#file',page);
  const format=$('#import-format',page), bankWallet=$('#bank-wallet',page);
  const active = () => review.isConnected && $('#import-review',page)===review && location.hash.slice(1).split('?')[0]==='data';
  const setStep = step => page.querySelectorAll('[data-import-step]').forEach(el=>{const current=Number(el.dataset.importStep);el.classList.toggle('step-done',current<step);if(current===step)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');});
  const clearDraft = () => {
    setStep(1);
    revision++;clearTimeout(revealTimer);
    draft=null;review.hidden=true;review.innerHTML='';fileInput.value='';status.textContent='';
  };
  const setMode = next => {
    mode = next;
    $$('#imode button', page).forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v===mode)));
    $('#import-replace-warning', page).hidden = mode !== 'replace';
    $('#import-merge-hint', page).hidden = mode === 'replace';
  };
  $$('#imode button', page).forEach((b) => b.addEventListener('click', () => {clearDraft();setMode(b.dataset.v);}));
  format.onchange=()=>{
    clearDraft();
    const bank=format.value==='bank';
    $('#drop b',page).textContent=bank?text('Pilih file CSV','Choose CSV file'):tr('Pilih file .xlsx atau .csv');
    $('#native-format-hint',page).hidden=bank;
    $('#bank-format-box',page).hidden=!bank;
    $('#imode [data-v="replace"]',page).disabled=bank;
    if(bank)setMode('merge');
    fileInput.accept=bank?'.csv,text/csv':'.xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  };
  bankWallet.oninput=clearDraft;
  $('#bank-template',page).onclick=()=>download(BANK_TEMPLATE,'ragad-template-mutasi.csv','text/csv;charset=utf-8');

  // Native file inputs retain existing change handlers. Keyboard opens the same picker.
  $$('[role=button][aria-controls]', page).forEach(label => label.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    document.getElementById(label.getAttribute('aria-controls'))?.click();
  }));
  const errorText = error => ({
    'bank-format': text('CSV mutasi tidak valid. Gunakan template dan periksa tanda kutip, tanggal serta nominal.','Invalid statement CSV. Use the template and check quotes, dates and amounts.'),
    'bank-wallet': text('Masukkan nama dompet yang valid sebelum memilih file.','Enter a valid wallet name before choosing a file.'),
    'bank-header': text('Kolom tidak sesuai template mutasi. Unduh template CSV kosong.','Columns do not match the statement template. Download the blank CSV template.'),
    'bank-limit': tr('Terlalu banyak transaksi.'),
    'draft-stale': text('Ruang atau halaman berubah. Pilih ulang file untuk meninjau draf baru.','Workspace or page changed. Choose the file again to review a new draft.'),
    'replace-changed': text('Catatan berubah sejak pratinjau. Pilih ulang file agar tidak mengganti data yang baru dibuat.','The ledger changed after preview. Choose the file again to avoid replacing newer data.'),
  }[error.message] || tr(error.message));
  const showError = error => {
    if(active())status.innerHTML=`<span class="neg">${esc(tr('Gagal impor: ') + errorText(error))}</span>`;
  };
  const scope = () => ({workspace:db.workspaceKey(),session:cloud.sessionId(),family:cloud.isFamilyWorkspace()||state.sharedWorkspace});
  const sameScope = captured => {
    const now=scope();
    return captured.workspace===now.workspace&&captured.session===now.session&&captured.family===now.family;
  };
  const assertDraft = candidate => {
    if(!active()||draft!==candidate||!sameScope(candidate.scope))throw Error('draft-stale');
  };
  async function scopedItems(items, check, captured) {
    let cleaned=validateEntries(items);
    if(captured.family){
      const stored=await db.getKV('privateWallets')||[];
      check();
      const forbidden=new Set([...state.privateWallets,...(Array.isArray(stored)?stored:[])]);
      if(cleaned.some(t=>t.privacy==='private'||forbidden.has(t.wallet)||forbidden.has(t.toWallet))){
        throw Error(tr('File ini memakai dompet pribadi. Impor dari ruang pribadi agar datanya tidak dibagikan.'));
      }
      cleaned=cleaned.map(t=>({...t,privacy:'shared'}));
    }
    return cleaned;
  }
  function drawReview(){
    const candidate=draft;
    if(!candidate)return;
    if(!sameScope(candidate.scope)){clearDraft();return;}
    const {items,added,skipped,replace,bank,sheetName}=candidate;
    const duplicate=replace?0:items.length-added.length;
    const newIds=new Set(added.map(t=>t.id));
    const pageSize=12, maxPage=Math.max(1,Math.ceil(items.length/pageSize));
    candidate.page=Math.min(candidate.page,maxPage-1);
    const first=candidate.page*pageSize;
    review.hidden=false;setStep(2);
    review.innerHTML=`<div class="card-head"><div class="import-review-heading"><span class="inbox-pill">${ic('check')}${text('Draf siap ditinjau','Draft ready to review')}</span><h3 id="import-review-title">${text('Periksa sebelum simpan','Review before saving')}</h3><p class="small muted">${esc(sheetName)}</p></div><button type="button" class="icon-btn flat" id="import-cancel" aria-label="${text('Batalkan draf','Cancel draft')}">${ic('close')}</button></div>
      <div id="import-summary" class="import-summary" aria-live="polite"><div><b>${num(added.length)}</b><small>${text('Siap disimpan','Ready to save')}</small></div><div><b>${num(duplicate)}</b><small>${text('Sudah ada','Already recorded')}</small></div><div><b>${num(skipped.length)}</b><small>${text('Ditolak','Rejected')}</small></div></div>
      ${replace?`<p class="data-risk-note small">${text('Simpan ini akan mengganti semua transaksi ruang aktif. Tidak ada perubahan sebelum kamu setuju.','Saving this replaces all transactions in the active workspace. No changes until you agree.')}</p>`:''}
      ${skipped.length?`<div class="data-risk-note"><span>${ic('alert')}</span><p>${text('Baris ditolak (baris kosong dilewati):','Rejected rows (empty rows omitted):')} ${esc(skipped.slice(0,12).join(', '))}${skipped.length>12?'…':''}. ${replace?text('Perbaiki file untuk mengganti data.','Fix the file before replacing data.'):text('Baris ini tidak akan disimpan.','These rows will not be saved.')}</p></div>`:''}
      ${isHidden()?`<button type="button" class="btn ghost block" id="import-reveal" aria-pressed="${!!candidate.reveal}">${ic(candidate.reveal?"eyeoff":"eye")}${candidate.reveal?text("Sembunyikan nominal draf","Hide draft amounts"):text("Tampilkan nominal draf","Reveal draft amounts")}</button>`: ""}
      <ol id="import-rows" class="import-rows" start="${first+1}">${items.slice(first,first+pageSize).map(item=>`<li><div><b>${esc(item.note||item.category||text('Tanpa catatan','No note'))}</b><small>${esc(item.date)} · ${tr(TYPES[item.type])} · ${esc(item.wallet||text('Tanpa dompet','No wallet'))}${item.toWallet?' → '+esc(item.toWallet):''}</small><small>${esc(item.category||text('Belum dikategorikan','Uncategorized'))}${item.subcategory?' / '+esc(item.subcategory):''}</small></div><div><strong class="${item.type==='expense'?'neg':item.type==='income'?'pos':''}">${money(item.amount,{force:!!candidate.reveal})}</strong><small>${newIds.has(item.id)?text('Siap','Ready'):text('Dilewati','Skipped')}</small></div></li>`).join('')}</ol>
      ${maxPage>1?`<nav class="import-pagination" aria-label="${text('Halaman draf','Draft pages')}"><button type="button" class="btn ghost" id="import-prev" ${candidate.page===0?'disabled':''}>${ic('left')}${text('Sebelumnya','Previous')}</button><span>${candidate.page+1}/${maxPage}</span><button type="button" class="btn ghost" id="import-next" ${candidate.page===maxPage-1?'disabled':''}>${text('Berikutnya','Next')}${ic('right')}</button></nav>`:''}
      ${bank?`<label class="import-ack"><input type="checkbox" id="bank-ack" ${candidate.ack?'checked':''}><span>${text('Saya sudah memeriksa bahwa debit adalah pengeluaran dan kredit adalah pemasukan (bukan transfer/utang/saldo awal). Kategori kosong tetap belum dikategorikan.','I checked that debits are expenses and credits are income (not transfers/debt/opening balances). Blank categories remain uncategorized.')}</span></label>`:''}
      <p class="small muted">${text('Draf sementara; batalkan atau tinggalkan halaman untuk membuangnya. Ubah file jika ada data yang keliru.','Temporary draft; cancel or leave this page to discard it. Edit the file if anything is wrong.')}</p>
      <button type="button" class="btn primary block" id="import-save" ${!added.length||replace&&skipped.length||bank&&!candidate.ack?'disabled':''}>${ic('check')}${text('Simpan','Save')} ${num(added.length)} ${text('transaksi','transactions')}</button>`;
    $('#import-reveal',review)?.addEventListener('click',()=>{
      if(!sameScope(candidate.scope)){clearDraft();return;}
      candidate.reveal=!candidate.reveal;clearTimeout(revealTimer);
      if(candidate.reveal)revealTimer=setTimeout(()=>{if(active()&&draft===candidate){candidate.reveal=false;drawReview();}},Math.max(5,Math.min(Number(state.settings.autoHideSec)||30,60))*1000);
      drawReview();
    });
    $('#import-cancel',review).onclick=()=>{if(!busy)clearDraft();};
    $('#import-prev',review)?.addEventListener('click',()=>{candidate.page--;drawReview();$('#import-review-title',review)?.scrollIntoView({block:'nearest'});});
    $('#import-next',review)?.addEventListener('click',()=>{candidate.page++;drawReview();$('#import-review-title',review)?.scrollIntoView({block:'nearest'});});
    $('#bank-ack',review)?.addEventListener('change',e=>{candidate.ack=e.target.checked;$('#import-save',review).disabled=!candidate.ack||!candidate.added.length;});
    $('#import-save',review).onclick=()=>saveDraft(candidate);
  }

  const doImport = file => {
    if(!file||busy)return;
    clearDraft();
    const replace=mode==='replace',bank=format.value==='bank',wallet=bankWallet.value, rev=revision,captured=scope();
    const localCheck=()=>{if(!active()||rev!==revision||!sameScope(captured))throw Error('draft-stale');};
    return withDataLock(async check => {
      if(replace&&state.items.length&&!confirm(tr('Ganti {n} transaksi yang ada dengan isi file ini?',{n:num(state.items.length)})))return;
      status.textContent=tr('Membaca file.');
      try{
        const isCsv=/\.csv$/i.test(file.name);
        if(!isCsv&&(bank||!/\.xlsx$/i.test(file.name)))throw Error(bank?'bank-format':tr('Pilih file .xlsx atau .csv.'));
        checkFile(file,isCsv?'csv':'xlsx');
        const source=isCsv?await file.text():null;
        check();localCheck();
        const parsed=bank?await parseStatementCsv(source,wallet):null;
        const {rows,sheetName}=bank?{sheetName:file.name}:isCsv?{rows:parseCsvRows(source),sheetName:file.name}:await readXlsx(await file.arrayBuffer());
        check();localCheck();
        const converted=parsed||await rowsToTransactions(rows);
        check();localCheck();
        const items=await scopedItems(converted.items,()=>{check();localCheck();},captured);
        const existing=await db.getAll();
        check();localCheck();
        const added=replace?items:unseenImportedItems(existing,items);
        if(!replace&&existing.length+added.length>LIMITS.items)throw Error(tr('Terlalu banyak transaksi.'));
        draft={items,added,skipped:converted.skipped,replace,bank,sheetName,scope:captured,page:0,ack:false,original:replace?existing:null};
        status.textContent='';drawReview();
        $('#import-review-title',review)?.scrollIntoView({block:'start'});
      }catch(err){showError(err);}
    });
  };
  function saveDraft(candidate){
    if(busy)return;
    const save=$('#import-save',review); if(save)save.disabled=true;
    return withDataLock(async check=>{
      let committed=false;
      try{
        assertDraft(candidate);check();
        if(candidate.bank&&!candidate.ack||candidate.replace&&candidate.skipped.length)throw Error('draft-stale');
        const items=await scopedItems(candidate.items,()=>{check();assertDraft(candidate);},candidate.scope);
        const existing=await db.getAll();
        check();assertDraft(candidate);
        let added=candidate.replace?items:unseenImportedItems(existing,items);
        if(candidate.replace && (existing.length!==candidate.original.length || existing.some((t,i)=>JSON.stringify(t)!==JSON.stringify(candidate.original[i]))))throw Error('replace-changed');
        if(!candidate.replace&&existing.length+added.length>LIMITS.items)throw Error(tr('Terlalu banyak transaksi.'));
        const same=added.length===candidate.added.length&&added.every((t,i)=>t.id===candidate.added[i].id);
        if(!same){
          candidate.added=added;candidate.ack=false;drawReview();
          status.textContent=text('Catatan berubah. Tinjau ulang jumlah sebelum menyimpan.','Ledger changed. Review the updated count before saving.');return;
        }
        if(!added.length)return;
        await db.commitLedger(added,{replace:candidate.replace,insertOnly:true});
        committed=true;
        // Finish syncing the authorized write even if the user navigates away during commit.
        check();
        await load();check();
        const cloudSaved=!cloud.currentUser()||(candidate.replace?await cloud.replaceAll(added):await cloud.putMany(added));
        check();db.persist();
        if(active()){
          const dup=items.length-added.length;
          clearDraft();setStep(3);
          status.textContent=text(`${num(added.length)} transaksi disimpan.`,`${num(added.length)} transactions saved.`)
            +(dup?' '+text(`${num(dup)} duplikat dilewati.`,`${num(dup)} duplicates skipped.`):'')
            +(candidate.skipped.length?' '+text(`${num(candidate.skipped.length)} baris ditolak.`,`${num(candidate.skipped.length)} rows rejected.`):'');
        }
        if(!cloudSaved)toast(tr('Tersimpan lokal. Sinkronisasi cloud belum selesai.'));
        else toast(tr('Impor selesai'));
        renderNav();
      }catch(err){
        if(active()){clearDraft();if(committed)status.textContent=tr('Tersimpan lokal. Sinkronisasi cloud belum selesai.');else showError(err);}
        if(committed)toast(tr('Tersimpan lokal. Sinkronisasi cloud belum selesai.'));
      }finally{
        if(active()&&draft===candidate&&save?.isConnected)save.disabled=!candidate.added.length||candidate.bank&&!candidate.ack;
      }
    });
  }
  fileInput.onchange = e => doImport(e.target.files[0]);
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
  // Snapshot only the active scope, using the same export filters as plain backup.
  const backupData = async check => {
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
    return data;
  };
  $('#backup').onclick = () => withDataLock(async check => {
    const data=await backupData(check);
    check();
    download(JSON.stringify(data, null, 1), `catatan-belanja-backup-${today()}.json`, 'application/json');
  });
  // Only encrypted operations await a password; never keep one in page or storage state.
  const passwordAnchor=$('#backup-encrypted',page);
  const guardFor=check=>()=>{check();if(!passwordAnchor.isConnected || document.documentElement.dataset.route!=='data' || location.hash.slice(1).split('?')[0]!=='data')throw new Error(text('Halaman atau ruang data berubah.', 'Page or workspace changed.'));};
  passwordAnchor.onclick=()=>withDataLock(async check=>{
    const guard=guardFor(check);
    let password=await backupPassword('export',text,guard,passwordAnchor);
    if(password===null)return;
    try{
      guard();
      const data=await backupData(guard);
      const envelope=await encryptBackup(data,password);
      guard();
      download(JSON.stringify(envelope), `ragad-backup-terenkripsi-${today()}.json`, 'application/json');
      toast(text('Cadangan terenkripsi siap. Simpan frasa sandi secara terpisah.', 'Encrypted backup is ready. Keep your passphrase separately.'));
    }catch(err){toast(backupCryptoMessage(err,text));}
    finally{password=null;}
  });
  $('#restore').onchange = e => withDataLock(async check => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      checkFile(file, 'json');
      let data = JSON.parse(await file.text());
      check();
      const encrypted=isEncryptedBackup(data);
      const guard=guardFor(check);
      if(encrypted){
        guard();
        try{validateEncryptedBackup(data);}catch(err){toast(backupCryptoMessage(err,text));return;}
        let password=await backupPassword('restore',text,guard,passwordAnchor);
        if(password===null)return;
        try{guard();data=await decryptBackup(data,password);guard();}
        catch(err){toast(backupCryptoMessage(err,text));return;}
        finally{password=null;}
        if(data?.scope!==(cloud.isFamilyWorkspace()?'family':'personal'))throw new Error(text('Jenis ruang cadangan berbeda. Buka ruang yang tepat sebelum memulihkan.', 'Backup belongs to a different workspace type. Open the intended workspace before restoring.'));
      }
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
      if(encrypted)guard();
      if (!confirm([prompt, notice, encrypted ? text('File telah dibuka di perangkat ini. Periksa bahwa ini ruang tujuan yang benar; pemulihan memakai penyimpanan normal.', 'File unlocked on this device. Check this is the intended workspace; restore uses normal storage.') : ''].filter(Boolean).join(' '))) return;
      check();if(encrypted)guard();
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
