import { t as tr, lang } from '../core/i18n.js';
import { renderHome } from '../pages/home.js';
import { openTxSheet } from '../pages/transaction-form.js';
import { ic } from '../ui/icons.js';
let dismissed=false;
export function renderDemoHome(page){
  // Use the actual dashboard, including its quick entry, spending guide and weekly insights.
  renderHome(page);
  if(dismissed)return;
  page.querySelector('#safe-spend-card')?.insertAdjacentHTML('afterend','<section class="demo-tip">'+ic('spark')+'<div><b>'+tr('Coba catat pemasukan pertamamu')+'</b><p>'+(lang==='en'?'Use sample amounts.':'Gunakan angka contoh.')+'</p></div><button class="btn" id="try-income">'+tr('Coba sekarang')+'</button><button id="skip-tip" aria-label="'+tr('Tutup panduan')+'">'+ic('close')+'</button></section>');
  page.querySelector('#try-income').onclick=()=>{
    dismissed=true;
    openTxSheet(null,{mode:'income',wallet:'Bank utama',category:'Pemasukan',subcategory:'Gaji',amount:3500000});
  };
  page.querySelector('#skip-tip').onclick=()=>{
    dismissed=true;
    page.querySelector('.demo-tip')?.remove();
  };
}
