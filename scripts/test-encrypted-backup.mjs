import assert from 'node:assert/strict';
import { checkFile, LIMITS } from '../js/core/sanitize.js';
import { BACKUP_FORMAT, BACKUP_VERSION, BACKUP_ITERATIONS, BACKUP_MAX_BYTES, encryptionAvailable, validBackupPassword, validateEncryptedBackup, encryptBackup, decryptBackup } from '../js/features/encrypted-backup.js';

const password='Fixture-only five random words: hutan mangga sungai awan buku';
const wrong='A very different fixture password';
const data={app:'catatan-belanja',version:3,scope:'personal',transactions:[{id:'example-only',date:'2026-12-01',amount:8000,note:'Fixture saja — bukan catatan nyata'}]};
assert.ok(encryptionAvailable());
for(const invalid of ['', 'abc123', ' '.repeat(20), 'x'.repeat(129)]) assert(!validBackupPassword(invalid));
assert(validBackupPassword(password));
const first=await encryptBackup(data,password), second=await encryptBackup(data,password);
assert.equal(first.format,BACKUP_FORMAT);assert.equal(first.version,BACKUP_VERSION);
assert.equal(first.iterations,BACKUP_ITERATIONS);
assert.equal(Buffer.from(first.salt,'base64').length,16);
assert.equal(Buffer.from(first.iv,'base64').length,12);
assert.equal(Buffer.from(first.ciphertext,'base64').length,Buffer.byteLength(JSON.stringify(data))+16);
assert.notEqual(first.salt,second.salt);assert.notEqual(first.iv,second.iv);assert.notEqual(first.ciphertext,second.ciphertext);
assert(!JSON.stringify(first).includes(password) && !JSON.stringify(first).includes(data.transactions[0].note));
assert.deepEqual(await decryptBackup(first,password),data);
await assert.rejects(()=>decryptBackup(first,wrong),{code:'decrypt-failed'});
const change=s=>(s[0]==='a'?'b':'a')+s.slice(1);
for(const field of ['salt','iv','ciphertext']) await assert.rejects(()=>decryptBackup({...first,[field]:change(first[field])},password),{code:'decrypt-failed'});
for(const change of [
  {version:2}, {version:'1'}, {kdf:'SHA-1'}, {cipher:'AES-CBC'},
  {iterations:1}, {iterations:2147483647}, {extra:'unknown'},
  {salt:'AAAA'}, {iv:'AAAA'}, {ciphertext:'AAAA'}, {ciphertext:first.ciphertext+'!'},
  {ciphertext:'A'.repeat(Math.ceil((BACKUP_MAX_BYTES+16)/3)*4+4)}
]) assert.throws(()=>validateEncryptedBackup({...first,...change}),{code:'invalid-envelope'});
// Real boundary roundtrip confirms the entire Base64 envelope fits the older JSON
// backup file cap, not only the ciphertext. Also exercise UTF-8 expanded size.
const maxString='x'.repeat(BACKUP_MAX_BYTES-2);
const maxEnvelope=await encryptBackup(maxString,password);
const envelopeSize=Buffer.byteLength(JSON.stringify(maxEnvelope));
assert(envelopeSize<=LIMITS.file.json);
checkFile({size:envelopeSize},'json');
assert.equal(await decryptBackup(maxEnvelope,password),maxString);
await assert.rejects(()=>encryptBackup(maxString+'x',password),{code:'backup-too-large'});
await assert.rejects(()=>encryptBackup('é'.repeat(BACKUP_MAX_BYTES/2),password),{code:'backup-too-large'});
console.log('PASS encrypted backup: v1 random salt/IV, roundtrip, wrong password/tamper, bounded parameters and 32 MB boundary; existing 50 MB file limit includes Base64 envelope');
