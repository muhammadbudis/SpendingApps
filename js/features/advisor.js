// Built-in Ragad AI Chat powered by server-side Cloudflare Workers AI + D1 coin ledger.
// Zero browser API keys. Chat bubbles use textContent exclusively (XSS-safe).
import { lang } from '../core/i18n.js';
import { demo } from '../config/demo.js';
import { requiredPlan } from '../config/edition.js';
import { monthName, today } from '../core/format.js';
import { currentUser } from '../services/cloud.js';
import { state } from '../core/state.js';
import { groupRows } from './budget-model.js';
import { dailyPlan, normalizePayday } from './daily.js';
import { COIN_PACKS } from '../config/catalog.js';
import { ic } from '../ui/icons.js';
import { esc } from '../core/utils.js';

const l = (id, en) => (lang === 'en' ? en : id);

export function openCoinModal(coins = 0) {
  if (demo || requiredPlan('advisor',state.startedFree)) return;
  const prev = document.querySelector('.coin-modal');
  if (prev) prev.remove();
  const dialog = document.createElement('dialog');
  dialog.className = 'coin-modal';
  dialog.setAttribute('aria-labelledby', 'coin-modal-title');
  const selectedDefault = COIN_PACKS.find((p) => p.popular)?.id || COIN_PACKS[0].id;
  const rp = (n) => 'Rp' + n.toLocaleString(lang==='en'?'en-US':'id-ID');

  dialog.innerHTML = `<div class="coin-modal-in">
    <div class="coin-modal-head">
      <div class="coin-modal-title">${ic('coins')}<div><h2 id="coin-modal-title">${l('Isi Koin Ragad', 'Top up Ragad Coins')}</h2><small>${Number.isFinite(coins) ? l(`Saldo saat ini: ${coins} koin`, `Current balance: ${coins} coins`) : l('Saldo belum tersedia','Balance not available yet')}</small></div></div>
      <button type="button" class="icon-btn flat" data-close aria-label="${l('Tutup', 'Close')}">${ic('close')}</button>
    </div>
    <p class="coin-modal-desc">${l(
      '1 koin dipakai untuk 1 pesan. Akun yang memenuhi syarat mendapat 5 koin awal sekali per akun; pembelian Premium tidak memberikan bonus koin tambahan. Harga di bawah masih rencana.',
      'One coin covers one message. Eligible accounts receive 5 starter coins once per account; a Premium purchase grants no additional coins. The prices below are planned.',
    )}</p>
    <div class="coin-pack-grid" role="radiogroup" aria-label="${l('Pilih paket koin', 'Choose a coin pack')}">
      ${COIN_PACKS.map((p) => {
        const active = p.id === selectedDefault;
        const unit = Math.round(p.price / p.coins);
        return `<button type="button" class="coin-tile${active ? ' active' : ''}" role="radio" aria-checked="${active}" data-pack="${esc(p.id)}">
          ${p.popular ? `<span class="coin-badge">${l('Pilihan Favorit', 'Best Value')}</span>` : ''}
          <b>${esc(p.name)}</b>
          <span class="coin-qty">${l(`${p.coins} koin`, `${p.coins} coins`)}</span>
          <strong>${rp(p.price)}</strong>
          <small>${rp(unit)} / ${l('koin', 'coin')}</small>
        </button>`;
      }).join('')}
    </div>
    <button type="button" class="coin-buy-btn" id="coin-buy-cta">${l('Daftar kabar saat top-up dibuka', 'Notify me when top-up opens')}</button>
    <p class="coin-modal-note">${l('Rencana harga isi ulang. Pembelian dan pembayaran belum dibuka.', 'Planned top-up prices. Purchases and payments are not open yet.')}</p>
  </div>`;

  document.body.append(dialog);
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.querySelector('[data-close]').onclick = close;
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });
  dialog.addEventListener('close', () => dialog.remove());
  dialog.querySelectorAll('.coin-tile').forEach((btn) => {
    btn.onclick = () => {
      dialog.querySelectorAll('.coin-tile').forEach((el) => {
        const on = el === btn;
        el.classList.toggle('active', on);
        el.setAttribute('aria-checked', String(on));
      });
    };
  });
  dialog.querySelector('#coin-buy-cta').onclick = () => {
    close();
    location.href = './paket.html#waitlist';
  };
  dialog.showModal();
}

