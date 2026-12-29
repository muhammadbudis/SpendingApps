import { LIMITS } from '../core/sanitize.js';

// A deliberately small local parser for one whole-rupiah income or expense.
// It never saves a transaction, guesses quantities, or uses network services.
const unitValues = { rb: 1000, ribu: 1000, k: 1000, thousand: 1000, jt: 1000000, juta: 1000000, million: 1000000 };
const systemCategories = new Set(['Penyesuaian Saldo', 'Utang & Piutang', 'Saldo Awal']);
const normalize = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const containsPhrase = (text, fragment) => !!fragment && (' ' + text + ' ').includes(' ' + fragment + ' ');
const invalid = code => ({ ok: false, code });

export function parseQuickTransaction(raw, language = 'id') {
  if (typeof raw !== 'string' || raw.length > 500 || /[\r\n\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(raw)) return invalid('format');
  let input = raw.normalize('NFKC').trim();
  if (input.length > 500) return invalid('format');
  const sign = input.match(/^([+-])\s*/)?.[1] || '';
  if (sign) input = input.slice(1).trim();
  if (/[+$\u20ac\u00a3\u00a5]/u.test(input) || /\b(?:usd|sgd|eur|dollar|dolar)\b/i.test(input)) return invalid('format');
  const numbers = [...input.matchAll(/\d+(?:[.,]\d+)*/g)];
  if (numbers.length !== 1) return invalid(numbers.length ? 'multiple' : 'amount');
  const [digits] = numbers[0];
  let left = input.slice(0, numbers[0].index);
  let right = input.slice(numbers[0].index + digits.length);
  const currency = left.match(/(?:^|\s|\()rp\.?\s*$/i);
  if (currency) left = left.slice(0, currency.index + (currency[0].startsWith(' ') ? 1 : 0));
  else if (left && !/[\s:()]$/.test(left)) return invalid('format');
  if (/[-*/=]\s*$/.test(left) || /^[.,/=%\-*]/.test(right)) return invalid('format');
  const unit = right.match(/^\s*(ribu|juta|rb|jt|k|thousand|million)\b/i);
  if (unit) right = right.slice(unit[0].length);
  else if (right && (!/^\s|^[):]$/.test(right) || /^\s+(?:rb\w+|jt\w+|rbu|jta)\b/i.test(right))) return invalid('format');
  right = right.replace(/^\s+rupiah\b/i, '');
  if (/^\s*[-+*/=%]/.test(right)) return invalid('format');
  // Explicit units support short decimals; a three-place separator with a suffix is ambiguous.
  // Plain amounts must be whole IDR: 50000, 50.000, or 50,000 in English.
  let exact;
  if (unit) {
    if (!/^\d+(?:[.,]\d{1,2})?$/.test(digits)) return invalid('format');
    const [whole, fraction = ''] = digits.split(/[.,]/);
    const scale = 10n ** BigInt(fraction.length);
    const total = BigInt(whole + fraction) * BigInt(unitValues[unit[1].toLowerCase()]);
    if (total % scale) return invalid('format');
    exact = total / scale;
  } else {
    const grouped = /^\d{1,3}(?:\.\d{3})+$/.test(digits) || (language === 'en' && /^\d{1,3}(?:,\d{3})+$/.test(digits));
    if (!/^\d+$/.test(digits) && !grouped) return invalid('format');
    exact = BigInt(digits.replace(/[.,]/g, ''));
  }
  if (exact <= 0n || exact > BigInt(LIMITS.amount)) return invalid('range');
  const note = (left + ' ' + right).replace(/\s+/g, ' ').replace(/^[\s:(),]+|[\s:(),]+$/g, '').trim();
  if (!/\p{L}/u.test(note)) return invalid('note');
  const plain = normalize(note);
  // Transfer, balance changes and other dates need the full form, never a guess.
  if (/^(?:transfer|top up|topup|pindah(?:kan)?|nabung|menabung|tabung(?:an)?|saving|saldo awal|penyesuaian saldo|utang|piutang|bayar utang|lunasi utang|pelunasan utang|zakat|infak|infaq|sedekah|sadaqah)\b/.test(plain)
      || /\b(?:kemarin|besok|lusa|yesterday|tomorrow|minggu lalu|last week)\b/.test(plain)) return invalid('fullForm');
  const income = sign === '+' || (!sign && /^(?:gaji|salary|pemasukan|penghasilan|pendapatan|income|upah|bonus|terima|received)\b/.test(plain));
  return { ok: true, mode: income ? 'income' : 'expense', amount: Number(exact), note };
}

// A category hint is accepted only when a visible, same-type pair is unambiguous.
// Historical hints use exact note matches and never private entries or system categories.
const aliasSets = [
  ['makan minum', 'makanan', 'makan', 'minum', 'kuliner', 'sarapan', 'kopi', 'nasi', 'jajan', 'food', 'coffee', 'lunch', 'dinner', 'breakfast'],
  ['transportasi', 'transport', 'bensin', 'bbm', 'ojek', 'tol', 'parkir', 'fuel', 'parking'],
  ['belanja harian', 'belanja dapur', 'sembako', 'sayur', 'pasar', 'groceries'],
  ['listrik', 'pln', 'token listrik', 'electricity'],
  ['kesehatan', 'obat', 'dokter', 'medical', 'health'],
  ['gaji', 'upah', 'salary', 'wages'],
  ['bonus', 'thr'],
  ['internet', 'wifi', 'kuota', 'pulsa'],
];
const uniqueValue = values => {
  const keys = [...new Set(values)];
  return keys.length === 1 ? keys[0] : '';
};

export function suggestQuickTransaction(parsed, { cats = [], items = [], wallets = [], privateWallets = [] } = {}) {
  if (!parsed?.ok) return null;
  const text = normalize(parsed.note);
  const groups = cats.filter(g => g.type === parsed.mode && !g.hidden && !systemCategories.has(g.name));
  const pairs = groups.flatMap(g => [
    { category: g.name, subcategory: '', label: normalize(g.name) },
    ...(g.subs || []).filter(s => !s.hidden).map(s => ({ category: g.name, subcategory: s.name, label: normalize(s.name) })),
  ]);
  const key = p => JSON.stringify([p.category, p.subcategory || '']);
  const valid = new Map(pairs.map(p => [key(p), p]));
  const history = items.filter(t => t.type === parsed.mode && t.privacy !== 'private' && !systemCategories.has(t.category) && normalize(t.note) === text);
  let category = null;
  if (history.length) {
    const match = uniqueValue(history.map(key));
    if (match) category = valid.get(match) || null;
  } else {
    // Prefer a direct subcategory phrase, then a direct category, then a single domain synonym.
    const directSubs = pairs.filter(p => p.subcategory && containsPhrase(text, p.label));
    const directGroups = pairs.filter(p => !p.subcategory && containsPhrase(text, p.label));
    const direct = directSubs.length ? directSubs : directGroups;
    if (direct.length === 1) category = direct[0];
    else if (!direct.length) {
      const domains = aliasSets.filter(set => set.some(word => containsPhrase(text, word)));
      if (domains.length === 1) {
        const aliasMatches = pairs.filter(p => domains[0].some(word => containsPhrase(p.label, word)));
        if (aliasMatches.length === 1) category = aliasMatches[0];
      }
    }
    if (!category && !direct.length && parsed.mode === 'income' && groups.length === 1) {
      category = pairs.find(p => !p.subcategory && p.category === groups[0].name) || null;
    }
  }
  const available = [...new Set(wallets.filter(name => typeof name === 'string' && name && !privateWallets.includes(name)))];
  const knownWallet = history.length ? uniqueValue(history.map(t => t.wallet)) : '';
  const wallet = (knownWallet && available.includes(knownWallet)) ? knownWallet
    : available.length === 1 && wallets.length === 1 ? available[0] : '';
  return { mode: parsed.mode, amount: parsed.amount, note: parsed.note, category: category?.category || '', subcategory: category?.subcategory || '', wallet };
}


// Explicit separators only; commas inside a number remain part of that amount.
// A trailing wallet instruction must match exactly one available wallet.
export function parseQuickBatch(raw, language='id', wallets=[]) {
  if(typeof raw!=='string'||raw.length>500||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(raw))return invalid('format');
  let text=raw.trim(),wallet='';
  const suffix=text.match(/\s+(?:pakai|using)\s+(.+)$/i);
  if(suffix){
    const matches=[...new Set(wallets)].filter(w=>normalize(w)===normalize(suffix[1]));
    if(matches.length!==1)return invalid('wallet');
    wallet=matches[0];text=text.slice(0,suffix.index);
  }
  const parts=text.split(/;\s*|,\s+(?=[+\-\p{L}])/u);
  if(parts.length>5||parts.some(p=>!p.trim()))return invalid('batch');
  const drafts=[];
  for(const part of parts){
    const parsed=parseQuickTransaction(part,language);
    if(!parsed.ok)return parsed;
    if(/\b(?:pakai|using)\b/i.test(parsed.note)||parts.length>1&&/\b(?:dan|and)\b/i.test(parsed.note))return invalid('format');
    drafts.push({...parsed,wallet});
  }
  return {ok:true,drafts};
}
