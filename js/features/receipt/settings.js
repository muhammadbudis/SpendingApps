// Pengaturan > Scan struk: on-device reading (default) or Claude with the user's own API key.
import { t as tr } from '../../core/i18n.js';
import { saveSettings, state } from '../../core/state.js';
import { $ } from '../../core/utils.js';
import { ic } from '../../ui/icons.js';
import { render, toast } from '../../ui/shell.js';
import { getKey, setKey } from './ai.js';

export function receiptSettingsHtml() {
  const on = !!state.settings.receiptAI;
  return `<div class="menu">
    <div class="item" style="display:flex;gap:14px;padding:15px 16px;align-items:center"><span class="mi">${ic('camera')}</span><span class="txt">${tr('Foto struk, langsung terisi')}<small>${tr('Tombol Scan struk ada di atas halaman Transaksi dan di form tambah transaksi. Total, tanggal, dompet dan kategori anggaran diisi otomatis.')}</small></span></div>
    <label class="item"><span class="mi">${ic('bulb')}</span><span class="txt">${tr('Baca struk dengan Claude AI')}<small>${tr('Lebih akurat untuk struk kusut atau tulisan tangan. Pakai kunci API Anthropic milikmu sendiri, foto struk dikirim ke Anthropic. Kalau mati, struk dibaca di perangkat ini.')}</small></span>
      <span class="switch"><input type="checkbox" id="srai" ${on ? 'checked' : ''}><i></i></span></label>
    ${on ? `<div class="item" style="display:block;padding:12px 16px"><div class="field"><span>${tr('Kunci API Anthropic')}</span>
      <div class="rkey"><input class="input" id="srkey" type="password" autocomplete="off" placeholder="sk-ant-…"><button type="button" class="btn ghost" id="srkey-save">${tr('Simpan')}</button></div>
      <small class="muted" id="srkey-st">${tr('Disimpan hanya di perangkat ini, tidak ikut backup atau sinkronisasi.')}</small></div></div>` : ''}
  </div>`;
}

export function bindReceiptSettings(page) {
  $('#srai', page).onchange = async (e) => { state.settings.receiptAI = e.target.checked; await saveSettings(); render(); };
  const input = $('#srkey', page);
  if (!input) return;
  getKey().then((k) => { if (k) input.placeholder = `sk-ant-…${k.slice(-4)} (${tr('tersimpan')})`; });
  $('#srkey-save', page).onclick = async () => {
    const k = input.value.trim();
    if (k && !/^sk-ant-/.test(k)) return toast(tr('Kunci API Anthropic diawali sk-ant-'));
    await setKey(k);
    toast(tr(k ? 'Kunci API disimpan' : 'Kunci API dihapus'));
    render();
  };
}
