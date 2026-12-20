# Ragad 6.7.0 · Kandidat beta pribadi

21 Desember 2026 · Perubahan lokal terhadap b66f5fd. Belum dipublikasikan.

## Perubahan dan cara uji

| Tahap | Kode utama | Pemeriksaan | Langkah berikutnya |
|---|---|---|---|
| M1 | js/app.js, js/core/db.js, js/services/cloud.js, js/features/welcome.js, firestore.rules, scripts/test-backup.cjs | Pulihkan JSON v3 di Chrome sementara, ekspor, pulihkan lagi, uji ID duplikat dan ganti akun. | Pertahankan salinan sebelum mencoba versi baru. |
| M2 | js/pages/home.js, js/ui/shell.js, js/ui/navigation.js, js/features/welcome.js, css/base.css, css/mvp.css | Mulai di perangkat ini, pilih Pemasukan, ubah dompet atau kategori bila perlu, simpan, lihat progres. | Ukur 60 detik dengan pengguna sungguhan. |
| M3 | js/config/zakat-config.js, js/services/gold.js, scripts/gold/fetch-gold.mjs, js/pages/assets-sheets.js, js/shared/notify-rules.js | Coba 24 g emas simpanan 14K. Nilai untuk nisab setara 14 g murni. Periksa sumber, waktu dan kurs. Uji harga manual. | Periksa kasus saat harga dan kurs berlainan tanggal. |
| M4 | js/features/haul.js, js/features/zakat.js, js/core/tracker-data.js, js/pages/zakat.js, js/features/notifications.js, js/features/calendar-reminder.js | Pilih awal 354 hari lalu. Jika ada tanggal tanpa data, nominal ditahan. Konfirmasi harga, harta dan kesinambungan. Pilih pengingat Hijriah lalu unduh ICS. | Validasi metode dan kalender. |
| M5 | js/features/giving.js, js/pages/transaction-form.js, js/core/sanitize.js | Coba infak masjid, sedekah dan zakat dengan asnaf. Periksa satu pengurangan dompet per transaksi, filter bulan dan tahun, lalu muat ulang. | Tinjau label transaksi lama secara manual. |
| M6 | manifest.webmanifest, sw.js, js/features/account.js, js/services/cloud.js, scripts/test-rules.cjs | Buka online, tunggu worker aktif, matikan jaringan, muat ulang dan simpan transaksi. Coba lagi setelah online. | Uji perangkat fisik, Google dan dua perangkat tersinkron. |
| M7 | landing.html, privasi.html, paket.html, css/intro.css, js/services/metrics.js, js/config/releases.js, version.json | Buka halaman publik, periksa navigasi dan cek penghitung lokal. Landing lama dipertahankan di paket.html untuk tautan edisi lama. | Tinjau privasi dan daftar rilis di bawah. |

## Hasil pengujian lokal

- Chrome, data buatan dan koneksi Firebase dimatikan. Lulus 32 kombinasi halaman dan lebar 360, 390, 768 serta 1280 px untuk luapan horizontal. Lulus pemeriksaan manifest dan kelayakan instalasi Chrome. Worker aktif, simpan dan baca ulang transaksi offline lulus. Pengujian pemasukan, ZIS, validasi asnaf, kadar emas, konfirmasi haul, pengingat kalender dan formulir harga lulus.
- Backup pribadi diproses lokal tanpa menulis ke sumber atau cloud. Seluruh 1.832 transaksi cocok pada ID, tanggal, nominal, jenis dan dompet. Normalisasi satu waktu kosong. Dua nilai aset emas dan satu tanggal harga berubah sesuai penilaian pasar setelah harga diperbarui. Ekspor CSV mencocokkan tanggal dan nominal. CSV tidak menyimpan histori haul. Gunakan JSON lengkap.
- 42 pemeriksaan di emulator Firestore lokal dengan Rules dari pemilik. Pemilik UID dapat mengakses ruang pribadi, UID lain dan sesi anonim ditolak. Koleksi keluarga, undangan dan push ditolak. Ini menggantikan kesimpulan sementara di MILESTONE-1.md. Template dalam aplikasi mengikuti Rules pribadi. Akses keluarga bersama dan push server dinonaktifkan, data lama tidak dihapus. Belum ada pemeriksaan langsung terhadap proyek produksi.
- Tes mesin mencakup tepat nisab, hari ke-353 dan ke-354, penurunan nilai, perhitungan ulang transaksi bertanggal lampau, perubahan harga, tanggal kosong, emas 14K, pengecualian perhiasan, klasifikasi, Hijriah dan ketiadaan notifikasi zakat gaji.

## Uji ulang dari root

Gunakan Node 24, Chrome dan Playwright. Untuk uji Rules, sediakan Firebase JS SDK 12 dan @firebase/rules-unit-testing 5 pada jalur modul Node. Jalankan emulator Firestore 1.19.8 dengan Java 21 di terminal terpisah. Gunakan proyek demo agar data terisolasi.

~~~powershell
java -jar cloud-firestore-emulator-v1.19.8.jar --host 127.0.0.1 --port 18587 --project_id demo-ragad
~~~

~~~powershell
node scripts/test-rules.cjs
node scripts/test-haul.mjs
node scripts/test-mvp.cjs
node scripts/test-backup.cjs "$HOME/Downloads/catatan-belanja-backup-2026-12-21.json"
git diff --check
~~~

