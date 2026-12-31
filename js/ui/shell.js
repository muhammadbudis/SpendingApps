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
import { renderAssets, renderWallets } from '../pages/assets.js';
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
import { openDrawer } from './navigation.js';
import { titleCase } from './titlecase.js';
import { pageHeader, emptyCard, actionLink, showToast } from './components.js';

// ---------- shell ----------
export const ROUTES = {
  summary: { title:'Ringkasan', render:renderSummary, nav:'summary' },
  home: { title: 'Beranda', render: demo ? renderDemoHome : renderHome, nav: 'home' },
  tx: { title: 'Transaksi', render: renderTx, nav: 'tx' },
  advisor: { title: 'AI Ragad', render: renderAdvisor, nav: 'advisor', back: 'more' },
  reports: { title: 'Laporan', render: renderReports, nav: 'reports' },
  more: { title: 'Lainnya', render: renderMore, nav: 'more' },
  assets: { title: 'Aset', render: renderAssets, nav: 'assets' },
  wallets: { title: 'Dompet', render: renderWallets, nav: 'wallets' },
  automation: { title: 'Tagihan & Jadwal', render: renderAutomation, nav: 'automation', back: 'more' },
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
const groupOpen = { finance:true, plan:true, family:false, settings:false };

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
  const mobile = matchMedia('(max-width:899px)').matches;
  const currentNav = ROUTES[route].nav;
  const mobileSection = currentNav === 'home' ? 'home' : ['summary','tx','reports','wallets','assets'].includes(currentNav) ? 'summary' : ['budgets','goals','automation'].includes(currentNav) ? 'budgets' : 'more';
  const groups = {summary:'finance',tx:'finance',wallets:'finance',assets:'finance',reports:'finance',budgets:'plan',automation:'plan',goals:'plan',family:'family',zakat:'family',calendar:'family',maintenance:'family',couple:'family',categories:'settings',data:'settings',settings:'settings',integrations:'settings'};
  if(groups[route])groupOpen[groups[route]]=true;
  const heading=(key,label)=>`<button class="side-label side-only side-group-toggle" type="button" data-side-group="${key}" aria-expanded="${groupOpen[key]}"><span>${tr(label)}</span>${ic('chev')}</button>`;
  const item = (r, icon, label, cls = '', dockLabel = '') => {
    const shown = mobile && dockLabel ? dockLabel : label;
    const active = mobile ? mobileSection === r : route === r || currentNav === r;
    return `<a href="#${r}" class="${cls}" ${active ? 'aria-current="page"' : ''} data-menu-label="${tr(label)}" ${groups[r] ? `data-side-item="${groups[r]}"` : ''}>${ic(icon)}<span>${tr(shown)}</span>${demoBadge(r)}</a>`;
  };
  $('#nav').innerHTML = `
    <div class="brand"><img src="assets/icons/icon-192.png" alt=""><span>${APP_NAME}</span></div>
    <label class="side-search side-only">${ic('search')}<input type="search" placeholder="${tr("Cari menu")}" aria-label="${tr("Cari menu")}"></label>
    <div class="rag-nav-scroll"><p class="side-empty side-only" role="status" hidden>${tr("Tidak ada hasil")}</p>
    ${item('home', 'home', 'Beranda')}
    ${heading('finance','Keuangan')}
    ${item('summary',mobile?'wallet':'calendar','Ringkasan','', 'Keuangan')}
    ${item('tx', 'list', 'Transaksi','side-only')}
    <div class="fab-slot"><button class="fab" id="fab" aria-label="${tr('Tambah transaksi')}">${ic('plus')}<span class="lbl">${tr('Tambah transaksi')}</span><span class="dock-capture">${tr('Catat')}</span></button></div>
    ${item('wallets', 'wallet', 'Dompet', 'side-only')}
    ${item('assets', 'box', 'Aset', 'side-only')}
    ${item('reports', 'chart', 'Laporan','side-only')}
    ${heading('plan','Rencana')}
    ${item('budgets', 'target', 'Anggaran', (overBudgetCount() || (state.settings.budgetAlerts && !hasBudget(alertMonth())) ? 'has-alert' : ''),'Rencana')}
    ${item('automation', 'clock', 'Tagihan & Jadwal', 'side-only')}
    ${item('goals', 'flag', 'Target Tabungan', 'side-only')}
    <div class="side-label side-only">${tr('Asisten')}</div>
    ${item('advisor', 'bot', 'AI Ragad', 'side-only')}
    <div class="side-bottom side-only">${heading('family','Keluarga')}
      ${item('family', 'home', 'Family Hub')}
      ${item('zakat', 'gift', 'Zakat & Kebaikan')}
      ${demo ? item('calendar','calendar','Kalender & Agenda')+item('maintenance','refresh','Perawatan Rumah')+item('couple','heart','Berdua & Jurnal') : ''}
      ${heading('settings','Pengaturan')}
      ${item('categories', 'grid', 'Kelola kategori')}
      ${item('data', 'data', 'Impor & Ekspor')}
      ${item('settings', 'settings', 'Pengaturan')}
      ${item('integrations', 'telegram', 'Integrasi Telegram', 'side-only nav-roadmap')}
    </div>
    </div>
    ${accountChip()}
    ${item('more', 'menu', 'Menu', 'mobile-only')}`;

  if(!mobile) $('#nav .rag-nav-scroll').before($('#nav .fab-slot'));
  const search=$('#nav input[type=search]');
  const filterLinks = $$('#nav .rag-nav-scroll a');
  const applyGroupVisibility=()=>{
    const q=search.value.trim().toLowerCase();
    filterLinks.forEach(a=>a.hidden=q?!(a.dataset.menuLabel+' '+a.textContent).toLowerCase().includes(q):!mobile&&!sideMini()&&a.dataset.sideItem&&!groupOpen[a.dataset.sideItem]);
    $$('#nav .side-label').forEach(el=>el.hidden=!!q);
    $('#nav .side-empty').hidden = !q || filterLinks.some(a=>!a.hidden);
    if(q) $('#nav .rag-nav-scroll').scrollTop = 0;
  };
  search.oninput=applyGroupVisibility;
  $$('#nav [data-side-group]').forEach(b=>b.onclick=()=>{const key=b.dataset.sideGroup;groupOpen[key]=!groupOpen[key];b.setAttribute('aria-expanded',String(groupOpen[key]));applyGroupVisibility();});
  applyGroupVisibility();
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
  // The visible dock names the destination section even while a child page is active.
  $('#nav').setAttribute('aria-label', mobile ? tr('Navigasi utama') : tr('Menu'));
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
    if (sideMini() && search.value) search.value = '';
    applyGroupVisibility();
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
    sub=new Date().toLocaleDateString(locale(),{dateStyle:'medium'});
    extra=`<button class="btn primary desktop-entry" id="tb-add">`+ic('plus')+tr('Catat')+'</button>';
  }
  const eye = `<button class="icon-btn" id="hide-btn" aria-pressed="${isHidden()}" aria-label="${tr(isHidden() ? 'Tampilkan nominal' : 'Sembunyikan nominal')}">${ic(isHidden() ? 'eyeoff' : 'eye')}</button>`;
  if (route === 'reports') extra = `<button class="icon-btn" id="export-btn" aria-label="${tr('Ekspor CSV')}">${ic('download')}</button>` + extra;
  if (route === 'tx') extra = `<details class="tb-add-menu" id="tb-add-menu">
      <summary class="tb-btn tb-more" aria-label="${tr('Tambah lainnya')}" title="${tr('Tambah lainnya')}">${ic('grid')}<span>${tr('Tambah lainnya')}</span>${ic('chev', 'i tb-chevron')}</summary>
      <div class="tb-add-menu-panel">
        <button type="button" class="tb-menu-item" id="tb-bulk">${ic('grid')}<span><b>${locale()==='en-GB'?'Add multiple / paste table':'Tambah banyak / tempel tabel'}</b><small>${tr('Input beberapa transaksi dalam satu tabel')}</small></span></button>
        <button type="button" class="tb-menu-item" id="tb-scan">${ic('camera')}<span><b>${tr('Pindai struk')}</b><small>${tr('Isi transaksi dari foto struk')}</small></span></button>
        <a class="tb-menu-item" href="#data">${ic('upload')}<span><b>${tr('Impor berkas (Excel / CSV)')}</b><small>${tr('Tambah transaksi dari file')}</small></span></a>
      </div>
    </details>
    <button class="tb-btn tb-add" id="tb-add" aria-label="${tr('Transaksi baru')}">${ic('plus')}<span>${tr('Transaksi baru')}</span></button>` + extra;
  if (route === 'goals') extra = `<button class="tb-btn tb-scan" id="tb-goal" aria-label="${tr('Buat target')}" title="${tr('Buat target')}">${ic('plus')}<span>${tr('Buat target')}</span></button>` + extra;
  $('#topbar').innerHTML = pageHeader({title, subtitle:sub, leading:back, actions:extra+eye});
  if(demo){const scan=$('#tb-scan');if(scan){scan.disabled=true;scan.title=locale()==='en-GB'?'Locked in demo':'Terkunci di demo';}}
  $('#hide-btn').onclick = toggleHidden;
  $('#menu-btn').onclick = openDrawer;
  if(demo && $('#export-btn')){$('#export-btn').disabled=true;$('#export-btn').title=locale()==='en-GB'?'Locked in demo':'Terkunci di demo';}
  else $('#export-btn')?.addEventListener('click', exportPeriod);
  $('#tb-add')?.addEventListener('click', () => openTxSheet());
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

