# Ragad · Milestone 1

Baseline lokal 21 Desember 2026 dari commit `b66f5fd`. Tidak ada deploy, perubahan skema, atau penulisan ke akun produksi.

## Uji ulang

Gunakan Node, Playwright dan Chrome dari root proyek. Simpan backup di luar repo.

```powershell
node scripts/test-backup.cjs "$HOME/Downloads/catatan-belanja-backup-2026-12-21.json"
git diff --check
```

Skrip membuka Chrome sementara, memblokir service worker dan permintaan jaringan eksternal, menyajikan modul lokal melalui intersepsi Playwright, lalu menjalankan handler halaman Impor & Ekspor. Firebase dimatikan untuk uji data dan disimulasikan untuk uji sesi. Unduhan hanya ada di konteks sementara. Jangan gunakan backup pribadi sebagai fixture Git atau log CI.

| Pemeriksaan | Hasil lokal |
|---|---|
| Restore v3, muat ulang, ekspor JSON, restore kedua | 1.832 ID unik, tanggal, tipe, nominal dan dompet cocok |
| Perbedaan setelah muat ulang | Satu transaksi tanpa waktu menjadi string kosong. Dua nilai aset cocok dengan fungsi penilaian emas lama. Bagian lain sama selain waktu ekspor |
| CSV | 1.832 baris data, tanggal dan nominal cocok. CSV hanya memuat kolom transaksi, gunakan JSON untuk pemulihan lengkap |
| ID duplikat | Ditolak sebelum konfirmasi. Kegagalan insert setelah clear membatalkan transaksi IndexedDB dan mempertahankan data |
| Penyimpanan | Namespace pribadi dan keluarga terpisah pada dua UID simulasi |
| Auth simulasi | Profil gagal dibaca, akun B berpindah ke A lalu keluar. Ruang tamu kosong dan data asli tetap terbaca di namespace asal |

## Keamanan dan batas pengujian

- IndexedDB tetap versi 2 dengan store transaksi dan kv. Setelah database lama diklaim akun pertama, sesi tanpa autentikasi memakai ruang tamu terpisah. Perangkat yang belum pernah diklaim tetap memakai database lokal semula. Ruang tamu digunakan bersama pada profil browser tersebut. Entri tamu tidak otomatis digabung ke akun.
- Jika SDK Firebase tidak termuat, akun terakhir tidak dibuka. Masuk kembali untuk mengakses data akun. Bila SDK mengenali UID tetapi profil keluarga gagal dimuat, aplikasi memilih data pribadi UID tersebut. Uji pemulihan koneksi saat M6.
- Logout memisahkan tampilan aplikasi. Data IndexedDB masih berada di perangkat. Gunakan profil browser terpisah di perangkat bersama. Worker lama hanya mengenal database awal. Cache v68 menonaktifkan notifikasi berbasis salinan lama setelah database diklaim. Uji notifikasi per akun dan tab ganda pada M6.
- Template Rules di js/features/welcome.js membatasi users dan pushUsers ke UID sendiri. Data keluarga memerlukan keanggotaan. Perubahan memeriksa alamat email terverifikasi dan mengikat pembuatan anggota dengan penerimaan undangan dalam batch yang sama. Acuan [kondisi Firestore](https://firebase.google.com/docs/firestore/security/rules-conditions) dan [identitas pengguna](https://firebase.google.com/docs/rules/rules-and-auth).
- **Penghambat rilis**. Template belum dikompilasi di emulator atau dibandingkan dengan Rules aktif. Tidak ada sesi CLI Firebase atau kredensial admin yang tersedia. Minta salinan teks Rules aktif tanpa token. Bandingkan dan uji di emulator sebelum publikasi.
- Matriks uji server mencakup penolakan pengguna anonim, akses silang A/B ke transaksi, metadata dan push, akses anggota ke data bersama saja, undangan email salah, email belum terverifikasi, undangan dicabut atau dipakai ulang, penerimaan atomik, penghapusan anggota dan pencabutan akses. Periksa pula agar metadata keluarga tidak berisi data pribadi.

## Harga emas dan migrasi

Skrip gold mengasumsikan XAU dalam USD per troy ounce, mengalikan kurs USD ke IDR dari currency-api lalu membagi 31,1034768. Cadangan memakai XAU ke IDR dari currency-api. Jika gagal, spot sebelumnya dapat dipertahankan. Waktu penulisan file tidak menjamin tanggal efektif harga. Data 20 Desember mencatat Rp2.167.428/g, sumber gold-api.com, pembaruan 23.12 WIB. Harga USD mentah, kurs dan waktu penyedia tidak tersimpan. Verifikasi historis kurs belum memungkinkan.

Modul browser belum mempertahankan sumber spot secara lengkap. Valuasi aset lama bisa memakai Antam, premi dan tabel karat. M3 harus memisahkan nilai pasar aset dari dasar nisab emas murni, serta menyimpan sumber, tanggal efektif, harga mentah dan kurs. Perubahan nilai pasar saat muat ulang tidak boleh menimpa snapshot haul.

Sebelum migrasi berikutnya, umumkan skema, ekspor JSON dan CSV, lalu uji salinan lokal. Tambahkan parameter dan snapshot secara bertahap dengan pembaca v1–v3. Pertahankan konfigurasi lama dan klasifikasi historis. Uji kesetaraan transaksi dan metadata sebelum mengaktifkan sinkronisasi. Jika gagal, hentikan migrasi, kembali ke versi kompatibel dan periksa salinan lokal sebelum memulihkan. Restore di akun yang tersambung dapat mengganti data cloud.
