import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { firebaseConfig } from '../js/config/firebase-config.js';
import { createTelegramService } from './telegram-core.mjs';
import { telegramHttp } from './telegram-http.mjs';
import { telegramFirestoreStore } from './telegram-firestore.mjs';

// Deliberately staged: refuses the current public Firebase project and production hostname.
const project=process.env.RAGAD_TELEGRAM_TEST_PROJECT;
const appUrl=new URL(process.env.RAGAD_TELEGRAM_APP_ORIGIN || 'https://ragad.id');
if(process.env.RAGAD_TELEGRAM_STAGE!=='staging'||!project||project===firebaseConfig?.projectId||
    process.env.GOOGLE_CLOUD_PROJECT!==project||appUrl.protocol!=='https:'||
    appUrl.hostname==='ragad.id'||appUrl.hostname.endsWith('.ragad.id')||appUrl.href!==appUrl.origin+'/') {
  throw new Error('Telegram staging requires a separate test Firebase project and HTTPS staging origin.');
}
const app=initializeApp({projectId:project}), auth=getAuth(app), db=getFirestore(app);
const store=telegramFirestoreStore(db);
const service=createTelegramService({store,botUsername:process.env.RAGAD_TELEGRAM_BOT_USERNAME});
const server=telegramHttp({service,verifyToken:token=>auth.verifyIdToken(token,true),webhookSecret:process.env.RAGAD_TELEGRAM_WEBHOOK_SECRET,origin:appUrl.origin});
server.listen(Number(process.env.RAGAD_TELEGRAM_PORT||8793),'127.0.0.1');
