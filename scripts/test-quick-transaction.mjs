import assert from 'node:assert/strict';
import { parseQuickTransaction as parse, suggestQuickTransaction as suggest } from '../js/features/quick-transaction.js';

const valid = [
  ['belanja 50rb', 'expense', 50000, 'belanja'],
  ['- makan Rp 25.000', 'expense', 25000, 'makan'],
  ['+ gaji 5jt', 'income', 5000000, 'gaji'],
  ['Gaji 1,5 juta', 'income', 1500000, 'Gaji'],
  ['kopi 1.07rb', 'expense', 1070, 'kopi'],
  ['+ 2,25 juta bonus', 'income', 2250000, 'bonus'],
  ['kopi Rp. 20.000', 'expense', 20000, 'kopi'],
  ['makan 50000 rupiah', 'expense', 50000, 'makan'],
  ['kopi 0,5rb', 'expense', 500, 'kopi'],
  ['- gaji 5jt', 'expense', 5000000, 'gaji'],
  ['Groceries 50k', 'expense', 50000, 'Groceries'],
  ['+ Salary 5 million', 'income', 5000000, 'Salary'],
];
for (const [input, mode, amount, note] of valid) assert.deepEqual(parse(input), { ok:true, mode, amount, note }, input);
assert.equal(parse('groceries 50,000','en').amount,50000);
for (const input of [
  '', '50000', 'belanja', '0rb makan', 'kopi 1.500jt', 'kopi 1,500jt', 'kopi 50,000',
  'kopi 1.5', 'makan 2 porsi 20rb', 'belanja 25rb dan bensin 35rb', 'kopi 20rb + 10rb',
  'belanja 50 rbu', 'belanja 50rbfoo', 'belanja -50rb', 'kopi 50.000,00',
  'makan 2026-12-28 20rb', 'makan kemarin 25rb', 'transfer 5rb ke BCA',
  'tabungan 50rb', 'bayar utang 5jt', 'zakat 25rb', 'saldo awal 1jt',
  'makan $50', 'makan 50 USD', 'makan 45/2', 'belanja 999999999999999999999999999jt',
  'belanja 10rb\nkopi', 'x'.repeat(501) + ' 50rb',
]) assert.equal(parse(input).ok,false,input);
assert.equal(parse('pengeluaran 10000000000000').amount,10000000000000);
assert.equal(parse('pengeluaran 10000000000001').ok,false);

const cats = [
  { name:'Kebutuhan', type:'expense', subs: [{name:'Makan & Minum'}, {name:'Belanja harian'}, {name:'Listrik',hidden:true}] },
  { name:'Keinginan', type:'expense', subs: [{name:'Belanja pribadi'}] },
  { name:'Pemasukan', type:'income', subs: [{name:'Gaji'}] },
  { name:'Saldo Awal', type:'income', subs: [] },
  { name:'Rahasia', type:'expense', hidden:true, subs: [{name:'Obat'}] },
];
const base = { cats, wallets:['Tunai','Bank'], items:[], privateWallets:[] };
assert.deepEqual(suggest(parse('kopi 25rb'),base),{ mode:'expense', amount:25000, note:'kopi', category:'Kebutuhan', subcategory:'Makan & Minum', wallet:'' });
assert.equal(suggest(parse('belanja 50rb'),base).category,''); // broad label not enough
assert.equal(suggest(parse('listrik 50rb'),base).category,''); // hidden category excluded
assert.equal(suggest(parse('obat 10rb'),base).category,'');
assert.equal(suggest(parse('+ gaji 5jt'),base).subcategory,'Gaji');
assert.equal(suggest(parse('kopi 25rb'),{...base,wallets:['Tunai']}).wallet,'Tunai');
assert.equal(suggest(parse('kopi 25rb'),{...base,wallets:['Tunai'],privateWallets:['Tunai']}).wallet,'');
const tx = { type:'expense', category:'Kebutuhan', subcategory:'Belanja harian', wallet:'Tunai', note:'Belanja' };
const found = suggest(parse('belanja 50rb'),{...base,items:[tx]});
assert.equal(found.subcategory,'Belanja harian');
assert.equal(found.wallet,'Tunai');
const conflict = suggest(parse('belanja 50rb'),{...base,items:[tx,{...tx,category:'Keinginan',subcategory:'Belanja pribadi',wallet:'Bank'}]});
assert.equal(conflict.category,'');
assert.equal(conflict.wallet,'');
assert.equal(suggest(parse('belanja 50rb'),{...base,items:[{...tx,privacy:'private'}]}).wallet,'');
assert.equal(suggest(parse('belanja 50rb'),{...base,items:[{...tx,privacy:'private'}]}).category,'');
assert.equal(suggest(parse('belanja 50rb'),{...base,items:[tx],privateWallets:['Tunai']}).wallet,'');
assert.equal(suggest(parse('belanja 50rb'),{...base,items:[{...tx,subcategory:'Listrik'}]}).category,'');
assert.equal(suggest(parse('kopi 0rb'),base),null);
console.log('PASS: strict Rupiah parser, ambiguity rejection, visible-category and safe-wallet suggestions.');
