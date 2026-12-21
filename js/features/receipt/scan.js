import { demo } from '../../config/demo.js';
// "Scan struk": photo -> read (on-device OCR, or Claude if the user turned it on) -> parse ->
// match to the month's budget and a wallet -> open the transaction form already filled in.
// Saving the transaction from the chosen wallet is what lowers that bank / cash balance.
import { t as tr } from '../../core/i18n.js';
import { today } from '../../core/format.js';
import { state } from '../../core/state.js';
import { $, esc } from '../../core/utils.js';
import { budgetRows } from '../budget-model.js';
import { catGroups, catSubs, SYSTEM_CATS } from '../categories.js';
import { ic } from '../../ui/icons.js';
import { toast } from '../../ui/shell.js';
import { guessCategory, guessWallet } from './classify.js';
import { prepareImage } from './image.js';
import { parseReceipt } from './parse.js';
import { checkFile } from '../../core/sanitize.js';

const useAI = () => !!state.settings.receiptAI;

// budget lines the AI may choose from, with what is left this month
function budgetOptions(ym) {
  const rows = new Map(budgetRows(ym).map((b) => [b.key, b]));
  return catGroups('expense').filter((g) => !SYSTEM_CATS.has(g.name))
    .flatMap((g) => catSubs(g.name).map((s) => ({ key: `${g.name}::${s}`, left: rows.get(`${g.name}::${s}`)?.amount ?? 0 })));
}

async function read(image, progress) {
  const now = today();
  if (useAI()) {
    try {
      progress(0.2, 'ai');
      const { readWithClaude } = await import('./ai.js');
      return await readWithClaude(image, budgetOptions(now.slice(0, 7)), now);
    } catch (e) {
      if (e.message === 'NOT_RECEIPT') throw e;
      toast(tr(e.message === 'NO_KEY' ? 'Kunci API Claude belum diisi, struk dibaca di HP.' : 'Claude tidak bisa dihubungi, struk dibaca di HP.'));
    }
  }
  const { readText } = await import('./ocr.js');
  const text = await readText(image.ocr, progress);
  return parseReceipt(text, { today: now });
}

// parsed receipt -> preset for openTxSheet
export function toPreset(r, thumb = '') {
  const date = r.date || today();
  const guess = r.category && r.subcategory ? { category: r.category, subcategory: r.subcategory, reason: 'ai' } : guessCategory(r, date.slice(0, 7));
  return {
    mode: 'expense',
    amount: r.total || 0,
    date,
    time: r.time || (r.date && r.date !== today() ? '' : new Date().toTimeString().slice(0, 5)),
    wallet: guessWallet(r.payment) || '',
    category: guess?.category || '',
    subcategory: guess?.subcategory || '',
    note: r.merchant || '',
    tags: ['struk'],
    receipt: { merchant: r.merchant, items: r.items || [], how: r.totalHow, reason: guess?.reason || '', payment: r.payment || {}, thumb },
  };
}

const STEP = { load: 'Menyiapkan pembaca struk…', read: 'Membaca struk…', ai: 'Claude sedang membaca struk…', prep: 'Merapikan foto…' };

export function openScanSheet() {
  if (demo) return;
  const sheet = $('#sheet');
  if (sheet.open) sheet.close();
  sheet.innerHTML = `<div class="sheet-in rscan" id="rscan"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Scan struk')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <div id="rs-body">
      <div class="rs-pick">
        <label class="rs-btn main">${ic('camera')}<span><b>${tr('Foto struk')}</b><small>${tr('Buka kamera')}</small></span><input type="file" accept="image/*" capture="environment" id="rs-cam"></label>
        <label class="rs-btn">${ic('image')}<span><b>${tr('Pilih dari galeri')}</b><small>${tr('Foto atau screenshot struk')}</small></span><input type="file" accept="image/*" id="rs-file"></label>
      </div>
      <ul class="rs-tips small muted">
        <li>${tr('Foto lurus dari atas, terang, dan seluruh struk masuk.')}</li>
        <li>${tr('Total, tanggal, cara bayar dan kategori anggaran diisi otomatis. Kamu tinggal cek lalu simpan.')}</li>
        <li>${tr(useAI() ? 'Dibaca dengan Claude AI memakai kunci API milikmu.' : 'Dibaca langsung di perangkat ini. Pertama kali butuh internet untuk mengunduh pembaca struk (±6 MB).')}</li>
      </ul>
    </div></div>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  for (const id of ['#rs-cam', '#rs-file']) $(id, sheet).addEventListener('change', (e) => { const f = e.target.files[0]; if (f) run(f); });
  sheet.showModal();

  async function run(file) {
    const body = $('#rs-body', sheet);
    let image;
    body.innerHTML = `<div class="rs-run"><div class="rs-thumb" id="rs-thumb"></div>
      <div class="rs-bar"><i id="rs-bar"></i></div><p class="small muted" id="rs-status">${tr(STEP.prep)}</p></div>`;
    const progress = (p, step) => {
      const bar = $('#rs-bar', sheet), st = $('#rs-status', sheet);
      if (bar) bar.style.width = `${Math.round(Math.max(0.05, p) * 100)}%`;
      if (st) st.textContent = tr(STEP[step] || STEP.read) + (step === 'read' ? ` ${Math.round(((p - 0.3) / 0.7) * 100)}%` : '');
    };
    try {
      if (!/^image\//.test(file.type || 'image/')) throw new Error('NOT_IMAGE');
      checkFile(file, 'image');
      image = await prepareImage(file);
      $('#rs-thumb', sheet).innerHTML = `<img src="${image.jpeg}" alt="">`;
      const r = await read(image, progress);
      if (!sheet.open) return; // closed while reading
      sheet.close();
      const { openTxSheet } = await import('../../pages/transaction-form.js');
      openTxSheet(null, toPreset(r, image.jpeg));
      if (!r.total) toast(tr('Total belum terbaca, isi jumlahnya ya.'));
    } catch (e) {
      console.warn('receipt scan', e);
      if (!sheet.open) return;
      body.innerHTML = `<div class="rs-run"><p class="error">${esc(tr(e.message === 'NOT_RECEIPT' || e.message === 'NOT_IMAGE' ? 'Foto ini sepertinya bukan struk.' : /terlalu besar/.test(e.message) ? e.message : navigator.onLine ? 'Struk gagal dibaca. Coba foto ulang yang lebih terang.' : 'Butuh internet untuk memuat pembaca struk pertama kali.'))}</p>
        <button type="button" class="btn primary block" id="rs-again">${ic('camera')}${tr('Coba lagi')}</button></div>`;
      $('#rs-again', sheet).onclick = openScanSheet;
    }
  }
}
