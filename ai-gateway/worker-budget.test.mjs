import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,sign} from 'node:crypto';
import worker from './worker.mjs';
const uid='fixture-owner',project='fixture-project';
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'fixture-kid'};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const now=Math.floor(Date.now()/1000),payload={sub:uid,aud:project,iss:'https://securetoken.google.com/'+project,iat:now-5,exp:now+300,email_verified:true};
const unsigned=enc({alg:'RS256',kid:'fixture-kid'})+'.'+enc(payload);
const token=unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),privateKey).toString('base64url');
test('AI budget gate rejects before inference and before charging a coin; failed inference refunds but retains budget',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async url=>{
  assert.equal(url,'https://www.googleapis.com/robot/v1/metadata/jwk/securetoken@system.gserviceaccount.com');
  return new Response(JSON.stringify({keys:[jwk]}),{headers:{'cache-control':'max-age=3600'}});
 };
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 const db={prepare(query){const stmt=sql.prepare(query);return {bind(...a){return {
  async run(){await Promise.resolve();return {meta:{changes:stmt.run(...a).changes}};},async first(){return stmt.get(...a)||null;}
 };}};}};
 let calls=0,fail=false;
 const env={DB:db,ALLOWED_HOST:'ragad.id',FIREBASE_PROJECT_ID:project,AI_ENABLED:'true',AI_DAILY_NEURONS:'450',STARTER_COINS:'5',
  AI:{run:async()=>{calls++;if(fail)throw Error('fixture provider failure');return {response:'fixture answer',usage:{prompt_tokens:50,completion_tokens:20}};}}};
 const chat=()=>worker.fetch(new Request('https://ragad.id/api/ai/chat',{method:'POST',headers:{origin:'https://ragad.id',authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({message:'Saran anggaran keluarga?'})}),env);
 try{
  const first=await chat();assert.equal(first.status,200);assert.equal(calls,1);
  const wallet=()=>sql.prepare('SELECT coins FROM ai_wallets WHERE uid=?').get(uid).coins;
  const used=()=>sql.prepare('SELECT reserved FROM ai_neuron_daily').get().reserved;
  assert.equal(wallet(),4);assert.ok(used()>0&&used()<100);
  const beforeFailure=used();fail=true;
  const second=await chat();assert.equal(second.status,502);assert.equal(wallet(),4);assert.equal(calls,2);assert.ok(used()>beforeFailure);
  // Lower the limit below the reserved amount to force a budget gate.
  env.AI_DAILY_NEURONS=String(used());
  const before=used();const blocked=await chat();
  assert.equal(blocked.status,429);assert.equal(calls,2);assert.equal(wallet(),4);assert.equal(used(),before);
  env.AI_MODEL='unreviewed-model';assert.equal((await chat()).status,503);assert.equal(calls,2);assert.equal(wallet(),4);
 }finally{globalThis.fetch=original;sql.close();}
});
