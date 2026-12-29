// Home reconciliation: all checks are user assertions, never a claim of a balanced bank account.
import { lang,locale } from '../core/i18n.js';
import { isHidden,money,shiftDay,today } from '../core/format.js';
import { state } from '../core/state.js';
import { getKV,setKV,workspaceKey } from '../core/db.js';
import { sessionId } from '../services/cloud.js';
import { demo } from '../config/demo.js';
import { esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { reviewDays,reviewSnapshot,reviewFingerprint,reviewStatus,reviewKey,dailyReviewCalendar } from './daily-review-model.js';

const l=(id,en)=>lang==='en'?en:id;
const dateLabel=date=>new Date(date+'T12:00:00').toLocaleDateString(locale(),{weekday:'short',day:'numeric',month:'short'});
const statusCopy=key=>({
  loading:l('Memuat cek lokal','Loading local check'),
  open:l('Belum dicek','Not checked'),
  reviewed:l('Sudah dicek','Checked'),
  changed:l('Ada perubahan','Records changed'),
  unavailable:l('Cek belum tersedia','Check unavailable')
})[key];
export function dailyReviewCard() {
  return '<section class="card daily-review" id="daily-review" aria-labelledby="daily-review-title">'+
    '<details id="daily-review-details"><summary><span class="daily-review-mark">'+ic('check')+'</span>'+
    '<span class="daily-review-head"><strong id="daily-review-title">'+l('Cek hari ini','Today’s check')+'</strong>'+
    '<small>'+l('Cek singkat sebelum istirahat.','A quick check before you unwind.')+'</small></span>'+
    '<span id="daily-review-status" class="daily-review-status" aria-live="polite">'+statusCopy('loading')+'</span>'+ic('chev')+'</summary>'+
    '<div class="daily-review-body" id="daily-review-body"><p class="small muted">'+l('Memuat catatan lokal.','Loading local records.')+'</p></div></details></section>';
}
function downloadReminder(anchor) {
  const cal=dailyReviewCalendar(shiftDay(anchor,1),lang==='en');
  const url=URL.createObjectURL(new Blob([cal],{type:'text/calendar;charset=utf-8'}));
  const a=Object.assign(document.createElement('a'),{href:url,download:'ragad-daily-review.ics'});
  a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}

// Render is scoped to the currently mounted page and session. Awaited writes are
// confined to the IndexedDB namespace captured at the synchronous write call.
export function mountDailyReview(page,{viewDay,addDay}={}) {
  const card=page.querySelector('#daily-review');
  if(!card)return;
  const body=card.querySelector('#daily-review-body'),status=card.querySelector('#daily-review-status');
  const scope=workspaceKey(),session=sessionId(),anchor=today();
  const days=reviewDays(anchor), shared=state.sharedWorkspace;
  let chosen=anchor, revision=0, showMore=false;
  const alive=()=>card.isConnected&&workspaceKey()===scope&&sessionId()===session&&state.sharedWorkspace===shared;
  const fresh=()=>alive()&&today()===anchor;
  const snap=date=>reviewSnapshot(state.items,date,{shared,privateWallets:state.privateWallets});
  const message=txt=>{const p=body.querySelector('#daily-review-message');if(p)p.textContent=txt;};
  const setStatus=key=>{status.textContent=(chosen!==anchor?dateLabel(chosen)+" · ":"")+statusCopy(key);status.dataset.state=key;};
  const selectHtml=()=>'<label class="daily-review-date">'+l('Cek tanggal lain','Check another date')+
    '<select id="daily-review-date">'+days.map((d,i)=>'<option value="'+d+'" '+(d===chosen?'selected':'')+'>'+
    esc((i===0?l('Hari ini','Today')+' · ':i===1?l('Kemarin','Yesterday')+' · ':'')+dateLabel(d))+'</option>').join('')+'</select></label>';
  const reminderHtml=()=>'<div class="daily-review-reminder"><div><strong>'+l('Ingat jam 20.00','Reminder at 8 PM')+'</strong>'+
    '<small>'+l('Unduh lalu impor ke kalender. Bukan notifikasi Ragad.','Download and import into your calendar. Not a Ragad notification.')+'</small></div>'+
    '<button type="button" class="btn soft" id="daily-review-remind">'+ic('calendar')+l('Unduh .ics','Download .ics')+'</button></div>';
  const bindCommon=()=>{
    const more=body.querySelector('#daily-review-more');more.ontoggle=()=>{if(more.isConnected)showMore=more.open;};
    body.querySelector('#daily-review-date').onchange=e=>{if(alive()&&days.includes(e.target.value)){showMore=true;chosen=e.target.value;draw();}};
    body.querySelector('#daily-review-remind').onclick=()=>{if(fresh())downloadReminder(anchor);else message(l('Hari telah berganti. Buka ulang Beranda.','The date changed. Reopen Home.'));};
  };
  async function draw() {
    if(!alive())return;
    const token=++revision,date=chosen;
    const current=()=>alive()&&token===revision&&chosen===date;
    body.innerHTML='<p class="small muted">'+l('Memeriksa catatan lokal.','Checking local records.')+'</p>';
    setStatus('loading');
    let snapshot=snap(date),fingerprint,marker,kind;
    try {
      [fingerprint,marker]=await Promise.all([reviewFingerprint(snapshot),getKV(reviewKey(date,shared))]);
      kind=reviewStatus(marker,fingerprint);
    }catch{kind='unavailable';}
    if(!current())return;
    if(!fresh()){setStatus('unavailable');body.innerHTML='<p class="small muted">'+l('Hari telah berganti. Buka ulang Beranda.','The date changed. Reopen Home.')+'</p>';return;}
    setStatus(kind);
    const hidden=isHidden();
    const checked=kind==='reviewed';
    const question=checked?l('Sip, selesai untuk tanggal ini!','All done for this date!'):
      kind==='changed'?l('Ada catatan baru atau berubah.','A record is new or changed.'):
      l('Sudah semua transaksi tercatat?','Recorded all your transactions?');
    const counts=hidden?'<p class="small muted">'+l('Nominal dan jumlah catatan disembunyikan.','Amounts and record counts are hidden.')+'</p>':
      !snapshot.accurate?'<p class="small muted">'+l('Buka transaksi untuk melihat catatan.','Open transactions to see your records.')+'</p>':
      '<div class="daily-review-totals"><div><small>'+l('Pengeluaran tercatat','Recorded expenses')+'</small><strong>'+money(snapshot.expense)+'</strong></div>'+
      '<div><small>'+l('Pemasukan tercatat','Recorded income')+'</small><strong>'+money(snapshot.income)+'</strong></div></div>'+
      (snapshot.count?'':'<p class="small muted">'+l('Belum ada catatan.','No records yet.')+'</p>');
    const detail=hidden||!snapshot.accurate?'':'<p class="small muted">'+l('Transfer tercatat: ','Recorded transfers: ')+money(snapshot.transfer)+
      (snapshot.other?' · '+snapshot.other+' '+l('catatan saldo awal, penyesuaian, atau utang/piutang tidak dihitung dalam total.','opening balances, adjustments, or debt/lending records excluded from totals.'):'')+'</p>';
    const prompt=kind==='unavailable'?l('Cek tidak dapat disimpan di perangkat ini.','This check cannot be saved on this device.'):
      checked?l('Kamu bisa menambah transaksi kapan saja.','You can add records anytime.'):
      l('Ingat kembali tunai, bank, dan e-wallet.','Think back to cash, bank, and e-wallet payments.');
    body.innerHTML='<div class="daily-review-question"><strong>'+question+'</strong><small>'+prompt+'</small></div>'+counts+
      '<div class="daily-review-submit"><button type="button" id="daily-review-confirm" class="btn '+(checked?'soft':'primary')+'" '+(kind==='unavailable'?'disabled':'')+'>'+
      ic(checked?'refresh':'check')+(checked?l('Cek lagi','Check again'):l('Sudah, selesai','Yes, done'))+'</button>'+
      '<button type="button" class="btn soft" id="daily-review-add">'+ic('plus')+l('Tambah transaksi','Add transaction')+'</button></div>'+
      '<button type="button" class="daily-review-link" id="daily-review-view">'+ic('list')+l('Lihat catatan & draf','View records & drafts')+'</button>'+
      '<p id="daily-review-message" class="small muted" aria-live="polite"></p>'+
      '<details class="daily-review-more" id="daily-review-more" '+(showMore?'open':'')+'><summary>'+l('Tanggal lain & opsi','Other dates & options')+'</summary>'+
      '<div class="daily-review-options">'+selectHtml()+detail+
      '<a href="#data" class="btn soft" id="daily-review-import">'+ic('upload')+l('Impor mutasi','Import statement')+'</a>'+
      reminderHtml()+'<p class="small muted">'+l('Cek pribadi disimpan di perangkat, bukan mencocokkan mutasi bank. Catatan baru akan membuka cek kembali.','Your own check is saved on this device, not matched against bank statements. New records reopen the check.')+
      (demo?' '+l('Data contoh terpisah.','Separate demo data.'):'')+'</p></div></details>';
    bindCommon();
    body.querySelector('#daily-review-view').onclick=()=>{if(fresh())viewDay?.(date);};
    body.querySelector('#daily-review-add').onclick=()=>{if(fresh())addDay?.(date);};
    body.querySelector('#daily-review-import').onclick=e=>{if(!fresh())e.preventDefault();};
    const button=body.querySelector('#daily-review-confirm');
    button.onclick=async()=>{
      if(!current()||!fresh()||button.disabled||kind==='unavailable')return;
      button.disabled=true;
      try {
        const latest=await reviewFingerprint(snap(date));
        if(!current()||!fresh())return;
        if(latest!==fingerprint){await draw();message(l('Catatan berubah saat cek. Silakan tinjau lagi.','Records changed during the check. Please review again.'));return;}
        // Scope is checked immediately before setKV; no async gap before namespace capture.
        await setKV(reviewKey(date,shared),checked?null:{version:1,fingerprint:latest});
        if(!current())return;
        await draw();
      }catch{
        if(current()){button.disabled=false;message(l('Cek tidak tersimpan. Coba lagi.','The check could not be saved. Try again.'));}
      }
    };
  }
  draw();
}
