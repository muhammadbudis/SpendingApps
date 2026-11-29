# Notifikasi push (HP & web)

Keuangan Keluarga memberi tahu soal:

- **Belum ada transaksi hari ini**, sesudah jam pengingat (default 20:00, bisa diubah di Pengaturan).
- **Anggaran bulan ini belum dibuat**, mulai tanggal 1.
- **Anggaran hampir habis atau lewat batas**, per sub kategori dan total grup (Kebutuhan, Keinginan), mulai batas yang dipilih (70–100%).
- **Utang & piutang jatuh tempo**, 3 hari sebelumnya dan saat sudah lewat.

Aturannya ada di satu file, `js/shared/notify-rules.js`. Aplikasi, service worker, dan server push semuanya memakai file itu, jadi hasilnya selalu sama. Setiap notifikasi hanya dikirim sekali.

## Tiga cara notifikasi sampai

| Cara | Perlu setup? | Kapan muncul |
|---|---|---|
| 1. Saat aplikasi dibuka | Tidak | Waktu aplikasi dibuka, lalu dicek ulang tiap 15 menit selama terbuka. |
| 2. Cek latar belakang Chrome | Tidak | Android/desktop Chrome, aplikasi **sudah dipasang** (Install app). Chrome yang memutuskan jadwalnya, biasanya 1–2 kali sehari. Tidak pasti. |
| 3. Push dari server | Ya (langkah di bawah) | Kira-kira tiap jam, walau aplikasi ditutup. Butuh login Google di aplikasi. |

Cara 1 dan 2 langsung jalan setelah Anda menyalakan **Pengaturan → Notifikasi → Notifikasi HP & web**. Pakai tombol **Kirim notifikasi uji** untuk memastikan izin browser sudah benar.

## Mengaktifkan push dari server (cara 3)

Syarat: login Google sudah aktif (lihat `SETUP-GOOGLE.md`).

### 1. Kunci VAPID (Web Push)

1. Firebase Console → ⚙ **Project settings** → tab **Cloud Messaging**.
2. Di bagian **Web configuration / Web Push certificates**, klik **Generate key pair**.
3. Salin kuncinya ke `js/config/firebase-config.js`:

   ```js
   export const vapidKey = 'BFx...kunci-anda...';
   ```

### 2. Aturan Firestore

Di Firestore → **Rules**, pastikan ada blok `pushUsers` (sudah ada di `SETUP-GOOGLE.md` versi ini):

```
match /pushUsers/{uid} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
```

### 3. Service account untuk server

1. Firebase Console → ⚙ **Project settings** → tab **Service accounts** → **Generate new private key**. Sebuah file JSON akan terunduh.
2. Di GitHub, buka repo **SpendingApps** → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
3. Nama: `FIREBASE_SERVICE_ACCOUNT`. Isi: tempel **seluruh isi** file JSON tadi.
4. Simpan. **Jangan pernah** upload file JSON itu ke repo.

### 4. GitHub Actions

1. Pastikan folder `.github/workflows/` dan `scripts/push/` ikut ter-upload ke repo.
2. Buka tab **Actions** di repo. Kalau ada tombol untuk mengaktifkan workflow, klik.
3. Pilih **Push notifications** → **Run workflow** untuk mencoba sekarang. Di log akan terlihat berapa perangkat yang terdaftar dan berapa notifikasi yang dikirim.

Setelah itu workflow berjalan otomatis setiap jam (menit ke-7).

### 5. Di aplikasi

1. Login dengan Google.
2. Pengaturan → Notifikasi → nyalakan **Notifikasi HP & web** dan izinkan.
3. Keterangan di bawahnya berubah menjadi "Push aktif". Lakukan di setiap HP/laptop yang ingin menerima notifikasi.

## Batasan yang perlu diketahui

- Jadwal GitHub Actions kadang terlambat 5–30 menit pada jam sibuk.
- GitHub menghentikan jadwal kalau repo tidak ada aktivitas (commit) selama 60 hari. Aktifkan lagi dari tab Actions.
- Di iPhone/iPad push hanya jalan kalau aplikasi sudah **ditambahkan ke Layar Utama** (iOS 16.4 ke atas) lalu dibuka dari sana.
- Mode hemat baterai di beberapa HP Android bisa menunda notifikasi. Kecualikan Chrome dari penghematan baterai kalau perlu.
- Jam pengingat memakai zona waktu perangkat terakhir yang menyalakan push.
- Server hanya membaca transaksi bulan berjalan, anggaran, kategori, dan utang/piutang Anda dari Firestore milik Anda sendiri.

## Cek lokal tanpa mengirim

```
cd scripts/push
npm install
DRY_RUN=1 FIREBASE_SERVICE_ACCOUNT="$(cat kunci.json)" node send-notifications.mjs
```
