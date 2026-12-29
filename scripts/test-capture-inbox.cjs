// K3 synthetic browser fixture. Not a native Android or DAL test.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),http=require('node:http'),{chromium}=require('playwright'),{preview}=require('./preview.cjs');
const stage=http.createServer((req,res)=>preview(req,res,'capture-local'));
const normal=http.createServer(preview);
const listen=server=>new Promise(r=>server.listen(0,'127.0.0.1',r));
const close=server=>new Promise(r=>server.close(r));
const uuidA='d84cb5bf-4945-4aef-824f-11c17cb8c207',uuidB='0262726d-488b-4c45-b658-079b1586d03e';
const make=(id=uuidA,patch={})=>({id,source:'ragad-test',type:'expense',amount:35000,occurredAt:Date.now()-1000,merchant:'Kopi Uji',...patch});
const raw=(nonce,drafts)=>JSON.stringify({type:'ragad.capture.batch',v:1,nonce,drafts});
(async()=>{
 const proto=await import('../js/features/capture-protocol.js'),nonce='a'.repeat(32);
 assert.ok(proto.parseCaptureHello('{"type":"ragad.capture.hello","v":1}'));
 assert.ok(!proto.parseCaptureHello({type:'ragad.capture.hello',v:1}));
 assert.ok(!proto.parseCaptureHello('{"type":"ragad.capture.hello","v":1,"payload":"bad"}'));
 assert.equal(proto.parseCaptureBatch(raw(nonce,[make()]),nonce).length,1);
 assert.ok(proto.parseCaptureBatch(raw(nonce,[]),nonce));
 for(const patch of [{source:'bank'},{amount:0},{amount:1.5},{amount:1000000001},{amount:'1000'},{type:'transfer'},{id:uuidA.toUpperCase()},{merchant:'OTP rahasia'},{merchant:'Kode Verifikasi'},{merchant:'Bank 123456789'},{merchant:'<img src=x>'},{merchant:'a'.repeat(81)},{occurredAt:Date.now()+61000},{occurredAt:Date.now()-proto.CAPTURE_AGE-1000},{raw:'forbidden'}, {merchant:'Rekening baru'}])
   assert.equal(proto.parseCaptureBatch(raw(nonce,[make(uuidA,patch)]),nonce),null,JSON.stringify(patch));
 assert.equal(proto.parseCaptureBatch(raw(nonce,[make(),make()]),nonce),null);
 assert.equal(proto.parseCaptureBatch(raw(nonce,new Array(21).fill(make())),nonce),null);
 assert.equal(proto.parseCaptureBatch(raw(nonce,[make()]),'b'.repeat(32)),null);
 assert.equal(proto.parseCaptureBatch({...JSON.parse(raw(nonce,[]))},nonce),null);
 const stageOrigin='https://ragad-capture-test.pages.dev';
 const gate=(origin,marker,configuredOrigin='',cloudEnabled=false,isDemo=false)=>proto.captureGate({origin,marker,configuredOrigin,cloudEnabled,isDemo});
 assert.equal(gate(stageOrigin,stageOrigin),false);assert.equal(gate(stageOrigin,stageOrigin,stageOrigin),true);
 assert.equal(gate('https://ragad.id','https://ragad.id','https://ragad.id'),false);assert.equal(gate(stageOrigin,stageOrigin,stageOrigin,true),false);assert.equal(gate(stageOrigin,stageOrigin,stageOrigin,false,true),false);
 assert.equal(gate('https://branch.ragad-capture-test.pages.dev','https://branch.ragad-capture-test.pages.dev','https://branch.ragad-capture-test.pages.dev'),false);assert.equal(gate(stageOrigin,'off',stageOrigin),false);
 assert.equal(gate('http://127.0.0.1:4188','http://127.0.0.1:4188'),true);
 const sender=(origin,expectedOrigin,sourceIsWindow,sourceIsNull,trusted=true,portCount=1)=>proto.captureSender({origin,expectedOrigin,sourceIsWindow,sourceIsNull,trusted,portCount});
 assert.equal(sender(stageOrigin,stageOrigin,false,true),true);assert.equal(sender(stageOrigin,stageOrigin,true,false),false);assert.equal(sender(stageOrigin,stageOrigin,false,true,false),false);assert.equal(sender('https://ragad.id',stageOrigin,false,true),false);assert.equal(sender(stageOrigin,stageOrigin,false,true,true,2),false);assert.equal(sender('http://127.0.0.1:4188','http://127.0.0.1:4188',true,false),true);assert.equal(sender('http://127.0.0.1:4188','http://127.0.0.1:4188',false,true),false);assert.equal(gate('http://localhost:4188','http://localhost:4188'),false);
 assert.match(proto.captureNonce(),/^[0-9a-f]{32}$/);
 assert.equal(proto.captureLedgerId(uuidA),'capture-test-'+uuidA);
 await listen(stage);await listen(normal);const origin='http://127.0.0.1:'+stage.address().port, ordinary='http://127.0.0.1:'+normal.address().port;
 const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
 const errors=[];const shots=process.env.RAGAD_CAPTURE_SHOTS;if(shots)fs.mkdirSync(shots,{recursive:true});
 try{
  for(const [width,lang] of [[390,'id'],[1440,'en']]){
   const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Jakarta'});
   const p=await ctx.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
   await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
   await p.addInitScript(({lang,version})=>{localStorage.setItem('lang',lang);localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',version)},{lang,version:require('../version.json').version});
   const hello=async(mode='valid')=>p.evaluate(mode=>{
     const ch=new MessageChannel();window.__testCapture={port:ch.port1,messages:[]};
     ch.port1.onmessage=e=>window.__testCapture.messages.push(JSON.parse(e.data));ch.port1.start();
     const data=JSON.stringify({type:'ragad.capture.hello',v:1});
     if(mode==='forged')window.dispatchEvent(new MessageEvent('message',{origin:'https://invalid.example',source:window,data,ports:[ch.port2]}));
     else window.postMessage(mode==='object'?JSON.parse(data):data,location.origin,[ch.port2]);
   },mode);
   const messages=()=>p.evaluate(()=>window.__testCapture.messages);
   const send=async(drafts,bad=false)=>{const req=(await messages())[0];assert.equal(req.type,'ragad.capture.request');assert.equal(req.v,1);assert.match(req.nonce,/^[0-9a-f]{32}$/);assert.equal(req.max,20);await p.evaluate(({batch})=>window.__testCapture.port.postMessage(batch),{batch:raw(bad?'b'.repeat(32):req.nonce,drafts)});return req;};
   const ledger=()=>p.evaluate(async()=>({count:app.state.items.length,db:(await app.db.getAll()).length}));
   const open=async()=>p.locator('#capture-native-entry').click();
   const connect=async()=>{await p.locator('#capture-native-connect').click();await p.waitForFunction(()=>window.__testCapture.messages.length===1);};
   // A query flag alone does not enable on an ordinary web preview.
   await p.goto(ordinary+'/index.html?capture=1#tx');await p.locator('#tx-inbox-share').waitFor();assert.equal(await p.locator('#capture-native-entry').count(),0);
   await hello();await p.waitForTimeout(80);assert.deepEqual(await messages(),[]);
   // Dedicated isolated local preview is the only enabled fixture.
   await p.goto(origin+'/index.html#tx');await p.locator('#capture-native-entry').waitFor();
   assert.match(await p.locator('#capture-native-entry').innerText(),lang==='id'?/Uji lokal/:/Local test/);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   // Seed completely synthetic category and wallet to permit confirm.
   await p.evaluate(async()=>{app.state.cats=[{name:'Kebutuhan',type:'expense',hidden:false,subs:[{name:'Makan',hidden:false}]},{name:'Pemasukan',type:'income',hidden:false,subs:[{name:'Gaji',hidden:false}]}];app.state.extraWallets=['Tunai'];await app.db.setKV('wallets',app.state.extraWallets);app.render();});
   await open();assert.ok(await p.locator('#capture-native-connect').isDisabled());
   for(const mode of ['forged','object']){await hello(mode);await p.waitForTimeout(80);assert.ok(await p.locator('#capture-native-connect').isDisabled());assert.deepEqual(await messages(),[]);}
   await p.evaluate(()=>{const iframe=document.createElement('iframe');iframe.id='test-foreign-source';document.body.append(iframe);});
   const frame=p.frames().find(f=>f!==p.mainFrame()&&f.url()==='about:blank');assert.ok(frame);
   await frame.evaluate(()=>{const ch=new MessageChannel();window.messages=[];ch.port1.onmessage=e=>window.messages.push(e.data);parent.postMessage(JSON.stringify({type:'ragad.capture.hello',v:1}),parent.location.origin,[ch.port2]);});
   await p.waitForTimeout(80);assert.ok(await p.locator('#capture-native-connect').isDisabled());assert.deepEqual(await frame.evaluate(()=>window.messages),[]);await p.locator('#test-foreign-source').evaluate(e=>e.remove());
   await hello();await p.waitForFunction(()=>!document.querySelector('#capture-native-connect').disabled);
   assert.deepEqual(await messages(),[],'no transmission before consent');
   await connect();await send([make()],true);
   await p.waitForFunction(()=>document.querySelector('#capture-native-connect')?.disabled);
   assert.deepEqual(await ledger(),{count:0,db:0});assert.equal((await messages()).length,1);
   // A new valid session accepts a bounded batch. Second batch with same nonce is ignored.
   await hello();await p.waitForFunction(()=>!document.querySelector('#capture-native-connect').disabled);
   await connect();const req=await send([make(),make(uuidB,{type:'income',amount:80000,merchant:'Gaji Uji'})]);
   await p.locator('[data-capture-id]').last().waitFor();assert.equal(await p.locator('[data-capture-id]').count(),2);assert.deepEqual(await ledger(),{count:0,db:0});assert.doesNotMatch(await p.locator('[data-capture-id]').first().innerText(),/<span|hidden-amt/);if(shots)await p.locator('#sheet').screenshot({path:path.join(shots,'capture-inbox-'+width+'-'+lang+'.png')});
   await p.evaluate(batch=>window.__testCapture.port.postMessage(batch),raw(req.nonce,[make(uuidB,{amount:12345} )]));
   await p.waitForTimeout(80);assert.equal(await p.locator('[data-capture-id]').count(),2);
   await p.locator('[data-capture-id="'+uuidA+'"]').click();await p.locator('#txf[data-native-capture]').waitFor();assert.equal((await p.inputValue('#tamount')).replace(/\D/g,''),'35000');assert.equal(await p.inputValue('#tnote'),'Kopi Uji');assert.deepEqual(await ledger(),{count:0,db:0});assert.equal((await messages()).length,1);if(shots)await p.locator('#sheet').screenshot({path:path.join(shots,'capture-review-'+width+'-'+lang+'.png')});
   await p.locator('#tw-wallet [data-w="Tunai"]').click();
   if(!(await p.locator('#tcats [aria-pressed=true]').count()))await p.locator('#tcats [data-pair]').first().click();
   await p.locator('#txf [type=submit]').click();await p.waitForFunction(()=>app.state.items.some(t=>t.id==='capture-test-'+window.__testCapture.messages[1]?.ids?.[0]));
   const ack=(await messages())[1];assert.deepEqual(ack,{type:'ragad.capture.ack',v:1,nonce:req.nonce,ids:[uuidA]});
   const saved=await p.evaluate(id=>app.db.getById(id),'capture-test-'+uuidA);
   assert.equal(saved.amount,35000);assert.equal(saved.wallet,'Tunai');assert.equal(saved.receipt,undefined);assert.equal(saved.source,undefined);assert.deepEqual(await ledger(),{count:1,db:1});
   await p.waitForFunction(()=>!document.querySelector('#sheet').open);
   // Cancel another ordinary review; no ACK; reopening preserves only remaining draft.
   await open();assert.equal(await p.locator('[data-capture-id]').count(),1);
   await p.locator('[data-capture-id="'+uuidB+'"]').click();await p.locator('#txf').waitFor();await p.locator('#txf [data-close]').click();assert.deepEqual(await ledger(),{count:1,db:1});assert.equal((await messages()).length,2);
   await open();await p.locator('#capture-native-disconnect').click();assert.equal((await messages()).length,2);assert.deepEqual(await ledger(),{count:1,db:1});
   // Lost ACK replay has same stable ID. No write and no auto-ACK.
   await hello();await p.waitForFunction(()=>!document.querySelector('#capture-native-connect').disabled);
   await connect();await send([make()]);await p.locator('[data-capture-id]').click();await p.waitForFunction(()=>document.querySelectorAll('[data-capture-id]').length===0);assert.deepEqual(await ledger(),{count:1,db:1});assert.equal((await messages()).length,1);
   await p.locator('#capture-native-disconnect').click();
   // Namespace switch while pending clears UI and refuses ACK.
   await hello();await p.waitForFunction(()=>!document.querySelector('#capture-native-connect').disabled);
   await connect();await send([make(uuidB)]);await p.locator('[data-capture-id]').waitFor();await p.locator('[data-capture-id]').click();await p.locator('#txf').waitFor();
   await p.evaluate(()=>app.db.useNamespace('k3-stale-fixture'));await p.waitForFunction(()=>!document.querySelector('#sheet').open&&!document.querySelector('#txf[data-native-capture]'));assert.equal((await ledger()).db,0);assert.equal((await messages()).length,1);
   await p.evaluate(()=>app.db.useNamespace(''));assert.deepEqual(await ledger(),{count:1,db:1});
   // Family state disables the staging card; demo route has no bridge.
   await p.evaluate(()=>{app.state.sharedWorkspace=true;app.render();});assert.ok(await p.locator('#capture-native-entry').isDisabled());
   await p.goto(origin+'/index.html?demo=1#tx');await p.locator('#tx-inbox-share').waitFor();assert.equal(await p.locator('#capture-native-entry').count(),0);
   await hello();await p.waitForTimeout(80);assert.deepEqual(await messages(),[]);
   await ctx.close();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS K3 pure protocol validation, staging gate, trusted MessageChannel, explicit consent, replay rejection, local confirm/ACK, cancel, stale namespace, duplicate retry, demo/family lock, ID/EN 390/1440. Native TWA/DAL not tested.');
 }finally{await browser.close();await Promise.all([close(stage),close(normal)]);}
})().catch(e=>{console.error(e);process.exitCode=1;stage.close();normal.close()});
