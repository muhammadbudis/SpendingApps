// Full two-column AI Advisor workspace inspired by modern chat advisors,
// built strictly with Ragad's own design tokens, IndexedDB history per workspace,
// XSS-safe textContent rendering, and server-side Workers AI + D1 coin ledger.
import { lang } from '../core/i18n.js';
import { today } from '../core/format.js';
import { latestMonth, monthStats } from '../core/state.js';
import { currentUser } from '../services/cloud.js';
import * as db from '../core/db.js';
import { esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { buildAiContext, openCoinModal } from '../features/advisor.js';

const THREADS_KEY = 'aiThreads';
const MAX_THREADS = 30;
const MAX_MESSAGES = 40;
const l = (id, en) => (lang === 'en' ? en : id);

function fmtDate(ts) {
  const d = new Date(ts || Date.now());
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return l('Hari ini', 'Today');
  return d.toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', { day: 'numeric', month: 'short' });
}

function displayName() {
  const u = currentUser();
  if (!u) return l('kamu', 'there');
  const raw = u.displayName || (u.email || '').split('@')[0] || '';
  return raw.trim().split(/\s+/)[0] || l('kamu', 'there');
}

function makeThread() {
  return { id: 'chat-' + crypto.randomUUID(), title: l('Chat Baru', 'New Chat'), updatedAt: Date.now(), messages: [] };
}

async function loadThreads() {
  try {
    const raw = await db.getKV(THREADS_KEY);
    if (Array.isArray(raw) && raw.length) return raw.slice(0, MAX_THREADS);
  } catch {}
  return [makeThread()];
}

async function saveThreads(threads) {
  try {
    const clean = threads.slice(0, MAX_THREADS).map((th) => ({
      id: String(th.id),
      title: String(th.title || l('Chat Baru', 'New Chat')).slice(0, 60),
      updatedAt: Number(th.updatedAt) || Date.now(),
      messages: Array.isArray(th.messages)
        ? th.messages.slice(-MAX_MESSAGES).map((m) => ({
            role: m.role === 'user' ? 'user' : 'assistant',
            content: String(m.content || '').slice(0, 2000),
          }))
        : [],
    }));
    await db.setKV(THREADS_KEY, clean);
  } catch {}
}

export async function renderAdvisor(page) {
  const user = currentUser();
  const month = latestMonth();
  const stats = monthStats(month);
  let coins = user ? 5 : 0;
  let threads = await loadThreads();
  let activeId = threads[0].id;
  let sending = false;

  const prompts = lang === 'en'
    ? [
        ['Roast my spending 🔥', 'Roast my spending this month briefly and give 1 practical fix.'],
        ['Can I buy a phone? 📱', 'Can I safely buy a new phone this month based on my budget?'],
        ['Analyze my finances 📊', 'Analyze my monthly finances and highlight the most important next step.'],
      ]
    : [
        ['Roasting pengeluaranku 🔥', 'Roasting pengeluaranku bulan ini dengan santai lalu beri 1 saran praktis.'],
        ['Bisa beli HP baru? 📱', 'Menurut kondisi anggaranku sekarang, aman nggak kalau beli HP baru?'],
        ['Analisa keuanganku 📊', 'Analisa ringkasan keuanganku bulan ini dan apa langkah terbaik berikutnya.'],
      ];

  page.innerHTML = `<section class="adv-shell">
    <header class="adv-top">
      <div class="adv-top-title">
        <h2>${l('AI Advisor', 'AI Advisor')}</h2>
        <p>${l('Teman curhat keuanganmu · 1 koin per pesan', 'Your budgeting companion · 1 coin per message')}</p>
      </div>
      <button type="button" class="adv-coin-btn" id="adv-coin-btn" aria-label="${l('Lihat dan tambah koin AI', 'View and add AI coins')}">
        ${ic('coins')}<span id="adv-coin-num">${user ? '5' : '0'}</span>
      </button>
    </header>

    <div class="adv-grid">
      <aside class="adv-side" aria-label="${l('Riwayat chat', 'Chat history')}">
        <button type="button" class="adv-new-btn" id="adv-new">${ic('plus')}<span>${l('Chat Baru', 'New Chat')}</span></button>
        <div class="adv-threads" id="adv-threads"></div>
      </aside>

      <div class="adv-main">
        <div class="adv-disclaimer">${l('Saran AI hanya untuk tujuan informasi.', 'AI suggestions are for informational purposes only.')}</div>
        <div class="adv-scroll" id="adv-scroll" role="log" aria-live="polite"></div>

        <div class="adv-composer">
          <div class="adv-prompts" role="group" aria-label="${l('Contoh pertanyaan', 'Suggested prompts')}">
            ${prompts.map(([label, q]) => `<button type="button" class="adv-chip" data-q="${esc(q)}">${esc(label)}</button>`).join('')}
          </div>
          <form class="adv-input-bar" id="adv-form" autocomplete="off">
            <label class="sr" for="adv-input">${l('Tanya apa saja tentang keuangan', 'Ask anything about your finances')}</label>
            <input id="adv-input" maxlength="1000" enterkeyhint="send" placeholder="${l('Tanya apa saja tentang keuangan…', 'Ask anything about your finances…')}" ${user ? '' : 'disabled'}>
            <button type="submit" class="adv-send-btn" id="adv-send" aria-label="${l('Kirim pesan', 'Send message')}" ${user ? '' : 'disabled'}>${ic('up')}</button>
          </form>
        </div>
      </div>
    </div>
  </section>`;

  const coinNum = page.querySelector('#adv-coin-num');
  const coinBtn = page.querySelector('#adv-coin-btn');
  const threadsEl = page.querySelector('#adv-threads');
  const scrollEl = page.querySelector('#adv-scroll');
  const form = page.querySelector('#adv-form');
  const input = page.querySelector('#adv-input');
  const sendBtn = page.querySelector('#adv-send');

  const activeThread = () => threads.find((th) => th.id === activeId) || threads[0];

  const updateCoinUI = (n) => {
    if (!Number.isFinite(n)) return;
    coins = n;
    coinNum.textContent = String(n);
    coinBtn.classList.toggle('empty', n <= 0);
  };

  coinBtn.onclick = () => openCoinModal(coins);

  const renderThreads = () => {
    threadsEl.innerHTML = '';
    for (const th of threads) {
      const row = document.createElement('div');
      row.className = 'adv-thread' + (th.id === activeId ? ' active' : '');
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'adv-thread-open';
      const titleEl = document.createElement('b');
      titleEl.textContent = th.title;
      const dateEl = document.createElement('small');
      dateEl.textContent = fmtDate(th.updatedAt);
      openBtn.append(titleEl, dateEl);
      openBtn.onclick = () => {
        activeId = th.id;
        renderThreads();
        renderMessages();
      };
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'adv-thread-del';
      delBtn.setAttribute('aria-label', l('Hapus chat', 'Delete chat'));
      delBtn.innerHTML = ic('trash');
      delBtn.onclick = async () => {
        threads = threads.filter((x) => x.id !== th.id);
        if (!threads.length) threads = [makeThread()];
        if (activeId === th.id) activeId = threads[0].id;
        await saveThreads(threads);
        renderThreads();
        renderMessages();
      };
      row.append(openBtn, delBtn);
      threadsEl.append(row);
    }
  };

  const makeBubble = (role, text, extraClass = '') => {
    const wrap = document.createElement('div');
    wrap.className = `adv-msg ${role}${extraClass ? ' ' + extraClass : ''}`;
    if (role === 'assistant') {
      const av = document.createElement('span');
      av.className = 'adv-bot-av';
      av.innerHTML = ic('bot');
      wrap.append(av);
    }
    const bub = document.createElement('div');
    bub.className = 'adv-bub';
    bub.textContent = text;
    wrap.append(bub);
    return { wrap, bub };
  };

  const renderMessages = () => {
    scrollEl.innerHTML = '';
    const greet = makeBubble(
      'assistant',
      l(
        `Halo ${displayName()}! Aku AI Advisor Ragad. Ada yang bisa dibantu soal uang hari ini?`,
        `Hi ${displayName()}! I'm your Ragad AI Advisor. How can I help with your finances today?`,
      ),
    );
    scrollEl.append(greet.wrap);

    const th = activeThread();
    if (!th.messages.length) {
      const tip = document.createElement('div');
      tip.className = 'adv-tip';
      tip.innerHTML = `<div class="adv-tip-head">${ic('bulb')}<b>${l('Pro tip', 'Pro tip')}</b></div>
        <p>${l(
          'Tulis semua pertanyaan atau rencana belanja sekaligus dalam satu pesan supaya tetap hemat 1 koin. Contoh: <strong>kopi 25rb, makan 40rb, bensin 50rb — masih aman?</strong>',
          'Combine multiple expenses or questions in one message so you only use 1 coin. Example: <strong>coffee 25k, lunch 40k, gas 50k — still safe?</strong>',
        )}</p>
        <hr>
        <p>${l(
          'AI Advisor membahas data keuanganmu. Soal tampilan atau fitur aplikasi, buka Bantuan Ragad. Gratis, tanpa koin.',
          'AI Advisor discusses your financial figures. For app help or features, visit Ragad Support. Free, no coins needed.',
        )}</p>
        <a class="adv-support-btn" href="privasi.html#bantuan">${ic('headphones')}<span>${l('Tanya Bantuan Ragad', 'Open Ragad Support')}</span></a>`;
      scrollEl.append(tip);

      if (!user) {
        const gate = document.createElement('div');
        gate.className = 'adv-gate';
        gate.innerHTML = `<p>${l(
          'Masuk dengan Google untuk mengklaim <strong>5 koin gratis</strong> dan mulai chat tanpa kode API.',
          'Sign in with Google to claim <strong>5 free coins</strong> and start chatting without any API key.',
        )}</p><a class="btn primary" href="index.html?start=login">${l('Masuk & klaim 5 koin gratis', 'Sign in & claim 5 free coins')}</a>`;
        scrollEl.append(gate);
      }
    }

    for (const m of th.messages) {
      scrollEl.append(makeBubble(m.role, m.content).wrap);
    }
    scrollEl.scrollTop = scrollEl.scrollHeight;
  };

  renderThreads();
  renderMessages();

  page.querySelector('#adv-new').onclick = async () => {
    const existingEmpty = threads.find((th) => !th.messages.length);
    if (existingEmpty) {
      activeId = existingEmpty.id;
    } else {
      const fresh = makeThread();
      threads.unshift(fresh);
      activeId = fresh.id;
      await saveThreads(threads);
    }
    renderThreads();
    renderMessages();
    input?.focus({ preventScroll: true });
  };

  page.querySelectorAll('.adv-chip').forEach((chip) => {
    chip.onclick = () => {
      if (!user) { location.href = 'index.html?start=login'; return; }
      input.value = chip.dataset.q || '';
      input.focus({ preventScroll: true });
    };
  });

  if (user) {
    // Load live coin balance quietly from server.
    void (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/ai/balance', {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Number.isFinite(data?.coins)) updateCoinUI(data.coins);
      } catch {}
    })();
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!user || sending) return;
    const message = input.value.trim();
    if (!message) return;

    const th = activeThread();
    const priorHistory = th.messages.slice(-6).map((m) => ({ role: m.role, content: m.content }));
    th.messages.push({ role: 'user', content: message });
    if (th.messages.length === 1) th.title = message.slice(0, 34) + (message.length > 34 ? '…' : '');
    th.updatedAt = Date.now();
    // Move active thread to top.
    threads = [th, ...threads.filter((x) => x.id !== th.id)];
    input.value = '';
    sending = sendBtn.disabled = true;
    await saveThreads(threads);
    renderThreads();
    renderMessages();

    const wait = makeBubble('assistant', l('Menyiapkan jawaban…', 'Thinking…'), 'pending');
    scrollEl.append(wait.wrap);
    scrollEl.scrollTop = scrollEl.scrollHeight;

    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          message,
          lang,
          context: buildAiContext(month, stats),
          history: priorHistory,
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(30000),
      });
      const data = await res.json().catch(() => ({}));
      if (Number.isFinite(data?.coins)) updateCoinUI(data.coins);

      if (res.status === 402) {
        wait.bub.textContent = l(
          'Koin AI kamu sudah habis. Klik saldo koin di pojok kanan atas untuk melihat paket top-up.',
          'You are out of AI coins. Click the coin badge at the top right to view top-up packs.',
        );
        wait.wrap.classList.remove('pending');
        openCoinModal(0);
        return;
      }
      if (!res.ok || !data?.reply) {
        const msg = res.status === 429
          ? l('Kuota harian beta sedang penuh. Silakan coba lagi besok.', 'Daily beta quota is full right now. Try again tomorrow.')
          : l('Jawaban belum tersedia. Koin tidak terpotong bila gagal — silakan coba lagi.', 'Reply unavailable. Failed calls are refunded automatically — please retry.');
        wait.bub.textContent = msg;
        wait.wrap.classList.remove('pending');
        return;
      }

      th.messages.push({ role: 'assistant', content: data.reply });
      th.updatedAt = Date.now();
      await saveThreads(threads);
      wait.bub.textContent = data.reply;
      wait.wrap.classList.remove('pending');
    } catch {
      wait.bub.textContent = l('Koneksi ke AI Advisor terganggu. Coba lagi sebentar.', 'Connection failed. Please try again shortly.');
      wait.wrap.classList.remove('pending');
    } finally {
      sending = sendBtn.disabled = false;
      scrollEl.scrollTop = scrollEl.scrollHeight;
    }
  };
}
