import {demo} from '../config/demo.js';
// Device-only counters. Workspace-scoped. No amounts, error messages or event payloads.
import { workspaceKey } from '../core/db.js';
export function eventCount(name) {
  if(demo) return;
  try {
    const key = 'ragad-metrics:' + workspaceKey();
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    const now = Date.now();
    if (!data.firstOpen) data.firstOpen = now;
    if (name === 'app_opened') {
      const day = Math.floor((now - data.firstOpen) / 86400000);
      if (day === 1 || day === 7) data['retained_d' + day] = true;
    }
    if (name === 'purchase_previewed') data.activatedAt ??= now;
    if (data.activatedAt && ['week_review_opened','purchase_previewed','transaction_saved','budget_saved'].includes(name)) {
      const day = Math.floor((now-data.activatedAt)/86400000);
      if (day === 1 || day === 7) data['active_d'+day] = true;
    }
    if (name === 'first_transaction_created')
      data.activationSeconds ??= Math.round((now - (data.loginAt || data.firstOpen)) / 1000);
    if (name === 'signed_in') data.loginAt ??= now;
    data[name] = (data[name] || 0) + 1;
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    /* Metrics must never block saving a transaction. */
  }
}
export function monitor() {
  eventCount('app_opened');
  window.addEventListener('error', () => eventCount('runtime_error'));
  window.addEventListener('unhandledrejection', () => eventCount('async_error'));
}
