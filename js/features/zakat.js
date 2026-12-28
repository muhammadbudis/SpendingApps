import { t as uiText, locale as uiLocale } from "../core/i18n.js";
import { Z, disclaimer } from '../config/zakat-config.js';
import { evaluate, assetBasis, nextAnnual, days, hijriLabel } from './haul.js';
import { money, today, isHidden } from '../core/format.js';
import { state } from '../core/state.js';
import { demo } from '../config/demo.js';
import { requiredPlan } from '../config/edition.js';
import { esc } from '../core/utils.js';
import { cleanZakatConfig } from '../core/sanitize.js';
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';

export function tracking(config = state.zakat) {
  const day = today();
  const manual =
    config.goldPricePerGram && (config.manualDate === day || (!config.manualDate && !state.gold?.perGram));
  const price = manual ? config.goldPricePerGram : state.gold?.perGram || 0;
  const source = manual ? 'Manual' : state.gold?.source || 'Sumber belum tersedia';
  const date = manual ? config.manualDate : state.gold?.date;
  const basis = assetBasis(state.assets);
  const fresh = !!price && date === day;
  const snapshots = (config.snapshots || []).filter((s) => s.date < day);
  const previous = config.snapshots?.find((s) => s.date === day);
  if (fresh) snapshots.push({ date: day, price, source, grams: basis.grams, deposits: basis.deposits });
  else if (previous) snapshots.push(previous);
  const result = evaluate(state.items, { ...config, snapshots }, day);
  const net = Z.perlakuanUtang === 'dikurangi' ? config.deductibleDebt : 0;
  const wealth = Math.max(0, Math.round(result.cash + basis.deposits + basis.grams * price - net));
  const nisab = price * Z.acuanEmasGram;
  return {
    ...result,
    ...basis,
    wealth,
    nisab,
    source,
    date,
    price,
    fresh,
    snapshots,
    annual: nextAnnual(day, config.tanggalZakatTahunan),
    pct: price ? (100 * wealth) / nisab : 0,
  };
}
export async function saveTracking(config) {
  if (demo || requiredPlan('zakat',state.startedFree)) throw Error('Premium required');
  const workspace = db.workspaceKey();
  const next = cleanZakatConfig({ ...config, tracker: true, snapshots: tracking(config).snapshots });
  await db.setKV('zakatConfig', next);
  if (workspace !== db.workspaceKey()) return;
  state.zakat = next;
  cloud.saveMeta();
}
export function observe(enable = false) {
  if (demo || requiredPlan('zakat',state.startedFree) || state.sharedWorkspace || (!enable && !state.zakat.tracker)) return;
  const { snapshots, fresh } = tracking();
  if (!enable && !fresh) return;
  // Firestore may reorder map keys. Compare the daily observation by value.
  const last = state.zakat.snapshots?.at(-1);
  const current = snapshots.at(-1);
  if (last && current && ['date','price','grams','deposits','source'].every(k => last[k] === current[k])) return;
  return saveTracking(state.zakat);
}
const rupiah = (n) => money(n, { force: true });
export function haulLesson(z) {
  if (!z.fresh) return uiText("Perbarui harga emas agar posisi terhadap nisab bisa diperiksa.");
  if (z.wealth < z.nisab) return uiText("Nisab adalah batas nilai harta. Periksa dompet, deposito, serta berat dan karat emas simpanan yang tercatat.");
  if (z.gap) return uiText("Ada jeda dalam riwayat. Pastikan sendiri apakah harta terus mencapai nisab sepanjang haul.");
  if (z.due && z.due <= today()) return uiText("Cek harta pada tanggal haul dan pembayaran yang sudah tercatat sebelum menunaikan zakat.");
  return uiText("Mencapai nisab adalah langkah awal. Pantau kesinambungan harta hingga genap satu tahun Hijriah.");
}

