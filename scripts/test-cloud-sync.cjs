const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),origin='https://cloud-sync-fixture.invalid';
const appModule='export const initializeApp=()=>({});';
const authModule=`
export const getAuth=()=>({});
export const isSignInWithEmailLink=()=>false;
export const getRedirectResult=async()=>null;
export const onAuthStateChanged=(_a,cb)=>{window.fixture.auth=cb;queueMicrotask(()=>cb({uid:'owner',email:'owner@example.invalid'}));};
`;
const firestoreModule=`
const f=window.fixture;
const ref=(d,...parts)=>({path:[d?.path,...parts].filter(Boolean).join('/')});
export const persistentMultipleTabManager=()=>({});
export const persistentLocalCache=()=>({});
export const initializeFirestore=()=>({});
export const getFirestore=()=>({});
export const collection=ref,doc=ref;
export const getDocs=async(r)=>{f.getDocs.push(r.path);throw Error('unexpected complete query');};
export const getDoc=async(r)=>{f.getDoc.push(r.path);return f.doc(null);};
export function onSnapshot(r,_options,next,error){
  const item={path:r.path,next,error,stopped:false};f.watches.push(item);
  return ()=>{item.stopped=true;};
}
export function writeBatch(){const ops=[];return {
  set:(r,data)=>ops.push({type:'set',ref:r.path,data}),
  delete:r=>ops.push({type:'delete',ref:r.path}),
  commit:()=>{f.writes.push(...ops);return f.hold?new Promise((resolve,reject)=>{f.release=resolve;f.reject=reject;}):Promise.resolve();}
};}
export const setDoc=async(r,data)=>{f.writes.push({type:'set',ref:r.path,data});};
`;
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.MVP_BROWSER||'chrome'});
 try{
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin==='https://www.gstatic.com'&&u.pathname.startsWith('/firebasejs/10.12.2/')){
    const modules={'firebase-app.js':appModule,'firebase-auth.js':authModule,'firebase-firestore.js':firestoreModule};
    const source=modules[u.pathname.split('/').at(-1)];
    return source?route.fulfill({status:200,headers:{'access-control-allow-origin':origin},contentType:'text/javascript',body:source}):route.abort();
   }
   if(u.origin!==origin)return route.abort();
   if(u.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Cloud sync fixture</title>'});
   const rel=u.pathname.slice(1);if(!/^js\/[\w./-]+\.js$/.test(rel))return route.abort();
   if(rel==='js/config/firebase-config.js')return route.fulfill({status:200,contentType:'text/javascript',body:'export const firebaseConfig={apiKey:"AIza'+'A'.repeat(35)+'",authDomain:"fixture.firebaseapp.com",projectId:"fixture-project",appId:"1:123456789:web:abcdef123"};export const vapidKey="";'});
   const target=path.resolve(root,rel);if(!target.startsWith(root+path.sep)||!fs.existsSync(target))return route.abort();
   return route.fulfill({status:200,contentType:'text/javascript',body:fs.readFileSync(target)});
  });
  const p=await context.newPage();p.setDefaultTimeout(10000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin);
  await p.evaluate(async()=>{
   const f=window.fixture={watches:[],getDocs:[],getDoc:[],writes:[],applied:[],metaApplied:[],ledger:[],hold:true,auth:null};
   f.item=(id,amount=1000,createdAt=100)=>({id,type:'expense',amount,date:'2026-12-28',category:'Kebutuhan',subcategory:'',wallet:'Tunai',note:id,createdAt});
   f.doc=(value,cache=false,pending=false)=>({metadata:{fromCache:cache,hasPendingWrites:pending},exists:()=>value!==null,data:()=>value});
   f.query=(items,cache=false,pending=false,changes=1)=>({metadata:{fromCache:cache,hasPendingWrites:pending},docs:items.map(i=>f.doc(i,cache,pending)),docChanges:()=>Array.from({length:changes},()=>({}))});
   f.emit=(suffix,snap)=>{const w=f.watches.filter(x=>x.path.endsWith(suffix)&&!x.stopped).at(-1);if(!w)throw Error('missing watcher '+suffix);w.next(snap);};
   f.ledger=[f.item('knownDeleted'),f.item('localNew',3000,200)];
   localStorage.setItem('cloudIds:owner',JSON.stringify(['knownDeleted']));
   const c=await import('/js/services/cloud.js');window.cloudFixture=c;
   await c.init({getItems:()=>f.ledger,getMeta:()=>({budgets:{}}),switchWorkspace:async({uid})=>{if(uid==='other')f.ledger=[f.item('otherLocal')];},
    setPrivateWallets:async()=>{},setItems:async(items)=>{f.ledger=structuredClone(items);f.applied.push(items.map(i=>i.id));},
    setMeta:async(meta,initial)=>f.metaApplied.push({meta,initial})});
  });
  await p.waitForFunction(()=>window.fixture.watches.length===3);
  await p.evaluate(()=>{
   const f=window.fixture;
   // Empty cache is not authoritative, particularly when local-only data exists.
   f.emit('transactions',f.query([],true));f.emit('meta/state',f.doc(null,true));f.emit('meta/sync',f.doc(null,true));
  });
  assert.deepEqual(await p.evaluate(()=>fixture.applied),[]);
  await p.evaluate(()=>{
   const f=fixture;
   f.emit('transactions',f.query([f.item('remote')]));
   f.emit('meta/state',f.doc({budgets:{a:1}}));f.emit('meta/sync',f.doc({resetAt:50}));
  });
  await p.waitForFunction(()=>fixture.writes.length===1);
  assert.deepEqual(await p.evaluate(()=>fixture.writes.map(x=>x.ref)),['users/owner/transactions/localNew']);
  assert.deepEqual(await p.evaluate(()=>fixture.applied),[]);
  assert.equal(await p.evaluate(()=>fixture.getDocs.length),0);
  // Local writes and following sync acknowledgement reuse the exact same listener.
  await p.evaluate(()=>{const f=fixture;f.emit('transactions',f.query([f.item('remote'),f.item('localNew',3000,200)],false,true));});
  assert.deepEqual(await p.evaluate(()=>fixture.applied),[]);
  await p.evaluate(()=>{const f=fixture;f.emit('transactions',f.query([f.item('remote'),f.item('localNew',3000,200)],false,false,0));f.release();});
  await p.waitForFunction(()=>fixture.applied.length===1 && cloudFixture.getStatus().status==='synced');
  assert.deepEqual(await p.evaluate(()=>fixture.applied.at(-1)),['remote','localNew']);
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('cloudIds:owner'))),['remote','localNew']);
  assert.equal(await p.evaluate(()=>fixture.watches.filter(x=>x.path==='users/owner/transactions').length),1);
  assert.equal(await p.evaluate(()=>fixture.watches.filter(x=>x.path==='users/owner/meta/state').length),1);
  assert.equal(await p.evaluate(()=>fixture.watches.filter(x=>x.path==='users/owner/meta/sync'&&x.stopped).length),1);
  // Cache, pending and reconnect metadata do not replace or resurrect data.
  await p.evaluate(()=>{const f=fixture;f.emit('transactions',f.query([],true));f.emit('transactions',f.query([],false,true));});
  assert.equal(await p.evaluate(()=>fixture.applied.length),1);
  await p.evaluate(()=>{const f=fixture;f.emit('transactions',f.query([f.item('remote',2000)],false,false));});
  await p.waitForFunction(()=>fixture.applied.length===2);
  assert.deepEqual(await p.evaluate(()=>fixture.ledger.map(x=>[x.id,x.amount])),[['remote',2000]]);
  await p.evaluate(()=>{const f=fixture;f.emit('transactions',f.query([f.item('remote',2000)],false,false,0));});
  assert.equal(await p.evaluate(()=>fixture.applied.length),2);
  // Quota error retains local ledger and makes the error explicit.
  await p.evaluate(()=>{const w=fixture.watches.find(x=>x.path==='users/owner/transactions');w.error(Object.assign(Error('quota'),{code:'resource-exhausted'}));});
  assert.match(await p.evaluate(()=>cloudFixture.getStatus().error),/Kuota sinkronisasi/);
  assert.deepEqual(await p.evaluate(()=>fixture.ledger.map(x=>x.id)),['remote']);
  // Switch user while late old callbacks arrive; never apply old-account data.
  await p.evaluate(()=>fixture.auth({uid:'other',email:'other@example.invalid'}));
  await p.waitForFunction(()=>fixture.watches.filter(x=>x.path.startsWith('users/other/')).length===3);
  await p.evaluate(()=>{const f=fixture;f.watches.find(x=>x.path==='users/owner/transactions').next(f.query([f.item('oldLeak')]));});
  assert.deepEqual(await p.evaluate(()=>fixture.ledger.map(x=>x.id)),['otherLocal']);
  assert.ok(await p.evaluate(()=>fixture.watches.filter(x=>x.path.startsWith('users/owner/')).every(x=>x.stopped)));
  await p.evaluate(()=>{const w=fixture.watches.find(x=>x.path==='users/other/transactions');w.error(Object.assign(Error('quota'),{code:'resource-exhausted'}));});
  await p.waitForFunction(()=>cloudFixture.getStatus().status==='error');
  assert.deepEqual(await p.evaluate(()=>fixture.ledger.map(x=>x.id)),['otherLocal']);
  assert.equal(await p.evaluate(()=>fixture.getDocs.length),0);
  assert.ok(await p.evaluate(()=>fixture.watches.filter(x=>x.path.startsWith('users/other/')).every(x=>x.stopped)));
  assert.deepEqual(errors,[]);
  console.log('PASS: single authoritative listener, offline cache safety, deletion, local pending upload, reconnect, quota error, and account isolation. No Firebase network.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
