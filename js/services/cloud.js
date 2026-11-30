// Optional cloud sync with Google sign-in (Firebase Auth + Cloud Firestore).
// Enabled when there is a Firebase web config: either in js/config/firebase-config.js (all devices),
// or pasted in the app (stored on this device; a "link sambungan" carries it to other devices). Data layout:
//   users/{uid}/transactions/{id}   one document per transaction
//   users/{uid}/meta/state          budgets, wallets, goals, assets
// The browser keeps its own IndexedDB copy, so the app still works offline.
import { firebaseConfig as fileConfig, vapidKey } from '../config/firebase-config.js';
import { duplicateIds, uniqueById } from '../core/dedupe.js';
import { newOnly } from '../core/model.js';

// ----- config: file first, else the one pasted in the app -----
const LS_KEY = 'firebaseConfig';
const FIELDS = { apiKey: /^AIza[\w-]{30,45}$/, authDomain: /^[a-z0-9-]+\.firebaseapp\.com$/, projectId: /^[a-z0-9-]{4,40}$/, appId: /^1:\d{5,20}:web:[a-f0-9]{6,40}$/, storageBucket: /^[a-z0-9.-]{4,80}$/, messagingSenderId: /^\d{5,20}$/, measurementId: /^G-[A-Z0-9]{4,15}$/ };
// accept the snippet as Firebase shows it ("const firebaseConfig = { apiKey: "...", ... };"), JSON, or a plain object;
// keep only known fields with the expected shape, so nothing else can ride along
export function parseConfig(input) {
  let obj = input;
  if (typeof input === 'string') {
    obj = {};
    for (const k of Object.keys(FIELDS)) {
      const m = input.match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`));
      if (m) obj[k] = m[1].trim();
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const out = {};
  for (const [k, rx] of Object.entries(FIELDS)) if (typeof obj[k] === 'string' && rx.test(obj[k])) out[k] = obj[k];
  return out.apiKey && out.authDomain && out.projectId && out.appId ? out : null;
}
function storedConfig() {
  try { return parseConfig(JSON.parse(localStorage.getItem(LS_KEY) || 'null')); } catch { return null; }
}
const firebaseConfig = parseConfig(fileConfig || {}) || storedConfig();
export const configSource = () => (parseConfig(fileConfig || {}) ? 'file' : storedConfig() ? 'device' : '');
export function saveConfig(cfg) { localStorage.setItem(LS_KEY, JSON.stringify(cfg)); }
export function forgetConfig() { localStorage.removeItem(LS_KEY); }
export const projectId = () => firebaseConfig?.projectId || '';
// a link that sets up another device: the config travels in the #hash, which is never sent to a server
export const setupLink = () => (firebaseConfig ? `${location.origin}${location.pathname}#fb=${btoa(JSON.stringify(firebaseConfig)).replace(/=+$/, '')}` : '');
// called once at start: take a config from "#fb=..." if present; returns true when the page should reload
export function takeConfigFromLink() {
  const m = location.hash.match(/^#fb=([A-Za-z0-9+/_-]+)/);
  if (!m) return false;
  let cfg = null;
  try { cfg = parseConfig(JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')))); } catch {}
  history.replaceState(null, '', location.pathname + location.search);
  if (!cfg || configSource() === 'file') return false;
  saveConfig(cfg);
  return true;
}

const V = '10.12.2';
const CDN = `https://www.gstatic.com/firebasejs/${V}`;

let fb = null; // loaded SDK pieces
let user = null;
let unsub = [];
const listeners = new Set();
let status = 'off'; // off | loading | signed-out | syncing | synced | offline | error
let lastError = '';
let hooks = null; // provided by the app: { getItems, setItems, getMeta, setMeta }

export const enabled = () => !!(firebaseConfig && firebaseConfig.apiKey);
export const currentUser = () => user;
export const getStatus = () => ({ status, error: lastError, user });
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => { try { fn(getStatus()); } catch {} });
const setStatus = (s, err = '') => { status = s; lastError = err; emit(); };

async function load() {
  if (fb) return fb;
  const [app, auth, fs] = await Promise.all([
    import(`${CDN}/firebase-app.js`),
    import(`${CDN}/firebase-auth.js`),
    import(`${CDN}/firebase-firestore.js`),
  ]);
  const a = app.initializeApp(firebaseConfig);
  let db;
  try {
    // auto long polling: some mobile networks / proxies break Firestore's streaming connection, which also
    // shows up as "Menyinkronkan…" forever
    db = fs.initializeFirestore(a, { experimentalAutoDetectLongPolling: true, localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
  } catch {
    db = fs.getFirestore(a);
  }
  fb = { app: a, auth: auth.getAuth(a), authMod: auth, db, fs };
  return fb;
}

export async function init(appHooks) {
  hooks = appHooks;
  if (!enabled()) { setStatus('off'); return; }
  setStatus('loading'); // until Firebase says whether someone is signed in
  try {
    const { auth, authMod } = await load();
    authMod.getRedirectResult(auth).catch(() => {});
    authMod.onAuthStateChanged(auth, (u) => {
      user = u;
      gen++;
      unsub.forEach((f) => f());
      unsub = [];
      if (u) startSync(); else setStatus(status === 'error' ? 'error' : 'signed-out', lastError);
    });
  } catch (e) {
    setStatus('error', e.message || String(e));
  }
}

export async function signIn() {
  const { auth, authMod } = await load();
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await authMod.signInWithPopup(auth, provider);
  } catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
      await authMod.signInWithRedirect(auth, provider);
    } else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') {
      setStatus('error', e.message);
      throw e;
    }
  }
}
export async function signOut() {
  const { auth, authMod } = await load();
  await authMod.signOut(auth);
}

const txCol = () => fb.fs.collection(fb.db, 'users', user.uid, 'transactions');
const metaDoc = () => fb.fs.doc(fb.db, 'users', user.uid, 'meta', 'state');
const syncDoc = () => fb.fs.doc(fb.db, 'users', user.uid, 'meta', 'sync');

async function writeBatched(ops) {
  const { fs, db } = fb;
  for (let i = 0; i < ops.length; i += 450) {
    const batch = fs.writeBatch(db);
    for (const [kind, id, data] of ops.slice(i, i + 450)) {
      const ref = fs.doc(txCol(), id);
      if (kind === 'set') batch.set(ref, data); else batch.delete(ref);
    }
    await batch.commit();
  }
}

// ids that were in the cloud the last time this device was fully in sync (per account). A local item that is
// missing from the cloud but listed here was deleted on another device, so it must not be uploaded again.
const idsKey = (uid) => `cloudIds:${uid}`;
function knownIds(uid) {
  try { const a = JSON.parse(localStorage.getItem(idsKey(uid)) || 'null'); return Array.isArray(a) ? new Set(a) : null; } catch { return null; }
}
function saveKnownIds(uid, ids) { try { localStorage.setItem(idsKey(uid), JSON.stringify(ids)); } catch {} }

let gen = 0; // bumps on every sign-in / sign-out, so callbacks of an old session do nothing

async function startSync() {
  const my = ++gen;
  const uid = user.uid;
  const alive = () => my === gen && user?.uid === uid;
  setStatus('syncing');
  const { fs } = fb;
  try {
    // First contact: merge both sides. Remote wins on conflicts. A local-only item is uploaded only when it is
    // really new: not deleted elsewhere (see knownIds) and not the same transaction under another id.
    const [snap, metaSnap, syncSnap] = await Promise.all([fs.getDocs(txCol()), fs.getDoc(metaDoc()), fs.getDoc(syncDoc())]);
    if (!alive()) return;
    const remote = snap.docs.map((d) => d.data());
    const remoteIds = new Set(snap.docs.map((d) => d.id));
    const known = knownIds(uid);
    const resetAt = syncSnap.exists() && Number.isFinite(syncSnap.data().resetAt) ? syncSnap.data().resetAt : 0;
    const localOnly = uniqueById(hooks.getItems()).filter((t) =>
      !remoteIds.has(t.id) &&
      !(known && known.has(t.id)) &&
      (!resetAt || (Number.isFinite(t.createdAt) && t.createdAt > resetAt)));
    const upload = newOnly(remote, localOnly);
    // writes go into Firestore's offline queue at once; don't wait for the server here, or a slow / blocked
    // connection keeps the app on "Menyinkronkan…" with no live updates
    if (upload.length) writeBatched(upload.map((t) => ['set', t.id, t])).catch((e) => alive() && setStatus('error', e.message));
    if (metaSnap.exists()) await hooks.setMeta(metaSnap.data(), true);
    else fs.setDoc(metaDoc(), hooks.getMeta()).catch((e) => alive() && setStatus('error', e.message));
    if (!alive()) return;

    // Apply snapshots one at a time, always the newest; status comes from the newest snapshot right away.
    // (v6.4.1 awaited the slow local save before setting the status, so an older "from cache" snapshot could
    // finish last and leave the status on "Menyinkronkan…" for good.)
    let next = null, busy = false, cleaned = false;
    const apply = async () => {
      if (busy) return;
      busy = true;
      while (next && alive()) {
        const items = next; next = null;
        try { await hooks.setItems(items); } catch (e) { console.warn('sync apply', e); }
      }
      busy = false;
    };
    unsub.push(fs.onSnapshot(txCol(), { includeMetadataChanges: true }, (s) => {
      if (!alive()) return;
      const pending = s.metadata.hasPendingWrites;
      const changes = s.docChanges();
      const ownWritesOnly = pending && changes.every((c) => c.doc.metadata.hasPendingWrites);
      if (changes.length && !ownWritesOnly) { next = s.docs.map((d) => d.data()); apply(); }
      const inSync = !s.metadata.fromCache && !pending;
      setStatus(inSync ? 'synced' : s.metadata.fromCache && !navigator.onLine ? 'offline' : 'syncing');
      if (!inSync) return;
      saveKnownIds(uid, s.docs.map((d) => d.id));
      // once per session: remove copies that earlier versions uploaded twice
      if (!cleaned) {
        cleaned = true;
        const extra = duplicateIds(s.docs.map((d) => d.data()));
        if (extra.length) {
          console.info(`sync: removing ${extra.length} duplicate transactions`);
          writeBatched(extra.map((id) => ['del', id])).catch((e) => alive() && setStatus('error', e.message));
        }
      }
    }, (e) => alive() && setStatus('error', e.message)));
    unsub.push(fs.onSnapshot(metaDoc(), async (d) => {
      if (!alive() || d.metadata.hasPendingWrites || !d.exists()) return;
      await hooks.setMeta(d.data(), false);
    }, (e) => alive() && setStatus('error', e.message)));
  } catch (e) {
    if (alive()) setStatus('error', e.message || String(e));
  }
}
// the offline label changes back when the connection returns (Firestore then sends a fresh snapshot)
addEventListener('offline', () => { if (status === 'syncing' || status === 'synced') setStatus('offline'); });
addEventListener('online', () => { if (status === 'offline') setStatus('syncing'); });

// ----- writes from the app (no-ops when signed out) -----
const live = () => !!(user && fb);
export async function put(item) { if (live()) await fb.fs.setDoc(fb.fs.doc(txCol(), item.id), item).catch((e) => setStatus('error', e.message)); }
export async function putMany(items) {
  if (!live() || !items.length) return true;
  try { await writeBatched(items.map((t) => ['set', t.id, t])); return true; }
  catch (e) { setStatus('error', e.message); return false; }
}
export async function remove(id) { if (live()) await fb.fs.deleteDoc(fb.fs.doc(txCol(), id)).catch((e) => setStatus('error', e.message)); }
export async function replaceAll(items) {
  if (!live()) return false;
  try {
    const snap = await fb.fs.getDocs(txCol());
    const keep = new Set(items.map((t) => t.id));
    await writeBatched([
      ...snap.docs.filter((d) => !keep.has(d.id)).map((d) => ['del', d.id]),
      ...items.map((t) => ['set', t.id, t]),
    ]);
    if (!items.length) saveKnownIds(user.uid, []);
    return true;
  } catch (e) { setStatus('error', e.message); return false; }
}
export async function resetAll() {
  if (!live()) return false;
  const emptyMeta = { budgets: {}, mbudgets: {}, budgetSubs: {}, tagGroups: [], cats: [], wallets: [], goals: [], assets: [], zakatConfig: { goldPricePerGram: 0, deductibleDebt: 0, otherZakatableAssets: 0, haulStart: '', fitrahPeople: 1, fitrahRiceKg: 2.5, fitrahRate: 0, fitrahEidDate: '', fitrahPrayerTime: '', fitrahReminderEnabled: true }, familyData: { events: [], maintenance: [], moments: [], journal: [], links: [] }, updatedAt: Date.now() };
  try {
    clearTimeout(metaTimer);
    await fb.fs.setDoc(syncDoc(), { resetAt: Date.now() }, { merge: true });
    if (!(await replaceAll([]))) return false;
    await fb.fs.setDoc(metaDoc(), emptyMeta);
    await hooks.setMeta(emptyMeta, true);
    return true;
  } catch (e) { setStatus('error', e.message); return false; }
}
let metaTimer;
export function saveMeta() {
  if (!live()) return;
  clearTimeout(metaTimer);
  metaTimer = setTimeout(() => fb.fs.setDoc(metaDoc(), hooks.getMeta()).catch((e) => setStatus('error', e.message)), 400);
}

// ----- push notifications (Firebase Cloud Messaging) -----
// The GitHub Actions job in .github/workflows/push-notifications.yml 
// (pushUsers/{uid}) and sends notifications to the saved tokens, even when the app is closed.
const pushDoc = () => fb.fs.doc(fb.db, 'pushUsers', user.uid);
export const pushConfigured = () => enabled() && !!vapidKey;
let pushToken = '';
export const pushActive = () => !!pushToken && live();
export async function enablePush(prefs) {
  if (!pushConfigured()) return { ok: false, reason: 'config' };
  if (!live()) return { ok: false, reason: 'signin' };
  try {
    const m = await import(`${CDN}/firebase-messaging.js`);
    if (!(await m.isSupported())) return { ok: false, reason: 'unsupported' };
    const reg = await navigator.serviceWorker.ready;
    pushToken = await m.getToken(m.getMessaging(fb.app), { vapidKey, serviceWorkerRegistration: reg });
    await savePushPrefs(prefs);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e.message || String(e) };
  }
}
export async function savePushPrefs(prefs) {
  if (!live() || !pushToken) return;
  await fb.fs.setDoc(pushDoc(), {
    kind: 'push', prefs, offsetMin: -new Date().getTimezoneOffset(), updatedAt: Date.now(),
    tokens: fb.fs.arrayUnion(pushToken),
  }, { merge: true }).catch((e) => setStatus('error', e.message));
}
// tell the server which notifications the app already showed, so they are not sent twice
export async function markPushSent(keys) {
  if (!pushActive() || !keys.length) return;
  const sent = Object.fromEntries(keys.map((k) => [k, Date.now()]));
  await fb.fs.setDoc(pushDoc(), { sent }, { merge: true }).catch(() => {});
}
