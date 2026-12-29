import { catalog, planPageLink, COIN_PACKS } from './config/catalog.js';
import { plans } from './config/edition.js';

const field = id => document.getElementById('trial-' + id);
const rupiah = value => 'Rp' + value.toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'id-ID');
const entries = [];

// Display-only launch offer while paid checkout is closed.
const launchPrices = { basic: catalog.basic.launch, premium: catalog.premium.launch };
function renderPrices() {
  for (const price of document.querySelectorAll('[data-price]')) {
    price.textContent = rupiah(launchPrices[price.dataset.price] ?? plans[price.dataset.price].price);
  }
  for (const card of document.querySelectorAll('[data-coin-pack]')) {
    const pack=COIN_PACKS.find(p=>p.id===card.dataset.coinPack);
    if(!pack)continue;
    card.querySelector('[data-coin-count]').textContent=pack.coins.toLocaleString(document.documentElement.lang==='en'?'en-US':'id-ID')+(document.documentElement.lang==='en'?' coins':' koin');
    card.querySelector('[data-coin-price]').textContent=rupiah(pack.price);
  }
}
renderPrices();

function renderWallet() {
  const expense = entries.reduce((total, item) => total + item.amount, 0);
  const groceries = entries.filter(item => item.kind === 'Belanja').reduce((total, item) => total + item.amount, 0);
  const remaining = 500000 - groceries;
  field('balance').textContent = rupiah(1000000 - expense);
  document.querySelector('[data-expense]').textContent = rupiah(expense);
  for (const el of document.querySelectorAll('[data-budget]')) {
    el.textContent = document.documentElement.lang === 'en' ? rupiah(Math.abs(remaining)) + (remaining < 0 ? ' over budget' : ' left') : (remaining < 0 ? 'Melebihi anggaran ' : 'Sisa ') + rupiah(Math.abs(remaining));
  }
  field('next').hidden = entries.length === 0;
  field('pace').textContent = rupiah(Math.floor(Math.max(0, remaining) / 7));
  document.querySelector('.lp-live-budget progress').value = groceries;
  updateFitrah();
}

function record(kind, amount) {
  entries.push({ kind, amount });
  const row = document.createElement('li');
  row.textContent = landingText(kind) + ' · ' + rupiah(amount);
  field('history').prepend(row);
  renderWallet();
}
field('form').addEventListener('submit', event => {
  event.preventDefault();
  record(field('kind').value, field('amount').valueAsNumber);
});

function updateFitrah() {
  const inputs = [field('people'), field('rate')];
  const valid = inputs.every(input => input.value && input.validity.valid);
  const balance = entries.reduce((left, entry) => left - entry.amount, 1000000);
  field('after').textContent = valid ? rupiah(balance - inputs[0].valueAsNumber * inputs[1].valueAsNumber) : '—';
  document.getElementById('record-fitrah').disabled = !valid;
  field('total').textContent = valid ? rupiah(inputs[0].valueAsNumber * inputs[1].valueAsNumber) : landingText('Periksa jumlah orang dan nilai per orang.');
}
for (const id of ['people', 'rate']) field(id).addEventListener('input', updateFitrah);
document.getElementById('record-fitrah').addEventListener('click', () => {
  record('Zakat fitrah', field('people').valueAsNumber * field('rate').valueAsNumber);
  field('history').scrollIntoView({ block: 'center' });
});
field('reset').addEventListener('click', () => {
  entries.length = 0;
  field('form').reset();
  field('history').replaceChildren();
  for (const id of ['people', 'rate']) field(id).value = field(id).defaultValue;
  updateFitrah();
  renderWallet();
});

const dialog = document.getElementById('order-detail');
function selectPlan(plan) {
  const card = document.querySelector(`[data-order="${plan}"]`).closest('article');
  const price = card.querySelector('.lp-plan-price').textContent;
  document.getElementById('order-name').textContent = 'Ragad ' + plan;
  document.getElementById('order-price').textContent = price;
  document.getElementById('order-description').textContent = landingText(plan === 'Premium'
    ? 'Termasuk fitur Basic, Zakat & Kebaikan, AI Ragad berbasis koin, agenda keluarga dan otomasi. Telegram segera hadir, tidak termasuk manfaat pembelian saat ini.'
    : 'Untuk mencatat belanja, mengatur anggaran, dan memantau tabungan keluarga.');
  dialog.dataset.selected = plan;
  document.getElementById('order-interest').href = planPageLink(plan, 'waitlist');
  for (const button of dialog.querySelectorAll('[data-plan]')) {
    button.setAttribute('aria-pressed', String(button.dataset.plan === plan));
  }
}
for (const button of document.querySelectorAll('[data-order]')) {
  button.onclick = () => { selectPlan(button.dataset.order); dialog.showModal(); };
}
for (const button of dialog.querySelectorAll('[data-plan]')) {
  button.onclick = () => selectPlan(button.dataset.plan);
}

