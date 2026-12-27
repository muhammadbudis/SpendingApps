# Scan struk

Foto struk → form transaksi yang sudah terisi (jumlah, tanggal, jam, dompet, kategori anggaran, catatan, tag `struk`).
Pengguna tinggal cek lalu simpan. Saldo dompet yang dipilih (bank / cash / e-wallet) otomatis berkurang karena saldo dihitung dari transaksi.

```
scan.js       openScanSheet(): pilih foto (kamera / galeri) → read() → toPreset() → openTxSheet(null, preset)
image.js      prepareImage(file): putar sesuai EXIF, perkecil, abu-abu + kontras untuk OCR, JPEG kecil untuk AI
ocr.js        readText(canvas, progress): Tesseract.js 6 (ind + eng), dimuat dari jsDelivr hanya saat scan
parse.js      parseReceipt(text, { today }): fungsi murni, tanpa DOM, bisa dites di Node
classify.js   guessCategory(parsed, 'YYYY-MM') dan guessWallet(payment)
ai.js         stub untuk migrasi ke pemindaian AI berbasis koin di server (tanpa API key browser)
settings.js   Bagian "Scan struk" di Pengaturan
```

## Cara menebak

- **Total**: baris GRAND TOTAL / TOTAL BAYAR / TOTAL / JUMLAH; kalau tidak terbaca, TUNAI − KEMBALI; terakhir angka terbesar (ditandai "total perkiraan").
- **Kategori**: (1) riwayat: toko yang sama dulu dicatat di sub apa, (2) kata kunci toko & item (`SHOP_HINTS`, `ITEM_HINTS`)
  dicocokkan ke sub lewat tema ikon `CAT_ICONS` di `core/format.js`, (3) sub yang punya anggaran bulan itu menang kalau seri.
- **Dompet**: nama bank / e-wallet di struk (BSI, BCA, GoPay…) dicocokkan ke nama dompet; TUNAI → dompet Cash;
  DEBIT / QRIS → dompet bank yang paling sering dipakai.

## Offline

`sw.js` menyimpan file Tesseract (versi terkunci) di cache `receipt-ocr-v1`, dan data bahasanya disimpan Tesseract di IndexedDB,
jadi setelah scan pertama (butuh internet, ±6 MB) scan berikutnya bisa tanpa internet.

## Mode Claude (opsional)

Pemindaian struk bawaan berjalan langsung di perangkat (gratis & offline, tanpa kode API).
Mode AI cloud berbasis koin Ragad akan tersedia melalui `ragad-ai-gateway` pada tahap berikutnya.
(bukan di `settings`, jadi tidak ikut backup / sinkronisasi). Model `claude-opus-5-5`, effort `low`, output JSON terstruktur,
dengan fallback server (`fallbacks: "default"`). Claude memilih satu baris anggaran dari daftar sub kategori pengguna.
Kalau gagal (tanpa internet, kunci salah), otomatis kembali ke OCR di perangkat.
