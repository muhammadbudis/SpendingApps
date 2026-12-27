// Pengaturan > Scan struk: private, free on-device OCR (no user API keys).
import { lang, t as tr } from '../../core/i18n.js';
import { ic } from '../../ui/icons.js';

export function receiptSettingsHtml() {
  const l = (id, en) => (lang === 'en' ? en : id);
  return `<div class="menu">
    <div class="item" style="display:flex;gap:14px;padding:15px 16px;align-items:center"><span class="mi">${ic('camera')}</span><span class="txt">${tr('Foto struk, langsung terisi')}<small>${tr('Tombol Scan struk ada di atas halaman Transaksi dan di form tambah transaksi. Total, tanggal, dompet dan kategori anggaran diisi otomatis.')}</small></span></div>
    <div class="item" style="display:flex;gap:14px;padding:15px 16px;align-items:center"><span class="mi">${ic('shield')}</span><span class="txt">${l('Diproses langsung di perangkat', 'Processed on this device')}<small>${l('Gratis, privat, dan bisa dipakai offline tanpa perlu kode API apa pun. Pemindaian AI cloud berbasis koin Ragad akan segera hadir.', 'Free, private, and works offline without any API key. Coin-based cloud AI receipt scanning is coming soon.')}</small></span></div>
  </div>`;
}

export function bindReceiptSettings() {}
