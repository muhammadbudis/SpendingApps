import { t as uiText, locale as uiLocale } from "../core/i18n.js";
import { groupRows } from './budget-model.js';
import { lang } from '../core/i18n.js';
import { Z } from '../config/zakat-config.js';
import { demo } from '../config/demo.js';
import { requiredPlan } from '../config/edition.js';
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
    <label>${uiText("Jenis pemberian")}<select id="zis-kind"><option value="">${uiText("Pengeluaran biasa")}</option>
    ${Object.entries(Z.kategori)
      .map(([k, label]) => `<option value="${k}" ${k === v.zis ? 'selected' : ''}>${uiText(label)}</option>`)
      .join('')}</select></label>
    ${
      v.zis
        ? `<label>${uiText("Penerima atau kegiatan")}<input id="zis-to" maxlength="120" placeholder="${uiText("Nama atau jenis penerima")}" value="${esc(v.recipient)}"></label>
    <small>${uiText("Donasi untuk masjid otomatis dicatat sebagai infak. Untuk penerima di luar delapan asnaf, pilih infak atau sedekah.")}</small>`
        : ''
    }
    ${tax ? `<label>${uiText("Asnaf penerima")}<select id="zis-asnaf"><option value="">${uiText("Pilih asnaf")}</option>${Z.daftarDelapanAsnaf.map((a) => `<option ${a === v.asnaf ? 'selected' : ''}>${a}</option>`).join('')}</select></label>` : ''}
    ${v.zis === 'mal' ? `<label>${uiText("Tanggal haul terkait (opsional)")}<input type="date" id="zis-haul" max="${today()}" value="${esc(v.haulRef)}"></label>` : ''}
  </div>`;
}
export function summary(period = today().slice(0, 7)) {
  const totals = [0, 0, 0];
  for (const t of state.items) {
    if (!t.zis || t.type !== 'expense' || !t.date.startsWith(period) || t.date > today()) continue;
    const i = { mal: 0, fitrah: 0, infak: 1, sedekah: 2 }[t.zis];
    if (Number.isInteger(i)) totals[i] += t.amount;
  }
  return `<div class="zis-grid">${['Zakat', 'Infak', 'Sedekah'].map((name, i) => `<div><small>${uiText(name)}</small><br><b>${money(totals[i])}</b></div>`).join('')}</div>`;
}
export function homeGiving() {
  return `<section class="card giving"><header><b>${uiText("Ditunaikan bulan ini")}</b><a href="#zakat">Riwayat</a></header>${summary()}</section>`;
}
export function incomeResult(sheet, open, before, wallet) {
  const z = tracking();
  sheet.innerHTML = `<div class="sheet-in income-result"><h2>${uiText("Pemasukan tersimpan")}</h2>
    <p>${uiText("Harta tercatat")} ${money(before)} → ${money(z.wealth)}</p>
    ${isHidden() ? `<button class="btn soft" id="show-impact">${uiText("Lihat nominal dan progres")}</button>` : ''}
    ${zakatCard(false, z)}
    <p class="small muted">${uiText("Pemasukan ini memperbarui harta tercatat. Estimasi zakat mal mengikuti nisab dan haul tahunan.")}</p>
    <p>${uiText("Ingin menyisihkan sebagian rezekimu untuk infak atau sedekah? Berapa pun, sesuai kemampuanmu.")}</p>
    <div class="mvp-actions"><button class="btn soft" data-give="infak">${uiText("Infak")}</button><button class="btn soft" data-give="sedekah">${uiText("Sedekah")}</button></div>
    <a class="btn primary" id="salary-plan-link" href="#budgets">${lang === 'en' ? 'Plan this month’s income' : 'Atur gaji bulan ini'}</a>
    <button class="btn soft" id="later">${uiText("Nanti saja")}</button></div>`;
  const reveal = sheet.querySelector('#show-impact');
  if (reveal)
    reveal.onclick = () => {
      sheet.querySelector('p').textContent =
        uiText("Harta tercatat ") + money(before, { force: true }) + ' → ' + money(z.wealth, { force: true });
      reveal.textContent = z.price
        ? z.pct.toLocaleString(uiLocale(), { maximumFractionDigits: 1 }) + uiText("% menuju nisab")
        : uiText("Harga belum tersedia");
      reveal.disabled = true;
      setTimeout(() => {
        if (reveal.isConnected && sheet.open) sheet.close();
      }, 30000);
    };
  sheet.querySelectorAll('a').forEach(a => a.onclick = () => sheet.close());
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

// Monthly budget snapshot; the cash-constrained daily estimate is shown separately on Home.
export function familySnapshot(ym, stats) {
  const groups = groupRows(ym);
  const spending=groups.filter(g=>!g.reserved&&!g.saving);
  const left=spending.reduce((total,g)=>total+g.amount-g.spent,0);
  const lock = !demo && requiredPlan('zakat',state.startedFree);
  const given = stats.items.reduce((n,t) => t.type === 'expense' && t.date <= today() &&
    Object.hasOwn(Z.kategori,t.zis) ? n+t.amount : n,0);
  const en = lang === 'en';
  const tiles = [
    ['budgets', en?'Budgeted spending left':'Sisa pos belanja', spending.length ? money(left) : (en?'Set budget':'Atur anggaran')],
    ['goals', en?'Saved this month':'Ditabung bulan ini', money(stats.saved)],
    ['zakat', en?'Given this month':'Berbagi bulan ini',lock ? 'Premium' : money(given)]
  ];
  return `<nav class="family-snapshot" aria-label="${en?'Household overview':'Ringkasan keluarga'}">${tiles.map(([route,title,value])=>
    `<a href="#${route}"><small>${title}</small><b>${value}</b></a>`).join('')}</nav>`;
}

export function givingReport(items) {
  const en = lang === 'en';
  if (!demo && requiredPlan('zakat',state.startedFree)) return '<div class="view-content giving-report"><section class="card"><h2>'+ (en?'Giving history &middot; Premium':'Riwayat kebaikan &middot; Premium') +'</h2><p class="small muted">'+ (en?'Open Zakat & Giving for a preview of the dedicated history. Your recorded expenses remain available in transaction history.':'Buka Zakat & Kebaikan untuk melihat pratinjau riwayat khusus. Pengeluaran tercatat tetap ada dalam riwayat transaksi.') +'</p><a class="btn soft" href="#zakat">'+(en?'View Premium feature':'Lihat fitur Premium')+'</a></section></div>';
  const entries = items.filter(t => t.type==='expense' && t.date<=today() && Object.hasOwn(Z.kategori,t.zis));
  const rows = Object.entries(Z.kategori).map(([kind,title])=>{
    const selected = entries.filter(t=>t.zis===kind);
    return `<div class="giving-row"><span>${esc(uiText(title))}<small>${selected.length} ${en?'entries':'catatan'}</small></span>
      <b>${money(selected.reduce((total,t)=>total+t.amount,0))}</b></div>`;
  });
  return `<div class="view-content giving-report"><div class="giving-head">
    <section class="card"><h2>${en?'Giving history':'Laporan kebaikan'}</h2>
      <p class="small muted">${en?'Recorded payments for this period. No new zakat calculation.':'Pembayaran tercatat pada periode pilihan. Tidak ada perhitungan zakat baru.'}</p>
      <div class="giving-total">${money(entries.reduce((total,t)=>total+t.amount,0))}</div>
      ${rows.join('')}
      <a href="#zakat" class="btn soft">${en?'Open giving records':'Buka Zakat & Kebaikan'} →</a>
    </section>
    <section class="card share-good"><h2>${en?'Share a reminder':'Bagikan pengingat'}</h2>
      <p class="small muted">${en?'Only the image below is shared, without personal data.':'Hanya gambar di bawah ini yang dibagikan. Tanpa nominal, nama, penerima, atau riwayat.'}</p>
      <canvas width="1080" height="720" role="img" aria-label="${en?'Make room for giving, at your own pace.':'Sisihkan ruang untuk berbagi, sesuai kemampuan.'}"></canvas>
      <div class="good-actions"><button class="btn primary" id="save-good">${en?'Download PNG':'Unduh kartu'}</button>
      <button class="btn soft" id="share-good" hidden>${en?'Share':'Bagikan'}</button></div>
      <small role="status"></small>
    </section></div></div>`;
}

// Only the locale affects this image. Never copy the report DOM or ledger into a shared file.
export function prepareGivingCard(page) {
  const canvas = page.querySelector('.share-good canvas');
  if (!canvas || canvas.dataset.ready) return;
  canvas.dataset.ready='1';
  const ctx = canvas.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,1080,720);
  gradient.addColorStop(0,'#103b33');
  gradient.addColorStop(1,'#276b50');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,1080,720);
  ctx.strokeStyle='#e6cd852c';
  ctx.lineWidth=2;
  for(let i=0;i<22;i++){
    ctx.beginPath();ctx.arc(1070,720,80+i*21,0,2*Math.PI);ctx.stroke();
  }
  ctx.fillStyle='#ffda91';ctx.font='bold 42px sans-serif';ctx.fillText('✦  Ragad',76,110);
  const en=lang==='en';
  ctx.fillStyle='#fff9ed';ctx.font='bold 78px sans-serif';
  ctx.fillText(en?'Make room':'Sisihkan ruang',76,308,930);
  ctx.fillText(en?'for giving.':'untuk berbagi.',76,405,930);
  ctx.fillStyle='#ffda91';ctx.font='40px sans-serif';
  ctx.fillText(en?'At your own pace.':'Sesuai kemampuan, sekecil apa pun.',76,540,930);
  const save=page.querySelector('#save-good');
  const share=page.querySelector('#share-good');
  const status=page.querySelector('.share-good [role=status]');
  save.disabled=true;
  if(demo){status.textContent=en?'Download and sharing are locked in demo.':'Unduh dan bagikan terkunci di demo.';return;}
  canvas.toBlob(blob=>{
    if(!blob){status.textContent=en?'Image unavailable':'Gambar belum tersedia';return;}
    const file=new File([blob],'ragad-kebaikan.png',{type:'image/png'});
    save.disabled=false;
    save.onclick=()=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(file);
      a.download=file.name;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    };
    if(navigator.share && navigator.canShare?.({files:[file]})){
      share.hidden=false;
      share.onclick=async()=>{
        try {await navigator.share({files:[file]});}
        catch(error){if(error.name!=='AbortError') status.textContent=en?'Download the image instead.':'Silakan unduh kartu.';}
      };
    }
  },'image/png');
}
