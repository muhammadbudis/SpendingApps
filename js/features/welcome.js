// First screen: clean, passwordless sign-in (Google + optional Email Link / Turnstile-backed OTP)
// or carry on locally without an account. Never fakes security badges or leaks backend provider names.
import * as cloud from '../services/cloud.js';
import { authConfig } from '../config/auth-config.js';
import { lang, t as tr } from '../core/i18n.js';
import { $, esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { toast } from '../ui/shell.js';
import { googleLogo } from './account.js';

const SKIP = 'welcomeSkip';
const skipped = () => { try { return !!localStorage.getItem(SKIP); } catch { return false; } };
const setSkip = (on) => { try { if (on) localStorage.setItem(SKIP, '1'); else localStorage.removeItem(SKIP); } catch {} };

const copyFor = (id, en) => lang === 'en' ? en : id;
const start = new URLSearchParams(location.search).get('start');
const login = start === 'login';
let requested = login || start === '1' || start === 'demo';
let mode = start === '1' ? 'signup' : 'signin';
let turnstileToken = '';
let turnstileWidgetId = null;
let turnstileLoading = null;
let turnstileResizeObserver = null;
let cooldownTimer = null;

function workerOrigin() {
  const raw = String(authConfig?.authWorkerUrl || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' ? u.origin : '';
  } catch { return ''; }
}
const turnstileKey = () => String(authConfig?.turnstileSiteKey || '').trim();

function loadTurnstileScript() {
  if (!turnstileKey()) return Promise.resolve(false);
  if (window.turnstile?.render) return Promise.resolve(true);
  if (turnstileLoading) return turnstileLoading;
  turnstileLoading = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.defer = true;
    s.onload = () => resolve(!!window.turnstile?.render);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
  return turnstileLoading;
}

async function mountTurnstile(root) {
  turnstileResizeObserver?.disconnect();
  turnstileResizeObserver = null;
  const box = $('#wl-turnstile', root);
  const key = turnstileKey();
  if (!box || !key) return;
  const displayStatus = (text = '', failed = false) => {
    if (!box.isConnected) return;
    const status = $('#wl-verification-status', root);
    if (!status) return;
    status.textContent = text;
    status.hidden = !text;
    status.classList.toggle('wl-verification-error', failed);
  };
  const unavailable = () => displayStatus(copyFor('Verifikasi keamanan belum tersedia. Muat ulang halaman untuk mencoba lagi.', 'Security verification is unavailable. Reload the page and try again.'), true);
  turnstileToken = '';
  displayStatus(copyFor('Memuat verifikasi keamanan…', 'Loading security verification…'));
  const ok = await loadTurnstileScript();
  if (!box.isConnected) return;
  if (!ok) { unavailable(); return; }
  let renderedSize = null, widgetGeneration = 0;
  const draw = () => {
    if (!box.isConnected || box.clientWidth === 0) return;
    const size = box.clientWidth < 300 ? 'compact' : 'normal';
    if (size === renderedSize) return;
    turnstileToken = '';
    const dark = getComputedStyle(document.documentElement).colorScheme === 'dark';
    try {
      if (turnstileWidgetId !== null && window.turnstile?.remove) window.turnstile.remove(turnstileWidgetId);
      renderedSize = size;
      const currentGeneration = ++widgetGeneration;
      displayStatus();
      turnstileWidgetId = window.turnstile.render(box, {
        sitekey: key,
        action: 'login',
        theme: dark ? 'dark' : 'light',
        size,
        callback: (token) => {
          if (box.isConnected && widgetGeneration === currentGeneration) {
            turnstileToken = String(token || '');
            displayStatus();
          }
        },
        'expired-callback': () => {
          if (box.isConnected && widgetGeneration === currentGeneration) {
            turnstileToken = '';
            displayStatus(copyFor('Verifikasi kedaluwarsa. Selesaikan verifikasi ulang.', 'Verification expired. Complete the verification again.'), true);
          }
        },
        'error-callback': () => {
          if (box.isConnected && widgetGeneration === currentGeneration) {
            turnstileToken = '';
            unavailable();
          }
        },
      });
    } catch { renderedSize=null;turnstileToken = ''; unavailable(); }
  };
  draw();
  if ('ResizeObserver' in window) {
    turnstileResizeObserver = new ResizeObserver(draw);
    turnstileResizeObserver.observe(box);
  }
}

function resetTurnstile() {
  turnstileToken = '';
  try {
    if (turnstileWidgetId !== null && window.turnstile?.reset) window.turnstile.reset(turnstileWidgetId);
  } catch {}
}

function screen() {
  const on = cloud.enabled();
  const fromDemo = requested && start === 'demo';
  const pendingLink = on && cloud.hasPendingEmailLink();
  const hasWorker = !!workerOrigin();
  const hasTurnstile = !!turnstileKey();
  const isSignup = mode === 'signup';

  if (pendingLink) {
    return `<div class="wl-card wl-auth-card" role="dialog" aria-modal="true" aria-labelledby="wl-title">
      <img class="wl-logo" src="assets/icons/icon-192.png" alt="Ragad">
      <h1 id="wl-title" tabindex="-1">${copyFor('Konfirmasi email kamu', 'Confirm your email')}</h1>
      <p class="wl-lead">${copyFor('Untuk keamanan, masukkan ulang email yang kamu pakai saat meminta tautan masuk ini.', 'For security, re-enter the email address you used to request this sign-in link.')}</p>
      <form class="wl-form" id="wl-link-confirm-form" novalidate>
        <label class="wl-field" for="wl-confirm-email">
          <span>${copyFor('Alamat email', 'Email address')}</span>
          <div class="wl-input-wrap">${ic('mail')}<input id="wl-confirm-email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" placeholder="you@example.com" required></div>
        </label>
        <p class="wl-err" role="alert" hidden></p>
        <button class="btn wl-cta" type="submit" id="wl-confirm-btn">${copyFor('Lanjut masuk', 'Finish sign-in')}</button>
      </form>
      <button type="button" class="wl-text-link" id="wl-link-cancel">${copyFor('Batalkan tautan ini', 'Cancel this link')}</button>
    </div>`;
  }

  const title = isSignup
    ? copyFor('Buat akun Ragad', 'Create your account')
    : copyFor('Selamat datang kembali', 'Welcome back');
  const subtitle = fromDemo
    ? copyFor('Data contoh tetap di demo. Mulai dengan catatan pribadimu.', 'Demo data stays in the demo. Start with your own records.')
    : isSignup
      ? copyFor('Simpan dan sinkronkan catatanmu dengan aman.', 'Save and sync your records securely.')
      : copyFor('Masuk ke akunmu untuk melanjutkan', 'Sign in to your account to continue');

  const emailCta = hasWorker
    ? copyFor('Kirim Kode Verifikasi', 'Send Verification Code')
    : copyFor('Kirim Tautan Masuk', 'Send Sign-in Link');

  return `<div class="wl-card wl-auth-card" role="dialog" aria-modal="true" aria-labelledby="wl-title">
    <img class="wl-logo" src="assets/icons/icon-192.png" alt="Ragad">
    <div class="wl-head">
      <h1 id="wl-title" tabindex="-1">${title}</h1>
      <p class="wl-lead">${subtitle}</p>
    </div>
    ${on ? `
      <button type="button" class="btn google wl-main wl-pill" id="wl-google">${googleLogo()}<span>${copyFor(isSignup ? 'Daftar dengan Google' : 'Masuk dengan Google', isSignup ? 'Sign up with Google' : 'Sign in with Google')}</span></button>
      <p class="wl-google-err" id="wl-google-error" role="alert" hidden></p>
      <form class="wl-form" id="wl-email-form" novalidate>
        <label class="wl-field" for="wl-email">
          <span>${copyFor('Alamat email', 'Email address')}</span>
          <div class="wl-input-wrap">${ic('mail')}<input id="wl-email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" placeholder="you@example.com" required></div>
        </label>
        ${hasTurnstile ? `<div class="wl-security"><span class="wl-security-label">${copyFor('Verifikasi keamanan', 'Security verification')}</span><div id="wl-turnstile"></div><p class="wl-verification-status" id="wl-verification-status" role="status" aria-live="polite" hidden></p></div>` : ''}
        ${hasWorker ? '' : `<p class="wl-method-note">${copyFor('Kami akan mengirim tautan masuk ke emailmu.', 'We’ll email you a sign-in link.')}</p>`}
        <p class="wl-err" role="alert" hidden></p>
        <p class="wl-ok" role="status" aria-live="polite" hidden></p>
        <button type="submit" class="btn wl-cta wl-pill" id="wl-email-btn">${emailCta}</button>
      </form>
      <p class="wl-switch">${isSignup ? copyFor('Sudah punya akun?', 'Already have an account?') : copyFor('Belum punya akun?', "Don't have an account?")} <button type="button" class="wl-switch-btn" id="wl-mode-toggle">${isSignup ? copyFor('Masuk', 'Sign in') : copyFor('Daftar', 'Sign up')}</button></p>
      <p class="wl-trust">${ic('lock')}<span>${copyFor('Koneksi terenkripsi · masuk tanpa kata sandi', 'Encrypted connection · passwordless sign-in')}</span></p>
    ` : `<p class="wl-err" role="alert" hidden></p>`}
    <div class="wl-local-box">
      <button type="button" class="btn wl-main ${on ? 'wl-local-btn' : 'primary wl-pill'}" id="wl-skip">${tr('Mulai di perangkat ini')}</button>
      <p class="wl-note">${copyFor('Tanpa akun, catatan hanya tersimpan di browser ini.', 'Without an account, records stay in this browser.')}</p>
    </div>
    <div class="wl-links">
      <button type="button" class="link wl-skip" id="wl-import">${tr('Impor data')}</button>
      <span aria-hidden="true">·</span>
      <a href="index.html?demo=1">${copyFor(fromDemo ? 'Kembali ke demo' : 'Coba demo', fromDemo ? 'Back to demo' : 'Try demo')}</a>
      <span aria-hidden="true">·</span>
      <a href="privasi.html">${copyFor('Privasi', 'Privacy')}</a>
      <span aria-hidden="true">·</span>
      <a href="syarat.html">${copyFor('Syarat', 'Terms')}</a>
    </div>
    ${on ? '' : `<details class="wl-advanced"><summary>${copyFor('Pengaturan lanjutan', 'Advanced setup')}</summary><button type="button" class="link wl-skip" id="wl-setup">${copyFor('Sambungkan server sinkronisasi', 'Connect a sync server')}</button></details>`}
  </div>`;
}

let el = null;
function stopCooldown() {
  if (cooldownTimer) { clearInterval(cooldownTimer); cooldownTimer = null; }
}
function hide() {
  requested = false;
  stopCooldown();
  turnstileResizeObserver?.disconnect();
  turnstileResizeObserver = null;
  turnstileToken = '';
  turnstileWidgetId = null;
  if (!el) return;
  $('.app').inert = false;
  el.remove(); el = null; document.documentElement.classList.remove('wl-open');
}

function showNotice(root, text, ok = false) {
  const errEl = $('.wl-err', root);
  const okEl = $('.wl-ok', root);
  if (ok) {
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    if (okEl) { okEl.textContent = text; okEl.hidden = false; }
  } else {
    if (okEl) { okEl.hidden = true; okEl.textContent = ''; }
    if (errEl) { errEl.textContent = text; errEl.hidden = false; }
  }
}

function updateCooldownButton(root) {
  stopCooldown();
  const btn = $('#wl-email-btn', root);
  if (!btn) return;
  const baseLabel = btn.dataset.label || btn.textContent;
  btn.dataset.label = baseLabel;
  const tick = () => {
    const left = cloud.emailCooldownLeft();
    if (!btn.isConnected) { stopCooldown(); return; }
    if (left > 0) {
      btn.disabled = true;
      btn.textContent = copyFor(`Kirim ulang dalam ${left} dtk`, `Resend in ${left}s`);
    } else {
      btn.disabled = false;
      btn.textContent = baseLabel;
      stopCooldown();
    }
  };
  if (cloud.emailCooldownLeft() > 0) {
    tick();
    cooldownTimer = setInterval(tick, 1000);
  }
}

function show() {
  if (!el) {
    el = document.createElement('div');
    el.className = 'welcome'; el.id = 'welcome';
    document.body.appendChild(el);
    document.documentElement.classList.add('wl-open');
  }
  $('.app').inert = true;
  el.innerHTML = screen();
  // Announce the dialog title first, before its first interactive control.
  const focusTarget = $('#wl-title', el);
  focusTarget?.focus({ preventScroll: true });

  mountTurnstile(el);
  updateCooldownButton(el);

  $('#wl-mode-toggle', el)?.addEventListener('click', () => {
    mode = mode === 'signup' ? 'signin' : 'signup';
    show();
  });

  $('#wl-google', el)?.addEventListener('click', async (e) => {
    const button = e.currentTarget;
    const label = button.innerHTML;
    const error = $('#wl-google-error', el);
    if (error) { error.hidden = true; error.textContent = ''; }
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = copyFor('Menghubungkan…', 'Connecting…');
    try {
      await cloud.signIn();
    } catch (err) {
      if (error?.isConnected) {
        error.textContent = err?.code === 'auth/popup-closed-by-user'
          ? copyFor('Jendela Google ditutup. Coba masuk lagi.', 'The Google window was closed. Try signing in again.')
          : cloud.authErrorMessage(err, lang);
        error.hidden = false;
      }
    } finally {
      if (button.isConnected) {
        button.innerHTML = label;
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    }
  });

  $('#wl-email-form', el)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const emailInput = $('#wl-email', form);
    const btn = $('#wl-email-btn', form);
    const email = String(emailInput?.value || '').trim().toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      showNotice(el, copyFor('Masukkan alamat email yang valid.', 'Please enter a valid email address.'), false);
      emailInput?.focus();
      return;
    }
    if (turnstileKey() && !turnstileToken) {
      showNotice(el, copyFor('Selesaikan verifikasi keamanan terlebih dahulu.', 'Please complete the security verification first.'), false);
      return;
    }
    const label = btn.dataset.label || btn.textContent;
    btn.dataset.label = label;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = copyFor('Mengirim…', 'Sending…');
    try {
      const api = workerOrigin();
      if (api) {
        const res = await fetch(`${api}/auth/send-code`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, turnstileToken, mode, lang }),
        });
        if (!res.ok) {
          if (res.status === 403) {
            showNotice(el, copyFor('Verifikasi keamanan gagal. Muat ulang widget lalu coba lagi.', 'Security verification failed. Reload the widget and retry.'), false);
            resetTurnstile();
            btn.disabled = false;
            btn.textContent = label;
            return;
          }
          throw Object.assign(new Error('send-failed'), { code: res.status === 429 ? 'auth/too-many-requests' : 'auth/network-request-failed' });
        }
        cloud.startEmailCooldown();
        showNotice(el, copyFor('Kode verifikasi dikirim jika alamat email valid. Cek kotak masuk atau spam.', 'A verification code has been sent if the email is valid. Check your inbox or spam.'), true);
      } else {
        if (turnstileKey()) {
          const check = await fetch('/__/auth/verify-turnstile', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ token: turnstileToken, action: 'login' }),
          });
          if (!check.ok) {
            showNotice(el, copyFor('Verifikasi keamanan gagal. Selesaikan ulang verifikasi lalu coba lagi.', 'Security verification failed. Complete verification again and retry.'), false);
            resetTurnstile();
            btn.disabled = false;
            btn.textContent = label;
            return;
          }
        }
        await cloud.sendEmailLink(email);
        showNotice(el, copyFor('Tautan masuk dikirim. Buka emailmu di perangkat ini untuk melanjutkan.', 'Sign-in link sent. Open your email on this device to continue.'), true);
      }
      resetTurnstile();
      updateCooldownButton(el);
    } catch (err) {
      resetTurnstile();
      showNotice(el, cloud.authErrorMessage(err, lang), false);
      btn.disabled = false;
      btn.textContent = label;
    } finally {
      if (btn.isConnected) btn.removeAttribute('aria-busy');
    }
  });

  $('#wl-link-confirm-form', el)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#wl-confirm-email', el);
    const btn = $('#wl-confirm-btn', el);
    const label = btn.textContent;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = copyFor('Memverifikasi…', 'Verifying…');
    try {
      await cloud.completeEmailLink(input?.value || '');
    } catch (err) {
      if (!el) return;
      showNotice(el, cloud.authErrorMessage(err, lang), false);
      btn.disabled = false;
      btn.textContent = label;
    } finally {
      if (btn.isConnected) btn.removeAttribute('aria-busy');
    }
  });

  $('#wl-link-cancel', el)?.addEventListener('click', () => {
    cloud.cancelPendingEmailLink();
    show();
  });

  $('#wl-setup', el)?.addEventListener('click', () => openCloudSetup());
  $('#wl-import', el)?.addEventListener('click', () => { setSkip(true); hide(); location.hash = 'data'; });
  $('#wl-skip', el)?.addEventListener('click', () => { setSkip(true); hide(); });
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
    if (cloud.hasPendingEmailLink()) { show(); return; }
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
        <a class="btn ghost sm" href="${C}/project/_/firestore" target="_blank" rel="noopener">${tr('Buka Firestore')}${ic('arrowur')}</a></li>
      <li><b>${tr('Tempel konfigurasi')}</b><span>${tr('Project settings → Your apps → ikon </> → beri nama web → Register app. Salin kode firebaseConfig yang muncul, tempel di bawah.')}</span>
        <a class="btn ghost sm" href="${C}/project/_/settings/general" target="_blank" rel="noopener">${tr('Buka Project settings')}${ic('arrowur')}</a>
        <textarea id="cs-config" rows="6" spellcheck="false" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;AIza...&quot;,&#10;  authDomain: &quot;ragad.id&quot;,&#10;  projectId: &quot;...&quot;,&#10;  ...&#10;};"></textarea></li>
    </ol>
    <p class="error" id="cs-err"></p>
    <button class="btn primary block" type="submit">${ic('check')}${tr('Sambungkan')}</button></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  $('[data-copy="host"]', sheet).onclick = () => copy(host, 'Domain disalin');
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
