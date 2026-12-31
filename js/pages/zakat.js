import { requiredPlan } from '../config/edition.js';
import { demo } from '../config/demo.js';
import { locale, t as tr } from '../core/i18n.js';
import { dayLabel, money, today, isHidden } from '../core/format.js';
import { state, allWallets } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { days, hijriLabel } from '../features/haul.js';
import { downloadCalendar } from '../features/calendar-reminder.js';
import { tracking, zakatCard, saveTracking, haulLesson } from '../features/zakat.js';
import { payment, summary } from '../features/giving.js';
import { Z } from '../config/zakat-config.js';
import { eventCount } from '../services/metrics.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';
import { openTxSheet } from './transaction-form.js';
import { openAssetSheet } from './assets-sheets.js';

const months = [
  'Muharam',
  'Safar',
  'Rabiulawal',
  'Rabiulakhir',
  'Jumadilawal',
  'Jumadilakhir',
  'Rajab',
  'Syakban',
  'Ramadan',
  'Syawal',
  'Zulkaidah',
  'Zulhijah',
];
const pad = (n) => String(n).padStart(2, '0');
const l = (id,en) => locale()==='en-GB'?en:id;

// Read-only presentation of the existing tracker: no additional prices, estimates or writes.
function nisabSnapshot(z) {
  const hidden=isHidden();
  const available=!!z.price;
  const source=demo ? l('Harga contoh (simulasi)','Sample price (simulation)') :
    z.source==='Manual' ? l('Input manual','Manual entry') :
    available ? z.source : l('Belum tersedia','Unavailable');
  const date=z.date ? new Date(z.date+'T12:00:00') : null;
  const dateLabel=date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(locale(),{dateStyle:'medium'}) : l('Tanggal belum tercatat','Date not recorded');
  const status=demo ? l('Simulasi','Simulation') : !available ? l('Harga belum tersedia','Price unavailable') : z.fresh ? l('Harga hari ini','Today’s price') : l('Harga perlu diperbarui','Price needs updating');
  const pct=available && !hidden ? z.pct.toLocaleString(locale(),{maximumFractionDigits:1})+'%' : '—';
  return `<section class="card nisab-snapshot" aria-labelledby="nisab-snapshot-title">
    <header><div><small class="nisab-kicker">${ic('target')} ${l('Acuan','Reference:')} ${Z.acuanEmasGram} ${l('g emas murni','g pure gold')}</small><h2 id="nisab-snapshot-title">${l('Posisi harta terhadap nisab','Wealth relative to nisab')}</h2></div><span class="nisab-status ${!available||!z.fresh?'needs-review':''}">${status}</span></header>
    <div class="nisab-snapshot-progress">
      <span>${l('Persentase terhadap nisab','Percentage of nisab')}</span><strong>${pct}</strong>
    </div>
    ${available&&!hidden?`<progress aria-label="${l('Persentase terhadap nisab','Percentage of nisab')}" max="100" value="${Math.min(100,z.pct)}"></progress>`:''}
    <dl class="nisab-snapshot-values"><div><dt>${l('Harta tercatat','Recorded wealth')}</dt><dd>${available?money(z.wealth):'—'}</dd></div><div><dt>${l('Batas nisab','Nisab threshold')}</dt><dd>${available?money(z.nisab):'—'}</dd></div></dl>
    <dl class="nisab-price-meta"><div><dt>${l('Harga emas murni / gram','Pure gold price / gram')}</dt><dd>${available?money(z.price,{force:true}):'—'}</dd></div><div><dt>${l('Sumber & tanggal harga','Price source & date')}</dt><dd>${esc(source)} <span>· ${esc(dateLabel)}</span></dd></div></dl>
    <p class="muted small">${hidden?l('Nominal dan persentase harta disembunyikan.','Wealth amounts and percentage are hidden.') : demo ? l('Angka hanya ilustrasi, bukan kondisi keuangan atau penetapan zakatmu.','Figures are illustrative, not your finances or a zakat determination.') : !z.fresh ? l('Data harga hari ini belum tersedia. Estimasi sementara tidak menetapkan awal haul.','Today’s price is not available. A provisional estimate does not establish the start of haul.') : l('Estimasi berdasarkan harta tercatat, bukan penetapan kewajiban zakat.','Estimate based on recorded wealth, not a determination of zakat obligation.')}</p>
  </section>`;
}
const PRAYER_TIME_RX = /^([01]\d|2[0-3]):[0-5]\d$/;
function records(period = '', kind = '') {
  return (
    state.items
      .filter((t) => t.type === 'expense' && t.zis && t.date.startsWith(period) && (!kind || t.zis === kind))
      .map(
        (t) =>
          `<article><div><b>${esc(tr(Z.kategori[t.zis]))}</b><br><small>${esc(t.recipient)} ${esc(t.asnaf)} · ${t.date}</small></div><b>${money(t.amount)}</b></article>`,
      )
      .join('') ||
    `<p>${tr("Belum ada penunaian berlabel ZIS. Catatan lama dapat diberi jenis lewat Ubah transaksi.")}</p>`
  );
}

