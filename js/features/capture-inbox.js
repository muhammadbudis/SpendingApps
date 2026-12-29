// Synthetic native capture bridge, staging localhost ONLY. Source evidence
// and pending drafts live only in RAM. No background network, cloud auth or write.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { captureLocalEnabled } from '../config/capture.js';
import { lang } from '../core/i18n.js';
import { state, allWallets } from '../core/state.js';
import { isHidden, money } from '../core/format.js';
import { $ } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { toast } from '../ui/shell.js';
import { openTxSheet } from '../pages/transaction-form.js';
import { suggestQuickTransaction } from './quick-transaction.js';
import { captureNonce,captureRequest,captureAck,captureLedgerId,captureDateTime,parseCaptureHello,parseCaptureBatch,captureSender,CAPTURE_SESSION,CAPTURE_AGE } from './capture-protocol.js';
const l=(id,en)=>lang==='en'?en:id;
let port=null,helloExpiry=0,session=null,timer=null,ready=false;
const activeRoute=()=>location.hash==='#tx';
const personal=()=>captureLocalEnabled()&&!state.sharedWorkspace&&!cloud.isFamilyWorkspace()&&!document.documentElement.classList.contains('wl-open');
const current=s=>!!s&&session===s&&personal()&&activeRoute()&&s.workspace===db.workspaceKey()&&s.auth===cloud.sessionId()&&s.expires>Date.now();
const card=()=>$('#capture-native-entry');
const closePort=p=>{try{p?.close();}catch{}};
function paintEntry(){const el=$('#capture-native-status');if(el)el.textContent=port&&helloExpiry>Date.now()?l('Perangkat uji siap disambungkan','Test device ready to connect'):l('Menunggu perangkat uji','Waiting for test device');}
function clearReview(){
  const sheet=$('#sheet');
  if(!sheet)return;
  if($('#capture-native-sheet',sheet)||$('#txf[data-native-capture]',sheet)){
    if(sheet.open)sheet.close();
    sheet.innerHTML='';
  }
}
function reset({clear=true,keepPort=false}={}){
  if(session){session.drafts.clear();session.closed=true;}
  session=null;clearInterval(timer);timer=null;
  if(!keepPort){closePort(port);port=null;helloExpiry=0;}
  if(clear)clearReview();
  paintEntry();if(!clear)drawInbox();
}
export function initCaptureInbox(){
  if(ready||!captureLocalEnabled())return;
  ready=true;
  // The local browser fixture must use a trusted browser MessageEvent and
  // transfer an actual port from this exact window/origin, not a wildcard.
  // HTTPS staging expects a native event with null WindowProxy. Genuine TWA
  // source/origin semantics still require device testing.
  window.addEventListener('message',e=>{
    if(!captureLocalEnabled()||!e.ports?.length)return;
    const p=e.ports[0];
    if(!captureSender({origin:e.origin,expectedOrigin:location.origin,sourceIsWindow:e.source===window,sourceIsNull:e.source===null,trusted:e.isTrusted,portCount:e.ports.length})||!parseCaptureHello(e.data)){
      for(const candidate of e.ports)closePort(candidate);return;
    }
    if(session&&current(session)||port&&helloExpiry>Date.now()){closePort(p);return;}
    reset({clear:false});
    port=p;helloExpiry=Date.now()+120000;paintEntry();drawInbox();
    // Do not listen for draft data or transmit a request until explicit connect.
    port.onmessage=()=>{if(!session){reset({clear:true});}};
    port.onmessageerror=()=>reset();
    port.start();
    setTimeout(()=>{if(port===p&&!session){reset({clear:false});}},120000);
  });
  window.addEventListener('hashchange',()=>{if(session&&!activeRoute())reset();});
  window.addEventListener('pagehide',()=>reset());
  cloud.onChange(()=>{if(session&&!current(session))reset();});
}
export function captureInboxHtml(){
  if(!captureLocalEnabled())return '';
  return `<button type="button" id="capture-native-entry" class="card quick-tx-trigger" ${state.sharedWorkspace||cloud.isFamilyWorkspace()?'disabled aria-disabled="true"':''}><span class="quick-tx-mark">${ic('receipt')}</span><span class="quick-tx-copy"><b>${l('Android Capture • Uji lokal','Android Capture • Local test')}</b><small id="capture-native-status">${l('Menunggu perangkat uji','Waiting for test device')}</small></span>${ic('right')}</button>`;
}
export function bindCaptureInbox(page){
  const button=$('#capture-native-entry',page);
  if(!button)return;
  paintEntry();
  button.onclick=()=>{if(personal()&&activeRoute())openInbox();};
}
function openInbox(){
  const sheet=$('#sheet');
  if(!personal()||!activeRoute()||sheet.open||$('#quick-tx-sheet'))return;
  if(session&&!current(session))reset({clear:false});
  sheet.innerHTML=`<div class="sheet-in capture-native-sheet" id="capture-native-sheet">
    <div class="grab"></div><div class="sheet-head"><h2>${l('Android Capture • Uji lokal','Android Capture • Local test')}</h2><button type="button" class="icon-btn flat" id="capture-native-close" aria-label="${l('Tutup','Close')}">${ic('close')}</button></div>
    <p class="small muted">${l('Hanya notifikasi sintetis dari pendamping uji. Tidak terhubung bank, akun awan, atau perangkat produksi.','Synthetic notifications from a test companion only. No bank, cloud account or production device connection.')}</p>
    <p class="small muted">${l('Menyambungkan akan meminta maksimal 20 draf ke ruang lokal yang sedang dibuka. Tinjau setiap draf; tidak ada transaksi dibuat otomatis.','Connect requests up to 20 drafts for the currently open local workspace. Review each one; nothing is automatically recorded.')}</p>
    <div id="capture-native-body"></div>
  </div>`;
  const root=$('#capture-native-sheet',sheet);
  const close=()=>{if($('#capture-native-sheet',sheet)===root){reset({clear:true});} };
  const onClose=()=>{if(sheet.open&&$('#capture-native-sheet',sheet)===root)return;sheet.removeEventListener('close',onClose);if($('#capture-native-sheet',sheet)===root&&!sheet.open)close();};
  sheet.addEventListener('close',onClose);
  $('#capture-native-close',root).onclick=close;
  drawInbox();
  sheet.showModal();
}
function drawInbox(status=''){
  const body=$('#capture-native-body');if(!body)return;
  const s=session;
  body.replaceChildren();
  const note=document.createElement('p');note.className='small muted';note.setAttribute('role','status');
  if(status)note.textContent=status;
  else if(s?.received)note.textContent=s.drafts.size?l('Draf siap ditinjau','Drafts ready for review'):l('Tidak ada draf baru','No new drafts');
  else if(s)note.textContent=l('Meminta draf uji…','Requesting test drafts…');
  else note.textContent=port?l('Pendamping uji tersedia','Test companion available'):l('Buka pendamping uji Android atau fixture untuk menyambungkan.','Open the Android test companion or fixture to connect.');
  body.append(note);
  if(!s){
    const b=document.createElement('button');b.type='button';b.className='btn primary block';b.id='capture-native-connect';b.textContent=l('Sambungkan ruang lokal ini','Connect this local workspace');b.disabled=!port||helloExpiry<=Date.now();b.onclick=connect;body.append(b);return;
  }
  if(s.received){
    const list=document.createElement('div');list.className='capture-native-list';body.append(list);
    for(const draft of s.drafts.values()){
      const row=document.createElement('button');row.type='button';row.className='card quick-tx-trigger';row.dataset.captureId=draft.id;
      const label=document.createElement('span');label.className='quick-tx-copy';
      const title=document.createElement('b');title.textContent=draft.merchant;
      const info=document.createElement('small');const dt=captureDateTime(draft.occurredAt);info.textContent=(draft.type==='expense'?l('Pengeluaran','Expense'):l('Pemasukan','Income'))+' · '+(isHidden()?'Rp •••••':money(draft.amount))+' · '+dt.date+' '+dt.time;
      label.append(title,info);row.append(label);row.onclick=()=>reviewDraft(s,draft);list.append(row);
    }
  }
  const disconnect=document.createElement('button');disconnect.type='button';disconnect.className='btn ghost block';disconnect.id='capture-native-disconnect';disconnect.textContent=l('Putuskan dan bersihkan draf sementara','Disconnect and clear temporary drafts');disconnect.onclick=()=>{reset({clear:false});drawInbox(l('Draf sementara dibersihkan. Tidak ada transaksi yang disimpan.','Temporary drafts cleared. No transactions saved.'));};body.append(disconnect);
}
function connect(){
  if(!personal()||!activeRoute()||!port||helloExpiry<=Date.now()||session)return;
  const p=port,s={workspace:db.workspaceKey(),auth:cloud.sessionId(),nonce:captureNonce(),expires:Date.now()+CAPTURE_SESSION,drafts:new Map(),received:false,closed:false};
  session=s;
  p.onmessage=e=>{
    if(!current(s)){reset();return;}
    if(s.received)return; // one response per consent/nonce; replays ignored
    s.received=true;
    const drafts=parseCaptureBatch(e.data,s.nonce);
    if(!drafts){reset({clear:false});drawInbox(l('Balasan ditolak. Sambungkan ulang dengan pendamping uji.','Response rejected. Reconnect using the test companion.'));return;}
    for(const d of drafts)s.drafts.set(d.id,d);
    drawInbox();
  };
  p.onmessageerror=()=>reset();
  try{p.postMessage(captureRequest(s.nonce));}catch{reset({clear:false});drawInbox(l('Gagal menyambungkan.','Connection failed.'));return;}
  drawInbox();
  timer=setInterval(()=>{if(!current(s))reset();},250);
}
async function reviewDraft(s,draft){
  if(!current(s)||s.drafts.get(draft.id)!==draft||!$('#capture-native-sheet')){reset();return;}
  const ledgerId=captureLedgerId(draft.id);
  let existing;
  try{existing=await db.getById(ledgerId);}catch{toast(l('Tidak dapat membaca catatan lokal.','Could not read local records.'));return;}
  if(!current(s)||!$('#capture-native-sheet')||!$('#sheet').open)return;
  if(existing){
    // The deterministic ID prevents a second write after a lost ACK. A
    // pre-existing record might have been edited/imported: no silent ACK.
    s.drafts.delete(draft.id);drawInbox(l('Draf ini sudah tercatat di ruang lokal; tidak disimpan ulang.','Already recorded in this local workspace; not saved again.'));return;
  }
  const dt=captureDateTime(draft.occurredAt);
  const suggested=suggestQuickTransaction({ok:true,mode:draft.type,amount:draft.amount,note:draft.merchant},{cats:state.cats,items:state.items,wallets:allWallets().map(([w])=>w),privateWallets:state.privateWallets})||{};
  const sheet=$('#sheet');sheet.close();
  const canSave=()=>current(s)&&s.drafts.get(draft.id)===draft&&draft.occurredAt>=Date.now()-CAPTURE_AGE&&!!$('#txf[data-native-capture]',sheet)&&sheet.open;
  const onSaved=async item=>{
    if(!canSave()||item.id!==ledgerId)return;
    let record;
    try{record=await db.getById(ledgerId);}catch{return;}
    if(!canSave()||!record||['id','type','amount','date','time','category','subcategory','wallet','note'].some(key=>record[key]!==item[key]))return;
    s.drafts.delete(draft.id);
    try{port.postMessage(captureAck(s.nonce,draft.id));}catch{/* no retry of an uncertain ACK; deterministic ID prevents replay */}
  };
  openTxSheet(null,{...suggested,mode:draft.type,amount:draft.amount,note:draft.merchant,...dt,wallet:'',nativeCapture:{ledgerId,canSave,onSaved}});
  const clear=()=>{if(sheet.open&&$('#txf[data-native-capture]',sheet))return;sheet.removeEventListener('close',clear);if(!sheet.open&&$('#txf[data-native-capture]',sheet))sheet.innerHTML='';};
  sheet.addEventListener('close',clear);
}