document.addEventListener('landing-language-change', () => {
  renderPrices();
  const rows = field('history').children;
  entries.forEach(({kind, amount}, i) => {
    rows[entries.length - 1 - i].textContent = landingText(kind) + ' · ' + rupiah(amount);
  });
  renderWallet();
  if (dialog.open) selectPlan(dialog.dataset.selected);
});
renderWallet();

// The lightweight live simulator is the landing motion centerpiece. The
// optional video remains manual so visiting the page does not download it.
const film = document.querySelector('.lp-film video');
if (film && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && !film.paused) film.pause();
  }, { threshold: 0 });
  observer.observe(film);
}

// Volatile example only. No storage, account calls or analytics.
// Values are whole rupiah: accept ungrouped digits, Indonesian dots or English commas.
const inputs = Array.from(document.querySelectorAll('.pay-fields input'));
const costs = Array.from(document.querySelectorAll('[data-cost]'));
const textAt = (id, value) => { document.getElementById(id).textContent = value; };
const enabled = button => button.getAttribute('aria-pressed') === 'true';
function parseBudgetField(input, i) {
  const raw = input.value.trim();
  if (i === 1) {
    return /^\d{1,2}$/.test(raw) && +raw >= 1 && +raw <= 31 ? +raw : null;
  }
  // Do not turn a negative, fractional, or non-numeric pasted value into a different amount.
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+)$/.test(raw)) return null;
  const digits = raw.replace(/[.,]/g, '');
  if (digits.length > 11) return null;
  return Number(digits);
}
function formatBudgetField(input, i) {
  const value = parseBudgetField(input, i);
  if (value !== null) input.value = value.toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'id-ID');
}
const presets = Array.from(document.querySelectorAll('[data-salary-preset]'));
const allocation = document.getElementById('allocation-figure');
function paintAllocation(income, values, included, invalid) {
  if (!allocation) return;
  const en = document.documentElement.lang === 'en';
  const chosen = [2,3,4,5].map(i => included.some(b=>Number(b.dataset.field)===i) ? values[i] : 0);
  const segments = [...allocation.querySelectorAll('[data-allocation]')];
  if (invalid) {
    allocation.dataset.state='invalid';
    segments.forEach(r=>{r.setAttribute('x','0');r.setAttribute('width','0');});
    textAt('allocation-amount','-');
    return;
  }
  const total = chosen.reduce((sum,n)=>sum+n,0);
  const remaining = Math.max(0,income-total);
  const denom = Math.max(income,total,1);
  allocation.dataset.state=total>income?'deficit':'ok';
  let x=0;
  [...chosen,remaining].forEach((value,i)=>{
    const w=Math.min(1000-x,Math.max(0,value/denom*1000));
    segments[i].setAttribute('x',String(x));
    segments[i].setAttribute('width',String(w));
    x+=w;
  });
  const summary = total>income
    ? (en?'Allocations exceed income':'Alokasi melebihi gaji')
    : rupiah(total)+(en?' allocated':' dialokasikan');
  textAt('allocation-amount',summary);
}
const flowMotion = document.getElementById('flow-motion');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
function playFlow() {
  if (!flowMotion || prefersReducedMotion.matches) return;
  flowMotion.classList.remove('is-playing');
  void flowMotion.offsetWidth;
  flowMotion.classList.add('is-playing');
}
if (flowMotion) {
  flowMotion.dataset.ready = 'true';
  document.getElementById('flow-replay')?.addEventListener('click', playFlow);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        playFlow();
        observer.disconnect();
      }
    }, {threshold:.35});
    observer.observe(flowMotion);
  }
}
function paintFlow(income, values, included, invalid, days) {
  if (!flowMotion) return;
  const en = document.documentElement.lang === 'en';
  const active = index => included.some(b => Number(b.dataset.field) === index);
  textAt('flow-income', income === null ? '-' : rupiah(income));
  [2,3,4,5].forEach(i => {
    const bucket = flowMotion.querySelector('[data-flow-bucket="'+i+'"]');
    bucket.dataset.excluded = String(!active(i));
    textAt('flow-'+i, !active(i) ? rupiah(0) : values[i] === null ? '-' : rupiah(values[i]));
  });
  const remaining = invalid ? null : income - included.reduce((sum,b)=>sum+values[Number(b.dataset.field)],0);
  const state = invalid ? 'invalid' : remaining < 0 ? 'deficit' : 'ok';
  flowMotion.dataset.state = state;
  textAt('flow-left', invalid ? '-' : remaining < 0 ? (en?'Short by ':'Kurang ')+rupiah(-remaining) : (en?'Remaining ':'Sisa ')+rupiah(remaining));
  textAt('flow-daily', invalid ? '-' : rupiah(Math.floor(Math.max(0,remaining)/days)));
  textAt('flow-result-label', en?'Estimated per day':'Estimasi per hari');
  textAt('flow-days', days===null ? '-' : days+(en?(days===1?' day until payday':' days until payday'):' hari sampai gajian'));
  document.getElementById('flow-ring').setAttribute('stroke-dasharray', (invalid||income<=0 ? 0 : Math.min(100,Math.max(0,remaining)/income*100))+' 100');
}
function paintBudget() {
  const en = document.documentElement.lang === 'en';
  const values = inputs.map(parseBudgetField);
  const [income, days] = values;
  const included = costs.filter(enabled);
  const invalidMoney = income === null || included.some(b => values[Number(b.dataset.field)] === null);
  const excluded = costs.some(b => !enabled(b));
  presets.forEach(button => button.setAttribute('aria-pressed',String(income!==null&&Number(button.dataset.salaryPreset)===income)));
  paintAllocation(income, values, included, invalidMoney || days===null);
  paintFlow(income, values, included, invalidMoney || days===null, days);
  const result = document.getElementById('pay-result');
  const warning = document.getElementById('pay-warning');
  inputs.forEach((input, i) => {
    const includedField = i < 2 || included.some(b => Number(b.dataset.field) === i);
    input.setAttribute('aria-invalid', String(includedField && values[i] === null));
    if (input !== document.activeElement) formatBudgetField(input, i);
  });
  textAt('salary-value', income === null ? '—' : rupiah(income));
  textAt('pay-caption', en ? 'Example · Toggle allocations to compare scenarios' : 'Simulasi · Ketuk pos untuk membandingkan skenario');
  costs.forEach(b => {
    const i = Number(b.dataset.field);
    b.querySelector('span').textContent = values[i] === null ? '—' : '−' + rupiah(values[i]);
    inputs[i].classList.toggle('excluded', !enabled(b));
  });
  warning.hidden = !excluded;
  warning.textContent = excluded ? (en ? 'Some allocations are excluded. Include every unpaid commitment before spending.' : 'Ada pos yang tidak dihitung. Sertakan semua kewajiban yang belum dibayar sebelum belanja.') : '';
  textAt('daily-label', en ? 'Estimated per day' : 'Estimasi per hari');
  if (invalidMoney || days === null) {
    result.dataset.state = 'invalid';
    textAt('daily-value', '—');
    textAt('per-day', '—');
    textAt('left-summary', invalidMoney
      ? (en ? 'Enter whole, non-negative rupiah amounts (0 is allowed).' : 'Isi nominal rupiah bulat, tidak negatif (boleh 0).')
      : (en ? 'Enter 1–31 days until payday.' : 'Isi 1–31 hari sampai gajian.'));
    return;
  }
  const left = income - included.reduce((total, b) => total + values[Number(b.dataset.field)], 0);
  const deficit = left < 0;
  const daily = Math.floor(Math.max(0, left) / days);
  result.dataset.state = deficit ? 'deficit' : 'ok';
  textAt('daily-value', rupiah(daily));
  textAt('left-summary', deficit
    ? (en ? 'Allocations exceed income · daily limit Rp0' : 'Alokasi melebihi gaji · batas harian Rp0')
    : (en ? 'Remaining ' : 'Sisa ') + rupiah(left) + (en ? ' for ' : ' untuk ') + days + (en ? (days === 1 ? ' day' : ' days') : ' hari'));
  textAt('per-day', deficit ? (en ? 'Short by ' : 'Kurang ') + rupiah(-left) : rupiah(daily) + (en ? ' per day' : ' per hari'));
}
inputs.forEach((input, i) => {
  input.addEventListener('input', () => {
    if (i >= 2) costs.find(b => Number(b.dataset.field) === i)?.setAttribute('aria-pressed', 'true');
    paintBudget();
  });
  input.addEventListener('blur', () => formatBudgetField(input, i));
});
costs.forEach(b => b.addEventListener('click', () => {
  b.setAttribute('aria-pressed', String(!enabled(b)));
  paintBudget();
}));
presets.forEach(button=>button.addEventListener('click',()=>{
  if(!inputs[0])return;
  inputs[0].value=Number(button.dataset.salaryPreset).toLocaleString(document.documentElement.lang==='en'?'en-US':'id-ID');
  paintBudget();
}));
document.getElementById('pay-reset')?.addEventListener('click', () => {
  inputs.forEach(input => input.value = input.defaultValue);
  costs.forEach(b => b.setAttribute('aria-pressed', 'true'));
  paintBudget();
});
if (inputs.length) {
  // Explicitly return to the example on each load; no applicant/customer state is used.
  inputs.forEach(input => input.value = input.defaultValue);
  document.addEventListener('landing-language-change', paintBudget);
  paintBudget();
}

 // Interactive product tour, entirely illustrative and volatile. The sample
 // uses the salary simulator's defaults, but never touches that form or storage.
 const story = document.getElementById('story');
 if (story) {
   const example = Object.freeze({ income:6000000, days:30, bills:1800000, debt:600000, savings:1200000, giving:300000, groceries:50000, people:4, fitrahRate:45000 });
   let stage = 0, spent = false;
   const buttons = [...story.querySelectorAll('[data-story-step]')];
   const panels = [...story.querySelectorAll('[data-story-panel]')];
   const record = document.getElementById('story-record');
   const remainingBefore = example.income-example.bills-example.debt-example.savings-example.giving;
   const renderStory=(animate=false)=>{
     const en = document.documentElement.lang === 'en';
     const left = remainingBefore-(spent?example.groceries:0);
     const day = Math.floor(left/example.days);
     const delta = Math.floor(remainingBefore/example.days)-day;
     const deltaLabel = document.getElementById('story-delta');
     textAt('story-daily',rupiah(day));
     textAt('story-remaining',(en?'Remaining ':'Sisa ')+rupiah(left));
     deltaLabel.hidden = !spent;
     deltaLabel.textContent = spent ? '−'+rupiah(delta)+(en?'/day':'/hari') : '';
     textAt('story-expense','−'+rupiah(example.groceries));
     textAt('story-entry-status',landingText(spent?'Tercatat di contoh':'Draf contoh'));
     record.firstChild.nodeValue = landingText(spent?'Lihat rencana gaji':'Catat belanja contoh')+' ';
     story.querySelectorAll('[data-story-money]').forEach(node=>node.textContent=rupiah(Number(node.dataset.storyMoney)));
     buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===stage)));
     panels.forEach((panel,i)=>panel.hidden=i!==stage);
     if(animate&&!prefersReducedMotion.matches) {
       [panels[stage],document.getElementById('story-balance')].forEach(el=>{
         el.classList.remove('story-arrive');
         void el.offsetWidth;
         el.classList.add('story-arrive');
       });
     }
   };
   const go=(next, moveFocus=false)=>{
     stage=next;
     if(stage>0) spent=true;
     renderStory(true);
     if(moveFocus) {
       const heading=panels[stage].querySelector('h3');
       heading.tabIndex=-1;
       heading.focus({preventScroll:true});
     }
   };
   buttons.forEach((button,i)=>button.addEventListener('click',()=>go(i)));
   record.addEventListener('click',()=>{
     if(spent) go(1,true);
     else { spent=true; renderStory(true); }
   });
   document.getElementById('story-next').addEventListener('click',()=>go(2,true));
   document.getElementById('story-reset').addEventListener('click',()=>{stage=0;spent=false;renderStory(true)});
   document.addEventListener('landing-language-change',()=>renderStory());
   renderStory();
 }