export function zakatCard(full = false, z = tracking()) {
  if (state.sharedWorkspace)
    return `<div class="card">Buka ruang pribadi untuk memantau harta dan haul.</div>`;
  const day = today(),
    left = z.due ? days(day, z.due) : null;
  const annual = z.annual ? days(day, z.annual) : null;
  const hidden = isHidden();
  const b = Z.pembanding;
  const paid = !z.due
    ? 0
    : state.items
        .filter((t) => t.zis === 'mal' && t.haulRef === z.due && t.date <= day)
        .reduce((a, t) => a + t.amount, 0);
  const label = !z.price
    ? uiText("Harga emas belum tersedia")
    : !z.fresh
      ? uiText("Harga perlu diperbarui")
      : z.wealth >= z.nisab
        ? uiText("Nisab tercapai")
        : uiText("Belum mencapai nisab");
  return `<section class="mal card">
    <div class="track-head"><span>${uiText("Estimasi · Harta & nisab")}</span>${full ? '' : `<a href="#zakat">Detail →</a>`}</div>
    <strong>${z.price ? money(z.wealth) : '—'} ${!hidden && z.price ? `<small> / ${rupiah(z.nisab)}</small>` : ''}</strong>
    ${!hidden && z.price ? `<progress max="100" value="${Math.min(100, z.pct)}" aria-label="${uiText("Progres nisab")}"></progress>` : ''}
    <b>${label} ${!hidden && z.price ? ' · ' + z.pct.toLocaleString(uiLocale(), { maximumFractionDigits: 1 }) + '%' : ''}</b>
    <small>${esc(z.source)} · ${esc(z.date || uiText("tanggal belum tercatat"))} · ${z.price ? rupiah(z.price) + '/g' : '—'}</small>
    ${full && z.source === Z.sumberHarga && state.gold?.usdIdr ? `<small>${uiText("Kurs USD/IDR")} ${rupiah(state.gold.usdIdr)} · currency-api · ${esc(state.gold.fxDate || uiText("tanggal belum tersedia"))}</small>` : ''}
    ${!z.fresh ? `<p>${uiText("Harga hari ini belum tersedia. Gunakan harga manual bertanggal hari ini. Progres sementara tidak menetapkan awal haul.")}</p>` : ''}
    ${z.fresh && z.wealth < z.nisab ? `<p>${uiText("Berdasarkan harta yang tercatat di Ragad, hartamu belum mencapai nisab (")}${rupiah(z.nisab)}${uiText("). Harta yang belum tercatat tidak ikut dihitung. Kamu tetap bisa berinfak atau bersedekah kapan saja.")}</p>${hidden ? '' : `<small>${uiText("Selisih")} ${money(z.nisab - z.wealth)}</small>`}` : ''}
    ${z.reset ? `<p>${uiText("Harta turun di bawah nisab pada ")}${z.reset}${uiText(". Haul mulai lagi saat nisab tercapai.")}</p>` : ''}
    ${
      z.due
        ? `<div class="due" role="status"><b>${left > 0 ? `${left <= 7 ? uiText("Haul mendekat · ") : ''}${left}${uiText(" hari menuju haul")}` : left === 0 ? uiText("Haul jatuh tempo hari ini") : uiText("Tanggal haul telah lewat")}</b>
      <p>${uiText("Mulai")} ${z.start} · Haul ${z.due}<br>${hijriLabel(z.due)}</p>
      ${z.gap ? `<p>${uiText("Histori belum lengkap. Konfirmasi kesinambungan harta saat haul.")}</p>` : ''}
      ${left <= 0 && z.amount === null ? `<p>${z.assessment && !z.gap ? uiText("Harta pada tanggal haul di bawah nisab.") : uiText("Estimasi ditahan sampai data haul dikonfirmasi.")}</p>` : ''}
      ${z.amount !== null ? `<p>${money(z.assessment.wealth)} × ${(Z.kadarZakat * 100).toLocaleString(uiLocale())}% · ${esc(z.assessment.source)} ${rupiah(z.assessment.price)}/g</p><b>${uiText("Estimasi zakat ")}${money(z.amount)}</b><p>${uiText("Ditunaikan untuk periode ini ")}${money(paid)}</p>${paid >= z.amount ? `<p>${uiText("Tercatat lunas. Konfirmasikan awal siklus berikutnya di pengaturan haul.")}</p>` : ''}` : ''}</div>`
        : `<p>${uiText("Haul belum dimulai.")}</p>`
    }
    ${annual !== null ? `<div class="due">${annual === 0 ? 'Hari ini' : annual <= 7 ? annual + uiText(" hari lagi") : uiText("Pengingat tahunan")} · ${hijriLabel(z.annual)} (${z.annual})</div>` : ''}
    ${
      full
        ? `<details class="haul-guide"><summary>${uiText("Bagaimana membaca pelacak ini?")}</summary>
        <p>${uiText("Ragad memakai ")}${Z.hariHaul}${uiText(" hari sebagai perkiraan satu tahun Hijriah. Tanggal sebenarnya bisa berbeda. Pengingat tahunan pilihanmu tidak mengubah hitungan haul.")}</p>
        <p>${uiText("Utang belum dikurangkan. Metode ini, aturan saat harta turun, dan tanggal awal siklus berikutnya masih perlu validasi ahli zakat.")}</p>
        <p>${uiText("Infak dan sedekah bersifat sukarela. Pencatatan pemasukan tidak otomatis menimbulkan kewajiban zakat.")}</p></details>
      <details><summary>${uiText("Harta apa yang dihitung?")}</summary><p>${uiText("Acuan ")}<a href="${Z.sumberDanTanggalVerifikasi.acuanEmasGram.sumber}" target="_blank" rel="noopener">BAZNAS</a>${uiText(" · kadar ")}${(100 * Z.kadarZakat).toLocaleString(uiLocale())}${uiText("% setelah haul jika mencapai nisab.")}</p><p>${uiText("Dompet positif ")}${money(z.cash)}${uiText(" · Deposito ")}${money(z.deposits)}${uiText(" · Emas murni ")}${hidden ? '••' : z.grams.toLocaleString(uiLocale(), { maximumFractionDigits: 4 })}${uiText(" g. Emas simpanan dihitung dari berat × karat / ")}${Z.karatMurni}${uiText(". Utang belum dikurangkan. Jangan catat deposito yang sama sebagai saldo dompet.")}</p>
      <p>${uiText("Perhiasan pribadi, rumah, kendaraan, investasi, perdagangan, aset lain dan emas tanpa data kadar lengkap belum dihitung di Ragad. Tinjau aset lama di menu Aset.")}</p></details>
      <details><summary>${uiText("Mengapa berbeda dari BAZNAS")} ${b.tahun}?</summary><p>${uiText("Ragad menaksir zakat mal dengan ")}${Z.acuanEmasGram}${uiText(" g emas murni (")}${Z.karatMurni}${uiText(" karat) pada tanggal perhitungan. ")}<a href="${b.url}" target="_blank" rel="noopener">BAZNAS ${b.tahun}</a>${uiText(" menetapkan nisab penghasilan dan jasa ")}${rupiah(b.nilai)}${uiText(" per tahun memakai rata-rata harga emas ")}${b.karat}${uiText(" karat tahun ")}${b.tahun - 1}. ${z.nisab > b.nilai ? uiText("Nisab Ragad pada harga ini lebih tinggi.") : ''}${uiText(" Angka BAZNAS ini hanya pembanding.")}</p></details>`
        : ''
    }
    <small>${full ? (uiLocale()==="en-GB" ? `This estimate is not a fatwa. Ragad uses a nisab of ${Z.acuanEmasGram} grams of pure gold and a haul of one Hijri year. Consult an official zakat institution to verify your obligations.` : disclaimer) : uiText("Estimasi, bukan fatwa. Konsultasikan dengan lembaga zakat resmi.")}</small>
  </section>`;
}
