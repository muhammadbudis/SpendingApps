import assert from 'node:assert/strict';
import { classify, answer } from '../js/support-model.js';
for(const [question,topic] of [
  ['halo','intro'], ['bagaimana cara mulai gratis','start'],
  ['kenapa saya tidak bisa login google','login'],['harga emas hari ini','gold'],
  ['cara bikin anggaran bulanan','budget'],['how much is premium','price'],
  ['cara membackup catatan','backup'],['ganti hp','missing'],
  ['data hilang','missing'],['mau hapus akun','contact'],['refund premium','contact'],
  ['cara undang pasangan','family'],['install app','install'],
  ['cara catat transaksi','record'],['privacy','privacy'],['nisab zakat','zakat'],
  ['aplikasi tidak bisa dibuka','trouble'],['apa bedanya basic dan premium','compare'],
  ['weather forecast','unknown'],['','unknown']
]){
  assert.equal(classify(question),topic,question);
  for (const en of [true,false]) {
    const reply = answer(topic,en);
    assert(reply.text);
    if (reply.href) assert.match(reply.href,/^(?:\.\/|#)/);
  }
}
console.log('Support intent checks OK');
