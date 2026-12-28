import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createSharedWalletClient, validateSharedEntry, splitInviteCode, sharedWalletSummary, SHARED_WALLET_RULES_READY } from '../js/services/shared-wallet.js';

assert.equal(SHARED_WALLET_RULES_READY,false,'Do not enable sharing before deployed rules are verified');
const entry={kind:'income',amount:300000,note:'Shared contribution',date:'2026-12-28'};
assert.deepEqual(validateSharedEntry(entry),entry);
for(const change of [{kind:'transfer'},{amount:-1},{amount:1.2},{amount:1e13},{note:'x'.repeat(161)},{date:'2026-02-31'}])assert.throws(()=>validateSharedEntry({...entry,...change}));
assert.equal(sharedWalletSummary([entry,{...entry,kind:'expense',amount:50000}]).balance,250000);
assert.equal(sharedWalletSummary([entry],true).balance,null);
assert.throws(()=>splitInviteCode('https://example.invalid/a'));
assert.throws(()=>splitInviteCode('x/y.z'));
assert.throws(()=>createSharedWalletClient({projectId:'demo-ragad',user:{uid:'u',emailVerified:false}}));

const users={
  owner:{uid:'owner',email:'Owner@example.test',emailVerified:true,getIdToken:async()=> 'owner-fixture-token'},
  member:{uid:'member',email:'Member@example.test',emailVerified:true,getIdToken:async()=> 'member-fixture-token'},
  other:{uid:'other',email:'other@example.test',emailVerified:true,getIdToken:async()=> 'other-fixture-token'},
};
const docs=new Map(),requests=[];
const prefix='/v1/projects/demo-ragad/databases/(default)/documents';
const base='projects/demo-ragad/databases/(default)/documents';
function fixture(_url,opts){
  const url=new URL(_url),name=url.pathname.slice(prefix.length);
  assert.equal(url.origin,'https://firestore.googleapis.com');
  assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
  assert.match(opts.headers.Authorization,/^Bearer (owner|member|other)-fixture-token$/);
  assert(!name.includes('/users/'),'Never read/write the personal ledger');
  requests.push({name,method:opts.method,body:opts.body?JSON.parse(opts.body):null});
  if(name===':commit'){
    const writes=JSON.parse(opts.body).writes;
    for(const w of writes){
      const target=w.delete||w.update.name;
      assert.match(target,/documents\/sharedWallet(?:sV1|AccessV1)\//);
      if(w.currentDocument.exists!==docs.has(target))return Response.json({}, {status:409});
    }
    for(const w of writes){
      if(w.delete){docs.delete(w.delete);continue;}
      let fields=w.updateMask?{...docs.get(w.update.name).fields,...w.update.fields}:{...w.update.fields};
      for(const transform of w.updateTransforms||[]){
        assert.equal(transform.setToServerValue,'REQUEST_TIME');
        fields[transform.fieldPath]={timestampValue:'2026-12-28T00:00:00.000Z'};
      }
      docs.set(w.update.name,{name:w.update.name,fields});
    }
    return Response.json({writeResults:writes.map(()=>({}))});
  }
  const target=base+name;
  if(url.searchParams.has('pageSize')){
    const documents=[...docs].filter(([key])=>key.startsWith(target+'/')&&key.slice(target.length+1).indexOf('/')===-1).map(([_,v])=>v);
    return Response.json({documents});
  }
  return docs.has(target)?Response.json(docs.get(target)):Response.json({}, {status:404});
}
const client=user=>createSharedWalletClient({projectId:'demo-ragad',user,send:fixture,now:()=>Date.parse('2026-12-28T00:00:00Z')});
const a=client(users.owner),b=client(users.member),c=client(users.other);
assert.equal(await a.load(),null);
const walletId=await a.createWallet('Shared fixture');
assert.equal(requests.at(-1).body.writes.length,3);
assert.equal((await a.load()).role,'owner');
assert.equal(await b.load(),null);
const code=await a.createInvite('MEMBER@example.test');
assert.equal(splitInviteCode(code).walletId,walletId);
await assert.rejects(c.inspectInvite(code));
assert.equal((await b.inspectInvite(code)).name,'Shared fixture');
assert.equal(await b.load(),null,'Inspecting invite must not grant access');
await b.acceptInvite(code);
assert.equal((await b.load()).role,'member');
assert.equal((await b.load()).members.length,0);
await a.addEntry(entry);
const bEntry=await b.addEntry({...entry,kind:'expense',amount:50000,note:'Groceries'});
assert.equal((await a.load()).summary.balance,250000);
assert.equal((await b.load()).entries.length,2);
await assert.rejects(b.createInvite('other@example.test'));
await assert.rejects(a.deleteEntry(bEntry));
await b.deleteEntry(bEntry);
assert.equal((await a.load()).summary.balance,300000);
await a.removeMember('member');
assert.equal(await b.load(),null);
await assert.rejects(b.addEntry(entry));
await assert.rejects(b.inspectInvite(code),'Accepted codes cannot be replayed');
const second=await a.createInvite('member@example.test');
await b.acceptInvite(second);
await b.leave();
assert.equal(await b.load(),null);
const revoke=await a.createInvite('other@example.test');
await a.revokeInvite(splitInviteCode(revoke).inviteId);
await assert.rejects(c.inspectInvite(revoke));
assert.equal(await c.load(),null);
let alive=true,release;
const delayed=createSharedWalletClient({projectId:'demo-ragad',user:users.owner,isCurrent:()=>alive,send:()=>new Promise(r=>{release=r})});
const pending=delayed.load();
await new Promise(r=>setImmediate(r));alive=false;release(Response.json({}, {status:404}));
await assert.rejects(pending,/account-changed/);
console.log('PASS: independent shared wallet paths, verified identity, exact batch payloads, participant flow, no personal ledger, stale account response rejected (mock transport; Firestore rules are tested separately).');
