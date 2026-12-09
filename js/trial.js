const field = id => document.getElementById('trial-' + id);
const rupiah = value => 'Rp' + value.toLocaleString('id-ID');
const entries = [];

function renderWallet() {
  const expense = entries.reduce((total, item) => total + item.amount, 0);
  const groceries = entries.filter(item => item.kind === 'Belanja').reduce((total, item) => total + item.amount, 0);
  const remaining = 500000 - groceries;
  for (const el of document.querySelectorAll('[data-wallet], #trial-balance')) el.textContent = rupiah(1000000 - expense);
  document.querySelector('[data-expense]').textContent = rupiah(expense);
  for (const el of document.querySelectorAll('[data-budget]')) {
    el.textContent = (remaining < 0 ? 'Melebihi anggaran ' : 'Sisa ') + rupiah(Math.abs(remaining));
  }
  field('pace').textContent = rupiah(Math.floor(Math.max(0, remaining) / 7));
  document.querySelector('.lp-live-budget progress').value = groceries;
  updateFitrah();
}

function record(kind, amount) {
  entries.push({ kind, amount });
  const row = document.createElement('li');
  row.textContent = kind + ' · ' + rupiah(amount);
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
  field('total').textContent = valid ? rupiah(inputs[0].valueAsNumber * inputs[1].valueAsNumber) : 'Periksa jumlah orang dan nilai per orang.';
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
for (const button of document.querySelectorAll('[data-order]')) {
  button.addEventListener('click', () => {
    const card = button.closest('article');
    const title = 'Ragad ' + button.dataset.order + ' · ' + card.querySelector('.lp-plan-price').textContent;
    const features = Array.from(card.querySelectorAll('li'), li => li.textContent);
    document.getElementById('order-title').textContent = title;
    document.getElementById('order-description').textContent = 'Sekali bayar. Akses tanpa batas waktu untuk versi yang dibeli.';
    const summary = [title, ...Array.from(dialog.querySelectorAll('p'), p => p.textContent), '', ...features].join('\n');
    save.href = URL.createObjectURL(new Blob([summary], { type: 'text/plain;charset=utf-8' }));
    save.download = 'Ragad-' + button.dataset.order + '-rincian.txt';
    dialog.showModal();
  });
}
dialog.addEventListener('close', () => URL.revokeObjectURL(save.href));
