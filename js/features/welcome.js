// First screen: sign in with Google (cloud sync) or carry on without an account.
// The in-app Firebase setup remains a fallback for builds without an app-owned config.
import * as cloud from '../services/cloud.js';
import { t as tr } from '../core/i18n.js';
import { $, APP_NAME, esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { toast } from '../ui/shell.js';
import { googleLogo } from './account.js';

const SKIP = 'welcomeSkip';
const skipped = () => { try { return !!localStorage.getItem(SKIP); } catch { return false; } };
const setSkip = (on) => { try { if (on) localStorage.setItem(SKIP, '1'); else localStorage.removeItem(SKIP); } catch {} };

export const RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() { return request.auth != null; }
    function familyPath(familyId) {
      return /databases/$(database)/documents/families/$(familyId);
    }
    function familyMember(familyId) {
      return signedIn() && exists(/databases/$(database)/documents/families/$(familyId)/members/$(request.auth.uid));
    }
    function familyOwner(familyId) {
      return familyMember(familyId) &&
        get(/databases/$(database)/documents/families/$(familyId)/members/$(request.auth.uid)).data.role == 'owner';
    }
    function validInvite(familyId, inviteId) {
      let invite = get(/databases/$(database)/documents/familyInvites/$(inviteId));
      return signedIn() && exists(familyPath(familyId)) && invite.exists() && invite.data.familyId == familyId &&
        invite.data.status == 'pending' && invite.data.email == request.auth.token.email;
    }
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    match /families/{familyId} {
      allow create: if signedIn() && request.resource.data.ownerUid == request.auth.uid;
      allow read: if familyMember(familyId);
      allow update, delete: if familyOwner(familyId);
      match /members/{memberUid} {
        allow read: if memberUid == request.auth.uid || familyMember(familyId);
        allow create: if signedIn() && memberUid == request.auth.uid &&
          request.resource.data.uid == request.auth.uid &&
          ((request.resource.data.role == 'owner' &&
            getAfter(familyPath(familyId)).data.ownerUid == request.auth.uid) ||
           (request.resource.data.role == 'member' && 'inviteId' in request.resource.data &&
            validInvite(familyId, request.resource.data.inviteId)));
        allow update: if false;
        allow delete: if (familyOwner(familyId) &&
          get(/databases/$(database)/documents/families/$(familyId)).data.ownerUid != memberUid) ||
          (signedIn() && memberUid == request.auth.uid && resource.data.role == 'member');
      }
      match /transactions/{transactionId} {
        allow read, delete: if familyMember(familyId);
        allow create, update: if familyMember(familyId) &&
          (!('privacy' in request.resource.data) || request.resource.data.privacy == 'shared');
      }
      match /meta/{documentId} {
        allow read, write: if familyMember(familyId);
      }
    }
    match /familyInvites/{inviteId} {
      allow get: if signedIn() &&
        (request.auth.token.email == resource.data.email || familyOwner(resource.data.familyId));
      allow list: if signedIn() && familyOwner(resource.data.familyId);
      allow create: if signedIn() && familyOwner(request.resource.data.familyId) &&
        request.resource.data.invitedBy == request.auth.uid &&
        request.resource.data.status == 'pending' &&
        request.resource.data.email is string &&
        request.resource.data.familyName is string &&
        request.resource.data.keys().hasOnly(['familyId', 'familyName', 'email', 'status', 'invitedBy', 'createdAt']);
      allow update: if signedIn() &&
        ((familyOwner(resource.data.familyId) && resource.data.status == 'pending' &&
          request.resource.data.status == 'revoked' &&
          request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status'])) ||
         (request.auth.token.email == resource.data.email && resource.data.status == 'pending' &&
          request.resource.data.status == 'accepted' &&
          request.resource.data.acceptedUid == request.auth.uid &&
          request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'acceptedUid', 'acceptedAt'])));
      allow delete: if familyOwner(resource.data.familyId) && resource.data.status == 'pending';
    }
    match /pushUsers/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}`;

function screen() {
  const st = cloud.getStatus();
  const on = cloud.enabled();
  return `<div class="wl-card" role="dialog" aria-modal="true" aria-labelledby="wl-title">
    <img class="wl-logo" src="assets/icons/icon-192.png" alt="">
    <h1 id="wl-title">${APP_NAME}</h1>
    <p class="wl-lead">${tr('Catat pengeluaran, anggaran, tabungan, dan aset keluarga di satu tempat.')}</p>
    <ul class="wl-points">
      <li>${ic('refresh')}<span>${tr('Data tersimpan di cloud dan sama di semua HP dan laptop')}</span></li>
      <li>${ic('lock')}<span>${tr('Data pribadi hanya milik Anda; data keluarga hanya untuk anggota yang diundang')}</span></li>
      <li>${ic('drop')}<span>${tr('Tetap bisa dipakai saat offline')}</span></li>
    </ul>
    ${on
      ? `<button class="btn google wl-main" id="wl-google">${googleLogo()}${tr('Masuk dengan Google')}</button>`
      : `<button class="btn google wl-main" id="wl-setup">${googleLogo()}${tr('Sambungkan ke Google')}</button>
         <p class="wl-note">${tr('Pertama kali: sambungkan aplikasi ke Firebase (gratis, sekitar 5 menit, cukup sekali). Perangkat lain tinggal buka link sambungan.')}</p>`}
    ${st.status === 'error' ? `<p class="wl-err">${esc(st.error)}</p>` : ''}
    <button class="btn soft" id="wl-skip">${tr('Mulai di perangkat ini')}</button>
    <button class="link wl-skip" id="wl-import">${tr('Impor data')}</button>
    <p class="wl-note">${tr('Tanpa login, data hanya tersimpan di perangkat ini. Bisa login kapan saja di Pengaturan.')}</p>
  </div>`;
}

let el = null;
function hide() { el?.remove(); el = null; document.documentElement.classList.remove('wl-open'); }
function show() {
  if (!el) {
    el = document.createElement('div');
    el.className = 'welcome'; el.id = 'welcome';
    document.body.appendChild(el);
    document.documentElement.classList.add('wl-open');
  }
  el.innerHTML = screen();
  $('#wl-google', el)?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    try { await cloud.signIn(); } catch (err) { toast(tr('Gagal masuk: ') + (err.message || err)); }
    if (el) { const b = $('#wl-google', el); if (b) b.disabled = false; }
  });
  $('#wl-setup', el)?.addEventListener('click', () => openCloudSetup());
  $('#wl-import', el).onclick = () => { setSkip(true); hide(); location.hash = 'data'; };
  $('#wl-skip', el).addEventListener('click', () => { setSkip(true); hide(); });
}

// show the first screen when nobody is signed in and the user hasn't chosen "lanjut tanpa login"
export function initWelcome() {
  const decide = () => {
    const st = cloud.getStatus();
    if (st.user) { setSkip(false); hide(); return; }
    if (skipped() || st.status === 'loading') return;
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
      <li><b>${tr('Buat database')}</b><span>${tr('Firestore Database → Create database → lokasi Jakarta (asia-southeast2) → production mode. Lalu tab Rules: hapus isinya, tempel aturan ini, Publish.')}</span>
        <div class="cs-copy"><code>${tr('Aturan akses pribadi dan workspace keluarga')}</code><button type="button" class="btn ghost sm" data-copy="rules">${ic('copy')}${tr('Salin aturan')}</button></div>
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
