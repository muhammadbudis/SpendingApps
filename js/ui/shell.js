import { requiredPlan } from '../config/edition.js';
import { renderSummary } from '../pages/summary.js';
import { renderDemoHome } from '../features/demo-home.js';
import { demoProfile, demoBadge, decorateDemoRoute } from '../features/demo.js';
import { demo } from '../config/demo.js';
import { observe } from '../features/zakat.js';
// Routes, bottom nav / sidebar, top bar, render() and toast().
import { t as tr, locale } from '../core/i18n.js';
import { planPageLink } from '../config/catalog.js';
import { isHidden, toggleHidden } from '../core/format.js';
import { state } from '../core/state.js';
import { $, $$, esc, APP_NAME } from '../core/utils.js';
import { accountChip, bindProfile } from '../features/account.js';
import { greetingLine, greetingTitle } from '../features/greeting.js';
import { alertMonth, overBudgetCount } from '../features/budget-alerts.js';
import { hasBudget } from '../features/budget-model.js';
import { renderCategories } from '../features/categories.js';
import { renderAutomation } from '../pages/automation.js';
import { renderAdvisor } from '../pages/advisor.js';
import { renderAssets } from '../pages/assets.js';
import { renderBudgets } from '../pages/budgets.js';
import { renderData } from '../pages/data.js';
import { renderCalendar } from '../pages/calendar.js';
import { renderCouple } from '../pages/couple.js';
import { renderFamily } from '../pages/family.js';
import { renderGoals } from '../pages/goals.js';
import { renderHome } from '../pages/home.js';
import { renderMaintenance } from '../pages/maintenance.js';
import { renderMore } from '../pages/more.js';
import { exportPeriod, renderReports } from '../pages/reports.js';
import { renderSettings } from '../pages/settings.js';
import { renderIntegrations } from '../features/telegram.js';
import { renderZakat } from '../pages/zakat.js';
import { openTxSheet } from '../pages/transaction-form.js';
import { renderTx } from '../pages/transactions.js';
import { ic } from './icons.js';
import { openDrawer, pagerDots } from './navigation.js';
import { titleCase } from './titlecase.js';

// ---------- shell ----------
export const ROUTES = {
  summary: { title:'Ringkasan', render:renderSummary, nav:'summary' },
  home: { title: 'Beranda', render: demo ? renderDemoHome : renderHome, nav: 'home' },
  tx: { title: 'Transaksi', render: renderTx, nav: 'tx' },
  advisor: { title: 'AI Ragad', render: renderAdvisor, nav: 'advisor', back: 'more' },
  reports: { title: 'Laporan', render: renderReports, nav: 'reports' },
  more: { title: 'Lainnya', render: renderMore, nav: 'more' },
  assets: { title: 'Aset', render: renderAssets, nav: 'assets' },
  wallets: { title: 'Aset', render: renderAssets, nav: 'assets' },
  automation: { title: 'Otomasi', render: renderAutomation, nav: 'automation', back: 'more' },
  budgets: { title: 'Anggaran', render: renderBudgets, nav: 'budgets' },
  goals: { title: 'Target Tabungan', render: renderGoals, nav: 'goals' },
  categories: { title: 'Kelola kategori', render: renderCategories, nav: 'categories' },
  data: { title: 'Impor & Ekspor', render: renderData, nav: 'data' },
  settings: { title: 'Pengaturan', render: renderSettings, nav: 'settings' },
  integrations: { title: 'Integrasi', render: renderIntegrations, nav: 'integrations', back: 'more' },
  zakat: { title: 'Zakat & Kebaikan', render: renderZakat, nav: 'zakat', back: 'more' },
  family: { title: 'Family Hub', render: renderFamily, nav: 'more', back: 'more' },
  calendar: { title: 'Kalender & Agenda', render: renderCalendar, nav: 'more', back: 'more' },
  maintenance: { title: 'Perawatan Rumah', render: renderMaintenance, nav: 'more', back: 'more' },
  couple: { title: 'Berdua & Jurnal', render: renderCouple, nav: 'more', back: 'more' },
};
export let route = 'home';

