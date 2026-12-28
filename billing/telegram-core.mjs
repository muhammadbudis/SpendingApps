import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { parseQuickTransaction } from '../js/features/quick-transaction.js';
import { LIMITS, calendarDate, str } from '../js/core/sanitize.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const PAIR_TTL = 5 * MINUTE;
const DRAFT_TTL = 7 * DAY;
const MAX_DAILY = 25;
const uidOk = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const chatOk = v => Number.isSafeInteger(v) && v > 0;
const updateOk = v => Number.isSafeInteger(v) && v >= 0;
const tokenOk = v => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v);
const draftOk = v => typeof v === 'string' && /^tg_[a-f0-9-]{36}$/.test(v);
const hash = value => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const fail = (status, code) => ({ status, error: code });
const ttl = time => ({ deleteAfter: new Date(time) });
const paths = {
  account: uid => 'ragadTelegramAccounts/' + uid,
  pair: key => 'ragadTelegramPairings/' + key,
  chat: id => 'ragadTelegramChats/' + id,
  event: id => 'ragadTelegramUpdates/' + id,
  draftBase: uid => 'ragadTelegramDrafts/' + uid + '/ragadTelegramPending',
  draft: (uid,id) => 'ragadTelegramDrafts/' + uid + '/ragadTelegramPending/' + id,
  ledger: (uid,id) => 'users/' + uid + '/transactions/' + id,
};
const mask = id => '••••' + String(id).slice(-4);
const reply = (chat, text) => ({ method:'sendMessage', chat_id:chat, text, protect_content:true });
const GENERIC = 'Buka Pengaturan Telegram di Ragad untuk menyambungkan akun. Kode tidak boleh dibagikan.';
const pairHelp = 'Kode tidak valid atau kedaluwarsa. Buat kode baru dari Ragad.';
const parseHelp = 'Catat satu transaksi rupiah, misalnya belanja 50rb atau + gaji 5jt. Transfer, utang, dan zakat gunakan formulir Ragad.';
const FORBIDDEN_CATEGORY = new Set(['Penyesuaian Saldo','Utang & Piutang','Saldo Awal','Berbagi']);

export function compareSecret(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string' || !expected || actual.length > 256) return false;
  const a = Buffer.from(hash(actual), 'hex'), b = Buffer.from(hash(expected), 'hex');
  return timingSafeEqual(a,b);
}
export function validWebhookSecret(value) { return typeof value === 'string' && /^[A-Za-z0-9_-]{32,256}$/.test(value); }
export function validBotUsername(value) { return typeof value === 'string' && /^[A-Za-z0-9_]{5,32}$/.test(value) && /bot$/i.test(value); }

function safeText(value, max, required = false) {
  return typeof value === 'string' && value === str(value,max) && (!required || value.length > 0);
}
function reviewData(raw, now) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { type, amount, date, category, subcategory = '', wallet, note } = raw;
  if (!['expense','income'].includes(type) || !Number.isSafeInteger(amount) || amount < 1 || amount > LIMITS.amount ||
      !calendarDate(date) || date < '1900-01-01' || date > new Date(now + DAY).toISOString().slice(0,10) ||
      !safeText(category,LIMITS.text,true) || FORBIDDEN_CATEGORY.has(category) ||
      !safeText(subcategory,LIMITS.text) || !safeText(wallet,LIMITS.text,true) || !safeText(note,500,true)) return null;
  return { type, amount, date, category, subcategory, wallet, note };
}
function privateTextUpdate(update, now) {
  const m = update?.message;
  if (!updateOk(update?.update_id) || !m || typeof m.text !== 'string' || m.text.length > 512 ||
      m.chat?.type !== 'private' || !chatOk(m.chat.id) || m.from?.id !== m.chat.id || m.from?.is_bot !== false ||
      m.sender_chat || m.forward_origin || m.forward_date || m.is_automatic_forward || m.via_bot ||
      !Number.isSafeInteger(m.date) || m.date * 1000 < now - DAY || m.date * 1000 > now + MINUTE) return null;
  return { updateId:update.update_id, chat:m.chat.id, text:m.text.trim(), sentAt:m.date*1000 };
}

