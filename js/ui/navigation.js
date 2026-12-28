import {demo} from '../config/demo.js';
import {demoBadge} from '../features/demo.js';
// Slide-out menu, swipe between pages, horizontal sliders.
import { t as tr, lang } from '../core/i18n.js';
import { isHidden, money } from '../core/format.js';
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
let drawerTrigger = null, drawerFrame = 0, drawerTimer = 0;
let inerted = [];
const motionReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const drawerTriggers = () => $$('#menu-btn,#nav a[href="#more"]');
export function openDrawer() {
  const d = $('#drawer');
  if (!d.hidden && !d.inert) return;
  drawerTrigger = document.activeElement;
  clearTimeout(drawerTimer);
  const cur = ROUTES[route].nav;
  const a = ([r, i, l], extra = '') => `<a href="#${r}" ${cur === r ? 'aria-current="page"' : ''}>${ic(i)}<span>${tr(l)}</span>${demoBadge(r)}${extra}</a>`;
  const over = overBudgetCount();
  // Keep integrations discoverable in the drawer without changing the swipe/pager sequence.
  const drawerItems = MENU.filter(([key]) => key !== 'zakat').flatMap(m => m[0] === 'tx' ? [m,['integrations','telegram','Integrasi Telegram']] : [m]);
  d.innerHTML = `<div class="scrim" data-x></div><aside class="panel" role="dialog" aria-modal="true" aria-label="${tr('Menu')}">
    <div class="dw-head"><img src="assets/icons/icon-192.png" alt=""><b>${APP_NAME}</b><button class="icon-btn flat" data-x aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <label class="dw-search">${ic('search')}<input type="search" placeholder="${tr('Cari menu')}" aria-label="${tr('Cari menu')}"></label>
    <div class="dw-scroll">
    ${accountChip()}
    <a href="#assets" class="dw-nw"><span>${tr('Kekayaan bersih')}</span><b>${money(netWorth().total)}</b></a>
    <nav class="dw-list"><div class="side-label">${tr('Keuangan')}</div>${drawerItems.map((m) => a(m, m[0] === 'budgets' && (over || !hasBudget(alertMonth())) ? `<em class="badge">${over || '!'}</em>` : '')).join('')}</nav>
    <div class="dw-bottom">
      ${a(['advisor', 'bot', 'AI Ragad'])}
      <div class="side-label">${tr('Keluarga')}</div>
      ${a(['family', 'home', 'Family Hub'])}${a(['zakat', 'gift', 'Zakat & Kebaikan'])}
      ${demo ? a(['calendar','calendar','Kalender & Agenda'])+a(['maintenance','refresh','Perawatan Rumah'])+a(['couple','heart','Berdua & Jurnal']) : ''}
      <div class="side-label">${tr('Pengaturan')}</div>
      ${a(['categories', 'grid', 'Kelola kategori'])}${a(['data', 'data', 'Impor & Ekspor'])}${a(['settings', 'settings', 'Pengaturan'])}
      <p class="muted small dw-tip">${tr('Tips: geser layar ke kiri/kanan untuk pindah menu.')}</p></div><p class="dw-empty muted" role="status" hidden>${tr('Tidak ada hasil')}</p></div></aside>`;

  bindProfile(d,closeDrawer);
  const search = $('.dw-search input',d);
  const links = $$('.dw-list a,.dw-bottom a',d);
  search.oninput=()=>{
    const q=search.value.trim().toLowerCase();
    links.forEach(a=>a.hidden=!a.textContent.toLowerCase().includes(q));
    $$('.dw-list .side-label,.dw-bottom .side-label,.dw-tip,.dw-nw,.rag-profile',d).forEach(el=>el.hidden=!!q);
    $('.dw-empty',d).hidden=!q||links.some(a=>!a.hidden);
    $('.dw-scroll',d).scrollTop=0;
  };
  search.onkeydown=e=>{if(e.key==='Enter') links.find(a=>!a.hidden)?.click();};
  d.hidden = false;
  d.inert = false;
  document.documentElement.classList.add('drawer-open');
  inerted = [...$$('.app,.demo-bar')].filter(el=>!el.inert);
  inerted.forEach(el=>el.inert=true);
  drawerTriggers().forEach(el=>el.setAttribute('aria-expanded','true'));
  if(motionReduced()) d.classList.add('open');
  else drawerFrame = requestAnimationFrame(() => {
    drawerFrame = requestAnimationFrame(() => { if(!d.hidden&&!d.inert) d.classList.add('open'); });
  });
  $('.dw-head button',d).focus({preventScroll:true});
  $$('[data-x], a', d).forEach((el) => el.addEventListener('click', closeDrawer));
  d.onkeydown=e=>{
    if(e.key!=='Tab') return;
    const focusable=$$('button:not(:disabled),a[href],input:not(:disabled)',d).filter(el=>el.getClientRects().length);
    const first=focusable[0],last=focusable.at(-1);
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
  };
}
export function closeDrawer() {
  const d = $('#drawer');
  if(d.hidden) return;
  if(isHidden()) $('.dw-nw b',d).innerHTML=money(0);
  if(d.inert) return;
  cancelAnimationFrame(drawerFrame);
  clearTimeout(drawerTimer);
  d.classList.remove('open');
  d.inert = true;
  document.documentElement.classList.remove('drawer-open');
  inerted.forEach(el=>el.inert=false);
  inerted=[];
  drawerTriggers().forEach(el=>el.setAttribute('aria-expanded','false'));
  const fallback=drawerTriggers().find(el=>el.getClientRects().length);
  if(drawerTrigger?.isConnected && drawerTrigger.getClientRects().length && drawerTrigger!==document.body) drawerTrigger.focus({preventScroll:true});
  else fallback?.focus({preventScroll:true});
  drawerTrigger=null;
  const finish=()=>{d.hidden=true;d.inert=false;d.innerHTML='';};
  if(motionReduced()) finish();
  else drawerTimer=setTimeout(finish,240);
}
export function pagerDots() {
  const i = MAIN.indexOf(ROUTES[route].nav);
  if (i < 0) return '';
  const l=(id,en)=>lang==='en'?en:id;
  const link=(j,icon,label)=>j<0||j>=MAIN.length?'<span class="pager-placeholder" aria-hidden="true"></span>':`<a href="#${MAIN[j]}" aria-label="${label}: ${tr(ROUTES[MAIN[j]].title)}" title="${tr(ROUTES[MAIN[j]].title)}">${ic(icon)}</a>`;
  return `<nav class="pager pager-compact" aria-label="${l('Navigasi halaman','Page navigation')}">${link(i-1,'left',l('Halaman sebelumnya','Previous page'))}<span class="pager-status">${l('Geser untuk pindah','Swipe to switch')} &middot; ${i+1}/${MAIN.length}</span>${link(i+1,'right',l('Halaman berikutnya','Next page'))}</nav>`;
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
  let dx0 = 0, dy0 = 0;
  $('#drawer').addEventListener('touchstart', (e) => { dx0 = e.touches[0].clientX; dy0 = e.touches[0].clientY; }, { passive: true });
  $('#drawer').addEventListener('touchend', (e) => {
    const dx=e.changedTouches[0].clientX-dx0,dy=e.changedTouches[0].clientY-dy0;
    if(dx < -60 && Math.abs(dx)>Math.abs(dy)*1.8) closeDrawer();
  }, { passive: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#drawer').hidden) closeDrawer(); });
}
