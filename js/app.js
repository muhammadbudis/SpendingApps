// Entry point: loads data, wires global events, starts the app.
import * as db from './core/db.js';
import * as cloud from './services/cloud.js';
import { today } from './core/format.js';
import { load, sortItems, state } from './core/state.js';
import { $, VERSION } from './core/utils.js';
import { initAutoHide } from './features/autohide.js';
import { initNotifications } from './features/notifications.js';
import { ensureCats } from './features/categories.js';
import { applyTheme } from './pages/settings.js';
import { autoCopyBudget } from './pages/budgets.js';
import { syncGold } from './pages/assets.js';
import { initTitleCase } from './ui/titlecase.js';
import { goldPrice } from './services/gold.js';
import { initSwipe } from './ui/navigation.js';
import { go, render, renderNav, route } from './ui/shell.js';

// ---------- start ----------
export async function main() {
  await load();
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  window.addEventListener('hashchange', go);
  window.addEventListener('resize', () => renderNav());
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); state.deferredInstall = e; if (route === 'settings') render(); });
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') e.target.close(); });
  document.body.insertAdjacentHTML('beforeend', '<div class="drawer" id="drawer" hidden></div>');
  initAutoHide();
  initSwipe();
  cloud.onChange(() => { renderNav(); if (route === 'settings' || route === 'more') render(); });
  cloud.init({
    getItems: () => state.items,
    async setItems(items) {
      state.items = items;
      sortItems();
      await db.clear();
      await db.putMany(items);
      ensureCats();
      render();
    },
    getMeta: () => ({ budgets: state.budgets, mbudgets: state.mbudgets, budgetSubs: state.budgetSubs, cats: state.cats, wallets: state.extraWallets, goals: state.goals, assets: state.assets, updatedAt: Date.now() }),
    async setMeta(m, initial) {
      if (m.budgets && typeof m.budgets === 'object') state.budgets = m.budgets;
      if (m.mbudgets && typeof m.mbudgets === 'object') state.mbudgets = m.mbudgets;
      if (m.budgetSubs && typeof m.budgetSubs === 'object') state.budgetSubs = m.budgetSubs;
      if (Array.isArray(m.cats) && m.cats.length) state.cats = m.cats;
      ensureCats();
      if (Array.isArray(m.wallets)) state.extraWallets = m.wallets;
      if (Array.isArray(m.goals)) state.goals = m.goals;
      if (Array.isArray(m.assets)) state.assets = m.assets;
      await Promise.all([db.setKV('budgets', state.budgets), db.setKV('mbudgets', state.mbudgets), db.setKV('budgetSubs', state.budgetSubs), db.setKV('cats', state.cats), db.setKV('wallets', state.extraWallets), db.setKV('goals', state.goals), db.setKV('assets', state.assets)]);
      render();
    },
  });
  await autoCopyBudget();
  initTitleCase();
  syncGold().then((c) => c && render());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) autoCopyBudget().then((c) => c && render()); syncGold().then((c) => c && render()); });
  go();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW', err));
  initNotifications();
}

// Debug helper: in the browser console type app.state, app.render(), or app.db.getAll()
window.app = { state, render, db, cloud, VERSION };

main();
