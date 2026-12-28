// Cost guard for Workers AI. Rates are neurons per million tokens, verified in
// Cloudflare's official Workers AI pricing table on 2026-12-29.
// Unknown models fail closed until their rates are reviewed.
const rates=Object.freeze({
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast':[26668,204805],
  '@cf/meta/llama-3.1-8b-instruct-fp8-fast':[4119,34868],
  '@cf/meta/llama-3.2-3b-instruct':[4625,30475],
});
export const dailyNeuronLimit=raw=>{
  const n=Number(raw??8000);return Number.isSafeInteger(n)&&n>0?Math.min(8000,n):0;
};
export function estimateNeurons(model,messages,maxTokens){
 const rate=rates[model];
 if(!rate||!Array.isArray(messages)||!Number.isSafeInteger(maxTokens)||maxTokens<1||maxTokens>450)return null;
 // Conservative UTF-8 byte proxy for tokens plus chat template allowance.
 // This is intentionally an estimate, not a guarantee of provider exact billing.
 const input=256+new TextEncoder().encode(JSON.stringify(messages)).length;
 return Math.ceil((input*rate[0]+maxTokens*rate[1])*1.15/1e6)+5;
}
export function measuredNeurons(model,usage){
 const rate=rates[model],input=usage?.prompt_tokens,output=usage?.completion_tokens;
 if(!rate||!Number.isSafeInteger(input)||!Number.isSafeInteger(output)||input<0||output<0||input>100000||output>100000||input+output===0)return null;
 return Math.ceil((input*rate[0]+output*rate[1])*1.10/1e6)+5;
}
export async function reserveNeuronBudget(db,day,amount,limit){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(limit)||limit<=0||amount>limit)return false;
 await db.prepare('INSERT OR IGNORE INTO ai_neuron_daily (day, reserved) VALUES (?, 0)').bind(day).run();
 const r=await db.prepare('UPDATE ai_neuron_daily SET reserved=reserved+? WHERE day=? AND reserved<=?').bind(amount,day,limit-amount).run();
 return r.meta?.changes===1;
}
export async function adjustNeuronBudget(db,day,reserved,actual){
 // On uncertain inference, never call this: retain the reservation until UTC reset.
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isSafeInteger(reserved)||reserved<=0||!Number.isSafeInteger(actual)||actual<0)throw Error('invalid_budget_adjustment');
 const diff=actual-reserved;
 if(diff!==0)await db.prepare('UPDATE ai_neuron_daily SET reserved=MAX(0,reserved+?) WHERE day=?').bind(diff,day).run();
}
