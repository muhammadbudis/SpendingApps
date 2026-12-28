import {demo} from '../config/demo.js';
// Slide-out menu, swipe between pages, horizontal sliders.
import { t as tr } from '../core/i18n.js';
import { money } from '../core/format.js';
import { state } from '../core/state.js';
import { $, $$, APP_NAME } from '../core/utils.js';
import { accountChip, bindProfile } from '../features/account.js';
import { alertMonth, overBudgetCount } from '../features/budget-alerts.js';
import { hasBudget } from '../features/budget-model.js';
import { netWorth } from '../pages/assets.js';
import { ic } from './icons.js';
import { route, ROUTES } from './shell.js';

// ---------- horizontal slider with arrow buttons ----------
export function initSlider(el) {
  if (!el) return;
  const wrap = el.parentElement;
  const sync = () => {
    const max = el.scrollWidth - el.clientWidth - 2;
    wrap.classList.toggle('at-start', el.scrollLeft <= 2);
    wrap.classList.toggle('at-end', el.scrollLeft >= max);
  };
  $$('[data-sl]', wrap).forEach((b) => b.onclick = () => el.scrollBy({ left: Number(b.dataset.sl) * el.clientWidth * 0.8, behavior: 'smooth' }));
  el.addEventListener('scroll', sync, { passive: true });
  el.closest('details')?.addEventListener('toggle', sync);
  sync();
}

// ---------- slide-out menu & swipe between pages ----------
export const MENU = [['home', 'home', 'Beranda'], ['summary','calendar','Ringkasan'], ['tx', 'list', 'Transaksi'], ['reports', 'chart', 'Laporan'], ['assets', 'wallet', 'Aset'], ['automation', 'clock', 'Otomasi'], ['budgets', 'target', 'Anggaran'], ['goals', 'flag', 'Target Tabungan'], ['zakat', 'gift', 'Zakat & Kebaikan']];
export const MAIN = MENU.map(([r]) => r);
export function openDrawer() {
  const d = $('#drawer');
  const cur = ROUTES[route].nav;
  const a = ([r, i, l], extra = '') => `<a href="#${r}" ${cur === r ? 'aria-current="page"' : ''}>${ic(i)}<span>${tr(l)}</span>${extra}</a>`;
  const over = overBudgetCount();
  // Keep integrations discoverable in the drawer without changing the swipe/pager sequence.
  const drawerItems = MENU.filter(([key]) => key !== 'zakat').flatMap(m => m[0] === 'tx' && !demo ? [m,['integrations','telegram','Integrasi Telegram']] : [m]);
  d.innerHTML = `<div class="scrim" data-x></div><aside class="panel" role="dialog" aria-modal="true" aria-label="${tr('Menu')}">
    <div class="dw-head"><img src="assets/icons/icon-192.png" alt=""><b>${APP_NAME}</b><button class="icon-btn flat" data-x aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    ${accountChip()}
    <a href="#assets" class="dw-nw"><span>${tr('Kekayaan bersih')}</span><b>${money(netWorth().total)}</b></a>
    <nav class="dw-list"><div class="side-label">${tr('Keuangan')}</div>${drawerItems.map((m) => a(m, m[0] === 'budgets' && (over || !hasBudget(alertMonth())) ? `<em class="badge">${over || '!'}</em>` : '')).join('')}</nav>
    <div class="dw-bottom">
      ${a(['advisor', 'bot', 'AI Ragad'])}
      <div class="side-label">${tr('Keluarga')}</div>
      ${a(['family', 'home', 'Family Hub'])}${a(['zakat', 'gift', 'Zakat & Kebaikan'])}
      <div class="side-label">${tr('Pengaturan')}</div>
      ${a(['categories', 'grid', 'Kelola kategori'])}${a(['data', 'data', 'Impor & Ekspor'])}${a(['settings', 'settings', 'Pengaturan'])}
      <p class="muted small" style="padding:10px 14px 0">${tr('Tips: geser layar ke kiri/kanan untuk pindah menu.')}</p></div></aside>`;
  if (demo) {
    for (const r of ['advisor','automation','data']) d.querySelector('a[href="#'+r+'"]')?.remove();
    d.querySelector('a[href="#settings"] span').textContent=tr("Profil demo");
  }
  bindProfile(d,closeDrawer);
  d.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('open')));
  $$('[data-x], a', d).forEach((el) => el.addEventListener('click', closeDrawer));
}
export function closeDrawer() {
  const d = $('#drawer');
  d.classList.remove('open');
  setTimeout(() => { if (!d.classList.contains('open')) d.hidden = true; }, 230);
}
export function pagerDots() {
  const i = MAIN.indexOf(ROUTES[route].nav);
  if (i < 0) return '';
  return `<div class="pager" aria-hidden="true">${MAIN.map((r, j) => `<a href="#${r}" class="${j === i ? 'on' : ''}" tabindex="-1"></a>`).join('')}</div>`;
}
export function swipeTo(step) {
  const i = MAIN.indexOf(ROUTES[route].nav);
  const j = (i < 0 ? 0 : i) + step;
  if (j < 0) return openDrawer();
  if (j >= MAIN.length) return;
  state.slideDir = step > 0 ? 'left' : 'right';
  location.hash = MAIN[j];
}
export function initSwipe() {
  let sx = 0, sy = 0, st = 0, ok = false;
  const area = $('.content');
  area.addEventListener('touchstart', (e) => {
    ok = false;
    if (e.touches.length !== 1 || $('#sheet').open || !$('#drawer').hidden) return;
    if (e.target.closest('.hscroll, .wallets-scroll, input, select, textarea, .bars, .daily, .seg, .pick, .no-swipe, .table-wrap')) return;
    const t = e.touches[0];
    sx = t.clientX; sy = t.clientY; st = Date.now(); ok = true;
  }, { passive: true });
  area.addEventListener('touchend', (e) => {
    if (!ok) return;
    ok = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8 || Date.now() - st > 800) return;
    if (dx > 0 && sx < 32) return openDrawer();
    swipeTo(dx < 0 ? 1 : -1);
  }, { passive: true });
  // swipe the open drawer to the left to close it
  let dx0 = 0;
  $('#drawer').addEventListener('touchstart', (e) => { dx0 = e.touches[0].clientX; }, { passive: true });
  $('#drawer').addEventListener('touchend', (e) => { if (e.changedTouches[0].clientX - dx0 < -60) closeDrawer(); }, { passive: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#drawer').hidden) closeDrawer(); });
}
