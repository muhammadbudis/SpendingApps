# Ragad 6.10.0 · Keuangan & Kebaikan

Pratinjau lokal. Pembayaran nonaktif. Tinjauan ahli zakat masih tertunda.

## Alur yang bisa dicoba

1. Dari halaman awal, ubah alokasi simulasi lalu buka pelacak haul. Alokasi berbagi bersifat sukarela.
2. Di Beranda, buka patokan harian, tabungan atau berbagi. Patokan membagi sisa kategori belanja beranggaran dengan sisa hari termasuk hari ini. Tabungan mengacu pada transfer berkategori Tabungan. Berbagi hanya menjumlahkan pengeluaran berjenis ZIS yang sudah dicatat hingga hari ini.
3. Di Zakat & Kebaikan, tinjau awal dan estimasi akhir haul. Pengingat Hijriah tahunan bisa diubah terpisah.
4. Buka penjelasan pada pelacak untuk memeriksa asumsi.
5. Di Laporan → Kebaikan, ubah periode. Kartu PNG hanya berisi pesan umum, tanpa data transaksi. Berbagi langsung tersedia di browser yang mendukung berbagi berkas.

Demo yang sudah berjalan mempertahankan perubahan lokal. Contoh transfer tabungan tersedia pada demo baru atau setelah Reset demo. Reset menghapus perubahan di demo saja.

## Lembar tinjauan ahli zakat

Status [PERLU VALIDASI]. Belum ada persetujuan ahli. Gunakan contoh sintetis dan hindari data pribadi.

- Apakah penggabungan saldo positif, deposito dan emas simpanan sudah tepat untuk konteks pemilik tunggal? Bagaimana perlakuan harta bersama dan pencegahan pencatatan ganda?
- Konfirmasi dasar 85 g emas murni, harga spot per gram dan kemurnian. Contoh 120 g pada 18 karat setara 90 g murni. Jika semua syarat terpenuhi, 2,5% setara dengan 2,25 g murni.
- Apakah penghitungan tanpa pengurangan utang sesuai? Tentukan batasan dan jenis utang yang dapat diperhitungkan sebelum mengubah perlakuanUtang.
- Apakah tanggal awal, penurunan di bawah nisab, jeda observasi dan awal siklus setelah pembayaran sudah tepat? Uji nilai di bawah, tepat pada, dan di atas nisab.
- Tinjau pendekatan 354 hari terhadap tanggal Hijriah sebenarnya termasuk tahun 355 hari dan perbedaan kalender lokal.
- Periksa pemisahan nisab penghasilan BAZNAS 2026 dari nisab mal. Tidak ada perhitungan zakat bulanan.
- Dokumentasikan nama peninjau, tanggal, rujukan, keputusan dan revisi sebelum menyatakan metode telah divalidasi.

Rujukan awal [BAZNAS tentang emas](https://baznas.go.id/artikel-show/Zakat-Emas-100-Gram-Berapa%3A-Ini-Simulasi-Perhitungannya/2557) dan [BAZNAS tentang penghasilan dan jasa 2026](https://baznas.go.id/news-show/BAZNAS_RI_Tetapkan_Nisab_Zakat_Penghasilan_dan_Jasa_2026_Rp7.640.144_per_bulan/3777).
