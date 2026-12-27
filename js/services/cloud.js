import { demo } from '../config/demo.js';
// Optional cloud sync with Google sign-in (Firebase Auth + Cloud Firestore).
// Enabled when there is a Firebase web config: either in js/config/firebase-config.js (all devices),
// or pasted in the app (stored on this device; a "link sambungan" carries it to other devices). Data layout:
//   users/{uid}/transactions/{id}             personal data and family-private transactions
//   families/{familyId}/transactions/{id}     shared workspace data
// The browser keeps its own IndexedDB copy, so the app still works offline.
import { firebaseConfig as fileConfig, vapidKey } from '../config/firebase-config.js';
import { eventCount } from '../services/metrics.js';
import { duplicateIds, uniqueById } from '../core/dedupe.js';
import { newOnly } from '../core/model.js';

// ----- config: file first, else the one pasted in the app -----
const LS_KEY = 'firebaseConfig';
const FIELDS = {
  apiKey: /^AIza[\w-]{30,45}$/,
  // Allow *.firebaseapp.com or a strict lowercase custom domain (e.g. ragad.id / auth.ragad.id).
  authDomain: /^(?:[a-z0-9-]+\.firebaseapp\.com|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})$/,
  projectId: /^[a-z0-9-]{4,40}$/,
  appId: /^1:\d{5,20}:web:[a-f0-9]{6,40}$/,
  storageBucket: /^[a-z0-9.-]{4,80}$/,
  messagingSenderId: /^\d{5,20}$/,
  measurementId: /^G-[A-Z0-9]{4,15}$/,
};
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
const firebaseConfig = demo ? null : parseConfig(fileConfig || {}) || storedConfig();
export const configSource = () => (parseConfig(fileConfig || {}) ? 'file' : storedConfig() ? 'device' : '');
export function saveConfig(cfg) { localStorage.setItem(LS_KEY, JSON.stringify(cfg)); }
export function forgetConfig() { localStorage.removeItem(LS_KEY); }
export const projectId = () => firebaseConfig?.projectId || '';
export const authDomain = () => firebaseConfig?.authDomain || '';
const cleanErr = (msg) => String(msg || '').replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?$/i, '').trim();
export function authErrorMessage(err, lang = 'id') {
  const code = err?.code || '';
  const map = {
    'auth/popup-blocked': ['Izinkan pop-up untuk Ragad, lalu coba lagi.', 'Allow pop-ups for Ragad and retry.'],
    'auth/popup-closed-by-user': ['Jendela Google ditutup. Pilih Lanjut dengan Google untuk mencoba lagi.', 'The Google window was closed. Choose Continue with Google to try again.'],
    'auth/cancelled-popup-request': ['Permintaan masuk dibatalkan. Silakan coba lagi.', 'Sign-in request was cancelled. Please try again.'],
    'auth/unauthorized-domain': ['Login belum tersedia di alamat ini. Buka ragad.id untuk masuk.', 'Sign-in is unavailable on this domain. Open ragad.id to sign in.'],
    'auth/network-request-failed': ['Periksa koneksi internet lalu coba masuk kembali.', 'Check your internet connection and try signing in again.'],
    'auth/too-many-requests': ['Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.', 'Too many attempts. Please wait a moment and try again.'],
    'auth/invalid-email': ['Masukkan alamat email yang valid.', 'Please enter a valid email address.'],
    'auth/operation-not-allowed': ['Masuk lewat email belum diaktifkan. Gunakan Google untuk saat ini.', 'Email sign-in is not enabled yet. Use Google for now.'],
    'auth/invalid-action-code': ['Tautan masuk tidak valid atau sudah kedaluwarsa. Minta tautan baru.', 'This sign-in link is invalid or expired. Request a new link.'],
    'auth/expired-action-code': ['Tautan masuk sudah kedaluwarsa. Minta tautan baru.', 'This sign-in link has expired. Request a new link.'],
    'auth/user-disabled': ['Akun ini dinonaktifkan. Hubungi dukungan Ragad.', 'This account is disabled. Contact Ragad support.'],
    'auth/email-already-in-use': ['Email ini sudah terdaftar. Silakan masuk.', 'This email is already registered. Please sign in.'],
    'auth/account-exists-with-different-credential': ['Email ini terhubung dengan metode masuk lain. Gunakan Google.', 'This email uses a different sign-in method. Try Google.'],
  };
  const pair = map[code] || ['Belum berhasil masuk. Coba lagi atau mulai di perangkat ini.', 'Sign-in did not finish. Retry or start on this device.'];
  return lang === 'en' ? pair[1] : pair[0];
}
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
  if (!confirm(`Hubungkan Ragad ke proyek Firebase “${cfg.projectId}”? Setelah login, data lokal dapat tersinkron ke proyek ini.`)) return false;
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
let family = null;
let workspace = 'personal';
const workspaceKey = (uid) => `ragadWorkspace:${uid}`;

