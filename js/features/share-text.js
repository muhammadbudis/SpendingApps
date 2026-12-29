import { parseQuickTransaction } from './quick-transaction.js';
// Conservative local preparation. Raw proof, URLs, secrets and account details
// never become transaction notes. Unknown or ambiguous proofs need manual entry.
export const secretText = raw => /\b(?:otp|pin|cvv|cvc|password|passcode|sandi|verification|verifikasi|kode\s+(?:akses|rahasia|keamanan|otentikasi|autentikasi)|one[- ]time)\b/i.test(String(raw || '').normalize('NFKC'));
const uncertain = /\b(?:gagal|failed|pending|tertunda|belum\s+berhasil|dibatalkan|cancelled|canceled|ditolak|declined|refund|reversal|saldo\s+awal|penyesuaian)\b/i;
const transfer = /\b(?:transfer|top[ -]?up|isi\s+saldo|pindah\s+dana|antar\s*rekening|withdrawal|tarik\s+tunai|tabungan|utang|piutang|zakat|sedekah|infak|infaq|savings)\b/i;
const sensitiveId = /\b(?:rekening|account\s+(?:no|number)|nomor\s+kartu|card\s+number|no\.?\s*rek|norek|reference|referensi|rrn|approval|token|saldo)\b/i;
const safeMerchant = s => /^[\p{L}][\p{L} &.'-]{1,59}$/u.test(s) && !secretText(s) && !sensitiveId.test(s);
const reject = code => ({ok:false,code});
export function parseSharedText(raw, language='id') {
  if(typeof raw!=='string'||raw.length>2000)return reject('format');
  const text=raw.normalize('NFKC').trim();
  if(!text||secretText(text))return reject('secret');
  if(/[\u202a-\u202e\u2066-\u2069\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(text)||/https?:|www\.|<|>|@/i.test(text)||uncertain.test(text)||transfer.test(text))return reject('manual');
  // A structured proof may include IDs/timestamps. Use one labeled amount,
  // explicit completed direction, and an optional clean merchant name only.
  if(/[\r\n]/.test(text)){
    const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    const amounts=lines.filter(s=>/^(?:nominal|jumlah(?:\s+bayar)?|total(?:\s+bayar)?|amount|payment\s+amount)\s*:/i.test(s));
    const currencyLines=lines.filter(s=>/\b(?:rp\.?|idr)\s*\d/i.test(s));
    const outgoing=/\b(?:pembayaran\s+berhasil|pembelian\s+berhasil|payment\s+successful|paid\s+successfully)\b/i.test(text);
    const incoming=/\b(?:pemasukan\s+diterima|uang\s+masuk|payment\s+received|income\s+received)\b/i.test(text);
    if(amounts.length!==1||outgoing===incoming||currencyLines.some(s=>s!==amounts[0]))return reject('manual');
    const amount=amounts[0].replace(/^[^:]+:\s*/,'').replace(/^idr\s*/i,'Rp ');
    if(!/^(?:Rp\.?\s*)?\d+(?:[.,]\d{3})*$/i.test(amount))return reject('manual');
    const merchant=lines.find(s=>/^(?:merchant|toko|pedagang)\s*:/i.test(s))?.replace(/^[^:]+:\s*/,'')||'';
    const label=safeMerchant(merchant)?merchant:(language==='en'?'Shared payment':'Pembayaran dibagikan');
    const parsed=parseQuickTransaction((incoming?'+ ':'')+label+' '+amount,language);
    return parsed.ok?{...parsed,note:label}:reject('manual');
  }
  if(sensitiveId.test(text)||/\b(?:code|kode|balance|status|failed|success|berhasil)\b/i.test(text)&&!/(?:pembayaran|pembelian|payment|paid|pemasukan)/i.test(text))return reject('manual');
  const incoming=/\b(?:pemasukan\s+diterima|uang\s+masuk|payment\s+received|income\s+received)\b/i.test(text);
  if(incoming&&/^[-+]/.test(text))return reject('manual');
  const parsed=parseQuickTransaction((incoming?'+ ':'')+text.replace(/\bIDR\s*/i,'Rp '),language);
  if(!parsed.ok||!safeMerchant(parsed.note)||/\d/.test(parsed.note))return reject('manual');
  return parsed;
}
export function sharedReceiptAllowed(text) {
  return typeof text==='string' && text.length<=30000 && !secretText(text) && !uncertain.test(text) && !transfer.test(text);
}
