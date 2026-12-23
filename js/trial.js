import { plans } from './config/edition.js';

const field = id => document.getElementById('trial-' + id);
const rupiah = value => 'Rp' + value.toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'id-ID');
const entries = [];

function renderPrices() {
  for (const price of document.querySelectorAll('[data-price]')) {
    price.textContent = rupiah(plans[price.dataset.price].price);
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
const save = document.getElementById('order-save');
function selectPlan(plan) {
  const card = document.querySelector(`[data-order="${plan}"]`).closest('article');
  const price = card.querySelector('.lp-plan-price').textContent;
  document.getElementById('order-name').textContent = 'Ragad ' + plan;
  document.getElementById('order-price').textContent = price;
  document.getElementById('order-description').textContent = landingText(plan === 'Premium'
    ? 'Termasuk seluruh fitur Basic. Saran AI memakai kunci Anthropic pribadi dengan biaya API terpisah.'
    : 'Untuk mencatat belanja, mengatur anggaran, dan memantau tabungan keluarga.');
  dialog.dataset.selected = plan;
  for (const button of dialog.querySelectorAll('[data-plan]')) {
    button.setAttribute('aria-pressed', String(button.dataset.plan === plan));
  }
  const features = Array.from(card.querySelectorAll('li'), li => li.textContent);
  const summary = ['Ragad ' + plan + ' · ' + price, ...Array.from(dialog.querySelectorAll('p'), p => p.textContent), '', ...features].join('\n');
  if (save.hasAttribute('href')) URL.revokeObjectURL(save.href);
  save.href = URL.createObjectURL(new Blob([summary], { type: 'text/plain;charset=utf-8' }));
  save.download = 'Ragad-' + plan + '-rincian.txt';
}
for (const button of document.querySelectorAll('[data-order]')) {
  button.onclick = () => { selectPlan(button.dataset.order); dialog.showModal(); };
}
for (const button of dialog.querySelectorAll('[data-plan]')) {
  button.onclick = () => selectPlan(button.dataset.plan);
}
dialog.addEventListener('close', () => { URL.revokeObjectURL(save.href); save.removeAttribute('href'); });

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

// Play once in view. Respect data saving, reduced motion and manual pauses.
const film = document.querySelector('.lp-film video');
if (film && 'IntersectionObserver' in window && !navigator.connection?.saveData &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let started = false;
  film.addEventListener('play', () => { started = true; });
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) film.pause();
    else if (!started && entry.intersectionRatio >= 0.6) {
      started = true;
      film.play().catch(() => { /* Native controls remain available. */ });
    }
  }, { threshold: [0, 0.6] });
  observer.observe(film);
}

// Volatile example only. No storage or analytics.
const inputs = Array.from(document.querySelectorAll('.pay-fields input'));
const costs = Array.from(document.querySelectorAll('[data-cost]'));
const textAt = (id, value) => { document.getElementById(id).textContent = value; };
const numberAt = i => Number(inputs[i].value.replace(/\D/g,''));
const enabled = button => button.getAttribute('aria-pressed') === 'true';
function paintBudget(){
  const en = document.documentElement.lang === 'en';
  const days = numberAt(1);
  const left = numberAt(0) - costs.reduce((total,b,i)=>total+(enabled(b)?numberAt(i+2):0),0);
  textAt('salary-value',rupiah(numberAt(0)));
  textAt('pay-caption',en ? 'Example · Toggle an item to recalculate' : 'Simulasi · Ketuk pos untuk mengubah hitungan');
  costs.forEach((b,i)=>{
    b.querySelector('span').textContent='−'+rupiah(numberAt(i+2));
    inputs[i+2].classList.toggle('excluded',!enabled(b));
  });
  const deficit = left < 0;
  const amount = deficit ? rupiah(-left) : days ? rupiah(Math.floor(left/days)) : '—';
  textAt('daily-label',deficit ? (en?'Shortfall':'Kurang') : (en?'Daily budget':'Jatah per hari'));
  textAt('daily-value',amount);
  textAt('left-summary',deficit ? (en?'Allocations exceed income':'Alokasi melebihi gaji') :
    (en?'Remaining ':'Sisa ')+rupiah(left)+(en?' for ':' untuk ')+days+(en?' days':' hari'));
  textAt('per-day',deficit ? (en?'Short by ':'Kurang ')+amount : !days ?
    (en?'Enter the number of days':'Isi jumlah hari') : amount+(en?' per day':' per hari'));
  inputs.forEach((input,i)=>{
    if(input.value) input.value=numberAt(i).toLocaleString(en?'en-US':'id-ID');
  });
}
inputs.forEach((input,i)=>input.addEventListener('input',()=>{
  if(i>=2) costs[i-2].setAttribute('aria-pressed','true');
  const pos=input.selectionStart;
  const tail=input.value.slice(pos).replace(/\D/g,'').length;
  input.value=input.value.replace(/\D/g,'').slice(0,i===1?2:11);
  paintBudget();
  let index=input.value.length;
  for(let n=tail;n && index>0;) if(/\d/.test(input.value[--index])) n--;
  input.setSelectionRange(index,index);
}));
costs.forEach(b=>b.addEventListener('click',()=>{
  b.setAttribute('aria-pressed',String(!enabled(b)));
  paintBudget();
}));
document.getElementById('pay-reset').onclick=()=>{
  inputs.forEach(input=>input.value=input.defaultValue);
  costs.forEach(b=>b.setAttribute('aria-pressed','true'));
  paintBudget();
};
document.addEventListener('landing-language-change',paintBudget);
paintBudget();
