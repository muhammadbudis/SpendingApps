// Explicit, local-only statement template. Never infer transaction direction, currency, wallet or transfers.
import { newOnly, rowsToTransactions } from '../core/model.js';
import { LIMITS, calendarDate, str } from '../core/sanitize.js';

export const BANK_TEMPLATE = 'Tanggal,Debit,Kredit,Catatan,Kategori\r\n';
const unsupportedCategories = new Set(['saldo awal','opening balance','penyesuaian saldo','balance adjustment','utang & piutang','debt & receivables','transfer','tabungan','savings']);
const canonical = Object.freeze({
  tanggal:'date', date:'date', debit:'debit', kredit:'credit', credit:'credit',
  catatan:'note', note:'note', keterangan:'note', description:'note',
  kategori:'category', category:'category',
});

function strictRows(raw) {
  let text = String(raw ?? '').replace(/^\uFEFF/, '');
  const directive = text.match(/^sep=([,;|])(?:\r\n|\n|\r|$)/i);
  if (directive) text = text.slice(directive[0].length);
  const first = text.split(/\r\n|\n|\r/).find(line => line.trim()) || '';
  const delimiter = directive?.[1] || (first.includes(';') ? ';' : ',');
  const rows = [];
  let row = [], cell = '', quoted = false, closed = false;
  const field = () => { row.push(cell.trim()); cell = ''; closed = false; };
  const finish = () => {
    field();
    if (row.some(v => v !== '')) rows.push(row);
    if (rows.length > LIMITS.items + 1) throw Error('bank-limit');
    row = [];
  };
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){
      if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}
      else if(c==='"'){quoted=false;closed=true;}
      else cell+=c;
      continue;
    }
    if(c===delimiter){field();continue;}
    if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;finish();continue;}
    if(closed){if(!/\s/.test(c))throw Error('bank-format');continue;}
    if(c==='"'){if(cell.trim())throw Error('bank-format');cell='';quoted=true;continue;}
    cell+=c;
  }
  if(quoted)throw Error('bank-format');
  finish(); return rows;
}

function statementDate(v) {
  const iso = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dmy = String(v).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const date = iso ? v : dmy ? [dmy[3],dmy[2],dmy[1]].join('-') : '';
  return calendarDate(date) ? date : '';
}

function plainRupiah(v) {
  if(!/^[0-9]+$/.test(v))return NaN;
  const value=Number(v);
  return Number.isSafeInteger(value)&&value>0&&value<=LIMITS.amount ? value : NaN;
}

export async function parseStatementCsv(raw, walletName) {
  const wallet = String(walletName ?? '').trim();
  if (!wallet || str(wallet) !== wallet) throw Error('bank-wallet');
  const rows = strictRows(raw);
  if (!rows.length) throw Error('bank-header');
  const fields = rows[0].map(h => Object.hasOwn(canonical,h.toLowerCase()) ? canonical[h.toLowerCase()] : '');
  if (fields.some(h => !h) || new Set(fields).size !== fields.length ||
      !['date','debit','credit'].every(required => fields.includes(required))) throw Error('bank-header');

  const standard = [['Tanggal','Tipe','Jumlah','Kategori','Dompet','Catatan']];
  const skipped = [];
  rows.slice(1).forEach((r,i)=>{
    const get = f => r[fields.indexOf(f)] ?? '';
    const date = statementDate(get('date')), debit = get('debit'), credit = get('credit');
    const note = get('note'), category = get('category');
    // Exactly one populated column. No sign, decimals, separator or assumed locale.
    const amt = plainRupiah(debit || credit);
    if(r.length!==fields.length || !date || !!debit===!!credit || !Number.isFinite(amt) ||
        str(note,500)!==note || str(category)!==category || unsupportedCategories.has(category.toLowerCase())){
      skipped.push(i+2);return;
    }
    standard.push([date,debit?'Pengeluaran':'Pemasukan',amt,category,wallet,note]);
  });
  if(standard.length===1)return {items:[],skipped};
  const result=await rowsToTransactions(standard);
  // Canonical rows were strictly validated; a conversion failure must not silently drop entries.
  if(result.skipped.length || result.items.length!==standard.length-1)throw Error('bank-format');
  return {items:result.items,skipped};
}

// Match IDs first, then count the remaining exact content duplicates. This also recognizes a prior
// import whose imported-ID row was edited, without collapsing two identical legitimate occurrences.
export function unseenImportedItems(existing, incoming) {
  const oldIds = new Set(existing.map(x=>x.id));
  const matchedIds = new Set(incoming.filter(x=>oldIds.has(x.id)).map(x=>x.id));
  return newOnly(existing.filter(x=>!matchedIds.has(x.id)),incoming.filter(x=>!matchedIds.has(x.id)));
}