function haulSteps(z,day) {
  const when = date => date ? new Date(date+'T12:00:00').toLocaleDateString(locale(),{dateStyle:'medium'}) : '—';
  const progress = z.fresh && !isHidden() ? Math.min(100,Math.floor(z.pct)) : null;
  const started = z.start && z.due;
  const elapsed = started ? Math.max(0,Math.min(Z.hariHaul,days(z.start,day))) : 0;
  const steps = [
    ['Nisab',!z.fresh ? tr("Cek harga emas") : isHidden() ? '•••' : z.wealth>=z.nisab ? tr("Tercapai") : progress+'%',z.fresh && z.wealth>=z.nisab],
    [tr("Awal haul"),started ? when(z.start) : tr("Belum dimulai"),!!started],
    [tr("Tinjau haul"),started ? when(z.due) : tr("Menunggu haul"),false]
  ];
  return `<ol class="haul-steps">${steps.map(([name,desc,done],i)=>
    `<li class="${done?'reached':''}"><span>${done?'✓':i+1}</span><small>${name}</small><b>${esc(desc)}</b></li>`).join('')}</ol>
    ${started ? `<progress aria-label="${tr("Hari haul yang terlewati")}" value="${elapsed}" max="${Z.hariHaul}"></progress>
      <small>${elapsed} ${tr("dari")} ${Z.hariHaul} ${tr("hari ·")} ${z.gap?tr("Riwayat perlu dikonfirmasi"):tr("Berdasarkan catatan")}</small>` :
      progress!==null ? `<progress aria-label="${tr("Perjalanan menuju nisab")}" value="${progress}" max="100"></progress>` : ''}
    <button class="haul-edit" type="button" id="edit-annual">${z.annual?tr("Pengingat · ")+when(z.annual):tr("Atur tanggal zakat tahunan")} →</button>`;
}

