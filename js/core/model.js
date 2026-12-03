// Data model and conversion from/to the Budggt Excel export.
//
// Export columns (sheet "Transactions"):
//   Tanggal | Tipe | Jumlah | Kategori | Sub Kategori | Dompet | Ke Dompet | Catatan
// Tipe is one of Pengeluaran (expense), Pemasukan (income), Transfer.
//
// Transaction record:
//   { id, date: 'YYYY-MM-DD', type: 'expense'|'income'|'transfer', amount: number,
//     category, subcategory, wallet, toWallet, note, createdAt }

import { csvSafe } from './sanitize.js';

export const TYPES = {
  expense: 'Pengeluaran',
  income: 'Pemasukan',
  transfer: 'Transfer',
};

const TYPE_FROM_LABEL = {
  pengeluaran: 'expense', expense: 'expense', keluar: 'expense',
  pemasukan: 'income', income: 'income', masuk: 'income',
  transfer: 'transfer', tabungan: 'transfer', saving: 'transfer', savings: 'transfer',
};

export const COLUMNS = ['Tanggal', 'Tipe', 'Jumlah', 'Kategori', 'Sub Kategori', 'Dompet', 'Ke Dompet', 'Catatan'];

const HEADER_ALIASES = {
  date: ['tanggal', 'date'],
  type: ['tipe', 'type', 'jenis'],
  amount: ['jumlah', 'amount', 'nominal'],
  category: ['kategori', 'category'],
  subcategory: ['sub kategori', 'subkategori', 'subcategory', 'sub category'],
  wallet: ['dompet', 'wallet', 'akun', 'account'],
  toWallet: ['ke dompet', 'to wallet', 'tujuan'],
  note: ['catatan', 'note', 'notes', 'keterangan'],
};

const clean = (v) => (v == null ? '' : String(v).trim());

export function newId() {
  return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

async function importedId(key, occurrence) {
  const input = new TextEncoder().encode(JSON.stringify([key, occurrence]));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
  return 'i' + [...digest.slice(0, 31)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function excelSerialToISO(n) {
  const ms = Math.round((n - 25569) * 86400000);
  return new Date(ms).toISOString().slice(0, 10);
}

export function normalizeDate(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return excelSerialToISO(v);
  const s = clean(v);
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/); // dd/mm/yyyy
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

function parseAmount(v) {
  if (typeof v === 'number') return v;
  const s = clean(v).replace(/[^\d,.-]/g, '');
  if (!s) return NaN;
  // Indonesian style "1.234.567,89" vs plain "1234567.89"
  const normalized = /,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/[.,](?=\d{3}(\D|$))/g, '');
  return Number(normalized);
}

/** Convert sheet rows (first row = header) into transactions. */
export async function rowsToTransactions(rows) {
  const headerIdx = rows.findIndex((r) => r.some((c) => HEADER_ALIASES.date.includes(clean(c).toLowerCase())));
  if (headerIdx < 0) throw new Error('Kolom "Tanggal" tidak ditemukan. Pastikan ini file export Budggt.');
  const header = rows[headerIdx].map((c) => clean(c).toLowerCase());
  const col = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) col[key] = header.findIndex((h) => aliases.includes(h));
  for (const req of ['date', 'type', 'amount']) {
    if (col[req] < 0) throw new Error(`Kolom wajib tidak ditemukan: ${req}`);
  }

  const items = [];
  const skipped = [];
  const now = Date.now();
  rows.slice(headerIdx + 1).forEach((r, i) => {
    if (!r || r.every((c) => c == null || c === '')) return;
    const get = (k) => (col[k] >= 0 ? r[col[k]] : null);
    const date = normalizeDate(get('date'));
    const type = TYPE_FROM_LABEL[clean(get('type')).toLowerCase()];
    const amount = Math.abs(parseAmount(get('amount')));
    if (!date || !type || !Number.isFinite(amount)) {
      skipped.push(headerIdx + i + 2);
      return;
    }
    items.push({
      id: '',
      date,
      type,
      amount,
      category: clean(get('category')),
      subcategory: clean(get('subcategory')),
      wallet: clean(get('wallet')),
      toWallet: type === 'transfer' ? clean(get('toWallet')) : '',
      note: clean(get('note')),
      createdAt: now + i,
    });
  });
  const occurrences = new Map();
  const identities = items.map((item) => {
    const key = contentKey(item);
    const occurrence = occurrences.get(key) || 0;
    occurrences.set(key, occurrence + 1);
    return { item, key, occurrence };
  });
  for (let i = 0; i < identities.length; i += 100) {
    await Promise.all(identities.slice(i, i + 100).map(async ({ item, key, occurrence }) => {
      item.id = await importedId(key, occurrence);
    }));
  }
  return { items, skipped };
}

/** Content key used to skip rows that are already stored when merging an import. */
export function contentKey(t) {
  return JSON.stringify([t.date, t.type, t.amount, t.category, t.subcategory, t.wallet, t.toWallet, t.note]);
}

/**
 * Returns the incoming items that are not yet in `existing`.
 * Duplicates are counted, so two identical rows on the same day are both kept
 * if the file has two and the store has none.
 */
export function newOnly(existing, incoming) {
  const have = new Map();
  for (const t of existing) { const k = contentKey(t); have.set(k, (have.get(k) || 0) + 1); }
  const out = [];
  for (const t of incoming) {
    const k = contentKey(t);
    const n = have.get(k) || 0;
    if (n > 0) have.set(k, n - 1); else out.push(t);
  }
  return out;
}

export function toCsv(items) {
  const esc = (v) => {
    const s = typeof v === 'number' ? String(v) : csvSafe(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [COLUMNS.join(',')];
  for (const t of items) {
    lines.push([t.date, TYPES[t.type], t.amount, t.category, t.subcategory, t.wallet, t.toWallet, t.note].map(esc).join(','));
  }
  return '﻿' + lines.join('\r\n');
}

/** Balance per wallet: income adds, expense subtracts, transfer moves money. */
export function walletBalances(items) {
  const bal = new Map();
  const add = (w, v) => { if (w) bal.set(w, (bal.get(w) || 0) + v); };
  for (const t of items) {
    if (t.type === 'income') add(t.wallet, t.amount);
    else if (t.type === 'expense') add(t.wallet, -t.amount);
    else { add(t.wallet, -t.amount); add(t.toWallet, t.amount); }
  }
  return [...bal.entries()].sort((a, b) => b[1] - a[1]);
}
