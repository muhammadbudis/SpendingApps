# Ragad (PWA) v6.12.12

Ragad adalah aplikasi pencatat keuangan keluarga dengan fitur zakat dan pemberian sosial. HTML, CSS, dan JavaScript biasa, **tanpa build step**: file yang ada di repo inilah yang langsung dijalankan browser.
Live: https://ragad.id/
Halaman produk: https://ragad.id/landing.html

v6.12.14 menyelaraskan label ID/EN, menampilkan sisa dana rencana dan komposisi di atas tab Anggaran, serta merapikan editor desktop dan mobile. Lihat [catatan rilis v6.12.14](RILIS-6.12.14.md).

v6.12.12 memperbarui enam layar visual-first, Kotak Masuk, Bagikan ke Ragad, Cek Hari Ini, editor anggaran dan pilihan dompet bank/e-wallet dengan logo transparan. Lihat [catatan rilis v6.12.12](RILIS-6.12.12.md).

v6.12.11 menyempurnakan pengalaman web dan PWA dengan pusat keputusan harian, Catat Cepat multi-transaksi, review impor, backup terenkripsi opsional, navigasi konsisten, dan video pengenalan bersuara ID/EN. Lihat [catatan rilis v6.12.11](RILIS-6.12.11.md).

v6.12.10 memperbaiki responsivitas verifikasi login pada layar kecil dan stabilitas tes lintas OS. Lihat [catatan rilis v6.12.10](RILIS-6.12.10.md).

v6.12.9 menyempurnakan landing dengan motion graphic, navigasi, tampilan masuk yang familier, Catat Cepat, anggaran dan halaman paket. Lihat [catatan rilis v6.12.9](RILIS-6.12.9.md).

v6.12.8 menghemat pembacaan awal Firebase dan menambah guard estimasi kuota AI, tanpa upgrade paket atau mengaktifkan bot produksi. Lihat [catatan rilis v6.12.8](RILIS-6.12.8.md).

v6.12.7 menambahkan menu Integrasi Telegram; pairing bot dan satu transaksi dummy diverifikasi di staging, tetapi layanan Telegram publik tetap belum aktif. Lihat [catatan rilis v6.12.7](RILIS-6.12.7.md).

v6.12.6 menambahkan simulasi gaji tanpa daftar dan estimasi jatah harian di Beranda; dompet pasangan dan Telegram dalam persiapan aktivasi (belum aktif). Lihat [catatan rilis v6.12.6](RILIS-6.12.6.md).

v6.12.5 menambahkan Catat Cepat dan Review Mingguan, memperbaiki posisi tombol sidebar, serta menyiapkan pengujian pembayaran sandbox. v6.12.3 menambahkan Rencana Gajian Keluarga, target pembayaran utang, dana berbagi, dan ringkasan anggaran untuk pasangan. Lihat [catatan rilis terbaru](RILIS-6.12.5.md) dan [Rencana Gajian Keluarga](RILIS-6.12.3.md), [kesiapan monetisasi](RILIS-6.12.2.md), serta [panduan beta](RILIS-6.11.0.md). Pembelian belum dibuka.

Chat bantuan di halaman produk dan paket memproses pertanyaan di browser. Kontak resmi adalah csragad@gmail.com.

## Pengujian akses

Simpan kebijakan Firestore di luar repositori. Untuk uji emulator lokal, arahkan RAGAD_RULES_FILE ke salinan eksternal dan jalankan node scripts/test-rules.cjs dengan emulator di 127.0.0.1 port 18587. Job emulator di GitHub hanya aktif pada pemicu manual di main jika variabel RAGAD_TEST_RULES bernilai true dan secret RAGAD_EMULATOR_RULES disediakan.

## Struktur folder

