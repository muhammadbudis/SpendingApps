# Ragad · Audit dan usulan Tahap 3

Usulan disetujui dan diterapkan di kode lokal · 18 Desember 2026

## Hasil verifikasi implementasi

- Chrome pada 1366 × 768 dan 390 × 844 membuka 18 rute. Pengujian menggunakan bahasa Indonesia dan Inggris, tema terang dan gelap. Seluruh halaman yang diuji muat secara horizontal.
- Profil simulasi dari kode v6.5.3 dibuka dengan kode baru di penyimpanan yang sama. Transaksi, saldo, kategori, anggaran, target, aset, agenda, daftar dompet dan data uji di ruang keluarga terpisah cocok sebelum dan sesudah pembaruan.
- Uji offline memuat kembali 12 transaksi di web dan 3 transaksi beserta 1 aturan di ponsel. Uji transfer Rp15.000 mengubah target Rp20.000 menjadi Rp35.000 dan menghasilkan satu transaksi.
- Konfigurasi edisi menggunakan js/config/edition.js. Konfigurasi bawaan legacy mempertahankan akses zakat dari kode awal. Konfigurasi free, basic dan premium diuji terpisah. Pembelian dan aktivasi lisensi otomatis belum terhubung.
- Metrik di bawah adalah target evaluasi setelah rilis. Uji lokal menggunakan data simulasi. Pengukuran pengguna nyata, autentikasi Google, pengiriman push dan sinkronisasi langsung antarperangkat memerlukan pengujian terpisah.

## Cara mencoba Tahap 3

1. Di profil baru pilih Mulai di perangkat ini, buat dompet dan catat pengeluaran. Periksa saldo serta tiga transaksi terakhir. Buka Rincian keuangan untuk analisis.
2. Buat batas kategori di bawah nominal pengeluaran tadi. Buka Anggaran dan pilih kategori yang terlampaui. Riwayat akan menampilkan transaksi terkait.
3. Di web buka Transaksi lalu Tempel tabel. Di ponsel buka Menu lalu Otomasi. Bandingkan pratinjau gratis dengan formulir Premium.
4. Dari Target Tabungan pilih Setor lalu Catat transfer antar dompet. Pastikan target, saldo kedua dompet dan riwayat sesuai.
5. Buka Pengaturan, ganti tema dan bahasa. Di Family Hub coba daftar agenda, tab jurnal dan pencatatan biaya setelah menyelesaikan tugas perawatan.


## Ruang lingkup

Penelusuran Chrome dengan data simulasi mencakup 18 rute pada 390 × 844 dan 1366 × 768. Aset dan Wallet membuka halaman yang sama. Semua rute muat secara horizontal pada kedua ukuran. Tinggi konten bergantung pada jumlah data. Pengujian memakai penyimpanan lokal. Alur masuk Google, sinkronisasi lintas perangkat, dan pembayaran langsung belum diuji.

## Temuan per menu

