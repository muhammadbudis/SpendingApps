# Ragad 6.12.2 — kandidat beta MVP

## Fokus
- Budget Planner langsung: dana dan sisa alokasi, template editable, histori pengeluaran, simpan cepat, dan estimasi belanja harian.
- Penjelasan fitur Gratis, Basic dan Premium diselaraskan. Harga sekali bayar yang **direncanakan** tetap Basic Rp29.000 (reguler Rp39.000) dan Premium Rp49.000 (reguler Rp59.000).
- CTA dari aplikasi serta halaman produk mengarahkan pilihan paket ke daftar tunggu tanpa tagihan. Konfirmasi hanya muncul setelah API menjawab sukses.
- Desain lokal AI Ragad yang sudah ada ikut dalam kandidat ini. Top-up koin tetap pratinjau.

## Uji lokal dan CI
```powershell
node scripts/test-version.mjs
node scripts/test-daily.mjs
node scripts/test-haul.mjs
node scripts/test-release.mjs
node scripts/test-support.mjs
node scripts/audit-mvp.mjs --strict
node --test billing/test.mjs billing/sumopod.test.mjs waitlist-worker/worker.test.mjs
# With Playwright and Chrome available:
node scripts/test-budget-planner.cjs
node scripts/test-monetization.cjs
node scripts/test-mvp.cjs
node scripts/test-backup.cjs scripts/fixture-v3.json
```
Semua pengujian browser memakai data sintetis dan layanan eksternal diblokir atau disimulasikan. Jangan memakai data atau token sungguhan sebagai fixture.

## Go/no-go pembelian
Beta gratis: validasi pembuatan anggaran, penggunaan ulang dan daftar minat dengan peserta yang setuju. Jangan menjanjikan sinkronisasi suami-istri: fitur itu belum aktif.

Pembelian: **tetap off**. Status KYC dan konfigurasi produksi harus diverifikasi. Lanjutkan pengujian sandbox Basic/Premium, harga promo, kecocokan order, state webhook dan refund, pemulihan akses akun, serta rekonsiliasi. Uji satu transaksi pihak merchant yang diizinkan sebelum membuka penjualan nyata. Push kode web tidak mendeploy worker Cloudflare secara otomatis; verifikasi deploy waitlist dan jalur API secara terpisah. Jangan mengubah mode billing di halaman publik.
