import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { telegramHttp } from './telegram-http.mjs';
import { telegramPoller } from './telegram-poll.mjs';
import { createTelegramLocalWeb, validatedLocalConfig } from './telegram-local-web.mjs';
import { firebaseConfig as publicRagad } from '../js/config/firebase-config.js';

const PROJECT='ragad-fixture-stage';
const CONFIG={projectId:PROJECT,apiKey:'AIza'+'a'.repeat(35),authDomain:PROJECT+'.firebaseapp.com',appId:'1:123456789:web:abcdef1234567'};
const ORIGIN='http://localhost:18793';
const TOKEN='123456789:'+'X'.repeat(35);
const BOT='RagadFixtureBot';

test('local public config must be separate, exact project/auth domain, no admin credential fields',()=>{
  assert.equal(validatedLocalConfig(PROJECT,JSON.stringify(CONFIG)).projectId,PROJECT);
  assert.throws(()=>validatedLocalConfig(publicRagad.projectId,{...CONFIG,projectId:publicRagad.projectId}));
  assert.throws(()=>validatedLocalConfig(PROJECT,{...CONFIG,projectId:'other-project'}));
  assert.throws(()=>validatedLocalConfig(PROJECT,{...CONFIG,authDomain:'ragad.id'}));
  assert.throws(()=>validatedLocalConfig(PROJECT,{...CONFIG,private_key:'fixture-forbidden'}));
  assert.throws(()=>validatedLocalConfig(PROJECT,'not-json'));
});
test('local HTTP: Host rebinding and Origin blocked, disabled webhook, only staged static allowlist',async()=>{
  const service={status:async uid=>({uid,linked:false}),webhook:async()=>assert.fail('local incoming webhook must never run')};
  const serveWeb=createTelegramLocalWeb({project:PROJECT,publicConfig:CONFIG});
  const server=telegramHttp({service,localPolling:true,origin:ORIGIN,serveWeb,verifyToken:async token=>token==='fixture'?{uid:'fixture-user',email_verified:true}:null});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const port=server.address().port;
  function call(url,{method='GET',host='localhost:18793',origin,auth,body}={}){
    return new Promise((resolve,reject)=>{
      const headers={Host:host};
      if(origin)headers.Origin=origin;
      if(auth)headers.Authorization='Bearer '+auth;
      if(body!==undefined)headers['Content-Type']='application/json';
      const req=request({hostname:'127.0.0.1',port,path:url,method,headers},res=>{
        const chunks=[];res.on('data',x=>chunks.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks).toString('utf8')}));
      });
      req.on('error',reject);req.end(body===undefined?undefined:JSON.stringify(body));
    });
  }
  try{
    assert.equal((await call('/index.html',{host:'evil.invalid'})).status,403);
    const html=await call('/');
    assert.equal(html.status,200);assert.match(html.body,/name="ragad-telegram" content="local-staging"/);assert.match(html.body,/"ragad-telegram-project"/);
    assert.match(html.headers['content-type'],/^text\/html/);assert.match(html.headers['cache-control'],/no-store/);
    const cfg=await call('/js/config/firebase-config.js');
    assert.match(cfg.body,/ragad-fixture-stage/);assert.equal(cfg.body.includes(publicRagad.projectId),false);
    assert.match((await call('/sw.js')).body,/registration\.unregister/);
    for(const blocked of ['/billing/telegram-local-stage.mjs','/.env','/billing/package.json','/js/../billing/telegram-core.mjs','/js/%2e%2e/billing/telegram-core.mjs'])
      assert.equal((await call(blocked)).status,404,blocked);
    const params={method:'POST',origin:ORIGIN,auth:'fixture',body:{}};
    assert.equal((await call('/api/telegram/webhook',params)).status,404);
    assert.equal((await call('/api/telegram/status',{...params,origin:'https://evil.invalid'})).status,403);
    assert.equal((await call('/api/telegram/status',{...params,auth:'wrong'})).status,401);
    const status=await call('/api/telegram/status',params);
    assert.equal(status.status,200);assert.deepEqual(JSON.parse(status.body),{uid:'fixture-user',linked:false});
  }finally{await new Promise(r=>server.close(r));}
});
function fixture({webhook='',username=BOT,polls=[],conflict=false,allowedChat,sendFailure=false}={}){
  const calls=[],seen=[], replies=[];
  const service={ async webhook(update){
    seen.push(update.update_id);
    return {method:'sendMessage',chat_id:update.message.chat.id,text:'fixture',protect_content:true};
  }};
  let cursor=0;
  const fetchImpl=async(url,options)=>{
    assert.equal(url.startsWith('https://api.telegram.org/bot'+TOKEN+'/'),true);
    assert.equal(options.redirect,'error');
    const method=url.split('/').at(-1),body=JSON.parse(options.body);
    calls.push({method,body});
    const ok=result=>({ok:true,status:200,json:async()=>({ok:true,result})});
    if(method==='getMe')return ok({is_bot:true,username});
    if(method==='getWebhookInfo')return ok({url:webhook});
    if(method==='getUpdates'){
      if(conflict)return {ok:false,status:409,json:async()=>({ok:false,error_code:409})};
      return ok(polls[cursor++]||[]);
    }
    if(method==='sendMessage'){
      replies.push(body);
      if(sendFailure)throw Error('fixture network');
      return ok({message_id:1});
    }
    assert.fail('Unexpected Bot API method');
  };
  return {poller:telegramPoller({service,token:TOKEN,username:BOT,fetchImpl,allowedChat}),calls,seen,replies};
}
const upd=(id,chat)=>({update_id:id,message:{chat:{id:chat,type:'private'},from:{id:chat,is_bot:false},text:'makan 25rb',date:123}});
test('polling verifies named bot and webhook absence; ordered, bounded private-chat filter, offsets and replies',async()=>{
  const f=fixture({polls:[[upd(6,123),upd(4,999),upd(5,123)],[upd(5,123),upd(7,123)]],allowedChat:123});
  await f.poller.initialize();
  assert.deepEqual(f.calls.map(x=>x.method),['getMe','getWebhookInfo']);
  await f.poller.pollOnce();await f.poller.pollOnce();
  assert.deepEqual(f.seen,[5,6,7]);
  assert.deepEqual(f.calls.filter(x=>x.method==='getUpdates').map(x=>x.body.offset),[0,7]);
  assert.equal(f.calls.filter(x=>x.method==='getUpdates').every(x=>x.body.limit===50&&x.body.allowed_updates[0]==='message'),true);
  assert.equal(f.replies.every(x=>x.chat_id===123&&x.protect_content===true),true);
  assert.equal(f.calls.some(x=>x.method==='setWebhook'||x.method==='deleteWebhook'),false);
});
test('existing webhook, identity mismatch and conflict fail closed without altering bot settings',async()=>{
  const f=fixture({webhook:'https://existing.example.invalid/webhook'});await assert.rejects(f.poller.initialize(),/webhook_exists/);
  assert.deepEqual(f.calls.map(x=>x.method),['getMe','getWebhookInfo']);
  const g=fixture({username:'WrongBot'});await assert.rejects(g.poller.initialize(),/identity_mismatch/);
  assert.deepEqual(g.calls.map(x=>x.method),['getMe']);
  const h=fixture({conflict:true});await h.poller.initialize();await assert.rejects(h.poller.pollOnce(),/polling_conflict/);
  assert.equal(h.calls.some(x=>x.method==='deleteWebhook'),false);
});
test('reply network failure never repeats storage processing; explicit offset follows completed event',async()=>{
  const f=fixture({polls:[[upd(1,123)],[upd(1,123)]],sendFailure:true});
  await f.poller.initialize();await f.poller.pollOnce();await f.poller.pollOnce();
  assert.deepEqual(f.seen,[1]);assert.deepEqual(f.calls.filter(x=>x.method==='getUpdates').map(x=>x.body.offset),[0,2]);
});
