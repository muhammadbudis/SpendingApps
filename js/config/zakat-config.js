// Keputusan pemilik bagian 6.2, 21 Des 2026. Acuan agama dan kebijakan produk dibedakan.
const owner = 'Keputusan pemilik Ragad 6.2–6.5';
const gold =
  'https://baznas.go.id/artikel-show/Zakat-Emas-100-Gram-Berapa%3A-Ini-Simulasi-Perhitungannya/2557';
const recipients =
  'https://baznas.go.id/artikel-show/Siapa-Saja-yang-Berhak-Menerima-Zakat%3A-Mengenal-8-Asnaf/2562';
const source = 'https://api.gold-api.com/price/XAU';
const comparison = 'https://baznas.go.id/news-show/BAZNAS_RI_Tetapkan_Nisab_Zakat_Penghasilan_dan_Jasa_2026_Rp7.640.144_per_bulan/3777';
// [PERLU VALIDASI] Rujukan pembanding. Jangan masukkan angka penghasilan atau
// pendekatan utang dari dokumen ini ke perhitungan tanpa persetujuan pemilik.
// https://mui.or.id/storage/fatwa/cd196f609fae4e2b01ffd16c70aabc32-lampiran.pdf
// https://www.zatca.gov.sa/en/HelpCenter/guidelines/Documents/Zakat_Individual.pdf
// [PERLU VALIDASI] UU 23/2011 & PP 14/2014. Hanya pencatatan, tanpa penerimaan dana.
const references = {
  acuanEmasGram: gold,
  kadarZakat: gold,
  hariHaul: owner,
  karatMurni: owner,
  hargaEmasPerGram: source,
  sumberHarga: source,
  tanggalPembaruan: 'data/gold.json → spot.date',
  tanggalZakatTahunan: owner,
  perlakuanUtang: owner,
  resetHaulJikaDiBawahNisab: owner,
  daftarDelapanAsnaf: recipients,
  kategori: owner,
  pembanding: comparison,
};
export const Z = Object.freeze({
  acuanEmasGram: 85,
  kadarZakat: 0.025,
  karatMurni: 24,
  // [PERLU VALIDASI] Hitungan tetap 354 hari dapat berbeda dari kalender lokal.
  hariHaul: 354,
  tanggalZakatTahunan: '',
  hargaEmasPerGram: null,
  sumberHarga: 'gold-api.com',
  tanggalPembaruan: null,
  // [PERLU VALIDASI] Utang, penurunan nilai di tengah haul dan awal siklus berikutnya.
  perlakuanUtang: 'tidak_dikurangi',
  resetHaulJikaDiBawahNisab: true,
  daftarDelapanAsnaf: ['Fakir', 'Miskin', 'Amil', 'Mualaf', 'Riqab', 'Gharim', 'Fisabilillah', 'Ibnu Sabil'],
  kategori: { mal: 'Zakat mal', fitrah: 'Zakat fitrah', infak: 'Infak', sedekah: 'Sedekah' },
  // [PERLU VALIDASI] SK asli No. 15/2026. Referensi edukasi saja.
  pembanding: { tahun: 2026, karat: 14, nilai: 91681728, url: comparison },
  sumberDanTanggalVerifikasi: Object.fromEntries(
    Object.entries(references).map(([key, sumber]) => [key, { sumber, tanggalVerifikasi: '2026-12-21' }]),
  ),
});
export const disclaimer = `Perhitungan ini merupakan estimasi, bukan fatwa. Ragad menggunakan acuan nisab ${Z.acuanEmasGram} gram emas murni dan haul satu tahun hijriah. Untuk memastikan kewajiban zakatmu, konsultasikan dengan lembaga zakat resmi.`;
