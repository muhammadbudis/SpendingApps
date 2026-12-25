// First screen: sign in with Google (cloud sync) or carry on without an account.
// The in-app Firebase setup remains a fallback for builds without an app-owned config.
import * as cloud from '../services/cloud.js';
import { lang, t as tr } from '../core/i18n.js';
import { $, esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { toast } from '../ui/shell.js';
import { googleLogo } from './account.js';

const SKIP = 'welcomeSkip';
const skipped = () => { try { return !!localStorage.getItem(SKIP); } catch { return false; } };
const setSkip = (on) => { try { if (on) localStorage.setItem(SKIP, '1'); else localStorage.removeItem(SKIP); } catch {} };

export const RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
`;

const copyFor = (id,en) => lang === 'en' ? en : id;
const start = new URLSearchParams(location.search).get('start');
let requested = start === '1' || start === 'demo';

function screen() {
  const on = cloud.enabled();
  const fromDemo = requested && start === 'demo';
  return `<div class="wl-card" role="dialog" aria-modal="true" aria-labelledby="wl-title">
    <img class="wl-logo" src="assets/icons/icon-192.png" alt="Ragad">
    <h1 id="wl-title">${copyFor('Mulai pakai Ragad','Get started with Ragad')}</h1>
    <p class="wl-lead">${fromDemo ? copyFor('Data contoh tetap di demo. Di sini kamu bisa mulai dengan catatan sendiri.','Demo data stays in the demo. Start your own records here.') : copyFor('Catat belanja dan pantau sisa anggaran. Mulai gratis.','Track spending and see your budget balance. Start for free.')}</p>
    ${on ? `<button class="btn google wl-main" id="wl-google">${googleLogo()}${copyFor('Lanjut dengan Google','Continue with Google')}</button>
      <p class="wl-note">${copyFor('Daftar atau masuk untuk menyinkronkan catatan antarperangkat. Data lokal awal bisa ikut tersinkron saat pertama masuk.','Sign up or sign in to sync across devices. Existing local records may sync on first sign-in.')}</p>` : ''}
    <p class="wl-err" role="alert" hidden></p>
    <button class="btn wl-main ${on ? 'soft' : 'primary'}" id="wl-skip">${tr('Mulai di perangkat ini')}</button>
    <p class="wl-note">${copyFor('Tanpa akun, catatan hanya ada di browser ini. Gunakan perangkat pribadi dan buat cadangan sebelum menghapus data browser.','Without an account, records stay in this browser. Use a private device and back up before clearing browser data.')}</p>
    <div class="wl-links"><button class="link wl-skip" id="wl-import">${tr('Impor data')}</button>
    <a href="index.html?demo=1">${copyFor(fromDemo ? 'Kembali ke demo' : 'Coba demo',fromDemo ? 'Back to demo' : 'Try demo')}</a></div>
    ${on ? '' : `<details class="wl-advanced"><summary>${copyFor('Pengaturan lanjutan','Advanced setup')}</summary><button class="link wl-skip" id="wl-setup">${copyFor('Hubungkan Firebase sendiri','Connect your own Firebase project')}</button></details>`}
    <a class="wl-policy" href="privasi.html">${copyFor('Privasi & syarat','Privacy & terms')}</a>
  </div>`;
}

let el = null;
function hide() {
  requested = false;
  if (!el) return;
  $('.app').inert = false;
  el.remove(); el = null; document.documentElement.classList.remove('wl-open'); }
function show() {
  if (!el) {
    el = document.createElement('div');
    el.className = 'welcome'; el.id = 'welcome';
    document.body.appendChild(el);
    document.documentElement.classList.add('wl-open');
  }
  $('.app').inert = true;
  el.innerHTML = screen();
  el.querySelector('.wl-main').focus({preventScroll:true});
  $('#wl-google', el)?.addEventListener('click', async (e) => {
    const button = e.currentTarget;
    const label = button.innerHTML;
    button.disabled = true;
    button.textContent = copyFor('Menghubungkan…','Connecting…');
    try {
      await cloud.signIn();
    } catch (err) {
      if (!el) return;
      const notice = $('.wl-err',el);
      notice.hidden = false;
      const messages = {
        'auth/popup-blocked': ['Izinkan pop-up untuk Ragad, lalu coba lagi.', 'Allow pop-ups for Ragad and retry.'],
        'auth/popup-closed-by-user': ['Jendela Google ditutup. Pilih Lanjut dengan Google untuk mencoba lagi.', 'The Google window was closed. Choose Continue with Google to try again.'],
        'auth/unauthorized-domain': ['Login Google belum tersedia di alamat ini. Buka ragad.id untuk masuk.', 'Google sign-in is unavailable on this domain. Open ragad.id to sign in.'],
        'auth/network-request-failed': ['Periksa koneksi internet lalu coba masuk kembali.', 'Check your internet connection and try signing in again.'],
      };
      notice.textContent = copyFor(...(messages[err.code] || ['Belum berhasil masuk. Coba lagi atau mulai di perangkat ini.', 'Sign-in did not finish. Retry or start on this device.']));
    } finally {
      button.innerHTML = label;
      button.disabled = false;
    }
  });
  $('#wl-setup', el)?.addEventListener('click', () => openCloudSetup());
  $('#wl-import', el).onclick = () => { setSkip(true); hide(); location.hash = 'data'; };
  $('#wl-skip', el).addEventListener('click', () => { setSkip(true); hide(); });
}

// show the first screen when nobody is signed in and the user hasn't chosen "lanjut tanpa login"
export function initWelcome() {
  if (requested) {
    const url = new URL(location.href);
    url.searchParams.delete('start');
    history.replaceState(history.state, '', url);
  }
  const decide = () => {
    const st = cloud.getStatus();
    if (st.user) { setSkip(false); hide(); return; }
    if ((!requested && skipped()) || st.status === 'loading' || el) return;
    show();
  };
  cloud.onChange(decide);
  decide();
}

const copy = async (text, msg) => {
  try { await navigator.clipboard.writeText(text); toast(tr(msg)); }
  catch { prompt(tr('Salin teks ini:'), text); }
};

export function openCloudSetup() {
  const sheet = $('#sheet');
  const host = location.hostname;
  const C = 'https://console.firebase.google.com';
  sheet.innerHTML = `<form class="sheet-in" id="cs-form"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr('Sambungkan ke Google')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="muted small">${tr('Cukup sekali. Setelah tersambung, semua anggota keluarga cukup login dengan Google, atau buka link sambungan di HP lain.')}</p>
    <ol class="cs-steps">
      <li><b>${tr('Buat project Firebase')}</b><span>${tr('Klik Create project, beri nama misalnya ragad-keluarga. Google Analytics boleh dimatikan.')}</span>
        <a class="btn ghost sm" href="${C}/" target="_blank" rel="noopener">${tr('Buka Firebase')}${ic('arrowur')}</a></li>
      <li><b>${tr('Nyalakan login Google')}</b><span>${tr('Authentication → Get started → Google → Enable → Save. Lalu Settings → Authorized domains → Add domain, isi:')}</span>
        <div class="cs-copy"><code>${esc(host)}</code><button type="button" class="btn ghost sm" data-copy="host">${ic('copy')}${tr('Salin')}</button></div>
        <a class="btn ghost sm" href="${C}/project/_/authentication/providers" target="_blank" rel="noopener">${tr('Buka Authentication')}${ic('arrowur')}</a></li>
      <li><b>${tr('Buat database')}</b><span>${tr('Firestore Database → Create database → lokasi Jakarta (asia-southeast2) → production mode. Untuk proyek baru, periksa aturan akses pribadi sebelum menerbitkannya.')}</span>
        <div class="cs-copy"><code>${tr('Aturan akses pribadi')}</code><button type="button" class="btn ghost sm" data-copy="rules">${ic('copy')}${tr('Salin aturan')}</button></div>
        <a class="btn ghost sm" href="${C}/project/_/firestore" target="_blank" rel="noopener">${tr('Buka Firestore')}${ic('arrowur')}</a></li>
      <li><b>${tr('Tempel konfigurasi')}</b><span>${tr('Project settings → Your apps → ikon </> → beri nama web → Register app. Salin kode firebaseConfig yang muncul, tempel di bawah.')}</span>
        <a class="btn ghost sm" href="${C}/project/_/settings/general" target="_blank" rel="noopener">${tr('Buka Project settings')}${ic('arrowur')}</a>
        <textarea id="cs-config" rows="6" spellcheck="false" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;AIza...&quot;,&#10;  authDomain: &quot;....firebaseapp.com&quot;,&#10;  projectId: &quot;...&quot;,&#10;  ...&#10;};"></textarea></li>
    </ol>
    <p class="error" id="cs-err"></p>
    <button class="btn primary block" type="submit">${ic('check')}${tr('Sambungkan')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  sheet.querySelectorAll('[data-copy]').forEach((b) => b.onclick = () => (b.dataset.copy === 'host' ? copy(host, 'Domain disalin') : copy(RULES, 'Aturan disalin')));
  $('#cs-form', sheet).onsubmit = (e) => {
    e.preventDefault();
    const cfg = cloud.parseConfig($('#cs-config', sheet).value);
    if (!cfg) return void ($('#cs-err', sheet).textContent = tr('Kode belum lengkap. Pastikan ada apiKey, authDomain, projectId, dan appId.'));
    cloud.saveConfig(cfg);
    setSkip(false);
    toast(tr('Tersambung ke {p}. Memuat ulang…', { p: cfg.projectId }));
    setTimeout(() => location.reload(), 700);
  };
  sheet.showModal();
}

// settings: share the setup with other devices, or disconnect this device
export function cloudSetupExtras() {
  if (!cloud.enabled() || cloud.configSource() === 'file') return '';
  return `<div class="cs-extra">
    <button class="btn ghost sm" id="cs-link">${ic('copy')}${tr('Salin link sambungan untuk HP lain')}</button>
    ${cloud.configSource() === 'device' ? `<button class="btn ghost sm" id="cs-forget">${tr('Putuskan dari Firebase')}</button>` : ''}
    <small class="muted">${tr('Project: {p}. Buka link sambungan di HP atau laptop lain, lalu login dengan akun Google yang sama.', { p: esc(cloud.projectId()) })}</small></div>`;
}
export function bindCloudSetup(root) {
  $('#cs-open', root)?.addEventListener('click', () => openCloudSetup());
  $('#cs-link', root)?.addEventListener('click', () => copy(cloud.setupLink(), 'Link sambungan disalin. Kirim ke HP lain lewat WhatsApp atau email sendiri.'));
  $('#cs-forget', root)?.addEventListener('click', async () => {
    if (!confirm(tr('Putuskan perangkat ini dari Firebase? Data tetap ada di perangkat ini.'))) return;
    try { await cloud.signOut(); } catch {}
    cloud.forgetConfig(); location.reload();
  });
}
