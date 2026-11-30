// Making sure a new release actually reaches the phone / laptop.
// version.json (root) holds the version on the server. When it differs from the running VERSION, the app
// throws away its offline copy (service worker + caches) and reloads once, so the new files are used.
import { VERSION } from '../core/utils.js';

const GUARD = 'updateReloadedFor';

export async function hardReload() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = (await self.caches?.keys?.()) || [];
    await Promise.all(keys.filter((k) => !k.startsWith('receipt-ocr')).map((k) => caches.delete(k)));
  } catch (e) { console.warn('update', e); }
  location.reload();
}

/** returns the server version, or '' when it could not be read */
export async function serverVersion() {
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return '';
    const v = (await r.json())?.version;
    return typeof v === 'string' ? v : '';
  } catch { return ''; }
}

/** automatic check: reload at most once per new version */
export async function checkUpdate() {
  const v = await serverVersion();
  if (!v || v === VERSION) return false;
  if (sessionStorage.getItem(GUARD) === v) return false; // already tried, don't loop
  sessionStorage.setItem(GUARD, v);
  await hardReload();
  return true;
}
