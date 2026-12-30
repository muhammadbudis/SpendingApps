// Presentation-only institution catalog. Wallet names remain the existing IDs;
// no bank connection, external network, or schema changes.
import { esc } from '../core/utils.js';
import { lang } from '../core/i18n.js';
import { ic } from './icons.js';

export const FINANCIAL_BRANDS = Object.freeze([
  ['bca','BCA','bank',/\b(?:bca|mybca)\b/i],
  ['bsi','BSI','bank',/\b(?:bsi|bank syariah indonesia)\b/i],
  ['mandiri','Mandiri','bank',/\b(?:mandiri|livin)\b/i],
  ['bri','BRI','bank',/\b(?:bri|brimo)\b/i],
  ['bni','BNI','bank',/\b(?:bni|wondr)\b/i],
  ['btn','BTN','bank',/\bbtn\b/i],
  ['cimb','CIMB Niaga','bank',/\b(?:cimb(?: niaga)?|octo)\b/i],
  ['jago','Bank Jago','bank',/\b(?:bank jago|jago)\b/i],
  ['seabank','SeaBank','bank',/\bsea\s*bank\b/i],
  ['blu','blu by BCA Digital','bank',/\b(?:blu|bca digital)\b/i],
  ['permata','PermataBank','bank',/\bpermata(?:bank)?\b/i],
  ['danamon','Danamon','bank',/\bdanamon\b/i],
  ['gopay','GoPay','ewallet',/\bgo\s*pay\b/i],
  ['dana','DANA','ewallet',/\bdana\b/i],
  ['ovo','OVO','ewallet',/\bovo\b/i],
  ['shopeepay','ShopeePay','ewallet',/\b(?:shopee\s*pay|spay)\b/i],
  ['linkaja','LinkAja','ewallet',/\blink\s*aja\b/i],
]);
const l=(id,en)=>lang==='en'?en:id;
const normalized=name=>String(name??'').normalize('NFKC').trim();
export function financialBrand(name) {
  const text=normalized(name);
  // Digital BCA must not be mistaken for BCA; generic "dana darurat" is not DANA.
  if (/\b(?:blu|bca digital)\b/i.test(text)) return FINANCIAL_BRANDS.find(b=>b[0]==='blu');
  return FINANCIAL_BRANDS.find(b=>b[3].test(text) && (b[0]!=='dana'||! /\bdana\s+(?:darurat|pendidikan|pensiun|tujuan|cadangan|liburan|sosial)\b/i.test(text)));
}
export const financialLogo=(name,fallback='')=>{
  const brand=financialBrand(name);
  return brand?'<span class="financial-logo" aria-hidden="true"><img alt="" src="assets/financial/'+brand[0]+'.png" width="48" height="48"></span>':fallback;
};
export function financialPicker(inputId,{banksOnly=false}={}) {
  const groups=[['bank',l('Bank','Banks')],...(!banksOnly?[['ewallet',l('E-wallet','E-wallets')]]:[])];
  return '<details class="financial-picker" data-financial-for="'+esc(inputId)+'"><summary><span class="financial-picker-preview">'+ic('wallet')+'</span><span class="financial-picker-label">'+(banksOnly?l('Pilih bank','Choose bank'):l('Pilih bank atau e-wallet','Choose bank or e-wallet'))+'</span>'+ic('list','i picker-list-icon')+'</summary><div class="financial-picker-body">'+
    '<label class="financial-search">'+ic('search')+'<input type="search" autocomplete="off" aria-label="'+l('Cari bank atau e-wallet','Search banks or e-wallets')+'" placeholder="'+l('Cari nama…','Search name…')+'"></label>'+(!banksOnly?'<div class="financial-tabs" aria-label="'+l('Jenis penyedia','Provider type')+'"><button type="button" data-financial-type="all" aria-pressed="true">'+l('Semua','All')+'</button><button type="button" data-financial-type="bank" aria-pressed="false">Bank</button><button type="button" data-financial-type="ewallet" aria-pressed="false">E-wallet</button></div>':'')+'<div class="financial-options">'+
    groups.map(([type,label])=>'<section class="financial-group"><h3>'+label+'</h3>'+FINANCIAL_BRANDS.filter(b=>b[2]===type).map(([key,name])=>'<button type="button" class="financial-option" data-brand="'+key+'">'+financialLogo(name)+'<span>'+esc(name)+'</span><span class="financial-option-check">'+ic('check')+'</span></button>').join('')+'</section>').join('')+
    '<p class="financial-no-results muted small" hidden>'+l('Tidak ditemukan. Ketik nama sendiri di bawah.','Not found. Enter your own name below.')+'</p></div><button type="button" class="financial-custom">'+ic('edit')+l('Nama lain / isi sendiri','Other / custom name')+'</button></div></details>';
}
export function bindFinancialPickers(root) {
  root.querySelectorAll('[data-financial-for]').forEach(picker=>{
    const input=root.querySelector('#'+CSS.escape(picker.dataset.financialFor));
    if(!input) return;
    const search=picker.querySelector('input[type=search]'), summary=picker.querySelector('summary');
    const label=picker.querySelector('.financial-picker-label'), initial=label.textContent;
    const options=[...picker.querySelectorAll('[data-brand]')];
    let type='all';
    const tabs=[...picker.querySelectorAll('[data-financial-type]')];
    const update=()=>{
      const brand=financialBrand(input.value);
      picker.querySelector('.financial-picker-preview').innerHTML=financialLogo(input.value,ic('wallet'));
      label.textContent=brand?brand[1]:initial;
      options.forEach(b=>b.classList.toggle('is-selected',brand?.[0]===b.dataset.brand));
    };
    const filter=()=>{
      const q=normalized(search.value).toLowerCase().replace(/\s+/g,'');
      options.forEach(b=>{const brand=FINANCIAL_BRANDS.find(x=>x[0]===b.dataset.brand);b.hidden=(type!=='all'&&brand[2]!==type)||!(brand[1].toLowerCase().replace(/\s+/g,'').includes(q)||brand[0].includes(q)||brand[3].test(search.value));});
      picker.querySelectorAll('.financial-group').forEach(g=>g.hidden=!g.querySelector('button:not([hidden])'));
      picker.querySelector('.financial-no-results').hidden=options.some(b=>!b.hidden);
    };
    input.addEventListener('input',update); search.addEventListener('input',filter);
    tabs.forEach(tab=>tab.addEventListener('click',()=>{type=tab.dataset.financialType;tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===tab)));filter();}));
    search.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault();});
    options.forEach(b=>b.addEventListener('click',()=>{
      const brand=FINANCIAL_BRANDS.find(x=>x[0]===b.dataset.brand);
      input.value=brand[1];input.dispatchEvent(new Event('input',{bubbles:true}));
      picker.open=false;search.value='';type='all';tabs.forEach(t=>t.setAttribute('aria-pressed',String(t.dataset.financialType==='all')));filter();summary.focus();
    }));
    picker.querySelector('.financial-custom').addEventListener('click',()=>{picker.open=false;input.focus();});
    picker.addEventListener('keydown',e=>{if(e.key==='Escape'&&picker.open){e.preventDefault();e.stopPropagation();picker.open=false;summary.focus();}});
    update();
  });
}
