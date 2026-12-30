import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { demo } from '../config/demo.js';
import { lang } from '../core/i18n.js';
import { state, allWallets } from '../core/state.js';
import { $, esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { toast } from '../ui/shell.js';
import { openTxSheet } from '../pages/transaction-form.js';
import { suggestQuickTransaction } from './quick-transaction.js';
import { parseSharedText } from './share-text.js';

const l=(id,en)=>lang==='en'?en:id;
// Read once before app init. The URL has a random token only, no source data.
// Clear it before any async auth or network code. A 303 means no POST replay.
export function takeSharedNavigation(){
  const hash=location.hash.slice(1);
  if(!/^share-(?:[a-f0-9-]{36}|rejected|unavailable)$/.test(hash))return null;
  history.replaceState(history.state,'',location.pathname+location.search+'#tx');
  if(demo||hash==='share-rejected'||hash==='share-unavailable')return Promise.resolve({ok:false,rejected:hash==='share-rejected'});
  const worker=navigator.serviceWorker?.controller;
  if(!worker)return Promise.resolve({ok:false});
  return new Promise(resolve=>{
    const channel=new MessageChannel();
    let finished=false;
    const complete=value=>{if(finished)return;finished=true;clearTimeout(timer);channel.port1.close();resolve(value);};
    const timer=setTimeout(()=>complete({ok:false}),5000);
    channel.port1.onmessage=e=>complete(e.data?.ok?e.data:{ok:false});
    try{worker.postMessage({type:'ragad-claim-share',token:hash.slice(6)},[channel.port2]);}catch{complete({ok:false});}
  });
}
export function showSharedNavigation(result){
  if(!result)return;
  const unavailable = () => toast(l('Bagikan lagi setelah membuka ruang pribadi Ragad. Draf tidak disimpan.','Share again after opening your personal Ragad workspace. No draft saved.'));
  if(!result.ok){if(result.rejected)toast(l('Bukti tidak didukung, terlalu besar, atau memuat kode keamanan. Tidak disimpan.','Unsupported, oversized or security-code content. Nothing saved.'));else unavailable();return;}
  // Never cross a sign-in or demo boundary. First-time users can use the
  // ordinary paste/photo flow after choosing local or signed-in workspace.
  if(demo||state.sharedWorkspace||cloud.isFamilyWorkspace()||document.documentElement.classList.contains('wl-open')){unavailable();return;}
  if($('#sheet').open||$('#quick-tx-sheet')){unavailable();return;}
  openShareInbox({text:result.text||'',image:result.image||null});
}
export function openShareInbox(initial={}){
  if(demo||state.sharedWorkspace||cloud.isFamilyWorkspace())return;
  const sheet=$('#sheet');
  if(sheet.open||$('#quick-tx-sheet'))return;
  const session=cloud.sessionId(),workspace=db.workspaceKey(),startHash=location.hash;
  const current=()=>sheet.open && $('#share-inbox',sheet)===root && session===cloud.sessionId() && workspace===db.workspaceKey() && startHash===location.hash && !state.sharedWorkspace && !cloud.isFamilyWorkspace() && !demo;
  let image=initial.image||null;let prepared=null,previewUrl='',imageGeneration=0;
  sheet.innerHTML=`<div class="sheet-in share-inbox" id="share-inbox"><div class="grab"></div>
    <div class="sheet-head"><h2>${l('Bagikan ke Ragad','Share to Ragad')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${l('Tutup','Close')}">${ic('close')}</button></div>
    <p class="small muted">${l('Bukti masuk sebagai draf sementara di ruang pribadi ini. Periksa jenis, nominal, tanggal, dompet dan kategori.','Evidence stays a temporary draft in this personal workspace. Check type, amount, date, wallet and category.')}</p>
    <p class="small muted">${l('Di Android yang mendukung, instal dan buka Ragad melalui Chrome sebelum memakai menu Bagikan. Untuk bukti sensitif, lebih aman tempel atau pilih foto langsung di sini.','On compatible Android devices, install and open Ragad via Chrome before using Share. For sensitive proof, paste or select a photo directly here instead.')}</p>
    <p class="small muted">${ic('lock')} ${l('Jangan bagikan OTP, PIN atau kode keamanan. Dalam Ragad, bukti asli diproses lokal dan tidak dilampirkan ke transaksi.','Do not share OTP, PIN or security codes. In Ragad, original evidence is processed locally and not attached to transactions.')}</p>
    <label class="flabel" for="share-text">${l('Tempel teks bukti atau catatan','Paste proof text or note')}</label><textarea class="input" id="share-text" rows="3" maxlength="2000" placeholder="${l('Contoh: Kopi 18rb','Example: Coffee 18k')}" autocomplete="off" spellcheck="false"></textarea>
    <button type="button" id="share-parse" class="btn soft block">${ic('edit')}${l('Siapkan draf dari teks','Prepare text draft')}</button>
    <label class="share-photo" for="share-file">${ic('image')}<span>${l('Pilih foto struk / screenshot','Choose receipt photo / screenshot')}<small>JPG · PNG · WebP · 8 MB</small></span><input type="file" id="share-file" accept="image/jpeg,image/png,image/webp"></label>
    <div id="share-picture" hidden><img alt="${l('Bukti yang dipilih','Selected proof')}" id="share-thumb"><button type="button" class="btn soft block" id="share-scan">${ic('camera')}${l('Baca foto di perangkat','Read image on device')}</button><p class="small muted">${l('Pembaca OCR mungkin perlu unduhan pertama. Foto tidak diikutkan dalam transaksi.','OCR may need its first download. The image is not included in the transaction.')}</p></div>
    <p class="small muted" id="share-result" role="status"></p>
    <div class="actions"><button type="button" class="btn ghost" id="share-manual">${l('Isi manual','Enter manually')}</button><button type="button" class="btn primary" id="share-review" disabled>${l('Periksa draf','Review draft')}</button></div>
  </div>`;
  const root=$('#share-inbox',sheet),input=$('#share-text',root),status=$('#share-result',root),review=$('#share-review',root),picture=$('#share-picture',root),thumb=$('#share-thumb',root);
  const clearPreview=()=>{imageGeneration++;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl='';thumb.removeAttribute('src');picture.hidden=true;image=null;};
  const clear=()=>{clearPreview();input.value='';prepared=null;initial={};window.removeEventListener('hashchange',leave);window.removeEventListener('pagehide',leave);};
  const leave=()=>{if($('#share-inbox',sheet)===root){clear();if(sheet.open)sheet.close();}};
  sheet.addEventListener('close',clear,{once:true});
  window.addEventListener('hashchange',leave);window.addEventListener('pagehide',leave);
  $('[data-close]',root).onclick=()=>sheet.close();
  input.oninput=()=>{prepared=null;review.disabled=true;status.textContent='';};
  function parse(){
    if(!current())return leave();
    const parsed=parseSharedText(input.value,lang);
    input.value=''; prepared=null;review.disabled=true;
    if(!parsed.ok){status.textContent=parsed.code==='secret'?l('Kode keamanan ditolak. Jangan catat sebagai transaksi.','Security code rejected. Do not record it as a transaction.'):l('Bukti belum jelas. Isi transaksi manual atau gunakan catatan singkat satu nominal.','Proof is unclear. Enter manually or use a short note with one amount.');return;}
    prepared=parsed;review.disabled=false;
    status.textContent=l('Draf siap. Periksa jenis dan nominal; tanggal draf teks memakai hari ini, ubah jika perlu.','Draft ready. Check type and amount; text drafts use today, change the date if needed.');
  }
  $('#share-parse',root).onclick=parse;
  const next=(preset)=>{
    if(!current())return leave();
    // No raw payload survives closing; pass only a minimal structured preset.
    sheet.close();clear();
    openTxSheet(null,{...preset,shareReview:true,quickReview:true});
  };
  review.onclick=()=>{if(prepared)next(suggestQuickTransaction(prepared,{cats:state.cats,items:state.items,wallets:allWallets().map(([w])=>w),privateWallets:state.privateWallets})||{});};
  $('#share-manual',root).onclick=()=>next({wallet:''});
  async function pick(file){
    if(!current())return leave();clearPreview();
    if(!file||file.size<12||file.size>8*1024*1024||!/^image\/(png|jpeg|webp)$/.test(file.type)){status.textContent=l('Gunakan JPG, PNG atau WebP maksimal 8 MB.','Choose JPG, PNG or WebP up to 8 MB.');return;}
    // Browser decoding verifies the claimed image type; SVG and video rejected.
    image=file.slice(0,file.size,file.type);
    const generation=imageGeneration,candidate=URL.createObjectURL(image);
    try{const img=new Image();img.src=candidate;await img.decode();if(!current()||generation!==imageGeneration){URL.revokeObjectURL(candidate);return;}if(img.naturalWidth*img.naturalHeight>32000000)throw Error('dimensions');}
    catch{URL.revokeObjectURL(candidate);if(!current()||generation!==imageGeneration)return;clearPreview();status.textContent=l('Foto tidak dapat dibuka atau dimensinya terlalu besar.','Image could not be opened or is too large.');return;}
    previewUrl=candidate;thumb.src=previewUrl;picture.hidden=false;status.textContent='';
  }
  $('#share-file',root).onchange=e=>{const file=e.target.files?.[0];e.target.value='';if(file)pick(file);};
  $('#share-scan',root).onclick=async()=>{if(!current()||!image)return;const file=image;const mod=await import('./receipt/scan.js');if(!current())return;sheet.close();clear();mod.openScanSheet(file,{shared:true});};
  sheet.showModal();
  if(initial.image){const f=initial.image;initial={};pick(f);}
  else if(initial.text){input.value=initial.text;initial={};parse();}
}
