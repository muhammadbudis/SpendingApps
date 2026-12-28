# Ragad v6.12.7 — Integrasi Telegram

- Menu Integrasi Telegram mudah ditemukan di sidebar, navigasi ponsel, Transaksi dan Pengaturan.
- Staging terpisah menggunakan Firebase Jakarta serta satu akun Google yang diizinkan. Pairing bot asli diuji, satu pesan dummy Rp50.000 menghasilkan satu draf, persetujuan menyimpan tepat satu transaksi; antrean draf kosong.
- Perbaikan pesan kesalahan akun dan tautan membuat dompet sebelum review.
- Server lokal hanya terikat ke loopback. Ragad produksi belum menerima pesan Telegram, tidak memiliki token bot dan tidak membuka API publik. Pembayaran produksi dan dompet pasangan tetap belum aktif. Aktivasi publik memerlukan backend selalu tersedia, peninjauan aturan akses, kredensial khusus produksi, webhook terautentikasi, dan uji canary sebelum dibuka untuk semua pengguna.
