// AI Ragad — Ragad's original single-column budgeting companion workspace.
// Unique live budget context strip (daily guide, remaining budget, cycle days),
// 2x2 action-card welcome screen, collapsible archive drawer, 2x2 coin top-up modal,
// and strict XSS-safe rendering backed by Cloudflare Workers AI + D1 coin ledger.
import { lang } from '../core/i18n.js';
import { requiredPlan } from '../config/edition.js';
import { planPageLink } from '../config/catalog.js';
import { demo } from '../config/demo.js';
import { money, today, monthName } from '../core/format.js';
import { latestMonth, monthStats, state } from '../core/state.js';
import { currentUser } from '../services/cloud.js';
import * as db from '../core/db.js';
import { esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { groupRows } from '../features/budget-model.js';
import { dailyPlan, normalizePayday } from '../features/daily.js';
import { buildAiContext, openCoinModal } from '../features/advisor.js';

const THREADS_KEY = 'aiThreads';
const MAX_THREADS = 30;
const MAX_MESSAGES = 40;
const l = (id, en) => (lang === 'en' ? en : id);

function fmtDate(ts) {
  const d = new Date(ts || Date.now());
  if (d.toDateString() === new Date().toDateString()) return l('Hari ini', 'Today');
  return d.toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', { day: 'numeric', month: 'short' });
}

// Skip single-letter prefixes such as "M" in "M Budi S" -> "Budi".
function firstName() {
  const u = currentUser();
  if (!u) return '';
  const raw = u.displayName || (u.email || '').split('@')[0] || '';
  const parts = raw.trim().split(/\s+/).filter(Boolean);
  return parts.find((p) => p.length > 1) || parts[0] || '';
}

function makeThread() {
  return { id: 'ta-' + crypto.randomUUID(), title: l('Diskusi baru', 'New topic'), updatedAt: Date.now(), messages: [] };
}

async function loadThreads() {
  try {
    if(demo)return [makeThread()];
    const raw = await db.getKV(THREADS_KEY);
    if (Array.isArray(raw) && raw.length) return raw.slice(0, MAX_THREADS);
  } catch {}
  return [makeThread()];
}

async function saveThreads(threads) {
  if(demo)return;
  try {
    const clean = threads.slice(0, MAX_THREADS).map((th) => ({
      id: String(th.id),
      title: String(th.title || l('Diskusi baru', 'New topic')).slice(0, 60),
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
  if (!demo && requiredPlan('advisor',state.startedFree)) return;
  const user = demo ? null : currentUser();
  const month = latestMonth();
  const stats = monthStats(month);
  const payday = normalizePayday(state.settings.payday);
  const plan = dailyPlan(groupRows(month), month, today(), 0, payday);
  const name = demo ? '' : firstName();
  let coins = null;
  let threads = demo ? [makeThread()] : await loadThreads();
  let activeId = threads[0].id;
  let sending = false;

  const cards = lang === 'en'
    ? [
        ['target', 'Check a planned spend', 'Ask if buying a specific item fits today’s allowance', 'Based on my budget summary, is it safe to spend Rp100,000 today? What happens to my daily guide?'],
        ['chart', 'Monthly check-up', 'See income vs spending and where to tighten gently', 'Give me a concise check-up of this month’s income, spending, and daily pace.'],
        ['clock', payday ? 'Stretch until payday' : 'Stretch until month end', 'Practical small steps to keep daily spending comfortable', 'Give 3 practical ways to stretch my remaining budget until the end of this cycle.'],
        ['gift', 'Split surplus & giving', 'Balance savings goals and voluntary charity calmly', 'If I have money left this month, how should I calmly split it between savings and voluntary giving?'],
        ['flag', 'Prepare future expenses', 'Plan school, vehicle and holiday expenses', 'Help me plan separate savings goals for school, vehicle tax and servicing, and holiday travel. Ask what amounts and dates are missing before suggesting anything.'],
        ['target', 'Plan debt & emergency savings', 'Explore repayment priorities without new debt', 'Help me review recorded debt, essential bills and emergency savings. Ask for any missing information; do not assume balances or repayment rates.'],
      ]
    : [
        ['target', 'Sebelum checkout', 'Timbang kebutuhanmu dan dampaknya ke sisa anggaran.', 'Berdasarkan ringkasan anggaranku, aman nggak kalau belanja Rp100.000 hari ini? Bagaimana pengaruhnya ke patokan harian?'],
        ['chart', 'Baca arah keuanganmu', 'Pahami pemasukan, pengeluaran, dan ritme belanja.', 'Tolong evaluasi singkat pemasukan, pengeluaran, dan ritme belanjaku bulan ini.'],
        ['clock', payday ? 'Jaga bekal sampai gajian' : 'Jaga bekal sampai akhir bulan', 'Cari penyesuaian kecil yang bisa kamu jalani.', 'Beri 3 langkah praktis supaya sisa anggaranku cukup nyaman sampai akhir siklus.'],
        ['gift', 'Sisihkan untuk yang berarti', 'Beri ruang untuk tabungan dan rencana berbagi.', 'Kalau bulan ini ada sisa, bagaimana pembagian sederhana yang bijak antara tabungan dan sedekah sukarela?'],
        ['flag', 'Siapkan biaya masa depan', 'Rencanakan sekolah, kendaraan dan mudik.', 'Bantu aku merencanakan target tabungan terpisah untuk sekolah, pajak dan servis kendaraan, serta mudik. Tanyakan dulu nominal dan tanggal yang belum tersedia.'],
        ['target', 'Atur utang & dana darurat', 'Tinjau prioritas cicilan tanpa utang baru.', 'Bantu aku meninjau utang tercatat, tagihan pokok dan dana darurat. Tanyakan informasi yang belum ada; jangan mengasumsikan saldo atau nominal cicilan.'],
      ];

  const source = new URLSearchParams(location.hash.split('?')[1] || '').get('from');
  const contextTitle = source==='reports' ? l('Dari Laporan: tinjau periode yang tersedia di AI','From Reports: review the period available to AI') : l('Data yang digunakan AI','Data used by AI');
  const cycleLabel = payday
    ? l(`siklus tgl ${payday}`, `payday ${payday}`)
    : l('akhir bulan', 'month end');

  page.innerHTML = `<section class="ta-wrap">
    <div class="ta-price-guide"><span class="ta-price-icon" aria-hidden="true">${ic('coins')}</span><div><b>${demo?l('Versi aktif: 1 koin per pesan','Live version: 1 coin per message'):l('Biaya: 1 koin per pesan','Cost: 1 coin per message')}</b><small>${demo?l('Demo hanya contoh. Tidak ada pesan dikirim atau koin digunakan.','Demo is illustrative only. No messages are sent or coins used.'):l('Memilih saran hanya menyiapkan pertanyaan. Biaya berlaku saat kamu mengirim pesan.','Choosing a suggestion only prepares a question. The cost applies when you send a message.')}</small></div></div>
    <div class="ta-source-context"><div><small>${contextTitle}</small><b>${esc(monthName(month))}</b><span>${demo?l('Data contoh','Sample data'):l('Ringkasan pemasukan, pengeluaran & anggaran yang tercatat','Recorded income, expenses & budget summary')}</span></div><a href="#reports">${l('Laporan','Reports')} ${ic('right')}</a></div>
    <div class="ta-context" aria-label="${l('Konteks anggaran', 'Budget context')}">
      ${plan ? `<div class="ta-metrics">
        <div class="ta-metric"><small>${l('Sisa anggaran', 'Budget left')}</small><b>${money(plan.left)}</b></div>
        <div class="ta-metric"><small>${l('Acuan belanja harian', 'Daily spending guide')}</small><b>${money(plan.daily)}</b></div>
        <div class="ta-metric"><small>${l('Sisa periode', 'Time remaining')}</small><b>${plan.days} ${l('hari', 'days')}</b><span>${cycleLabel}</span></div>
      </div>` : `<div class="ta-budget-empty">
        <span class="ta-budget-icon" aria-hidden="true">${ic('target')}</span>
        <div><b>${l('Ringkasan anggaran belum tersedia', 'Budget summary unavailable')}</b><p>${l('Atur anggaran bulan ini untuk melihat sisa dana dan acuan belanja harian.', 'Set this month’s budget to see your remaining funds and daily spending guide.')}</p><a href="#budgets">${l('Atur anggaran', 'Set up budget')} →</a></div>
      </div>`}
      <div class="ta-actions">
        <button type="button" class="ta-tool-btn" id="ta-archive-btn" aria-expanded="false" aria-controls="ta-archive">
          ${ic('clock')}<span>${l('Arsip', 'History')}</span>
        </button>
        <button type="button" class="ta-coin-btn" id="ta-coin-btn" aria-label="${l('Buka saldo dan isi koin', 'Open coin balance and top up')}" aria-describedby="ta-coin-status">
          ${ic('coins')}<span id="ta-coin-num" aria-live="polite">&mdash;</span><small>${l('koin', 'coins')}</small><span id="ta-coin-status" class="sr">${demo?l('Contoh, bukan saldo akun','Illustration, not account balance'):user?l('Saldo belum tersedia','Balance unavailable'):l('Masuk untuk mengetahui saldo','Sign in to view balance')}</span>
        </button>
      </div>
    </div>

    <div class="ta-archive" id="ta-archive" hidden>
      <div class="ta-archive-head">
        <b>${l('Catatan percakapan di perangkat ini', 'Local discussion history')}</b>
        <button type="button" class="ta-new-link" id="ta-new">${ic('plus')}<span>${l('Mulai topik baru', 'New topic')}</span></button>
      </div>
      <div class="ta-thread-list" id="ta-threads"></div>
    </div>

    <div class="ta-canvas">
      <div class="ta-feed" id="ta-feed" role="log" aria-live="polite"></div>

      <form class="ta-composer" id="ta-form" autocomplete="off">
        <label class="sr" for="ta-input">${l('Tulis pertanyaan anggaranmu', 'Ask your budgeting question')}</label>
        <textarea id="ta-input" rows="2" maxlength="1000" enterkeyhint="send" placeholder="${l('Ceritakan rencana belanja atau pertanyaan anggaranmu…', 'Describe a purchase plan or budgeting question…')}" ${user ? '' : 'disabled'}></textarea>
        <div class="ta-composer-bar">
          <span class="ta-cost">${ic('lock')}<span>${demo?l('Demo tanpa pesan atau koin','Demo without messages or coins'):l('1 koin / pesan · Pesan dan ringkasan anggaran diproses AI', '1 coin / message · AI processes your messages and budget summary')}</span></span>
          <button type="submit" class="ta-send-btn" id="ta-send" ${user ? '' : 'disabled'}>${demo?l('Kirim (demo)', 'Send (demo)'):l('Kirim · 1 koin', 'Send · 1 coin')}</button>
        </div>
      </form>
    </div>

    <footer class="ta-foot">
      <span>${l('Saran AI bisa keliru. Pertimbangkan kembali sebelum mengambil keputusan.', 'AI can make mistakes. Review suggestions before making a decision.')}</span>
      <a href="privasi.html#bantuan">${l('Panduan & bantuan gratis →', 'Free help & guides →')}</a>
    </footer>
  </section>`;

  const coinBtn = page.querySelector('#ta-coin-btn');
  const coinNum = page.querySelector('#ta-coin-num');
  const coinStatus = page.querySelector('#ta-coin-status');
  const archiveBtn = page.querySelector('#ta-archive-btn');
  const archiveEl = page.querySelector('#ta-archive');
  const threadsEl = page.querySelector('#ta-threads');
  const feedEl = page.querySelector('#ta-feed');
  const form = page.querySelector('#ta-form');
  const input = page.querySelector('#ta-input');
  const sendBtn = page.querySelector('#ta-send');

  const activeThread = () => threads.find((th) => th.id === activeId) || threads[0];

  const updateCoins = (n) => {
    if (!Number.isFinite(n)) return;
    coins = n;
    coinNum.textContent = String(n);
    coinStatus.textContent=l('Saldo akun','Account balance');
    coinBtn.classList.toggle('empty', n <= 0);
  };

  if(demo){coinBtn.disabled=true;archiveBtn.disabled=true;}
  else coinBtn.onclick = () => openCoinModal(coins);
  archiveBtn.onclick = () => {
    const open = archiveEl.hidden;
    archiveEl.hidden = !open;
    archiveBtn.setAttribute('aria-expanded', String(open));
  };

  const renderThreads = () => {
    threadsEl.innerHTML = '';
    for (const th of threads) {
      const item = document.createElement('div');
      item.className = 'ta-thread' + (th.id === activeId ? ' active' : '');
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'ta-thread-open';
      const titleEl = document.createElement('b');
      titleEl.textContent = th.title;
      const dateEl = document.createElement('small');
      dateEl.textContent = fmtDate(th.updatedAt);
      openBtn.append(titleEl, dateEl);
      openBtn.onclick = () => {
        activeId = th.id;
        archiveEl.hidden = true;
        archiveBtn.setAttribute('aria-expanded', 'false');
        renderThreads();
        renderFeed();
      };
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ta-thread-del';
      delBtn.setAttribute('aria-label', l('Hapus diskusi', 'Delete topic'));
      delBtn.innerHTML = ic('trash');
      delBtn.onclick = async () => {
        threads = threads.filter((x) => x.id !== th.id);
        if (!threads.length) threads = [makeThread()];
        if (activeId === th.id) activeId = threads[0].id;
        await saveThreads(threads);
        renderThreads();
        renderFeed();
      };
      item.append(openBtn, delBtn);
      threadsEl.append(item);
    }
  };

  const makeEntry = (role, text, pending = false) => {
    const row = document.createElement('div');
    row.className = `ta-entry ${role}${pending ? ' pending' : ''}`;
    const tag = document.createElement('span');
    tag.className = 'ta-entry-who';
    tag.textContent = role === 'user' ? l('Kamu', 'You') : l('AI Ragad', 'AI Ragad');
    const body = document.createElement('div');
    body.className = 'ta-entry-body';
    body.textContent = text;
    row.append(tag, body);
    return { row, body };
  };

  const renderFeed = () => {
    feedEl.innerHTML = '';
    const th = activeThread();

    if (!th.messages.length) {
      const hero = document.createElement('div');
      hero.className = 'ta-welcome';
      hero.innerHTML = `<img class="ta-crest" src="assets/icons/icon-192.png" alt="Ragad">
        <h2>${name ? l(`Halo ${esc(name)}, apa yang ingin dihitung hari ini?`, `Hi ${esc(name)}, what shall we check today?`) : l('Apa yang ingin kamu hitung hari ini?', 'What would you like to check today?')}</h2>
        <p>${l('Dari angka menjadi langkah kecil. Mari susun rencana yang masuk akal untuk uangmu, mulai dari kebutuhan hari ini.', 'Turn your numbers into small next steps. Let’s make a realistic plan for your money, starting with today.')}</p>
        <div class="ta-cards">
          ${(source==='reports'?[cards[1],cards[0],...cards.slice(2)]:cards).map(([icon, title, desc, prompt]) => `<button type="button" class="ta-card" data-q="${esc(prompt)}">
            <span class="ta-card-ic">${ic(icon)}</span>
            <b>${esc(title)}</b>
            <small>${esc(desc)}</small>
          </button>`).join('')}
        </div>
        <section class="journey-practice journey-compact"><h3>${l('Lanjutkan di rencana keluarga','Continue in your household plan')}</h3><p>${l('Pertanyaan hanya draf; saran tidak mengubah anggaran atau mencatat transaksi.','Questions are drafts; suggestions do not change budgets or record transactions.')}</p><div class="journey-examples"><a href="#budgets">${ic('wallet')}${l('Atur gaji','Plan income')}</a><a href="#goals">${ic('flag')}${l('Target tabungan','Savings goals')}</a><a href="#zakat">${ic('gift')}${l('Cek zakat','Review zakat')}</a></div></section>
        ${demo ? `<a class="btn primary ta-login-cta" href="${planPageLink('premium')}">${l('Lihat paket Premium','See Premium plans')}</a>` : user ? '' : `<a class="btn primary ta-login-cta" href="index.html?start=login">${l('Masuk dengan Google untuk koin awal','Sign in with Google for starter coins')}</a>`}`;
      hero.querySelectorAll('.ta-card').forEach((card) => {
        card.onclick = () => {
          if(demo){
            const topic=cards.findIndex(c=>c[3]===card.dataset.q);
            const guide=[
              l('Periksa apakah belanja contoh Rp100.000 masih sesuai sisa anggaran dan patokan harian; sisihkan dulu tagihan.','Check whether the sample Rp100,000 purchase fits the budget and daily guide; reserve bills first.'),
              l('Bandingkan pemasukan dan pengeluaran pada kartu laporan. Tinjau kategori dengan pengeluaran terbesar.','Compare income and spending in the report cards. Review the largest spending category.'),
              l('Tiga langkah: sisihkan tagihan, lihat patokan belanja harian, dan tinjau ulang pengeluaran yang bisa ditunda.','Three steps: reserve bills, review daily spending, and identify purchases that can wait.'),
              l('Pastikan kebutuhan dan kewajiban tercukupi sebelum menambah tabungan dan sedekah sukarela.','Cover essential costs and commitments before adding savings and voluntary giving.'),
              l('Buat satu target untuk setiap biaya besar. Tentukan nominal dan tenggat sebelum menyusun setoran.','Create a goal for each larger expense. Set amounts and deadlines before planning contributions.'),
              l('Cek saldo utang, cicilan, tagihan pokok, serta dana darurat yang ada. Jangan mengasumsikan angka yang belum dicatat.','Check debt balances, repayments, essential bills and existing emergency savings. Do not assume unrecorded amounts.')
            ];
            const response=l('Ini contoh, bukan jawaban AI asli: ','This is an example, not a real AI answer: ')+(guide[topic]||guide[0]);
            let sample=feedEl.querySelector('.ta-demo-response');
            if(!sample){sample=document.createElement('section');sample.className='card ta-demo-response';sample.setAttribute('role','status');feedEl.append(sample);}
            sample.replaceChildren(makeEntry('user', card.dataset.q || '').row, makeEntry('assistant', response).row);
            sample.scrollIntoView({block:'nearest'});return;
          }
          if (!user) { location.href = 'index.html?start=login'; return; }
          input.value = card.dataset.q || '';
          input.focus({ preventScroll: true });
        };
      });
      feedEl.append(hero);
      return;
    }

    for (const m of th.messages) {
      feedEl.append(makeEntry(m.role, m.content).row);
    }
    feedEl.scrollTop = feedEl.scrollHeight;
  };

  renderThreads();
  renderFeed();

  page.querySelector('#ta-new').onclick = async () => {
    const empty = threads.find((th) => !th.messages.length);
    if (empty) activeId = empty.id;
    else {
      const fresh = makeThread();
      threads.unshift(fresh);
      activeId = fresh.id;
      await saveThreads(threads);
    }
    archiveEl.hidden = true;
    archiveBtn.setAttribute('aria-expanded', 'false');
    renderThreads();
    renderFeed();
    input?.focus({ preventScroll: true });
  };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  if (user) {
    void (async () => {
      try {
        const token = await user.getIdToken();
        if (requiredPlan('advisor',state.startedFree) || currentUser()?.uid!==user.uid) return;
        const res = await fetch('/api/ai/balance', {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Number.isFinite(data?.coins)) updateCoins(data.coins);
      } catch {}
    })();
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (demo || requiredPlan('advisor',state.startedFree) || !user || currentUser()?.uid!==user.uid || sending) return;
    const message = input.value.trim();
    if (!message) return;

    const th = activeThread();
    const priorHistory = th.messages.slice(-6).map((m) => ({ role: m.role, content: m.content }));
    th.messages.push({ role: 'user', content: message });
    if (th.messages.length === 1) th.title = message.slice(0, 36) + (message.length > 36 ? '…' : '');
    th.updatedAt = Date.now();
    threads = [th, ...threads.filter((x) => x.id !== th.id)];
    input.value = '';
    sending = sendBtn.disabled = true;
    await saveThreads(threads);
    renderThreads();
    renderFeed();

    const wait = makeEntry('assistant', l('Menghitung & menyusun saran…', 'Reviewing your figures…'), true);
    feedEl.append(wait.row);
    feedEl.scrollTop = feedEl.scrollHeight;

    try {
      const token = await user.getIdToken();
      if (requiredPlan('advisor',state.startedFree) || currentUser()?.uid!==user.uid) throw Error('Access changed');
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
      if (Number.isFinite(data?.coins)) updateCoins(data.coins);

      if (res.status === 402) {
        wait.body.textContent = l(
          'Koin Ragad kamu habis. Pilih paket di jendela Isi Koin untuk info top-up.',
          'You are out of Ragad coins. Check the top-up packs to join the waitlist.',
        );
        wait.row.classList.remove('pending');
        openCoinModal(0);
        return;
      }
      if (!res.ok || !data?.reply) {
        wait.body.textContent = res.status === 429
          ? l('Kuota harian beta sedang penuh. Silakan coba lagi besok.', 'Daily beta quota is full right now. Please try again tomorrow.')
          : l('Jawaban belum tersedia. Koin dikembalikan otomatis bila gagal.', 'Reply unavailable. Failed calls are refunded automatically.');
        wait.row.classList.remove('pending');
        return;
      }

      th.messages.push({ role: 'assistant', content: data.reply });
      th.updatedAt = Date.now();
      await saveThreads(threads);
      wait.body.textContent = data.reply;
      wait.row.classList.remove('pending');
    } catch {
      wait.body.textContent = l('Koneksi terganggu. Coba kirim ulang sebentar lagi.', 'Connection lost. Please retry shortly.');
      wait.row.classList.remove('pending');
    } finally {
      sending = sendBtn.disabled = false;
      feedEl.scrollTop = feedEl.scrollHeight;
    }
  };
}
