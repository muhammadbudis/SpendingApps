import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTelegramService, compareSecret } from './telegram-core.mjs';
import { telegramHttp } from './telegram-http.mjs';
import { cleanTx } from '../js/core/sanitize.js';

const BASE=1_900_000_000_000, UID='alice', OTHER='bob', CHAT=123456, CHAT2=456789;
const SECRET='mock-telegram-secret-1234567890-abcd';
const ORIGIN='https://test.example.invalid';
function fixture() {
  const data=new Map(); let queue=Promise.resolve(), time=BASE, next=1;
  const clone=x=>structuredClone(x);
  const store={
    run(fn){
      const run=queue.then(async()=>{
        const draft=new Map([...data].map(([k,v])=>[k,clone(v)]));
        let writes=false;
        const out=await fn({
          async get(k){assert.equal(writes,false,'Firestore transactions must read before writing'); return draft.has(k)?clone(draft.get(k)):null;},
          set(k,v){writes=true;draft.set(k,clone(v));},
          create(k,v){writes=true;if(draft.has(k))throw Error('Already exists');draft.set(k,clone(v));},
          delete(k){writes=true;draft.delete(k);},
        });
        data.clear();for(const [k,v] of draft)data.set(k,v);return out;
      });
      queue=run.catch(()=>{});return run;
    },
    async drafts(uid,linkId){await queue;return [...data].filter(([k,v])=>k.startsWith('ragadTelegramDrafts/'+uid+'/ragadTelegramPending/')&&v.linkId===linkId).map(([,v])=>clone(v));},
    async eraseDrafts(uid,linkId){await queue;for(const [k,v] of data)if(k.startsWith('ragadTelegramDrafts/'+uid+'/ragadTelegramPending/')&&v.linkId===linkId)data.delete(k);},
  };
  const service=createTelegramService({store,botUsername:'RagadFixtureBot',clock:()=>time});
  const update=(chat,text,extra={})=>({update_id:next++,message:{date:Math.floor(time/1000),chat:{id:chat,type:'private'},from:{id:chat,is_bot:false},text,...extra}});
  const ledger=()=>[...data].filter(([k])=>k.includes('/transactions/'));
  const connect=async(uid=UID,chat=CHAT)=>{
    const {code}=await service.begin(uid);
    const claim=await service.webhook(update(chat,'/start '+code));
    assert.match(claim.text,/kode: [A-F0-9]{8}/);
    const pin=claim.text.match(/kode: ([A-F0-9]{8})/)[1];
    assert.equal((await service.status(uid)).linked,false);
    assert.equal((await service.confirm(uid,pin)).linked,true);
    return code;
  };
  return {service,data,update,ledger,connect,advance:ms=>time+=ms};
}
test('one-use pairing: token hash only, Telegram claim plus browser proof, owner isolation',async()=>{
 const f=fixture(), {service,update,data}=f;
 const a=await service.begin(UID), b=await service.begin(OTHER);
 assert.equal(a.code.length,43);assert.equal([...data.keys()].some(k=>k.includes(a.code)),false);
 assert.equal(JSON.stringify([...data.values()]).includes(a.code),false);
 const claim=await service.webhook(update(CHAT,'/start '+a.code));const pin=claim.text.match(/kode: ([A-F0-9]{8})/)[1];
 assert.equal((await service.status(UID)).pending.claimed,true);
 assert.equal(JSON.stringify(await service.status(UID)).includes(pin),false);
 assert.equal((await service.status(OTHER)).pending.claimed,false);
 assert.equal((await service.confirm(OTHER,pin)).status,409);
 assert.equal((await service.confirm(UID,'00000000')).status,400);
 assert.equal((await service.status(UID)).linked,false);
 assert.match((await service.webhook(update(CHAT2,'/start '+a.code))).text,/tidak valid/);
 assert.equal((await service.confirm(UID,pin)).linked,true);
 assert.equal((await service.confirm(UID,pin)).status,409);
 assert.match((await service.webhook(update(CHAT,'/start '+b.code))).text,/tidak valid/);
 assert.equal((await service.begin(UID)).status,409);
 assert.equal((await service.status(OTHER)).linked,false);
});
test('expired or replaced token cannot link, confirmation guesses lock, group/forward spoof ignored',async()=>{
 const f=fixture(),{service,update}=f;
 const a=await service.begin(UID),b=await service.begin(UID);
 assert.match((await service.webhook(update(CHAT,'/start '+a.code))).text,/tidak valid/);
 assert.deepEqual(await service.webhook(update(CHAT,'/start '+b.code,{chat:{id:-CHAT,type:'group'}})),{});
 assert.deepEqual(await service.webhook(update(CHAT,'/start '+b.code,{from:{id:CHAT2,is_bot:false}})),{});
 assert.deepEqual(await service.webhook(update(CHAT,'/start '+b.code,{forward_origin:{type:'user'}})),{});
 const claim=await service.webhook(update(CHAT,'/start '+b.code)),pin=claim.text.match(/kode: ([A-F0-9]{8})/)[1];
 const wrong=pin==='00000000'?'FFFFFFFF':'00000000';
 for(let i=0;i<5;i++)assert.equal((await service.confirm(UID,wrong)).status,400);
 assert.equal((await service.confirm(UID,pin)).status,429);
 f.advance(301000);
 assert.equal((await service.confirm(UID,pin)).status,409);
 assert.match((await service.webhook(update(CHAT,'/start '+b.code))).text,/tidak valid/);
});
test('draft queue captures only paired personal chat; duplicate updates create one draft; review creates one private item',async()=>{
 const f=fixture(),{service,update,ledger,data}=f;
 await f.connect();
 const msg=update(CHAT,'belanja 50rb');
 const replies=await Promise.all([service.webhook(msg),service.webhook(msg),service.webhook(msg)]);
 assert.equal(replies.filter(x=>x.method).length,1);
 assert.match(replies.find(x=>x.method).text,/Belum tercatat/);
 assert.equal(JSON.stringify(replies).includes('50rb'),false);assert.equal(ledger().length,0);
 assert.equal((await service.status(OTHER)).drafts.length,0);
 assert.equal((await service.status(UID)).drafts.length,1);
 const d=(await service.status(UID)).drafts[0];
 assert.equal(d.amount,50000);assert.equal(d.note,'belanja');
 assert.equal((await service.approve(OTHER,d.id,{type:'expense',amount:50000,date:'2030-03-17',category:'Kebutuhan',wallet:'Tunai',note:'belanja'})).status,404);
 assert.equal((await service.approve(UID,d.id,{type:'expense',amount:50000,date:'2030-03-17',category:'Kebutuhan',wallet:'',note:'belanja'})).status,400);
 assert.equal(ledger().length,0);
 const review={type:'expense',amount:60000,date:new Date(BASE).toISOString().slice(0,10),category:'Kebutuhan',subcategory:'Belanja harian',wallet:'Tunai',note:'belanja'};
 const results=await Promise.all([service.approve(UID,d.id,review),service.approve(UID,d.id,{...review,amount:70000})]);
 assert.equal(results.every(r=>r.status==='recorded'),true);
 assert.equal(ledger().length,1);
 const [[path,item]]=ledger();
 assert.equal(path,'users/alice/transactions/'+d.id);
 assert.equal(item.amount,60000);assert.equal(item.privacy,'private');assert.equal(item.source,'telegram');
 assert.deepEqual(cleanTx(item),item);
 assert.equal((await service.status(UID)).drafts.length,0);
 assert.ok(!JSON.stringify([...data].filter(([k])=>k.startsWith('ragadTelegramDrafts/'))).includes('belanja'));
 assert.equal((await service.discard(UID,d.id)).status,'recorded');
 assert.equal(ledger().length,1);
});
test('unlinked, group, malformed, ambiguous, stale and forwarded transactions never create ledger or draft',async()=>{
 const f=fixture(),{service,update,ledger}=f;
 assert.match((await service.webhook(update(CHAT,'belanja 50rb'))).text,/menyambungkan/);
 await f.connect();
 for(const invalid of ['belanja 50rb dan makan 20rb','50rb','transfer 1jt ke bank','zakat 25rb','makan kemarin 25rb'])await service.webhook(update(CHAT,invalid));
 await service.webhook(update(CHAT2,'belanja 50rb'));
 await service.webhook(update(CHAT,'makan 50rb',{date:Math.floor(BASE/1000)-86401}));
 await service.webhook(update(CHAT,'makan 50rb',{chat:{id:-CHAT,type:'supergroup'}}));
 await service.webhook(update(CHAT,'makan 50rb',{from:{id:CHAT,is_bot:true}}));
 await service.webhook(update(CHAT,'makan 50rb',{forward_origin:{type:'user'}}));
 assert.equal((await service.status(UID)).drafts.length,0);assert.equal(ledger().length,0);
});
test('disconnect/relink, discard and expiration isolate drafts',async()=>{
 const f=fixture(),{service,update,ledger,data}=f;
 await f.connect();await service.webhook(update(CHAT,'+ gaji 5jt'));
 const d=(await service.status(UID)).drafts[0];assert.equal(d.type,'income');
 assert.equal((await service.discard(UID,d.id)).status,'discarded');
 assert.equal((await service.discard(UID,d.id)).status,'discarded');
 await service.webhook(update(CHAT,'belanja 50rb'));
 const queued=(await service.status(UID)).drafts[0];
 const stopped=update(CHAT,'/disconnect');
 await service.webhook(stopped);
 assert.equal((await service.status(UID)).linked,false);
 assert.equal((await service.status(UID)).drafts.length,0);
 assert.equal([...data.keys()].some(k=>k.includes(queued.id)),false);
 await f.connect(OTHER,CHAT);
 assert.equal((await service.status(OTHER)).drafts.length,0);
 assert.deepEqual(await service.webhook(stopped),{});assert.equal((await service.status(OTHER)).linked,true);
 await service.webhook(update(CHAT,'belanja 50rb'));
 const newDraft=(await service.status(OTHER)).drafts[0];
 f.advance(7*86400000+1);
 assert.equal((await service.status(OTHER)).drafts.length,0);
 assert.equal((await service.discard(OTHER,newDraft.id)).status,404);
 assert.equal(ledger().length,0);
});
test('strict per-day capture and pair limits',async()=>{
 const f=fixture(),{service,update}=f;
 for(let i=0;i<5;i++) assert.equal((await service.begin(OTHER)).code.length,43);
 assert.equal((await service.begin(OTHER)).status,429);
 await f.connect();
 for(let i=0;i<25;i++)await service.webhook(update(CHAT,'makan 10rb'));
 assert.match((await service.webhook(update(CHAT,'makan 10rb'))).text,/Batas/);
 assert.equal((await service.status(UID)).drafts.length,25);
});
test('HTTP: secret and Origin verification, Firebase authentication, bounded JSON, no-store responses',async()=>{
 const f=fixture(),{service,update}=f;
 const server=telegramHttp({service,webhookSecret:SECRET,origin:ORIGIN,verifyToken:async jwt=>jwt==='valid-user'?{uid:UID,email_verified:true}:jwt==='other-user'?{uid:OTHER,email_verified:true}:jwt==='unverified'?{uid:UID,email_verified:false}:null});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port+'/api/telegram/';
 const post=(route,body,extra={})=>fetch(url+route,{method:'POST',headers:{'Content-Type':'application/json',...extra},body:JSON.stringify(body)});
 try{
   assert.equal(compareSecret(SECRET,SECRET),true);assert.equal(compareSecret(SECRET+'x',SECRET),false);
   assert.equal((await post('webhook',update(CHAT,'x'))).status,403);
   assert.equal((await post('webhook',update(CHAT,'x'),{'X-Telegram-Bot-Api-Secret-Token':'wrong'})).status,403);
   assert.equal((await post('pair',{}, {Authorization:'Bearer valid-user', Origin:'https://evil.invalid'})).status,403);
   assert.equal((await post('pair',{}, {Origin:ORIGIN})).status,401);
   assert.equal((await post('pair',{}, {Authorization:'Bearer unverified',Origin:ORIGIN})).status,401);
   const auth={Authorization:'Bearer valid-user',Origin:ORIGIN};
   const bad=await fetch(url+'pair',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:'bad'});
   assert.equal(bad.status,400);
   assert.equal((await post('pair',{large:'x'.repeat(17000)},auth)).status,413);
   const response=await post('pair',{},auth);
   assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);
   const {code}=await response.json();
   const claim=await post('webhook',update(CHAT,'/start '+code),{'X-Telegram-Bot-Api-Secret-Token':SECRET});
   const pin=(await claim.json()).text.match(/kode: ([A-F0-9]{8})/)[1];
   assert.equal((await post('confirm',{code:pin},auth)).status,200);
   await post('webhook',update(CHAT,'belanja 50rb'),{'X-Telegram-Bot-Api-Secret-Token':SECRET});
   const d=(await (await post('status',{},auth)).json()).drafts[0];assert.equal(d.amount,50000);
   assert.equal((await post('approve',{id:d.id,review:{type:'expense',amount:50000,date:new Date(BASE).toISOString().slice(0,10),wallet:'Tunai',category:'Kebutuhan',note:'belanja'}},{Authorization:'Bearer other-user',Origin:ORIGIN})).status,404);
   assert.equal((await post('approve',{id:d.id,review:{type:'expense',amount:50000,date:new Date(BASE).toISOString().slice(0,10),wallet:'Tunai',category:'Kebutuhan',note:'belanja'}},auth)).status,200);
   assert.equal(f.ledger().length,1);
 }finally{await new Promise(r=>server.close(r));}
});
