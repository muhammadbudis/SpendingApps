import { groupRows } from './budget-model.js';
import { daysInMonth } from '../core/format.js';
import { lang } from '../core/i18n.js';
import { Z } from '../config/zakat-config.js';
import { state, allWallets } from '../core/state.js';
import { money, today, isHidden } from '../core/format.js';
import { esc } from '../core/utils.js';
import { tracking, zakatCard } from './zakat.js';

export function payment(zis, amount = 0) {
  const z = tracking();
  return {
    mode: 'expense',
    zis,
    amount,
    category: 'Berbagi',
    subcategory: Z.kategori[zis],
    wallet: allWallets()[0]?.[0] || 'Tunai',
    haulRef: zis === 'mal' && z.due <= today() ? z.due : '',
  };
}
export function givingFields(v) {
  const tax = ['mal', 'fitrah'].includes(v.zis);
  return `<div class="zis-fields">
    <label>Jenis pemberian<select id="zis-kind"><option value="">Pengeluaran biasa</option>
    ${Object.entries(Z.kategori)
      .map(([k, label]) => `<option value="${k}" ${k === v.zis ? 'selected' : ''}>${label}</option>`)
      .join('')}</select></label>
    ${
      v.zis
        ? `<label>Penerima atau kegiatan<input id="zis-to" maxlength="120" placeholder="Nama atau jenis penerima" value="${esc(v.recipient)}"></label>
    <small>Donasi untuk masjid otomatis dicatat sebagai infak. Untuk penerima di luar delapan asnaf, pilih infak atau sedekah.</small>`
        : ''
    }
    ${tax ? `<label>Asnaf penerima<select id="zis-asnaf"><option value="">Pilih asnaf</option>${Z.daftarDelapanAsnaf.map((a) => `<option ${a === v.asnaf ? 'selected' : ''}>${a}</option>`).join('')}</select></label>` : ''}
    ${v.zis === 'mal' ? `<label>Tanggal haul terkait (opsional)<input type="date" id="zis-haul" max="${today()}" value="${esc(v.haulRef)}"></label>` : ''}
  </div>`;
}
export function summary(period = today().slice(0, 7)) {
  const totals = [0, 0, 0];
  for (const t of state.items) {
    if (!t.zis || t.type !== 'expense' || !t.date.startsWith(period) || t.date > today()) continue;
    const i = { mal: 0, fitrah: 0, infak: 1, sedekah: 2 }[t.zis];
    if (Number.isInteger(i)) totals[i] += t.amount;
  }
  return `<div class="zis-grid">${['Zakat', 'Infak', 'Sedekah'].map((name, i) => `<div><small>${name}</small><br><b>${money(totals[i])}</b></div>`).join('')}</div>`;
}
export function homeGiving() {
  return `<section class="card giving"><header><b>Ditunaikan bulan ini</b><a href="#zakat">Riwayat</a></header>${summary()}</section>`;
}
export function incomeResult(sheet, open, before, wallet) {
  const z = tracking();
  sheet.innerHTML = `<div class="sheet-in income-result"><h2>Pemasukan tersimpan</h2>
    <p>Harta tercatat ${money(before)} → ${money(z.wealth)}</p>
    ${isHidden() ? `<button class="btn soft" id="show-impact">Lihat nominal dan progres</button>` : ''}
    ${zakatCard(false, z)}
    <p class="small muted">Pemasukan ini memperbarui harta tercatat. Estimasi zakat mal mengikuti nisab dan haul tahunan.</p>
    <p>Ingin menyisihkan sebagian rezekimu untuk infak atau sedekah? Berapa pun, sesuai kemampuanmu.</p>
    <div class="mvp-actions"><button class="btn soft" data-give="infak">Infak</button><button class="btn soft" data-give="sedekah">Sedekah</button></div>
    <button class="btn primary" id="later">Nanti saja</button></div>`;
  const reveal = sheet.querySelector('#show-impact');
  if (reveal)
    reveal.onclick = () => {
      sheet.querySelector('p').textContent =
        'Harta tercatat ' + money(before, { force: true }) + ' → ' + money(z.wealth, { force: true });
      reveal.textContent = z.price
        ? z.pct.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '% menuju nisab'
        : 'Harga belum tersedia';
      reveal.disabled = true;
      setTimeout(() => {
        if (reveal.isConnected && sheet.open) sheet.close();
      }, 30000);
    };
  sheet.querySelector('a').onclick = () => sheet.close();
  sheet.querySelector('#later').onclick = () => sheet.close();
  sheet.querySelectorAll('[data-give]').forEach(
    (b) =>
      (b.onclick = () => {
        sheet.close();
        open(null, { ...payment(b.dataset.give, state.zakat.suggestion || 0), wallet });
      }),
  );
  sheet.showModal();
}

// The same budgeted spending groups used by Anggaran, including today's allowance.
export function familySnapshot(ym, stats) {
  const groups = groupRows(ym);
  const left = groups.reduce((n, g) => n + g.amount - g.spent, 0);
  const remaining = daysInMonth(ym) - Number(today().slice(-2)) + 1;
  const daily = Math.floor(Math.max(0, left) / remaining);
  const given = stats.items.reduce((n,t) => t.type === 'expense' && t.date <= today() &&
    Object.hasOwn(Z.kategori,t.zis) ? n+t.amount : n,0);
  const en = lang === 'en';
  const tiles = [
    ['budgets', en?'Daily budget':'Patokan hari ini', groups.length ? money(daily) : (en?'Set budget':'Atur anggaran')],
    ['goals', en?'Saved this month':'Ditabung bulan ini', money(stats.saved)],
    ['zakat', en?'Given this month':'Berbagi bulan ini',money(given)]
  ];
  return `<nav class="family-snapshot" aria-label="${en?'Household overview':'Ringkasan keluarga'}">${tiles.map(([route,title,value])=>
    `<a href="#${route}"><small>${title}</small><b>${value}</b></a>`).join('')}</nav>`;
}