## Data dan batasan

- Perubahan aditif pada JSON v3 dan IndexedDB v2. Transaksi memakai zis, asnaf, recipient dan haulRef. Konfigurasi memakai tracker, snapshots, manualDate, tanggalZakatTahunan, confirmed, excludedWallets dan suggestion. Keputusan klasifikasi lama tetap di tangan pengguna. Versi lama dapat membuang kolom baru jika menyimpan ulang.
- Satu pengamatan terakhir per tanggal, maksimal 1.100 hari pengamatan. Harga, berat emas murni dan deposito disimpan. Saldo positif per dompet dihitung ulang dari transaksi sampai tanggal itu. Perubahan intrahari dan hari tanpa pengamatan tidak dapat dipastikan. Perubahan aset lama tidak dapat direkonstruksi sebelum ada snapshot. Dompet yang dicentang dikecualikan sepanjang histori. Periksa saldo dan hindari pencatatan deposito dua kali.
- Haul 354 hari terpisah dari pilihan pengingat tahunan. Gunakan pengaturan awal haul untuk periode baru setelah memeriksa periode sebelumnya. Konfirmasi manual pada tanggal yang sama mengutamakan nilai yang dimasukkan pengguna, periksa lagi setelah koreksi. Harga emas manual hanya untuk hari input. Nilai pasar aset existing dapat memakai premi atau Antam. Nisab menggunakan emas murni.
- Pengingat di aplikasi saat dibuka dan ICS satu kali untuk tanggal yang diekspor. Impor ulang setelah tanggal berubah. Web Push iOS memerlukan aplikasi layar utama, iOS 16.4+ dan izin pengguna. Tidak ada jaminan pengiriman saat aplikasi tertutup. https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- Saat SDK gagal dimuat, sesi pengguna tidak dibuka berdasarkan UID terakhir. Ruang tamu pada perangkat yang sudah diklaim terpisah. Jangan gunakan perangkat bersama. Login pertama dapat menyalin data lokal awal ke akun.
- Penghitung per ruang di localStorage meliputi app_opened, signed_in, first_transaction_created, wealth_setup_completed, haul_date_set, zis_recorded, cloud_error, async_error, runtime_error, activationSeconds, retained_d1 dan retained_d7. Aktivasi diukur dari login atau pembukaan pertama. Retensi memakai interval 24 jam. Tidak ada agregasi jarak jauh atau pengiriman log finansial. Pengingat Jumat dan zakat di muka ditunda.

## [PERLU VALIDASI]

1. Ahli zakat perlu memeriksa utang tidak dikurangi, penggabungan harta, reset jika turun di bawah nisab termasuk fluktuasi harga, perbedaan kalender lokal dengan 354 hari dan awal siklus sesudah pembayaran.
2. Periksa pengamatan intrahari, harga historis dan tanggal kurs, input manual, tanggal tahunan terpisah, dan perlakuan tanggal 30 Hijriah yang tidak muncul setiap tahun. Tidak ada perhitungan zakat penghasilan bulanan.
3. BAZNAS menjelaskan penghasilan 2026 memakai 14 karat berdasarkan rata-rata harga tahun 2025. SK asli No. 15/2026 tetap perlu dicocokkan. https://baznas.go.id/zakatpenghasilan
4. Fatwa MUI No. 3/2003, pedoman individu ZATCA dan batas pembayaran di muka masih perlu penelaahan ahli. Rujukan di js/config/zakat-config.js. Acuan ini tidak mengganti keputusan pemilik.
5. Tinjau UU 23/2011 dan PP 14/2014 bersama penasihat hukum. Pastikan identitas pengelola, kontak, retensi, prosedur penghapusan akun dan kebijakan AI sebelum beta publik. Aplikasi tidak menerima atau menyalurkan dana.

## Checklist sebelum rilis

- [ ] Ekspor JSON lengkap dan CSV dari akun aktif. Simpan di luar repo. Uji pemulihan terisolasi.
- [ ] Cocokkan Rules aktif dengan firestore.rules. Gunakan proyek staging dan dua akun Google untuk login, logout, pergantian akun, antrean offline, sinkronisasi serta konflik perubahan metadata. Pantau batas ukuran dokumen meta/state.
- [ ] Sajikan hanya isi arsip statis melalui HTTPS. Jangan publikasikan root workspace yang mengandung arsip dan CSV pribadi. Pastikan domain login Google terdaftar, jalur dasar benar, dan job harga emas aktif.
- [ ] Uji pembaruan dari versi lama, mode pesawat, instalasi Android, Safari iPhone lewat Tambahkan ke Layar Utama, desktop dan impor kalender. Pastikan layar kecil, mode gelap, keyboard dan pembaca layar dapat digunakan.
- [ ] Periksa validasi di atas, terjemahan bagian baru yang berbahasa Indonesia, target aktivasi dan pemantauan galat sebelum membagikan ke 20–50 orang.
- [ ] Jika gagal, hentikan publikasi dan pertahankan backup baru. Uji versi pemulihan yang bisa membaca kolom tambahan sebelum menyalakan kembali sinkronisasi. Hindari restore ke akun aktif tanpa konfirmasi karena data cloud dapat diganti.
