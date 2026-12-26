# Ragad 6.11.0

Rilis beta 26 Desember 2026. Pembelian belum dibuka.

## Coba di demo

1. Buka index.html?demo=1#home dan pilih **Kalau belanja sekarang?**.
2. Pilih pos dan masukkan 50000. Bandingkan patokan harian sebelum dan sesudah serta sisa pos dan total.
3. Coba nominal yang melampaui anggaran. Patokan berhenti di nol dan selisih ditampilkan terpisah.
4. Lanjut ke pencatatan. Periksa nominal, kategori dan dompet. Batalkan untuk mempertahankan data semula.

Simulasi tersedia untuk anggaran belanja bulan berjalan saat nominal terlihat. Patokan membagi sisa alokasi kelompok belanja dengan jumlah hari termasuk hari ini. Angka ini tidak mengukur saldo dompet. Jika pos atau nominal diubah di formulir, hasil dapat berbeda dari simulasi.

## Verifikasi lokal

Jalankan node scripts/test-daily.mjs, node scripts/test-haul.mjs dan node scripts/test-version.mjs. Dengan Playwright tersedia, jalankan node scripts/test-mvp.cjs. Untuk Edge di PowerShell, atur $env:MVP_BROWSER='msedge' sebelum menjalankan uji browser.

Uji browser menggunakan data sementara dan Firebase nonaktif. Belum menguji sinkronisasi produksi atau perangkat fisik. Untuk validasi pengguna, amati apakah pengguna baru dapat menemukan simulasi, menjelaskan dampak belanja, dan memilih untuk mencatat atau membatalkan tanpa arahan.

## Enam batch beta

1. Ruang kosong baru mengikuti Gratis saat masuk langsung, dari tautan kampanye dan setelah keluar demo. Ruang dengan penanda atau riwayat lokal lama tetap mengikuti kebijakan lama. Hak lintas perangkat untuk akun lama belum dibuktikan. Sinkronisasi antaranggota keluarga tetap nonaktif.
2. Beranda menyediakan pembuatan anggaran pertama ketika bulan berjalan belum punya alokasi. Tampilkan nominal, pilih pos, isi alokasi bulanan, simpan lalu coba nominal belanja. Jika tab lain sudah menyimpan anggaran, muat ulang. Pembuatan anggaran tidak menambah transaksi. Pembatalan formulir tidak menghapus anggaran.
3. Metadata publik mengarah ke /landing dan /paket. Sitemap juga memuat /privasi. Jalur pendek dapat dibuka dari cache aplikasi setelah service worker terpasang. Periksa lagi setelah deploy dengan node scripts/audit-mvp.mjs --live --strict.
4. Buka Beranda > Kebiasaan > Tinjau 7 hari terakhir untuk menghitung pengeluaran dan mengunduh pengingat mingguan opsional. Impor berkas ICS di aplikasi kalender. Dukungan alarm bergantung pada kalender. Pengaturan > Aplikasi menyediakan bantuan beta dan format masukan. Penghitung lokal mencatat simulasi valid pertama sebagai awal aktivasi serta aktivitas pada rentang 24-48 jam dan 168-192 jam sesudahnya. Tidak ada pelacakan jarak jauh. Kontak resmi csragad@gmail.com tersedia di halaman publik dan panel chat. Respons email ditangani tim CS.
5. Katalog harga rencana dan uji batas promo tujuh hari tersedia. Simulasi Sumopod tetap khusus Premium harga reguler. Pembelian Basic, promo produksi, sinkronisasi hak pembelian, pengembalian dana dan rekonsiliasi produksi belum tersedia. Jangan membuka transaksi hanya berdasarkan hasil uji sandbox.
6. Workflow MVP checks mencakup pemeriksaan rilis, pengujian browser, backup sintetis, billing dan emulator. Belum dijalankan pada runner GitHub.

## Hasil lokal 26 Desember 2026

- Edge melalui Playwright, 32 kombinasi tampilan, pemasangan PWA, tiga URL offline, pencatatan dan penyimpanan offline, formulir simulasi serta perlindungan anggaran dari penulisan ulang.
- Dua transaksi sintetis di scripts/fixture-v3.json. Restore JSON dua kali, ekspor CSV, rollback, pemisahan namespace dan perpindahan akun simulasi lulus.
- Firestore Emulator 1.19.8 dengan Java 21 dan 60 pemeriksaan. Pengujian menggunakan salinan eksternal, tanpa akses ke konfigurasi produksi.
- Tujuh tes billing, uji harga dan akses, kalender, haul, perhitungan harian, konsistensi versi dan audit statis lokal lulus.

## Pemeriksaan berikutnya sebelum perluasan beta

Gunakan rencana eksperimen di AUDIT-MVP-2026-12-26.md untuk mengukur pemahaman 90 detik dan penggunaan ulang. Verifikasi perangkat fisik, cache versi lama dan rollback, konflik sinkronisasi antarperangkat, aturan aktif serta akun lama saat instalasi baru. Konfirmasi jalur bantuan, hasil tinjauan ahli dan syarat pembayaran sebelum mempromosikan fitur terkait. Tidak ada kontak pelanggan atau transaksi nyata dalam pengujian.

## Bantuan resmi Ragad

Tombol Tanya Ragad tersedia di landing.html dan paket.html. Asisten memakai klasifikasi lokal berdasarkan kemiripan contoh pertanyaan dalam dua bahasa. Jawaban dan tautan disusun di js/support-model.js. Jika kebijakan produk berubah, perbarui contoh, jawaban dan scripts/test-support.mjs bersama halaman produk.

Chat tidak memakai layanan AI eksternal, membaca akun, menyimpan tiket atau meneruskan isi chat. Tutup dialog untuk membersihkan percakapan. Tautan csragad@gmail.com hanya mengisi alamat dan subjek. Pengguna menulis dan mengirim email dari aplikasi email sendiri.

Uji dengan node scripts/test-support.mjs dan node scripts/test-support-ui.cjs. Pengujian lokal memakai Edge pada lebar 320, 390 dan 1280 piksel. Pengujian offline dan alih bahasa ada di scripts/test-mvp.cjs.