export const familyRulesEnabled = false;
export const enabled = () => !!(firebaseConfig && firebaseConfig.apiKey);
export const currentUser = () => user;
export const getStatus = () => ({ status, error: lastError, user });
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => { try { fn(getStatus()); } catch {} });
const setStatus = (s, err = '') => { if (s==='error' && status!=='error') eventCount('cloud_error'); status = s; lastError = err; emit(); };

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

const EMAIL_STORE_KEY = 'ragadEmailLink';
const EMAIL_COOLDOWN_KEY = 'ragadEmailCooldown';
const EMAIL_COOLDOWN_MS = 60000;
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
let pendingEmailLink = false;

export const hasPendingEmailLink = () => pendingEmailLink;
export const emailCooldownLeft = () => {
  try {
    const until = Number(localStorage.getItem(EMAIL_COOLDOWN_KEY) || 0);
    return Math.max(0, Math.ceil((until - Date.now()) / 1000));
  } catch { return 0; }
};
export const startEmailCooldown = () => {
  try { localStorage.setItem(EMAIL_COOLDOWN_KEY, String(Date.now() + EMAIL_COOLDOWN_MS)); } catch {}
};
export const storedEmailForLink = () => {
  try { return sessionStorage.getItem(EMAIL_STORE_KEY) || ''; } catch { return ''; }
};
function scrubAuthParams() {
  try {
    const url = new URL(location.href);
    let changed = false;
    for (const k of ['apiKey', 'oobCode', 'mode', 'lang', 'continueUrl', 'tenantId']) {
      if (url.searchParams.has(k)) { url.searchParams.delete(k); changed = true; }
    }
    if (changed) history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  } catch {}
}

export async function sendEmailLink(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_RX.test(email)) {
    throw Object.assign(new Error('invalid-email'), { code: 'auth/invalid-email' });
  }
  if (emailCooldownLeft() > 0) {
    throw Object.assign(new Error('cooldown'), { code: 'auth/too-many-requests' });
  }
  const { auth, authMod } = await load();
  if (typeof authMod.sendSignInLinkToEmail !== 'function') {
    throw Object.assign(new Error('not-enabled'), { code: 'auth/operation-not-allowed' });
  }
  // Strictly same-origin continue URL to prevent open redirects.
  const continueUrl = `${location.origin}${location.pathname}?start=login`;
  await authMod.sendSignInLinkToEmail(auth, email, { url: continueUrl, handleCodeInApp: true });
  try {
    sessionStorage.setItem(EMAIL_STORE_KEY, email);
    localStorage.setItem(EMAIL_COOLDOWN_KEY, String(Date.now() + EMAIL_COOLDOWN_MS));
  } catch {}
  lastError = '';
}

export async function completeEmailLink(rawEmail) {
  const email = String(rawEmail || storedEmailForLink() || '').trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_RX.test(email)) {
    throw Object.assign(new Error('invalid-email'), { code: 'auth/invalid-email' });
  }
  const { auth, authMod } = await load();
  if (typeof authMod.signInWithEmailLink !== 'function') {
    throw Object.assign(new Error('not-enabled'), { code: 'auth/operation-not-allowed' });
  }
  try {
    await authMod.signInWithEmailLink(auth, email, location.href);
    pendingEmailLink = false;
    try { sessionStorage.removeItem(EMAIL_STORE_KEY); } catch {}
    scrubAuthParams();
    lastError = '';
  } catch (e) {
    if (e?.code === 'auth/invalid-action-code' || e?.code === 'auth/expired-action-code') {
      pendingEmailLink = false;
      scrubAuthParams();
    }
    throw e;
  }
}