// Small, contextual section links preserve one-tap access to the child routes
// after grouping the five-item mobile dock. Home has no secondary navigation.
function renderSectionNav(pg) {
  let nav = $('#section-nav');
  if (!nav) {
    nav = document.createElement('nav');
    nav.id = 'section-nav';
    nav.className = 'section-nav';
    pg.before(nav);
  }
  const current = ROUTES[route].nav;
  const finance = ['summary','tx','wallets','assets','reports'];
  const plan = ['budgets','goals','automation'];
  const group = finance.includes(current) ? finance : plan.includes(current) ? plan : [];
  nav.hidden = !group.length;
  nav.classList.toggle('section-plan',group === plan);
  nav.classList.toggle('section-finance',group === finance);
  nav.setAttribute('aria-label',tr(group === plan ? 'Rencana' : 'Keuangan'));
  nav.innerHTML = group.map(r=>`<a href="#${r}" ${current === r ? 'aria-current="page"' : ''}><span>${tr(ROUTES[r].title)}</span>${demoBadge(r)}</a>`).join('');
}
export function render() {
  const r = ROUTES[route];
  document.title = `${titleCase(tr(r.title))} · ${APP_NAME}`;
  renderNav();
  renderTop();
  const pg = $('#page');
  pg.removeAttribute('aria-busy');
  renderSectionNav(pg);
  document.documentElement.dataset.route = route;
  if (!demo && !requiredPlan('zakat', state.startedFree)) observe(route === 'zakat' && !state.zakat.tracker)?.catch(() => toast('Gagal menyimpan riwayat haul.'));
  const plan = !demo && requiredPlan(route, state.startedFree);
  if (plan) {
    $('#tb-goal')?.remove();
    $('#export-btn')?.remove();
    pg.innerHTML = plan === 'Premium' && ['zakat','advisor','integrations'].includes(route) ? premiumFeaturePreview(route) : emptyState(r.title, locale()==='en-GB' ? 'Available with '+plan : 'Tersedia mulai paket '+plan,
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
  if (state.slideDir) { pg.classList.remove('slide-left', 'slide-right'); void pg.offsetWidth; pg.classList.add('slide-' + state.slideDir); state.slideDir = ''; }
}


function premiumFeaturePreview(feature) {
  const en = locale() === 'en-GB', l = (id,enText) => en ? enText : id;
  const info = {
    zakat: {icon:'gift', title:l('Rencanakan zakat dengan tenang','Plan your zakat with confidence'),
      intro:l('Satu ruang untuk memantau nisab, haul, fitrah dan kebaikan keluarga. Tetap boleh mencatat pemberian sebagai pengeluaran biasa di paket Gratis dan Basic.','One space to track nisab, haul, fitrah and family giving. Free and Basic users can still record giving as ordinary expenses.'),
      benefits:[['chart',l('Pantau harta & nisab','Track wealth & nisab')],['calendar',l('Hitung haul dan pengingat','Calculate haul and reminders')],['gift',l('Catatan zakat, infak, sedekah dan fitrah','Zakat, infaq, alms and fitrah records')]]},
    advisor: {icon:'bot', title:l('Teman berdiskusi soal anggaran','Your budgeting companion'),
      intro:l('Gunakan ringkasan anggaran untuk berdiskusi tentang belanja dan rencana keuangan. Akun yang memenuhi syarat mendapat 5 koin awal sekali per akun. 1 pesan memakai 1 koin. Tidak ada bonus tambahan tiap pembelian Premium. Isi ulang belum tersedia. Koin lama tetap tersimpan.','Discuss spending and financial plans using your budget summary. Eligible accounts receive 5 starter coins once per account. 1 message costs 1 coin. There are no extra credits with each Premium purchase. Top-ups are not available yet. Existing coins are retained.'),
      benefits:[['spark',l('Tanyakan rencana belanja','Discuss spending plans')],['target',l('Tinjau alokasi anggaran','Review budget allocation')],['clock',l('Cari cara bertahan hingga gajian','Find ways to stretch funds until payday')]]},
    integrations: {icon:'telegram', title:l('Catat lewat chat Telegram','Capture records from Telegram chat'),
      intro:l('Belum aktif. Integrasi Telegram sedang dipersiapkan; saat ini hanya ada pratinjau. Bot belum menerima pesan atau mencatat transaksi untuk umum.','Not active. Telegram integration is in preparation; only a preview is available. The bot does not accept public messages or record transactions yet.'),
      benefits:[['mail',l('Kirim catatan di chat pribadi','Send a note in private chat')],['check',l('Tinjau draf sebelum simpan','Review drafts before saving')],['lock',l('Kamu tetap memegang kendali','You stay in control')]]}
  }[feature];
  if(feature==='integrations')return '<section class="card empty premium-lock" id="telegram-settings" data-feature="integrations"><header class="premium-lock-head"><span class="premium-lock-icon">'+ic(info.icon)+'</span><span class="premium-lock-badge">'+ic('clock')+' '+l('Segera hadir','Coming soon')+'</span></header><h2>'+info.title+'</h2><p>'+info.intro+'</p><ul class="premium-lock-benefits">'+info.benefits.map(([icon,label])=>'<li>'+ic(icon)+'<span>'+label+'</span></li>').join('')+'</ul><div class="premium-lock-actions"><a class="btn primary" href="index.html?demo=1#integrations">'+l('Coba pratinjau demo','Try the demo preview')+'</a></div></section>';
  return '<section class="card empty premium-lock" '+(feature==='integrations'?'id="telegram-settings"':'')+' data-feature="'+feature+'"><header class="premium-lock-head"><span class="premium-lock-icon">'+ic(info.icon)+'</span><span class="premium-lock-badge">'+ic('lock')+' Premium'+(feature==='integrations'?' &middot; '+l('Belum aktif','Not active'):'')+'</span></header><h2>'+info.title+'</h2><p>'+info.intro+'</p><ul class="premium-lock-benefits">'+info.benefits.map(([icon,label])=>'<li>'+ic(icon)+'<span>'+label+'</span></li>').join('')+'</ul><div class="premium-lock-actions"><a class="btn primary" href="index.html?demo=1#'+feature+'">'+l('Coba pratinjau demo','Try the demo preview')+'</a><a class="btn soft" href="'+planPageLink('premium')+'">'+l('Bandingkan paket','Compare plans')+'</a><a class="link small" href="'+planPageLink('premium','waitlist')+'">'+l('Kabari saat dibuka','Notify me at launch')+'</a></div><p class="small muted">'+l('Tersedia mulai paket Premium. Pembelian belum dibuka. Tidak ada pembayaran.','Available with Premium. Purchases are not open yet. No payment is collected.')+'</p></section>';
}

export function go() {
  const previous = route;
  const h = location.hash.slice(1).split('?')[0];
  route = Object.hasOwn(ROUTES,h) ? h : 'home';
  const page = $('#page');
  page.classList.remove('route-enter','slide-left','slide-right');
  const swipe = !!state.slideDir;
  render();
  if (!swipe && route !== previous && matchMedia('(max-width:899px) and (prefers-reduced-motion:no-preference)').matches) page.classList.add('route-enter');
  if(!page.dataset.motionBound){
    page.dataset.motionBound='1';
    page.addEventListener('animationend',e=>{if(e.target===page&&['ragad-route-in','ragad-swipe-next','ragad-swipe-prev','slideL','slideR'].includes(e.animationName)) page.classList.remove('route-enter','slide-left','slide-right');});
  }
  window.scrollTo(0, 0);
}

export let toastTimer;
export function toast(msg) {
  const el = $('#toast');
  showToast(el, msg);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2400);
}

export function emptyState(title, text, action = '') {
  return emptyCard({title:tr(title), text:tr(text), action});
}
export const importBtn = () => actionLink({href:'#data', label:tr('Impor Excel / CSV'), icon:'upload'});