// Storage interface: run(fn) performs one serializable transaction with get/set/create/delete,
// drafts(uid, linkId) reads only that owner's drafts, and eraseDrafts handles revoked link data.
export function createTelegramService({ store, botUsername, clock = Date.now } = {}) {
  if (!store || !validBotUsername(botUsername)) throw new Error('telegram_configuration_invalid');
  const now = () => clock();
  const activePair = (a,p,t) => !!a && a.pendingHash && p && p.expiresAt > t && !a.linkId && p.uid === a.uid;
  const linked = (a,c,chat) => !!a?.linkId && a.chatId === chat && c?.uid === a.uid && c.linkId === a.linkId;
  const viewedDrafts = async (uid,a,t) => !a?.linkId ? [] :
    (await store.drafts(uid,a.linkId))
      .filter(d=>d.status==='pending' && d.expiresAt > t && d.linkId === a.linkId)
      .sort((a,b)=>b.createdAt-a.createdAt).slice(0,50)
      .map(({id,type,amount,note,createdAt,expiresAt})=>({id,type,amount,note,createdAt,expiresAt}));

  async function status(uid) {
    if (!uidOk(uid)) return fail(401,'unauthorized');
    const t=now();
    const res=await store.run(async tx=>{
      const a=await tx.get(paths.account(uid));
      const p=a?.pendingHash ? await tx.get(paths.pair(a.pendingHash)) : null;
      return { a, p:activePair(a,p,t)?p:null };
    });
    return { bot:botUsername, linked:!!res.a?.linkId, chatHint:res.a?.linkId?mask(res.a.chatId):null,
      pending:res.p?{expiresAt:res.p.expiresAt, claimed:!!res.p.candidate, chatHint:res.p.candidate?mask(res.p.candidate.chat):null}:null,
      drafts:await viewedDrafts(uid,res.a,t) };
  }

  async function begin(uid) {
    if (!uidOk(uid)) return fail(401,'unauthorized');
    const t=now(), code=token(), key=hash(code);
    const res=await store.run(async tx=>{
      const a=(await tx.get(paths.account(uid))) || {uid};
      if (a.linkId) return fail(409,'already_linked');
      const hour=Math.floor(t/(60*MINUTE)), count=a.pairHour===hour?(a.pairCount||0):0;
      if (count>=5) return fail(429,'rate_limited');
      if (a.pendingHash) tx.delete(paths.pair(a.pendingHash));
      tx.create(paths.pair(key),{uid,expiresAt:t+PAIR_TTL,...ttl(t+PAIR_TTL)});
      tx.set(paths.account(uid),{...a,uid,pendingHash:key,pairHour:hour,pairCount:count+1});
      return { code, expiresAt:t+PAIR_TTL, bot:botUsername };
    });
    return res;
  }

  async function confirm(uid, answer) {
    if (!uidOk(uid)) return fail(401,'unauthorized');
    if (typeof answer!=='string'||!/^[A-Fa-f0-9]{8}$/.test(answer)) return fail(400,'invalid_confirmation');
    const t=now(), linkId=randomUUID();
    return store.run(async tx=>{
      const a=await tx.get(paths.account(uid));
      const p=a?.pendingHash?await tx.get(paths.pair(a.pendingHash)):null;
      if (!activePair(a,p,t)||!p.candidate) return fail(409,'pairing_expired');
      const c=await tx.get(paths.chat(p.candidate.chat));
      if (c) return fail(409,'chat_unavailable');
      if ((p.candidate.attempts||0)>=5) return fail(429,'confirmation_locked');
      if (!compareSecret(hash(answer.toUpperCase()),p.candidate.answerHash)) {
        tx.set(paths.pair(a.pendingHash),{...p,candidate:{...p.candidate,attempts:(p.candidate.attempts||0)+1}});
        return fail(400,'invalid_confirmation');
      }
      tx.create(paths.chat(p.candidate.chat),{uid,linkId});
      tx.set(paths.account(uid),{uid,linkId,chatId:p.candidate.chat,pairHour:a.pairHour,pairCount:a.pairCount,linkedAt:t});
      tx.delete(paths.pair(a.pendingHash));
      return { linked:true, chatHint:mask(p.candidate.chat) };
    });
  }

  async function disconnect(uid) {
    if (!uidOk(uid)) return fail(401,'unauthorized');
    const res=await store.run(async tx=>{
      const a=await tx.get(paths.account(uid));
      const c=a?.chatId?await tx.get(paths.chat(a.chatId)):null;
      if (!a) return { linked:false };
      if (linked(a,c,a.chatId)) tx.delete(paths.chat(a.chatId));
      if (a.pendingHash) tx.delete(paths.pair(a.pendingHash));
      tx.set(paths.account(uid),{uid,pairHour:a.pairHour||0,pairCount:a.pairCount||0});
      return { linked:false, oldLink:a.linkId };
    });
    if (res.oldLink) await store.eraseDrafts(uid,res.oldLink);
    return { linked:false };
  }

  async function webhook(update) {
    const t=now(), m=privateTextUpdate(update,t);
    if (!m) return {};
    const event=paths.event(m.updateId), mark={...ttl(t+DRAFT_TTL)};
    const codeMatch=m.text.match(/^\/start\s+([A-Za-z0-9_-]{43})$/);
    if (codeMatch && tokenOk(codeMatch[1])) {
      const pairKey=hash(codeMatch[1]), verification=randomBytes(4).toString('hex').toUpperCase();
      return await store.run(async tx=>{
        if(await tx.get(event))return {};
        const p=await tx.get(paths.pair(pairKey));
        const a=p&&uidOk(p.uid)?await tx.get(paths.account(p.uid)):null;
        const c=await tx.get(paths.chat(m.chat));
        if (!activePair(a,p,t)||a.pendingHash!==pairKey||c||
          (p.candidate&&(p.candidate.chat!==m.chat||(p.candidate.attempts||0)>=5))) return reply(m.chat,pairHelp);
        tx.set(paths.pair(pairKey),{...p,candidate:{chat:m.chat,answerHash:hash(verification),attempts:p.candidate?.attempts||0}});
        tx.create(event,mark);
        return reply(m.chat,'Konfirmasi di Ragad dengan kode: '+verification+'. Jangan bagikan kode ini. Belum terhubung sampai dikonfirmasi.');
      });
    }
    if (m.text==='/disconnect' || m.text==='/stop') {
      const res=await store.run(async tx=>{
        if(await tx.get(event)) return { response:{} };
        const c=await tx.get(paths.chat(m.chat)), a=c&&uidOk(c.uid)?await tx.get(paths.account(c.uid)):null;
        if(!linked(a,c,m.chat))return { response:reply(m.chat,'Tidak ada koneksi aktif.') };
        tx.delete(paths.chat(m.chat));
        tx.set(paths.account(a.uid),{uid:a.uid,pairHour:a.pairHour||0,pairCount:a.pairCount||0});
        tx.create(event,mark);
        return { uid:a.uid, oldLink:a.linkId, response:reply(m.chat,'Koneksi diputus. Catatan yang belum ditinjau tidak lagi tersedia.') };
      });
      if(res.oldLink) await store.eraseDrafts(res.uid,res.oldLink);
      return res.response;
    }
    if (m.text.startsWith('/')) return reply(m.chat,GENERIC+' '+parseHelp);
    const parsed=parseQuickTransaction(m.text);
    const id='tg_'+randomUUID(), day=Math.floor(t/DAY);
    return store.run(async tx=>{
      if(await tx.get(event))return {};
      const c=await tx.get(paths.chat(m.chat)), a=c&&uidOk(c.uid)?await tx.get(paths.account(c.uid)):null;
      if(!linked(a,c,m.chat))return reply(m.chat,GENERIC);
      if(!parsed.ok)return reply(m.chat,parseHelp);
      const count=a.messageDay===day?(a.messageCount||0):0;
      if(count>=MAX_DAILY)return reply(m.chat,'Batas catatan harian tercapai. Gunakan Ragad langsung.');
      tx.create(paths.draft(a.uid,id),{id,linkId:a.linkId,type:parsed.mode,amount:parsed.amount,note:parsed.note,createdAt:m.sentAt,
        expiresAt:t+DRAFT_TTL,status:'pending',...ttl(t+DRAFT_TTL)});
      tx.set(paths.account(a.uid),{...a,messageDay:day,messageCount:count+1});
      tx.create(event,mark);
      return reply(m.chat,'Draf diterima. Buka Ragad untuk memeriksa dompet, kategori, nominal, dan menyimpan. Belum tercatat di buku kas.');
    });
  }

  async function finish(uid,id,raw,discard=false) {
    if(!uidOk(uid))return fail(401,'unauthorized');
    if(!draftOk(id))return fail(400,'invalid_draft');
    const t=now(),review=discard?null:reviewData(raw,t);
    if(!discard&&!review)return fail(400,'invalid_review');
    return store.run(async tx=>{
      const a=await tx.get(paths.account(uid)), d=await tx.get(paths.draft(uid,id));
      if(!d||!a?.linkId||d.linkId!==a.linkId||d.expiresAt<=t)return fail(404,'draft_unavailable');
      if(d.status!=='pending')return {status:d.status,id};
      const existing=discard?null:await tx.get(paths.ledger(uid,id));
      if(existing)return fail(409,'transaction_exists');
      if(!discard)tx.create(paths.ledger(uid,id),{id, ...review, time:'', createdAt:t, tags:[],toWallet:'',privacy:'private',source:'telegram'});
      // The pending message text is removed at completion. Tombstone prevents replay.
      const status=discard?'discarded':'recorded';
      tx.set(paths.draft(uid,id),{id,linkId:d.linkId,status,createdAt:d.createdAt,expiresAt:t+DRAFT_TTL,...ttl(t+DRAFT_TTL)});
      return { status,id };
    });
  }

  return {status,begin,confirm,disconnect,webhook,approve:(uid,id,review)=>finish(uid,id,review),discard:(uid,id)=>finish(uid,id,null,true)};
}
