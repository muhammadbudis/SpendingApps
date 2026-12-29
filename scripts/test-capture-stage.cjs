const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{build}=require('./build-capture-stage.cjs');
const parent=fs.mkdtempSync(path.join(os.tmpdir(),'ragad-k3-static-fixture-'));
const out=path.join(parent,'stage'),origin='https://ragad-capture-fixture.pages.dev',fingerprint=Array(32).fill('AA').join(':');
try{
 for(const bad of ['https://ragad.id','https://example.com','https://a.b.pages.dev','http://fixture.pages.dev','https://fixture.pages.dev/'])assert.throws(()=>build({origin:bad,fingerprint,out}));
 assert.throws(()=>build({origin,fingerprint:'fake',out}));
 const dir=build({origin,fingerprint,out});
 assert.equal(dir,out);assert.throws(()=>build({origin,fingerprint,out}));
 const read=f=>fs.readFileSync(path.join(dir,f),'utf8');
 assert.match(read('index.html'),/name="ragad-capture-test" content="https:\/\/ragad-capture-fixture\.pages\.dev"/);
 assert.match(read('index.html'),/worker-src 'none'; connect-src 'self'/);
 assert.doesNotMatch(read('index.html'),/googleapis|firebaseio/);
 assert.equal(read('js/config/firebase-config.js'),'export const firebaseConfig=null,vapidKey="";\n');
 assert.match(read('js/config/capture.js'),/captureStageOrigin = "https:\/\/ragad-capture-fixture\.pages\.dev"/);
 assert.deepEqual(JSON.parse(read('.well-known/assetlinks.json'))[0].target,{namespace:'android_app',package_name:'id.ragad.autocapture.k3',sha256_cert_fingerprints:[fingerprint]});
 assert.equal(JSON.parse(read('manifest.webmanifest')).share_target,undefined);
 for(const forbidden of ['sw.js','.git','billing','functions','_worker.js','firebase','ai-gateway','waitlist-worker'])assert.ok(!fs.existsSync(path.join(dir,forbidden)));
 assert.match(read('_headers'),/frame-ancestors 'none'/);
 console.log('PASS isolated static build: exact stage origin, DAL certificate, cloud config null, CSP, no SW/Functions/production billing or repo metadata.');
}finally{assert.ok(parent.startsWith(os.tmpdir()+path.sep+'ragad-k3-static-fixture-'));fs.rmSync(parent,{recursive:true,force:true});}
