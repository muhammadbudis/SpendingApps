// Presentation-only institution catalog. Wallet names remain the existing IDs;
// no bank connection, external network, or schema changes.
import { esc } from '../core/utils.js';
import { lang } from '../core/i18n.js';
import { ic } from './icons.js';
import { MORE_BANKS, MORE_EWALLETS } from './financial-catalog.js';

const ORIGINAL_BRANDS = [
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
];
const l=(id,en)=>lang==='en'?en:id;
const normalized=name=>String(name??'').normalize('NFKC').trim();
const escRe=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const extra=(items,type)=>items.map(([key,name,aliases])=>[key,name,type,new RegExp('(?:^|[^a-z0-9])(?:'+[name,...aliases].map(escRe).join('|')+')(?:$|[^a-z0-9])','i'),aliases]);
export const FINANCIAL_BRANDS=Object.freeze([...ORIGINAL_BRANDS,...extra(MORE_BANKS,'bank'),...extra(MORE_EWALLETS,'ewallet')]);
const localLogos=new Set([...ORIGINAL_BRANDS.map(b=>b[0]),'allo','astrapay','banten','bcasyariah','bjb','dbs','doku','hibank','jateng','jatim','jenius','kalteng','kaltimtara','krom','motionpay','muamalat','ntb','ocbc','raya','smbc','superbank']);
const byKey = new Map(FINANCIAL_BRANDS.map(b=>[b[0],b]));
const byLabel = new Map(FINANCIAL_BRANDS.map(b=>[normalized(b[1]).toLowerCase(),b]));
export const institutionCount=type=>FINANCIAL_BRANDS.filter(b=>b[2]===type).length;
export const verifiedLogoCount=()=>localLogos.size;
export function financialBrand(name) {
  const text=normalized(name);
  // New wallet names preserve the explicitly selected provider as a visible prefix.
  const primary=text.split(' · ')[0];
  const exact=byLabel.get(primary.toLowerCase());if(exact)return exact;
  if (/\b(?:blu|bca digital)\b/i.test(text)) return byKey.get('blu');
  // Test longer/specialized names before common abbreviations.
  const candidates=FINANCIAL_BRANDS.filter(b=>b[3].test(text)&&!(b[0]==='dana'&&/\bdana\s+(?:darurat|pendidikan|pensiun|tujuan|cadangan|liburan|sosial)\b/i.test(text)));
  return candidates.sort((a,b)=>(b[3].exec(text)?.[0].length||0)-(a[3].exec(text)?.[0].length||0)||b[1].length-a[1].length)[0];
}
export const financialLogo=(name,fallback='')=>{
  const brand=financialBrand(name);
  if(!brand)return fallback;
  // Clean neutral identifier for entries with no verified official mark; never fake a bank logo.
  if(!localLogos.has(brand[0])) return '<span class="financial-logo financial-monogram" aria-hidden="true">'+esc(brand[0].replace(/[^a-z0-9]/gi,'').slice(0,3).toUpperCase())+'</span>';
  return '<span class="financial-logo" aria-hidden="true"><img alt="" src="assets/financial/'+brand[0]+'.png" width="48" height="48"></span>';
};
export function walletNameFromPicker(input){
  const name=normalized(input?.value);
  const selected=byKey.get(input?.dataset.financialProvider);
  if(!name||!selected)return name;
  // Keep the provider visibly attached even when the nickname is edited. No metadata/schema changes.
  if(financialBrand(name)?.[0]===selected[0])return name;
  return selected[1]+' · '+name;
}
export function financialPicker(inputId,{banksOnly=false}={}) {
  const groups=[['bank',l('Bank','Banks')],...(!banksOnly?[['ewallet',l('E-wallet','E-wallets')]]:[])];
  const id=esc(inputId);
  return '<div class="financial-fieldset" data-financial-wrapper="'+id+'">'+(!banksOnly?'<label class="field financial-type-field"><span>'+l('Jenis dompet','Wallet type')+'</span><select data-wallet-type aria-label="'+l('Jenis dompet','Wallet type')+'"><option value="bank">'+l('Rekening bank','Bank account')+'</option><option value="ewallet">E-wallet</option><option value="cash">'+l('Tunai','Cash')+'</option><option value="other">'+l('Lainnya','Other')+'</option></select></label>':'')+
    '<div class="financial-provider-field"><span class="financial-field-label">'+l('Penyedia','Provider')+'</span><details class="financial-picker" data-financial-for="'+id+'"><summary><span class="financial-picker-preview">'+ic('wallet')+'</span><span class="financial-picker-label">'+l('Pilih bank','Choose bank')+'</span>'+ic('list','i picker-list-icon')+'</summary><div class="financial-picker-body">'+
    '<label class="financial-search">'+ic('search')+'<input type="search" autocomplete="off" aria-label="'+l('Cari penyedia','Search providers')+'" placeholder="'+l('Cari nama…','Search name…')+'"></label><div class="financial-options">'+
    groups.map(([type,label])=>'<section class="financial-group" data-provider-group="'+type+'"><h3>'+label+'</h3>'+FINANCIAL_BRANDS.filter(b=>b[2]===type).map(([key,name])=>'<button type="button" class="financial-option" data-brand="'+key+'">'+financialLogo(name,ic('wallet'))+'<span>'+esc(name)+'</span><span class="financial-option-check">'+ic('check')+'</span></button>').join('')+'</section>').join('')+
    '<p class="financial-no-results muted small" hidden>'+l('Tidak ditemukan. Isi nama penyedia sendiri.','Not found. Enter a custom provider name.')+'</p></div><button type="button" class="financial-custom">'+ic('edit')+l('Penyedia lain / isi sendiri','Other / custom provider')+'</button></div></details></div>'+
    (!banksOnly?'<p class="financial-saved-name muted small" aria-live="polite" hidden></p>':'')+'</div>';
}
export function bindFinancialPickers(root) {
  root.querySelectorAll('[data-financial-for]').forEach(picker=>{
    if(picker.dataset.bound)return;picker.dataset.bound='1';
    const input=root.querySelector('#'+CSS.escape(picker.dataset.financialFor));
    if(!input) return;
    const wrapper=picker.closest('.financial-fieldset'), typePicker=wrapper.querySelector('[data-wallet-type]');
    const search=picker.querySelector('input[type=search]'), summary=picker.querySelector('summary');
    const label=picker.querySelector('.financial-picker-label'), savedName=wrapper.querySelector('.financial-saved-name');
    const options=[...picker.querySelectorAll('[data-brand]')];
    let type=typePicker?.value||'bank';
    // Existing names/labels on edit are reflected without mutating them.
    const existing=financialBrand(input.value);
    if(typePicker&&existing){type=existing[2];typePicker.value=type;}
    const update=()=>{
      const found=byKey.get(input.dataset.financialProvider)||financialBrand(input.value);const brand=found?.[2]===type?found:null;
      picker.querySelector('.financial-picker-preview').innerHTML=financialLogo(brand?.[1]||input.value,ic('wallet'));
      label.textContent=brand?brand[1]:(type==='ewallet'?l('Pilih e-wallet','Choose e-wallet'):l('Pilih bank','Choose bank'));
      options.forEach(b=>{const chosen=brand?.[0]===b.dataset.brand;b.classList.toggle('is-selected',chosen);b.setAttribute('aria-pressed',String(chosen));});
      if(savedName){const name=walletNameFromPicker(input);savedName.hidden=!name||name===normalized(input.value);savedName.textContent=l('Nama tersimpan: ','Saved name: ')+name;}
    };
    const filter=()=>{
      const q=normalized(search.value).toLowerCase().replace(/\s+/g,'');
      options.forEach(b=>{const brand=byKey.get(b.dataset.brand);b.hidden=brand[2]!==type||!(brand[1].toLowerCase().replace(/\s+/g,'').includes(q)||brand[0].includes(q)||brand[3].test(search.value)||brand[4]?.some(alias=>alias.toLowerCase().replace(/\s+/g,'').includes(q)));});
      picker.querySelectorAll('.financial-group').forEach(g=>g.hidden=!g.querySelector('button:not([hidden])'));
      picker.querySelector('.financial-no-results').hidden=options.some(b=>!b.hidden);
    };
    input.addEventListener('input',update); search.addEventListener('input',filter);
    const chooseType=()=>{
      const old=byKey.get(input.dataset.financialProvider);if(old&&normalized(input.value)===old[1])input.value='';
      type=typePicker?.value||'bank';delete input.dataset.financialProvider;
      picker.open=false;search.value='';
      // Cash and other wallets have no institution. Keep manually-entered names intact when choosing a type.
      wrapper.querySelector('.financial-provider-field').hidden=!['bank','ewallet'].includes(type);
      if (type==='cash'&&!input.value.trim())input.value=l('Tunai','Cash');
      update();filter();
    };
    typePicker?.addEventListener('change',chooseType);
    search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const match=options.find(b=>!b.hidden);if(match)match.click();}});
    options.forEach(b=>b.addEventListener('click',()=>{
      const brand=byKey.get(b.dataset.brand);
      if(typePicker)input.dataset.financialProvider=brand[0];
      input.value=brand[1];input.dispatchEvent(new Event('input',{bubbles:true}));
      picker.open=false;search.value='';filter();summary.focus();
    }));
    picker.querySelector('.financial-custom').addEventListener('click',()=>{delete input.dataset.financialProvider;picker.open=false;update();input.focus();});
    picker.addEventListener('keydown',e=>{if(e.key==='Escape'&&picker.open){e.preventDefault();e.stopPropagation();picker.open=false;summary.focus();}});
    picker.addEventListener('toggle',()=>{if(picker.open)search.focus();});
    update();filter();
  });
}
