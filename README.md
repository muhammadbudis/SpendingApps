# Catatan Belanja (PWA) v6.1

Aplikasi pencatat keuangan dari export Excel Budggt. HTML, CSS, dan JavaScript biasa, **tanpa build step**: file yang ada di repo inilah yang langsung dijalankan browser.
Live: https://muhammadbudis.github.io/SpendingApps/

## Struktur folder

```
index.html               Halaman utama. Memuat semua file css/ lalu js/app.js
manifest.webmanifest     Data aplikasi untuk instalasi (nama, ikon, warna)
sw.js                    Service worker: cache untuk offline. Harus tetap di root.
SETUP-GOOGLE.md          Cara mengaktifkan login Google (Firebase)
SETUP-PUSH.md            Cara mengaktifkan notifikasi push (HP & web)
.github/workflows/       push-notifications.yml: server push tiap jam (GitHub Actions)
scripts/push/            Skrip server push (Node, firebase-admin)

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
  forms-assets-account.css Form tambah, akun Google
  menu-dropdowns-assets.css Menu geser, dropdown, grup aset
  budgets.css            Halaman Anggaran
  categories.css         Kelola kategori, transaksi per kategori, ikon emoji
  receipt.css            Scan struk: tombol kamera, panel scan, info anggaran & saldo di form
  transactions-header.css  Header halaman Transaksi
  slider-sidebar.css     Slider dompet, sidebar yang bisa diciutkan

js/
  boot.js                Tema & lebar sidebar sebelum halaman tampil (pengganti script inline)
  app.js                 Titik masuk: muat data, pasang event global, mulai aplikasi
  config/
    firebase-config.js   Tempel config Firebase di sini (lihat SETUP-GOOGLE.md)
  core/                  Data dan logika dasar, tanpa tampilan
    state.js             State aplikasi, load dari IndexedDB, helper transaksi
    db.js                IndexedDB (transaksi + pengaturan)
    model.js             Bentuk data transaksi, saldo dompet, CSV
    format.js            Format uang/angka/tanggal, sembunyikan nominal
    periods.js           Navigasi bulan, periode laporan
    i18n.js              Terjemahan Indonesia → Inggris
    utils.js             $, $$, esc, VERSION
    sanitize.js          Pembersih data dari luar (backup, sinkronisasi, impor, AI): tipe, panjang, batas angka
  services/
    cloud.js             Sinkronisasi Firebase (login Google, Firestore)
    gold.js              Harga emas harian (Rp/gram) dari currency-api (jsDelivr), dipakai aset emas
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
    budget-import.js     Impor anggaran dari Excel / CSV / JSON + template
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
    transactions.js      Transaksi (daftar, per kategori, filter)
    transaction-form.js  Tambah / ubah transaksi
    reports.js           Laporan
    assets.js            Aset (likuid, tetap, utang & piutang)
    assets-sheets.js     Form utang/piutang, dompet, aset
    budgets.js           Anggaran
    goals.js             Target tabungan
    data.js              Impor & Ekspor
    settings.js          Pengaturan
    more.js              Menu "Lainnya" (HP)
```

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
| Scan struk: kata kunci toko / item → kategori | `js/features/receipt/classify.js` (SHOP_HINTS, ITEM_HINTS) |
| Scan struk: cara baca total / tanggal | `js/features/receipt/parse.js` |
| Import Excel Budggt | `js/lib/xlsx-reader.js`, `js/core/model.js` (rowsToTransactions) |

## Keamanan

- **Content-Security-Policy** ada di `<meta>` paling atas `index.html`. Hanya file dari situs ini dan layanan yang
  terdaftar (jsDelivr, Firebase/Google, Anthropic, currency-api) yang boleh dijalankan atau dihubungi; script inline,
  plugin, dan form ke situs lain diblokir. **Kalau menambah layanan luar baru, tambahkan domainnya di CSP itu.**
- **Semua data dari luar dibersihkan** lewat `js/core/sanitize.js` sebelum disimpan: file backup, data sinkronisasi
  Firebase, impor Excel/CSV, dan jawaban AI struk. Field dicek tipenya, panjangnya dibatasi, angka dibatasi, karakter
  kontrol dan kunci berbahaya (`__proto__`) dibuang, ikon hanya boleh emoji pendek.
- **Semua teks dari pengguna di-escape** (`esc()`) sebelum masuk HTML.
- **Batas ukuran file**: Excel 25 MB, backup 50 MB, CSV anggaran 10 MB, foto struk 25 MB.
- **Ekspor CSV aman dibuka di Excel**: sel yang diawali `= + - @` diberi tanda `'` supaya tidak dijalankan sebagai rumus.
- **Kunci API Claude** (opsional) disimpan hanya di IndexedDB perangkat (`receiptKey`), tidak ikut backup atau sinkronisasi.
- **Firestore**: pakai aturan di SETUP-GOOGLE.md (hanya pemilik akun yang bisa baca/tulis datanya).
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
5. Setiap rilis, naikkan `CACHE` di `sw.js` dan `VERSION` di `js/core/utils.js`. Kalau menambah file baru, tambahkan juga ke daftar `SHELL` di `sw.js` supaya tetap jalan offline.

## Upload ke GitHub (tanpa git)

1. Buka https://github.com/muhammadbudis/SpendingApps/upload/main
2. Buka folder hasil ekstrak zip di File Explorer, **pilih semua isinya** (folder assets, css, js dan file-file di luar), lalu **seret (drag) ke halaman GitHub**. Folder ikut terupload dengan strukturnya. Tombol "choose your files" tidak bisa memilih folder, jadi pakai drag.
3. Pastikan folder `.github` dan `scripts` ikut terseret (dibutuhkan untuk push, lihat `SETUP-PUSH.md`). Di Windows folder `.github` kadang tersembunyi: aktifkan View → Hidden items.
4. Klik **Commit changes**.
5. File lama di root (app.js, styles.css, db.js, dll. dari versi 4.x) sudah tidak dipakai. Boleh dihapus lewat GitHub supaya repo rapi; aplikasi tetap jalan walau belum dihapus.

Data tersimpan di perangkat (IndexedDB) dan, setelah login Google, di Firebase Firestore.