export function renderZakat(page) {
  if (state.sharedWorkspace) {
    page.innerHTML = zakatCard();
    return;
  }
  const config = state.zakat,
    z = tracking(),
    day = today();
  const calc = {
    fitrahRice: config.fitrahPeople * config.fitrahRiceKg,
    fitrahAmount: config.fitrahPeople * config.fitrahRate,
  };
  const reminderStatus = !config.fitrahReminderEnabled
    ? tr('Pengingat sedang dimatikan.')
    : !config.fitrahEidDate || !PRAYER_TIME_RX.test(config.fitrahPrayerTime)
      ? tr('Isi tanggal dan waktu salat Id agar pengingat aktif.')
      : config.fitrahEidDate < today()
        ? tr('Tanggal Hari Raya lewat. Isi tanggal berikutnya.')
        : tr('Pengingat aktif untuk {date}, salat Id pukul {time}.', {
            date: dayLabel(config.fitrahEidDate),
            time: config.fitrahPrayerTime,
          });
  const [month, date] = (config.tanggalZakatTahunan || '').split('-');
  const due = z.due && z.due <= day;
  const remaining = z.due ? days(day, z.due) : null;
  const headline = z.due
    ? remaining > 0 ? remaining + tr(" hari menuju haul") : remaining === 0 ? tr("Haul hari ini") : tr("Haul telah lewat")
    : z.fresh ? (z.wealth >= z.nisab ? tr("Nisab tercapai") : tr("Belum mencapai nisab")) : tr("Periksa harga emas");
  const subtitle = z.due
    ? new Date(z.due + 'T12:00:00').toLocaleDateString(locale(), {dateStyle:'long'}) + ' · ' + hijriLabel(z.due)
    : z.fresh ? tr("Haul dimulai saat harta tercatat mencapai nisab.") : tr("Masukkan harga hari ini atau perbarui saat online.");
  page.innerHTML = `<nav class="p1-zakat-nav" aria-label="${l('Bagian zakat','Giving sections')}"><button type="button" data-zjump="mal">${l('Zakat mal','Zakat mal')}</button><button type="button" data-zjump="fitrah">Fitrah</button><button type="button" data-zjump="infak">${l('Infak','Infaq')}</button><button type="button" data-zjump="sedekah">${l('Sedekah','Sadaqah')}</button></nav>${nisabSnapshot(z)}<section class="journey-practice journey-compact"><h3>${l('Rencanakan zakat dalam anggaran keluarga','Plan zakat in the household budget')}</h3><p>${l('Nisab dan haul untuk zakat mal; fitrah dihitung terpisah. Alokasi bulanan bukan bukti penunaian atau penetapan kewajiban.','Nisab and haul relate to zakat mal; fitrah is calculated separately. A monthly allocation is not proof of payment or a determination of obligation.')}</p><div class="journey-examples"><button type="button" id="journey-fitrah">${ic('gift')}${l('Lihat kalkulator fitrah','Open fitrah calculator')}</button><a href="#budgets">${ic('wallet')}${l('Atur pos berbagi','Plan giving allocation')}</a></div></section><div class="giving-head">
    <section class="card zakat-intro"><div class="haul-cover"><div class="haul-kicker">${ic("gift")} Zakat mal</div><h2>${headline}</h2><p class="muted small">${esc(subtitle)}</p>
      ${haulSteps(z,day)}
      <p class="small">${haulLesson(z)}</p>
      <small>${tr("Estimasi ·")} ${Z.acuanEmasGram} ${tr("g emas murni ·")} ${Z.hariHaul} ${tr("hari")}</small></div></section>
    <section class="card giving">
      <header><h2>${tr("Sudah ditunaikan")}</h2><label><select aria-label="${tr("Periode")}" id="period"><option value="${day.slice(0, 7)}">${tr("Bulan ini")}</option><option value="${day.slice(0, 4)}">${tr("Tahun ini")}</option></select></label></header>
      <div id="totals">${summary()}</div>
      <div class="zis-grid">${['mal', 'infak', 'sedekah'].map((k) => `<button class="btn soft" data-charity="${k}">+ ${k === 'mal' ? 'Zakat' : tr(Z.kategori[k])}</button>`).join('')}</div>
      <p>${tr("Infak dan sedekah bersifat sukarela, tanpa nisab atau haul. Catat pembayaran yang sudah dilakukan. Ragad tidak menerima atau menyalurkan dana.")}</p>
      <details id="giving-history"><summary>${tr("Riwayat penunaian")}</summary><label>${tr("Jenis")}<select id="kind"><option value="">${tr("Semua jenis")}</option>${Object.entries(
        Z.kategori,
      )
        .map(([k, v]) => `<option value="${k}">${tr(v)}</option>`)
        .join('')}</select></label><div id="records">${records(day.slice(0, 7))}</div></details>
    </section>
    </div>
    <div class="zakat-calculators">
    ${zakatCard(true,z)}
    <section class="card mvp-form">
      <h2>${tr("Harta dan haul")}</h2>
      ${z.due || z.annual ? `<button type="button" class="btn soft" id="dates">${tr("Unduh pengingat kalender")}</button>` : ''}
      <div class="mvp-actions"><button class="btn soft" id="add-gold">${tr("+ Emas simpanan")}</button><a class="btn soft" href="#assets">${tr("Kelola aset")}</a></div>
      <details ${!z.fresh || due ? 'open' : ''}><summary>${tr("Atur harga, haul & pengingat")}</summary>
      <form id="tracker">
        <label>${tr("Harga emas murni manual (Rp/g)")}<input type="number" id="price" min="1" max="1000000000" placeholder="${tr("Otomatis")}" value="${config.manualDate === day ? config.goldPricePerGram || '' : ''}"><small>${tr("Berlaku hari ini (")}${day}${tr("). Kosongkan untuk kembali ke harga otomatis.")}</small></label>
        <label>${tr("Awal haul periode yang ingin dipantau")}<input type="date" id="start" max="${day}" value="${config.haulStart}"><small>${tr("Kosongkan untuk deteksi otomatis berdasarkan histori. Perhitungan memakai ")}${Z.hariHaul}${tr(" hari. Jika harta di bawah nisab, hitungan dimulai lagi saat nisab tercapai.")}</small></label>
        <details><summary>${tr("Dompet yang sudah dihitung di aset")}</summary><small>${tr("Centang untuk mengecualikan saldo ganda dari seluruh histori.")}</small>
        ${allWallets()
          .map(
            ([w]) =>
              `<label class="check"><input type="checkbox" name="exclude" value="${esc(w)}" ${config.excludedWallets?.includes(w) ? 'checked' : ''}>${esc(w)}</label>`,
          )
          .join('')}</details>
        <label>${tr("Tanggal zakat tahunan (Hijriah)")}<select id="month"><option value="">${tr("Tanpa pengingat")}</option>${months.map((m, i) => `<option value="${pad(i + 1)}" ${month === pad(i + 1) ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
        <label>${tr("Hari dalam bulan")}<input id="day" type="number" min="1" max="30" required value="${date || 1}"><small>${tr("Kalender Umm al-Qura bisa berbeda dari keputusan lokal. Pengingat tahunan tidak menggeser tanggal haul.")}</small></label>
        <label>${tr("Saran infak atau sedekah (Rp)")}<input type="number" min="0" max="10000000000000" id="suggest" value="${config.suggestion || ''}" placeholder="${tr("Nominal bebas")}"></label>
        <button class="btn primary">${tr("Simpan pengaturan")}</button>
      </form></details>
      ${
        due
          ? `<details><summary>${tr("Konfirmasi data haul")} ${z.due}</summary>
       <form id="confirm-haul"><label>${tr("Harta zakat pada tanggal itu (Rp)")}<input id="past-wealth" type="number" required min="0" max="9007199254740991"></label>
       <label>${tr("Harga emas murni saat haul (Rp/g)")}<input id="past-price" type="number" required min="1" max="1000000000"></label>
       <label class="check"><input type="checkbox" required>${tr("Saya sudah memeriksa kesinambungan nisab selama haul dan nilai pada tanggal ini.")}</label>
       <button class="btn primary">${tr("Gunakan konfirmasi manual")}</button></form></details>`
          : ''
      }
      <details><summary>${tr("Riwayat harta")}</summary><small>${tr("Catatan terakhir setiap hari saat Ragad dibuka. Perubahan di sela pencatatan bisa terlewat. Hari tanpa harga bertanggal tidak diisi otomatis.")}</small>
      ${
        z.history
          .slice()
          .reverse()
          .map(
            (s) =>
              `<p>${s.date} · ${money(s.wealth)} / ${money(s.nisab)}<br><small>${esc(s.source)} · ${money(s.price, { force: true })}/g</small></p>`,
          )
          .join('') || `<p>${tr("Belum ada histori.")}</p>`
      }</details>
    </section>
    </div>
    <details class="card mvp-form"><summary>Zakat fitrah${demo?' &middot; Premium':''}</summary>
      ${demo?`<div class="demo-route-note fitrah-preview" data-tier="premium"><span class="demo-route-icon">${ic('lock')}</span><div><b>Premium &middot; ${locale()==='en-GB'?'Demo preview':'Pratinjau demo'}</b><p>${locale()==='en-GB'?'Sample calculation only. Saving, recording payment and reminders are locked in demo.':'Perhitungan contoh saja. Penyimpanan, pencatatan pembayaran dan pengingat terkunci di demo.'}</p></div><a class="btn soft" href="./paket.html?plan=premium#paket">${locale()==='en-GB'?'Compare plans':'Bandingkan paket'}</a></div>`:''}
    <section class="zakat-calc">
      <div class="card-head"><h2>${tr('Zakat Fitrah')}</h2></div>
      <div class="zakat-kpis">
        <div><small>${tr('Anggota keluarga')}</small><b>${config.fitrahPeople}</b></div>
        <div><small>${tr('Total beras')}</small><b>${calc.fitrahRice.toLocaleString(locale())} kg</b></div>
        <div><small>${tr('Nilai fitrah')}</small><b>${config.fitrahRate ? money(calc.fitrahAmount) : tr('Belum diatur')}</b></div>
      </div>
      <p class="muted small">${tr('Isi nilai fitrah per orang sesuai ketetapan daerah. Nilai tidak diisi otomatis.')}</p>
      ${config.fitrahRate ? `<button class="btn primary block" type="button" data-charity="fitrah" data-amount="${calc.fitrahAmount}">${ic('plus')}${tr('Catat pembayaran zakat fitrah')}</button>` : ''}
      <div class="zakat-reminder-note">${ic('bell')}<span><b>${reminderStatus}</b><small>${tr('Bayar sebelum salat Id. Pengingat: H-7, H-1, dan 2 jam sebelumnya.')}</small></span></div>
      <button type="button" class="btn soft" data-config="zk-people">${tr('Atur jumlah orang dan nilai fitrah')}</button>
    </section>
    <form id="fitrah">
        <div class="zakat-settings-group">
          <h3>${tr('Zakat Fitrah')}</h3>
          <label class="field"><span>${tr('Jumlah orang')}</span><input id="zk-people" type="number" min="1" max="100" step="1" value="${config.fitrahPeople}"></label>
          <label class="field"><span>${tr('Beras per orang (kg)')}</span><input id="zk-rice" type="number" min="0.1" max="10" step="0.1" value="${config.fitrahRiceKg}">
            <small class="muted">${tr('Awal 2,5 kg per orang; sesuaikan ketentuan setempat.')}</small></label>
          <label class="field"><span>${tr('Nilai fitrah per orang (Rp)')}</span><input id="zk-fitrah" type="number" min="0" step="1000" value="${config.fitrahRate}">
            <small class="muted">${tr('Isi nilai resmi tahun ini dari lembaga zakat setempat.')}</small></label>
          <div class="zakat-settings-group">
            <h4>${tr('Pengingat sebelum salat Id')}</h4>
            <p class="muted small">${tr('Pengingat H-7, H-1, dan 2 jam sebelum salat Id. Pastikan jadwal sesuai pengumuman setempat.')}</p>
            <label class="field"><span>${tr('Tanggal Hari Raya Idulfitri')}</span><input id="zk-eid-date" type="date" value="${esc(config.fitrahEidDate)}"></label>
            <label class="field"><span>${tr('Waktu salat Id di daerah Anda')}</span><input id="zk-eid-time" type="time" value="${esc(config.fitrahPrayerTime)}"></label>
            <label class="zakat-check"><input id="zk-reminder" type="checkbox" ${config.fitrahReminderEnabled ? 'checked' : ''}><span>${tr('Aktifkan pengingat zakat fitrah')}</span></label>
            <p class="muted small">${tr('Perlu izin notifikasi. Pengiriman saat aplikasi tertutup bergantung pada dukungan browser.')}</p>
          </div>
        </div>
    <button class="btn soft">${tr("Simpan pengaturan fitrah")}</button></form></details>
    <a href="privasi.html">${tr("Privasi dan syarat penggunaan")}</a>`;
  $('#journey-fitrah',page).onclick=()=>{
    const target=page.querySelector('#fitrah')?.closest('details');
    if(!target)return;
    target.open=true;
    target.querySelector('summary')?.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  };
  const locked = !demo && requiredPlan('fitrah', state.startedFree);
  if (locked) {
    const details = page.querySelector('#fitrah').closest('details');
    $('#journey-fitrah',page).onclick=()=>{details.open=true;details.querySelector('summary')?.focus({preventScroll:true});details.scrollIntoView({block:'start'});};
    details.innerHTML = `<summary>Zakat fitrah · Premium</summary><a class="btn soft" href="landing.html#paket">${locale()==='en-GB'?'Compare plans':'Bandingkan paket'}</a>`;
  }
  page.querySelectorAll('[data-zjump]').forEach(btn=>btn.onclick=()=>{const target=btn.dataset.zjump;if(target==='fitrah'){ $('#journey-fitrah',page).click(); return; } if(target==='mal'){page.querySelector('.zakat-intro')?.scrollIntoView({block:'start'});return;} const details=$('#giving-history',page);details.open=true;const select=$('#kind',page);select.value=target;select.dispatchEvent(new Event('change'));details.scrollIntoView({block:'start'});});
  const val = (id) => $('#' + id, page).value;
  const calendar = $('#dates', page);
  if (calendar) calendar.onclick = () => downloadCalendar(z);
  $('#add-gold', page).onclick = () => openAssetSheet(null, 'likuid', 'emas');
  if (!locked) $('[data-config]', page).onclick = () => $('#zk-people', page).focus();
  $('#period', page).onchange = $('#kind', page).onchange = () => {
    $('#totals', page).innerHTML = summary(val('period'));
    $('#records', page).innerHTML = records(val('period'), val('kind'));
  };
  $$('[data-charity]', page).forEach(
    (b) => (b.onclick = () => openTxSheet(null, payment(b.dataset.charity, Number(b.dataset.amount) || 0))),
  );
  page.querySelector('#edit-annual').onclick = () => {
    const target = page.querySelector('#month');
    target.closest('details').open = true;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center'});
  };
  function bind(id, values) {
    $('#' + id, page).onsubmit = async (e) => {
      e.preventDefault();
      if (demo || requiredPlan('zakat',state.startedFree)) return;
      try {
        await saveTracking({ ...config, ...values() });
        eventCount('wealth_setup_completed');
        if (id === 'tracker' && (val('start') || val('month'))) eventCount('haul_date_set');
        render();
        toast(tr("Pengaturan disimpan"));
      } catch {
        toast(tr("Belum tersimpan. Periksa ruang penyimpanan lalu coba lagi."));
      }
    };
  }
  bind('tracker', () => ({
    goldPricePerGram: Number(val('price')),
    manualDate: val('price') ? day : '',
    haulStart: val('start'),
    suggestion: Number(val('suggest')),
    confirmed: val('start') === config.haulStart ? config.confirmed : null,
    tanggalZakatTahunan: val('month') ? val('month') + '-' + pad(Number(val('day'))) : '',
    excludedWallets: $$('[name=exclude]:checked', page).map((el) => el.value),
  }));
  if (due)
    bind('confirm-haul', () => ({
      confirmed: { date: z.due, price: Number(val('past-price')), wealth: Number(val('past-wealth')) },
    }));
  if (demo && !locked) {
    const form=$('#fitrah',page);
    form.querySelectorAll('button,#zk-eid-date,#zk-eid-time,#zk-reminder').forEach(el=>el.disabled=true);
    page.querySelector('[data-charity=fitrah]')?.setAttribute('disabled','');
    const fields=['#zk-people','#zk-rice','#zk-fitrah'];
    const update=()=>{
      const values=fields.map(id=>$(id,page));
      if(values.some(el=>!el.value||!el.validity.valid)) return;
      const [n,rice,rate]=values.map(el=>Number(el.value));
      const nodes=form.closest('details').querySelectorAll('.zakat-kpis b');
      nodes[0].textContent=n;nodes[1].textContent=(n*rice).toLocaleString(locale())+' kg';nodes[2].innerHTML=rate?money(n*rate):tr('Belum diatur');
    };
    fields.forEach(id=>$(id,page).addEventListener('input',update));
    form.addEventListener('submit',event=>event.preventDefault());
  }
  if (!demo && !locked) bind('fitrah', () => ({
    fitrahPeople: $('#zk-people', page).value,
    fitrahRiceKg: $('#zk-rice', page).value,
    fitrahRate: $('#zk-fitrah', page).value,
    fitrahEidDate: $('#zk-eid-date', page).value,
    fitrahPrayerTime: $('#zk-eid-time', page).value,
    fitrahReminderEnabled: $('#zk-reminder', page).checked,
  }));
}