```
index.html               Halaman utama. Memuat semua file css/ lalu js/app.js
manifest.webmanifest     Data aplikasi untuk instalasi (nama, ikon, warna)
sw.js                    Service worker: cache untuk offline. Harus tetap di root.
version.json             Versi di server. Aplikasi membandingkannya dengan VERSION dan memuat ulang jika versi server lebih baru.
.github/workflows/       push-notifications.yml: server push tiap jam (GitHub Actions)
                         gold-price.yml: ambil harga emas Antam tiap jam → data/gold.json
scripts/push/            Skrip server push (Node, firebase-admin)
scripts/gold/            fetch-gold.mjs: pembaca harga Antam (jual & buyback) + harga emas dunia
data/gold.json           Harga emas terbaru (ditulis otomatis oleh workflow, jangan diedit tangan)

assets/
  icons/                 Ikon aplikasi (192, 512, maskable, apple-touch, svg)
  fonts/                 Roboto 400/500/700 (offline)

css/                     Urutan file penting, mengikuti <link> di index.html
  base.css               Warna (light/dark), font, reset
  layout.css             Bottom nav (HP), sidebar (web), top bar
  cards.css              Kartu, hero, statistik
  transactions.css       Baris transaksi
  controls.css           Tombol, input, chip, segmen
  charts.css             Donut, bar, grafik harian
  sheet.css              Panel bawah / jendela dialog
  health-alerts-goals.css  Skor kesehatan, peringatan, target tabungan
  home-hub.css           Grid akses cepat Beranda
  goals.css              Halaman Target Tabungan v6.3 (dorong tabungan, kartu target, 2 kolom di web)
  forms-assets-account.css Form tambah, akun Google
  menu-dropdowns-assets.css Menu geser, dropdown, grup aset
  budgets.css            Halaman Anggaran
  categories.css         Kelola kategori, transaksi per kategori, ikon emoji
  receipt.css            Scan struk: tombol kamera, panel scan, info anggaran & saldo di form
  transactions-header.css  Header halaman Transaksi
  slider-sidebar.css     Slider dompet, sidebar yang bisa diciutkan
  zakat-page.css         Halaman Zakat & Kebaikan
  family.css             Family Hub, kalender, agenda, perawatan, dan jurnal

js/
  boot.js                Tema & lebar sidebar sebelum halaman tampil (pengganti script inline)
  app.js                 Titik masuk: muat data, pasang event global, mulai aplikasi
  config/
  core/                  Data dan logika dasar, tanpa tampilan
    state.js             State aplikasi, load dari IndexedDB, helper transaksi
    db.js                IndexedDB (transaksi + pengaturan)
    model.js             Bentuk data transaksi, saldo dompet, impor/ekspor CSV
    csv.js               Parser CSV bersama untuk impor transaksi dan anggaran
    format.js            Format uang/angka/tanggal, sembunyikan nominal
    periods.js           Navigasi bulan, periode laporan
    i18n.js              Terjemahan Indonesia → Inggris
    utils.js             $, $$, esc, VERSION
    sanitize.js          Pembersih data dari luar (backup, sinkronisasi, impor, AI): tipe, panjang, batas angka
    dedupe.js            Membersihkan transaksi dobel di cloud (salinan impor yang terunggah dua kali)
  services/
    cloud.js             Sinkronisasi Firebase (login Google, Firestore)
    gold.js              Harga emas: Antam dari data/gold.json, cadangan harga dunia dari currency-api
  lib/
    xlsx-reader.js       Pembaca file .xlsx (tanpa library luar)
  features/              Logika fitur yang dipakai beberapa halaman
    categories.js        Daftar kategori bersama + halaman Kelola kategori
    budget-model.js      Hitungan anggaran per bulan / grup
    notifications.js     Notifikasi: cek, tampilkan, cek latar belakang, push
    budget-alerts.js     (lama) diteruskan ke notifications.js
    greeting.js          Sapaan Beranda (waktu, nama, kalimat sesuai kondisi)
    health.js            Skor kesehatan finansial
    autohide.js          Sembunyikan nominal otomatis
    account.js           Kartu akun Google
    habit.js             Kartu "rajin mencatat" (streak + Catat Cepat) di Beranda
    zakat.js             Pengingat zakat & sedekah setelah gajian
    family-data.js       Penyimpanan data keluarga dan jadwal perawatan berulang
    budget-import.js     Impor anggaran dari Excel / CSV / JSON + template
    goals-model.js       Target tabungan: rencana per bulan, riwayat setoran, beruntun, saran dorong tabungan
    receipt/             Scan struk (lihat js/features/receipt/README.md)
      scan.js            Alur: pilih foto → baca → isi form transaksi
      image.js           Perkecil & pertajam foto
      ocr.js             Baca teks di perangkat (Tesseract.js, dimuat saat dipakai)
      parse.js           Teks struk → total, tanggal, jam, toko, item, cara bayar
      classify.js        Toko/item → sub kategori anggaran, cara bayar → dompet
      ai.js              (opsional) Baca foto dengan Claude, kunci API milik pengguna
      settings.js        Bagian "Scan struk" di Pengaturan
  ui/                    Kerangka tampilan
    shell.js             Daftar halaman (ROUTES), nav, top bar, render(), toast()
    navigation.js        Menu geser, swipe antar halaman, slider
    period-bar.js        Pemilih bulan/periode yang sama untuk Transaksi, Laporan, Anggaran
    titlecase.js         Semua judul menu otomatis Kapital Tiap Kata (ID & EN)
    widgets.js           Komponen: baris transaksi, donut, dll
    icons.js             Ikon SVG: ic('nama')
  shared/
    notify-rules.js      Aturan notifikasi, dipakai app, sw.js, dan server push
  pages/                 Satu file per halaman
    home.js              Beranda
    zakat.js             Kalkulator zakat dan riwayat pemberian sosial
    family.js            Ringkasan Family Hub
    calendar.js          Kalender dan agenda keluarga
    maintenance.js       Jadwal perawatan rumah
    couple.js            Momen, jurnal keluarga, dan tautan penting
    transactions.js      Transaksi (daftar, per kategori, filter)
    transaction-form.js  Tambah / ubah transaksi
    reports.js           Laporan
    assets.js            Aset (likuid, tetap, utang & piutang)
    assets-sheets.js     Form utang/piutang, dompet, aset
    budgets.js           Anggaran
    goals.js             Target tabungan
    data.js              Impor Excel / CSV & Ekspor
    settings.js          Pengaturan
    more.js              Menu "Lainnya" (HP)
```

