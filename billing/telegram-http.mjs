import { createServer } from 'node:http';
import { compareSecret, validWebhookSecret } from './telegram-core.mjs';

const MAX_BODY=16*1024;
const STATUS=new Set([400,401,403,404,409,413,415,429]);
const API='/api/telegram/';
async function bodyOf(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json') throw Object.assign(new Error(),{status:415});
  if (Number(req.headers['content-length'])>MAX_BODY) throw Object.assign(new Error(),{status:413});
  let size=0;const chunks=[];
  for await (const part of req) {
    size+=part.length;
    if(size>MAX_BODY)throw Object.assign(new Error(),{status:413});
    chunks.push(part);
  }
  let body;
  try {body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Object.assign(new Error(),{status:400});}
  if(!body||typeof body!=='object'||Array.isArray(body))throw Object.assign(new Error(),{status:400});
  return body;
}
export function telegramHttp({ service, verifyToken, webhookSecret, origin, localPolling=false, serveWeb }) {
  const url=new URL(origin);
  const local=localPolling===true && url.protocol==='http:' && url.hostname==='localhost' && !!url.port;
  const secure=!localPolling && url.protocol==='https:' && validWebhookSecret(webhookSecret);
  if(!service||typeof verifyToken!=='function'||url.origin!==origin||(!local&&!secure)||
      (local&&typeof serveWeb!=='function'))throw new Error('telegram_http_configuration_invalid');
  return createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    const send=(status,body)=>{res.statusCode=status;res.end(JSON.stringify(body));};
    try{
      // The local poller has no incoming webhook and no reverse proxy; defend against DNS rebinding.
      if(local&&req.headers.host!==url.host)return send(403,{error:'forbidden'});
      if(local&&['GET','HEAD'].includes(req.method))return await serveWeb(req,res);
      if(req.method!=='POST')return send(404,{error:'not_found'});
      const route=(req.url||'').startsWith(API)?req.url.slice(API.length):'';
      if(route==='webhook'){
        if(local)return send(404,{error:'not_found'});
        if(!compareSecret(req.headers['x-telegram-bot-api-secret-token'],webhookSecret))return send(403,{error:'forbidden'});
        return send(200,await service.webhook(await bodyOf(req)));
      }
      if(!['status','pair','confirm','disconnect','approve','discard'].includes(route))return send(404,{error:'not_found'});
      if(req.headers.origin!==origin)return send(403,{error:'forbidden'});
      const jwt=req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_.-]{1,8192})$/)?.[1];
      const user=jwt?await verifyToken(jwt).catch(()=>null):null;
      if(user?.email_verified!==true||typeof user.uid!=='string')return send(401,{error:'unauthorized'});
      const body=await bodyOf(req);
      const result=route==='status'?await service.status(user.uid):route==='pair'?await service.begin(user.uid):
        route==='confirm'?await service.confirm(user.uid,body.code):route==='disconnect'?await service.disconnect(user.uid):
        route==='approve'?await service.approve(user.uid,body.id,body.review):await service.discard(user.uid,body.id);
      if(result.error)return send(STATUS.has(result.status)?result.status:503,{error:result.error});
      return send(200,result);
    }catch(error){return send(STATUS.has(error.status)?error.status:503,{error:'request_failed'});}
  });
}
