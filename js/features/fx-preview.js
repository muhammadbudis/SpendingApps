// Read-only converter. Never writes ledger data, wallet balances or exchange-rate settings.
import { FX_REFERENCE } from './fx-reference-data.js';
import { locale } from '../core/i18n.js';
function copy(id,en){return locale()==='en-GB'?en:id;}
export function referenceRate(code,now=new Date()){
 const age=(Date.parse(now.toISOString().slice(0,10))-Date.parse(FX_REFERENCE.asOf))/86400000;
 const rate=FX_REFERENCE.rates[code];
 return age>=0&&age<=7&&Number.isFinite(rate)&&rate>0?rate:null;
}
export function estimate(amount,rate){
 if(!Number.isFinite(amount)||amount<=0||!Number.isFinite(rate)||rate<=0)return null;
 const value=amount*rate;return Number.isFinite(value)&&value<=Number.MAX_SAFE_INTEGER?Math.round(value):null;
}
export function fxPreview(){
 const currencies=['USD','SGD','MYR','EUR','JPY','AUD','GBP','SAR','AED','QAR',...Object.keys(FX_REFERENCE.rates).filter(c=>!['USD','SGD','MYR','EUR','JPY','AUD','GBP','IDR'].includes(c))];
 const names=new Intl.DisplayNames([locale()],{type:'currency'});
 return `<details class="wallet-fx"><summary>${copy('Estimasi kurs valas','FX estimate')} <span aria-hidden="true">☷</span></summary>
  <div class="wallet-fx-body"><label class="field"><span>${copy('Mata uang','Currency')}</span><select id="fx-code">${currencies.map(c=>`<option value="${c}">${c} · ${names.of(c)}</option>`).join('')}</select></label>
  <label class="field"><span>${copy('Nominal valas','Foreign amount')}</span><input id="fx-amount" type="text" inputmode="decimal" placeholder="100" autocomplete="off"></label>
  <label class="field" id="fx-manual-field" hidden><span>${copy('Kurs manual (Rp per 1 unit)','Manual rate (IDR per unit)')}</span><input id="fx-manual" type="text" inputmode="decimal" autocomplete="off"></label>
  <small class="muted" id="fx-rate"></small><output id="fx-result" aria-live="polite">—</output>
  <small class="muted">${copy('Estimasi saja, bukan kurs bank. Tidak mengubah saldo. Pembaruan otomatis belum aktif.','Estimate only, not a bank rate. Does not change the balance. Automatic refresh is not active.')}</small>
  <a href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html" target="_blank" rel="noopener noreferrer">ECB · ${FX_REFERENCE.asOf}</a></div></details>`;
}
export function bindFxPreview(root){
 const get=id=>root.querySelector('#'+id),code=get('fx-code'),amount=get('fx-amount'),manual=get('fx-manual');
 if(!code)return;
 const parse=v=>/^\d+(?:[.,]\d+)?$/.test(v.trim())?Number(v.trim().replace(',','.')):NaN;
 const fmt=new Intl.NumberFormat(locale(),{style:'currency',currency:'IDR',maximumFractionDigits:0});
 const draw=()=>{
 const ref=referenceRate(code.value);
 get('fx-manual-field').hidden=ref!==null;
 get('fx-rate').textContent=ref===null?copy('Kurs referensi tidak tersedia atau sudah kedaluwarsa. Isi kurs manual.','Reference rate unavailable or expired. Enter a manual rate.'):copy('Referensi ECB: ','ECB reference: ')+new Intl.NumberFormat(locale(),{maximumFractionDigits:4}).format(ref)+' IDR / '+code.value;
 const result=estimate(parse(amount.value),ref??parse(manual.value));
 get('fx-result').textContent=result===null?'—':fmt.format(result);
 };
 for(const field of [amount,manual])field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();draw();}});
 code.addEventListener('change',()=>{manual.value='';draw();});amount.addEventListener('input',draw);manual.addEventListener('input',draw);draw();
}
