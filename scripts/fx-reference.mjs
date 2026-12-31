// Optional offline build-time reference refresh. Never writes user data or calls Firebase.
// Run explicitly: node scripts/fx-reference.mjs --write
// No scheduled workflow is enabled by this preview.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const source='https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
export function parseReference(xml, now=new Date().toISOString().slice(0,10)){
  if(typeof xml!=='string'||xml.length>200000)throw Error('Invalid ECB response size');
  const date=[...xml.matchAll(/<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]\s*>/g)];
  if(date.length!==1||date[0][1]>now||Number.isNaN(Date.parse(date[0][1])))throw Error('Missing or invalid reference date');
  const raw=Object.create(null);raw.EUR=1;
  for(const m of xml.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"](\d+(?:\.\d+)?)['"]\s*\/?\s*>/g)){
    const rate=Number(m[2]);if(Object.hasOwn(raw,m[1])||!Number.isFinite(rate)||rate<=0)throw Error('Invalid duplicate or nonpositive rate');
    raw[m[1]]=rate;
  }
  if(!raw.IDR||!raw.USD||Object.keys(raw).length<20)throw Error('Incomplete reference rates');
  const rates=Object.fromEntries(Object.keys(raw).sort().map(c=>[c,Math.round(raw.IDR/raw[c]*1e6)/1e6]));
  return {asOf:date[0][1],source,rates};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const response=await fetch(source,{signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('ECB '+response.status);
 const result=parseReference(await response.text());
 console.log(result.asOf,Object.keys(result.rates).length,'currency codes including IDR');
 if(process.argv.includes('--write'))await fs.writeFile(new URL('../js/features/fx-reference-data.js',import.meta.url),'// Build-time ECB reference snapshot. Not a trading rate.\nexport const FX_REFERENCE = Object.freeze('+JSON.stringify(result,null,2)+');\n');
}