export function cancelPendingEmailLink() {
  pendingEmailLink = false;
  try { sessionStorage.removeItem(EMAIL_STORE_KEY); } catch {}
  scrubAuthParams();
  emit();
}

export async function init(appHooks) {
  hooks = appHooks;
  if (!enabled()) { setStatus('off'); return; }
  setStatus('loading'); // until Firebase says whether someone is signed in
  let markReady;
  const ready = new Promise((resolve) => { markReady = resolve; });
  let initialized = false;
  const finishInitialAuth = () => {
    if (initialized) return;
    initialized = true;
    markReady();
  };
  try {
    const { auth, authMod } = await load();
    // Handle passwordless email-link callback without allowing blind cross-device session fixation.
    if (typeof authMod.isSignInWithEmailLink === 'function' && authMod.isSignInWithEmailLink(auth, location.href)) {
      const remembered = storedEmailForLink();
      if (remembered) {
        try {
          await authMod.signInWithEmailLink(auth, remembered, location.href);
          try { sessionStorage.removeItem(EMAIL_STORE_KEY); } catch {}
          scrubAuthParams();
          lastError = '';
        } catch (e) {
          scrubAuthParams();
          setStatus('error', authErrorMessage(e));
        }
      } else {
        pendingEmailLink = true;
      }
    }
    // Resolve the redirect before declaring initial auth complete. Some browsers restore the
    // redirect result after onAuthStateChanged has already reported a signed-out user.
    const redirectResult = authMod.getRedirectResult(auth).then((result) => {
      if (result?.user) lastError = '';
      return result;
    }).catch((e) => {
      setStatus('error', cleanErr(e?.message) || authErrorMessage(e));
      return null;
    });
    authMod.onAuthStateChanged(auth, async (u) => {
      try {
        const redirect = await redirectResult;
        if (!initialized && !u) u = redirect?.user || null;
        user = u;
        const session = ++gen;
        unsub.forEach((f) => f());
        unsub = [];
        if (!u) {
          family = null;
          workspace = 'personal';
          await hooks?.switchWorkspace?.({ family: null, shared: false, uid: null });
          setStatus(status === 'error' ? 'error' : 'signed-out', lastError);
          return;
        }
        const uid = u.uid;
        try {
          await restoreFamily(u, session);
        } catch (error) {
          // A failed profile read must not leave the previous account's ledger active.
          if (session !== gen) return;
          family = null;
          workspace = 'personal';
          await hooks?.switchWorkspace?.({ family, shared: false, uid });
          throw error;
        }
        if (session !== gen) return;
        const inviteId = new URLSearchParams(location.search).get('familyInvite');
        if (inviteId && familyRulesEnabled) {
          try {
            await acceptInvite(inviteId);
          } catch (error) {
            if (session === gen) await hooks?.switchWorkspace?.({ family, shared: workspace === 'family', uid });
            throw error;
          }
          history.replaceState(null, '', location.pathname + location.hash);
          return;
        }
        await hooks?.switchWorkspace?.({ family, shared: workspace === 'family', uid });
        if (session !== gen) return;
        await loadPrivateWallets();
        if (session === gen) startSync();
      } catch (e) {
        setStatus('error', e.message || String(e));
      } finally {
        finishInitialAuth();
      }
    });
    await ready;
  } catch (e) {
    // Use the same local workspace as signed-out startup if the Firebase SDK is offline.
    if (!initialized && !user) {
      await hooks.switchWorkspace({ family: null, shared: false, uid: null });
    }
    setStatus('error', e.message || String(e));
    finishInitialAuth();
  }
}

