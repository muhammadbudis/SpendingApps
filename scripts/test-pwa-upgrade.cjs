const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path');
// Run with a clean prior-release worktree; the test creates only synthetic local data.
// node scripts/test-pwa-upgrade.cjs /path/to/previous-release
if(!process.argv[2])throw Error('A previous-release checkout is required');
const {chromium}=require('playwright');const baseline=path.resolve(process.argv[2]),oldVersion=require(path.join(baseline,'version.json')).version,newVersion=require('../version.json').version;const old=require(path.join(baseline,'scripts/preview.cjs')).preview;const next=require('./preview.cjs').preview;
let current=old,offline=false;const server=http.createServer((req,res)=>offline?req.socket.destroy():current(req,res));
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;const ctx=await chromium.launchPersistentContext('',{channel:'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],viewport:{width:390,height:844},timezoneId:'Asia/Jakarta',reducedMotion:'reduce'});
try{const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/index.html?start=1');await p.locator('#wl-skip').click();await p.waitForFunction(v=>window.app?.VERSION===v&&!!navigator.serviceWorker.controller,oldVersion);
 // Set up one real local transaction through the existing sheet. No account or network data.
 await p.evaluate(async()=>{const {openTxSheet}=await import('/js/pages/transaction-form.js');const {today}=await import('/js/core/format.js');const ym=today().slice(0,7),budgets={[ym]:{'Kebutuhan::Belanja':750000}};await app.db.setKV('wallets',['BSI']);await app.db.setKV('mbudgets',budgets);app.state.extraWallets=['BSI'];app.state.mbudgets=budgets;openTxSheet(null,{mode:'expense',amount:35000,category:'Kebutuhan',subcategory:'Belanja',note:'Synthetic upgrade test',wallet:'BSI'});});
 await p.locator('#txf button[type=submit]').click();await p.waitForFunction(()=>app.state.items.length===1);
 const before=await p.evaluate(async()=>({items:await app.db.getAll(),budgets:await app.db.getKV('mbudgets'),wallets:await app.db.getKV('wallets')}));
 assert.equal(before.items.length,1);assert.equal(before.items[0].amount,35000);assert.equal(before.items[0].wallet,'BSI');assert.deepEqual(before.wallets,['BSI']);assert.equal(Object.values(before.budgets)[0]['Kebutuhan::Belanja'],750000);
 assert(await p.evaluate(async v=> (await caches.keys()).some(x=>x.endsWith(':v'+v)),oldVersion));
 current=next;
 await p.evaluate(async()=>{const {checkUpdate}=await import('/js/services/update.js');checkUpdate();}).catch(()=>{});
 await p.waitForFunction(v=>window.app?.VERSION===v&&app.state.items.length===1,newVersion,{timeout:30000});
 await p.waitForLoadState('networkidle');
 await p.waitForFunction(async v=>{const reg=await navigator.serviceWorker.getRegistration(),controller=navigator.serviceWorker.controller,k=(await caches.keys()).find(x=>x.endsWith(':v'+v));if(!reg?.active||reg.active.state!=='activated'||reg.installing||reg.waiting||!controller||controller!==reg.active||!k)return false;const c=await caches.open(k);return !!(await c.match('index.html'))&&!!(await c.match('js/ui/financial-catalog.js'));},newVersion,{timeout:60000});
 console.log('New service worker activated, precache ready');
 const after=await p.evaluate(async()=>({items:await app.db.getAll(),budgets:await app.db.getKV('mbudgets'),wallets:await app.db.getKV('wallets')}));
 assert.deepEqual(after,before);assert(await p.evaluate(async v=> !(await caches.keys()).some(x=>x.endsWith(':v'+v)),oldVersion));
 await p.evaluate(()=>location.hash='wallets');await p.locator('.wallet-daily-list').waitFor();await p.waitForLoadState('networkidle');console.log('Before offline',p.url());offline=true;await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(v=>window.app?.VERSION===v&&app.state.items.length===1,newVersion);
 await p.evaluate(()=>location.hash='wallets');await p.locator('.wallet-daily-list').waitFor();assert.equal(await p.evaluate(()=>app.state.items[0].amount),35000);await p.locator('[data-wallet-manage="BSI"] img').waitFor();console.log('Offline controller',await p.evaluate(async()=>({controller:!!navigator.serviceWorker.controller,reg:!!(await navigator.serviceWorker.getRegistration()),cached:await caches.keys(),version:app.VERSION})));await p.reload({waitUntil:'domcontentloaded'});await p.locator('.wallet-daily-list').waitFor();assert.equal(await p.evaluate(()=>app.state.items[0].amount),35000);
 assert.deepEqual(errors,[]);console.log('PASS version upgrade '+oldVersion+' -> '+newVersion+': update guard, new cache, old cache removed, synthetic ledger, wallet and budget unchanged, offline reload and wallet route.');
}finally{await ctx.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
