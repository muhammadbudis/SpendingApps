// Offline support: cache the app shell, try the network first and fall back to the cache.
const PREFIX = 'ragad-shell:' + self.registration.scope + ':';
const CACHE = PREFIX + 'v6.12.14';
const OCR_CACHE = 'receipt-ocr-v1';
const OCR_FILES = /^https:\/\/cdn\.jsdelivr\.net\/npm\/(tesseract\.js@|tesseract\.js-core@|@tesseract\.js-data\/)/;
const SHELL = [
  'css/support.css',
  'css/waitlist.css',
  'js/support.js',
  'js/waitlist.js',
  'js/support-model.js',
  'css/studio.css',
  'css/ai-advisor.css',
  'css/budget-planner.css',
  'js/features/budget-planner.js',
  'js/features/payday-plan.js',
  'js/features/quick-transaction.js',
  'js/features/encrypted-backup.js',
  'js/features/import-review.js',
  'js/features/share-text.js',
  'js/features/share-inbox.js',
  'js/shared/share-target.js',
  'js/features/weekly-review.js',
  'js/features/daily-review-model.js',
  'js/features/daily-review-ui.js',
  'js/features/safe-spend.js',
  'js/services/shared-wallet.js',
  'js/features/shared-wallet-panel.js',
  'js/features/telegram.js',
  'js/config/demo.js',
  'js/features/demo.js',
  'js/features/demo-home.js',
  'js/pages/summary.js',
  'css/mvp.css',
  'js/config/zakat-config.js',
  'js/core/tracker-data.js',
  'js/features/haul.js',
  'js/features/calendar-reminder.js',
  'js/features/giving.js',
  'js/services/metrics.js',
  'privasi.html',
  'syarat.html',
  'paket.html',
  'css/intro.css',
  './',
  'js/pages/automation.js',
  'assets/fonts/dm-sans-latin.woff2',
  'assets/icons/apple-touch-icon.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon.svg',
  'assets/icons/maskable-512.png',
  'css/base.css',
  'css/workspace.css',
  'js/ui/allocation.js',
  'css/budgets.css',
  'css/cards.css',
  'css/categories.css',
  'css/charts.css',
  'css/controls.css',
  'css/components.css',
  'css/forms-assets-account.css',
  'css/family.css',
  'css/health-alerts-goals.css',
  'css/home-hub.css',
  'css/goals.css',
  'css/layout.css',
  'css/landing.css',
  'css/pricing-polish.css',
  'css/menu-dropdowns-assets.css',
  'css/receipt.css',
  'css/sheet.css',
  'css/slider-sidebar.css',
  'css/welcome.css',
  'css/zakat-page.css',
  'css/transactions-header.css',
  'css/transactions.css',
  'index.html',
  'landing.html',
  'assets/ragad-3d.jpg',
  'assets/ragad-intro-id.jpg',
  'assets/ragad-intro-en.jpg',
  'js/app.js',
  'js/boot.js',
  'js/config/auth-config.js',
  'js/config/firebase-config.js',
  'js/config/catalog.js',
  'js/config/edition.js',
  'js/trial.js',
  'js/landing-language.js',
  'js/core/csv.js',
  'js/core/db.js',
  'js/core/dedupe.js',
  'js/core/format.js',
  'js/ui/financial-picker.js',
  'js/ui/financial-catalog.js',
  'js/features/fx-preview.js',
  'js/features/fx-reference-data.js',
  'assets/financial/allo.png',
  'assets/financial/astrapay.png',
  'assets/financial/banten.png',
  'assets/financial/bcasyariah.png',
  'assets/financial/bjb.png',
  'assets/financial/dbs.png',
  'assets/financial/doku.png',
  'assets/financial/hibank.png',
  'assets/financial/jateng.png',
  'assets/financial/jatim.png',
  'assets/financial/jenius.png',
  'assets/financial/kalteng.png',
  'assets/financial/kaltimtara.png',
  'assets/financial/krom.png',
  'assets/financial/motionpay.png',
  'assets/financial/muamalat.png',
  'assets/financial/ntb.png',
  'assets/financial/ocbc.png',
  'assets/financial/raya.png',
  'assets/financial/smbc.png',
  'assets/financial/superbank.png',
  'assets/financial/bca.png',
  'assets/financial/blu.png',
  'assets/financial/bni.png',
  'assets/financial/bri.png',
  'assets/financial/bsi.png',
  'assets/financial/btn.png',
  'assets/financial/cimb.png',
  'assets/financial/dana.png',
  'assets/financial/danamon.png',
  'assets/financial/gopay.png',
  'assets/financial/jago.png',
  'assets/financial/linkaja.png',
  'assets/financial/mandiri.png',
  'assets/financial/ovo.png',
  'assets/financial/permata.png',
  'assets/financial/seabank.png',
  'assets/financial/shopeepay.png',
  'js/core/i18n.js',
  'js/core/model.js',
  'js/core/periods.js',
  'js/core/sanitize.js',
  'js/core/state.js',
  'js/core/utils.js',
  'js/features/account.js',
  'js/features/advisor.js',
  'js/features/welcome.js',
  'js/features/autohide.js',
  'js/features/budget-alerts.js',
  'js/features/purchase.js',
  'js/features/first-budget.js',
  'js/features/daily.js',
  'js/features/budget-model.js',
  'js/features/categories.js',
  'js/features/greeting.js',
  'js/features/health.js',
  'js/features/habit.js',
  'js/features/receipt/ai.js',
  'js/features/receipt/classify.js',
  'js/features/receipt/image.js',
  'js/features/receipt/ocr.js',
  'js/features/receipt/parse.js',
  'js/features/receipt/scan.js',
  'js/features/receipt/settings.js',
  'js/features/zakat.js',
  'js/features/family-data.js',
  'js/features/budget-import.js',
  'js/features/notifications.js',
  'js/lib/xlsx-reader.js',
  'js/pages/assets-sheets.js',
  'js/pages/assets.js',
  'js/pages/budgets.js',
  'js/pages/data.js',
  'js/pages/goals.js',
  'js/pages/calendar.js',
  'js/pages/couple.js',
  'js/pages/family.js',
  'js/pages/maintenance.js',
  'js/features/goals-model.js',
  'js/pages/home.js',
  'js/pages/advisor.js',
  'js/pages/more.js',
  'js/pages/reports.js',
  'js/pages/settings.js',
  'js/pages/transaction-form.js',
  'js/pages/transactions.js',
  'js/pages/zakat.js',
  'js/services/cloud.js',
  'js/services/cloud-observer.js',
  'js/services/update.js',
  'js/config/releases.js',
  'js/ui/release-notes.js',
  'js/services/gold.js',
  'js/shared/notify-rules.js',
  'js/ui/icons.js',
  'js/ui/navigation.js',
  'js/ui/period-bar.js',
  'js/ui/shell.js',
  'js/ui/components.js',
  'js/ui/planning-journey.js',
  'js/ui/titlecase.js',
  'js/ui/widgets.js',
  'manifest.webmanifest',
];

