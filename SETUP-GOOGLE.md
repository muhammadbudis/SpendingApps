# Mengaktifkan login Google & simpan data di cloud

> **Cara termudah (v6.4):** buka aplikasi → **Sambungkan ke Google** (di layar awal atau Pengaturan).
> Aplikasi menuntun 4 langkah dengan tombol yang langsung membuka halaman Firebase yang tepat, tombol salin
> domain dan aturan, lalu Anda cukup **menempel kode firebaseConfig** di aplikasi. Tidak perlu mengedit file.
> HP/laptop lain: Pengaturan → **Salin link sambungan untuk HP lain**, buka link itu di perangkat lain, login Google.
>
> Langkah manual di bawah tetap berlaku. Mengisi `js/config/firebase-config.js` membuat semua perangkat langsung
> tersambung tanpa link (dan lebih diutamakan daripada konfigurasi yang ditempel).

Aplikasi memakai **Firebase** (gratis untuk pemakaian pribadi) supaya bisa login dengan akun Google
dan data tersimpan otomatis di cloud, sama di HP dan laptop. Kira-kira 10 menit.

## 1. Buat project Firebase
1. Buka https://console.firebase.google.com dan login dengan akun Google Anda.
2. Klik **Create a project** (Buat project). Beri nama, misalnya `keuangan-keluarga`. Google Analytics boleh dimatikan.

## 2. Aktifkan login Google
1. Di menu kiri: **Build → Authentication → Get started**.
2. Tab **Sign-in method** → pilih **Google** → **Enable** → pilih email dukungan → **Save**.
3. Tab **Settings → Authorized domains** → **Add domain** → isi `muhammadbudis.github.io` → **Add**.

## 3. Buat database
1. Menu kiri: **Build → Firestore Database → Create database**.
2. Pilih lokasi `asia-southeast2 (Jakarta)`, lalu **Start in production mode** → **Create**.
3. Buka tab **Rules**, ganti seluruh isinya dengan aturan di bawah, lalu **Publish**.
   Aturan ini memastikan hanya Anda sendiri yang bisa membaca dan mengubah data Anda.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    // untuk notifikasi push (lihat SETUP-PUSH.md)
    match /pushUsers/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

## 4. Ambil konfigurasi web
1. Klik ikon ⚙ di samping **Project Overview** → **Project settings**.
2. Di bagian **Your apps**, klik ikon **</>** (Web). Beri nama `web`, **jangan** centang Hosting, lalu **Register app**.
3. Salin bagian `const firebaseConfig = { ... }`.

## 5. Masukkan ke aplikasi
1. Di GitHub, buka file `js/config/firebase-config.js` di repo SpendingApps → ikon ✏ (Edit).
2. Ganti baris `export const firebaseConfig = null;` dengan:
   ```js
   export const firebaseConfig = {
     apiKey: '...',
     authDomain: '...firebaseapp.com',
     projectId: '...',
     storageBucket: '...',
     messagingSenderId: '...',
     appId: '...',
   };
   ```
   (isi sesuai yang Anda salin; `apiKey` Firebase memang aman dipasang di aplikasi web, yang menjaga data adalah aturan di langkah 3).
3. **Commit changes**. Tunggu ±1 menit, buka aplikasi dan muat ulang 2 kali.
4. Buka **Lainnya → Pengaturan → Masuk dengan Google**.

Saat pertama login, semua data yang sudah ada di perangkat diunggah ke akun Anda. Setelah itu,
setiap perubahan tersimpan otomatis ke cloud dan muncul juga di perangkat lain yang login dengan akun yang sama.
Aplikasi tetap bisa dipakai offline; perubahan dikirim saat online lagi.
