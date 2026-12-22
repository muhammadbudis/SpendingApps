// Packaging selects the edition. Legacy preserves the rights of this web build.
export const plans = {
  free: { price: 0, charity: false, advisor: false, automation: false },
  basic: { price: 39000, charity: false, advisor: false, automation: false },
  premium: { price: 59000, charity: true, advisor: true, automation: true },
  legacy: { charity: true, advisor: false, automation: false },
};

const edition = plans.legacy;
export const hasCharityTools = edition.charity;
export let hasAdvisor = edition.advisor;
export let hasAutomation = edition.automation;

// Sandbox is opt-in on a dedicated test deployment. Never trust a URL payment status.
export const sandbox =
  typeof document !== 'undefined' &&
  document.querySelector('meta[name="ragad-billing"]')?.content === 'sandbox';
export let paymentState = 'free';
let generation = 0;
let activeUser;
let repaint = () => {};

function apply(state) {
  paymentState = state;
  hasAutomation = edition.automation || state === 'paid';
  hasAdvisor = edition.advisor || state === 'paid';
}

async function call(action) {
  const user = activeUser,
    version = generation;
  if (!sandbox || !user) throw Error('Signed out');
  const token = await user.getIdToken();
  const result = await fetch('/api/ragad/' + action, {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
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
    const { state } = await call(check ? 'refresh' : 'status');
    if (version !== generation) return;
    apply(['paid', 'pending', 'closed', 'revoked', 'free'].includes(state) ? state : 'error');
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
  if (sandbox && user) {
    apply('checking');
    void refresh(true);
  }
}

export function premiumLink() {
  return sandbox ? '#settings' : './landing.html#premium';
}

export function mountPlan(page, lang) {
  const en = lang === 'en';
  const card = document.createElement('section');
  card.className = 'card plan-account';
  const paid = paymentState === 'paid';
  const status = {
    free: en ? 'Free' : 'Gratis',
    checking: en ? 'Checking…' : 'Memeriksa…',
    paid: 'Premium',
    pending: en ? 'Payment pending' : 'Menunggu pembayaran',
    error: en ? 'Unable to verify' : 'Status belum terverifikasi',
    closed: en ? 'Expired' : 'Kedaluwarsa',
    revoked: en ? 'Inactive' : 'Tidak aktif',
  }[paymentState];
  const intro = en
    ? 'Recurring bills and AI tips with your own paid API key.'
    : 'Otomasi tagihan dan saran AI dengan kunci API pribadi berbiaya terpisah.';
  card.innerHTML = `<div><small>RAGAD ${sandbox ? '· SANDBOX' : ''}</small>
    <h2>${status}</h2><p>${paid ? '' : 'Premium · '}${intro}</p></div><div class="plan-actions"></div>`;
  const controls = card.querySelector('.plan-actions');
  const button = (text, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn soft';
    b.textContent = text;
    b.onclick = onClick;
    controls.append(b);
  };
  if (!sandbox) {
    controls.innerHTML = `<a class="btn soft" href="${premiumLink()}">${en ? 'Preview Premium' : 'Pratinjau Premium'}</a>`;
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
