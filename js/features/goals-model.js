// Target Tabungan: plan per month, deposit history, streaks, and the "dorong tabungan" boosts
// (leftover budget, round-ups, 52-week challenge, pay-yourself-first). No DOM here.
import { state } from '../core/state.js';
import { isGivingGroup } from './payday-plan.js';
import { today } from '../core/format.js';

const ADJ = new Set(['Penyesuaian Saldo', 'Utang & Piutang']);
const isExpense = (t) => t.type === 'expense' && !ADJ.has(t.category);
export const ym = (d = today()) => d.slice(0, 7);
export const prevMonth = (m) => { const [y, n] = m.split('-').map(Number); return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}`; };

export const isDone = (g) => g.target > 0 && g.saved >= g.target;
export const remaining = (g) => Math.max(0, g.target - g.saved);

// months from this month to the deadline month, counting both
export function monthsLeft(g, now = today()) {
  if (!g.deadline) return 0;
  return (Number(g.deadline.slice(0, 4)) - Number(now.slice(0, 4))) * 12 + Number(g.deadline.slice(5, 7)) - Number(now.slice(5, 7)) + 1;
}
// what the month's deposits count against: what the user set, else what the deadline needs.
// The deadline figure uses the amount left at the start of the month, so it doesn't shrink as you pay it.
export function planOf(g, m = ym()) {
  if (isDone(g)) return 0;
  if (g.plan > 0) return g.plan;
  const left = monthsLeft(g, m + '-01');
  if (!g.deadline || left < 1) return 0;
  const startLeft = g.target - (g.saved - depositedIn(g, m));
  return Math.max(0, Math.ceil(startLeft / left / 1000) * 1000);
}
export const depositedIn = (g, m) => (g.history || []).filter((h) => h.d && h.d.startsWith(m)).reduce((a, h) => a + (Number(h.a) || 0), 0);
export const monthDeposits = (m = ym()) => (state.goals || []).reduce((a, g) => a + Math.max(0, depositedIn(g, m)), 0);

// months in a row (up to this month; this month counts only once it is met) where the plan was met
export function streak(g) {
  const plan = planOf(g);
  if (!plan && !(g.history || []).length) return 0;
  let m = ym(), n = 0;
  if (depositedIn(g, m) >= Math.max(1, plan)) n++;
  m = prevMonth(m);
  for (let i = 0; i < 60; i++, m = prevMonth(m)) {
    if (depositedIn(g, m) >= Math.max(1, g.plan || 1)) n++; else break;
  }
  return n;
}

// status chip for a goal this month
export function goalStatus(g) {
  if (isDone(g)) return { kind: 'done' };
  if (g.deadline && monthsLeft(g) < 1) return { kind: 'late' };
  const plan = planOf(g);
  if (!plan) return { kind: 'none' };
  const got = depositedIn(g, ym());
  return got >= plan ? { kind: 'ok', plan, got } : { kind: 'short', plan, got, gap: plan - got };
}

// record money in or out of a goal; returns the milestone (25/50/75/100) newly reached, if any
export function addToGoal(g, amount, src = '', ref = '') {
  const before = g.target ? g.saved / g.target : 0;
  g.saved = Math.max(0, (g.saved || 0) + amount);
  g.history = [...(g.history || []), { d: today(), a: amount, ...(src ? { src } : {}), ...(ref ? { ref } : {}) }].slice(-240);
  const after = g.target ? g.saved / g.target : 0;
  return [100, 75, 50, 25].find((p) => before * 100 < p && after * 100 >= p) || 0;
}
const doneFor = (src, ref) => (state.goals || []).reduce((a, g) => a + (g.history || []).filter((h) => h.src === src && h.ref === ref).reduce((s, h) => s + (Number(h.a) || 0), 0), 0);

// the goal a boost should fill first: the one furthest behind its plan, else the closest deadline, else the first open one
export function suggestGoal() {
  const open = (state.goals || []).filter((g) => !isDone(g));
  if (!open.length) return null;
  const gap = (g) => { const s = goalStatus(g); return s.kind === 'short' ? s.gap : 0; };
  return [...open].sort((a, b) => gap(b) - gap(a) || (a.deadline || '9999').localeCompare(b.deadline || '9999'))[0];
}

// boost settings, all optional
export const boostSettings = () => {
  const s = state.settings || {};
  return { savePct: s.savePct ?? 10, roundStep: s.roundStep ?? 5000, c52: s.c52 ?? 0, leftover: s.saveLeftover !== false };
};
const typeOfCat = (cat) => (state.cats || []).find((c) => c.name === cat)?.type || (cat === 'Tabungan' ? 'transfer' : 'expense');

// week of the year, 1-52 (the challenge runs one year: week n saves n x base)
export function weekNo(d = today()) {
  const start = Date.UTC(Number(d.slice(0, 4)), 0, 1);
  return Math.min(52, Math.floor((Date.parse(d + 'T00:00:00Z') - start) / (7 * 86400000)) + 1);
}

export function boosts(now = today()) {
  const out = [];
  if (!(state.goals || []).some((g) => !isDone(g))) return out;
  const st = boostSettings();
  const m = ym(now);
  const items = state.items || [];
  // 1. pay yourself first: a share of this month's income, minus what was already saved this month
  if (st.savePct > 0) {
    const income = self.NotifyRules?.monthlyIncome(items, m) || 0;
    if (income > 0) {
      const target = Math.round((income * st.savePct) / 100 / 1000) * 1000;
      const left = target - monthDeposits(m);
      out.push({ key: 'pay', src: 'gaji', ref: m, icon: 'piggy', income, pct: st.savePct, target, amount: Math.max(0, left), done: left <= 0 });
    }
  }
  // 2. last month's unused budget
  if (st.leftover) {
    const pm = prevMonth(m);
    const budget = state.mbudgets?.[pm] || {};
    if (Object.keys(budget).length) {
      const month = items.filter((t) => t.date?.startsWith(pm) && isExpense(t));
      let unused = 0;
      for (const [k, amount] of Object.entries(budget)) {
        const [cat, sub] = k.split('::');
        if (!amount || isGivingGroup(cat) || typeOfCat(cat) !== 'expense') continue;
        const spent = month.filter((t) => t.category === cat && (!sub || t.subcategory === sub)).reduce((a, t) => a + t.amount, 0);
        unused += Math.max(0, amount - spent);
      }
      unused = Math.floor(unused / 1000) * 1000;
      const left = unused - doneFor('sisa', pm);
      if (unused > 0) out.push({ key: 'sisa', src: 'sisa', ref: pm, icon: 'target', month: pm, unused, amount: Math.max(0, left), done: left <= 0 });
    }
  }
  // 3. round-ups: every expense this month rounded up to the step, the difference goes to savings
  if (st.roundStep > 0) {
    const r = items.filter((t) => t.date?.startsWith(m) && isExpense(t) && t.amount > 0)
      .reduce((a, t) => a + (Math.ceil(t.amount / st.roundStep) * st.roundStep - t.amount), 0);
    const left = r - doneFor('bulat', m);
    if (r > 0) out.push({ key: 'bulat', src: 'bulat', ref: m, icon: 'spark', step: st.roundStep, total: r, amount: Math.max(0, left), done: left <= 0 });
  }
  // 4. 52-week challenge
  if (st.c52 > 0) {
    const w = weekNo(now);
    const ref = `${now.slice(0, 4)}-W${w}`;
    const amount = w * st.c52;
    const left = amount - doneFor('c52', ref);
    out.push({ key: 'c52', src: 'c52', ref, icon: 'flame', week: w, amount: Math.max(0, left), full: amount, done: left <= 0 });
  }
  return out;
}
