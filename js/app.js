import { billingUser, sumopodLocal } from './config/edition.js';
import { demo } from './config/demo.js';
import { prepareDemo, demoBar } from './features/demo.js';
import { monitor,eventCount } from './services/metrics.js';
// Entry point: loads data, wires global events, starts the app.
import { cleanItems, cleanMeta } from './core/sanitize.js';
import * as db from './core/db.js';
import * as cloud from './services/cloud.js';
import { initReleaseNotes } from './ui/release-notes.js';
import { checkUpdate } from './services/update.js';
import { initAutomation } from './pages/automation.js';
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
import { emptyCard, actionLink } from './ui/components.js';
import { lang } from './core/i18n.js';
import { takeSharedNavigation, showSharedNavigation } from './features/share-inbox.js';
import { initCaptureInbox } from './features/capture-inbox.js';

// ---------- start ----------
export async function main() {
  initCaptureInbox();
  const sharedNavigation = takeSharedNavigation();
  // opened from a "link sambungan": store the Firebase config, then start again with it
  if (!demo && cloud.takeConfigFromLink()) { location.reload(); return; }
  window.addEventListener('hashchange', go);
  window.addEventListener('resize', () => renderNav());
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); state.deferredInstall = e; if (route === 'settings') render(); });
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') e.target.close(); });
  document.body.insertAdjacentHTML('beforeend', '<div class="drawer" id="drawer" hidden></div>');
  initSwipe();
  if (demo) {
    demoBar();
    try {
      await prepareDemo();
      initAutoHide();
      initTitleCase();
      go();
    } catch (error) {
      console.error(error);
      const page=$('#page');
      page.removeAttribute('aria-busy');
      const en=lang==='en';
      page.innerHTML=emptyCard({title:en?'Demo could not start':'Demo belum bisa dibuka',text:en?'Allow local browser storage and try again.':'Izinkan penyimpanan lokal browser dan coba lagi.',icon:'info',action:actionLink({href:'landing.html',label:en?'Back to Ragad':'Kembali ke Ragad'})});
    }
    return;
  }
  cloud.onChange(() => { renderNav(); if (route === 'settings' || route === 'more') render(); });
  await cloud.init({
    getItems: () => state.items,
    async switchWorkspace({ family, shared, uid }) {
      billingUser(null, render);
      const session = cloud.sessionId();
      document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
      const personalNamespace = (id) => id ? `personal-${id}` : '';
      if (uid) {
        let owner = await db.getKVInNamespace('', 'cloudOwnerUid');
        if (!owner) owner = await db.claimKVInNamespace('', 'cloudOwnerUid', uid);
        if (owner === uid) {
          const personal = personalNamespace(uid);
          if (!(await db.getKVInNamespace(personal, 'localMetaMigrated'))) {
            const [localItems, personalItems] = await Promise.all([db.getAllInNamespace(''), db.getAllInNamespace(personal)]);
            const present = new Set(personalItems.map((item) => item.id));
            const newItems = localItems.filter((item) => !present.has(item.id));
            if (newItems.length) await db.putManyInNamespace(personal, newItems);
            const keys = ['automation', 'settings', 'budgets', 'mbudgets', 'budgetFunds', 'budgetDebtPlans', 'budgetCaps', 'budgetSubs', 'wallets', 'goals', 'notified', 'tagGroups', 'zakatConfig', 'familyData', 'cats', 'assets', 'privateWallets'];
            for (const key of keys) {
              const [localValue, personalValue] = await Promise.all([db.getKVInNamespace('', key), db.getKVInNamespace(personal, key)]);
              if (localValue !== undefined && personalValue === undefined) await db.setKVInNamespace(personal, key, localValue);
            }
            await db.setKVInNamespace(personal, 'localMetaMigrated', true);
          }
        }
      }
      const namespace = !uid ? await db.signedOutNamespace()
        : shared && family ? `family-${family.id}-${uid}` : personalNamespace(uid);
      if (shared && family && uid) {
        const personal = personalNamespace(uid);
        const familyNamespace = namespace;
        const legacyNamespace = `family-${family.id}`;
        if (!(await db.getKVInNamespace(familyNamespace, 'familyMigrated'))) {
          const [legacyItems, familyItems, privateWallets] = await Promise.all([
            db.getAllInNamespace(legacyNamespace),
            db.getAllInNamespace(familyNamespace),
            db.getKVInNamespace(legacyNamespace, 'privateWallets'),
          ]);
          const existingIds = new Set(familyItems.map((item) => item.id));
          const privateNames = new Set(Array.isArray(privateWallets) ? privateWallets : []);
          const sharedItems = legacyItems.filter((item) =>
            item.privacy !== 'private' &&
            !privateNames.has(item.wallet) &&
            !privateNames.has(item.toWallet) &&
            !existingIds.has(item.id));
          if (sharedItems.length) await db.putManyInNamespace(familyNamespace, sharedItems);
          const keys = ['budgets', 'mbudgets', 'budgetFunds', 'budgetDebtPlans', 'budgetCaps', 'budgetSubs', 'wallets', 'goals', 'tagGroups', 'zakatConfig', 'familyData', 'cats', 'assets'];
          for (const key of keys) {
            const [legacyValue, familyValue] = await Promise.all([db.getKVInNamespace(legacyNamespace, key), db.getKVInNamespace(familyNamespace, key)]);
            if (legacyValue !== undefined && familyValue === undefined) await db.setKVInNamespace(familyNamespace, key, legacyValue);
          }
          await db.setKVInNamespace(familyNamespace, 'familyMigrated', true);
        }
        const [personalSettings, familySettings] = await Promise.all([db.getKVInNamespace(personal, 'settings'), db.getKVInNamespace(familyNamespace, 'settings')]);
        if (personalSettings !== undefined && familySettings === undefined) await db.setKVInNamespace(familyNamespace, 'settings', personalSettings);
      }
      if (session !== cloud.sessionId()) return;
      state.revealed = false;
      state.filter = { month: '', type: '', cat: '', sub: '', wallet: '', tagGroup: '', from: '', to: '', q: '' };
      state.txSearch = false;
      state.txMonthInit = false;
      state.sharedWorkspace = !!shared;
      db.useNamespace(namespace);
      await load();
      if (uid && session===cloud.sessionId()) eventCount("signed_in");
      if (session !== cloud.sessionId()) return;
      applyTheme();
      if (uid) billingUser(cloud.currentUser(), () => { initAutomation(); render(); });
      render();
    },
    async setPrivateWallets(wallets) {
      state.privateWallets = Array.isArray(wallets) ? [...new Set(wallets.filter((w) => typeof w === 'string').map((w) => w.trim().slice(0, 200)).filter(Boolean))] : [];
      await db.setKV('privateWallets', state.privateWallets);
      render();
    },
    async setItems(items) {
      const workspace = db.workspaceKey();
      const cleaned = cleanItems(items);
      if (cleaned.length !== items.length) throw new Error('Data sinkronisasi tidak valid atau duplikat.');
      await db.commitLedger(cleaned, { replace: true });
      if (workspace !== db.workspaceKey()) return;
      state.items = cleaned;
      sortItems();
      ensureCats();
      render();
    },
    getMeta: () => ({ budgets: state.budgets, mbudgets: state.mbudgets, budgetFunds: state.budgetFunds, budgetDebtPlans: state.budgetDebtPlans, budgetCaps: state.budgetCaps, budgetSubs: state.budgetSubs, tagGroups: state.tagGroups, cats: state.cats, wallets: state.extraWallets, goals: state.goals, assets: state.assets, zakatConfig: state.zakat, familyData: state.familyData, updatedAt: Date.now() }),
    async setMeta(raw, initial) {
      if (!raw || typeof raw !== 'object') return;
      const m = cleanMeta(raw);
      if (raw.budgets) state.budgets = m.budgets;
      if (raw.budgetCaps) state.budgetCaps = m.budgetCaps;
      if (raw.budgetFunds) state.budgetFunds = m.budgetFunds;
      if (Object.hasOwn(raw,'budgetDebtPlans')) state.budgetDebtPlans = m.budgetDebtPlans;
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
      await Promise.all([db.setKV('budgets', state.budgets), db.setKV('mbudgets', state.mbudgets), db.setKV('budgetFunds', state.budgetFunds), db.setKV('budgetDebtPlans', state.budgetDebtPlans), db.setKV('budgetCaps', state.budgetCaps), db.setKV('budgetSubs', state.budgetSubs), db.setKV('tagGroups', state.tagGroups), db.setKV('cats', state.cats), db.setKV('wallets', state.extraWallets), db.setKV('goals', state.goals), db.setKV('assets', state.assets), ...(Object.prototype.hasOwnProperty.call(raw, 'zakatConfig') ? [db.setKV('zakatConfig', state.zakat)] : []), ...(Object.prototype.hasOwnProperty.call(raw, 'familyData') ? [db.setKV('familyData', state.familyData)] : [])]);
      if (initial && (!Object.prototype.hasOwnProperty.call(raw, 'zakatConfig') || !Object.prototype.hasOwnProperty.call(raw, 'familyData'))) cloud.saveMeta();
      render();
    },
  });
  if (!cloud.enabled()) {
    db.useNamespace(await db.signedOutNamespace());
    await load();
  }
  monitor();
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  initAutoHide();
  if (sumopodLocal) billingUser(null, render);
  else initWelcome();
  await autoCopyBudget();
  initTitleCase();
  syncGold().then((c) => c && render());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) autoCopyBudget().then((c) => c && render()); syncGold().then((c) => c && render()); });
  go();
  if (!sumopodLocal && 'serviceWorker' in navigator) {
    // updateViaCache 'none': the browser never uses its HTTP cache when it looks for a new sw.js
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch((err) => console.warn('SW', err));
  }
  checkUpdate();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
  initNotifications();
  initAutomation();
  if (sharedNavigation) showSharedNavigation(await sharedNavigation);
  initReleaseNotes(state.items.length > 0 || !!cloud.currentUser());
}

// Debug helper: in the browser console type app.state, app.render(), or app.db.getAll()
window.app = { state, render, db, cloud, VERSION };

main();
