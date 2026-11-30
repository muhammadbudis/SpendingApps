import { locale, t as tr } from '../core/i18n.js';
import { dayLabel, money, today } from '../core/format.js';
import { cleanZakatConfig } from '../core/sanitize.js';
import { allWallets, isExpense, state } from '../core/state.js';
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { goldPrice as goldMarketPrice } from '../services/gold.js';
import { $, $$, esc } from '../core/utils.js';
import { payPreset } from '../features/zakat.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';
import { openTxSheet } from './transaction-form.js';

const NISAB_GRAMS = 85;
const ZAKAT_RATE = 0.025;
const DEFAULT_GOLD_PRICE = 2200000;
const CHARITY_TX = /zakat|sedekah|sedeqah|shodaqoh|infa[qk]|wakaf/i;
const PRAYER_TIME_RX = /^([01]\d|2[0-3]):[0-5]\d$/;

function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}

function calculations(config) {
  const automaticPrice = goldMarketPrice()?.perGram || Number(state.settings.zakatNisab) / NISAB_GRAMS;
  const goldPrice = config.goldPricePerGram || automaticPrice || DEFAULT_GOLD_PRICE;
  const cash = allWallets().reduce((total, [, balance]) => total + Math.max(0, balance), 0);
  const goldAndLiquid = (state.assets || []).filter((asset) => ['emas', 'likuid', 'deposito'].includes(asset.kind))
    .reduce((total, asset) => total + Math.max(0, Number(asset.value) || 0), 0);
  const investments = (state.assets || []).filter((asset) => asset.kind === 'investasi')
    .reduce((total, asset) => total + Math.max(0, Number(asset.value) || 0), 0);
  const wealthTotal = cash + goldAndLiquid + investments + config.otherZakatableAssets;
  const zakatable = Math.max(0, wealthTotal - config.deductibleDebt);
  const nisab = NISAB_GRAMS * goldPrice;
  const haulDue = config.haulStart ? addDays(config.haulStart, 354) : '';
  const haulReached = !!haulDue && today() >= haulDue;
  const malDue = zakatable >= nisab && haulReached ? Math.round(zakatable * ZAKAT_RATE) : 0;
  return {
    automaticPrice, goldPrice, cash, goldAndLiquid, investments, wealthTotal, zakatable, nisab, haulDue, haulReached, malDue,
    fitrahRice: config.fitrahPeople * config.fitrahRiceKg,
    fitrahAmount: config.fitrahPeople * config.fitrahRate,
  };
}

function donationPreset(kind, amount) {
  const base = payPreset(kind === 'infaq' || kind === 'sedekah' ? 'sedekah' : 'zakat', amount);
  const notes = { mal: 'Zakat Mal', fitrah: 'Zakat Fitrah', infaq: 'Infaq', sedekah: 'Sedekah' };
  return { ...base, note: tr(notes[kind]) };
}

