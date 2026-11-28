// IndexedDB storage for transactions. Everything stays in this browser.
const DB_NAME = 'catatan-belanja';
const STORE = 'transactions';

let dbPromise;
function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: 'id' });
      store.createIndex('date', 'date');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const store = t.objectStore(STORE);
    let result;
    Promise.resolve(fn(store)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export function getAll() {
  return tx('readonly', (s) => new Promise((res) => { s.getAll().onsuccess = (e) => res(e.target.result); }));
}
export const put = (item) => tx('readwrite', (s) => { s.put(item); });
export const putMany = (items) => tx('readwrite', (s) => { for (const i of items) s.put(i); });
export const remove = (id) => tx('readwrite', (s) => { s.delete(id); });
export const clear = () => tx('readwrite', (s) => { s.clear(); });

/** Ask the browser not to evict our data under storage pressure. */
export async function persist() {
  try { return await navigator.storage?.persist?.(); } catch { return false; }
}