export async function signIn() {
  const { auth, authMod } = await load();
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    // GitHub Pages cannot proxy Firebase's /__/auth helpers. Redirect sign-in therefore
    // loses its cross-domain storage state in browsers that partition third-party storage.
    // A popup keeps the Firebase helper in a first-party browsing context.
    await authMod.signInWithPopup(auth, provider);
    lastError = '';
  } catch (e) {
    setStatus('error', authErrorMessage(e));
    throw e;
  }
}
export async function signOut() {
  const { auth, authMod } = await load();
  await authMod.signOut(auth);
}

const userTxCol = () => fb.fs.collection(fb.db, 'users', user.uid, 'transactions');
const familyTxCol = () => fb.fs.collection(fb.db, 'families', family.id, 'transactions');
const txCol = () => workspace === 'family' && family ? familyTxCol() : userTxCol();
const metaDoc = () => workspace === 'family' && family
  ? fb.fs.doc(fb.db, 'families', family.id, 'meta', 'state')
  : fb.fs.doc(fb.db, 'users', user.uid, 'meta', 'state');
const syncDoc = () => workspace === 'family' && family
  ? fb.fs.doc(fb.db, 'families', family.id, 'meta', 'sync')
  : fb.fs.doc(fb.db, 'users', user.uid, 'meta', 'sync');
const familyProfileDoc = (uid = user.uid) => fb.fs.doc(fb.db, 'users', uid, 'meta', 'family');
const privateMetaDoc = (uid = user.uid) => fb.fs.doc(fb.db, 'users', uid, 'meta', 'private');
const memberDoc = (id, uid = user.uid) => fb.fs.doc(fb.db, 'families', id, 'members', uid);

async function restoreFamily(u, session) {
  const { fs } = fb;
  if (!familyRulesEnabled) { family=null; workspace='personal'; return; }
  const profile = await fs.getDoc(familyProfileDoc(u.uid));
  let found = null;
  if (profile.exists() && typeof profile.data().familyId === 'string') {
    const id = profile.data().familyId;
    const member = await fs.getDoc(memberDoc(id, u.uid));
    if (member.exists()) {
      const familySnap = await fs.getDoc(fs.doc(fb.db, 'families', id));
      if (familySnap.exists()) found = { id, name: familySnap.data().name || 'Keluarga', role: member.data().role || 'member' };
    }
  }
  if (session !== gen) return;
  family = found;
  workspace = family && localStorage.getItem(workspaceKey(u.uid)) === 'family' ? 'family' : 'personal';
  if (!family) localStorage.removeItem(workspaceKey(u.uid));
}

async function loadPrivateWallets() {
  const session = gen;
  const snap = await fb.fs.getDoc(privateMetaDoc());
  if (session === gen && snap.exists()) await hooks?.setPrivateWallets?.(snap.data().wallets || []);
}

async function switchWorkspace(shared) {
  if (!user || (shared && !family)) throw new Error('Workspace keluarga belum tersedia.');
  workspace = shared ? 'family' : 'personal';
  if (shared) localStorage.setItem(workspaceKey(user.uid), 'family');
  else localStorage.removeItem(workspaceKey(user.uid));
  const session = ++gen;
  unsub.forEach((f) => f());
  unsub = [];
  await hooks?.switchWorkspace?.({ family, shared, uid: user.uid });
  if (session !== gen) return;
  await loadPrivateWallets();
  if (user && session === gen) startSync();
}

export const getFamily = () => family ? { ...family } : null;
export const isFamilyWorkspace = () => workspace === 'family' && !!family;
export const switchFamilyWorkspace = (shared) => switchWorkspace(!!shared);
export async function createFamily(name = '') {
  if (!live()) throw new Error('Masuk dengan Google sebelum membuat workspace keluarga.');
  if (family) throw new Error('Akun ini sudah bergabung dengan workspace keluarga.');
  const cleanName = String(name || '').trim().slice(0, 60) || 'Keluarga';
  const { fs, db } = fb;
  const familyRef = fs.doc(fs.collection(db, 'families'));
  const memberRef = memberDoc(familyRef.id);
  const batch = fs.writeBatch(db);
  batch.set(familyRef, { name: cleanName, ownerUid: user.uid, createdAt: Date.now() });
  batch.set(memberRef, { uid: user.uid, email: user.email || '', role: 'owner', joinedAt: Date.now() });
  batch.set(familyProfileDoc(), { familyId: familyRef.id, updatedAt: Date.now() });
  await batch.commit();
  family = { id: familyRef.id, name: cleanName, role: 'owner' };
  await switchWorkspace(true);
  return getFamily();
}

