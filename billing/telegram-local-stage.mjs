import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createTelegramService } from './telegram-core.mjs';
import { telegramFirestoreStore } from './telegram-firestore.mjs';
import { telegramHttp } from './telegram-http.mjs';
import { telegramPoller } from './telegram-poll.mjs';
import { createTelegramLocalWeb, validatedLocalConfig } from './telegram-local-web.mjs';

async function main(){
  const project=process.env.RAGAD_TELEGRAM_TEST_PROJECT;
  const port=Number(process.env.RAGAD_TELEGRAM_PORT||8793);
  const email=String(process.env.RAGAD_TELEGRAM_TEST_EMAIL||'').trim().toLowerCase();
  if(process.env.RAGAD_TELEGRAM_STAGE!=='local'||project!==process.env.GOOGLE_CLOUD_PROJECT||
      !Number.isInteger(port)||port<1024||port>65535||!email||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw Error('telegram_local_stage_not_configured');
  const publicConfig=validatedLocalConfig(project,process.env.RAGAD_TELEGRAM_PUBLIC_CONFIG);
  const bot=process.env.RAGAD_TELEGRAM_BOT_USERNAME;
  const allowedChat=process.env.RAGAD_TELEGRAM_ALLOWED_CHAT_ID===undefined?undefined:Number(process.env.RAGAD_TELEGRAM_ALLOWED_CHAT_ID);
  const app=initializeApp({projectId:project}),auth=getAuth(app),db=getFirestore(app);
  const store=telegramFirestoreStore(db),service=createTelegramService({store,botUsername:bot});
  const origin='http://localhost:'+port,controller=new AbortController();
  const poller=telegramPoller({service,username:bot,token:process.env.RAGAD_TELEGRAM_BOT_TOKEN,allowedChat,signal:controller.signal});
  const server=telegramHttp({service,origin,localPolling:true,serveWeb:createTelegramLocalWeb({project,publicConfig}),
    async verifyToken(idToken){
      const user=await auth.verifyIdToken(idToken,true);
      return user.email_verified===true&&String(user.email||'').toLowerCase()===email&&user.firebase?.sign_in_provider==='google.com'?user:null;
    }});
  const stop=()=>{controller.abort();if(server.listening)server.close();};
  process.once('SIGINT',stop);process.once('SIGTERM',stop);
  try{
    // Verify test-project Firestore connectivity without writing anything; never inspect production.
    console.log('Checking Firebase staging connection...');
    try { await db.doc('ragadTelegramAccounts/local-stage-probe').get(); }
    catch { throw Error('telegram_test_firestore_unavailable'); }
    // Read-only check of bot identity and any existing webhook; never delete or change a webhook.
    console.log('Checking staging bot identity and polling configuration...');
    await poller.initialize();
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
    console.log('Telegram staging ready on '+origin+' (loopback polling only).');
    await poller.run();
  }finally{stop();}
}
main().catch(error=>{
  // Do not expose SDK errors or upstream URLs which might include sensitive values.
  const allowed=new Set(['telegram_local_stage_not_configured','telegram_requires_test_project','telegram_public_config_invalid',
    'telegram_polling_configuration_invalid','telegram_configuration_invalid','telegram_http_configuration_invalid',
    'telegram_test_firestore_unavailable','telegram_bot_identity_mismatch','telegram_webhook_exists_or_unknown','telegram_auth_or_polling_conflict','telegram_network_error']);
  console.error('Telegram staging stopped: '+(allowed.has(error?.message)?error.message:'configuration_or_service_error'));
  process.exitCode=1;
});
