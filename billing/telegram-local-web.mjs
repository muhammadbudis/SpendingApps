import { readFileSync, readdirSync, statSync, createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { firebaseConfig as publicRagad } from '../js/config/firebase-config.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json; charset=utf-8',
  webmanifest:'application/manifest+json',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',woff2:'font/woff2',mp4:'video/mp4'};
const projectRx=/^[a-z][a-z0-9-]{3,39}$/;

// Public web SDK config only; no service-account key should ever be accepted here.
export function validatedLocalConfig(project,input){
  if(!projectRx.test(project||'')||project===publicRagad?.projectId)throw new Error('telegram_requires_test_project');
  let raw;
  try{raw=typeof input==='string'?JSON.parse(input):input;}catch{throw new Error('telegram_public_config_invalid');}
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||
      Object.keys(raw).some(k=>!['projectId','apiKey','authDomain','appId','storageBucket','messagingSenderId','measurementId'].includes(k))||
      raw.projectId!==project||raw.authDomain!==project+'.firebaseapp.com'||
      typeof raw.apiKey!=='string'||!/^AIza[\w-]{30,45}$/.test(raw.apiKey)||
      typeof raw.appId!=='string'||!/^1:\d{5,20}:web:[a-f0-9]{6,40}$/.test(raw.appId))
    throw new Error('telegram_public_config_invalid');
  const config={projectId:project,apiKey:raw.apiKey,authDomain:raw.authDomain,appId:raw.appId};
  if(typeof raw.storageBucket==='string'&&[project+'.firebasestorage.app',project+'.appspot.com'].includes(raw.storageBucket))config.storageBucket=raw.storageBucket;
  if(typeof raw.messagingSenderId==='string'&&/^\d{5,20}$/.test(raw.messagingSenderId))config.messagingSenderId=raw.messagingSenderId;
  return config;
}

export function createTelegramLocalWeb({project,publicConfig}={}){
  const config=validatedLocalConfig(project,publicConfig);
  const files=new Set(['index.html','privasi.html','syarat.html','paket.html','version.json','manifest.webmanifest','sw.js','data/gold.json']);
  for(const dir of ['js','assets','css']) for(const file of readdirSync(path.join(root,dir),{recursive:true})){
    if(/\.(?:js|css|png|jpg|svg|woff2|mp4)$/.test(file))files.add(dir+'/'+file.replaceAll('\\','/'));
  }
  return function serve(req,res){
    const pathname=new URL(req.url,'http://localhost').pathname;
    const file=pathname==='/'?'index.html':pathname.slice(1);
    if(!['GET','HEAD'].includes(req.method)||!files.has(file)){res.statusCode=404;return res.end('{"error":"not_found"}');}
    res.setHeader('Content-Type',types[path.extname(file).slice(1)]);
    res.setHeader('Cache-Control','private, no-store');
    const write=data=>{res.setHeader('Content-Length',Buffer.byteLength(data));return res.end(req.method==='HEAD'?undefined:data);};
    if(file==='index.html'){
      // The public app and tracked index.html are not changed; this flag exists only on this server.
      const html=readFileSync(path.join(root,file),'utf8').replace('</head>',
        '<meta name="ragad-telegram" content="local-staging"><meta name="ragad-telegram-project" content="'+project+'"></head>');
      return write(html);
    }
    if(file==='js/config/firebase-config.js')return write('export const firebaseConfig='+JSON.stringify(config)+';export const vapidKey="";');
    if(file==='js/config/auth-config.js')return write('export const authConfig={turnstileSiteKey:"",authWorkerUrl:""};');
    // No offline cache or production config retained by the local test instance.
    if(file==='sw.js')return write("self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',event=>event.waitUntil(self.registration.unregister()));");
    const target=path.resolve(root,file);
    if(!target.startsWith(root+path.sep)||!statSync(target).isFile()){res.statusCode=404;return res.end();}
    res.setHeader('Content-Length',statSync(target).size);
    if(req.method==='HEAD')return res.end();
    createReadStream(target).on('error',()=>res.destroy()).pipe(res);
  };
}