| Menu | Temuan | Usulan |
| --- | --- | --- |
| Beranda | Tinggi konten ponsel 2.452 px. Saldo, arus kas, rata-rata harian dan banyak indikator bersaing untuk dilihat lebih dulu. | Utamakan saldo, sisa anggaran dan transaksi terakhir. Ringkas analisis dalam tautan ke Laporan. |
| Transaksi | Input massal dan pindai struk berada di balik Tambah lainnya. Pilihan urut, periode dan filter menyita ruang sebelum riwayat. | Tampilkan Catat dan Tempel tabel di desktop. Satukan filter tambahan dalam satu panel dengan jumlah filter aktif. |
| Laporan | Konten ponsel 1.960 px. Skor kesehatan muncul sebelum rincian pengeluaran. | Mulai dengan perubahan pengeluaran dan kategori terbesar. Buka rincian skor sesuai kebutuhan. |
| Aset dan Wallet | Kedua rute menampilkan kekayaan bersih. Pengguna yang mencari saldo dompet perlu memilah aset lain. | Buka bagian Dompet langsung dari transaksi. Pertahankan kedua alamat lama. |
| Anggaran | Akses melalui Menu di ponsel, langsung di desktop. Banyak opsi urut sebelum daftar. | Tampilkan sisa per kategori, dahulukan yang melampaui batas dan tautkan ke transaksi penyebabnya. |
| Otomasi | Perlu dompet dan kategori. Teks masih Indonesia ketika aplikasi berbahasa Inggris. Halaman harga belum menjelaskan Otomasi. | Tampilkan jadwal berikutnya, alasan tertunda dan tindakan isi saldo. Seragamkan terjemahan dan matriks paket. |
| Target Tabungan | Pembuatan target terpisah dari pencatatan setoran melalui tipe Tabungan. | Tambahkan Setor di setiap target dengan tujuan terisi. |
| Saran AI | Menu Premium muncul paling atas di Lainnya. Perlu riwayat dan kunci API pribadi. | Tawarkan dari Laporan setelah ada ringkasan. Jelaskan biaya API dan data yang dikirim sebelum aktivasi. |
| Lainnya | Sepuluh pintasan ditambah kartu akun. Urutan alfabetis dapat memisahkan fitur terkait. | Kelompokkan Keuangan, Keluarga dan Pengaturan. Pertahankan pilihan urut. |
| Kelola kategori | Perubahan memengaruhi transaksi dan anggaran, sementara kategori tersembunyi masih ada di data lama. | Beri pratinjau dampak, pencarian dan filter tersembunyi. |
| Impor & Ekspor | Impor, pemulihan dan reset berada pada halaman yang sama. | Kelompokkan cadangan dan ekspor. Pisahkan reset berkonfirmasi dan tampilkan ruang data yang terpengaruh. |
| Pengaturan | Konten ponsel 2.763 px dan desktop 2.287 px. Kartu akun juga muncul di Lainnya. | Buat kelompok Akun, Tampilan, Privasi, Notifikasi dan Data dengan ringkasan nilai aktif. |
| Zakat & Kebaikan | Perhitungan dan pencatatan donasi berbagi halaman panjang. Konfigurasi sumber saat ini membuka zakat sedangkan ZIP Basic menguncinya. | Pisahkan kalkulator dan riwayat pembayaran. Pertahankan akses yang sudah dimiliki tiap edisi. |
| Family Hub | Pintasan dan ringkasan agenda serta perawatan mengarah ke tujuan yang sama. | Tampilkan agenda dan pekerjaan terdekat di atas, dengan pintasan ke detail dan penanda ruang aktif. |
| Kalender & Agenda | Kalender sebulan mendahului daftar agenda di ponsel. | Buka agenda hari ini dari Beranda. Simpan pilihan daftar atau bulan. |
| Perawatan Rumah | Estimasi biaya tugas terpisah dari transaksi aktual. | Saat tugas selesai, tawarkan Catat biaya dengan nominal yang bisa dikoreksi. |
| Berdua & Jurnal | Momen, jurnal dan tautan penting muncul berurutan. Nama menu kurang menunjukkan adanya tautan. | Sediakan tab Momen, Jurnal dan Tautan dengan informasi siapa yang bisa melihat data. |

Belum tersedia angka pemakaian per menu dari proyek. Perawatan, Jurnal, pemulihan cadangan dan kalkulator zakat merupakan kandidat penggunaan berkala. Verifikasi dengan proporsi pengguna aktif yang membuka dan menyelesaikan tindakan per 28 hari. Bandingkan zakat pada periode musiman yang setara. Hindari mengurangi akses berdasarkan frekuensi saja.

## Rancangan yang diajukan

