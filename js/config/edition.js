import { catalog, routePlan, planPageLink } from './catalog.js';
// Packaging selects the edition. Legacy preserves the rights of this web build.
export const plans = {
  free: { price: 0, charity: false, advisor: false, automation: false },
  basic: { price: catalog.basic.regular, charity: false, advisor: false, automation: false },
  premium: { price: catalog.premium.regular, charity: true, advisor: true, automation: true },
  legacy: { charity: true, advisor: false, automation: false },
};

const edition = plans.legacy;
// Never enable the new production gate before verified grandfathering and server-side authorization.
// This is a preview switch, not an entitlement source. Do not derive it from URL query flags.
export const premiumCoreRollout = false;
const premiumCoreRoutes = new Set(['zakat','advisor','integrations']);
const premiumCorePreview = () => typeof location === 'undefined' || ['localhost','127.0.0.1','telegram-staging.example.invalid'].includes(location.hostname) || sandbox;

// This is the local presentation gate, not a server authorization check. Older ledgers retain their rights.
export function requiredPlan(route, startedFree = false) {
  const tier = (sandbox || startedFree) && edition === plans.legacy ? plans.free : edition;
  if (tier === plans.legacy || tier === plans.premium || paymentState === 'paid' || paymentState === 'complimentary') return '';
  if (premiumCoreRoutes.has(route) && !premiumCoreRollout && !premiumCorePreview()) return '';
  return routePlan(route, tier === plans.basic || paymentState === 'basic' ? 'basic' : 'free');
}
export const hasCharityTools = edition.charity;
export let hasAdvisor = edition.advisor;
export let hasAutomation = edition.automation;

// Sandbox is opt-in on a dedicated test deployment. Never trust a URL payment status.
const mode = typeof document !== 'undefined' && document.querySelector('meta[name="ragad-billing"]')?.content;
export const sumopodLocal = mode === 'sumopod-local' && location.origin === 'http://127.0.0.1:4181';
export const sandbox = sumopodLocal || mode === 'sandbox';
let ready = false, webhookReady = false, orderId, orderPlan, orderAmount, orderPhase;
let offers = Object.freeze({ basic: catalog.basic.regular, premium: catalog.premium.regular });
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

