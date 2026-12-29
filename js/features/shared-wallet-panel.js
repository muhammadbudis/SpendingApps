import { lang } from '../core/i18n.js';
import { money, today } from '../core/format.js';
import { esc } from '../core/utils.js';
import * as cloud from '../services/cloud.js';
import { SHARED_WALLET_RULES_READY, createSharedWalletClient } from '../services/shared-wallet.js';

const l=(id,en)=>lang==='en'?en:id;
function defaultClient() {
  const user=cloud.currentUser();
  return createSharedWalletClient({projectId:cloud.projectId(),user,isCurrent:captured=>cloud.currentUser()===captured});
}
export function mountSharedWalletPanel(host,{enabled=SHARED_WALLET_RULES_READY,clientFactory=defaultClient}={}) {
  host.className='card family-section shared-wallet-panel';
  const heading=()=>'<div class="card-head"><h2>'+l('Dompet bersama pasangan','Shared wallet for couples')+'</h2></div>';
  const privacy=()=>'<p class="muted small">'+l(
    'Dompet baru ini terpisah dari transaksi dan saldo pribadi. Hanya catatan yang kamu masukkan di sini dibagikan kepada anggota yang diundang.',
    'This new wallet is separate from personal transactions and balances. Only entries you add here are shared with invited members.')+'</p>';
  const roles=()=>'<div class="shared-wallet-roles"><h3>'+l('Peran saat fitur tersedia','Roles when available')+'</h3><dl><div><dt>'+l('Pemilik','Owner')+'</dt><dd>'+l('Mengatur anggota dan undangan.','Manages members and invitations.')+'</dd></div><div><dt>'+l('Anggota','Member')+'</dt><dd>'+l('Melihat catatan bersama dan mencatat transaksi sendiri.','Views shared records and adds their own entries.')+'</dd></div></dl></div>';
  if(!enabled) {
    host.innerHTML=heading()+privacy()+'<p class="family-privacy-note"><span>'+l(
      'Belum aktif — aturan akses antar akun perlu verifikasi keamanan sebelum dibuka. Belum ada undangan atau pencatatan bersama dari panel ini.',
      'Not active yet — cross-account access rules require security verification before launch. No invitations or shared entries can be made here yet.')+'</span></p>'+roles();
    return;
  }
  let client;
  try { client=clientFactory(); } catch {
    host.innerHTML=heading()+privacy()+'<p class="muted small">'+l('Masuk dengan alamat email terverifikasi untuk membuka dompet bersama.','Sign in with a verified email to open the shared wallet.')+'</p><a class="btn ghost" href="#settings">'+l('Buka akun','Open account')+'</a>';
    return;
  }
  let data=null,loaded=false,busy=false,error='',preview=null,inviteCode='',generation=0,timer;
  const button=(id,label,cls='ghost',key='')=>'<button type="button" class="btn '+cls+'" data-sw="'+id+'"'+(key?' data-key="'+esc(key)+'"':'')+'>'+label+'</button>';
  const field=(label,input)=>'<label class="field"><span>'+label+'</span>'+input+'</label>';
  function draw() {
    if(!host.isConnected)return;
    let html=heading()+privacy();
    if(error)html+='<p role="status" class="muted small">'+esc(error)+'</p>';
    if(!loaded)html+=button('refresh',l('Muat dompet bersama','Load shared wallet'),'primary');
    else if(!data) {
      html+='<form id="sw-create" class="shared-wallet-form">'+field(l('Nama dompet baru','New wallet name'),'<input name="name" required maxlength="60" placeholder="'+l('Contoh: Keperluan rumah','Example: Household')+'">')+
        '<button class="btn primary" type="submit">'+l('Buat dompet bersama','Create shared wallet')+'</button></form>';
      html+='<form id="sw-inspect" class="shared-wallet-form">'+field(l('Sudah punya kode undangan?','Have an invitation code?'),'<input name="code" required maxlength="80" autocomplete="off" spellcheck="false">')+
        '<button class="btn ghost" type="submit">'+l('Periksa undangan','Check invitation')+'</button></form>';
      if(preview)html+='<div class="shared-wallet-row"><div><b>'+esc(preview.name)+'</b><p class="muted small">'+l('Jika bergabung, catatan dompet bersama akan terlihat olehmu. Data pribadimu tidak dipindahkan.','Joining gives you access to the shared entries. Personal data is not copied.')+'</p></div>'+
        button('accept',l('Terima & bergabung','Accept & join'),'primary')+'</div>';
    }else{
      html+='<div class="shared-wallet-row"><div><b>'+esc(data.wallet.name)+'</b><p class="muted small">'+l(data.role==='owner'?'Pemilik dompet':'Anggota dompet',data.role==='owner'?'Wallet owner':'Wallet member')+'</p><small class="shared-role-detail">'+(data.role==='owner'?l('Kelola anggota dan undangan.','Manage members and invitations.'):l('Lihat catatan bersama, tambah catatanmu, atau keluar.','View shared records, add your own entries, or leave.'))+'</small></div>'+button('refresh',l('Segarkan','Refresh'))+'</div>';
      html+='<div class="shared-wallet-summary"><span>'+l('Saldo bersama','Shared balance')+'</span><strong>'+(data.summary.balance===null?l('Data belum lengkap','Incomplete data'):money(data.summary.balance))+'</strong><small>'+l('Pemasukan','Income')+' '+money(data.summary.income)+' · '+l('Pengeluaran','Expenses')+' '+money(data.summary.expense)+'</small></div>';
      if(data.summary.partial)html+='<p class="small muted">'+l('Hanya sebagian catatan dimuat; saldo tidak dihitung dari data parsial.','Only part of the ledger is loaded; no balance is calculated from incomplete data.')+'</p>';
      html+='<form id="sw-add" class="shared-wallet-form">'+field(l('Jenis pencatatan','Entry type'),'<select name="kind"><option value="expense">'+l('Pengeluaran','Expense')+'</option><option value="income">'+l('Pemasukan','Income')+'</option></select>')+
        field(l('Nominal rupiah','Amount in rupiah'),'<input name="amount" type="number" inputmode="numeric" min="1" max="1000000000000" step="1" required>')+
        field(l('Tanggal','Date'),'<input type="date" name="date" value="'+esc(today())+'" required>')+
        field(l('Catatan bersama (opsional)','Shared note (optional)'),'<input name="note" maxlength="160" placeholder="'+l('Contoh: Belanja dapur','Example: Groceries')+'">')+
        '<small class="muted">'+l('Catatan ini akan terlihat oleh anggota dompet. Jangan masukkan PIN atau data sensitif.','This entry is visible to wallet members. Do not include PINs or sensitive data.')+'</small><button class="btn primary" type="submit">'+l('Simpan ke dompet bersama','Save to shared wallet')+'</button></form>';
      const rows=data.entries.slice(0,30);
      html+='<h3>'+l('Catatan terbaru','Recent entries')+'</h3>';
      html+=rows.length?rows.map(x=>'<div class="shared-wallet-row"><div><b>'+esc(x.note||l(x.kind==='income'?'Pemasukan':'Pengeluaran',x.kind==='income'?'Income':'Expense'))+'</b><small class="muted">'+esc(x.date)+' · '+l(x.authorUid===data.uid?'Catatanmu':'Anggota',x.authorUid===data.uid?'Your entry':'Member')+'</small></div><strong>'+money(x.amount*(x.kind==='expense'?-1:1),{sign:true})+'</strong>'+(x.authorUid===data.uid?button('delete-entry',l('Hapus','Delete'),'ghost',x.id):'')+'</div>').join(''):'<p class="muted small">'+l('Belum ada catatan bersama.','No shared entries yet.')+'</p>';
      if(data.role==='owner'){
        html+='<h3>'+l('Kelola anggota','Manage members')+'</h3><form id="sw-invite" class="shared-wallet-form">'+field(l('Email terverifikasi pasangan','Partner’s verified email'),'<input type="email" name="email" required maxlength="254" autocomplete="off">')+
          '<button class="btn ghost" type="submit">'+l('Buat kode undangan','Create invitation code')+'</button></form>';
        if(inviteCode)html+='<div class="shared-wallet-form"><small class="muted">'+l('Bagikan kode ini hanya ke email yang diundang. Berlaku hingga enam hari.','Share this code only with the invited person. Valid for up to six days.')+'</small><textarea readonly rows="3" id="sw-code">'+esc(inviteCode)+'</textarea>'+button('copy',l('Salin kode','Copy code'))+'</div>';
        html+=data.members.map(member=>'<div class="shared-wallet-row"><div><b>'+esc(member.email)+'</b><small class="muted">'+l(member.role==='owner'?'Pemilik':'Anggota',member.role==='owner'?'Owner':'Member')+'</small></div>'+(member.role==='member'?button('revoke-member',l('Cabut akses','Revoke access'),'ghost',member.uid):'')+'</div>').join('');
        html+=data.invites.map(invite=>'<div class="shared-wallet-row"><span>'+esc(invite.invitedEmail)+' · '+l('Menunggu','Pending')+'</span>'+button('revoke-invite',l('Cabut undangan','Revoke invitation'),'ghost',invite.id)+'</div>').join('');
        if(data.rosterPartial)html+='<p class="muted small">'+l('Daftar anggota atau undangan belum lengkap.','Member or invitation list is incomplete.')+'</p>';
      }else html+=button('leave',l('Keluar dari dompet','Leave shared wallet'),'ghost');
      html+='<p class="muted small">'+l('Akses dapat dicabut untuk pembacaan berikutnya. Data yang telah disalin anggota tidak dapat ditarik kembali.','Revocation blocks future reads. Copies already made by members cannot be recalled.')+'</p>';
    }
    host.innerHTML=html;
    if(busy)host.querySelectorAll('button,input,select,textarea').forEach(el=>el.disabled=true);
  }
  function clear(message='') {
    generation++;clearTimeout(timer);
    data=preview=null;inviteCode='';loaded=busy=false;error=message;
    draw();
  }
  function scheduleClear(){
    clearTimeout(timer);
    timer=setTimeout(()=>clear(l('Demi privasi, muat ulang untuk melihat catatan terbaru.','For privacy, reload to see the latest entries.')),60000);
  }
  async function action(fn) {
    if(busy)return;
    const current=++generation;
    busy=true;error='';draw();
    try{
      await fn(current);
      if(current!==generation||!host.isConnected)return;
      busy=false;draw();scheduleClear();
    }catch{
      if(current!==generation||!host.isConnected)return;
      clear(l('Belum dapat memverifikasi akses dompet bersama. Muat ulang setelah koneksi tersedia.','Unable to verify shared wallet access. Reload when connected.'));
    }
  }
  // The action closure can resolve after route, visibility, or account change. Never display a stale response.
  async function guardedReload(current){
    if(current!==generation||!host.isConnected)return;
    const result=await client.load();
    if(current!==generation||!host.isConnected)return;
    data=result;loaded=true;preview=null;
  }
  host.addEventListener('submit',event=>{
    const form=event.target;if(!form.id.startsWith('sw-'))return;event.preventDefault();
    const values=Object.fromEntries(new FormData(form));
    if(form.id==='sw-create')void action(async current=>{await client.createWallet(values.name);await guardedReload(current);});
    if(form.id==='sw-inspect')void action(async current=>{const result=await client.inspectInvite(values.code);if(current===generation){preview={...result,code:values.code};}});
    if(form.id==='sw-invite')void action(async current=>{const code=await client.createInvite(values.email);if(current===generation){await guardedReload(current);if(current===generation)inviteCode=code;}});
    if(form.id==='sw-add')void action(async current=>{await client.addEntry(values);await guardedReload(current);});
  });
  host.addEventListener('click',event=>{
    const target=event.target.closest('[data-sw]');if(!target)return;
    const key=target.dataset.key;
    const doAction=(fn)=>action(async current=>{await fn();await guardedReload(current);});
    switch(target.dataset.sw){
      case 'refresh':void action(guardedReload);break;
      case 'accept':if(preview){const code=preview.code;void doAction(()=>client.acceptInvite(code));}break;
      case 'copy':if(navigator.clipboard?.writeText)navigator.clipboard.writeText(inviteCode).catch(()=>host.querySelector('#sw-code')?.select());else host.querySelector('#sw-code')?.select();break;
      case 'delete-entry':if(confirm(l('Hapus catatan bersama milikmu?','Delete your shared entry?')))void doAction(()=>client.deleteEntry(key));break;
      case 'revoke-invite':if(confirm(l('Cabut undangan ini?','Revoke this invitation?')))void doAction(()=>client.revokeInvite(key));break;
      case 'revoke-member':if(confirm(l('Cabut akses anggota ke dompet bersama?','Revoke this member’s shared wallet access?')))void doAction(()=>client.removeMember(key));break;
      case 'leave':if(confirm(l('Keluar dari dompet bersama? Catatan lama tetap di dompet.','Leave the shared wallet? Existing shared entries remain.')))void doAction(()=>client.leave());break;
    }
  });
  // No local persistence, and fail closed on background/offline/route exit.
  const controller=new AbortController(),options={signal:controller.signal};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();},options);
  window.addEventListener('offline',()=>clear(l('Dompet bersama hanya dapat dibuka saat online.','Shared wallet requires an online connection.')),options);
  window.addEventListener('pagehide',()=>clear(),options);
  window.addEventListener('hashchange',()=>clear(),options);
  const observer=new MutationObserver(()=>{if(!host.isConnected){controller.abort();observer.disconnect();clearTimeout(timer);generation++;data=preview=null;inviteCode='';}});
  observer.observe(document.body,{childList:true,subtree:true});
  draw();
  void action(guardedReload);
}