export const sideMini = () => document.documentElement.classList.contains('side-mini');
export function setSideMini(on) {
  document.documentElement.classList.toggle('side-mini', on);
  if(demo) return;
  try { localStorage.setItem('sideMini', on ? '1' : ''); } catch {}
}
export function renderNav() {
  const oldList = $('#nav .rag-nav-scroll');
  const previousY = oldList?.scrollTop || 0;
  const focusedHref = document.activeElement?.closest('#nav a')?.getAttribute('href');
  const item = (r, icon, label, cls = '') =>
    `<a href="#${r}" class="${cls}" ${route === r || ROUTES[route].nav === r || (r === 'more' && !['home','tx','reports'].includes(ROUTES[route].nav)) ? 'aria-current="page"' : ''}>${ic(icon)}<span>${tr(label)}</span>${demoBadge(r)}</a>`;
  $('#nav').innerHTML = `
    <div class="brand"><img src="assets/icons/icon-192.png" alt=""><span>${APP_NAME}</span></div>
    <label class="side-search side-only">${ic('search')}<input type="search" placeholder="${tr("Cari menu")}" aria-label="${tr("Cari menu")}"></label>
    <div class="rag-nav-scroll"><p class="side-empty side-only" role="status" hidden>${tr("Tidak ada hasil")}</p>
    <div class="side-label side-only">${tr('Keuangan')}</div>
    ${item('home', 'home', 'Beranda')}
    ${item('summary','calendar','Ringkasan','side-only')}
    ${item('tx', 'list', 'Transaksi')}
    ${item('integrations', 'telegram', 'Integrasi Telegram', 'side-only')}
    <div class="fab-slot"><button class="fab" id="fab" aria-label="${tr('Tambah transaksi')}">${ic('plus')}<span class="lbl">${tr('Tambah transaksi')}</span></button></div>
    ${item('reports', 'chart', 'Laporan')}
    ${item('assets', 'wallet', 'Aset', 'side-only')}
    ${item('budgets', 'target', 'Anggaran', 'side-only' + (overBudgetCount() || (state.settings.budgetAlerts && !hasBudget(alertMonth())) ? ' has-alert' : ''))}
    ${item('automation', 'clock', 'Otomasi', 'side-only')}
    ${item('goals', 'flag', 'Target Tabungan', 'side-only')}
    ${item('advisor', 'bot', 'AI Ragad', 'side-only')}
    <div class="side-bottom side-only"><div class="side-label">${tr('Keluarga')}</div>
      ${item('family', 'home', 'Family Hub')}
      ${item('zakat', 'gift', 'Zakat & Kebaikan')}
      ${demo ? item('calendar','calendar','Kalender & Agenda')+item('maintenance','refresh','Perawatan Rumah')+item('couple','heart','Berdua & Jurnal') : ''}
      <div class="side-label">${tr('Pengaturan')}</div>
      ${item('categories', 'grid', 'Kelola kategori')}
      ${item('data', 'data', 'Impor & Ekspor')}
      ${item('settings', 'settings', 'Pengaturan')}
    </div>
    </div>
    ${accountChip()}
    ${item('more', 'menu', 'Menu', 'mobile-only' + (overBudgetCount() || (state.settings.budgetAlerts && !hasBudget(alertMonth())) ? ' has-alert' : ''))}`;

  const search=$('#nav input[type=search]');
  const filterLinks = $$('#nav .rag-nav-scroll a');
  search.oninput=()=>{
    const q=search.value.trim().toLowerCase();
    filterLinks.forEach(a=>a.hidden=!a.textContent.toLowerCase().includes(q));
    $$('#nav .side-label').forEach(el=>el.hidden=!!q);
    $('#nav .side-empty').hidden = !q || filterLinks.some(a=>!a.hidden);
    $('#nav .rag-nav-scroll').scrollTop = 0;
  };
  search.onkeydown=e=>{
    if(e.key==='Enter') filterLinks.find(a=>!a.hidden)?.click();
    if(e.key==='Escape'){search.value='';search.oninput();}
  };
  $('#fab').onclick = () => openTxSheet();
  bindProfile($('#nav'));
  const list = $('#nav .rag-nav-scroll');
  const current = list.querySelector('[aria-current="page"]');
  if (list.clientHeight) {
    list.scrollTop = previousY;
    if (current) {
      const bounds = list.getBoundingClientRect();
      const row = current.getBoundingClientRect();
      if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom + 6;
      else if (row.top < bounds.top) list.scrollTop -= bounds.top - row.top + 6;
    }
  }
  // Keep an accessible name and tooltip when the text label is hidden.
  $$('#nav a').forEach(a => { const label = a.textContent.trim(); a.title = label; a.setAttribute('aria-label', label); });
  const more = $('#nav a[href="#more"]');
  more.setAttribute('aria-haspopup','dialog');
  more.setAttribute('aria-controls','drawer');
  more.setAttribute('aria-expanded','false');
  more.onclick = (e) => { e.preventDefault(); openDrawer(); };
  if (focusedHref) $$('#nav a').find(a => a.getAttribute('href') === focusedHref)?.focus({preventScroll:true});
  // The desktop control lives at the edge of the sidebar, not in the centered page header.
  let toggle = $('#side-toggle');
  if (!toggle) {
    // A previous cached index may still be loaded during a PWA update.
    toggle = document.createElement('button');
    toggle.type = 'button'; toggle.id = 'side-toggle'; toggle.className = 'icon-btn side-toggle';
    toggle.setAttribute('aria-controls', 'nav');
    $('#nav').after(toggle);
  }
  const syncToggle = () => {
    const label = tr(sideMini() ? 'Lebarkan menu' : 'Ciutkan menu');
    toggle.setAttribute('aria-expanded', String(!sideMini()));
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  };
  toggle.hidden = false;
  if (!toggle.firstChild) toggle.innerHTML = ic('menu');
  syncToggle();
  toggle.onclick = () => {
    setSideMini(!sideMini());
    syncToggle();
    // Do not hide filtered links along with the search field.
    const search = $('#nav input[type=search]');
    if (sideMini() && search.value) { search.value = ''; search.oninput(); }
  };
}

