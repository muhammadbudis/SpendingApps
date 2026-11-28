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

  /**
   * data: { items, settings, mbudgets, cats, assets, lang, offsetMin }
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
      const budget = (data.mbudgets || {})[ym] || {};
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
    return out;
  }

  const api = { compute, localParts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NotifyRules = api;
})(typeof self !== 'undefined' ? self : globalThis);
