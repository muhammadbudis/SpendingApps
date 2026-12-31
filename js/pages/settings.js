import { requiredPlan, mountPlan, sandbox } from '../config/edition.js';
import { PAYDAY_OPTIONS, normalizePayday } from '../features/daily.js';
// Pengaturan (settings) page.
import { t as tr, lang, setLang } from '../core/i18n.js';
import { allWallets, saveSettings, state } from '../core/state.js';
import { $, $$, esc, VERSION, APP_NAME } from '../core/utils.js';
import { showReleaseNotes } from '../ui/release-notes.js';
import { hardReload, serverVersion, isNewer } from '../services/update.js';
import { accountCard, bindAccount, identity, bindProfile } from '../features/account.js';
import { armAutoHide, delayLabel, hideDelay } from '../features/autohide.js';
import { enableNotifications, notify, notifyOn, notifyStatus, pushModeText, syncNotifySetup } from '../features/notifications.js';
import { emergencyWallets } from '../features/health.js';
import { money } from '../core/format.js';

import { bindReceiptSettings, receiptSettingsHtml } from '../features/receipt/settings.js';
import { telegramAvailabilityText } from '../features/telegram.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

// ---------- settings ----------
export function applyTheme() {
  const t = state.settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  const root = document.documentElement;
  root.dataset.palette = state.settings.palette === 'burgundy' ? 'burgundy' : 'forest';
  root.dataset.typeface = state.settings.typeface === 'native' ? 'native' : 'dm';
  try {
    localStorage.setItem('theme', t);
    localStorage.setItem('palette', root.dataset.palette);
    localStorage.setItem('typeface', root.dataset.typeface);
  } catch {}
  const dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.toggleAttribute('data-night', dark);
  $$('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', root.dataset.palette === 'burgundy' ? (dark ? '#1e141a' : '#fcf7f6') : (dark ? '#101413' : '#f5f7f4')));
}
export function renderSettings(page) {
  const seg = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
  const charity = !requiredPlan('zakat',state.startedFree);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const text = (id,en) => lang === 'en' ? en : id;
  const telegramStatus = telegramAvailabilityText();
  const telegramStaging = telegramStatus === tr('Uji coba');
  page.innerHTML = `
    <div class="section-title">${tr('Akun & sinkronisasi')}</div>
    ${accountCard()}
    <div class="section-title">${tr('Tampilan')}</div>
    <div class="card" style="display:flex;flex-direction:column;gap:16px">
      <div class="field"><span>${ic('globe')} ${tr('Bahasa')}</span>${seg('slang', [['id', 'Bahasa Indonesia'], ['en', 'English']], lang)}</div>
      <div class="field"><span>${tr('Tema')}</span>${seg('stheme', [['system', tr('Otomatis')], ['light', tr('Terang')], ['dark', tr('Gelap')]], state.settings.theme)}</div>
      <div class="field"><span>${lang === 'en' ? 'Colour' : 'Warna'}</span>${seg('palette', [['forest',lang === 'en' ? 'Forest' : 'Hijau'],['burgundy','Burgundy']], state.settings.palette)}</div>
      <div class="field"><span>Font</span>${seg('typeface', [['dm','DM Sans'],['native',lang === 'en' ? 'System' : 'Sistem']], state.settings.typeface)}
        <small class="muted">${lang === 'en' ? 'System uses the built-in font on your device.' : 'Sistem mengikuti font bawaan perangkat, termasuk iPhone.'}</small></div>
      <div class="style-sample"><span>${lang === 'en' ? 'Preview' : 'Contoh tampilan'}</span><strong>Rp1.250.000</strong></div>
    </div>
    <div class="section-title">${tr('Privasi')}</div>
    <div class="menu">
      <label class="item"><span class="mi">${ic('lock')}</span><span class="txt">${tr('Sembunyikan otomatis')}<small>${tr('Nominal langsung tersembunyi saat aplikasi dibuka atau ditinggal, dan setelah {s} tidak disentuh. Ketuk ikon mata untuk melihat.', { s: delayLabel(hideDelay()) })}</small></span>
        <span class="switch"><input type="checkbox" id="sauto" ${state.settings.autoHide ? 'checked' : ''}><i></i></span></label>
      ${state.settings.autoHide ? `<div class="item" style="display:block;padding:12px 16px"><div class="field"><span>${tr('Sembunyikan lagi setelah tidak disentuh')}</span>${seg('sautosec', [15, 30, 60, 300].map((x) => [x, delayLabel(x)]), hideDelay())}</div></div>` : ''}
      <label class="item"><span class="mi">${ic('eyeoff')}</span><span class="txt">${tr('Selalu sembunyikan nominal')}<small>${tr('Tampilkan •••• sebagai ganti angka')}</small></span>
        <span class="switch"><input type="checkbox" id="shide" ${state.settings.hide ? 'checked' : ''}><i></i></span></label>
    </div>
    <div class="section-title">${tr('Notifikasi')}</div>
    <div class="menu">
      <label class="item"><span class="mi">${ic('bell')}</span><span class="txt">${tr('Notifikasi HP & web')}<small>${tr(notifyStatus())}</small></span>
        <span class="switch"><input type="checkbox" id="snotify" ${notifyOn() ? 'checked' : ''}><i></i></span></label>
      <label class="item"><span class="mi">${ic('calendar')}</span><span class="txt">${tr('Pengingat harian')}<small>${tr('Kalau belum ada transaksi sampai jam {t}', { t: state.settings.reminderTime || '20:00' })}</small></span>
        <span class="switch"><input type="checkbox" id="sdaily" ${state.settings.notifyDaily !== false ? 'checked' : ''}><i></i></span></label>
      ${state.settings.notifyDaily !== false ? `<div class="item" style="display:block;padding:12px 16px"><div class="field"><span>${tr('Jam pengingat')}</span>${seg('stime', ['18:00', '19:00', '20:00', '21:00', '22:00'].map((x) => [x, x]), state.settings.reminderTime || '20:00')}</div></div>` : ''}
      <label class="item"><span class="mi">${ic('alert')}</span><span class="txt">${tr('Peringatan anggaran')}<small>${tr('Per sub kategori dan total grup, plus pengingat buat anggaran tiap tanggal 1.')}</small></span>
        <span class="switch"><input type="checkbox" id="salert" ${state.settings.budgetAlerts ? 'checked' : ''}><i></i></span></label>
      ${state.settings.budgetAlerts ? `<div class="item" style="display:block;padding:12px 16px"><div class="field"><span>${tr('Peringatkan saat terpakai')}</span>${seg('salertat', [[70, '70%'], [80, '80%'], [90, '90%'], [100, '100%']], state.settings.alertAt)}</div></div>` : ''}
      <label class="item"><span class="mi">${ic('swap')}</span><span class="txt">${tr('Jatuh tempo utang & piutang')}<small>${tr('3 hari sebelum dan saat lewat jatuh tempo')}</small></span>
        <span class="switch"><input type="checkbox" id="sloans" ${state.settings.notifyLoans !== false ? 'checked' : ''}><i></i></span></label>
      <div class="item" style="display:block;padding:12px 16px"><p class="small muted">${tr(pushModeText())}</p>
        <button class="btn ghost" id="stest" style="margin-top:10px" ${notifyOn() ? '' : 'disabled'}>${ic('bell')}${tr('Kirim notifikasi uji')}</button></div>
    </div>
    ${charity ? `<div class="section-title">${tr('Zakat & sedekah')}</div>
    <div class="menu">
      <label class="item"><span class="mi">${ic("gift")}</span><span class="txt">${text('Ajakan berbagi','Giving reminder')}<small>${text('Tawarkan infak dan sedekah sukarela setelah mencatat pemasukan.','Suggest voluntary giving after recording income.')}</small></span>
        <span class="switch"><input type="checkbox" id="szakat" ${state.settings.zakat !== false ? 'checked' : ''}><i></i></span></label>

    </div>` : ''}
    <div class="section-title">${tr('Scan struk')}</div>
    ${receiptSettingsHtml()}
    <div class="section-title">${tr('Skor kesehatan')}</div>
    <div class="card"><div class="field"><span>${tr('Dompet dana darurat')}</span>
      <div class="pick" id="semerg">${allWallets().map(([w]) => `<button type="button" data-v="${esc(w)}" aria-pressed="${emergencyWallets().includes(w)}">${esc(w)}</button>`).join('')}</div>
      <small class="muted">${tr('Dipakai untuk menghitung berapa bulan pengeluaran yang tertutup dana darurat.')}</small></div></div>
    <div class="section-title">${lang === 'en' ? 'Budget & payday cycle' : 'Siklus gajian'}</div>
    <div class="card"><div class="field"><span>${lang === 'en' ? 'Payday date (25th to end of month)' : 'Tanggal gajian (25 sampai akhir bulan)'}</span>
      ${seg('spayday', PAYDAY_OPTIONS.map((d) => [d, d === 0 ? (lang === 'en' ? 'Month end' : 'Akhir bulan') : String(d)]), normalizePayday(state.settings.payday))}
      <small class="muted">${lang === 'en' ? 'Used to calculate remaining days in your daily spending guide. In shorter months (e.g. February), dates above month end automatically adjust to the last day.' : 'Dipakai untuk menghitung sisa hari pada patokan belanja harian. Untuk bulan pendek (mis. Februari), tanggal di atas akhir bulan otomatis menyesuaikan hari terakhir.'}</small></div></div>
    <div class="section-title">${tr('Aplikasi')}</div>
    <div class="menu">
      ${standalone ? `<div class="item" style="display:flex;gap:14px;padding:15px 16px;align-items:center"><span class="mi">${ic('phone')}</span><span class="txt">${tr('Aplikasi sudah terpasang')}</span></div>`
        : `<button id="install"><span class="mi">${ic('phone')}</span><span class="txt">${tr('Pasang di perangkat')}<small>${text(state.deferredInstall ? 'Tambahkan ke layar utama' : 'Buka panduan sesuai perangkat',state.deferredInstall ? 'Add to your home screen' : 'See instructions for your device')}</small></span><span class="chev">${ic('right')}</span></button>`}
      <details id="install-help" class="install-help"><summary>${text('Cara memasang Ragad','How to install Ragad')} ${ic('chev')}</summary><ul>
        <li><b>Android · Chrome</b><span>${text('Buka menu ⋮, pilih Instal aplikasi atau Tambahkan ke layar utama.','Open ⋮ menu, then Install app or Add to Home screen.')}</span></li>
        <li><b>iPhone / iPad · Safari</b><span>${text('Ketuk Bagikan, lalu Tambah ke Layar Utama.','Tap Share, then Add to Home Screen.')}</span></li>
        <li><b>Desktop · Chrome / Edge</b><span>${text('Pilih ikon instal di bilah alamat, atau opsi instal di menu browser.','Use the install icon in the address bar, or the install option in the browser menu.')}</span></li>
      </ul><p class="small muted">${text('Dukungan bergantung pada browser. Kamu tetap dapat memakai Ragad tanpa memasang. Setelah halaman tersedia offline, catatan lokal tetap bisa digunakan; sinkronisasi dan fitur yang memerlukan internet menunggu koneksi.','Support depends on your browser. You can use Ragad without installing. Once available offline, local records still work; sync and internet-dependent features need a connection.')}</p></details>
      ${telegramStaging ? `<a id="settings-telegram" href="#integrations"><span class="mi">${ic('telegram')}</span><span class="txt">${tr('Integrasi Telegram')}<small>${telegramStatus}</small></span><span class="chev">${ic('right')}</span></a>` : `<a id="settings-telegram" class="settings-status-row" href="#integrations"><span class="txt">${tr('Integrasi Telegram')} <small>${text('Segera hadir · Belum aktif','Coming soon · Not active')}</small></span><span class="chev">${ic('right')}</span></a>`}
      <a id="product-roadmap" href="privasi.html#roadmap"><span class="mi">${ic('flag')}</span><span class="txt">${text('Peta jalan produk','Product roadmap')}<small>${text('Status fitur yang sedang dikembangkan','Status of features in development')}</small></span><span class="chev">${ic('right')}</span></a>
      <button id="help-beta"><span class="mi">${ic('info')}</span><span class="txt">${lang==='en'?'Support and privacy':'Bantuan dan privasi'}</span></button>
      <button id="copy-feedback"><span class="mi">${ic('copy')}</span><span class="txt">${lang==='en'?'Copy feedback template':'Salin format masukan'}<small>${lang==='en'?'No personal data or automatic sending':'Tanpa data pribadi atau pengiriman otomatis'}</small></span></button>
      <button id="release-history"><span class="mi">${ic('spark')}</span><span class="txt">${tr('Riwayat pembaruan')}<small>${text('Lima versi terbaru dan perbaikannya','Five latest versions and fixes')}</small></span><span class="chev">${ic('right')}</span></button>
      <button id="supdate"><span class="mi">${ic('info')}</span><span class="txt">${APP_NAME} v${VERSION}<small>${tr('Ketuk untuk cek versi terbaru dan muat ulang')}</small></span><span class="chev">${ic('refresh')}</span></button>
    </div>`;
  const pdCur = normalizePayday(state.settings.payday);
  const summaries = [
    '', lang.toUpperCase() + ' · ' + tr({ system: 'Otomatis', light: 'Terang', dark: 'Gelap' }[state.settings.theme]),
    state.settings.autoHide ? delayLabel(hideDelay()) : '', state.settings.notify ? tr('Aktif') : tr('Nonaktif'),
    ...(charity ? [''] : []), '', '', pdCur ? (lang === 'en' ? 'Day ' + pdCur : 'Tgl ' + pdCur) : (lang === 'en' ? 'Month end' : 'Akhir bulan'), ''
  ];
  const titles = $$(':scope > .section-title', page);
  titles.forEach((title, index) => {
    const panel = document.createElement('details');
    panel.className = 'settings-panel';
    panel.open = state.settingsSection === index;
    const summary = document.createElement('summary');
    const icons = ['globe','sun','shield','bell',...(charity ? ['gift'] : []),'camera','pulse','calendar','info'];
    summary.innerHTML = '<span class="setting-mark">'+ic(icons[index] || 'settings')+'</span><b>'+esc(title.textContent)+'</b>';
    const hint = document.createElement('small');
    hint.textContent = summaries[index] || '';
    summary.append(hint);
    summary.insertAdjacentHTML("beforeend",ic("chev"));
    panel.append(summary);
    title.replaceWith(panel);
    while (panel.nextElementSibling && !panel.nextElementSibling.matches('.section-title')) {
      panel.append(panel.nextElementSibling);
    }
    panel.ontoggle = () => {
      if (panel.open) state.settingsSection = index;
      else if (state.settingsSection === index) state.settingsSection = null;
    };
  });
  // Group presentation only; panel indices and persistence are unchanged.
  const panels = $$(':scope > .settings-panel', page);
  [[0,text('Profil dan keamanan','Profile & security')], [1,text('Preferensi pribadi','Personal preferences')], [4,text('Perencanaan dan pencatatan','Planning & recording')], [panels.length - 1,text('Aplikasi dan data','App & data')]].forEach(([index,label]) => {
    const heading = document.createElement('h2');
    heading.className = 'settings-section-label';
    heading.textContent = label;
    panels[index]?.before(heading);
  });
  page.insertAdjacentHTML('beforeend', `<a class="card review-link settings-data-link" href="#categories">${ic('list')}<span><b>${text('Kelola kategori','Manage categories')}</b><small>${text('Atur kategori dan subkategori transaksi.','Manage transaction categories and subcategories.')}</small></span>${ic('right')}</a><a class="card review-link settings-data-link" href="#data">${ic('data')}<span><b>${tr('Impor & Ekspor')}</b><small>${text('Bawa data milikmu: unduh CSV transaksi atau cadangan JSON lengkap. Pemulihan dan penghapusan terpisah.','Take your data with you: export a transaction CSV or full JSON backup. Restore and removal are separate.')}</small></span>${ic('right')}</a>`);
  mountPlan(page,lang);
  if (!sandbox) bindProfile(page,null,true);
  page.querySelector('.plan-account').insertAdjacentHTML('afterbegin','<header class="profile-identity">'+identity(true)+'</header>');
  bindAccount(page);
  $('#help-beta',page).onclick = () => location.assign('privasi.html#bantuan');
  $('#copy-feedback',page).onclick = async () => {
    const text = 'Ragad v'+VERSION+'\n'+(lang==='en'?'What I tried ...\nWhat happened ...\nMy suggestion ...':'Saya mencoba ...\nYang terjadi ...\nSaran saya ...');
    try { await navigator.clipboard.writeText(text); toast(lang==='en'?'Template copied':'Format disalin'); }
    catch { prompt(lang==='en'?'Copy template':'Salin format',text); }
  };
  $('#release-history', page).onclick = () => showReleaseNotes();
  $('#supdate', page).onclick = async () => {
    const v = await serverVersion();
    if (!v) return toast(tr('Gagal memeriksa versi. Periksa koneksi internet.'));
    if (!isNewer(v, VERSION)) return toast(tr('Sudah versi terbaru (v{v})', { v: VERSION }));
    toast(tr('Memuat versi terbaru…'));
    hardReload();
  };
  bindReceiptSettings(page);
  const changed = async () => { await saveSettings(); await syncNotifySetup(); render(); };
  $$('#slang button', page).forEach((b) => b.onclick = () => { setLang(b.dataset.v); render(); });
  for (const [id, key] of [['stheme','theme'], ['palette','palette'], ['typeface','typeface']]) {
    const group = page.querySelector('#' + id);
    group.onclick = async event => {
      const choice = event.target.closest('button');
      if (!choice) return;
      state.settings[key] = choice.dataset.v;
      applyTheme();
      group.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === choice)));
      if (key === 'theme') group.closest('details').querySelector('summary small').textContent = lang.toUpperCase() + ' · ' + choice.textContent;
      try { await saveSettings(); }
      catch { toast(lang === 'en' ? 'Could not save appearance' : 'Tampilan belum tersimpan'); }
    };
  }
  $('#shide', page).onchange = (e) => { state.settings.hide = e.target.checked; if (!e.target.checked) state.revealed = true; saveSettings(); render(); };
  $('#sauto', page).onchange = (e) => { state.settings.autoHide = e.target.checked; state.revealed = true; saveSettings(); armAutoHide(); render(); };
  $$('#sautosec button', page).forEach((b) => b.onclick = () => { state.settings.autoHideSec = Number(b.dataset.v); saveSettings(); armAutoHide(); render(); });
  $('#salert', page).onchange = (e) => { state.settings.budgetAlerts = e.target.checked; changed(); };
  $$('#salertat button', page).forEach((b) => b.onclick = () => { state.settings.alertAt = Number(b.dataset.v); changed(); });
  $('#snotify', page).addEventListener('change', async (e) => {
    if (e.target.checked) { if (!(await enableNotifications())) e.target.checked = false; render(); return; }
    state.settings.notify = false; changed();
  });
  $('#sdaily', page).onchange = (e) => { state.settings.notifyDaily = e.target.checked; changed(); };
  $$('#stime button', page).forEach((b) => b.onclick = () => { state.settings.reminderTime = b.dataset.v; changed(); });
  if (charity) $('#szakat', page).onchange = (e) => { state.settings.zakat = e.target.checked; changed(); };

  $('#sloans', page).onchange = (e) => { state.settings.notifyLoans = e.target.checked; changed(); };
  $('#stest', page).onclick = () => notify(tr('Notifikasi uji'), tr('Kalau pesan ini muncul, notifikasi sudah berjalan.'), 'test', '#settings');
  $$('#semerg button', page).forEach((b) => b.onclick = () => {
    const cur = emergencyWallets();
    state.settings.emergencyWallets = cur.includes(b.dataset.v) ? cur.filter((w) => w !== b.dataset.v) : [...cur, b.dataset.v];
    saveSettings();
    render();
  });
  $$('#spayday button', page).forEach((b) => b.onclick = () => {
    state.settings.payday = normalizePayday(b.dataset.v);
    saveSettings();
    render();
  });
  $('#install', page)?.addEventListener('click', async () => {
    if (!state.deferredInstall) { const guide=$('#install-help',page); guide.open=true; guide.querySelector('summary')?.focus(); return; }
    state.deferredInstall.prompt();
    await state.deferredInstall.userChoice;
    state.deferredInstall = null;
    render();
  });
}