export function renderZakat(page) {
  const config = cleanZakatConfig(state.zakat);
  const calc = calculations(config);
  const reminderStatus = !config.fitrahReminderEnabled
    ? tr('Pengingat sedang dimatikan.')
    : !config.fitrahEidDate || !PRAYER_TIME_RX.test(config.fitrahPrayerTime)
      ? tr('Lengkapi tanggal Hari Raya dan waktu salat untuk mengaktifkan pengingat.')
      : config.fitrahEidDate < today()
        ? tr('Tanggal Hari Raya sudah lewat. Perbarui tanggal untuk pengingat berikutnya.')
        : tr('Pengingat aktif untuk {date}, salat Id pukul {time}.', { date: dayLabel(config.fitrahEidDate), time: config.fitrahPrayerTime });
  const reachedNisab = calc.zakatable >= calc.nisab;
  const malStatus = !reachedNisab
    ? tr('Harta bersih belum mencapai nisab.')
    : !config.haulStart
      ? tr('Nisab tercapai. Isi tanggal awal haul untuk memperkirakan jatuh tempo.')
      : !calc.haulReached
        ? tr('Nisab tercapai. Perkiraan haul selesai {date}.', { date: dayLabel(calc.haulDue) })
        : tr('Nisab dan haul tercapai. Perkiraan zakat maal 2,5%.');
  const records = state.items
    .filter((item) => isExpense(item) && CHARITY_TX.test(`${item.category} ${item.subcategory} ${item.note}`))
    .slice(0, 8);

  page.innerHTML = `
    <section class="card zakat-intro">
      <div class="zakat-intro-icon">${ic('gift')}</div>
      <div><h2>${tr('Zakat & Kebaikan')}</h2><p class="muted small">${tr('Hitung zakat maal dan fitrah, lalu catat infaq atau sedekah melalui transaksi biasa.')}</p></div>
    </section>
    <section class="card zakat-calc">
      <div class="card-head"><h2>${tr('Zakat Mal')}</h2><span class="tag">${tr('Nisab 85 g')}</span></div>
      <p class="muted small">${tr('Dasar awal: nisab 85 gram emas dan kadar 2,5%. Harta yang dipakai adalah saldo dompet positif, emas, dan aset likuid yang tercatat.')}</p>
      <div class="zakat-kpis">
        <div><small>${tr('Harta tercatat')}</small><b>${money(calc.wealthTotal)}</b></div>
        <div><small>${tr('Nisab saat ini')}</small><b>${money(calc.nisab)}</b></div>
        <div><small>${tr('Harta setelah pengurang')}</small><b>${money(calc.zakatable)}</b></div>
      </div>
      <div class="zakat-breakdown">
        <div><span>${tr('Saldo dompet positif')}</span><b>${money(calc.cash)}</b></div>
        <div><span>${tr('Emas, likuid, deposito')}</span><b>${money(calc.goldAndLiquid)}</b></div>
        <div><span>${tr('Investasi tercatat')}</span><b>${money(calc.investments)}</b></div>
        <div><span>${tr('Harta lain yang Anda masukkan')}</span><b>${money(config.otherZakatableAssets)}</b></div>
        <div><span>${tr('Pengurang utang')}</span><b>−${money(config.deductibleDebt)}</b></div>
      </div>
      <div class="zakat-status ${calc.malDue ? 'is-due' : ''}">${ic(calc.malDue ? 'check' : 'info')}<span>${malStatus}</span></div>
      ${calc.malDue ? `<div class="zakat-due"><span>${tr('Perkiraan zakat maal')}</span><b>${money(calc.malDue)}</b></div>
        <button class="btn primary block" type="button" data-charity="mal" data-amount="${calc.malDue}">${ic('plus')}${tr('Catat pembayaran zakat maal')}</button>` : ''}
    </section>
    <section class="card zakat-calc">
      <div class="card-head"><h2>${tr('Zakat Fitrah')}</h2></div>
      <div class="zakat-kpis">
        <div><small>${tr('Anggota keluarga')}</small><b>${config.fitrahPeople}</b></div>
        <div><small>${tr('Beras (perkiraan total)')}</small><b>${calc.fitrahRice.toLocaleString(locale())} kg</b></div>
        <div><small>${tr('Nilai lokal (perkiraan)')}</small><b>${config.fitrahRate ? money(calc.fitrahAmount) : tr('Belum diatur')}</b></div>
      </div>
      <p class="muted small">${tr('Masukkan nilai per orang yang ditetapkan lembaga zakat setempat untuk tahun dan daerah Anda; nilai ini tidak diisi otomatis.')}</p>
      ${config.fitrahRate ? `<button class="btn primary block" type="button" data-charity="fitrah" data-amount="${calc.fitrahAmount}">${ic('plus')}${tr('Catat pembayaran zakat fitrah')}</button>` : ''}
      <div class="zakat-reminder-note">${ic('bell')}<span><b>${reminderStatus}</b><small>${tr('Zakat fitrah sebaiknya ditunaikan sebelum salat Id. Pengingat H-7, H-1, dan 2 jam sebelum waktu salat yang dipilih.')}</small></span></div>
    </section>
    <section class="card zakat-settings">
      <div class="card-head"><h2>${tr('Pengaturan yang mudah')}</h2></div>
      <p class="muted small">${tr('Isi bagian yang diperlukan saja. Nilai lokal mengikuti ketetapan lembaga zakat di daerah Anda.')}</p>
      <form id="zakat-settings" class="zakat-form">
        <div class="zakat-settings-group">
          <h3>${tr('Untuk perkiraan Zakat Mal')}</h3>
          <p class="muted small">${tr('Kalau hanya ingin mencatat Zakat Fitrah, bagian ini boleh dilewati.')}</p>
          <label class="field"><span>${tr('Harga emas per gram (opsional, Rp)')}</span><input id="zk-gold" type="number" min="0" step="1000" value="${config.goldPricePerGram || ''}" placeholder="${Math.round(calc.automaticPrice || DEFAULT_GOLD_PRICE)}">
            <small class="muted">${tr('Biarkan kosong agar aplikasi memakai harga emas yang tersedia.')}</small></label>
          <label class="field"><span>${tr('Utang jangka pendek yang ingin dikurangkan (Rp)')}</span><input id="zk-debt" type="number" min="0" step="1000" value="${config.deductibleDebt}"></label>
          <label class="field"><span>${tr('Harta usaha lain yang memenuhi syarat (Rp)')}</span><input id="zk-other" type="number" min="0" step="1000" value="${config.otherZakatableAssets}">
            <small class="muted">${tr('Contoh: stok dagangan atau piutang yang memenuhi ketentuan. Rumah tinggal dan barang pribadi sehari-hari tidak perlu dimasukkan.')}</small></label>
          <label class="field"><span>${tr('Tanggal mulai menyimpan harta (haul)')}</span><input id="zk-haul" type="date" value="${esc(config.haulStart)}">
            <small class="muted">${tr('Isi saat harta mencapai nisab. Perkiraan satu haul di aplikasi adalah 354 hari.')}</small></label>
        </div>
        <div class="zakat-settings-group">
          <h3>${tr('Zakat Fitrah untuk keluarga')}</h3>
          <label class="field"><span>${tr('Jumlah orang yang dibayarkan zakat fitrahnya')}</span><input id="zk-people" type="number" min="1" max="100" step="1" value="${config.fitrahPeople}"></label>
          <label class="field"><span>${tr('Beras per orang (kg)')}</span><input id="zk-rice" type="number" min="0.1" max="10" step="0.1" value="${config.fitrahRiceKg}">
            <small class="muted">${tr('Nilai awal 2,5 kg per orang; sesuaikan dengan ketentuan setempat.')}</small></label>
          <label class="field"><span>${tr('Nilai uang per orang dari lembaga zakat setempat (Rp)')}</span><input id="zk-fitrah" type="number" min="0" step="1000" value="${config.fitrahRate}">
            <small class="muted">${tr('Masukkan sendiri nilai tahun ini. Aplikasi tidak menebak tarif resmi.')}</small></label>
          <div class="zakat-settings-group">
            <h4>${tr('Pengingat sebelum salat Id')}</h4>
            <p class="muted small">${tr('Pengingat muncul H-7, H-1, dan 2 jam sebelum waktu salat yang Anda masukkan. Pastikan tanggal dan waktu sesuai pengumuman setempat.')}</p>
            <label class="field"><span>${tr('Tanggal Hari Raya Idulfitri')}</span><input id="zk-eid-date" type="date" value="${esc(config.fitrahEidDate)}"></label>
            <label class="field"><span>${tr('Waktu salat Id di daerah Anda')}</span><input id="zk-eid-time" type="time" value="${esc(config.fitrahPrayerTime)}"></label>
            <label class="zakat-check"><input id="zk-reminder" type="checkbox" ${config.fitrahReminderEnabled ? 'checked' : ''}><span>${tr('Aktifkan pengingat zakat fitrah')}</span></label>
            <p class="muted small">${tr('Pengingat memerlukan izin notifikasi. Saat aplikasi tertutup, pengiriman bergantung pada dukungan browser atau pengaturan Firebase Push.')}</p>
          </div>
        </div>
        <p class="error" id="zakat-error" role="alert"></p>
        <button class="btn ghost block" type="submit">${ic('check')}${tr('Simpan pengaturan')}</button>
      </form>
    </section>
    <section class="card zakat-giving">
      <div class="card-head"><h2>${tr('Infaq & Sedekah')}</h2></div>
      <p class="muted small">${tr('Pembayaran dicatat sebagai transaksi pengeluaran, sehingga tetap masuk ke laporan dan sinkronisasi keluarga.')}</p>
      <div class="zakat-actions">
        <button class="btn soft" type="button" data-charity="infaq">${ic('plus')}${tr('Catat Infaq')}</button>
        <button class="btn soft" type="button" data-charity="sedekah">${ic('plus')}${tr('Catat Sedekah')}</button>
      </div>
    </section>
    <section class="card zakat-history">
      <div class="card-head"><h2>${tr('Riwayat kebaikan')}</h2><span class="muted small">${tr('Terbaru')}</span></div>
      ${records.length ? records.map((item) => `<div class="zakat-record"><span><b>${esc(item.note || item.subcategory || item.category)}</b><small>${esc(dayLabel(item.date))}</small></span><strong>${money(item.amount)}</strong></div>`).join('') : `<p class="muted small">${tr('Belum ada pembayaran zakat, infaq, atau sedekah yang tercatat.')}</p>`}
    </section>
    <p class="zakat-disclaimer">${ic('info')}<span>${tr('Kalkulator ini hanya perkiraan umum, bukan fatwa. Pastikan jenis harta, haul, nilai lokal, dan penyaluran sesuai arahan lembaga zakat atau pembimbing yang Anda percaya.')}</span></p>`;

  $('#zakat-settings', page).addEventListener('submit', async (event) => {
    event.preventDefault();
    const next = cleanZakatConfig({
      goldPricePerGram: $('#zk-gold', page).value,
      deductibleDebt: $('#zk-debt', page).value,
      otherZakatableAssets: $('#zk-other', page).value,
      haulStart: $('#zk-haul', page).value,
      fitrahPeople: $('#zk-people', page).value,
      fitrahRiceKg: $('#zk-rice', page).value,
      fitrahRate: $('#zk-fitrah', page).value,
      fitrahEidDate: $('#zk-eid-date', page).value,
      fitrahPrayerTime: $('#zk-eid-time', page).value,
      fitrahReminderEnabled: $('#zk-reminder', page).checked,
    });
    try {
      await db.setKV('zakatConfig', next);
      state.zakat = next;
      cloud.saveMeta();
      toast(tr('Pengaturan zakat disimpan'));
      render();
    } catch (error) {
      $('#zakat-error', page).textContent = tr('Gagal menyimpan: {error}', { error: error.message || String(error) });
    }
  });
  $$('[data-charity]', page).forEach((button) => button.addEventListener('click', () => {
    openTxSheet(null, donationPreset(button.dataset.charity, Number(button.dataset.amount) || 0));
  }));
}
