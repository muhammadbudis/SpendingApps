// Indonesian / English UI text. Indonesian is the source text; EN maps it to English.
// Static text in index.html is translated by walking the page; dynamic text uses t().

const EN = {
  // shell
  'Catatan Belanja': 'Spending Tracker',
  'Transaksi': 'Transactions',
  'Ringkasan': 'Summary',
  'Data': 'Data',
  'Pasang aplikasi': 'Install app',
  'Navigasi': 'Navigation',
  'Tambah transaksi': 'Add transaction',
  'Bahasa': 'Language',
  // filters
  'Periode': 'Period',
  'Filter lain': 'More filters',
  'Dari': 'From',
  'Sampai': 'To',
  'Tipe': 'Type',
  'Semua': 'All',
  'Pengeluaran': 'Expense',
  'Pemasukan': 'Income',
  'Transfer': 'Transfer',
  'Kategori': 'Category',
  'Sub kategori': 'Subcategory',
  'Dompet': 'Wallet',
  'Ke dompet': 'To wallet',
  'Cari catatan': 'Search notes',
  'mis. Galon': 'e.g. Galon',
  'Reset filter': 'Reset filters',
  'Tampilkan lebih banyak': 'Show more',
  'Belum ada transaksi.': 'No transactions yet.',
  'Impor file export Excel di tab': 'Import an Excel export in the',
  'atau tekan': 'tab, or press',
  'untuk mencatat.': 'to add one.',
  'Semua waktu': 'All time',
  'Rentang tanggal…': 'Date range…',
  'Semua kategori': 'All categories',
  'Semua sub kategori': 'All subcategories',
  'Semua dompet': 'All wallets',
  '{n} transaksi': '{n} transactions',
  'Keluar': 'Out',
  'Masuk': 'In',
  'Tidak ada transaksi yang cocok dengan filter.': 'No transactions match these filters.',
  // summary
  'Bulan sebelumnya': 'Previous month',
  'Bulan berikutnya': 'Next month',
  'Bulan': 'Month',
  'Selisih': 'Net',
  'Ditabung': 'Saved',
  'Pengeluaran per kategori': 'Spending by category',
  '12 bulan terakhir': 'Last 12 months',
  'Saldo dompet': 'Wallet balances',
  '(semua transaksi)': '(all transactions)',
  'Tanpa kategori': 'Uncategorized',
  'Tidak ada pengeluaran bulan ini.': 'No spending this month.',
  'Belum ada data.': 'No data yet.',
  '{m}: masuk {inc}, keluar {exp}': '{m}: in {inc}, out {exp}',
  // data
  'Impor dari Excel': 'Import from Excel',
  'Pilih file export Budggt (.xlsx). Kolom yang dibaca: Tanggal, Tipe, Jumlah, Kategori, Sub Kategori, Dompet, Ke Dompet, Catatan.':
    'Choose a Budggt export file (.xlsx). Columns read: Tanggal, Tipe, Jumlah, Kategori, Sub Kategori, Dompet, Ke Dompet, Catatan (or their English names).',
  'Cara impor': 'Import mode',
  'Gabungkan (lewati yang sudah ada)': 'Merge (skip rows already stored)',
  'Ganti semua data': 'Replace all data',
  'Impor': 'Import',
  'Ekspor': 'Export',
  'Unduh semua transaksi sebagai CSV dengan kolom yang sama seperti export Excel.':
    'Download all transactions as CSV, with the same columns as the Excel export.',
  'Unduh CSV': 'Download CSV',
  'Penyimpanan': 'Storage',
  'Hapus semua data': 'Delete all data',
  'Membaca file…': 'Reading file…',
  'Berhasil: {n} transaksi ditambahkan dari sheet "{s}"': 'Done: {n} transactions added from sheet "{s}"',
  ', {n} sudah ada dan dilewati': ', {n} already stored and skipped',
  ', {n} baris tidak valid (baris {rows})': ', {n} invalid rows (rows {rows})',
  'Gagal impor: ': 'Import failed: ',
  'Ganti {n} transaksi yang ada dengan isi file ini?': 'Replace the {n} stored transactions with this file?',
  'Hapus semua transaksi dari browser ini? Tindakan ini tidak bisa dibatalkan.':
    'Delete all transactions from this browser? This cannot be undone.',
  'Semua data dihapus': 'All data deleted',
  '{n} transaksi tersimpan di browser ini, dari {a} sampai {b}.': '{n} transactions stored in this browser, from {a} to {b}.',
  'Belum ada data tersimpan.': 'No data stored yet.',
  // form
  'Ubah transaksi': 'Edit transaction',
  'Jumlah (Rp)': 'Amount (Rp)',
  'Tanggal': 'Date',
  'Catatan': 'Note',
  'Hapus': 'Delete',
  'Batal': 'Cancel',
  'Simpan': 'Save',
  'Jumlah harus lebih dari 0.': 'Amount must be more than 0.',
  'Dompet asal dan tujuan tidak boleh sama.': 'From and to wallets must be different.',
  'Transaksi diperbarui': 'Transaction updated',
  'Transaksi disimpan': 'Transaction saved',
  'Transaksi dihapus': 'Transaction deleted',
  'Hapus transaksi ini?': 'Delete this transaction?',
  // import errors (model.js / xlsx-reader.js)
  'Bukan file .xlsx yang valid (zip tidak terbaca).': 'Not a valid .xlsx file (could not read the zip).',
  'Workbook tidak punya sheet.': 'The workbook has no sheets.',
  'Kolom "Tanggal" tidak ditemukan. Pastikan ini file export Budggt.': 'No "Tanggal"/"Date" column found. Make sure this is a Budggt export.',
  'Tidak ada transaksi yang terbaca dari file ini.': 'No transactions could be read from this file.',
};

const KEY = 'lang';
function initial() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'id' || saved === 'en') return saved;
  } catch {}
  return (navigator.language || 'id').toLowerCase().startsWith('id') ? 'id' : 'en';
}

export let lang = initial();
export const locale = () => (lang === 'en' ? 'en-GB' : 'id-ID');

export function t(src, vars) {
  let s = lang === 'en' ? EN[src] ?? src : src;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}

export function setLang(l) {
  lang = l;
  try { localStorage.setItem(KEY, l); } catch {}
  applyStatic();
}

// Original Indonesian text of each static text node / attribute.
const originals = new WeakMap();
const ATTRS = ['placeholder', 'aria-label', 'title'];

/** Translate static page text. Elements marked data-dyn are rendered by app.js and skipped. */
export function applyStatic(root = document.body) {
  document.documentElement.lang = lang;
  document.title = t('Catatan Belanja');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.parentElement.closest('[data-dyn], script, style')) continue;
    if (!originals.has(n)) {
      const src = n.nodeValue.trim();
      if (!src || !(src in EN)) continue;
      originals.set(n, { src, raw: n.nodeValue });
    }
    const { src, raw } = originals.get(n);
    n.nodeValue = raw.replace(src, t(src));
  }
  for (const el of root.querySelectorAll(ATTRS.map((a) => `[${a}]`).join(','))) {
    if (el.closest('[data-dyn]')) continue;
    let o = originals.get(el);
    if (!o) {
      o = {};
      for (const a of ATTRS) if (el.hasAttribute(a) && el.getAttribute(a) in EN) o[a] = el.getAttribute(a);
      originals.set(el, o);
    }
    for (const [a, src] of Object.entries(o)) el.setAttribute(a, t(src));
  }
}
