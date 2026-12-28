# Ragad AI Gateway (Cloudflare Workers AI + D1 Coins)

Menggantikan input manual API Key di browser dengan **Asisten AI Ragad bawaan** yang aman:
- **Provider AI:** Cloudflare Workers AI (`env.AI`) — default `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (bisa diganti lewat `AI_MODEL`, mis. `@cf/meta/llama-4-scout-17b-16e-instruct` atau `@cf/qwen/qwen3.8-27b`).
- **Tanpa API key di browser:** semua inferensi berjalan di server.
- **Autentikasi:** verifikasi Firebase RS256 ID Token langsung via JWK resmi Google.
- **Koin aman (D1):**
  - `5` koin gratis sekali per UID (`INSERT OR IGNORE` dengan `ref_id = 'starter:' + uid`).
  - Pemotongan koin **atomik** (`UPDATE ... WHERE coins >= 1`), anti *race condition* / klik ganda.
  - Refund otomatis bila pemanggilan AI gagal atau timeout.
  - `MAX_DAILY_CALLS` (default `500` percobaan/hari), batas cadangan estimasi `AI_DAILY_NEURONS=8000` dari kuota 10.000 neuron/hari, dan kill switch `AI_ENABLED=false`.
  - Biaya neuron dihitung konservatif dari pesan dan batas output; hasil usage yang valid menyesuaikan estimasi. Panggilan gagal tetap memakai cadangan (biaya upstream mungkin sudah terpakai) tetapi koin pengguna tetap dikembalikan. Model tak dikenal ditolak sampai tarifnya diverifikasi. Ini guard aplikasi, bukan pengganti hard limit Cloudflare Free.
  - Instalasi lama: jalankan skema aditif `neuron-budget.sql` pada D1 ragad-ai sebelum menerbitkan Worker baru; jangan mengubah plan atau menghapus ledger.

## Deploy Cepat (3 Langkah)

1. Buat D1 database:
   ```powershell
   npx wrangler d1 create ragad-ai --location apac
   ```
   Salin `database_id` ke `ai-gateway/wrangler.jsonc`.
2. Terapkan skema:
   ```powershell
   npx wrangler d1 execute ragad-ai --remote --file ai-gateway/schema.sql
   ```
3. Deploy Worker (dari folder `ai-gateway/`):
   ```powershell
   npx wrangler deploy
   ```

## Tahap Berikutnya (Setelah KYC Sumopod Acc)
Tambahkan handler webhook top-up koin (memakai `kind = 'topup'` dan `ref_id = order_id` unik) untuk menjual paket **30 / 100 / 300 koin** via Sumopod QRIS, lalu set `topupReady: true`.
