# Catatan Belanja (PWA)

Spending tracker built from the Budggt Excel export. Plain HTML/CSS/JS, no build step, no dependencies.

## Run locally

```sh
cd spending-tracker-pwa
python3 -m http.server 8080
# open http://localhost:8080
```

A service worker needs `localhost` or HTTPS, so open it through a server, not as a file.
To install on a phone, host the folder on any static HTTPS host and use "Add to Home Screen" / "Install app".

## Features

- **Data tab**: import a Budggt `.xlsx` export (merge skips rows already stored; or replace all), export CSV, clear data.
- **Transaksi tab**: list grouped by day; filter by month or date range, type, category, sub category, wallet, note search. Tap a row to edit or delete. The `+` button adds one.
- **Ringkasan tab**: monthly income, expense, net, savings transfers; expense by category with sub category breakdown; 12 month trend; wallet balances.
- Works offline; all data stays in the browser (IndexedDB).
- Indonesian / English switch (ID | EN, top right); defaults to the device language and is remembered.

## Data model

Export columns `Tanggal, Tipe, Jumlah, Kategori, Sub Kategori, Dompet, Ke Dompet, Catatan` map to
`{ id, date, type: expense|income|transfer, amount, category, subcategory, wallet, toWallet, note, createdAt }`.

Summary rules: income excludes the `Saldo Awal` (opening balance) category; "Ditabung" is transfers with category `Tabungan`;
transfers never count as income or expense.

## Files

- `index.html`, `css/styles.css`
- `js/app.js` UI, `js/db.js` IndexedDB, `js/model.js` import mapping and calculations, `js/xlsx-reader.js` small built-in .xlsx reader
- `manifest.webmanifest`, `sw.js`, `icons/`
