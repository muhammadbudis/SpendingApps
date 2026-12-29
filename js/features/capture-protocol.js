// K3 protocol: strict, versioned synthetic test-only schema. No DOM, cloud or storage.
export const CAPTURE_MAX=20;
export const CAPTURE_AGE=24*60*60*1000;
export const CAPTURE_SKEW=60*1000;
export const CAPTURE_SESSION=5*60*1000;
export const CAPTURE_LIMIT=24*1024;
const noncePattern=/^[0-9a-f]{32}$/;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const secret=/\b(?:otp|pin|cvv|cvc|password|passcode|sandi|verification|verifikasi|kode|rahasia|token|rekening|account|balance|saldo|ref|reference|referensi|approval|rrn|email|nomor|number|card)\b/i;
export function exactKeys(value,keys){return value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));}
function decode(raw,limit){if(typeof raw!=='string'||raw.length>limit)return null;try{return JSON.parse(raw);}catch{return null;}}
export function parseCaptureHello(raw){const msg=decode(raw,160);return exactKeys(msg,['type','v'])&&msg.type==='ragad.capture.hello'&&msg.v===1;}
export function safeCaptureMerchant(merchant){
  return typeof merchant==='string' && merchant.length>=1 && merchant.length<=80 && merchant===merchant.trim() && merchant===merchant.normalize('NFKC')
    && /^[\p{L}][\p{L}\p{M} &.'()-]*$/u.test(merchant) && !secret.test(merchant);
}
export function validCaptureId(id){return typeof id==='string'&&uuidPattern.test(id);}
export function parseCaptureBatch(raw,nonce,now=Date.now()){
  if(typeof nonce!=='string'||!noncePattern.test(nonce)||!Number.isFinite(now))return null;
  const msg=decode(raw,CAPTURE_LIMIT);
  if(!exactKeys(msg,['type','v','nonce','drafts'])||msg.type!=='ragad.capture.batch'||msg.v!==1||msg.nonce!==nonce||!Array.isArray(msg.drafts)||msg.drafts.length>CAPTURE_MAX)return null;
  const ids=new Set(),drafts=[];
  for(const row of msg.drafts){
    if(!exactKeys(row,['id','source','type','amount','occurredAt','merchant'])||!validCaptureId(row.id)||ids.has(row.id)||row.source!=='ragad-test'
      ||!['expense','income'].includes(row.type)||!Number.isSafeInteger(row.amount)||row.amount<=0||row.amount>1000000000
      ||!Number.isSafeInteger(row.occurredAt)||row.occurredAt<now-CAPTURE_AGE||row.occurredAt>now+CAPTURE_SKEW||!safeCaptureMerchant(row.merchant))return null;
    ids.add(row.id);
    drafts.push(Object.freeze({id:row.id,source:row.source,type:row.type,amount:row.amount,occurredAt:row.occurredAt,merchant:row.merchant}));
  }
  return Object.freeze(drafts);
}
export function captureNonce(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');}
export function captureRequest(nonce){return noncePattern.test(nonce)?JSON.stringify({type:'ragad.capture.request',v:1,nonce,max:CAPTURE_MAX}):null;}
export function captureAck(nonce,id){return noncePattern.test(nonce)&&validCaptureId(id)?JSON.stringify({type:'ragad.capture.ack',v:1,nonce,ids:[id]}):null;}
export function captureLedgerId(id){return validCaptureId(id)?'capture-test-'+id:'';}
export function captureDateTime(timestamp){const d=new Date(timestamp),pad=n=>String(n).padStart(2,'0');return {date:d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),time:pad(d.getHours())+':'+pad(d.getMinutes())};}

// Pure gate: loopback fixture or separate explicitly configured HTTPS Pages stage.
// Neither URL parameters nor a marker alone may enable an HTTPS origin.
// Browser loopback uses a same-window fixture; actual HTTPS staging expects a native-origin event with no WindowProxy.
export function captureSender({origin,expectedOrigin,sourceIsWindow,sourceIsNull,trusted,portCount}){
  if(!trusted||origin!==expectedOrigin||portCount!==1)return false;
  if(/^http:\/\/127\.0\.0\.1:[0-9]{1,5}$/.test(expectedOrigin))return sourceIsWindow===true;
  if(/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.pages\.dev$/.test(expectedOrigin))return sourceIsNull===true;
  return false;
}
export function captureGate({origin,marker,configuredOrigin='',cloudEnabled,isDemo}){
  if(typeof origin!=='string'||marker!==origin||cloudEnabled!==false||isDemo!==false)return false;
  if(/^http:\/\/127\.0\.0\.1:[0-9]{1,5}$/.test(origin))return true;
  return origin===configuredOrigin && /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.pages\.dev$/.test(origin);
}
