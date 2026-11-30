// Notification rules shared by three places, so they always agree:
//   1. the app (js/features/notifications.js) while it is open,
//   2. the service worker (sw.js) for background checks without a server,
//   3. the push server (scripts/push/send-notifications.mjs) via GitHub Actions.
// Plain script (no import/export) so all three can load it.
(function (root) {
  const ADJ = new Set(['Penyesuaian Saldo', 'Utang & Piutang']);
  const isExpense = (t) => t.type === 'expense' && !ADJ.has(t.category);

  const T = {
    id: {
      dailyT: 'Belum ada transaksi hari ini',
      dailyB: 'Catat pengeluaran dan pemasukan hari ini supaya laporanmu tetap akurat.',
      setupT: 'Anggaran {m} belum dibuat',
      setupB: 'Salin dari bulan lalu atau buat manual.',
      overT: 'Anggaran {x} lewat batas',
      overB: 'Terpakai {p}%, lewat {a}',
      warnT: 'Anggaran {x} hampir habis',
      warnB: 'Terpakai {p}%, sisa {a}',
      total: '{x} (total)',
      debtSoonT: 'Utang ke {x} jatuh tempo {d}',
      debtOverT: 'Utang ke {x} sudah lewat jatuh tempo',
      recvSoonT: 'Piutang dari {x} jatuh tempo {d}',
      recvOverT: 'Piutang dari {x} sudah lewat jatuh tempo',
      loanB: 'Sisa {a}',
      zakatT: 'Gajian sudah masuk, saatnya zakat',
      zakatB: 'Penghasilan bulan ini {i} sudah mencapai nisab. Zakat 2,5%: {a}.',
      sedekahT: 'Sisihkan sedekah bulan ini',
      sedekahB: 'Pemasukan sudah masuk. Target sedekah {p}%: {a}.',
      fitrahT: 'Jangan lupa zakat fitrah',
      fitrahWeekB: 'Hari Raya tinggal 7 hari. Siapkan zakat fitrah keluarga sebelum salat Id.',
      fitrahEveB: 'Besok salat Id. Tunaikan zakat fitrah sebelum salat.',
      fitrahSoonB: 'Salat Id sekitar 2 jam lagi. Tunaikan zakat fitrah sebelum salat.',
      goalT: 'Waktunya setor ke {g}',
      goalB: 'Rencana bulan ini {p}, baru masuk {d}. Kurang {a}.',
      payT: 'Gajian masuk, sisihkan tabungan dulu',
      payB: 'Sisihkan {p}% = {a} ke target tabungan sebelum terpakai.',
      today: 'hari ini', tomorrow: 'besok', inDays: '{n} hari lagi',
      months: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
      locale: 'id-ID',
    },
    en: {
      dailyT: 'No transactions yet today',
      dailyB: 'Record today’s spending and income so your reports stay accurate.',
      setupT: '{m} budget not set yet',
      setupB: 'Copy last month or set it up manually.',
      overT: '{x} budget is over the limit',
      overB: '{p}% used, {a} over',
      warnT: '{x} budget is nearly used up',
      warnB: '{p}% used, {a} left',
      total: '{x} (total)',
      debtSoonT: 'Debt to {x} is due {d}',
      debtOverT: 'Debt to {x} is overdue',
      recvSoonT: '{x} owes you, due {d}',
      recvOverT: '{x} owes you and it is overdue',
      loanB: '{a} remaining',
      zakatT: 'Payday is here, time for zakat',
      zakatB: 'This month’s income {i} has reached the nisab. Zakat at 2.5%: {a}.',
      sedekahT: 'Set aside sadaqah this month',
      sedekahB: 'Your income is in. Sadaqah goal {p}%: {a}.',
      fitrahT: 'Remember zakat fitrah',
      fitrahWeekB: 'Eid is 7 days away. Prepare your family’s zakat fitrah before the Eid prayer.',
      fitrahEveB: 'Eid prayer is tomorrow. Pay zakat fitrah before the prayer.',
      fitrahSoonB: 'Eid prayer is in about 2 hours. Pay zakat fitrah before the prayer.',
      goalT: 'Time to save for {g}',
      goalB: 'This month’s plan {p}, saved so far {d}. {a} to go.',
      payT: 'Payday: pay yourself first',
      payB: 'Move {p}% = {a} into your savings goals before it gets spent.',
      today: 'today', tomorrow: 'tomorrow', inDays: 'in {n} days',
      months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      locale: 'en-GB',
    },
  };
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));

  // local date/time for a UTC offset in minutes (e.g. +420 for WIB)
  function localParts(now, offsetMin) {
    const d = new Date(now.getTime() + offsetMin * 60000);
    const iso = d.toISOString();
    return { date: iso.slice(0, 10), month: iso.slice(0, 7), hhmm: iso.slice(11, 16) };
  }
  const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

  // ---------- zakat & sadaqah ----------
  // Zakat penghasilan (BAZNAS): nisab = 85 g gold a year, so 85 g ÷ 12 for a month's income; rate 2.5%.
  // settings.zakatNisab caches 85 g × today's gold price (set by the app when the price updates).
  const NISAB_GRAMS = 85;
  const FALLBACK_GOLD = 2200000; // rough rupiah per gram, only until the first price is fetched
  const NOT_INCOME = /pengembalian|refund|kembali|reimburse/i;
  const ZAKAT_RX = /zakat/i;
  const OTHER_ZAKAT_RX = /zakat\s*(?:mal|maal|fitrah)|fitrah/i;
  const SEDEKAH_RX = /sedekah|sedeqah|shodaqoh|infa[qk]|donasi|sosial|wakaf|santunan/i;
  const text = (t) => `${t.category || ''} ${t.subcategory || ''} ${t.note || ''}`;
  function zakatStatus(items, s, ym) {
    s = s || {};
    const month = (items || []).filter((t) => t.date && t.date.startsWith(ym));
    const inc = month.filter((t) => t.type === 'income' && !ADJ.has(t.category) && t.category !== 'Saldo Awal' && !NOT_INCOME.test(t.subcategory || t.category || ''));
    const income = inc.reduce((a, t) => a + t.amount, 0);
    const nisabYear = Number(s.zakatNisab) || NISAB_GRAMS * FALLBACK_GOLD;
    const nisab = nisabYear / 12;
    const wajib = income > 0 && income >= nisab;
    const due = wajib ? Math.round(income * 0.025) : 0;
    const exp = month.filter(isExpense);
    const paid = exp.filter((t) => ZAKAT_RX.test(text(t)) && !OTHER_ZAKAT_RX.test(text(t))).reduce((a, t) => a + t.amount, 0);
    const pct = s.sedekahPct == null ? 2.5 : Number(s.sedekahPct) || 0;
    const sedTarget = !wajib && income > 0 ? Math.round((income * pct) / 100) : 0;
    const sedPaid = exp.filter((t) => !ZAKAT_RX.test(text(t)) && SEDEKAH_RX.test(text(t))).reduce((a, t) => a + t.amount, 0);
    const firstIncome = inc.map((t) => t.date).sort()[0] || '';
    return { ym, income, nisab, nisabYear, estimated: !Number(s.zakatNisab), wajib, due, paid, pct, sedTarget, sedPaid, firstIncome };
  }

  /**
   * data: { items, settings, mbudgets, cats, assets, goals, lang, offsetMin }
   *   items: transactions (at least this month), settings: app settings object
   * returns [{ key, title, body, url, kind }] — key is stable, use it to avoid repeats and as notification tag
   */
  function compute(data, now) {
    now = now || new Date();
    const s = data.settings || {};
    const L = T[data.lang === 'en' ? 'en' : 'id'];
    const offset = Number.isFinite(data.offsetMin) ? data.offsetMin : -now.getTimezoneOffset();
    const { date: today, month: ym, hhmm } = localParts(now, offset);
    const items = data.items || [];
    const fmt = new Intl.NumberFormat(L.locale, { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
    const out = [];

    // 1. daily reminder: nothing recorded today after the reminder time
    if (s.notifyDaily !== false && hhmm >= (s.reminderTime || '20:00') && !items.some((t) => t.date === today)) {
      out.push({ key: `daily|${today}`, kind: 'daily', title: L.dailyT, body: L.dailyB, url: '#tx' });
    }

    // 2 + 3. budgets
    if (s.budgetAlerts !== false) {
      const all = data.mbudgets || {};
      let budget = all[ym] || {};
      // "salin otomatis tiap tanggal 1": the app copies last month's budget when it opens;
      // until then the latest earlier budget counts for this month too
      if (!Object.keys(budget).length && s.budgetAutoCopy) {
        const prev = Object.keys(all).filter((m) => m < ym && Object.keys(all[m] || {}).length).sort().pop();
        if (prev) budget = all[prev];
      }
      if (!Object.keys(budget).length) {
        const m = L.months[Number(ym.slice(5)) - 1] + ' ' + ym.slice(0, 4);
        out.push({ key: `setup|${ym}`, kind: 'setup', title: fill(L.setupT, { m }), body: L.setupB, url: '#budgets' });
      } else {
        const alertAt = Number(s.alertAt) || 80;
        const typeOf = (cat) => ((data.cats || []).find((g) => g.name === cat) || {}).type || (cat === 'Tabungan' ? 'transfer' : 'expense');
        const month = items.filter((t) => t.date.startsWith(ym) && isExpense(t));
        const rows = [];
        const groups = {};
        for (const [k, amount] of Object.entries(budget)) {
          const [cat, sub] = k.split('::');
          if (typeOf(cat) !== 'expense' || !amount) continue;
          const spent = month.filter((t) => t.category === cat && (!sub || t.subcategory === sub)).reduce((a, t) => a + t.amount, 0);
          rows.push({ key: k, name: sub || cat, amount, spent });
          groups[cat] = (groups[cat] || 0) + amount;
        }
        for (const [cat, amount] of Object.entries(groups)) {
          const spent = month.filter((t) => t.category === cat).reduce((a, t) => a + t.amount, 0);
          rows.push({ key: 'group:' + cat, name: fill(L.total, { x: cat }), amount, spent });
        }
        for (const r of rows) {
          const pct = r.spent / r.amount;
          if (pct * 100 < alertAt) continue;
          const over = pct > 1;
          const p = Math.round(pct * 100);
          out.push({
            key: `${ym}|${r.key}|${over ? 'over' : 'warn'}|${alertAt}`, kind: 'budget', url: '#budgets',
            title: fill(over ? L.overT : L.warnT, { x: r.name }),
            body: fill(over ? L.overB : L.warnB, { p, a: fmt.format(Math.abs(r.spent - r.amount)) }),
          });
        }
      }
    }

    // 4. debts and receivables due within 3 days or overdue
    if (s.notifyLoans !== false) {
      for (const x of data.assets || []) {
        if ((x.kind !== 'utang' && x.kind !== 'piutang') || !(x.value > 0) || !x.due) continue;
        const left = dayDiff(today, x.due);
        if (left > 3) continue;
        const debt = x.kind === 'utang';
        const overdue = left < 0;
        const d = left === 0 ? L.today : left === 1 ? L.tomorrow : fill(L.inDays, { n: left });
        out.push({
          key: `due|${x.id}|${x.due}|${overdue ? 'over' : 'soon'}`, kind: 'loan', url: '#assets',
          title: fill(overdue ? (debt ? L.debtOverT : L.recvOverT) : (debt ? L.debtSoonT : L.recvSoonT), { x: x.name, d }),
          body: fill(L.loanB, { a: fmt.format(x.value) }),
        });
      }
    }
    // 5. zakat / sadaqah once this month's income (payday) is recorded
    if (s.zakat !== false) {
      const z = zakatStatus(items, s, ym);
      if (z.wajib && z.paid < z.due) {
        out.push({ key: `zakat|${ym}`, kind: 'zakat', url: '#home', title: L.zakatT, body: fill(L.zakatB, { i: fmt.format(z.income), a: fmt.format(z.due - z.paid) }) });
      } else if (!z.wajib && z.sedTarget > 0 && z.sedPaid < z.sedTarget) {
        out.push({ key: `sedekah|${ym}`, kind: 'zakat', url: '#home', title: L.sedekahT, body: fill(L.sedekahB, { p: String(z.pct).replace('.', L.locale === 'id-ID' ? ',' : '.'), a: fmt.format(z.sedTarget - z.sedPaid) }) });
      }
    }

    // 6. zakat fitrah reminders, scheduled from the user's local Eid date and prayer time
    const fitrah = data.zakatConfig || {};
    if (fitrah.fitrahReminderEnabled !== false
      && /^\d{4}-\d{2}-\d{2}$/.test(fitrah.fitrahEidDate || '')
      && /^([01]\d|2[0-3]):[0-5]\d$/.test(fitrah.fitrahPrayerTime || '')) {
      const daysUntil = dayDiff(today, fitrah.fitrahEidDate);
      const remind = (when, body) => out.push({
        key: `fitrah|${fitrah.fitrahEidDate}|${when}`, kind: 'zakat', url: '#zakat', title: L.fitrahT, body,
      });
      if (daysUntil === 7) remind('week', L.fitrahWeekB);
      if (daysUntil === 1) remind('eve', L.fitrahEveB);
      const [hour, minute] = fitrah.fitrahPrayerTime.split(':').map(Number);
      const prayerMinutes = hour * 60 + minute;
      const twoHoursBefore = prayerMinutes - 120;
      const reminderDay = twoHoursBefore < 0 ? 1 : 0;
      const reminderTime = `${String(Math.floor(((twoHoursBefore + 1440) % 1440) / 60)).padStart(2, '0')}:${String((twoHoursBefore + 1440) % 60).padStart(2, '0')}`;
      const withinTwoHourWindow = reminderDay === 1
        ? hhmm >= reminderTime
        : hhmm >= reminderTime && hhmm < fitrah.fitrahPrayerTime;
      if (daysUntil === reminderDay && withinTwoHourWindow) remind('two-hours', L.fitrahSoonB);
    }

    // 7. savings goals: the monthly deposit reminder on each goal's day, and "pay yourself first" on payday
    if (s.notifyGoals !== false) {
      const goals = (data.goals || []).filter((g) => g && g.target > 0 && (g.saved || 0) < g.target);
      const got = (g) => (g.history || []).filter((h) => h.d && h.d.startsWith(ym)).reduce((a, h) => a + (Number(h.a) || 0), 0);
      const day = Number(today.slice(8, 10));
      for (const g of goals) {
        if (!(g.day > 0) || day < g.day) continue;
        let plan = Number(g.plan) || 0;
        if (!plan && g.deadline) {
          const left = (Number(g.deadline.slice(0, 4)) - Number(ym.slice(0, 4))) * 12 + Number(g.deadline.slice(5, 7)) - Number(ym.slice(5, 7)) + 1;
          if (left >= 1) plan = Math.ceil((g.target - (g.saved - got(g))) / left / 1000) * 1000;
        }
        const d = got(g);
        if (plan > 0 && d < plan) {
          out.push({ key: `goal|${g.id}|${ym}`, kind: 'goal', url: '#goals', title: fill(L.goalT, { g: g.name }), body: fill(L.goalB, { p: fmt.format(plan), d: fmt.format(Math.max(0, d)), a: fmt.format(plan - d) }) });
        }
      }
      const pct = s.savePct == null ? 10 : Number(s.savePct) || 0;
      if (goals.length && pct > 0) {
        const income = zakatStatus(items, s, ym).income;
        const want = Math.round((income * pct) / 100 / 1000) * 1000;
        const saved = (data.goals || []).reduce((a, g) => a + Math.max(0, got(g)), 0);
        if (want > 0 && saved < want) {
          out.push({ key: `save|${ym}`, kind: 'goal', url: '#goals', title: L.payT, body: fill(L.payB, { p: String(pct), a: fmt.format(want - saved) }) });
        }
      }
    }
    return out;
  }

  const api = { compute, localParts, zakatStatus, NISAB_GRAMS, ZAKAT_RX, SEDEKAH_RX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NotifyRules = api;
})(typeof self !== 'undefined' ? self : globalThis);