export async function createInvite(email) {
  if (!isFamilyWorkspace() || family.role !== 'owner') throw new Error('Hanya pemilik workspace yang bisa mengundang anggota.');
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw new Error('Masukkan alamat email yang valid.');
  const { fs, db } = fb;
  const id = crypto.randomUUID();
  await fs.setDoc(fs.doc(db, 'familyInvites', id), {
    familyId: family.id, familyName: family.name, email: normalizedEmail, status: 'pending', invitedBy: user.uid, createdAt: Date.now(),
  });
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('familyInvite', id);
  return url.href;
}

export async function acceptInvite(id) {
  if (!live()) throw new Error('Masuk dengan Google dengan alamat email undangan terlebih dahulu.');
  if (family) throw new Error('Akun ini sudah terhubung ke workspace keluarga.');
  const inviteId = String(id || '');
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(inviteId)) throw new Error('Tautan undangan tidak valid.');
  const { fs, db } = fb;
  const inviteRef = fs.doc(db, 'familyInvites', inviteId);
  const invite = await fs.getDoc(inviteRef);
  if (!invite.exists()) throw new Error('Undangan tidak ditemukan atau sudah dicabut.');
  const data = invite.data();
  if (data.status !== 'pending' || String(data.email).toLowerCase() !== String(user.email || '').toLowerCase()) {
    throw new Error('Undangan ini bukan untuk akun Google yang sedang masuk atau sudah tidak aktif.');
  }
  const batch = fs.writeBatch(db);
  batch.set(memberDoc(data.familyId), { uid: user.uid, email: user.email || '', role: 'member', joinedAt: Date.now(), inviteId });
  batch.set(familyProfileDoc(), { familyId: data.familyId, updatedAt: Date.now() });
  batch.update(inviteRef, { status: 'accepted', acceptedUid: user.uid, acceptedAt: Date.now() });
  await batch.commit();
  family = { id: data.familyId, name: data.familyName || 'Keluarga', role: 'member' };
  await switchWorkspace(true);
  return getFamily();
}

export async function listFamilyMembers() {
  if (!isFamilyWorkspace() || family.role !== 'owner') return [];
  const snap = await fb.fs.getDocs(fb.fs.collection(fb.db, 'families', family.id, 'members'));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}

export async function removeFamilyMember(uid) {
  if (!isFamilyWorkspace() || family.role !== 'owner' || uid === user.uid) throw new Error('Anggota ini tidak bisa dikeluarkan.');
  await fb.fs.deleteDoc(memberDoc(family.id, uid));
}

export async function leaveFamily() {
  if (!isFamilyWorkspace() || !family || family.role !== 'member') throw new Error('Hanya anggota yang bisa keluar dari workspace ini.');
  const batch = fb.fs.writeBatch(fb.db);
  batch.delete(memberDoc(family.id));
  batch.delete(familyProfileDoc());
  await batch.commit();
  family = null;
  workspace = 'personal';
  localStorage.removeItem(workspaceKey(user.uid));
  const session = ++gen;
  unsub.forEach((f) => f());
  unsub = [];
  await hooks?.switchWorkspace?.({ family: null, shared: false, uid: user.uid });
  if (session !== gen) return;
  await loadPrivateWallets();
  if (session === gen) startSync();
}

export async function savePrivateWallets(wallets) {
  const names = [...new Set((Array.isArray(wallets) ? wallets : []).filter((w) => typeof w === 'string').map((w) => w.trim().slice(0, 200)).filter(Boolean))];
  if (hooks?.setPrivateWallets) await hooks.setPrivateWallets(names);
  if (live()) fb.fs.setDoc(privateMetaDoc(), { wallets: names, updatedAt: Date.now() }).catch((e) => setStatus('error', e.message));
}