export function renderTop(extra = '') {
  const r = ROUTES[route];
  const back = `<button class="icon-btn flat menu-btn" id="menu-btn" aria-haspopup="dialog" aria-controls="drawer" aria-expanded="false" aria-label="${tr('Menu')}">${ic('menu')}</button>`;
  let title = tr(r.title);
  let sub = '';
  if (route === 'home') {
    title = greetingTitle();
    sub = greetingLine();
    if (state.items.length) extra = `<button class="btn primary desktop-entry" id="tb-add">${ic('plus')}${tr('Transaksi baru')}</button>`;
  }
  if (route === 'reports') sub = tr('Analisa kebiasaan keuanganmu.');
  if(route==='summary') sub=tr("Dompet dan kalender transaksi");

  if(demo && route==='home'){
    title=tr("Halo, Keluarga Aruna");
    sub=new Date().toLocaleDateString(locale(),{dateStyle:'full'});
    extra=`<button class="btn primary desktop-entry" id="tb-add">`+ic('plus')+tr('Catat')+'</button>';
  }
  const eye = `<button class="icon-btn" id="hide-btn" aria-pressed="${isHidden()}" aria-label="${tr(isHidden() ? 'Tampilkan nominal' : 'Sembunyikan nominal')}">${ic(isHidden() ? 'eyeoff' : 'eye')}</button>`;
  if (route === 'reports') extra = `<button class="icon-btn" id="export-btn" aria-label="${tr('Ekspor CSV')}">${ic('download')}</button>` + extra;
  if (route === 'tx') extra = `<details class="tb-add-menu" id="tb-add-menu">
      <summary class="tb-btn tb-more" aria-label="${tr('Tambah lainnya')}" title="${tr('Tambah lainnya')}">${ic('grid')}<span>${tr('Tambah lainnya')}</span>${ic('chev', 'i tb-chevron')}</summary>
      <div class="tb-add-menu-panel">
        <button type="button" class="tb-menu-item" id="tb-bulk">${ic('grid')}<span><b>${tr('Banyak sekaligus')}</b><small>${tr('Input beberapa transaksi dalam satu tabel')}</small></span></button>
        <button type="button" class="tb-menu-item" id="tb-scan">${ic('camera')}<span><b>${tr('Pindai struk')}</b><small>${tr('Isi transaksi dari foto struk')}</small></span></button>
        <a class="tb-menu-item" href="#data">${ic('upload')}<span><b>${tr('Impor berkas (Excel / CSV)')}</b><small>${tr('Tambah transaksi dari file')}</small></span></a>
      </div>
    </details>
    <button class="tb-btn tb-add" id="tb-add" aria-label="${tr('Transaksi baru')}">${ic('plus')}<span>${tr('Transaksi baru')}</span></button>` + extra;
  if (route === 'tx') extra = `<button class="tb-btn direct-bulk" id="paste-grid">${ic('grid')}<span>${tr('Tempel tabel')}</span></button>` + extra;
  if (route === 'goals') extra = `<button class="tb-btn tb-scan" id="tb-goal" aria-label="${tr('Buat target')}" title="${tr('Buat target')}">${ic('plus')}<span>${tr('Buat target')}</span></button>` + extra;
  $('#topbar').innerHTML = `${back}<h1>${esc(title)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</h1>${extra}${eye}`;
  if(demo){const scan=$('#tb-scan');if(scan){scan.disabled=true;scan.title=locale()==='en-GB'?'Locked in demo':'Terkunci di demo';}}
  $('#hide-btn').onclick = toggleHidden;
  $('#menu-btn').onclick = openDrawer;
  if(demo && $('#export-btn')){$('#export-btn').disabled=true;$('#export-btn').title=locale()==='en-GB'?'Locked in demo':'Terkunci di demo';}
  else $('#export-btn')?.addEventListener('click', exportPeriod);
  $('#tb-add')?.addEventListener('click', () => openTxSheet());
  $('#paste-grid')?.addEventListener('click', () => $('#tb-bulk').click());
  $('#tb-bulk')?.addEventListener('click', () => {
    $('#tb-add-menu')?.removeAttribute('open');
    import('../pages/transaction-form.js').then((m) => m.openBulkTxSheet());
  });
  $('#tb-goal')?.addEventListener('click', () => {if(!demo)import('../pages/goals.js').then((m) => m.openGoalSheet());});
  $('#tb-scan')?.addEventListener('click', () => {
    if(demo)return;
    $('#tb-add-menu')?.removeAttribute('open');
    import('../features/receipt/scan.js').then((m) => m.openScanSheet());
  });
}