Impor transaksi menerima Excel (.xlsx) dan CSV dengan kolom tanggal, tipe, dan jumlah; kolom kategori,
subkategori, dompet, tujuan, dan catatan bersifat opsional. Impor memakai ID transaksi stabil berdasarkan
isi baris dan urutannya, sehingga file yang sama tidak membuat transaksi baru saat diimpor dari perangkat lain.
Reset pada akun Firebase menghapus
transaksi dan metadata (termasuk data Family Hub), lalu menyimpan penanda agar aplikasi versi baru tidak
mengunggah kembali transaksi lokal yang lebih lama.

## Mau ubah sesuatu? Buka file ini

| Yang mau diubah | File |
|---|---|
| Tampilan / isi satu halaman | `js/pages/<halaman>.js` |
| Form tambah transaksi | `js/pages/transaction-form.js` |
| Menu (urutan, nama, ikon) | `js/ui/shell.js` (ROUTES, renderNav) dan `js/ui/navigation.js` (MENU) |
| Warna, font, ukuran | `css/base.css` (variabel warna di `:root`) |
| Teks bahasa Inggris | `js/core/i18n.js` |
| Cara hitung anggaran (dipakai halaman Anggaran dan Transaksi) | `js/features/budget-model.js` (groupSummary, statusClass) |
| Isi otomatis anggaran, salin tiap tanggal 1 | `js/pages/budgets.js` (sourceValues, autoCopyBudget, openBudgetEditor) |
| Kategori bawaan (Kebutuhan, Keinginan, ...) | `js/features/categories.js` (DEFAULT_GROUPS) |
| Isi / aturan notifikasi | `js/shared/notify-rules.js` (teks ID & EN ada di file itu) |
| Target tabungan: rencana, beruntun, saran (gajian, sisa anggaran, pembulatan, 52 minggu) | `js/features/goals-model.js` (planOf, streak, boosts) |
| Notifikasi setor tabungan | `js/shared/notify-rules.js` (bagian 6) |
| Scan struk: kata kunci toko / item → kategori | `js/features/receipt/classify.js` (SHOP_HINTS, ITEM_HINTS) |
| Scan struk: cara baca total / tanggal | `js/features/receipt/parse.js` |
| Harga emas Antam: sumber / cara baca halaman | `scripts/gold/fetch-gold.mjs` (parseLmSell, parseLmBuyback, parseHargaEmasOrg) |
| Nilai aset emas (Antam, dinar, perhiasan) | `js/services/gold.js` (goldValue, antamUnit) |
| Import transaksi Excel / CSV | `js/lib/xlsx-reader.js`, `js/core/csv.js`, `js/core/model.js` (rowsToTransactions) |

