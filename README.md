# Catatan Belanja (PWA) v2

Spending tracker built from the Budggt Excel export. Plain HTML/CSS/JS, no build step. Roboto font is bundled, so it works fully offline.
Live: https://muhammadbudis.github.io/SpendingApps/

## Features
- **Beranda / Home**: total balance, this month's income and expense, wallet balances, insight vs last month, recent transactions, spending donut, budget progress.
- **Transaksi**: search, month chips, filter sheet (type, category, subcategory, wallet, date range), grouped by day. Tap to edit, delete or duplicate.
- **Tambah (+)**: quick add with big amount field and one-tap chips for wallet, category and subcategory.
- **Laporan / Reports**: income, expense, net, savings with change vs last month; spending breakdown donut; daily spending; 12-month trend; per-category and subcategory bars; largest expenses.
- **Anggaran / Budgets**: monthly limits per category or subcategory, with a "use 3-month average" suggestion and over-budget warnings.
- **Dompet / Wallets**: balances per wallet, add a wallet with an opening balance.
- **Impor & Ekspor**: import Budggt .xlsx (merge or replace), export CSV, full JSON backup and restore.
- **Pengaturan**: Indonesian / English, light / dark / auto theme, hide amounts.

All data stays on the device (IndexedDB).

## Run locally
python3 -m http.server 8080, then open http://localhost:8080
