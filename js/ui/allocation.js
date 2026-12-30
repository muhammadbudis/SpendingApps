import { lang, t as tr } from '../core/i18n.js';
import { money, isHidden } from '../core/format.js';
import { isExpense } from '../core/state.js';
import { esc } from '../core/utils.js';

const l=(id,en)=>lang==='en'?en:id;
// One source for compact and full views; preserve the existing denominator.
function breakdown(items) {
  const totals = new Map([['Kebutuhan', 0], ['Keinginan', 0], ['Tabungan', 0]]);
  for (const item of items) {
    const key = item.category;
    if (!totals.has(key)) continue;
    if (key === 'Tabungan' ? item.type === 'transfer' : isExpense(item)) {
      totals.set(key, totals.get(key) + item.amount);
    }
  }
  const total = [...totals.values()].reduce((a,b)=>a+b,0);
  return {total,rows:[...totals].map(([key,value])=>({key,value,share:total?100*value/total:0}))};
}
const track=(data,hidden)=>'<span class="allocation-track" aria-hidden="true">'+(hidden?'':data.rows.map(({key,share})=>'<i data-g="'+key+'" style="width:'+share+'%"></i>').join(''))+'</span>';
const percent=(row,data,hidden)=>hidden?'&#8226;&#8226;':data.total?Math.round(row.share)+'%':'-';
const basis=()=>l('Persentase dihitung dari pengeluaran Kebutuhan dan Keinginan ditambah transfer Tabungan. Kategori dan jenis transaksi lain tidak dihitung.','Percentages use Needs and Wants expenses plus Savings transfers. Other categories and transaction types are excluded.');
export function allocation(items, {explain=false,heading=true,scope=''}={}) {
  const data=breakdown(items),hidden=isHidden();
  return '<section class="allocation'+(heading?' card':' allocation-inline')+'">'+
    (heading?'<h2>'+tr('Alokasi tiga kategori')+'</h2>':'')+
    (scope?'<p class="allocation-scope muted small">'+esc(scope)+'</p>':'')+
    track(data,hidden)+
    '<dl>'+data.rows.map(row=>'<div data-g="'+row.key+'"><dt>'+tr(row.key)+'</dt><dd>'+money(row.value)+'</dd><dd>'+percent(row,data,hidden)+'</dd></div>').join('')+'</dl>'+
    (explain?'<p class="allocation-basis muted small">'+basis()+'</p>':'')+
    (!data.total&&!hidden?'<p class="allocation-empty muted small">'+l('Belum ada transaksi dalam tiga kategori ini.','No transactions in these three categories yet.')+'</p>':'')+
    '</section>';
}