## Nama & login (v6.4)

- Nama tampilan aplikasi **Ragad** disetel di `APP_NAME` pada `js/core/utils.js`, `index.html`, dan
  `manifest.webmanifest`. Nama database (`catatan-belanja`) sengaja tidak diganti supaya data lama tetap terbaca.
- **Layar awal** (`js/features/welcome.js`, `css/welcome.css`): pengguna publik cukup memilih Masuk dengan Google
  atau Lanjut tanpa login. Konfigurasi web Firebase aplikasi ada di `js/config/firebase-config.js`; jangan pernah
  memasukkan service-account key atau private key ke aplikasi web.
- **Setup Firebase**: pemilik aplikasi menyiapkan Google Authentication, domain resmi, dan Firestore Rules satu kali
  di Firebase Console. Wizard in-app hanya menjadi fallback untuk salinan aplikasi tanpa konfigurasi bawaan.

## Target Tabungan (v6.3)

- Tiap target bisa punya **setoran per bulan** (kosong = dihitung otomatis dari tenggat) dan **tanggal pengingat**.
  Setiap setoran dicatat di `history` target, jadi aplikasi tahu setoran bulan ini, status "Bulan ini beres" atau
  "Kurang Rp X", dan berapa bulan beruntun rencana terpenuhi.
- **Dorong tabungan** (atur lewat tombol Atur di halaman): sisihkan sekian % dari gajian, pindahkan sisa anggaran
  bulan lalu, pembulatan belanja, dan tantangan 52 minggu. Tombol "Setor" mengisi jumlahnya dan memilih target yang
  paling tertinggal.
- **Notifikasi**: di tanggal pengingat kalau setoran bulan itu belum cukup, dan saat gajian masuk kalau bagian yang
  disisihkan belum tercapai. Berlaku untuk notifikasi di aplikasi, latar belakang, dan push server.
- Setoran lewat form transaksi tab **Tabungan** juga masuk ke riwayat target.
- Setor di aplikasi hanya mencatat. Uangnya tetap perlu dipindahkan sendiri ke rekening tabungan.

## Harga emas (v6.2)

- **Emas batangan Antam / LM** mengikuti harga Logam Mulia: pilih per aset **harga jual** (harga beli di Antam hari ini)
  atau **harga buyback** (yang dibayar Antam saat Anda menjual). Nilai = harga 1 gram × berat.
- **Dinar dan perhiasan** tetap memakai harga emas dunia × kadar, ditambah selisih harga toko yang Anda isi sekali.
- Harga Antam diambil oleh **GitHub Actions** (`.github/workflows/gold-price.yml`) tiap jam 07.17–21.17 WIB, lalu
  disimpan ke `data/gold.json` di repo ini. Aplikasi membaca file itu dari situsnya sendiri (tanpa domain baru di CSP).
  Sumber: logammulia.com, cadangan harga-emas.org. Setiap angka dicek terhadap harga dunia (harga jual harus 1,00–1,45×,
  buyback 0,90–1,30×); angka di luar itu ditolak.
- Kalau halaman Antam tidak bisa dibaca, skrip menulis **perkiraan** = harga dunia × selisih terakhir yang diketahui
  (ditandai "perkiraan" di aplikasi). Kalau `data/gold.json` tidak ada sama sekali, aplikasi kembali ke harga dunia.

**Aktifkan sekali:**
1. Upload folder `.github/workflows/gold-price.yml`, `scripts/gold/` ke repo.
2. Repo → **Settings → Actions → General → Workflow permissions** → pilih **Read and write permissions** → Save.
3. Tab **Actions** → **Gold price** → **Run workflow**. Setelah selesai, `data/gold.json` muncul di repo.
4. GitHub Pages ("Deploy from a branch") otomatis memuat file baru itu dalam 1–2 menit.

