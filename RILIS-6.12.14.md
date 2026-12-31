# Ragad v6.12.14 — Editor Anggaran dan bahasa ID/EN

- Ringkasan anggaran membedakan dana rencana, alokasi (termasuk rencana cicilan), dan dana belum dialokasikan. Dana yang belum diisi bukan Rp0; selisih belum dialokasikan bukan saldo rekening atau transaksi tabungan.
- Komposisi tiga kategori (realisasi transaksi, dengan penyebut yang sudah ada) tampil setelah ringkasan dana dan sebelum tab Semua, Perlu dicek, dan Tanpa pos. Disclosure tetap dapat dibuka-tutup tanpa mengubah filter.
- Editor anggaran: subtotal grup langsung berubah; kategori tetap sejajar di desktop dan ringkas, dapat dibuka-tutup di mobile; angka besar tidak terpotong pada hero mobile.
- Label bawaan kategori dan UI ditinjau untuk ID/EN, termasuk picker, laporan, transaksi, kategori, dan pengaturan. Identitas data, nama pos serta catatan pengguna tidak ditulis ulang.
- Input nominal anggaran mendukung pengelompokan rupiah bulat (titik ID, koma EN); penyimpanan tetap menggunakan angka rupiah bulat.
- Tambah tes regresi ID/EN, posisi komposisi, perubahan dana, input angka, tab, serta persisten anggaran. Versi aplikasi dan cache PWA diselaraskan.
- Tidak mengubah skema penyimpanan, route, akses paket, logika perhitungan finansial, pembayaran, Telegram publik, Family Sync, Android Capture atau paket billing. Tidak ada biaya API baru.
