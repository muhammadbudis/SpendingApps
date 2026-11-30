// Entry point: loads data, wires global events, starts the app.
import { cleanItems, cleanMeta } from './core/sanitize.js';
import * as db from './core/db.js';
import * as cloud from './services/cloud.js';
import { checkUpdate } from './services/update.js';
import { initWelcome } from './features/welcome.js';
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
  // opened from a "link sambungan": store the Firebase config, then start again with it
  if (cloud.takeConfigFromLink()) { location.reload(); return; }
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
      state.items = cleanItems(items);
      items = state.items;
      sortItems();
      await db.clear();
      await db.putMany(items);
      ensureCats();
      render();
    },
    getMeta: () => ({ budgets: state.budgets, mbudgets: state.mbudgets, budgetSubs: state.budgetSubs, tagGroups: state.tagGroups, cats: state.cats, wallets: state.extraWallets, goals: state.goals, assets: state.assets, zakatConfig: state.zakat, familyData: state.familyData, updatedAt: Date.now() }),
    async setMeta(raw, initial) {
      if (!raw || typeof raw !== 'object') return;
      const m = cleanMeta(raw);
      if (raw.budgets) state.budgets = m.budgets;
      if (raw.mbudgets) state.mbudgets = m.mbudgets;
      if (raw.budgetSubs) state.budgetSubs = m.budgetSubs;
      if (Array.isArray(raw.tagGroups)) state.tagGroups = m.tagGroups;
      if (Array.isArray(raw.cats)) state.cats = m.cats;
      ensureCats();
      if (Array.isArray(raw.wallets)) state.extraWallets = m.wallets;
      if (Array.isArray(raw.goals)) state.goals = m.goals;
      if (Array.isArray(raw.assets)) state.assets = m.assets;
      if (Object.prototype.hasOwnProperty.call(raw, 'zakatConfig')) state.zakat = m.zakatConfig;
      if (Object.prototype.hasOwnProperty.call(raw, 'familyData')) state.familyData = m.familyData;
      await Promise.all([db.setKV('budgets', state.budgets), db.setKV('mbudgets', state.mbudgets), db.setKV('budgetSubs', state.budgetSubs), db.setKV('tagGroups', state.tagGroups), db.setKV('cats', state.cats), db.setKV('wallets', state.extraWallets), db.setKV('goals', state.goals), db.setKV('assets', state.assets), ...(Object.prototype.hasOwnProperty.call(raw, 'zakatConfig') ? [db.setKV('zakatConfig', state.zakat)] : []), ...(Object.prototype.hasOwnProperty.call(raw, 'familyData') ? [db.setKV('familyData', state.familyData)] : [])]);
      if (initial && (!Object.prototype.hasOwnProperty.call(raw, 'zakatConfig') || !Object.prototype.hasOwnProperty.call(raw, 'familyData'))) cloud.saveMeta();
      render();
    },
  });
  initWelcome();
  await autoCopyBudget();
  initTitleCase();
  syncGold().then((c) => c && render());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) autoCopyBudget().then((c) => c && render()); syncGold().then((c) => c && render()); });
  go();
  if ('serviceWorker' in navigator) {
    // updateViaCache 'none': the browser never uses its HTTP cache when it looks for a new sw.js
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch((err) => console.warn('SW', err));
  }
  checkUpdate();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
  initNotifications();
}

// Debug helper: in the browser console type app.state, app.render(), or app.db.getAll()
window.app = { state, render, db, cloud, VERSION };

main();
