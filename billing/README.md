# Ragad — Sumopod Sandbox lokal (Basic/Premium)

**Produksi masih off.** Pengujian default sepenuhnya mock: tidak mengakses credential atau payment API asli. Aktivasi hanya pada sesi browser fixture lokal, bukan akun Google atau entitlement production/cross-device. Tidak ada deploy Worker otomatis saat push GitHub.

## Uji otomatis (disarankan)

- node --test billing/test.mjs billing/sumopod.test.mjs
- Dengan Playwright: node scripts/test-sandbox-billing.cjs

Pengujian mencakup katalog harga Basic Rp39.000 / promo Rp29.000 dan Premium Rp59.000 / promo Rp49.000, beserta biaya QRIS 0,7% + Rp300, isolasi sesi, retry, webhook idempotent, order/plan mismatch, refund simulasi, dan hak paket. Receipt Worker diuji dengan storage mock; tes integrasi Wrangler sandbox.test.mjs bersifat terpisah dan memerlukan emulator lokal; deploy Worker dan sandbox merchant nyata masih belum diuji. Dokumentasi [Managed Payment](https://docs.sumopod.com/api/managed-payment) hanya menyebut completed, failed, expired dan test; refund adalah skenario defensif lokal, **bukan** konfirmasi fitur refund merchant.

## Jika nanti ingin menguji Sandbox merchant (bukan uang asli)

Jalankan node billing/sumopod-local.mjs dari root repo dengan Node 24. Buka http://127.0.0.1:4181/index.html#settings. Gunakan data fiktif. Jangan publikasikan port aplikasi atau simpan kunci di repo.

1. Di Managed Payment pilih Sandbox, Quick Start. Isi SUMOPOD_SANDBOX_KEY di %LOCALAPPDATA%\Ragad-Sandbox\sumopod.env; simpan lalu klik Cek status. Harga regular default. Untuk skenario promo saja, set SUMOPOD_SANDBOX_PHASE=launch pada file lokal; bukan timer promo produksi.
2. Pilih Uji Basic atau Uji Premium, lalu Buka simulasi QRIS. Gunakan simulator Sandbox saja. Jangan memasukkan uang asli atau memakai aplikasi bank. Pesanan pending mengunci paket dan harga; satu paket aktif per sesi. Gunakan browser Incognito terpisah untuk skenario lain.
3. Untuk aktivasi otomatis fixture, daftarkan HTTPS endpoint khusus /sumopod/webhook dari listener loopback port 8789, atau Worker Sandbox yang telah diverifikasi. Isi SUMOPOD_WEBHOOK_TOKEN pada file lokal. Worker perlu build multi-plan terpisah (ALLOW_MULTI_PLAN=true); jangan deploy dari proses rilis web. SUMOPOD_WORKER_URL opsional menunjuk Worker Sandbox yang dikenal. Belum dilakukan deploy ini.
4. Kembali ke pengaturan dalam sesi browser yang sama dan klik Cek status. Aktivasi bersumber dari webhook yang diautentikasi dan cocok dengan pesanan. Pesanan pending digunakan ulang tanpa membuat pesanan baru. Jika timeout atau respons checkout tidak dapat diverifikasi, sesi diblokir dari pesanan baru: rekonsiliasi dashboard Sandbox dahulu; jangan sekadar mengulang atau merestart.
5. Restart server menghapus sesi/pesanan fixture di memori. Jangan gunakan ini untuk pengguna nyata. Aktivasi Google lintas perangkat, penyimpanan/jurnal order persisten, refund merchant, rekonsiliasi, KYC, deployment server produksi, dan pengujian keamanan masih diperlukan sebelum menerima pembayaran.

# Arsip lama — Midtrans Sandbox (bukan integrasi Sumopod saat ini)

Bagian ini hanya referensi integrasi lama; jangan gunakan untuk deployment Sumopod. Status awal pembayaran adalah off. Tidak ada tagihan nyata, transaksi produksi, atau kunci di repo. Uji otomatis memakai respons buatan. Uji Midtrans asli masih diperlukan.

## Paket uji

- Akses web saat ini tetap mencakup pencatatan, anggaran, laporan dan zakat.
- Premium seharga simulasi Rp59.000 sekali bayar mengaktifkan otomasi dan antarmuka saran AI. API AI terpisah dan dapat berbiaya nyata. Jangan masukkan kunci AI asli selama simulasi.
- Basic belum dijual. Belum ada lisensi ZIP, penagihan berulang, atau aktivasi permanen lintas versi.
- Status Premium dibaca di memori saat masuk dan saat pengguna memilih Cek status. Akses kembali ke fitur dasar saat verifikasi gagal. Kode fitur di browser tetap bisa dimodifikasi. Sebelum penjualan, pindahkan operasi bernilai komersial ke layanan yang memeriksa hak akses untuk setiap permintaan.

## Setelah punya domain

1. Gunakan subdomain HTTPS khusus pengujian dan proyek Firebase uji terpisah. Tambahkan host ke Authorized domains di Firebase Authentication, aktifkan Google dan gunakan konfigurasi web proyek uji. Kelola konfigurasi akses proyek uji di luar repositori. Koleksi ragadSandboxAccounts dan ragadSandboxOrders hanya dapat diakses server.
2. Jalankan Node 22.13+ atau 24 di server. Dari folder billing jalankan npm ci dan npm test. Jangan sajikan direktori billing sebagai berkas statis. GitHub Pages saja tidak menjalankan API Node. Gunakan reverse proxy yang meneruskan POST /api/ragad/* ke 127.0.0.1:8787 dengan path, Origin dan Authorization utuh. Batasi ukuran body dan permintaan di proxy, nonaktifkan cache API, jangan log token, body, atau tautan Snap.
3. Atur GOOGLE_CLOUD_PROJECT ke ID proyek uji. Gunakan Application Default Credentials untuk akun layanan dengan izin Firestore dan baca Firebase Auth. Simpan kredensial di luar repo. Atur RAGAD_APP_URL ke alamat lengkap aplikasi uji, misalnya https://uji.example.org/index.html tanpa query atau hash.
4. Buka dashboard Midtrans Sandbox. Simpan MIDTRANS_SERVER_KEY khusus Sandbox di pengelola rahasia server. Jangan kirim kunci ke chat, GitHub, frontend atau browser. Jalankan npm start. API menolak kunci produksi. Mode redirect Snap tidak membutuhkan Client Key di browser.
5. Isi Payment Notification URL dengan https://uji.example.org/api/ragad/notify dan Finish URL dengan https://uji.example.org/index.html#settings. Ganti host dengan host uji. Hanya di salinan uji, ubah meta ragad-billing pada index.html dari off menjadi sandbox. Jangan aktifkan di situs publik.
6. Masuk lewat Google → Pengaturan → Uji Premium. Pakai simulator Midtrans. Pilih Cek status saat kembali. Verifikasi pending, sukses, kedaluwarsa, pembatalan, pengembalian dana dan akun kedua. Uji juga jika pengguna menutup tab. Jika permintaan token gagal sebelum menerima URL, tunggu lebih dari 60 detik lalu cek status lagi. Tinjau pesanan yang masih pending di dashboard. Jangan membuat pesanan pengganti sebelum memastikan status lama.
7. Perubahan domain tidak memindahkan data browser. Cadangkan data lokal sebelum migrasi dan verifikasi pemulihan. Pisahkan domain uji dari data pengguna nyata.

## Mengukur penggunaan

Jalankan npm run stats di server dengan izin baca proyek yang dikehendaki. Laporan memuat jumlah akun Google yang belum dinonaktifkan, jumlah akun dengan minimal satu transaksi pribadi tersinkron saat dihitung, persentasenya, serta jumlah akun berstatus paid di Sandbox. Tidak ada isi transaksi atau UID dalam hasil. Satu kueri per akun dapat menimbulkan biaya baca. Perintah tidak berjalan otomatis.

Impor ikut terhitung. Akun yang menghapus semua transaksi, pengguna lokal dan demo tidak masuk hitungan akun dengan transaksi. Ini bukan jumlah pengunjung, konversi dari landing page, pengukuran transaksi pertama historis, atau pendapatan.

## Sebelum menerima pembayaran nyata

Tetapkan hak tiap paket, masa akses, kebijakan refund, dukungan dan ketentuan pembelian. Tinjau keamanan deployment dan kesiapan pemulihan pesanan, pemantauan webhook, rekonsiliasi berkala serta pemisahan database produksi. Gunakan integrasi produksi terpisah setelah pengujian merchant selesai. Mengganti kunci saja tidak mengaktifkan produksi.

Referensi resmi

- [Snap backend](https://docs.midtrans.com/reference/backend-integration)
- [Webhook](https://docs.midtrans.com/docs/https-notification-webhooks)
- [Status API](https://docs.midtrans.com/docs/get-status-api-requests)
- [Firebase Admin](https://firebase.google.com/docs/auth/admin/verify-id-tokens)
