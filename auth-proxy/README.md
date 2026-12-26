# Hilangkan Tulisan `firebaseapp.com` di Login Google `ragad.id`

Saat ini `js/config/firebase-config.js` masih memakai `authDomain: 'spending-tracker-eee48.firebaseapp.com'` karena `https://ragad.id/__/auth/handler` belum aktif (`404`). **Jangan ubah `authDomain` sebelum proxy ini aktif**, agar login Google live tidak rusak.

Worker di folder ini mem-proxy **hanya** jalur `/__/auth/*` dan `/__/firebase/*` pada `ragad.id` dengan proteksi ketat:
- Hanya `GET`, `HEAD`, `POST` (POST dibatasi 64 KB).
- Upstream dikunci ke `https://spending-tracker-eee48.firebaseapp.com` (anti-SSRF / anti-open-proxy).
- Menolak path traversal (`..`, `%2e%2e`, `%2f`, `\`, `%00`).
- Header keamanan lengkap (`HSTS`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `frame-ancestors 'self'`, `X-Frame-Options: DENY` untuk halaman handler).
- Cookie dipaksa `Secure; SameSite=Lax` dan host-only untuk `ragad.id`.
- Service worker (`sw.js`) sudah melewati `/__/auth/*` langsung ke jaringan.

## Langkah Deploy Aman (Tanpa Downtime)

1. **Deploy Worker ke Cloudflare** (dari folder `auth-proxy/`):
   ```powershell
   npx wrangler deploy
   ```
2. **Verifikasi endpoint proxy aktif** (harus bukan `404`):
   ```powershell
   Invoke-WebRequest -Uri "https://ragad.id/__/auth/handler" -Method Head -UseBasicParsing
   ```
3. **Firebase Console** (`Authentication` → `Settings` → `Authorized domains`):
   - Pastikan `ragad.id` terdaftar.
4. **Google Cloud Console** (`APIs & Services` → `Credentials` → OAuth 2.0 Client ID web):
   - Tambahkan **Authorized redirect URI**:
     `https://ragad.id/__/auth/handler`
   - Di **OAuth consent screen**:
     - Ubah **App name** menjadi **`Ragad`**.
     - Pastikan **Authorized domains** memuat `ragad.id`.
     - Upload logo resmi Ragad dan isi URL privasi `https://ragad.id/privasi`.
5. **Ubah `authDomain` di kode** ([js/config/firebase-config.js](../js/config/firebase-config.js)):
   ```js
   authDomain: 'ragad.id',
   ```
   (`js/services/cloud.js` dan CSP `frame-src 'self'` di `index.html` sudah mendukungnya.)
6. **Uji login Google di incognito** pada `https://ragad.id/?start=login`:
   - Popup Google seharusnya menampilkan **`ragad.id`** (bukan `spending-tracker-eee48.firebaseapp.com`).
7. **Rollback cepat** jika ada kendala: kembalikan `authDomain` ke `'spending-tracker-eee48.firebaseapp.com'`.

## Opsional: Email Link & Cloudflare Turnstile Asli

- **Email Link (tanpa server tambahan):** aktifkan *Email link (passwordless sign-in)* di Firebase Console → `Authentication` → `Sign-in method` → `Email/Password`. Tombol **Kirim Tautan Masuk** di layar login sudah siap memakainya dengan proteksi same-origin, cooldown 60 detik, konfirmasi email lintas perangkat, dan pembersihan parameter URL otomatis.
- **Cloudflare Turnstile asli:** buat widget Turnstile untuk `ragad.id`, lalu isi **Site Key** publik saja di `js/config/auth-config.js` (`turnstileSiteKey`). **Jangan pernah menaruh Secret Key di repositori.** Secret Key hanya boleh disimpan sebagai secret di Cloudflare Worker backend (`authWorkerUrl`).
- **CSP tambahan jika memakai `authWorkerUrl`:** tambahkan origin HTTPS worker tersebut ke `connect-src` di `index.html`.