async function writeBatched(ops, collection = txCol()) {
  const { fs, db } = fb;
  for (let i = 0; i < ops.length; i += 450) {
    const batch = fs.writeBatch(db);
    for (const [kind, id, data] of ops.slice(i, i + 450)) {
      const ref = fs.doc(collection, id);
      if (kind === 'set') batch.set(ref, data); else batch.delete(ref);
    }
    await batch.commit();
  }
}

// ids that were in the cloud the last time this device was fully in sync (per account). A local item that is
// missing from the cloud but listed here was deleted on another device, so it must not be uploaded again.
const idsKey = (uid) => workspace === 'family' && family
  ? `cloudIds:${uid}:family:${family.id}`
  : `cloudIds:${uid}`;
const legacyFamilyIdsKey = (uid) => workspace === 'family' && family ? `cloudIds:${uid}:${family.id}` : '';
function knownIds(uid) {
  try {
    const current = JSON.parse(localStorage.getItem(idsKey(uid)) || 'null');
    if (Array.isArray(current)) return new Set(current);
    const legacy = legacyFamilyIdsKey(uid);
    const previous = legacy ? JSON.parse(localStorage.getItem(legacy) || 'null') : null;
    return Array.isArray(previous) ? new Set(previous) : null;
  } catch { return null; }
}
function saveKnownIds(uid, ids) { try { localStorage.setItem(idsKey(uid), JSON.stringify(ids)); } catch {} }

export const sessionId = () => gen;
let gen = 0; // bumps on every sign-in / sign-out, so callbacks of an old session do nothing

