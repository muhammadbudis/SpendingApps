// Optional cloud sync with Google sign-in (Firebase Auth + Cloud Firestore).
// Enabled only when firebase-config.js contains a config. Data layout:
//   users/{uid}/transactions/{id}   one document per transaction
//   users/{uid}/meta/state          budgets, wallets, goals, assets
// The browser keeps its own IndexedDB copy, so the app still works offline.
import { firebaseConfig, vapidKey } from '../config/firebase-config.js';

const V = '10.12.2';
const CDN = `https://www.gstatic.com/firebasejs/${V}`;

let fb = null; // loaded SDK pieces
let user = null;
let unsub = [];
const listeners = new Set();
let status = 'off'; // off | signed-out | syncing | synced | error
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
    db = fs.initializeFirestore(a, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
  } catch {
    db = fs.getFirestore(a);
  }
  fb = { app: a, auth: auth.getAuth(a), authMod: auth, db, fs };
  return fb;
}

export async function init(appHooks) {
  hooks = appHooks;
  if (!enabled()) { setStatus('off'); return; }
  setStatus('signed-out');
  try {
    const { auth, authMod } = await load();
    authMod.getRedirectResult(auth).catch(() => {});
    authMod.onAuthStateChanged(auth, (u) => {
      user = u;
      unsub.forEach((f) => f());
      unsub = [];
      if (u) startSync(); else setStatus('signed-out');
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

async function startSync() {
  setStatus('syncing');
  const { fs } = fb;
  try {
    // First sync: merge both sides by id. Remote wins on conflicts; local-only items are uploaded.
    const [snap, metaSnap] = await Promise.all([fs.getDocs(txCol()), fs.getDoc(metaDoc())]);
    const remote = new Map(snap.docs.map((d) => [d.id, d.data()]));
    const local = hooks.getItems();
    const upload = local.filter((t) => !remote.has(t.id)).map((t) => ['set', t.id, t]);
    if (upload.length) await writeBatched(upload);
    if (metaSnap.exists()) await hooks.setMeta(metaSnap.data(), true);
    else await fs.setDoc(metaDoc(), hooks.getMeta());
    // Live updates from other devices.
    unsub.push(fs.onSnapshot(txCol(), async (s) => {
      if (s.metadata.hasPendingWrites && s.docChanges().every((c) => c.doc.metadata.hasPendingWrites)) return;
      const items = s.docs.map((d) => d.data());
      await hooks.setItems(items);
      setStatus(s.metadata.fromCache ? 'syncing' : 'synced');
    }, (e) => setStatus('error', e.message)));
    unsub.push(fs.onSnapshot(metaDoc(), async (d) => {
      if (d.metadata.hasPendingWrites || !d.exists()) return;
      await hooks.setMeta(d.data(), false);
    }, (e) => setStatus('error', e.message)));
    setStatus('synced');
  } catch (e) {
    setStatus('error', e.message || String(e));
  }
}

// ----- writes from the app (no-ops when signed out) -----
const live = () => !!(user && fb);
export async function put(item) { if (live()) await fb.fs.setDoc(fb.fs.doc(txCol(), item.id), item).catch((e) => setStatus('error', e.message)); }
export async function putMany(items) { if (live() && items.length) await writeBatched(items.map((t) => ['set', t.id, t])).catch((e) => setStatus('error', e.message)); }
export async function remove(id) { if (live()) await fb.fs.deleteDoc(fb.fs.doc(txCol(), id)).catch((e) => setStatus('error', e.message)); }
export async function replaceAll(items) {
  if (!live()) return;
  try {
    const snap = await fb.fs.getDocs(txCol());
    const keep = new Set(items.map((t) => t.id));
    await writeBatched([
      ...snap.docs.filter((d) => !keep.has(d.id)).map((d) => ['del', d.id]),
      ...items.map((t) => ['set', t.id, t]),
    ]);
  } catch (e) { setStatus('error', e.message); }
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
