// Build an isolated, synthetic-only HTTPS staging artifact. Never deploys or uploads.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const stageOriginPattern=/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.pages\.dev$/;
const certPattern=/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/;
const packageName='id.ragad.autocapture.k1';
const csp="default-src 'self'; script-src 'self'; worker-src 'none'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; media-src 'self'; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'";
function build({origin,fingerprint,out}){
 assert(stageOriginPattern.test(origin),'Exact dedicated HTTPS project.pages.dev origin required');
 assert(certPattern.test(fingerprint),'Exact SHA-256 certificate fingerprint required; use apksigner output');
 const dest=path.resolve(out);
 assert(dest!==root&&!dest.startsWith(root+path.sep),'Choose a NEW directory outside this checkout');
 assert(!fs.existsSync(dest),'Output must not already exist');
 fs.mkdirSync(dest,{recursive:true});
 function write(rel,content){const file=path.join(dest,rel);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,content);}
 function copy(rel){const src=path.join(root,rel);assert(fs.lstatSync(src).isFile(),'No symlinks or directory copies');write(rel,fs.readFileSync(src));}
 for(const f of ['version.json','data/gold.json'])copy(f);
 for(const dir of ['css','js','assets']){
   for(const rel of fs.readdirSync(path.join(root,dir),{recursive:true})){
     const f=dir+'/'+rel.replaceAll('\\','/');
     if(!/\.(js|css|png|jpg|svg|woff2|mp4|vtt)$/.test(f))continue;
     if(['js/config/firebase-config.js','js/config/capture.js'].includes(f))continue;
     copy(f);
   }
 }
 const original=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert(original.includes('<head>')&&!original.includes('name="ragad-capture-test"'));
 const stage=original.replace('<head>','<head><meta name="ragad-capture-test" content="'+origin+'"><meta name="robots" content="noindex,nofollow">')
  .replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*"\s*>/i,'<meta http-equiv="Content-Security-Policy" content="'+csp+'">')
  .replace(/<title>[^<]*<\/title>/,'<title>Ragad Capture TEST</title>');
 assert(stage.includes(csp)&&stage.includes(origin));
 write('index.html',stage);
 write('js/config/firebase-config.js','export const firebaseConfig=null,vapidKey="";\n');
 const capture=fs.readFileSync(path.join(root,'js/config/capture.js'),'utf8');
 assert(capture.includes("export const captureStageOrigin = '';"));
 write('js/config/capture.js',capture.replace("export const captureStageOrigin = '';","export const captureStageOrigin = "+JSON.stringify(origin)+";"));
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
 delete manifest.share_target;delete manifest.shortcuts;
 manifest.name='Ragad Auto-Capture TEST';manifest.short_name='Ragad TEST';manifest.start_url='./index.html?start=1#tx';
 write('manifest.webmanifest',JSON.stringify(manifest,null,2));
 write('.well-known/assetlinks.json',JSON.stringify([{relation:['delegate_permission/common.handle_all_urls','delegate_permission/common.use_as_origin'],target:{namespace:'android_app',package_name:packageName,sha256_cert_fingerprints:[fingerprint]}}],null,2));
 // Cloudflare Pages static response headers. No Functions, Worker, D1, or real credentials.
 write('_headers',"/*\n  Content-Security-Policy: "+csp+"; frame-ancestors 'none'\n  Cache-Control: no-store\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  X-Robots-Tag: noindex, nofollow\n/.well-known/assetlinks.json\n  Content-Type: application/json\n");
 assert(!fs.existsSync(path.join(dest,'sw.js'))&&!fs.existsSync(path.join(dest,'.git'))&&!fs.existsSync(path.join(dest,'billing')));
 return dest;
}
if(require.main===module){
 const [, ,origin,fingerprint,out]=process.argv;
 if(!origin||!fingerprint||!out)throw Error('Usage: node scripts/build-capture-stage.cjs <exact-pages-origin> <SHA256-certificate-colon-hex-uppercase> <new-output-dir-outside-checkout>');
 console.log('Static test artifact built locally at '+build({origin,fingerprint,out})+' (not deployed).');
}
module.exports={build};
