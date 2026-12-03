# Ragad Apps (PWA) v6.5.3

Ragad Apps adalah aplikasi pencatat keuangan keluarga dengan fitur zakat dan pemberian sosial. HTML, CSS, dan JavaScript biasa, **tanpa build step**: file yang ada di repo inilah yang langsung dijalankan browser.
Live: https://muhammadbudis.github.io/SpendingApps/
Halaman produk: https://muhammadbudis.github.io/SpendingApps/landing.html

v6.5.3 menonjolkan sisa atau kelebihan alokasi pada ringkasan budget dan menampilkan kategori transaksi massal berkelompok dengan ikon. v6.5.2 memperbaiki login Google di GitHub Pages dengan alur popup agar tidak bergantung pada penyimpanan lintas domain. v6.5.1 merapikan bulk entry di mobile dan memperbaiki pemulihan hasil login. v6.5.0 menambahkan workspace keluarga dengan undangan email Google, pemisahan ruang pribadi, serta privasi transaksi dan dompet. Data lama tetap pribadi dan tidak dipindahkan otomatis. v6.4.19 menambahkan halaman produk publik yang responsif tanpa mengubah titik masuk PWA. v6.4.18 memperbarui input massal menjadi tabel per baris untuk pengeluaran, pemasukan, tabungan, dan transfer; impor transaksi kini menerima CSV selain Excel.

v6.4.17 memakai alur redirect untuk login Google agar lebih kompatibel dengan browser yang membatasi popup, dan menampilkan kegagalan hasil redirect sebagai status login.

v6.4.16 merapikan keterangan notifikasi dan sinkronisasi agar pengguna cukup memakai login Google tanpa perlu memahami konfigurasi layanan di balik aplikasi.

v6.4.15 mengaktifkan login Google langsung untuk pengguna aplikasi publik; konfigurasi Firebase disediakan oleh aplikasi, bukan dimasukkan pengguna.

v6.4.14 merapikan kontrol urut pada layar mobile agar dropdown memenuhi lebar yang tersedia dan tidak meluber karena opsi panjang.

v6.4.13 menambahkan input massal beberapa transaksi dengan detail per baris, serta opsi urut transaksi berdasarkan nominal, kategori, dan catatan. Tampilan input dan pengurutan disesuaikan untuk web dan ponsel.

v6.4.12 merapikan grid akses cepat di web agar sembilan fitur tersusun seimbang dalam tiga kolom.

v6.4.11 merapikan tampilan Zakat di ponsel: teks dipersingkat, nilai dipisahkan dari label, serta jarak dan keterbacaan form diperbaiki.

v6.4.5 menambahkan saran Note dari catatan yang paling sering dipakai, grup tag yang bisa dipakai untuk memfilter transaksi, dan memperjelas petunjuk pindah/gabung subkategori agar hanya mencakup kategori dengan jenis transaksi yang sama.

v6.4.6 memperbaiki input jumlah Dinar agar menerima pecahan seperti 1/2 dan 1/4, selain format desimal, serta menambahkan pilihan urutan pada daftar transaksi, aset, anggaran, kategori, target, dan menu Lainnya.

v6.4.7 menambahkan akses cepat berbentuk grid di Beranda untuk membuka fitur keuangan yang sudah tersedia.

v6.4.8 menambahkan halaman Zakat & Kebaikan untuk perkiraan zakat mal dan fitrah, pengaturan nilai lokal yang dapat diedit, serta pencatatan infaq dan sedekah sebagai transaksi biasa. Pengaturan ikut tersinkron ke Firebase dan tercakup dalam backup/reset. Beranda juga menyediakan akses cepat ke fitur utama.

v6.4.9 menambahkan Family Hub dengan kalender/agenda, jadwal perawatan rumah berulang, momen, jurnal, dan tautan penting. Data keluarga ikut tersinkron ke Firebase dan tercakup dalam backup/reset. Pengingat zakat fitrah H-7, H-1, dan 2 jam sebelum salat Id hanya aktif jika tanggal Hari Raya dan waktu salat sudah diisi.

v6.4.10 mengganti nama aplikasi menjadi Ragad Apps pada tampilan, metadata PWA, dan notifikasi. Nama database dan penyimpanan lama tetap dipertahankan agar data pengguna tidak berubah.

## Struktur folder

```
index.html               Halaman utama. Memuat semua file css/ lalu js/app.js
manifest.webmanifest     Data aplikasi untuk instalasi (nama, ikon, warna)
sw.js                    Service worker: cache untuk offline. Harus tetap di root.
version.json             Versi di server. Aplikasi membandingkannya dengan VERSION dan memuat ulang sendiri kalau beda.
SETUP-GOOGLE.md          Cara mengaktifkan login Google (Firebase)
SETUP-PUSH.md            Cara mengaktifkan notifikasi push (HP & web)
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
    firebase-config.js   Tempel config Firebase di sini (lihat SETUP-GOOGLE.md)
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

- Nama tampilan aplikasi **Ragad Apps** disetel di `APP_NAME` pada `js/core/utils.js`, `index.html`, dan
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
- **Firestore**: pakai aturan di SETUP-GOOGLE.md; data pribadi dibatasi ke UID, dan data keluarga dibatasi ke anggota workspace yang terdaftar.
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
5. Setiap rilis, naikkan `CACHE` di `sw.js`, `VERSION` di `js/core/utils.js`, dan `version` di `version.json` (harus sama dengan VERSION). Kalau menambah file baru, tambahkan juga ke daftar `SHELL` di `sw.js` supaya tetap jalan offline.

## Upload ke GitHub (tanpa git)

1. Buka https://github.com/muhammadbudis/SpendingApps/upload/main
2. Buka folder hasil ekstrak zip di File Explorer, **pilih semua isinya** (folder assets, css, js dan file-file di luar), lalu **seret (drag) ke halaman GitHub**. Folder ikut terupload dengan strukturnya. Tombol "choose your files" tidak bisa memilih folder, jadi pakai drag.
3. Pastikan folder `.github` dan `scripts` ikut terseret (dibutuhkan untuk push, lihat `SETUP-PUSH.md`). Di Windows folder `.github` kadang tersembunyi: aktifkan View → Hidden items.
4. Klik **Commit changes**.
5. File lama di root (app.js, styles.css, db.js, dll. dari versi 4.x) sudah tidak dipakai. Boleh dihapus lewat GitHub supaya repo rapi; aplikasi tetap jalan walau belum dihapus.

Data tersimpan di IndexedDB yang dipisah per akun dan workspace. Data lokal lama pada perangkat diklaim oleh akun
Google pertama yang login setelah fitur ini dipakai; akun lain tidak mewarisi cache tersebut.
