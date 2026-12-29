// Home reconciliation: all checks are user assertions, never a claim of a balanced bank account.
import { lang,locale } from '../core/i18n.js';
import { isHidden,money,shiftDay,today } from '../core/format.js';
import { state } from '../core/state.js';
import { getKV,setKV,workspaceKey } from '../core/db.js';
import { sessionId } from '../services/cloud.js';
import { demo } from '../config/demo.js';
import { esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { reviewDays,reviewSnapshot,reviewFingerprint,reviewStatus,reviewKey,allChecked,dailyReviewCalendar } from './daily-review-model.js';

const l=(id,en)=>lang==='en'?en:id;
const dateLabel=date=>new Date(date+'T12:00:00').toLocaleDateString(locale(),{weekday:'short',day:'numeric',month:'short'});
const checkCopy=()=>[
  ['cash',l('Tunai','Cash'),l('Cek uang tunai dan struk fisik.','Check cash and paper receipts.')],
  ['digital',l('QRIS / e-wallet','QRIS / e-wallet'),l('Cek bukti pembayaran digital.','Check digital payment receipts.')],
  ['transfer',l('Transfer bank','Bank transfers'),l('Cek uang masuk dan keluar bank.','Check bank inflows and outflows.')],
  ['drafts',l('Kotak masuk & impor','Inbox & imports'),l('Tinjau draf atau mutasi yang belum dicatat.','Review drafts or statements not yet recorded.')]
];
const statusCopy=key=>({
  loading:l('Memuat cek lokal','Loading local check'),
  open:l('Belum ditinjau','Not reviewed'),
  reviewed:l('Sudah kamu tinjau','Reviewed by you'),
  changed:l('Catatan berubah - tinjau lagi','Records changed - review again'),
  unavailable:l('Cek belum tersedia','Check unavailable')
})[key];
export function dailyReviewCard() {
  return '<section class="card daily-review" id="daily-review" aria-labelledby="daily-review-title">'+
    '<details id="daily-review-details"><summary><span class="daily-review-mark">'+ic('check')+'</span>'+
    '<span class="daily-review-head"><strong id="daily-review-title">'+l('Tutup hari · Cek transaksi','Close your day · Review records')+'</strong>'+
    '<small>'+l('Luangkan sebentar untuk mengecek catatan yang mungkin terlewat.','Take a moment to check for any records you may have missed.')+'</small></span>'+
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
  let chosen=anchor, revision=0;
  const alive=()=>card.isConnected&&workspaceKey()===scope&&sessionId()===session&&state.sharedWorkspace===shared;
  const fresh=()=>alive()&&today()===anchor;
  const snap=date=>reviewSnapshot(state.items,date,{shared,privateWallets:state.privateWallets});
  const message=txt=>{const p=body.querySelector('#daily-review-message');if(p)p.textContent=txt;};
  const setStatus=key=>{status.textContent=(chosen!==anchor?dateLabel(chosen)+" · ":"")+statusCopy(key);status.dataset.state=key;};
  const selectHtml=()=>'<label class="daily-review-date">'+l('Tanggal yang ditinjau','Review date')+
    '<select id="daily-review-date">'+days.map((d,i)=>'<option value="'+d+'" '+(d===chosen?'selected':'')+'>'+
    esc((i===0?l('Hari ini','Today')+' · ':i===1?l('Kemarin','Yesterday')+' · ':'')+dateLabel(d))+'</option>').join('')+'</select></label>';
  const reminderHtml=()=>'<div class="daily-review-reminder"><div><strong>'+l('Ingat jam 20.00','Reminder at 8 PM')+'</strong>'+
    '<small>'+l('Unduh pengingat kalender harian, mulai besok. Pengingat berjalan jika kamu mengimpor file ke kalender; bukan push Ragad.','Download a daily calendar reminder starting tomorrow. It works after importing the file into your calendar; it is not a Ragad push alert.')+'</small></div>'+
    '<button type="button" class="btn soft" id="daily-review-remind">'+ic('calendar')+l('Unduh .ics','Download .ics')+'</button></div>';
  const bindCommon=()=>{
    body.querySelector('#daily-review-date').onchange=e=>{if(alive()&&days.includes(e.target.value)){chosen=e.target.value;draw();}};
    body.querySelector('#daily-review-remind').onclick=()=>{if(fresh())downloadReminder(anchor);else message(l('Hari telah berganti. Buka ulang Beranda.','The date changed. Reopen Home.'));};
  };
  async function draw() {
    if(!alive())return;
    const token=++revision,date=chosen;
    const current=()=>alive()&&token===revision&&chosen===date;
    body.innerHTML=selectHtml()+'<p class="small muted">'+l('Memeriksa catatan lokal.','Checking local records.')+'</p>';
    body.querySelector('#daily-review-date').onchange=e=>{if(alive()&&days.includes(e.target.value)){chosen=e.target.value;draw();}};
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
    const counts=hidden?'<p class="daily-review-notice">'+l('Nominal dan jumlah catatan disembunyikan.','Amounts and record counts are hidden.')+'</p>':
      !snapshot.accurate?'<p class="daily-review-notice">'+l('Terlalu banyak catatan untuk ditinjau dengan aman. Buka transaksi.','Too many records to review safely. Open transactions.')+'</p>':
      '<div class="daily-review-totals"><div><small>'+l('Pemasukan tercatat','Recorded income')+'</small><strong>'+money(snapshot.income)+'</strong></div>'+
      '<div><small>'+l('Pengeluaran tercatat','Recorded expenses')+'</small><strong>'+money(snapshot.expense)+'</strong></div>'+
      '<div><small>'+l('Transfer tercatat','Recorded transfers')+'</small><strong>'+money(snapshot.transfer)+'</strong></div></div>'+
      '<p class="small muted">'+(snapshot.count?String(snapshot.count)+' '+l('catatan pada tanggal ini.','records on this date.') : l('Belum ada catatan. Ini tidak membuktikan bahwa tidak ada transaksi.','No records yet. This does not prove there were no transactions.'))+
      (snapshot.other?' '+snapshot.other+' '+l('catatan saldo awal, penyesuaian, atau utang dan piutang tidak masuk total di atas.','opening balances, adjustments, or debt and lending records excluded from the totals above.'):'')+'</p>';
    const checked=kind==='reviewed';
    const checkboxHtml=checkCopy().map(([key,title,desc])=>'<label class="daily-review-check"><input type="checkbox" value="'+key+'" '+(checked?'checked disabled':'')+'><span><b>'+title+'</b><small>'+desc+'</small></span></label>').join('');
    const statusNote=kind==='changed'?l('Ada perubahan pada catatan sejak cek terakhir. Tinjau lagi sebelum menandai selesai.','Records changed since your last check. Review again before marking done.'):
      checked?l('Cek ini adalah konfirmasimu sendiri untuk catatan saat itu, bukan jaminan semua transaksi sudah tercatat.','This is your own confirmation of the records at that time, not a guarantee that every transaction was recorded.'):
      kind==='unavailable'?l('Cek belum bisa disimpan di perangkat ini. Tinjau catatan secara manual.','This check cannot be saved on this device. Review records manually.'):
      l('Centang setiap sumber setelah diperiksa, termasuk jika memang tidak ada transaksi.','Tick each source only after reviewing it, including when there were no transactions.');
    body.innerHTML=selectHtml()+counts+
      '<div class="daily-review-actions"><button type="button" class="btn soft" id="daily-review-view">'+ic('list')+l('Lihat transaksi & kotak masuk','View transactions & inbox')+'</button>'+
      '<button type="button" class="btn soft" id="daily-review-add">'+ic('plus')+l('Tambah catatan','Add record')+'</button>'+
      '<a href="#data" class="btn soft" id="daily-review-import">'+ic('upload')+l('Impor mutasi','Import statement')+'</a></div>'+
      '<p class="small muted">'+l('Hanya buku pada ruang aktif ini. Ragad tidak mengetahui aktivitas bank yang belum dicatat atau jumlah draf dari aplikasi lain.','Current workspace records only. Ragad cannot see unrecorded bank activity or draft totals from other apps.')+'</p>'+
      '<fieldset class="daily-review-checks" '+(kind==='unavailable'?'disabled':'')+'><legend>'+l('Saya telah memeriksa','I have checked')+'</legend>'+checkboxHtml+'</fieldset>'+
      '<p class="daily-review-notice">'+statusNote+'</p>'+
      '<div class="daily-review-submit"><button type="button" id="daily-review-confirm" class="btn '+(checked?'soft':'primary')+'" '+(checked?'':'disabled')+'>'+ic(checked?'refresh':'check')+(checked?l('Buka cek kembali','Reopen check'):l('Tandai sudah ditinjau','Mark as reviewed'))+'</button>'+
      '<small>'+l('Disimpan di perangkat untuk ruang ini, bukan disinkronkan.','Saved on this device for this workspace, not synced.')+(demo?' '+l('Data contoh terpisah.','Separate demo data.'):'')+'</small></div>'+
      '<p id="daily-review-message" class="small muted" aria-live="polite"></p>'+reminderHtml();
    bindCommon();
    body.querySelector('#daily-review-view').onclick=()=>{if(fresh())viewDay?.(date);};
    body.querySelector('#daily-review-add').onclick=()=>{if(fresh())addDay?.(date);};
    body.querySelector('#daily-review-import').onclick=e=>{if(!fresh())e.preventDefault();};
    const button=body.querySelector('#daily-review-confirm'),fields=body.querySelector('.daily-review-checks');
    const verified=()=>allChecked([...fields.querySelectorAll('input:checked')].map(input=>input.value));
    fields.onchange=()=>{if(!checked)button.disabled=!verified()||kind==='unavailable';};
    button.onclick=async()=>{
      if(!current()||!fresh()||button.disabled||(!checked&&!verified()))return;
      button.disabled=true;fields.disabled=true;
      try {
        const latest=await reviewFingerprint(snap(date));
        if(!current()||!fresh())return;
        if(latest!==fingerprint){await draw();message(l('Catatan berubah saat cek. Silakan tinjau lagi.','Records changed during the check. Please review again.'));return;}
        // Scope is checked immediately before setKV; no async gap before namespace capture.
        await setKV(reviewKey(date,shared),checked?null:{version:1,fingerprint:latest});
        if(!current())return;
        await draw();
      }catch{
        if(current()){button.disabled=false;fields.disabled=false;message(l('Cek tidak tersimpan. Coba lagi.','The check could not be saved. Try again.'));}
      }
    };
  }
  draw();
}