export function buildAiContext(month, stats) {
  return summaryContext(month, stats);
}

function summaryContext(month, stats) {
  const payday = normalizePayday(state.settings.payday);
  const groups = groupRows(month);
  const plan = dailyPlan(groups, month, today(), 0, payday);
  return {
    income: Math.round(stats?.income || 0),
    expense: Math.round(stats?.expense || 0),
    ...(plan ? { remaining: plan.left, dailyGuide: plan.daily, daysLeft: plan.days } : {}),
    ...(payday ? { payday } : {}),
  };
}

export function advisorCard(month) {
  const prompts = lang === 'en'
    ? ['Review this month', 'Ways to save this week', 'Safe to spend Rp100k?']
    : ['Evaluasi bulan ini', 'Cara hemat minggu ini', 'Aman belanja Rp100rb?'];

  return `<details class="card home-advisor">
    <summary>
      <span>${l('Asisten AI Ragad', 'Ragad AI Assistant')}</span>
      <span class="ai-coin-pill" id="ai-coins">${l('Saldo koin', 'Coin balance')}</span>
    </summary>
    <p class="muted small">${l(
      `Tanya soal anggaran ${monthName(month)} langsung tanpa kode API. Akun yang memenuhi syarat mendapat 5 koin awal sekali per akun (1 pesan = 1 koin). Isi ulang belum dibuka.`,
      `Ask about your ${monthName(month)} budget without any API key. Eligible accounts receive 5 starter coins once per account (1 message = 1 coin). Top-ups are not open yet.`,
    )}</p>
    <div class="ai-chat-log" id="ai-chat-log" role="log" aria-live="polite"></div>
    <div class="ai-prompts" role="group" aria-label="${l('Pertanyaan cepat', 'Quick questions')}">
      ${prompts.map((p) => `<button type="button" class="plan-chip ai-prompt" data-q="${esc(p)}">${esc(p)}</button>`).join('')}
    </div>
    <form class="ai-chat-form" autocomplete="off">
      <label class="sr" for="ai-chat-input">${l('Tulis pertanyaan', 'Write a question')}</label>
      <input id="ai-chat-input" class="input" maxlength="1000" enterkeyhint="send" placeholder="${l('Mis. gimana biar nggak boros minggu ini?', 'e.g. how can I stay on track this week?')}" required>
      <button type="submit" class="btn primary" id="ai-chat-send">${l('Kirim', 'Send')}</button>
    </form>
    <div class="ai-chat-foot">
      <small class="muted">${l('Hanya ringkasan angka yang dikirim — bukan nama rekening atau riwayat penuh. Bukan nasihat investasi/fatwa.', 'Only summary figures are sent — never account names or full history. Not financial or legal advice.')}</small>
      <a class="link small" id="ai-topup-link" href="./paket.html#waitlist" hidden>${l('Koin habis? Daftar kabar top-up →', 'Out of coins? Join top-up waitlist →')}</a>
    </div>
  </details>`;
}