const publicPaths = new Set([...SHELL, 'data/gold.json'].map(path => new URL(path, self.registration.scope).pathname));

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // the receipt reader (pinned versions, never change): keep a copy so scanning works offline
  if (req.method === 'GET' && OCR_FILES.test(req.url)) {
    e.respondWith(caches.open(OCR_CACHE).then(async (c) => (await c.match(req)) || fetch(req).then((res) => { if (res.ok && (res.type === 'cors' || res.type === 'basic')) c.put(req, res.clone()); return res; })));
    return;
  }
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // the update check must always ask the server
  const url = new URL(req.url);
  const path = publicPaths.has(url.pathname) ? url.pathname : url.pathname + '.html';
  if (url.pathname.endsWith('/version.json') || !publicPaths.has(path)) return;
  // network first (so new versions show up right away), cache when offline or slow
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const appPath = new URL('./', self.registration.scope).pathname;
      const isAppEntry = url.pathname === appPath || url.pathname === `${appPath}index.html`;
      const key = isAppEntry ? 'index.html' : path;
      const cached = await cache.match(key, { ignoreSearch: true });
      const network = fetch(req, { cache: 'no-cache' }).then((res) => {
        if (res.ok && !res.redirected && res.type === 'basic' && !url.search &&
            !/no-store|private/i.test(res.headers.get('Cache-Control') || '')) {
          cache.put(key, res.clone()).catch(error => console.warn('Cache', error));
        }
        return res;
      });
      if (!cached) return network;
      const slow = new Promise((r) => setTimeout(() => r(cached), 3000));
      return Promise.race([network.catch(() => cached), slow]);
    }),
  );
});

