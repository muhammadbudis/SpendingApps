// Turnstile-protected waitlist signup for paket.html.
// Never sends secrets; server verifies the single-use Turnstile token against siteverify.
import { authConfig } from './config/auth-config.js';

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const form = document.getElementById('waitlist-form');
const emailInput = document.getElementById('waitlist-email');
const planSelect = document.getElementById('waitlist-plan');
const submitBtn = document.getElementById('waitlist-submit');
const msgEl = document.getElementById('waitlist-msg');
const tsBox = document.getElementById('waitlist-turnstile');

const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'id');
const t = (id, en) => (lang() === 'en' ? en : id);

// Plan is a public preference from the URL, not a payment or an entitlement.
const interest = new URLSearchParams(location.search).get('plan');
if (planSelect && ['basic','premium','both'].includes(interest)) planSelect.value = interest;

let token = '';
let widgetId = null;

let currentMessage;
let submitting = false;
function setMsg(id, en, kind) {
  currentMessage = { id, en, kind };
  paintFormLanguage();
}

function paintFormLanguage() {
  if (msgEl && currentMessage) {
    msgEl.textContent = t(currentMessage.id, currentMessage.en);
    msgEl.dataset.kind = currentMessage.kind;
    msgEl.hidden = false;
  }
  if (submitBtn) submitBtn.textContent = submitting
    ? t('Mendaftarkan.', 'Saving.')
    : t('Daftar notifikasi peluncuran', 'Join launch waitlist');
}
document.addEventListener('landing-language-change', paintFormLanguage);

function resetWidget() {
  token = '';
  try {
    if (widgetId !== null && window.turnstile?.reset) window.turnstile.reset(widgetId);
  } catch {}
}

function loadTurnstile() {
  const key = String(authConfig?.turnstileSiteKey || '').trim();
  if (!key || !tsBox) return;
  const mount = () => {
    if (!window.turnstile?.render || !tsBox.isConnected) return;
    widgetId = window.turnstile.render(tsBox, {
      sitekey: key,
      action: 'waitlist',
      theme: 'light',
      // A 150px compact widget remains usable inside the smallest 320px viewport.
      size: 'compact',
      callback: (v) => { token = String(v || ''); },
      'expired-callback': () => { token = ''; },
      'error-callback': () => { token = ''; },
    });
  };
  if (window.turnstile?.render) { mount(); return; }
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.async = true;
  s.defer = true;
  s.onload = mount;
  document.head.appendChild(s);
}

if (form) {
  loadTurnstile();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitting) return;
    const email = String(emailInput?.value || '').trim().toLowerCase();
    if (!email || email.length > 254 || !EMAIL_RX.test(email)) {
      setMsg('Masukkan alamat email yang valid.', 'Please enter a valid email address.', 'err');
      emailInput?.focus();
      return;
    }
    if (!token) {
      setMsg('Selesaikan verifikasi keamanan terlebih dahulu.', 'Please complete the security verification first.', 'err');
      return;
    }
    const selectedPlan = ['basic','premium','both'].includes(planSelect?.value) ? planSelect.value : 'both';
    submitting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = t('Mendaftarkan…', 'Saving…');
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          plan: selectedPlan,
          lang: lang(),
          turnstileToken: token,
        }),
      });
      if (!res.ok) {
        if (res.status === 403) setMsg('Verifikasi keamanan gagal. Ulangi verifikasi lalu kirim lagi.', 'Security verification failed. Retry verification and submit again.', 'err');
        else setMsg('Belum bisa menyimpan saat ini. Coba beberapa saat lagi.', 'Unable to save right now. Please try again shortly.', 'err');
        return;
      }
      const result = await res.json();
      if (result.ok !== true) throw Error('Waitlist not confirmed');
      setMsg('Terima kasih! Kamu terdaftar untuk kabar peluncuran. Ini bukan pesanan dan tidak ada tagihan.', "Thanks! You're on the launch list. This is not an order and there is no charge.", 'ok');
      form.reset();
      if (planSelect) planSelect.value = selectedPlan;
    } catch {
      setMsg('Periksa koneksi internet lalu coba lagi.', 'Check your internet connection and try again.', 'err');
    } finally {
      resetWidget();
      submitting = false;
      submitBtn.disabled = false;
      paintFormLanguage();
    }
  });
}
