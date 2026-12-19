import { sectionPicker } from '../ui/widgets.js';
import { hasCharityTools } from '../config/edition.js';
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
  if (!hasCharityTools) {
    page.innerHTML = '<section class="card"><h2>Zakat &amp; Kebaikan tersedia di Premium</h2><p>Hitung zakat mal dan fitrah keluarga serta catat pembayaran zakat, infaq, dan sedekah.</p><a href="./landing.html#premium">Lihat Premium</a></section>';
    return;
  }
  const config = cleanZakatConfig(state.zakat);
  const calc = calculations(config);
  const reminderStatus = !config.fitrahReminderEnabled
    ? tr('Pengingat sedang dimatikan.')
    : !config.fitrahEidDate || !PRAYER_TIME_RX.test(config.fitrahPrayerTime)
      ? tr('Isi tanggal dan waktu salat Id agar pengingat aktif.')
      : config.fitrahEidDate < today()
        ? tr('Tanggal Hari Raya lewat. Isi tanggal berikutnya.')
        : tr('Pengingat aktif untuk {date}, salat Id pukul {time}.', { date: dayLabel(config.fitrahEidDate), time: config.fitrahPrayerTime });
  const reachedNisab = calc.zakatable >= calc.nisab;
  const malStatus = !reachedNisab
    ? tr('Harta bersih belum mencapai nisab.')
    : !config.haulStart
      ? tr('Nisab tercapai. Isi tanggal mulai haul.')
      : !calc.haulReached
        ? tr('Nisab tercapai. Perkiraan haul selesai {date}.', { date: dayLabel(calc.haulDue) })
        : tr('Nisab dan haul tercapai. Perkiraan zakat maal 2,5%.');
  const records = state.items
    .filter((item) => isExpense(item) && CHARITY_TX.test(`${item.category} ${item.subcategory} ${item.note}`))
    .slice(0, 8);

  page.innerHTML = `
    <div class="giving-head">
    <section class="card zakat-intro">
      <div class="zakat-intro-icon">${ic('gift')}</div>
      <div><h2>${tr('Zakat & Kebaikan')}</h2><p class="muted small">${tr('Hitung zakat maal dan fitrah. Catat infaq atau sedekah sebagai transaksi.')}</p></div>
    </section>
    <section class="card zakat-giving">
      <div class="card-head"><h2>${tr('Infaq & Sedekah')}</h2></div>
      <p class="muted small">${tr('Pilih jenis pemberian untuk membuka formulir transaksi.')}</p>
      <div class="zakat-actions">
        <button class="btn soft" type="button" data-charity="infaq">${ic('plus')}${tr('Catat Infaq')}</button>
        <button class="btn soft" type="button" data-charity="sedekah">${ic('plus')}${tr('Catat Sedekah')}</button>
      </div>
    </section>
    </div>
    <div class="zakat-calculators">
    <section class="card zakat-calc">
      <div class="card-head"><h2>${tr('Zakat Mal')}</h2><span class="tag">${tr('Nisab 85 g')}</span></div>
      <p class="muted small">${tr('Nisab 85 g emas; kadar 2,5%. Hitungannya memakai saldo positif dan aset tercatat.')}</p>
      <div class="zakat-kpis">
        <div><small>${tr('Harta tercatat')}</small><b>${money(calc.wealthTotal)}</b></div>
        <div><small>${tr('Nisab saat ini')}</small><b>${money(calc.nisab)}</b></div>
        <div><small>${tr('Harta setelah pengurang')}</small><b>${money(calc.zakatable)}</b></div>
      </div>
      <details class="zakat-details"><summary>${tr('Rincian harta')}</summary><div class="zakat-breakdown">
        <div><span>${tr('Saldo dompet positif')}</span><b>${money(calc.cash)}</b></div>
        <div><span>${tr('Emas, likuid, deposito')}</span><b>${money(calc.goldAndLiquid)}</b></div>
        <div><span>${tr('Investasi tercatat')}</span><b>${money(calc.investments)}</b></div>
        <div><span>${tr('Harta tambahan')}</span><b>${money(config.otherZakatableAssets)}</b></div>
        <div><span>${tr('Pengurang utang')}</span><b>−${money(config.deductibleDebt)}</b></div>
      </div>
      </details>
      <div class="zakat-status ${calc.malDue ? 'is-due' : ''}">${ic(calc.malDue ? 'check' : 'info')}<span>${malStatus}</span></div>
      ${calc.malDue ? `<div class="zakat-due"><span>${tr('Perkiraan zakat maal')}</span><b>${money(calc.malDue)}</b></div>
        <button class="btn primary block" type="button" data-charity="mal" data-amount="${calc.malDue}">${ic('plus')}${tr('Catat pembayaran zakat maal')}</button>` : ''}
      <button type="button" class="btn soft" data-config="zk-gold">${tr('Atur harta dan haul')}</button>
    </section>
    <section class="card zakat-calc">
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
    </div>
    <details class="card zk-options"><summary>${tr('Pengaturan zakat')}</summary><div class="zakat-settings">
      <p class="muted small">${tr('Atur seperlunya sesuai ketetapan zakat di daerah Anda.')}</p>
      <form id="zakat-settings" class="zakat-form">
        <div class="zakat-settings-group">
          <h3>${tr('Zakat Mal')}</h3>
          <p class="muted small">${tr('Hanya mencatat zakat fitrah? Bagian ini boleh dilewati.')}</p>
          <label class="field"><span>${tr('Harga emas per gram (opsional, Rp)')}</span><input id="zk-gold" type="number" min="0" step="1000" value="${config.goldPricePerGram || ''}" placeholder="${Math.round(calc.automaticPrice || DEFAULT_GOLD_PRICE)}">
            <small class="muted">${tr('Kosongkan untuk memakai harga emas yang tersedia.')}</small></label>
          <label class="field"><span>${tr('Utang jangka pendek (Rp)')}</span><input id="zk-debt" type="number" min="0" step="1000" value="${config.deductibleDebt}"></label>
          <label class="field"><span>${tr('Harta usaha yang memenuhi syarat (Rp)')}</span><input id="zk-other" type="number" min="0" step="1000" value="${config.otherZakatableAssets}">
            <small class="muted">${tr('Contoh: stok usaha atau piutang yang memenuhi syarat. Rumah dan barang pribadi tak perlu diisi.')}</small></label>
          <label class="field"><span>${tr('Tanggal mulai haul')}</span><input id="zk-haul" type="date" value="${esc(config.haulStart)}">
            <small class="muted">${tr('Mulai haul saat harta mencapai nisab. Perkiraan 354 hari.')}</small></label>
        </div>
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
        <p class="error" id="zakat-error" role="alert"></p>
        <button class="btn ghost block" type="submit">${ic('check')}${tr('Simpan pengaturan')}</button>
      </form>
    </div></details>
    <section class="card zakat-history">
      <div class="card-head"><h2>${tr('Riwayat kebaikan')}</h2><span class="muted small">${tr('Terbaru')}</span></div>
      ${records.length ? records.map((item) => `<div class="zakat-record"><span><b>${esc(item.note || item.subcategory || item.category)}</b><small>${esc(dayLabel(item.date))}</small></span><strong>${money(item.amount)}</strong></div>`).join('') : `<p class="muted small">${tr('Belum ada catatan zakat, infaq, atau sedekah.')}</p>`}
    </section>
    <p class="zakat-disclaimer">${ic('info')}<span>${tr('Perkiraan umum, bukan fatwa. Pastikan harta, haul, nilai, dan penyaluran sesuai arahan lembaga zakat atau pembimbing tepercaya.')}</span></p>`;

  const history = $('.zakat-history', page);
  const tools = [...page.children].filter(el => !el.matches('.zakat-intro,.zakat-history'));
  sectionPicker('givingSection', ['Zakat & Kebaikan', 'Riwayat kebaikan'], [tools, [history]]);

  $$('[data-config]', page).forEach(button => button.onclick = () => {
    $('.zk-options', page).open = true;
    document.getElementById(button.dataset.config).focus();
  });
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