Uji di komputer: `node scripts/gold/fetch-gold.mjs` (Node 20+), lihat hasilnya di `data/gold.json`.

## Keamanan

- **Content-Security-Policy** ada di `<meta>` paling atas `index.html`. Hanya file dari situs ini dan layanan yang
  terdaftar (jsDelivr, Firebase/Google, Anthropic, currency-api) yang boleh dijalankan atau dihubungi; script inline,
  plugin, dan form ke situs lain diblokir. **Kalau menambah layanan luar baru, tambahkan domainnya di CSP itu.**
- **Semua data dari luar dibersihkan** lewat `js/core/sanitize.js` sebelum disimpan: file backup, data sinkronisasi
  Firebase, impor Excel/CSV, dan jawaban AI struk. Field dicek tipenya, panjangnya dibatasi, angka dibatasi, karakter
  kontrol dan kunci berbahaya (`__proto__`) dibuang, ikon hanya boleh emoji pendek.
- **Semua teks dari pengguna di-escape** (`esc()`) sebelum masuk HTML.
- **Batas ukuran file**: Excel 25 MB, backup 50 MB, CSV transaksi/anggaran 10 MB, foto struk 25 MB.
- **Ekspor CSV aman dibuka di Excel**: sel yang diawali `= + - @` diberi tanda `'` supaya tidak dijalankan sebagai rumus.
- **Kunci API Claude** (opsional) disimpan hanya di IndexedDB perangkat (`receiptKey`), tidak ikut backup atau sinkronisasi.
- **Library luar dikunci versinya** (Tesseract 6.0.1, Anthropic SDK 1.7.0, Firebase) supaya tidak berubah diam-diam.

## Menjalankan di komputer

Butuh web server lokal (module JavaScript tidak jalan dari `file://`):

```
python3 -m http.server 8080
```
lalu buka http://localhost:8080

## Cara debug

1. Buka DevTools (F12 / Ctrl+Shift+I). Error muncul di tab **Console** lengkap dengan nama file dan baris, misalnya `js/pages/budgets.js:120`.
2. Di Console tersedia `app`:
   - `app.state`: semua data (transaksi, anggaran, kategori, pengaturan)
   - `app.state.items.length`: jumlah transaksi
   - `await app.db.getAll()`: isi IndexedDB
   - `app.render()`: gambar ulang halaman
   - `app.VERSION`: versi yang sedang jalan
   - `app.state.notified`: notifikasi yang sudah pernah tampil. `app.state.notified = {}` lalu buka ulang halaman untuk memunculkan lagi.
3. Saat mengubah kode, buka tab **Application → Service Workers** dan centang **Update on reload**, supaya file terbaru selalu dimuat.
4. Reset data: **Application → Storage → Clear site data**.
5. Setiap rilis, tambahkan entri paling atas di `js/config/releases.js` dengan nomor versi yang lebih tinggi (format X.Y.Z). Isi `id` dan `en` dengan poin singkat tentang manfaat fitur (`features`) dan perbaikan (`fixes`). Hilangkan bagian yang kosong. Pertahankan entri lama untuk riwayat. Aplikasi mengambil `VERSION` dari entri pertama.
6. Samakan `version` di `version.json` dengan versi teratas, naikkan `CACHE` di `sw.js`, dan daftarkan berkas baru di `SHELL`. Publikasikan seluruh perubahan bersama. Uji pembaruan dari versi lama, muat ulang sekali dan periksa riwayat saat offline.
7. File lama di root (app.js, styles.css, db.js, dll. dari versi 4.x) sudah tidak dipakai. Boleh dihapus lewat GitHub supaya repo rapi; aplikasi tetap jalan walau belum dihapus.

Data tersimpan di IndexedDB yang dipisah per akun dan workspace. Data lokal lama pada perangkat diklaim oleh akun
Google pertama yang login setelah fitur ini dipakai; akun lain tidak mewarisi cache tersebut.