async function call(action, body = {}) {
  const user = activeUser,
    version = generation;
  if (!sandbox || (!user && !sumopodLocal)) throw Error('Signed out');
  const token = sumopodLocal ? null : await user.getIdToken();
  const result = await fetch('/api/ragad/' + action, {
    method: 'POST',
    credentials: sumopodLocal ? 'same-origin' : 'omit',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {}) },
    body: JSON.stringify(body),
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
    orderPlan = data.plan;
    orderAmount = data.amount;
    orderPhase = data.phase;
    if (sumopodLocal) {
      if (!['free','pending','paid','closed','refunded','uncertain'].includes(state)) throw Error('Invalid sandbox state');
      const validPhase = ['launch','regular'].includes(data.offerPhase);
      if (!validPhase || !['basic','premium'].every(plan => data.offers?.[plan] === catalog[plan][data.offerPhase])) throw Error('Invalid sandbox offers');
      offers = Object.freeze({basic:data.offers.basic,premium:data.offers.premium});
      if (['pending','paid','closed','refunded','uncertain'].includes(state) &&
          (!Object.hasOwn(catalog,data.plan) || !['regular','launch'].includes(data.phase) || catalog[data.plan][data.phase] !== data.amount)) throw Error('Invalid sandbox order');
    }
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
  ready = webhookReady = false;
  orderId = orderPlan = orderAmount = orderPhase = undefined;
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
    ? 'Zakat & Giving, AI Ragad (coins required), recurring bills and family tools. Coming soon: Telegram; not part of the current purchase value.'
    : 'Zakat & Kebaikan, AI Ragad (perlu koin), otomasi dan fitur keluarga. Segera hadir: Telegram; belum termasuk manfaat pembelian saat ini.';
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
  } else if (paymentState === 'basic' && !sandbox) {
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
    const active = paid || paymentState === 'basic';
    const name = plan => plan === 'basic' ? 'Basic' : 'Premium';
    const money = amount => 'Rp' + amount.toLocaleString('id-ID');
    note.textContent = en ? 'Local sandbox fixture only. Do not pay with real money.' : 'Simulasi lokal saja. Jangan bayar dengan uang asli.';
    if (orderId && orderAmount != null) {
      const ref = document.createElement('p');
      ref.style.overflowWrap = 'anywhere';
      ref.textContent = 'Order: ' + name(orderPlan) + ' · ' + money(orderAmount) + ' · ' + orderId;
      card.firstElementChild.append(ref);
    }
    if (!ready && paymentState !== 'checking') note.append(en ? ' Configure sandbox and check status.' : ' Isi sumopod.env, lalu klik Cek status.');
    if (ready && !webhookReady && !active) note.append(en ? ' Webhook is not ready; no automatic activation.' : ' Webhook belum siap; paket belum bisa aktif otomatis.');
    if (ready && !active && !['error','checking'].includes(paymentState)) {
      const pending = paymentState === 'pending';
      const choices = pending ? [orderPlan] : ['basic','premium'];
      for (const plan of choices) {
        const amount = pending ? orderAmount : offers[plan];
        button((pending ? (en ? 'Resume ' : 'Lanjutkan ') : (en ? 'Test ' : 'Uji ')) + name(plan) + ' · ' + money(amount), async event => {
          const b = event.currentTarget, version = generation;
          controls.querySelectorAll('button').forEach(btn => btn.disabled = true);
          try {
            const data = await call('checkout',{plan});
            const url = new URL(data.url);
            if (version !== generation || data.plan !== plan ||
                !['regular','launch'].includes(data.phase) || catalog[plan][data.phase] !== data.amount ||
                data.amount !== amount || (pending && data.phase !== orderPhase) ||
                !['https://pay.sumopod.com','https://pay-sandbox.sumopod.com'].includes(url.origin) ||
                url.username || url.password) throw Error('Invalid sandbox checkout');
            const link = document.createElement('a');
            link.className = 'btn primary';
            link.href = url.href;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = en ? 'Open QRIS test' : 'Buka simulasi QRIS';
            controls.querySelectorAll('button').forEach(btn => { if (btn !== b && btn.dataset.checkout === 'true') btn.remove(); else btn.disabled = false; });
            b.replaceWith(link);
            note.textContent = en ? 'Test in Sumopod Sandbox, then check status here.' : 'Selesaikan simulasi di Sumopod Sandbox, lalu klik Cek status di sini.';
          } catch {
            note.textContent = en ? 'Checkout unavailable. Check status before retrying.' : 'Gagal membuat pembayaran. Cek status sebelum mencoba lagi.';
            controls.querySelectorAll('button').forEach(btn => btn.disabled = false);
          }
        });
        controls.lastElementChild.dataset.checkout = 'true';
      }
    }
    if (active) note.textContent = en ? name(paymentState === 'basic' ? 'basic' : 'premium') + ' active in this fixture session only. Use a separate browser session to test the other plan.' : name(paymentState === 'basic' ? 'basic' : 'premium') + ' aktif di sesi uji ini saja. Gunakan sesi browser terpisah untuk menguji paket lain.';
    if (paymentState === 'error' && orderId) note.textContent = en ? 'Checkout or receipt could not be verified. Check the sandbox dashboard before making another order.' : 'Pesanan atau bukti bayar belum terverifikasi. Periksa dashboard sandbox sebelum membuat pesanan lain.';
    if (paymentState === 'revoked') note.textContent = en ? 'Access revoked. Refunds here are simulated.' : 'Akses dicabut. Refund di sini hanya simulasi.';
    button(en ? 'Check status' : 'Cek status', () => refresh(true));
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
