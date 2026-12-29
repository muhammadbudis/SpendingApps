import { t as uiText, lang } from "../core/i18n.js";
import { routePlan, planPageLink } from "../config/catalog.js";
import { requiredPlan } from "../config/edition.js";
import { state } from "../core/state.js";
import * as db from '../core/db.js';
import { today, shiftMonth } from '../core/format.js';
import { load } from '../core/state.js';
import { addDays } from './haul.js';
import { ic } from '../ui/icons.js';
import { demo } from '../config/demo.js';

function sample() {
  const now = today(),
    month = now.slice(0, 7),
    day = Number(now.slice(-2));
  const items = [],
    mbudgets = {};
  const add = (date, amount, wallet, category, subcategory, note, extra = {}) => {
    items.push({
      id: 'demo-' + items.length,
      createdAt: Date.parse(date) + items.length,
      type: ['Pemasukan', 'Saldo Awal'].includes(category) ? 'income' : 'expense',
      date,
      amount,
      wallet,
      category,
      subcategory,
      note,
      tags: [],
      ...extra,
    });
  };
  const first = shiftMonth(month, -3) + '-01';
  for (const [name, amount] of [
    ['Tunai', 2525000],
    ['Bank utama', 9200000],
    ['Dompet digital', 650000],
  ])
    add(first, amount, name, 'Saldo Awal', 'Saldo Awal', 'Saldo awal contoh');
  for (let offset = -2; offset <= 0; offset++) {
    const ym = shiftMonth(month, offset);
    mbudgets[ym] = {
      'Kebutuhan::Belanja': 2500000,
      'Kebutuhan::Transportasi': 900000,
      'Kebutuhan::Rumah': 3000000,
      'Keinginan::Kuliner': 850000,
      'Berbagi::Infak': 400000,
    };
    const date = (n) => ym + '-' + String(n).padStart(2, '0');
    add(date(1), 12500000, 'Bank utama', 'Pemasukan', 'Gaji', 'Gaji bulanan');
    for (let i = 1; i <= (offset ? 28 : day); i++) {
      if (i === 2) add(date(i), 2450000, 'Bank utama', 'Kebutuhan', 'Rumah', 'Sewa rumah');
      if (i === 11) add(date(i), 1750000, 'Bank utama', 'Pemasukan', 'Proyek', 'Desain kemasan');
      if (i % 5 === 1)
        add(date(i), 265000 + i * 5000, 'Bank utama', 'Kebutuhan', 'Belanja', 'Belanja mingguan');
      if (i % 3 === 0)
        add(date(i), 20000 + (i % 5) * 2000, 'Dompet digital', 'Kebutuhan', 'Transportasi', 'Kereta dan bus');
      if (i % 4 === 0) add(date(i), 35000 + i * 1000, 'Tunai', 'Keinginan', 'Kuliner', 'Makan siang');
      if (i % 7 === 2)
        add(date(i), 75000, 'Bank utama', 'Berbagi', 'Infak', 'Infak masjid', {
          zis: 'infak',
          recipient: 'Masjid lingkungan',
        });
      if (i === 7)
        add(date(i), 120000, 'Bank utama', 'Berbagi', 'Sedekah', 'Paket makanan', {
          zis: 'sedekah',
          recipient: 'Dapur warga',
        });
      if (i === 1)
        add(date(i), 1200000, 'Bank utama', 'Tabungan', 'Dana darurat', 'Setoran dana darurat', {
          type: 'transfer',
          toWallet: 'Tabungan keluarga',
        });
      if (i === 14)
        add(date(i), 500000, 'Bank utama', 'Transfer', 'Transfer', 'Isi saldo', {
          type: 'transfer',
          toWallet: 'Dompet digital',
        });
    }
  }
  return {
    items,
    meta: {
      settings: {
        autoHide: false,
        hide: false,
        notify: false,
        budgetAlerts: true,
        v42: true,
        theme: 'light',
      },
      wallets: ['Tunai', 'Bank utama', 'Dompet digital', 'Tabungan keluarga'],
      goals: [
        {
          id: 'umrah',
          name: 'Umrah bersama',
          target: 50000000,
          saved: 32500000,
          deadline: shiftMonth(month, 10) + '-01',
        },
        {
          id: 'dana',
          name: 'Dana darurat',
          target: 30000000,
          saved: 21000000,
          deadline: shiftMonth(month, 6) + '-01',
        },
      ],
      assets: [
        { id: 'deposito', name: 'Deposito keluarga', kind: 'deposito', group: 'likuid', value: 128000000 },
        {
          id: 'emas',
          name: 'Emas simpanan',
          kind: 'emas',
          group: 'likuid',
          goldType: 'simpanan',
          grams: 24,
          karat: 22,
          value: 44000000,
          follow: false,
        },
      ],
      familyData: {
        events: [
          { id: 'agenda', title: 'Evaluasi anggaran keluarga', date: now, time: '19:30', kind: 'family' },
        ],
        moments: [{ id:'demo-moment', title:'Waktu bersama keluarga', date:addDays(now,-3), note:'Makan malam dan rencana akhir pekan.' }],
        journal: [{ id:'demo-journal', date:addDays(now,-2), mood:'syukur', note:'Anggaran mingguan sudah dibicarakan bersama.' }],
        maintenance: [
          { id: 'service', title: 'Servis motor', dueDate: addDays(now, 3), cost: 250000, repeat: 'none' },
        ],
      },
      mbudgets,
      budgets: mbudgets[month],
      cats: [],
      budgetFunds: {}, budgetDebtPlans: {}, budgetCaps: {},
      budgetSubs: {},
      tagGroups: [],
      automation: [],
      privateWallets: [],
      notified: {},
      zakatConfig: {
        fitrahPeople:4, fitrahRiceKg:2.5, fitrahRate:45000,
        tracker: true,
        haulStart: addDays(now, -290),
        goldPricePerGram: 2000000,
        manualDate: now,
        tanggalZakatTahunan: '09-01',
        suggestion: 50000,
      },
      demoVersion: 2,
    },
  };
}
export async function prepareDemo(reset = false) {
  if (reset || (await db.getKV('demoVersion')) !== 2) {
    const { items, meta } = sample();
    await db.commitLedger(items, { replace: true, meta });
  }
  await load();
}
export function demoBar() {
  document.documentElement.classList.add('demo-mode');
  document.documentElement.classList.remove('side-mini');
  document.documentElement.dataset.theme = 'light';
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<aside class="demo-bar"><span>${ic('spark')} ${uiText("Mode demo")} <span class="wide-label">${uiText("· Data contoh")}</span></span>
    <button id="restart-demo" title="${uiText("Mulai ulang demo")}">${ic('refresh')} ${uiText("Reset")}</button>
    <a href="landing.html">${uiText("Keluar")}</a><a class="demo-start" href="index.html?start=demo">${uiText("Mulai gratis")} ${ic('right')}</a></aside>`,
  );
  document.querySelector('#restart-demo').onclick = async () => {
    if (!confirm(uiText("Kembalikan semua data demo ke contoh awal?"))) return;
    try {
      await prepareDemo(true);
      history.replaceState(null, '', 'index.html?demo=1#home');
      location.reload();
    } catch {
      alert(uiText("Data demo belum bisa direset. Coba lagi."));
    }
  };
}
export function demoProfile(page) {
  page.innerHTML = `<section class="card demo-profile"><div class="demo-avatar">AR</div><div><h2>${uiText("Keluarga Aruna")}</h2><p>${uiText("Akun contoh · Tersimpan di browser ini")}</p></div></section>
  <section class="card"><h2>${uiText("Tampilan demo")}</h2><div class="seg">
  <button id="demo-color" aria-pressed="${document.documentElement.dataset.palette === 'burgundy'}">Burgundy</button>
  <button id="demo-font" aria-pressed="${document.documentElement.dataset.typeface === 'native'}">${uiText("Font sistem")}</button>
  </div></section>
  <div class="demo-columns"><section class="card"><h2>${uiText("Ruang demo")}</h2><p>${uiText("Catat transaksi, atur anggaran dan coba pelacak zakat. Semua perubahan hanya berlaku di ruang ini. Gunakan data fiktif.")}</p>
  <p>${uiText("Harga emas awal menggunakan simulasi. Masuk ke ruang pribadi untuk menggunakan harga spot dan sinkronisasi Google.")}</p>
  <a class="btn primary" href="index.html?start=demo">${uiText("Mulai gratis")}</a></section>
  <section class="card"><h2>${uiText("Jelajahi fitur")}</h2>${[
    ['summary', uiText("Dompet & kalender")],
    ['budgets', 'Anggaran'],
    ['zakat', uiText("Zakat & Kebaikan")],
    ['family', uiText("Agenda keluarga")],
    ['reports', 'Laporan'],
  ]
    .map(([r, label]) => `<a class="demo-row" href="#${r}">${uiText(label)}${ic('right')}</a>`)
    .join('')}</section></div>`;
  if (location.hash === '#settings') page.insertAdjacentHTML('beforeend', `<div id="demo-settings-telegram" class="settings-demo-status"><span>${uiText('Integrasi Telegram')}</span><small>${lang === 'en' ? 'Coming soon · Not active' : 'Segera hadir · Belum aktif'}</small></div><section class="card"><h2>${lang === 'en' ? 'Your data & Ragad' : 'Datamu & Ragad'}</h2><a class="demo-row" href="#data">${lang === 'en' ? 'Preview export and backup (locked in demo)' : 'Lihat ekspor dan cadangan (terkunci di demo)'}${ic('right')}</a><a class="demo-row" href="privasi.html#roadmap" target="_blank" rel="noopener">${lang === 'en' ? 'Product roadmap' : 'Peta jalan produk'}${ic('right')}</a><a class="demo-row" href="privasi.html#bantuan" target="_blank" rel="noopener">${lang === 'en' ? 'Privacy and official support' : 'Privasi dan bantuan resmi'}${ic('right')}</a></section>`);
  for (const [id,key,value] of [['demo-color','palette','burgundy'],['demo-font','typeface','native']]) {
    const button = page.querySelector('#' + id);
    button.onclick = () => {
      const active = button.getAttribute('aria-pressed') !== 'true';
      document.documentElement.dataset[key] = active ? value : '';
      button.setAttribute('aria-pressed', String(active));
    };
  }
}

const copy=(id,en)=>lang==='en'?en:id;
export function demoRouteInfo(route) {
  if(route==='advisor') return {tier:'premium',label:'Premium',plan:'Premium',description:copy('Pratinjau percakapan dengan data contoh, tanpa pesan nyata atau penggunaan koin. AI Ragad direncanakan sebagai fitur Premium bagi pengguna baru; koin tetap diperlukan.','Preview discussions with sample data, without real messages or coin use. AI Ragad is planned as a Premium feature for new users; coins are still required.')};
  if(route==='integrations') return {tier:'unavailable',label:copy('Segera hadir','Coming soon'),description:copy('Integrasi Telegram masih disiapkan sebagai fitur Premium mendatang. Belum aktif dan tidak termasuk manfaat pembelian saat ini. Pratinjau hanya menggunakan data contoh.','Telegram is being prepared as a future Premium feature. It is not active and not part of the current purchase value. The preview uses sample data only.')};
  if(route==='zakat') return {tier:'premium',label:'Premium',plan:'Premium',description:copy('Pratinjau rencana fitur Premium untuk harta, nisab, haul dan catatan ZIS dengan data contoh. Kalkulator fitrah bisa dicoba; pengaturan, pembayaran dan pengingat tidak disimpan.','Preview planned Premium features for wealth, nisab, haul and giving history with sample data. Try the fitrah calculator; settings, payments and reminders are not saved.')};
  const plan=routePlan(route,'free');
  if(plan || route==='automation') {
    const tier=plan || 'Premium';
    return {tier:tier.toLowerCase(),label:tier,plan:tier,description:copy('Jelajahi tampilan asli dengan data contoh. Akses penuh untuk catatan pribadi mengikuti paket; pembelian belum dibuka.','Explore the actual interface with sample data. Full access to personal records follows the plan; purchases are not open yet.')};
  }
  if(route==='data') return {tier:'preview',label:copy('Pratinjau','Preview'),description:copy('Tampilan asli impor, ekspor dan cadangan. Berkas nyata, pemulihan dan penghapusan data tidak diperbolehkan di demo.','Preview actual import, export and backup. Real files, restoration and data removal are not allowed in demo.')};
  return null;
}
export function demoBadge(route) {
  const plan=requiredPlan(route,state.startedFree);
  const info=route==='integrations' ? demoRouteInfo(route) : demo?demoRouteInfo(route):plan?{tier:plan.toLowerCase(),label:plan}:null;
  return info?' <small class="nav-tier" data-tier="'+info.tier+'">'+info.label+'</small>':'';
}
const disable=(root,selectors)=>root.querySelectorAll(selectors).forEach(el=>{
  el.disabled=true;
  el.title=copy('Terkunci di demo','Locked in demo');
});
export function decorateDemoRoute(page,route) {
  if(!demo)return;
  const info=demoRouteInfo(route);
  if(!info)return;
  page.querySelector(':scope > .demo-route-note')?.remove();
  const cta=info.plan
    ? '<a class="btn soft" href="'+planPageLink(info.plan)+'">'+copy('Bandingkan '+info.plan,'Compare '+info.plan)+ic('right')+'</a>'
    : route==='advisor' ? '<a class="btn soft" href="index.html?start=login">'+copy('Masuk untuk mencoba','Sign in to try')+ic('right')+'</a>'
    : '';
  page.insertAdjacentHTML('afterbegin','<section class="demo-route-note" data-tier="'+info.tier+'"><span class="demo-route-icon">'+ic('lock')+'</span><div><b>'+info.label+' &middot; '+copy('Pratinjau demo','Demo preview')+'</b><p>'+info.description+'</p></div>'+cta+'</section>');
  // Keep the real page visible, including locked actions, while allowing read-only navigation.
  if(route==='zakat')disable(page,'[data-charity],#dates,#add-gold,#tracker button,#confirm-haul button');
  if(route==='goals'){
    disable(page,'#add-goal,#boost-set,[data-edit],[data-add],[data-boost]');
    const top=document.querySelector('#tb-goal');
    if(top)top.disabled=true;
  }
  if(route==='calendar')disable(page,'#event-form input,#event-form select,#event-form textarea,#event-form button,[data-edit-event],[data-delete-event]');
  if(route==='maintenance')disable(page,'#maintenance-form input,#maintenance-form select,#maintenance-form textarea,#maintenance-form button,[data-edit-maintenance],[data-delete-maintenance],[data-complete-maintenance]');
  if(route==='couple'){
    disable(page,'form input,form select,form textarea,form button,[data-edit-moment],[data-delete-moment],[data-edit-journal],[data-delete-journal],[data-edit-link],[data-delete-link]');
    page.querySelectorAll('a[target="_blank"]').forEach(a=>{a.removeAttribute('href');a.setAttribute('aria-disabled','true')});
  }
}
