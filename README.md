# Catatan Belanja (PWA) v4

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

- **v3**: auto-hide amounts (on open, after leaving the app, after inactivity), budget alerts (home banner, warning on save, phone notifications), Financial Health Score, savings rate, date-range reports with CSV export, savings goals.

- **v4.1**: Debts & Receivables (Utang & Piutang) with due dates, instalment payments, paid-off status and optional wallet transactions.
- **v4**: simpler add form (one-tap category tiles, wallet and date chips), Assets page (adjust wallet balances to real values, other assets, debts, net worth), Google sign-in with Firebase cloud sync (see SETUP-GOOGLE.md), secondary menu grouped at the bottom of the sidebar.

Data is stored on the device (IndexedDB) and, after Google sign-in, in Firebase Firestore.

## Run locally
python3 -m http.server 8080, then open http://localhost:8080
