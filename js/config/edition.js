import { catalog, routePlan, planPageLink } from './catalog.js';
// Packaging selects the edition. Legacy preserves the rights of this web build.
export const plans = {
  free: { price: 0, charity: false, advisor: false, automation: false },
  basic: { price: catalog.basic.regular, charity: false, advisor: false, automation: false },
  premium: { price: catalog.premium.regular, charity: true, advisor: true, automation: true },
  legacy: { charity: true, advisor: false, automation: false },
};

const edition = plans.legacy;

// The installed edition determines access. Demo and older builds retain their features.
export function requiredPlan(route, startedFree = false) {
  const tier = startedFree && edition === plans.legacy ? plans.free : edition;
  if (tier === plans.legacy || tier === plans.premium || paymentState === 'paid' || paymentState === 'complimentary') return '';
  return routePlan(route, tier === plans.basic || paymentState === 'basic' ? 'basic' : 'free');
}
export const hasCharityTools = edition.charity;
export let hasAdvisor = edition.advisor;
export let hasAutomation = edition.automation;

// Sandbox is opt-in on a dedicated test deployment. Never trust a URL payment status.
const mode = typeof document !== 'undefined' && document.querySelector('meta[name="ragad-billing"]')?.content;
export const sumopodLocal = mode === 'sumopod-local' && location.origin === 'http://127.0.0.1:4181';
export const sandbox = sumopodLocal || mode === 'sandbox';
let ready = false, webhookReady = false, orderId;
export let paymentState = 'free';
let generation = 0;
let activeUser;
let repaint = () => {};

function apply(state) {
  paymentState = state;
  const premium = state === 'paid' || state === 'complimentary';
  hasAutomation = edition.automation || premium;
  hasAdvisor = edition.advisor || premium;
}

async function call(action) {
  const user = activeUser,
    version = generation;
  if (!sandbox || (!user && !sumopodLocal)) throw Error('Signed out');
  const token = sumopodLocal ? null : await user.getIdToken();
  const result = await fetch('/api/ragad/' + action, {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {}) },
    body: '{}',
    signal: AbortSignal.timeout(15000),
  });
  if (!result.ok) throw Error('Billing unavailable');
  const data = await result.json();
  if (version !== generation) throw Error('Account changed');
  return data;
}

async function refresh(check = true) {
  const version = generation;
  try {
    const data = await call(check ? 'refresh' : 'status');
    if (version !== generation) return;
    const { state } = data;
    ready = data.ready;
    webhookReady = data.webhookReady;
    orderId = data.order;
    // Distinguish Basic vs Premium entitlements strictly across devices.
    if (state === 'paid' && data.plan != null && data.plan !== 'premium') {
      apply(data.plan === 'basic' ? 'basic' : 'error');
      repaint();
      return;
    }
    if (state === 'refunded') {
      apply('revoked');
      repaint();
      return;
    }
    apply(['paid', 'basic', 'pending', 'closed', 'revoked', 'free'].includes(state) ? state : 'error');
  } catch {
    if (version !== generation) return;
    apply('error');
  }
  repaint();
}

export function billingUser(user, render) {
  generation++;
  activeUser = user;
  repaint = render;
  apply('free');
  if (sandbox && (user || sumopodLocal)) {
    apply('checking');
    void refresh(true);
  } else if (user && !sandbox) {
    const version = generation;
    void (async () => {
      let token;
      try { token = await user.getIdTokenResult(); } catch { return; }
      if (generation !== version) return;
      const claims = token.claims || {};
      if (claims.ragadComplimentaryPremium === true) {
        apply('complimentary');
        repaint();
        return;
      }
      // Cross-device entitlement synced from verified server-issued custom claims only.
      if (claims.ragadPlan === 'premium') {
        apply('paid');
        repaint();
      } else if (claims.ragadPlan === 'basic') {
        apply('basic');
        repaint();
      }
    })();
  }
}

export function premiumLink() {
  return sandbox ? '#settings' : planPageLink('premium');
}