export function bindAdvisor(page, stats, month = today().slice(0, 7)) {
  if(demo || requiredPlan('advisor',state.startedFree)) return;
  const root = page.querySelector('.home-advisor');
  if (!root) return;
  const log = root.querySelector('#ai-chat-log');
  const form = root.querySelector('.ai-chat-form');
  const input = root.querySelector('#ai-chat-input');
  const sendBtn = root.querySelector('#ai-chat-send');
  const coinEl = root.querySelector('#ai-coins');
  const topupLink = root.querySelector('#ai-topup-link');

  const addBubble = (role, text) => {
    const b = document.createElement('div');
    b.className = `ai-bubble ${role}`;
    b.textContent = text;
    log.append(b);
    log.scrollTop = log.scrollHeight;
    return b;
  };

  const setCoins = (coins) => {
    if (!coinEl || !Number.isFinite(coins)) return;
    coinEl.textContent = l(`${coins} koin`, `${coins} coins`);
    coinEl.classList.toggle('empty', coins <= 0);
    if (topupLink) topupLink.hidden = coins > 0;
  };

  const user = currentUser();
  if (!user) {
    addBubble('bot', l(
      'Masuk dengan Google untuk memeriksa saldo koin dan akses AI Ragad.',
      'Sign in with Google to check your coin balance and Ragad AI access.',
    ));
    input.disabled = true;
    sendBtn.disabled = true;
    if (topupLink) {
      topupLink.hidden = false;
      topupLink.href = 'index.html?start=login';
      topupLink.textContent = l('Masuk dengan Google →', 'Sign in with Google →');
    }
    return;
  }

  // Fetch current coin balance once the user opens the panel (or immediately if already open).
  let balanceLoaded = false;
  const loadBalance = async () => {
    if (balanceLoaded || requiredPlan('advisor',state.startedFree) || currentUser()?.uid!==user.uid) return;
    balanceLoaded = true;
    try {
      const token = await user.getIdToken();
      if (requiredPlan('advisor',state.startedFree) || currentUser()?.uid!==user.uid) throw Error('Access changed');
      const res = await fetch('/api/ai/balance', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Number.isFinite(data?.coins)) setCoins(data.coins);
      if (data?.coins === 0 && topupLink) topupLink.hidden = false;
    } catch {
      // Gateway may not be deployed yet; keep graceful state until user sends.
    }
  };
  if (root.open) void loadBalance();
  root.addEventListener('toggle', () => { if (root.open) void loadBalance(); });

  root.querySelectorAll('.ai-prompt').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (input.disabled) return;
      input.value = chip.dataset.q || '';
      input.focus({ preventScroll: true });
    });
  });

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (sendBtn.disabled || requiredPlan('advisor',state.startedFree) || currentUser()?.uid!==user.uid) return;
    const message = input.value.trim();
    if (!message) return;

    addBubble('user', message);
    input.value = '';
    sendBtn.disabled = true;
    const wait = addBubble('bot pending', l('Menyiapkan jawaban…', 'Thinking…'));

    try {
      const token = await user.getIdToken();
      if (requiredPlan('advisor',state.startedFree) || currentUser()?.uid!==user.uid) throw Error('Access changed');
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message,
          lang,
          context: summaryContext(month, stats),
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(30000),
      });
      const data = await res.json().catch(() => ({}));
      if (Number.isFinite(data?.coins)) setCoins(data.coins);

      if (res.status === 402) {
        wait.textContent = l(
          'Koin AI kamu sudah habis. Pembelian top-up koin akan segera dibuka — daftar di halaman paket untuk kabar pertama.',
          'You are out of AI coins. Coin top-ups open soon — join the waitlist on the plans page.',
        );
        if (topupLink) topupLink.hidden = false;
        return;
      }
      if (res.status === 429) {
        wait.textContent = l(
          'Kuota harian beta sedang penuh. Silakan coba lagi besok.',
          'Daily beta quota is full right now. Please try again tomorrow.',
        );
        return;
      }
      if (res.status === 404 || res.status === 503) {
        wait.textContent = l(
          'Server AI Ragad sedang disiapkan. Tidak perlu kode API — coba lagi setelah diaktifkan.',
          'The Ragad AI server is being set up. No API key needed — please try again once enabled.',
        );
        return;
      }
      if (!res.ok || !data?.reply) {
        wait.textContent = l(
          'Jawaban belum tersedia. Koin tidak terpotong jika gagal. Coba lagi sebentar.',
          'Could not get a reply. Failed requests are refunded automatically. Please retry shortly.',
        );
        return;
      }
      wait.classList.remove('pending');
      wait.textContent = data.reply;
    } catch {
      wait.textContent = l(
        'Koneksi ke Asisten AI terganggu. Coba lagi sebentar.',
        'Connection to AI Assistant failed. Please try again shortly.',
      );
    } finally {
      sendBtn.disabled = false;
    }
  };
}
