// IndexedDB storage. Transactions in "transactions", settings/budgets/wallets in "kv".
// Everything stays in this browser.
const DB_NAME = 'catatan-belanja';
const TX = 'transactions';
const KV = 'kv';

let dbPromise;
function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TX)) db.createObjectStore(TX, { keyPath: 'id' }).createIndex('date', 'date');
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    const r = fn(s);
    if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const getAll = () => run(TX, 'readonly', (s) => s.getAll());
export const put = (item) => run(TX, 'readwrite', (s) => { s.put(item); });
export const putMany = (items) => run(TX, 'readwrite', (s) => { for (const i of items) s.put(i); });
export const remove = (id) => run(TX, 'readwrite', (s) => { s.delete(id); });
export const clear = () => run(TX, 'readwrite', (s) => { s.clear(); });

export const getKV = (key) => run(KV, 'readonly', (s) => s.get(key));
export const setKV = (key, value) => run(KV, 'readwrite', (s) => { s.put(value, key); });

/** Ask the browser not to evict our data under storage pressure. */
export async function persist() {
  try { return await navigator.storage?.persist?.(); } catch { return false; }
}