export function mountPlan(page, lang) {
  const en = lang === 'en';
  const card = document.createElement('section');
  card.className = 'card plan-account';
  const paid = paymentState === 'paid';
  const status = {
    free: en ? 'Free' : 'Gratis',
    checking: en ? 'Checking…' : 'Memeriksa…',
    basic: 'Basic',
    paid: 'Premium',
    pending: en ? 'Payment pending' : 'Menunggu pembayaran',
    error: en ? 'Unable to verify' : 'Status belum terverifikasi',
    closed: en ? 'Expired' : 'Kedaluwarsa',
    revoked: en ? 'Inactive' : 'Tidak aktif',
  }[paymentState];
  const intro = en
    ? 'Recurring bills and built-in AI assistant (5 free coins on sign-in, no API key needed).'
    : 'Otomasi tagihan dan Asisten AI bawaan (5 koin gratis saat masuk, tanpa kode API).';
  card.innerHTML = `<div>${sandbox ? '<small>RAGAD · SANDBOX</small><h2>'+status+'</h2>' : '<h2>Ragad Premium</h2>'}<p>${sandbox && !paid ? 'Premium · ' : ''}${intro}</p></div><div class="plan-actions"></div>`;
  const controls = card.querySelector('.plan-actions');
  const button = (text, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn soft';
    b.textContent = text;
    b.onclick = onClick;
    controls.append(b);
  };
  if (paymentState === 'complimentary') {
    card.querySelector('p').textContent = en ? 'Your account has complimentary Premium access.' : 'Akunmu mendapat akses Premium gratis.';
  } else if (paymentState === 'basic') {
    card.querySelector('h2').textContent = 'Ragad Basic';
    card.querySelector('p').textContent = en ? 'Basic active' : 'Basic aktif';
  } else if (!sandbox) {
    const info = card.querySelector('p');
    card.querySelector('h2').textContent = en ? 'Ragad plans' : 'Paket Ragad';
    if (paid) {
      info.textContent = en ? 'Premium active on this account.' : 'Premium aktif pada akun ini.';
    } else {
      info.textContent = en ? 'Purchases are not open yet. Use Free now, compare the planned one-time prices or join the launch waitlist. No payment is collected.' : 'Pembelian belum dibuka. Gunakan Gratis sekarang, bandingkan rencana harga sekali bayar atau daftar kabar peluncuran. Tidak ada pembayaran.';
    }
    const link = (label, href, primary = false) => {
      const a = document.createElement('a');
      a.className = 'btn ' + (primary ? 'primary' : 'soft');
      a.textContent = label;
      a.href = href;
      controls.append(a);
    };
    if (!paid) {
      link(en ? 'Compare plans' : 'Bandingkan paket', planPageLink('both'));
      link(en ? 'Notify me at launch' : 'Kabari saat dibuka', planPageLink('both','waitlist'), true);
    }
  } else if (sumopodLocal) {
    card.querySelector('small').textContent = 'SUMOPOD · SANDBOX QRIS';
    const note = card.querySelector('p');
    note.textContent = 'Simulasi lokal Premium Rp59.000. Jangan bayar dengan uang asli.';
    if (orderId) {
      const ref = document.createElement('p');
      ref.style.overflowWrap = 'anywhere';
      ref.textContent = 'Order ID · ' + orderId;
      card.firstElementChild.append(ref);
    }
    if (!ready && paymentState !== 'checking') note.append(' Isi sumopod.env, lalu klik Cek status.');
    if (ready && !webhookReady && !paid) note.append(' Webhook belum dikonfigurasi. Cek hasil di dashboard Sumopod. Premium belum bisa aktif otomatis.');
    if (ready && !paid && !['error','checking'].includes(paymentState)) {
      button(paymentState === 'pending' ? 'Lanjutkan simulasi' : 'Uji Premium · Rp59.000', async e => {
        const b = e.currentTarget;
        b.disabled = true;
        try {
          const { url } = await call('checkout');
          if (!['https://pay.sumopod.com','https://pay-sandbox.sumopod.com'].includes(new URL(url).origin)) throw Error();
          const link = document.createElement('a');
          link.className = 'btn primary';
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Buka simulasi QRIS';
          b.replaceWith(link);
          note.textContent = webhookReady ? 'Selesaikan simulasi di Sumopod, lalu kembali ke sini dan klik Cek status.' : 'Periksa hasil di dashboard Sandbox Sumopod. Tanpa webhook, Ragad tetap menunggu.';
        } catch {
          note.textContent = 'Gagal membuat pembayaran. Periksa API Key Sandbox dan pengaturan QRIS.';
          b.disabled = false;
        }
      });
    }
    if (paid) note.textContent = 'Simulasi berhasil. Premium aktif di sesi lokal ini saja.';
    button('Cek status', () => refresh(true));
  } else if (!activeUser) {
    controls.innerHTML = `<a class="btn soft" href="index.html?start=1">${en ? 'Sign in' : 'Masuk dengan Google'}</a>`;
  } else {
    card.querySelector('p').append(en ? ' Test payments only.' : ' Hanya simulasi, tanpa pembayaran nyata.');
    if (!paid && !['error', 'checking'].includes(paymentState)) {
      button(
        paymentState === 'pending'
          ? en
            ? 'Resume test'
            : 'Lanjutkan simulasi'
          : en
            ? 'Test Premium · Rp59.000'
            : 'Uji Premium · Rp59.000',
        async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          const version = generation;
          try {
            const { url } = await call('checkout');
            if (version !== generation || new URL(url).origin !== 'https://app.sandbox.midtrans.com')
              throw Error();
            location.assign(url);
          } catch {
            b.disabled = false;
            b.textContent = en ? 'Retry checkout' : 'Coba lagi atau cek status';
          }
        },
      );
    }
    if (paid)
      controls.innerHTML =
        '<a class="btn soft" href="#automation">' + (en ? 'Recurring bills' : 'Atur otomasi') + '</a>';
    if (paymentState !== 'checking')
      button(en ? 'Check status' : 'Cek status', (e) => {
        e.currentTarget.disabled = true;
        void refresh();
      });
  }
  page.prepend(card);
}