importScripts('js/shared/share-target.js');

// ---------- notifications ----------
importScripts('js/shared/notify-rules.js');
const ICON = 'assets/icons/icon-192.png';

// read the app's IndexedDB (same database the app writes)
function idb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('catatan-belanja', 2);
    r.onupgradeneeded = () => { r.transaction.abort(); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
async function readData() {
  const db = await idb();
  const t = db.transaction(['transactions', 'kv'], 'readonly');
  const kv = t.objectStore('kv');
  const get = (k) => req(kv.get(k));
  const [items, settings, mbudgets, cats, assets, notified, lang, goals, zakatConfig, owner, startedFree] = await Promise.all([
    req(t.objectStore('transactions').getAll()), get('settings'), get('mbudgets'), get('cats'), get('assets'), get('notified'), get('lang'), get('goals'), get('zakatConfig'), get('cloudOwnerUid'), get('startedFree'),
  ]);
  db.close();
  // This worker only knows the legacy database, not the authenticated account.
  if (owner) return { settings: { notify: false } };
  // The three new Premium-only features are a loopback preview until verified grandfathering is ready.
  const previewPremium = ['localhost','127.0.0.1','telegram-staging.example.invalid'].includes(self.location.hostname);
  return { items: items || [], settings: settings || {}, mbudgets: mbudgets || {}, cats: cats || [], assets: assets || [], goals: goals || [], zakatConfig: previewPremium && startedFree===true ? {} : (zakatConfig || {}), notified: notified || {}, lang: lang || 'id' };
}
async function saveNotified(notified) {
  const db = await idb();
  const t = db.transaction('kv', 'readwrite');
  t.objectStore('kv').put(notified, 'notified');
  await new Promise((r) => { t.oncomplete = r; t.onerror = r; });
  db.close();
}

// background check without a server (Chrome: Periodic Background Sync on an installed app)
async function backgroundCheck() {
  const data = await readData();
  if (!data.settings.notify) return;
  // skip if the app is open and visible: it shows its own notifications
  const open = await self.clients.matchAll({ type: 'window' });
  if (open.some((c) => c.visibilityState === 'visible')) return;
  const fresh = self.NotifyRules.compute(data).filter((n) => !data.notified[n.key]);
  for (const n of fresh) {
    data.notified[n.key] = Date.now();
    await self.registration.showNotification(n.title, { body: n.body, tag: n.key, data: { url: n.url }, icon: ICON, badge: ICON });
  }
  if (fresh.length) await saveNotified(data.notified);
}
self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'daily-check') e.waitUntil(backgroundCheck());
});

// push from the server (Firebase Cloud Messaging)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: e.data && e.data.text() }; }
  const n = d.data || d.notification || d;
  e.waitUntil(self.registration.showNotification(n.title || 'Ragad', {
    body: n.body || '', tag: n.tag || n.key || undefined, data: { url: n.url || '#home' }, icon: ICON, badge: ICON,
  }));
});

// tapping a notification opens the app on the right page
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = e.notification.data?.url;
  const url = typeof target === 'string' && /^#[a-z]+$/.test(target) ? target : '#home';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = wins.find((w) => new URL(w.url).pathname.startsWith(new URL(self.registration.scope).pathname));
    if (app) { await app.focus(); app.postMessage({ type: 'open', url: url.replace(/^#/, '') }); return; }
    await self.clients.openWindow(new URL(url, self.registration.scope).href);
  })());
});
