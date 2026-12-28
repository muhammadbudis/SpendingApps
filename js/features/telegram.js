import { lang, t as tr } from '../core/i18n.js';
import { allWallets, state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { demo } from '../config/demo.js';
import { requiredPlan } from '../config/edition.js';
import * as cloud from '../services/cloud.js';
import * as db from '../core/db.js';
import { suggestQuickTransaction } from './quick-transaction.js';

const l=(id,en)=>lang==='en'?en:id;
const blockedCategories=new Set(['Penyesuaian Saldo','Utang & Piutang','Saldo Awal','Berbagi']);
const isStaging=()=>{
  if(demo||location.hostname==='ragad.id'||location.hostname.endsWith('.ragad.id'))return false;
  const mode=document.querySelector('meta[name="ragad-telegram"]')?.content;
  if(mode==='local-staging')return location.protocol==='http:'&&location.hostname==='localhost'&&window.isSecureContext&&
    cloud.configSource()==='file'&&!!cloud.projectId()&&cloud.projectId()===document.querySelector('meta[name="ragad-telegram-project"]')?.content;
  return location.protocol==='https:'&&mode==='staging';
};
const allowed=()=>isStaging()&&!requiredPlan('integrations',state.startedFree)&&!cloud.isFamilyWorkspace()&&!!cloud.currentUser()?.uid;
const newDraftId=id=>typeof id==='string'&&/^tg_[a-f0-9-]{36}$/.test(id);
const validBot=bot=>typeof bot==='string'&&/^[A-Za-z0-9_]{5,32}$/.test(bot)&&/bot$/i.test(bot);
const localDate=value=>{const d=new Date(value);return new Date(d.valueOf()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);};

export const telegramAvailabilityText=()=>isStaging()?tr('Uji coba'):l('Segera hadir - Belum aktif','Coming soon - Not active');

export function telegramEntryHtml(){
  if(demo)return '';
  return `<a id="tx-telegram-link" class="card quick-tx-trigger telegram-entry" href="#integrations"><span class="quick-tx-mark telegram-mark">${ic('telegram')}</span><span class="quick-tx-copy"><b>${tr('Catat lewat Telegram')}</b><small>${telegramAvailabilityText()} · ${l('Draf transaksi pribadi','Personal transaction drafts')}</small></span>${ic('right')}</a>`;
}

export function telegramSettingsHtml(){
  const staging=isStaging();
  return `<section class="card telegram-connect-card" id="telegram-settings">
      <div class="telegram-connect-top"><span class="telegram-connect-mark">${ic('telegram')}</span>
        <div class="telegram-connect-copy"><span class="telegram-kicker">${tr('Integrasi')}</span><h2>Telegram</h2><p>${l('Catat pengeluaran dan pemasukan dari chat, tanpa membuka formulir dari awal.','Capture expenses and income from chat without starting a form from scratch.')}</p></div>
        <span class="telegram-state" data-stage="${staging}">${telegramAvailabilityText()}</span></div>
      <div class="telegram-connect-status"><div><b>${staging?l('Tersedia untuk pengujian','Available for staging'):l('Integrasi belum dibuka','Integration is not open yet')}</b>
      <p class="small muted">${staging?l('Pesan menjadi draf pribadi. Tinjau di Ragad sebelum menyimpan.','Messages become personal drafts. Review in Ragad before saving.'):l('Sedang dipersiapkan. Integrasi belum menerima pesan atau menulis transaksi.','In preparation. This integration does not accept messages or record transactions yet.')}</p></div>
      ${staging?(allowed()?`<button type="button" class="btn primary" id="telegram-open">${l('Kelola Telegram','Manage Telegram')}${ic('right')}</button>`:`<a class="btn ghost" href="#settings">${l('Masuk ke akun Ragad','Sign into Ragad')}${ic('right')}</a>`):''}</div>
      ${staging&&!allowed()?`<p class="small muted">${l('Masuk ke akun Ragad dan buka ruang pribadi untuk menggunakan uji coba.','Sign into Ragad and open your personal workspace to use staging.')}</p>`:''}
    </section>`;
}

export function bindTelegramSettings(page){
  $('#telegram-open',page)?.addEventListener('click',openTelegramPanel);
}

export function renderIntegrations(page){
  page.innerHTML=`<div class="integration-stack">
    ${telegramSettingsHtml()}
    <div class="integration-details">
      <section class="card integration-detail"><div class="integration-detail-head"><span class="mi">${ic('mail')}</span><h3>${l('Contoh pencatatan','Capture examples')}</h3></div>
        <p class="small muted">${isStaging()?l('Kirim satu transaksi dalam rupiah ke chat pribadi bot.','Send one Rupiah transaction to the bot in a private chat.'):l('Contoh pesan setelah integrasi dibuka.','Examples for when the integration opens.')}</p>
        <div class="telegram-example"><code>${l('belanja 50rb','groceries 50k')}</code><span>${tr('Pengeluaran')}</span></div>
        <div class="telegram-example"><code>${l('+ gaji 5jt','+ salary 5 million')}</code><span>${tr('Pemasukan')}</span></div>
        <p class="small muted">${l('Transfer, tabungan, utang dan zakat tetap memakai formulir transaksi biasa.','Transfers, savings, debt and giving continue to use the regular transaction form.')}</p>
      </section>
      <section class="card integration-detail"><div class="integration-detail-head"><span class="mi">${ic('check')}</span><h3>${l('Cara kerjanya','How it works')}</h3></div>
        <ol class="integration-steps"><li><b>${l('Sambungkan akun','Pair account')}</b><span>${l('Konfirmasi kode dari Telegram di Ragad.','Confirm the code from Telegram in Ragad.')}</span></li><li><b>${l('Kirim pesan','Send a message')}</b><span>${l('Satu transaksi menjadi satu draf pribadi.','One transaction becomes one personal draft.')}</span></li><li><b>${l('Tinjau lalu simpan','Review and save')}</b><span>${l('Pilih kategori dan dompet sebelum mencatat.','Choose the category and wallet before recording.')}</span></li></ol>
      </section>
    </div>
    <section class="card integration-privacy"><span class="mi">${ic('lock')}</span><div><h3>${l('Kamu tetap memegang kendali','You stay in control')}</h3><p class="small muted">${l('Ragad tidak otomatis menyimpan pesan ke buku kas. Saat tersedia, integrasi hanya menerima chat pribadi. Jangan kirim PIN, OTP atau nomor rekening. Telegram juga menerima pesan yang kamu kirim.','Ragad never automatically records chat messages. Once available, the integration only accepts private chats. Never send PINs, OTPs or account numbers. Telegram also receives your messages.')}</p></div></section>
  </div>`;
  bindTelegramSettings(page);
}
export async function openTelegramPanel(){
  if(!allowed()||$('#telegram-dialog')||$('#sheet')?.open)return;
  const uid=cloud.currentUser().uid, session=cloud.sessionId(), workspace=db.workspaceKey(), trigger=document.activeElement;
  const d=document.createElement('dialog');d.id='telegram-dialog';d.className='sheet telegram-dialog';
  d.setAttribute('aria-labelledby','telegram-title');
  const active=()=>d.isConnected&&d.open&&allowed()&&cloud.currentUser()?.uid===uid&&cloud.sessionId()===session&&db.workspaceKey()===workspace;
  const close=()=>{if(d.open)d.close();d.remove();};
  const safe=()=>{if(!active()){close();return false;}return true;};
  let busy=false, status=null, pairing=null;
  d.innerHTML=`<div class="sheet-in"><div class="grab"></div><div class="sheet-head"><h2 id="telegram-title">${l('Telegram • Uji coba','Telegram • Staging')}</h2><button type="button" class="icon-btn flat" id="telegram-close" aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <p class="small muted">${l('Hanya chat pribadi. Jangan kirim PIN, OTP, nomor rekening atau data rahasia. Telegram ikut menerima pesan yang kamu kirim.','Private chats only. Never send PINs, OTPs, account numbers or sensitive information. Telegram also receives messages you send.')}</p>
    <p class="small muted">${l('Akun uji coba','Test account')}: ${esc(cloud.currentUser()?.email||'')}</p><div id="telegram-body"></div><p class="error" id="telegram-error" role="alert"></p></div>`;
  const body=$('#telegram-body',d),err=$('#telegram-error',d);
  const notice=text=>{err.textContent=text;};
  const request=async(action,payload={})=>{
    if(!safe())throw Error('session_changed');
    const user=cloud.currentUser(), token=await user.getIdToken();
    if(!safe())throw Error('session_changed');
    const res=await fetch('/api/telegram/'+action,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(15000)});
    const data=await res.json().catch(()=>null);
    if(!safe())throw Error('session_changed');
    if(!res.ok||!data||data.error)throw Error(data?.error||'offline');
    return data;
  };
  const guard=fn=>async(e)=>{e?.preventDefault();if(busy||!safe())return;busy=true;notice('');
    try{await fn(e);}catch(error){
      if(active()) {
        const messages={
          unauthorized:l('Akun Google ini tidak diizinkan untuk uji coba. Masuk dengan akun staging yang benar melalui Pengaturan.','This Google account is not authorized for staging. Sign in with the designated staging account via Settings.'),
          invalid_confirmation:l('Kode konfirmasi belum cocok. Periksa kode dari bot.','Confirmation code does not match. Check the code from the bot.'),
          pairing_expired:l('Kode sambungan kedaluwarsa. Buat kode baru.','The pairing code expired. Create a new code.'),
          confirmation_locked:l('Terlalu banyak percobaan. Buat kode sambungan baru.','Too many attempts. Generate a new pairing code.'),
          rate_limited:l('Terlalu banyak permintaan. Coba lagi nanti.','Too many requests. Try again later.'),
          invalid_review:l('Periksa tanggal, nominal, kategori, dompet dan catatan.','Check date, amount, category, wallet and note.'),
          draft_unavailable:l('Draf tidak lagi aktif. Segarkan daftar.','Draft is no longer available. Refresh the list.'),
        };notice(messages[error.message]||l('Belum berhasil. Periksa koneksi dan segarkan kembali.','Could not complete the request. Check your connection and refresh.'));
      }
    }finally{busy=false;}
  };
  const load=async()=>{status=await request('status');if(safe())draw();};
  const draw=()=>{
    if(!safe())return;
    const drafts=Array.isArray(status?.drafts)?status.drafts.filter(x=>newDraftId(x?.id)&&['income','expense'].includes(x.type)&&Number.isSafeInteger(x.amount)&&typeof x.note==='string'&&Number.isFinite(x.createdAt)).slice(0,50):[];
    if(status?.linked) {
      pairing=null;
      body.innerHTML=`<div class="card"><p><b>${l('Terhubung','Connected')}</b> ${esc(status.chatHint||'')}</p><p class="small muted">${l('Kirim satu transaksi seperti belanja 50rb ke chat bot pribadi. Catatan belum masuk buku kas sampai disetujui.','Send one transaction such as groceries 50k to the private bot chat. Nothing reaches your ledger until approved.')}</p>
        ${validBot(status.bot)?`<a class="btn ghost" href="https://t.me/${esc(status.bot)}" target="_blank" rel="noopener noreferrer">${l('Buka bot Telegram','Open Telegram bot')}</a>`:''}
        <button class="btn ghost" type="button" id="telegram-disconnect">${l('Putus koneksi','Disconnect')}</button></div>
        <div class="sheet-head"><h3>${l('Draf pribadi','Personal drafts')} (${drafts.length})</h3><button class="btn ghost" type="button" id="telegram-refresh">${l('Segarkan','Refresh')}</button></div>
        ${drafts.length?drafts.map(x=>`<div class="card"><p class="small muted">${esc(new Date(x.createdAt).toLocaleDateString(lang==='en'?'en-GB':'id-ID'))} · ${l('Draf masuk','Received draft')}</p><div class="actions"><button class="btn primary" type="button" data-telegram-review="${esc(x.id)}">${l('Tinjau','Review')}</button><button class="btn ghost" type="button" data-telegram-discard="${esc(x.id)}">${l('Buang','Discard')}</button></div></div>`).join(''):`<p class="small muted">${l('Belum ada draf.','No drafts yet.')}</p>`}`;
      $('#telegram-refresh',body).onclick=guard(load);
      $('#telegram-disconnect',body).onclick=guard(async()=>{
        if(!confirm(l('Putus koneksi dan buang semua draf yang belum disimpan?','Disconnect and discard all unsaved drafts?')))return;
        await request('disconnect');await load();
      });
      $$('[data-telegram-review]',body).forEach(b=>b.onclick=()=>{if(!busy&&safe())review(drafts.find(x=>x.id===b.dataset.telegramReview));});
      $$('[data-telegram-discard]',body).forEach(b=>b.onclick=guard(async()=>{
        if(!confirm(l('Buang draf ini?','Discard this draft?')))return;
        await request('discard',{id:b.dataset.telegramDiscard});await load();
      }));
      return;
    }
    if(pairing&&pairing.expiresAt<=Date.now())pairing=null;
    const pending=status?.pending;
    const validPair=pairing&&typeof pairing.code==='string'&&/^[A-Za-z0-9_-]{43}$/.test(pairing.code);
    body.innerHTML=`<div class="card"><h3>${l('Sambungkan akun','Pair account')}</h3>
      <p class="small muted">${l('Kode sambungan berlaku 5 menit. Kirim kode hanya ke bot yang ditampilkan, lalu masukkan kode balasan bot di sini.','The pairing code expires in 5 minutes. Send it only to the displayed bot, then enter the code returned by the bot here.')}</p>
      ${validPair?`<label class="field"><span>${l('Salin pesan sambungan','Copy pairing message')}</span><input readonly id="telegram-pair-code" class="input" value="/start ${esc(pairing.code)}"></label>
        <button type="button" class="btn ghost" id="telegram-copy">${l('Salin kode','Copy code')}</button>
        ${validBot(pairing.bot)?`<a class="btn ghost" href="https://t.me/${esc(pairing.bot)}" target="_blank" rel="noopener noreferrer">${l('Buka bot Telegram','Open Telegram bot')}</a>`:''}`:''}
      ${pending?.claimed?`<form id="telegram-confirm"><p class="small muted">${l('Chat meminta sambungan. Masukkan kode 8 karakter yang diberikan bot pada chat kamu.','A chat requested pairing. Enter the 8-character code the bot showed in your own chat.')}</p><label class="field"><span>${l('Kode konfirmasi','Confirmation code')}</span><input class="input" id="telegram-confirm-code" maxlength="8" pattern="[A-Fa-f0-9]{8}" required autocomplete="off" spellcheck="false"></label><button type="submit" class="btn primary block">${l('Konfirmasi sambungan','Confirm pairing')}</button></form>`:`<p class="small muted">${l('Setelah mengirim pesan /start, tekan Segarkan untuk mengisi kode balasan.','After sending /start, tap Refresh to enter the reply code.')}</p>`}
      <div class="actions"><button class="btn ghost" type="button" id="telegram-refresh">${l('Segarkan','Refresh')}</button><button class="btn primary" type="button" id="telegram-pair">${l('Buat kode baru','Generate code')}</button></div>
    </div>`;
    $('#telegram-refresh',body).onclick=guard(load);
    $('#telegram-pair',body).onclick=guard(async()=>{pairing=await request('pair');await load();});
    $('#telegram-copy',body)?.addEventListener('click',guard(async()=>{await navigator.clipboard.writeText($('#telegram-pair-code',body).value);notice(l('Kode disalin.','Code copied.'));}));
    $('#telegram-confirm',body)?.addEventListener('submit',guard(async()=>{
      await request('confirm',{code:$('#telegram-confirm-code',body).value.trim()});pairing=null;await load();
    }));
  };
  const review=draft=>{
    if(!draft||!safe())return;
    const wallets=allWallets().map(([w])=>w);
    const hint=suggestQuickTransaction({ok:true,mode:draft.type,amount:draft.amount,note:draft.note},{cats:state.cats,items:state.items,wallets,privateWallets:state.privateWallets});
    const pairs=(type)=>state.cats.filter(g=>g.type===type&&!g.hidden&&!blockedCategories.has(g.name))
      .flatMap(g=>[[g.name,''],...g.subs.filter(s=>!s.hidden).map(s=>[g.name,s.name])]);
    const catOptions=(type)=>`<option value="">${l('Pilih kategori','Choose category')}</option>${pairs(type).map(([g,s])=>`<option value="${esc(JSON.stringify([g,s]))}" ${hint.category===g&&hint.subcategory===s?'selected':''}>${esc(s?s+' · '+g:g)}</option>`).join('')}`;
    body.innerHTML=`<form id="telegram-review"><button class="btn ghost" type="button" id="telegram-back">${ic('left')} ${l('Kembali ke draf','Back to drafts')}</button>
      <p class="small muted">${l('Periksa semua detail. Transaksi hanya disimpan di ruang pribadi, bukan keluarga.','Review every detail. The transaction is saved only to your personal workspace, not your family ledger.')}</p>
      <label class="field"><span>${tr('Jenis')}</span><select class="input" id="telegram-type"><option value="expense" ${draft.type==='expense'?'selected':''}>${tr('Pengeluaran')}</option><option value="income" ${draft.type==='income'?'selected':''}>${tr('Pemasukan')}</option></select></label>
      <label class="field"><span>${tr('Jumlah')} (Rp)</span><input class="input" type="number" min="1" max="10000000000000" step="1" inputmode="numeric" id="telegram-amount" required value="${draft.amount}"></label>
      <label class="field"><span>${tr('Tanggal')}</span><input class="input" type="date" required id="telegram-date" value="${esc(localDate(draft.createdAt))}"></label>
      <label class="field"><span>${tr('Kategori')}</span><select required class="input" id="telegram-category">${catOptions(draft.type)}</select></label>
      <label class="field"><span>${tr('Dompet')}</span><select required class="input" id="telegram-wallet"><option value="">${l('Pilih dompet','Choose wallet')}</option>${wallets.map(w=>`<option ${hint.wallet===w?'selected':''} value="${esc(w)}">${esc(w)}</option>`).join('')}</select></label>
      <label class="field"><span>${tr('Catatan')}</span><input class="input" maxlength="500" autocomplete="off" required id="telegram-note" value="${esc(draft.note)}"></label>
      ${!wallets.length?`<p class="small muted">${l('Buat dompet di ruang pribadi terlebih dahulu. Draf ini akan tetap tersedia.','Create a wallet in your personal workspace first. This draft remains available.')}</p><a href="#assets" class="btn ghost block" id="telegram-wallet-setup">${l('Buka menu Aset','Open Assets')}${ic('right')}</a>`:''}
      <button type="submit" class="btn primary block" ${!wallets.length?'disabled':''}>${l('Simpan transaksi pribadi','Save personal transaction')}</button>
    </form>`;
    $('#telegram-wallet-setup',body)?.addEventListener('click',e=>{e.preventDefault();close();location.hash='#assets';});
    $('#telegram-type',body).onchange=()=>{$('#telegram-category',body).innerHTML=catOptions($('#telegram-type',body).value);};
    $('#telegram-back',body).onclick=()=>{if(!busy)draw();};
    $('#telegram-review',body).onsubmit=guard(async()=>{
      const [category,subcategory]=JSON.parse($('#telegram-category',body).value);
      const review={type:$('#telegram-type',body).value,amount:Number($('#telegram-amount',body).value),date:$('#telegram-date',body).value,
        category,subcategory,wallet:$('#telegram-wallet',body).value,note:$('#telegram-note',body).value.trim()};
      const result=await request('approve',{id:draft.id,review});await load();
      notice(result.status==='recorded'?l('Tersimpan di buku kas pribadi. Sinkronisasi akan memperbarui Ragad.','Saved to your personal ledger. Sync will update Ragad.'):l('Draf sudah dibuang dan tidak dicatat.','The draft was discarded and not recorded.'));
    });
  };
  d.addEventListener('click',e=>{if(e.target===d)close();});
  $('#telegram-close',d).onclick=close;
  const timer=setInterval(()=>{if(!active())close();},500);
  const hidden=()=>{if(document.hidden)close();};
  document.addEventListener('visibilitychange',hidden);
  d.addEventListener('close',()=>{clearInterval(timer);document.removeEventListener('visibilitychange',hidden);d.remove();if(trigger?.isConnected)trigger.focus({preventScroll:true});},{once:true});
  document.body.append(d);d.showModal();
  body.innerHTML=`<button class="btn ghost" type="button" id="telegram-refresh">${l('Segarkan','Refresh')}</button>`;
  $('#telegram-refresh',body).onclick=guard(load);
  await guard(load)();
}
