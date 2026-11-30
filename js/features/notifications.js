// Notifications: decides what to tell the user (via js/shared/notify-rules.js) and shows it
//   - in the app as a toast,
//   - as a phone / desktop notification (service worker),
//   - in the background without a server (Periodic Background Sync, Chrome on installed apps),
//   - from the push server when Firebase push is set up (see SETUP-PUSH.md).
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr, lang } from '../core/i18n.js';
import { state, saveSettings } from '../core/state.js';
import { toast } from '../ui/shell.js';

const ICON = 'assets/icons/icon-192.png';
export const notifyPermission = () => ('Notification' in window ? Notification.permission : 'unsupported');
export const notifyOn = () => !!state.settings.notify && notifyPermission() === 'granted';
export function notifyStatus() {
  const p = notifyPermission();
  if (p === 'unsupported') return 'Browser ini tidak mendukung notifikasi.';
  if (p === 'denied') return 'Diblokir di browser. Izinkan lewat pengaturan situs.';
  if (p === 'granted' && state.settings.notify) return cloud.pushActive() ? 'Aktif, termasuk saat aplikasi ditutup (push)' : 'Aktif di perangkat ini';
  return 'Pengingat transaksi, peringatan anggaran, dan jatuh tempo utang';
}

export async function notify(title, body, tag, url = '#home') {
  if (!notifyOn()) return;
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (reg?.showNotification) await reg.showNotification(title, { body, tag, data: { url }, icon: ICON, badge: ICON });
    else new Notification(title, { body, tag, icon: ICON });
  } catch {}
}

// the settings the push server and the background check need
export const pushPrefs = () => {
  const s = state.settings;
  return { notifyDaily: s.notifyDaily !== false, reminderTime: s.reminderTime || '20:00', budgetAlerts: s.budgetAlerts !== false, alertAt: s.alertAt || 80, notifyLoans: s.notifyLoans !== false, budgetAutoCopy: !!s.budgetAutoCopy, zakat: s.zakat !== false, sedekahPct: s.sedekahPct ?? 2.5, zakatNisab: s.zakatNisab || 0, notifyGoals: s.notifyGoals !== false, savePct: s.savePct ?? 10, notify: notifyOn(), lang };
};

let running = false;
export async function runChecks() {
  const rules = self.NotifyRules;
  if (!rules || running) return;
  running = true;
  try {
    const list = rules.compute({ items: state.items, settings: state.settings, mbudgets: state.mbudgets, cats: state.cats, assets: state.assets, goals: state.goals, zakatConfig: state.zakat, lang });
    const fresh = list.filter((n) => !state.notified[n.key]);
    if (!fresh.length) return;
    for (const n of fresh) state.notified[n.key] = Date.now();
    await db.setKV('notified', state.notified);
    const first = fresh[0];
    toast((first.kind === 'budget' ? '⚠ ' : '🔔 ') + first.title + (fresh.length > 1 ? ` (+${fresh.length - 1})` : ''));
    for (const n of fresh) await notify(n.title, n.body, n.key, n.url);
    cloud.markPushSent(fresh.map((n) => n.key));
  } finally {
    running = false;
  }
}

// background checks without a server: Chrome runs the service worker about once or twice a day
async function registerBackground() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (!reg || !('periodicSync' in reg)) return false;
    const st = await navigator.permissions.query({ name: 'periodic-background-sync' }).catch(() => null);
    if (st && st.state !== 'granted') return false;
    if (notifyOn()) await reg.periodicSync.register('daily-check', { minInterval: 4 * 3600 * 1000 });
    else await reg.periodicSync.unregister('daily-check');
    return true;
  } catch { return false; }
}
export function pushModeText() {
  if (cloud.pushActive()) return 'Push aktif: notifikasi tetap datang walau aplikasi ditutup.';
  if (cloud.pushConfigured()) return 'Masuk dengan Google supaya notifikasi tetap datang walau aplikasi ditutup.';
  if (backgroundSupported()) return 'Notifikasi muncul saat aplikasi dibuka, dan dicek berkala di latar belakang oleh Chrome (aplikasi harus terpasang). Untuk push yang pasti datang saat aplikasi ditutup, aktifkan Firebase (SETUP-PUSH.md).';
  return 'Notifikasi muncul saat aplikasi dibuka. Untuk push saat aplikasi ditutup, aktifkan Firebase (SETUP-PUSH.md).';
}
export const backgroundSupported = () => 'serviceWorker' in navigator && 'PeriodicSyncManager' in window;

// call after any notification setting changes
export async function syncNotifySetup() {
  await db.setKV('lang', lang);
  await registerBackground();
  if (notifyOn() && cloud.pushConfigured() && cloud.getStatus().user) await cloud.enablePush(pushPrefs());
}

export async function enableNotifications() {
  if (notifyPermission() === 'unsupported') return toast(tr('Browser ini tidak mendukung notifikasi.'));
  const p = await Notification.requestPermission();
  state.settings.notify = p === 'granted';
  await saveSettings();
  if (p !== 'granted') { toast(tr('Izin notifikasi ditolak. Aktifkan lewat pengaturan situs di browser.')); return false; }
  await syncNotifySetup();
  notify(tr('Notifikasi aktif'), tr('Anda akan diberi tahu soal transaksi harian, anggaran, dan jatuh tempo utang.'), 'welcome');
  return true;
}

export function initNotifications() {
  db.setKV('lang', lang);
  setTimeout(runChecks, 1200);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) runChecks(); });
  setInterval(() => { if (!document.hidden) runChecks(); }, 15 * 60 * 1000);
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'open') location.hash = e.data.url || 'home'; });
  syncNotifySetup();
  let pushedFor = '';
  cloud.onChange((st) => { if (st.user && notifyOn() && pushedFor !== st.user.uid) { pushedFor = st.user.uid; syncNotifySetup(); } });
}
