import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { firebaseConfig } from '../js/config/firebase-config.js';
import { createTelegramService } from './telegram-core.mjs';
import { telegramHttp } from './telegram-http.mjs';

// Deliberately staged: refuses the current public Firebase project and production hostname.
const project=process.env.RAGAD_TELEGRAM_TEST_PROJECT;
const appUrl=new URL(process.env.RAGAD_TELEGRAM_APP_ORIGIN || 'https://ragad.id');
if(process.env.RAGAD_TELEGRAM_STAGE!=='staging'||!project||project===firebaseConfig?.projectId||
    process.env.GOOGLE_CLOUD_PROJECT!==project||appUrl.protocol!=='https:'||
    appUrl.hostname==='ragad.id'||appUrl.hostname.endsWith('.ragad.id')||appUrl.href!==appUrl.origin+'/') {
  throw new Error('Telegram staging requires a separate test Firebase project and HTTPS staging origin.');
}
const app=initializeApp({projectId:project}), auth=getAuth(app), db=getFirestore(app);
const draftQuery=(uid,linkId)=>db.collection('ragadTelegramDrafts/'+uid+'/ragadTelegramPending').where('linkId','==',linkId);
const store={
  run(fn){return db.runTransaction(raw=>fn({
    async get(path){const s=await raw.get(db.doc(path));return s.exists?s.data():null;},
    set(path,data){raw.set(db.doc(path),data);},
    create(path,data){raw.create(db.doc(path),data);},
    delete(path){raw.delete(db.doc(path));},
  }));},
  async drafts(uid,linkId){return (await draftQuery(uid,linkId).limit(250).get()).docs.map(d=>d.data());},
  async eraseDrafts(uid,linkId){
    // Revocation itself is atomic; physical cleanup retries up to bounded batches.
    // Even on temporary cleanup failure old link drafts cannot be listed or approved.
    for(let n=0;n<12;n++){
      const docs=(await draftQuery(uid,linkId).limit(200).get()).docs;
      if(!docs.length)return;
      const batch=db.batch();for(const d of docs)batch.delete(d.ref);await batch.commit();
    }
    throw new Error('cleanup_limit');
  },
};
const service=createTelegramService({store,botUsername:process.env.RAGAD_TELEGRAM_BOT_USERNAME});
const server=telegramHttp({service,verifyToken:token=>auth.verifyIdToken(token,true),webhookSecret:process.env.RAGAD_TELEGRAM_WEBHOOK_SECRET,origin:appUrl.origin});
server.listen(Number(process.env.RAGAD_TELEGRAM_PORT||8793),'127.0.0.1');
