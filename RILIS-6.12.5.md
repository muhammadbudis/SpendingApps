# Ragad 6.12.5 - Catat Cepat dan Review Mingguan

- Catat satu transaksi dalam rupiah melalui teks singkat di Beranda dan Transaksi. Parser lokal, tanpa AI atau pengiriman teks. Kategori/dompet perlu diperiksa; transaksi baru dicatat saat formulir utama disimpan.
- Review dua jendela tujuh hari dari transaksi tercatat, dengan kategori terbesar dan langkah yang relevan untuk anggaran, cicilan dan tabungan. Bukan perkiraan transaksi yang belum tercatat; mode sembunyikan nominal tetap berlaku.
- Tombol sidebar web berada di pojok kiri atas dekat tepi menu. Navigasi mobile tidak berubah.

## Pengujian monetisasi

Sandbox mempersiapkan pengujian Basic dan Premium dengan harga yang sesuai katalog, isolasi sesi, penanganan retry, verifikasi pesanan, dan refund. Pengujian otomatis menggunakan respons sintetis. Tidak ada pembayaran asli atau deploy layanan billing dari rilis situs ini.

Sebelum menerima pembayaran: konfirmasi KYC, konfigurasi merchant dan webhook, uji kedua paket pada sandbox Sumopod, rekonsiliasi status/refund, dan uji aktivasi akun. Pembayaran tetap **off** sampai kriteria [go/no-go](RILIS-6.12.2.md) terpenuhi.

## Uji rilis

Jalankan workflow MVP checks. Selain tes sebelumnya, jalankan test-quick-transaction (unit dan browser) dan test-weekly-review (unit dan browser). Gunakan data sintetis, jangan mengirim catatan keuangan atau kredensial sungguhan.
