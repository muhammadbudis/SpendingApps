// Local, user-confirmed review of records. No inferred missing transactions or bank access.
const TYPES = ['income', 'expense', 'transfer'];
const EXCLUDED = new Set(['Saldo Awal', 'Penyesuaian Saldo', 'Utang & Piutang']);
const CHECKS = ['cash', 'digital', 'transfer', 'drafts'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const DAILY_REVIEW_CHECKS = Object.freeze(CHECKS);
export const reviewKey = (date,shared=false) => 'dailyReviewV1:' + (shared?'shared:':'') + date;

function validDate(date) {
  if(typeof date !== 'string'||!DATE.test(date))return false;
  const d=new Date(date+'T12:00:00Z');
  return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===date;
}
export function reviewDays(today) {
  if(!validDate(today))return [];
  return Array.from({length:7},(_,i)=>{
    const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-i);return d.toISOString().slice(0,10);
  });
}

export function reviewSnapshot(items,date,{shared=false,privateWallets=[]}={}) {
  const wallets=new Set(privateWallets);
  const records=validDate(date)&&Array.isArray(items)?items.filter(t=>
    t&&t.date===date&&TYPES.includes(t.type)&&Number.isSafeInteger(t.amount)&&t.amount>=0&&
    (!shared||!(t.privacy==='private'||wallets.has(t.wallet)||wallets.has(t.toWallet)))):[];
  const sum={income:0,expense:0,transfer:0,other:0};
  for(const t of records) {
    if(EXCLUDED.has(t.category))sum.other++;
    else sum[t.type]+=t.amount;
  }
  const accurate=records.length<=5000&&Object.values(sum).every(Number.isSafeInteger);
  // Only persisted digest, not record fields, counts, categories, or financial amounts.
  // Sort by stable id so transaction sorting (or language) doesn't reopen the review.
  const rows=accurate?records.map(t=>[
    t.id,t.type,t.amount,t.category||'',t.subcategory||'',t.wallet||'',t.toWallet||'',t.time||'',t.note||'',
    [...(Array.isArray(t.tags)?t.tags:[])].sort(),t.privacy||'',t.createdAt||0
  ]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))):null;
  return {date,count:records.length,...sum,accurate,rows};
}
export async function reviewFingerprint(snapshot) {
  if(!snapshot.accurate||!snapshot.rows||!globalThis.crypto?.subtle)return null;
  const payload=new TextEncoder().encode(JSON.stringify([snapshot.date,snapshot.rows]));
  const bytes=await crypto.subtle.digest('SHA-256',payload);
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export const validFingerprint = x => typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
export function reviewStatus(marker,fingerprint) {
  if(!validFingerprint(fingerprint))return 'unavailable';
  if(!marker||marker.version!==1||!validFingerprint(marker.fingerprint))return 'open';
  return marker.fingerprint===fingerprint?'reviewed':'changed';
}
export const allChecked = values => Array.isArray(values)&&CHECKS.every(key=>values.includes(key));
export function dailyReviewCalendar(date,english=false,stamp=new Date()) {
  if(!validDate(date))throw new Error('Invalid date');
  const day=date.replaceAll('-',''),title=english?'Review Ragad records':'Tinjau catatan Ragad';
  return [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Ragad//Daily Review//ID','BEGIN:VEVENT',
    'UID:daily-review@ragad.local','DTSTAMP:'+stamp.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z',
    'DTSTART:'+day+'T200000','DTEND:'+day+'T201000','RRULE:FREQ=DAILY',
    'SUMMARY:'+title,'BEGIN:VALARM','TRIGGER:PT0S','ACTION:DISPLAY','DESCRIPTION:'+title,
    'END:VALARM','END:VEVENT','END:VCALENDAR',''
  ].join('\r\n');
}
