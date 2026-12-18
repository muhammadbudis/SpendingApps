// Making sure a new release actually reaches the phone / laptop.
// version.json (root) holds the version on the server. When it is newer than the running VERSION, the app
// throws away its offline copy (service worker + caches) and reloads once, so the new files are used.
import { VERSION } from '../core/utils.js';

export const UPDATE_GUARD = 'updateReloadedFor';
const validVersion = value => typeof value === 'string' && /^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(value);

export function isNewer(candidate, current) {
  if (!validVersion(candidate) || !validVersion(current)) return false;
  const previous = current.split('.').map(Number);
  const next = candidate.split('.').map(Number);
  const index = next.findIndex((part, i) => part !== previous[i]);
  return index !== -1 && next[index] > previous[index];
}

export async function hardReload() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
    const scope = new URL('./', location.href).href;
    await Promise.all(regs.filter(r => r.scope === scope).map(r => r.unregister()));
    const keys = (await self.caches?.keys?.()) || [];
    await Promise.all(keys.filter(k => k.startsWith('ragad-shell:' + scope + ':')).map((k) => caches.delete(k)));
  } catch (e) { console.warn('update', e); }
  location.reload();
}

/** returns the server version, or '' when it could not be read */
export async function serverVersion() {
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return '';
    const v = (await r.json())?.version;
    return validVersion(v) ? v : '';
  } catch { return ''; }
}

/** automatic check: reload at most once per new version */
export async function checkUpdate() {
  const v = await serverVersion();
  if (!isNewer(v, VERSION) || document.querySelector('dialog[open]')) return false;
  try {
    if (sessionStorage.getItem(UPDATE_GUARD) === v) return false;
    sessionStorage.setItem(UPDATE_GUARD, v);
  } catch {
    // Without a persistent reload guard, use the manual update action in Settings.
    return false;
  }
  await hardReload();
  return true;
}
