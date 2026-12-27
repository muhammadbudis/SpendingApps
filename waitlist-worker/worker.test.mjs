// Isolated tests: no real address, Turnstile token, D1 or network request.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from './worker.mjs';
const origin='https://ragad.id';
const draft={email:'tester@example.invalid',plan:'basic',lang:'id',turnstileToken:'fixture-only'};
const request=(data=draft,opts={})=>new Request(origin+'/api/waitlist',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...opts.headers},body:typeof data==='string'?data:JSON.stringify(data)});
function mockEnv(fail=false) {
  const rows=new Map();
  return { rows, env:{TURNSTILE_SECRET:'fixture-not-a-key',DB:{prepare(sql){
    assert.match(sql,/ON CONFLICT\(email\) DO UPDATE/);
    return {bind(...params){assert.equal(params.length,5);return {async run(){if(fail)throw Error('fixture');rows.set(params[0],params)}}}};
  }}}};
}
test('waitlist requires validated origin, bounded body, allowed plan and successful security verification', async()=>{
  const prev=globalThis.fetch;
  let verify={success:true,action:'waitlist',hostname:'ragad.id'}, calls=0;
  globalThis.fetch=async (url,options)=>{
    calls++; assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    assert.equal(options.body.get('response'),'fixture-only');
    return Response.json(verify);
  };
  try {
    const {env,rows}=mockEnv();
    assert.equal((await worker.fetch(request(draft,{headers:{Origin:'https://example.invalid'}}),env)).status,403);
    assert.equal((await worker.fetch(request({...draft,plan:'bogus'}),env)).status,400);
    assert.equal((await worker.fetch(request({...draft,email:'not-an-email'}),env)).status,400);
    assert.equal((await worker.fetch(request({...draft,turnstileToken:''}),env)).status,403);
    assert.equal((await worker.fetch(request('x'.repeat(4097)),env)).status,413);
    assert.equal(calls,0);
    verify={success:true,action:'login',hostname:'ragad.id'};
    assert.equal((await worker.fetch(request(),env)).status,403);
    verify={success:true,action:'waitlist',hostname:'example.invalid'};
    assert.equal((await worker.fetch(request(),env)).status,403);
    assert.equal(rows.size,0);
    verify={success:true,action:'waitlist',hostname:'ragad.id'};
    assert.deepEqual(await (await worker.fetch(request(),env)).json(),{ok:true});
    assert.equal(rows.size,1);
    assert.deepEqual(await (await worker.fetch(request({...draft,email:'TESTER@example.invalid',plan:'premium',lang:'en'}),env)).json(),{ok:true});
    assert.equal(rows.size,1);
    assert.equal(rows.get(draft.email)[1],'premium');
    assert.equal(rows.get(draft.email)[2],'en');
    assert.equal((await worker.fetch(request(),mockEnv(true).env)).status,503);
  } finally {globalThis.fetch=prev}
});
