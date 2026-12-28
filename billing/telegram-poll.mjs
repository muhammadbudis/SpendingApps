import { setTimeout as delay } from 'node:timers/promises';
import { validBotUsername } from './telegram-core.mjs';

export function validBotToken(value){
  return typeof value==='string'&&/^\d{5,16}:[A-Za-z0-9_-]{20,100}$/.test(value);
}
const fail=(code,fatal=false,retry=0)=>Object.assign(new Error(code),{fatal,retry});
const safeId=value=>Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER;

// Outbound polling only. The bot token is known solely to this process's HTTPS client.
// Never log raw requests, URLs, tokens, messages or upstream response descriptions.
export function telegramPoller({service,token,username,fetchImpl=fetch,signal,allowedChat,wait=delay}={}){
  if(!service||typeof service.webhook!=='function'||!validBotToken(token)||!validBotUsername(username)||
      (allowedChat!==undefined&&(!Number.isSafeInteger(allowedChat)||allowedChat<=0)))throw fail('telegram_polling_configuration_invalid',true);
  let offset=0,ready=false;
  async function api(method,body={}){
    if(signal?.aborted)throw fail('telegram_polling_stopped',true);
    let res,data;
    try{
      const timeout=AbortSignal.timeout(method==='getUpdates'?35_000:12_000);
      res=await fetchImpl('https://api.telegram.org/bot'+token+'/'+method,{
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
        redirect:'error',cache:'no-store',signal:signal?AbortSignal.any([signal,timeout]):timeout,
      });
      data=await res.json();
    }catch{throw fail('telegram_network_error',!!signal?.aborted);}
    const code=Number(data?.error_code)||res.status;
    if(!res.ok||data?.ok!==true) {
      if([401,403,409].includes(code))throw fail('telegram_auth_or_polling_conflict',true);
      if(code===429)throw fail('telegram_rate_limited',false,Math.max(1000,Math.min(60_000,(Number(data?.parameters?.retry_after)||5)*1000)));
      throw fail('telegram_request_failed',code>=400&&code<500);
    }
    return data.result;
  }
  async function initialize(){
    const me=await api('getMe');
    if(me?.is_bot!==true||typeof me.username!=='string'||me.username.toLowerCase()!==username.toLowerCase())
      throw fail('telegram_bot_identity_mismatch',true);
    const webhook=await api('getWebhookInfo');
    if(!webhook||typeof webhook.url!=='string'||webhook.url)throw fail('telegram_webhook_exists_or_unknown',true);
    ready=true;
  }
  async function pollOnce(){
    if(!ready)throw fail('telegram_polling_not_initialized',true);
    const list=await api('getUpdates',{offset,timeout:20,limit:50,allowed_updates:['message']});
    if(!Array.isArray(list)||list.length>50||list.some(u=>!safeId(u?.update_id)))throw fail('telegram_update_format_invalid',true);
    for(const update of [...list].sort((a,b)=>a.update_id-b.update_id)){
      if(update.update_id<offset)continue;
      if(allowedChat!==undefined && update.message?.chat?.id!==allowedChat){offset=update.update_id+1;continue;}
      // Storage completes before offset is advanced. The core creates dedup marker + draft atomically.
      const reply=await service.webhook(update);
      if(reply?.method==='sendMessage'&&Number.isSafeInteger(reply.chat_id)&&reply.chat_id>0&&
          reply.chat_id===update.message?.chat?.id&&typeof reply.text==='string'&&reply.text.length>0&&reply.text.length<=4096){
        try{
          await api('sendMessage',{chat_id:reply.chat_id,text:reply.text,protect_content:true});
        }catch(error){
          // A blocked chat / transient send failure must not recreate a persisted financial draft.
          // No credentials or message payloads are logged; a missing pairing reply can be regenerated.
          if(error.retry&&!signal?.aborted)await wait(error.retry,undefined,{signal}).catch(()=>{});
        }
      }
      offset=update.update_id+1;
    }
    return list.length;
  }
  async function run(){
    let backoff=1000;
    while(!signal?.aborted){
      try{await pollOnce();backoff=1000;}
      catch(error){
        if(signal?.aborted)return;
        if(error?.fatal)throw error;
        await wait(error?.retry||backoff,undefined,{signal}).catch(()=>{});
        backoff=Math.min(30_000,backoff*2);
      }
    }
  }
  return {initialize,pollOnce,run};
}