async function startSync() {
  const my = ++gen;
  const uid = user.uid;
  const alive = () => my === gen && user?.uid === uid;
  setStatus('syncing');
  const { fs } = fb;
  try {
    const familyWorkspace = workspace === 'family' && !!family;
    const privateCol = familyWorkspace ? userTxCol() : null;
    // First contact: merge both sides. Remote wins on conflicts. A local-only item is uploaded only when it is
    // really new: not deleted elsewhere (see knownIds) and not the same transaction under another id.
    const [snap, privateSnap, metaSnap, syncSnap] = await Promise.all([
      fs.getDocs(txCol()),
      privateCol ? fs.getDocs(privateCol) : Promise.resolve(null),
      fs.getDoc(metaDoc()),
      fs.getDoc(syncDoc()),
    ]);
    if (!alive()) return;
    const sharedItems = snap.docs
      .map((d) => d.data())
      .filter((item) => !familyWorkspace || item.privacy !== 'private')
      .map((item) => ({ ...item, ...(familyWorkspace ? { privacy: 'shared' } : {}) }));
    const privateItems = privateSnap
      ? privateSnap.docs.map((d) => d.data()).filter((item) => item.privacy === 'private').map((item) => ({ ...item, privacy: 'private' }))
      : [];
    const remote = [...sharedItems, ...privateItems];
    const remoteIds = new Set(remote.map((item) => item.id));
    const known = knownIds(uid);
    const resetAt = syncSnap.exists() && Number.isFinite(syncSnap.data().resetAt) ? syncSnap.data().resetAt : 0;
    const localOnly = uniqueById(hooks.getItems()).filter((t) =>
      !remoteIds.has(t.id) &&
      !(known && known.has(t.id)) &&
      (!resetAt || (Number.isFinite(t.createdAt) && t.createdAt > resetAt)));
    // Recurring and bulk entries have stable IDs. Identical amounts and notes can be intentional.
    const explicit = t => t.id.startsWith('auto-') || t.source === 'bulk';
    const upload = [...localOnly.filter(explicit), ...newOnly(remote, localOnly.filter(t => !explicit(t)))];
    // writes go into Firestore's offline queue at once; don't wait for the server here, or a slow / blocked
    // connection keeps the app on "Menyinkronkan…" with no live updates
    if (familyWorkspace) {
      const sharedUpload = upload.filter((item) => item.privacy !== 'private').map((item) => ({ ...item, privacy: 'shared' }));
      const privateUpload = upload.filter((item) => item.privacy === 'private');
      if (sharedUpload.length) writeBatched(sharedUpload.map((t) => ['set', t.id, t]), familyTxCol()).catch((e) => alive() && setStatus('error', e.message));
      if (privateUpload.length) writeBatched(privateUpload.map((t) => ['set', t.id, t]), userTxCol()).catch((e) => alive() && setStatus('error', e.message));
    } else if (upload.length) {
      writeBatched(upload.map((t) => ['set', t.id, t]), userTxCol()).catch((e) => alive() && setStatus('error', e.message));
    }
    if (metaSnap.exists()) await hooks.setMeta(metaSnap.data(), true);
    else fs.setDoc(metaDoc(), hooks.getMeta()).catch((e) => alive() && setStatus('error', e.message));
    if (!alive()) return;

    // Apply snapshots one at a time, always the newest; status comes from the newest snapshot right away.
    // (v6.4.1 awaited the slow local save before setting the status, so an older "from cache" snapshot could
    // finish last and leave the status on "Menyinkronkan…" for good.)
    let next = null, busy = false, cleaned = false;
    let latestShared = sharedItems;
    let latestPrivate = privateItems;
    let sharedInSync = false;
    let privateInSync = !familyWorkspace;
    const updateSnapshot = (kind, snapshot) => {
      const docs = snapshot.docs.map((d) => d.data());
      if (kind === 'private') latestPrivate = docs.filter((item) => item.privacy === 'private').map((item) => ({ ...item, privacy: 'private' }));
      else latestShared = docs
        .filter((item) => !familyWorkspace || item.privacy !== 'private')
        .map((item) => ({ ...item, ...(familyWorkspace ? { privacy: 'shared' } : {}) }));
      const changes = snapshot.docChanges();
      const ownWritesOnly = snapshot.metadata.hasPendingWrites && changes.every((c) => c.doc.metadata.hasPendingWrites);
      if (changes.length && !ownWritesOnly) {
        next = [...latestShared, ...latestPrivate];
        apply();
      }
      const inSync = !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;
      if (kind === 'private') privateInSync = inSync;
      else sharedInSync = inSync;
      if (sharedInSync && privateInSync) {
        saveKnownIds(uid, [...new Set([...latestShared, ...latestPrivate].map((item) => item.id))]);
      }
      setStatus(sharedInSync && privateInSync ? 'synced' : !navigator.onLine ? 'offline' : 'syncing');
    };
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
      updateSnapshot('shared', s);
      // once per session: remove copies that earlier versions uploaded twice
      if (!cleaned) {
        cleaned = true;
        const extra = duplicateIds(s.docs.map((d) => d.data()).filter((item) => !familyWorkspace || item.privacy !== 'private'));
        if (extra.length) {
          console.info(`sync: removing ${extra.length} duplicate transactions`);
          writeBatched(extra.map((id) => ['del', id])).catch((e) => alive() && setStatus('error', e.message));
        }
      }
    }, (e) => alive() && setStatus('error', e.message)));
    if (familyWorkspace) {
      unsub.push(fs.onSnapshot(privateCol, { includeMetadataChanges: true }, (s) => {
        if (alive()) updateSnapshot('private', s);
      }, (e) => alive() && setStatus('error', e.message)));
    }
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
export async function put(item, existing = null) {
  if (!live()) return false;
  try {
    if (!isFamilyWorkspace()) { await fb.fs.setDoc(fb.fs.doc(userTxCol(), item.id), item); return true; }
    const privateItem = item.privacy === 'private';
    const target = privateItem ? userTxCol() : familyTxCol();
    const other = privateItem ? familyTxCol() : userTxCol();
    if ((privateItem && existing && existing.privacy !== 'private') || (!privateItem && existing?.privacy === 'private')) {
      const batch = fb.fs.writeBatch(fb.db);
      batch.set(fb.fs.doc(target, item.id), item);
      batch.delete(fb.fs.doc(other, existing.id));
      await batch.commit();
    } else await writeBatched([['set', item.id, item]], target);
    return true;
  } catch (e) { setStatus('error', e.message); return false; }
}
export async function putMany(items) {
  if (!live() || !items.length) return true;
  try {
    if (!isFamilyWorkspace()) await writeBatched(items.map((t) => ['set', t.id, t]), userTxCol());
    else {
      const shared = items.filter((t) => t.privacy !== 'private');
      const privateItems = items.filter((t) => t.privacy === 'private');
      const personal = userTxCol();
      if (shared.length) await writeBatched(shared.map((t) => ['set', t.id, { ...t, privacy: 'shared' }]), familyTxCol());
      if (privateItems.length) await writeBatched(privateItems.map((t) => ['set', t.id, t]), personal);
    }
    return true;
  }
  catch (e) { setStatus('error', e.message); return false; }
}
export async function remove(id, existing = null) {
  if (!live()) return;
  const col = isFamilyWorkspace() && existing?.privacy === 'private' ? userTxCol() : txCol();
  await fb.fs.deleteDoc(fb.fs.doc(col, id)).catch((e) => setStatus('error', e.message));
}
export async function replaceAll(items) {
  if (!live()) return false;
  try {
    const session = gen;
    const shared = isFamilyWorkspace();
    const collection = txCol();
    const uid = user.uid;
    const snap = await fb.fs.getDocs(collection);
    if (session !== gen) return false;
    // Family replacement never touches users/{uid}/transactions.
    const entries = shared ? items.filter(t => t.privacy !== 'private').map(t => ({ ...t, privacy: 'shared' })) : items;
    const keep = new Set(entries.map(t => t.id));
    await writeBatched([
      ...entries.map(t => ['set', t.id, t]),
      ...snap.docs.filter(d => !keep.has(d.id)).map(d => ['del', d.id])
    ], collection);
    if (session !== gen) return false;
    saveKnownIds(uid, [...keep]);
    return true;
  } catch (e) { setStatus('error', e.message); return false; }
}
export async function resetAll() {
  if (!live()) return false;
  const emptyMeta = { budgets: {}, budgetFunds: {}, budgetDebtPlans: {}, budgetCaps: {}, mbudgets: {}, budgetSubs: {}, tagGroups: [], cats: [], wallets: [], goals: [], assets: [], zakatConfig: { goldPricePerGram: 0, deductibleDebt: 0, otherZakatableAssets: 0, haulStart: '', fitrahPeople: 1, fitrahRiceKg: 2.5, fitrahRate: 0, fitrahEidDate: '', fitrahPrayerTime: '', fitrahReminderEnabled: true }, familyData: { events: [], maintenance: [], moments: [], journal: [], links: [] }, updatedAt: Date.now() };
  try {
    const session = gen;
    clearTimeout(metaTimer);
    await fb.fs.setDoc(syncDoc(), { resetAt: Date.now() }, { merge: true });
    if (session !== gen || !(await replaceAll([])) || session !== gen) return false;
    await fb.fs.setDoc(metaDoc(), emptyMeta);
    if (session !== gen) return false;
    await hooks.setMeta(emptyMeta, true);
    return true;
  } catch (e) { setStatus('error', e.message); return false; }
}
let metaTimer;
export function saveMeta() {
  if (!live()) return;
  clearTimeout(metaTimer);
  const session = gen;
  const doc = metaDoc();
  metaTimer = setTimeout(() => {
    if (session !== gen || !live()) return;
    fb.fs.setDoc(doc, hooks.getMeta()).catch(e => {
      if (session === gen) setStatus('error', e.message);
    });
  }, 400);
}

// ----- push notifications (Firebase Cloud Messaging) -----
// The GitHub Actions job in .github/workflows/push-notifications.yml 
// (pushUsers/{uid}) and sends notifications to the saved tokens, even when the app is closed.
const pushDoc = () => fb.fs.doc(fb.db, 'pushUsers', user.uid);
const pushRulesEnabled = false;
export const pushConfigured = () => pushRulesEnabled && enabled() && !!vapidKey;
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
