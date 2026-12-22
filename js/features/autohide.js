// Auto-hide amounts after inactivity or when the app goes to background.
import { t as tr } from '../core/i18n.js';
import { state } from '../core/state.js';
import { $ } from '../core/utils.js';
import { closeDrawer } from '../ui/navigation.js';
import { render } from '../ui/shell.js';

// ---------- auto-hide ----------
export let autoHideTimer = null;
export const hideDelay = () => Math.max(5, Number(state.settings.autoHideSec) || 30);
export const delayLabel = (s) => (s >= 60 ? tr('{n} menit', { n: s / 60 }) : tr('{n} detik', { n: s }));
export function hideNow() {
  clearTimeout(autoHideTimer);
  if (state.settings.autoHide && state.revealed) { state.revealed = false; render(); if (!$('#drawer').hidden) closeDrawer(); }
}
export function armAutoHide() {
  clearTimeout(autoHideTimer);
  if (!state.settings.autoHide || !state.revealed) return;
  autoHideTimer = setTimeout(hideNow, hideDelay() * 1000);
}
export function initAutoHide() {
  state.revealed = !state.settings.autoHide;
  let last = 0;
  const poke = () => { const n = Date.now(); if (n - last > 1000) { last = n; armAutoHide(); } };
  ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach((ev) => window.addEventListener(ev, poke, { passive: true }));
  // hide straight away when the app goes to the background or the screen turns off
  const cover = () => {
    if (state.settings.autoHide) document.documentElement.classList.add('privacy-cover');
    hideNow();
  };
  const restore = () => {
    if (!document.hidden) document.documentElement.classList.remove('privacy-cover');
  };
  document.addEventListener('visibilitychange', () => document.hidden ? cover() : restore());
  window.addEventListener('pagehide', cover);
  window.addEventListener('pageshow', restore);
  document.addEventListener('freeze', cover);
  document.addEventListener('resume', restore);
}
