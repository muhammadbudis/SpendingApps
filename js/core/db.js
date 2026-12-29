import { demo } from '../config/demo.js';
// IndexedDB storage. Transactions in "transactions", settings/budgets/wallets in "kv".
// Everything stays in this browser.
const DB_NAME = demo ? 'ragad-preview-v1' : 'catatan-belanja';
const TX = 'transactions';
const KV = 'kv';

let activeName = DB_NAME;
const connections = new Map();
const namespaceName = (namespace = '') => {
  const suffix = encodeURIComponent(String(namespace));
  return suffix ? `${DB_NAME}-${suffix}` : DB_NAME;
};
function open(name = activeName) {
  if (!connections.has(name)) connections.set(name, new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TX)) db.createObjectStore(TX, { keyPath: 'id' }).createIndex('date', 'date');
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => {
        req.result.close();
        connections.delete(name);
      };
      resolve(req.result);
    };
    req.onerror = () => {
      connections.delete(name);
      reject(req.error);
    };
  }));
  return connections.get(name);
}

async function runIn(name, store, mode, fn) {
  const db = await open(name);
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    let r;
    try {
      r = fn(s);
    } catch (error) {
      t.abort();
      reject(error);
      return;
    }
    if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
const run = (store, mode, fn) => runIn(activeName, store, mode, fn);

export function useNamespace(namespace = '') {
  activeName = namespaceName(namespace);
}

// The original local ledger can still contain a copy of the first owner's data.
export async function signedOutNamespace() {
  return (await getKVInNamespace('', 'cloudOwnerUid')) ? 'guest' : '';
}

// A synchronous cloning error must also roll back earlier requests, including clear().
export async function commitLedger(items, { replace = false, meta = {}, insertOnly = false } = {}) {
  const name = activeName;
  const db = await open(name);
  if (name !== activeName) throw new Error('Ruang data berubah.');
  return new Promise((resolve, reject) => {
    const tx = db.transaction([TX, KV], 'readwrite');
    const ledger = tx.objectStore(TX);
    const settings = tx.objectStore(KV);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('Penyimpanan dibatalkan.'));
    try {
      if (replace) ledger.clear();
      for (const item of items) {
        if (insertOnly) ledger.add(item);
        else ledger.put(item);
      }
      for (const [key, value] of Object.entries(meta)) settings.put(value, key);
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

// Do not overwrite a budget created in another tab during onboarding.
export async function insertFirstBudget(month, entry) {
  const name = activeName;
  const db = await open(name);
  if (name !== activeName) throw new Error('Workspace changed');
  return new Promise((resolve, reject) => {
    const tx = db.transaction(KV, 'readwrite');
    const store = tx.objectStore(KV);
    const request = store.get('mbudgets');
    let budgets;
    request.onsuccess = () => {
      budgets = request.result || {};
      if (name !== activeName || Object.keys(budgets[month] || {}).length) return tx.abort();
      budgets[month] = entry;
      store.put(budgets, 'mbudgets');
    };
    tx.oncomplete = () => resolve(budgets);
    tx.onabort = () => reject(tx.error || new Error('Budget changed'));
  });
}

export const getById = (id) => run(TX, 'readonly', (s) => s.get(id));
export const getAll = () => run(TX, 'readonly', (s) => s.getAll());
export const getAllInNamespace = (namespace = '') => runIn(namespaceName(namespace), TX, 'readonly', (s) => s.getAll());
export const put = (item) => run(TX, 'readwrite', (s) => { s.put(item); });
export const putMany = (items) => run(TX, 'readwrite', (s) => { for (const i of items) s.put(i); });
export const putManyInNamespace = (namespace, items) => runIn(namespaceName(namespace), TX, 'readwrite', (s) => { for (const i of items) s.put(i); });
export const remove = (id) => run(TX, 'readwrite', (s) => { s.delete(id); });
export const clear = () => run(TX, 'readwrite', (s) => { s.clear(); });
export const putInNamespace = (namespace, item) => runIn(namespaceName(namespace), TX, 'readwrite', (s) => { s.put(item); });
export const removeInNamespace = (namespace, id) => runIn(namespaceName(namespace), TX, 'readwrite', (s) => { s.delete(id); });

export const getKV = (key) => run(KV, 'readonly', (s) => s.get(key));
export const setKV = (key, value) => run(KV, 'readwrite', (s) => { s.put(value, key); });
export const getKVInNamespace = (namespace, key) => runIn(namespaceName(namespace), KV, 'readonly', (s) => s.get(key));
export const setKVInNamespace = (namespace, key, value) => runIn(namespaceName(namespace), KV, 'readwrite', (s) => { s.put(value, key); });
export async function claimKVInNamespace(namespace, key, value) {
  const db = await open(namespaceName(namespace));
  return new Promise((resolve, reject) => {
    const tx = db.transaction(KV, 'readwrite');
    const store = tx.objectStore(KV);
    let claimed;
    const request = store.get(key);
    request.onsuccess = () => {
      claimed = request.result;
      if (claimed === undefined) {
        claimed = value;
        store.put(value, key);
      }
    };
    tx.oncomplete = () => resolve(claimed);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Ask the browser not to evict our data under storage pressure. */
export async function persist() {
  try { return await navigator.storage?.persist?.(); } catch { return false; }
}

// Commit the schedule cursor and its expenses together, including across tabs.
export const workspaceKey = () => activeName;
export async function updateAutomation(change, shouldRun) {
  const name = activeName;
  const db = await open(name);
  return new Promise((resolve, reject) => {
    const tx = db.transaction([KV, TX], 'readwrite');
    const kv = tx.objectStore(KV);
    const ledger = tx.objectStore(TX);
    const request = kv.get('automation');
    let result;
    request.onsuccess = () => {
      const rules = request.result || [];
      if (!shouldRun(rules)) return;
      const items = ledger.getAll();
      items.onsuccess = () => {
        if (activeName !== name) return tx.abort();
        result = change(rules, items.result);
        for (const item of result.added) ledger.add(item);
        if (result.changed) kv.put(rules, 'automation');
      };
    };
    tx.oncomplete = () => resolve(name === activeName && result);
    tx.onabort = () => reject(tx.error || new Error('Ruang berubah'));
  });
}
