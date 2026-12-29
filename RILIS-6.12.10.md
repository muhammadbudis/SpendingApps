# Ragad v6.12.10 - Perbaikan layar kecil

- Tindak lanjut CI v6.12.9: pengujian onboarding terdeteksi meluber setelah perubahan viewport 320 px; login mempertahankan tata letak lama dengan grid yang dapat menyusut. Widget verifikasi Turnstile memakai ukuran compact ketika ruang di bawah 300 px dan menyesuaikan perubahan ukuran tanpa melewati verifikasi.
- Pemeriksaan scroll sidebar desktop menunggu viewport dan font stabil sebelum menguji overflow. Pengujian login menggunakan fixture ukuran widget normal/compact tanpa CAPTCHA nyata.
- Tidak ada perubahan konfigurasi akses akun, aturan autentikasi, paket, pembayaran, Telegram publik, atau server Firebase/Cloudflare. Aktivasi Premium live tetap nonaktif.