1. **Navigasi.** Pertahankan Beranda, Transaksi, tombol +, Laporan dan Menu di bawah layar ponsel. Sematkan Anggaran dan Otomasi di bagian atas Menu dan sediakan pintasan dari Beranda. Sidebar web memakai kelompok yang sama dengan akses langsung ke input massal. Semua rute lama tetap berfungsi.
2. **Pencatatan.** Tombol + membuka nominal dengan tombol angka, dompet terakhir dan kategori yang sering digunakan. Tanggal, catatan, transfer dan tabungan tetap tersedia. Tampilkan dampak terhadap saldo dan anggaran sebelum simpan.
3. **Tampilan.** Gunakan DM Sans, warna hijau Ragad, jarak kelipatan 4 px, teks isi 16 px, label 14 px, judul 20–24 px. Nominal rata kanan dengan angka berlebar tetap. Sasaran sentuh minimal 44 px pada ponsel. Gunakan teks dan ikon untuk status. Uji tema terang, gelap, privasi nominal, fokus keyboard dan kedua bahasa.
4. **Pengguna baru.** Sediakan pilihan Mulai di perangkat ini, Masuk dan Impor data. Arahkan ke dompet pertama, saldo awal opsional dan transaksi pertama. Tawaran membuat anggaran muncul sesudah pencatatan. Pengguna lama langsung ke Beranda.
5. **Beranda.** Baris pertama menampilkan saldo dan sisa anggaran periode aktif. Di bawahnya tampilkan Catat, tagihan terdekat yang perlu perhatian, dan tiga transaksi terakhir. Buka rincian melalui kartu terkait.

## Paket dan ajakan upgrade

Halaman penjualan saat ini mencantumkan Basic Rp39.000 dan Premium Rp59.000. Usulan berikut membutuhkan keputusan bisnis sebelum perubahan harga atau akses.

- **Gratis untuk pengguna baru** mencakup transaksi manual tanpa batas, dompet, kategori, riwayat, anggaran, laporan dasar dan ekspor cadangan. Otomasi menampilkan contoh dengan batas 0 aturan.
- **Basic lama** mempertahankan seluruh hak pemilik lama, termasuk fitur yang sudah dibeli. Pertahankan akses data dan fungsi edit serta hapus setelah perubahan edisi.
- **Premium** mencakup aturan tanpa batas, pengingat, pencatatan rutin, fitur Basic, kalkulator zakat keluarga dan Saran AI dengan kunci pribadi. Biaya API terpisah. Usulkan mempertahankan harga Premium saat ini selama evaluasi awal.
- **Penempatan** berupa satu tombol Lihat Premium di pratinjau Otomasi, kalkulator dan Saran AI. Jelaskan manfaat dengan contoh nominal dan jadwal. Hindari interupsi saat mencatat, menyimpan atau memulihkan data. Gunakan satu sumber konfigurasi edisi untuk aplikasi dan halaman penjualan.

## Ukuran keberhasilan dan pengujian

Ambil nilai awal selama empat minggu. Target berikut merupakan usulan untuk evaluasi sesudah rilis. Ukur per platform dan edisi dengan identitas pseudonim atas persetujuan pengguna. Hindari mengirim isi jurnal, nominal, nama dompet atau catatan transaksi.

| Metrik | Definisi | Target awal |
| --- | --- | --- |
| Retensi D7 dan D30 | Persentase pengguna yang mencatat transaksi pertama dan kembali aktif masing-masing pada hari ke-7 dan ke-30. Gunakan kelompok yang sudah mencapai usia pengukuran. | Naik 5 dan 3 poin persentase |
| Transaksi per pengguna | Jumlah transaksi tersimpan per pengguna aktif mingguan. Laporkan manual, massal dan otomatis secara terpisah agar efek otomasi terlihat. | Naik 15% untuk manual dan massal gabungan |
| Konversi Premium | Persentase pengguna gratis yang melihat pratinjau pertama dan membeli dalam 30 hari. Verifikasi pembelian melalui status pesanan. | Naik 20% relatif setelah nilai awal tersedia |
| Kecepatan | Median dari membuka formulir sampai simpan berhasil. Ukur tugas satu transaksi dan 10 baris dari data siap tempel. | Di bawah 15 detik dan 60 detik |

Uji tugas dengan pengguna baru dan lama pada kedua ukuran layar. Minta mereka mencatat, mencari dan mengoreksi transaksi, mengecek anggaran, menemukan Otomasi, lalu membatalkan upgrade. Bandingkan waktu, kesalahan, dan penyelesaian tanpa bantuan. Gunakan salinan data lama untuk membandingkan ID, jumlah transaksi, saldo, anggaran, target, hak akses dan pemisahan ruang pribadi serta keluarga sebelum dan sesudah migrasi.