export function render() {
  const r = ROUTES[route];
  document.title = `${titleCase(tr(r.title))} · ${APP_NAME}`;
  renderNav();
  renderTop();
  const pg = $('#page');
  document.documentElement.dataset.route = route;
  observe(route === 'zakat' && !state.zakat.tracker)?.catch(() => toast('Gagal menyimpan riwayat haul.'));
  const plan = !demo && requiredPlan(route, state.startedFree);
  if (plan) {
    $('#tb-goal')?.remove();
    $('#export-btn')?.remove();
    pg.innerHTML = emptyState(r.title, locale()==='en-GB' ? 'Available with '+plan : 'Tersedia mulai paket '+plan,
      `<a class="btn primary" href="${planPageLink(plan)}">${locale()==='en-GB'?'Compare plans':'Bandingkan paket'}</a> <a class="btn soft" href="${planPageLink(plan,'waitlist')}">${locale()==='en-GB'?'Notify me at launch':'Kabari saat dibuka'}</a>`);
  }
  else if(demo && ['more','settings'].includes(route)) demoProfile(pg);
  else {
    const initialRoute=route;
    const ready=r.render(pg);
    if(demo){
      decorateDemoRoute(pg,initialRoute);
      if(ready?.then)ready.then(()=>{if(route===initialRoute)decorateDemoRoute(pg,initialRoute);});
    }
  }
  pg.insertAdjacentHTML('afterbegin', pagerDots());
  if (state.slideDir) { pg.classList.remove('slide-left', 'slide-right'); void pg.offsetWidth; pg.classList.add('slide-' + state.slideDir); state.slideDir = ''; }
}

export function go() {
  const h = location.hash.slice(1).split('?')[0];
  route = Object.hasOwn(ROUTES,h) ? h : 'home';
  render();
  window.scrollTo(0, 0);
}

export let toastTimer;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2400);
}

export function emptyState(title, text, action = '') {
  return `<div class="card empty"><div class="art">${ic('wallet')}</div><h3>${tr(title)}</h3><p class="small">${tr(text)}</p>${action}</div>`;
}
export const importBtn = () => `<a class="btn primary" href="#data">${ic('upload')}${tr('Impor Excel / CSV')}</a>`;
