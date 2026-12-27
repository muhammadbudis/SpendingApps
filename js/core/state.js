// App state, loading from IndexedDB, and core transaction helpers.
import * as db from './db.js';
import { today } from './format.js';
import { walletBalances } from './model.js';
import { cleanItems, cleanMeta } from './sanitize.js';
import { notify } from '../features/budget-alerts.js';
import { ensureCats } from '../features/categories.js';
import { emergencyWallets } from '../features/health.js';

export const DEFAULT_TAG_GROUP = 'Detail Harian Lupa Di Catat';

const defaultSettings = () => ({ hide: false, theme: 'system', palette: 'forest', typeface: 'dm', autoHide: true, autoHideSec: 30, budgetAlerts: true, alertAt: 80, notify: false, emergencyWallets: null, payday: 0 });

// ---------- state ----------
export const state = {
  items: [],
  settings: defaultSettings(),
  revealed: false,
  goals: [],
  assets: [],
  notified: {},
  period: null, // { preset, from, to } for reports
  budgets: {}, // legacy (v4.2 and older): same budget every month
  budgetFunds: {}, budgetDebtPlans: {}, budgetCaps: {}, mbudgets: {}, // 'YYYY-MM' -> { 'Kebutuhan::Listrik': amount }
  budgetSubs: {}, // custom sub categories per group
  tagGroups: [],
  bmonth: '',
  cats: [], // category catalog
  catTab: '',
  txView: 'list',
  txSearch: false,
  txOpen: {},
  extraWallets: [], // wallets created without transactions
  privateWallets: [],
  sharedWorkspace: false,
  zakat: { goldPricePerGram: 0, deductibleDebt: 0, otherZakatableAssets: 0, haulStart: '', fitrahPeople: 1, fitrahRiceKg: 2.5, fitrahRate: 0, fitrahEidDate: '', fitrahPrayerTime: '', fitrahReminderEnabled: true },
  familyData: { events: [], maintenance: [], moments: [], journal: [], links: [] },
  filter: { month: '', type: '', cat: '', sub: '', wallet: '', tagGroup: '', from: '', to: '', q: '' },
  shown: 120,
  month: '', // month for reports / budgets
};

export function sortItems() {
  state.items.sort((a, b) => (a.date === b.date ? (b.time || '').localeCompare(a.time || '') || (b.createdAt || 0) - (a.createdAt || 0) : a.date < b.date ? 1 : -1));
}
import { demo } from '../config/demo.js';
export async function load() {
  const workspace = db.workspaceKey();
  const [items, settings, budgets, wallets, goals, notified, storedTagGroups, zakatConfig, familyData, privateWallets] = await Promise.all([db.getAll(), db.getKV('settings'), db.getKV('budgets'), db.getKV('wallets'), db.getKV('goals'), db.getKV('notified'), db.getKV('tagGroups'), db.getKV('zakatConfig'), db.getKV('familyData'), db.getKV('privateWallets')]);
  const meta = cleanMeta({ budgets, budgetFunds: await db.getKV('budgetFunds'), budgetDebtPlans: await db.getKV('budgetDebtPlans'), budgetCaps: await db.getKV('budgetCaps'), mbudgets: await db.getKV('mbudgets'), budgetSubs: await db.getKV('budgetSubs'), tagGroups: storedTagGroups, cats: await db.getKV('cats'), wallets, goals, assets: await db.getKV('assets'), zakatConfig, familyData });
  if (workspace !== db.workspaceKey()) return;
  // Use the same policy for direct, installed and campaign entries. Existing ledgers keep their access.
  let free = await db.getKV('startedFree');
  if (workspace !== db.workspaceKey()) return;
  if (free == null && !demo && !state.sharedWorkspace &&
      !items.length && !storedTagGroups && !privateWallets && !settings && !budgets && !wallets && !goals && !zakatConfig && !familyData &&
      !meta.assets.length && !Object.keys(meta.mbudgets).length) {
    await db.setKV('startedFree', true);
    if (workspace !== db.workspaceKey()) return;
    free = true;
  }
  state.startedFree = free === true;
  state.tagGroups = Array.isArray(storedTagGroups) ? meta.tagGroups : [{ name: DEFAULT_TAG_GROUP, tags: [] }];
  state.goals = meta.goals;
  state.assets = meta.assets;
  state.zakat = meta.zakatConfig;
  state.familyData = meta.familyData;
  state.notified = notified && typeof notified === 'object' ? notified : {};
  state.items = cleanItems(items);
  state.settings = { ...defaultSettings(), ...settings };
  if (!state.settings.v42) { state.settings.autoHide = true; state.settings.autoHideSec = 30; state.settings.v42 = true; saveSettings(); }
  state.budgets = meta.budgets;
  state.mbudgets = meta.mbudgets;
  state.budgetCaps = meta.budgetCaps;
  state.budgetFunds = meta.budgetFunds;
  state.budgetDebtPlans = meta.budgetDebtPlans;
  state.budgetSubs = meta.budgetSubs;
  state.cats = meta.cats;
  if (!Object.keys(state.mbudgets).length && Object.keys(state.budgets).length) {
    state.mbudgets[today().slice(0, 7)] = { ...state.budgets };
    await db.setKV('mbudgets', state.mbudgets);
    if (workspace !== db.workspaceKey()) return;
  }
  state.extraWallets = meta.wallets;
  state.privateWallets = Array.isArray(privateWallets) ? [...new Set(privateWallets.filter((w) => typeof w === 'string').map((w) => w.trim()).filter(Boolean))] : [];
  sortItems();
  ensureCats();
}
// state.gold: last daily gold price, see js/services/gold.js
export const saveSettings = () => db.setKV('settings', state.settings);
export const months = () => [...new Set(state.items.map((t) => t.date.slice(0, 7)))].sort().reverse();
export const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
export const sum = (arr) => arr.reduce((s, t) => s + t.amount, 0);
export const LOAN_CAT = 'Utang & Piutang';
export const isAdjustment = (t) => t.category === 'Penyesuaian Saldo' || t.category === LOAN_CAT;
export const isIncome = (t) => t.type === 'income' && t.category !== 'Saldo Awal' && !isAdjustment(t);
export const isExpense = (t) => t.type === 'expense' && !isAdjustment(t);
export const inMonth = (ym) => state.items.filter((t) => t.date.startsWith(ym));
export const latestMonth = () => months()[0] || today().slice(0, 7);
export function privateEntry(item) {
  return item?.privacy === 'private' || state.privateWallets.includes(item?.wallet) ||
    state.privateWallets.includes(item?.toWallet);
}

export function allWallets() {
  const bal = new Map(walletBalances(state.items));
  const wallets = state.sharedWorkspace ? state.extraWallets : [...state.extraWallets, ...state.privateWallets];
  for (const w of wallets) if (!bal.has(w)) bal.set(w, 0);
  return [...bal.entries()].sort((a, b) => b[1] - a[1]);
}
export function usage(field, filterFn = () => true) {
  const c = new Map();
  for (const t of state.items) if (filterFn(t) && t[field]) c.set(t[field], (c.get(t[field]) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
export function monthStats(ym) {
  const items = inMonth(ym);
  const income = sum(items.filter(isIncome));
  const expense = sum(items.filter(isExpense));
  const saved = sum(items.filter((t) => t.type === 'transfer' && t.category === 'Tabungan'));
  return { items, income, expense, net: income - expense, saved };
}