// Product film is fetched only when the visitor explicitly presses play. A
// language change clears the previous source, so no English/ID preload occurs.
{
  const film=document.querySelector("#kenalan video"),play=document.getElementById("intro-film-play");
  if(film&&play){
    const status=document.getElementById("intro-film-status");
    const locale=()=>document.documentElement.lang==="en"?"en":"id";
    const error=()=>{film.controls=false;play.hidden=false;status.hidden=false;status.textContent=locale()==="en"?"Video could not load. Reconnect or read the highlights below.":"Video gagal dimuat. Periksa koneksi atau baca ringkasan di bawah.";};
    const reset=()=>{film.controls=false;film.pause();film.removeAttribute("src");film.querySelectorAll("track").forEach(track=>track.remove());film.load();film.poster="./assets/ragad-intro-"+locale()+".jpg";play.hidden=false;status.hidden=true;status.textContent="";};
    const start=async()=>{
      const requested="./assets/ragad-intro-"+locale()+".mp4";
      status.hidden=true;status.textContent="";
      if(film.getAttribute("src")!==requested||film.error){
        film.querySelectorAll("track").forEach(track=>track.remove());
        film.src=requested;
        const caption=document.createElement("track");caption.kind="captions";caption.srclang=locale();caption.label=locale()==="en"?"English":"Indonesia";caption.src="./assets/ragad-intro-"+locale()+".vtt";film.appendChild(caption);
        film.load();
      }
      if(film.ended)film.currentTime=0;
      try{film.controls=true;film.muted=false;film.volume=0.85;await film.play();play.hidden=true;film.focus({preventScroll:true});}catch{error();}
    };
    play.addEventListener("click",start);film.addEventListener("play",()=>play.hidden=true);film.addEventListener("ended",()=>{film.controls=false;play.hidden=false;});film.addEventListener("error",error);
    document.addEventListener("landing-language-change",reset);reset();
  }
}
