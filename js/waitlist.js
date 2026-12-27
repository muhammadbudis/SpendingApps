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

function setMsg(text, kind) {
  if (!msgEl) return;
  msgEl.textContent = text;
  msgEl.dataset.kind = kind;
  msgEl.hidden = false;
}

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
    const email = String(emailInput?.value || '').trim().toLowerCase();
    if (!email || email.length > 254 || !EMAIL_RX.test(email)) {
      setMsg(t('Masukkan alamat email yang valid.', 'Please enter a valid email address.'), 'err');
      emailInput?.focus();
      return;
    }
    if (!token) {
      setMsg(t('Selesaikan verifikasi keamanan terlebih dahulu.', 'Please complete the security verification first.'), 'err');
      return;
    }
    const label = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = t('Mendaftarkan…', 'Saving…');
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          plan: planSelect?.value || 'both',
          lang: lang(),
          turnstileToken: token,
        }),
      });
      if (!res.ok) {
        const msg = res.status === 403
          ? t('Verifikasi keamanan gagal. Ulangi verifikasi lalu kirim lagi.', 'Security verification failed. Retry verification and submit again.')
          : t('Belum bisa menyimpan saat ini. Coba beberapa saat lagi.', 'Unable to save right now. Please try again shortly.');
        setMsg(msg, 'err');
        return;
      }
      const result = await res.json();
      if (result.ok !== true) throw Error('Waitlist not confirmed');
      setMsg(t('Terima kasih! Kamu terdaftar untuk kabar peluncuran. Ini bukan pesanan dan tidak ada tagihan.', "Thanks! You're on the launch list. This is not an order and there is no charge."), 'ok');
      form.reset();
    } catch {
      setMsg(t('Periksa koneksi internet lalu coba lagi.', 'Check your internet connection and try again.'), 'err');
    } finally {
      resetWidget();
      submitBtn.disabled = false;
      submitBtn.textContent = label;
    }
  });
}
