import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {dailyNeuronLimit,estimateNeurons,measuredNeurons,reserveNeuronBudget,adjustNeuronBudget} from './budget.mjs';
const day='2026-12-29',model='@cf/meta/llama-3.3-70b-instruct-fp8-fast';
test('neuron estimates are conservative, bounded, and unknown models fail closed',()=>{
 const messages=[{role:'system',content:'Budget summary'},{role:'user',content:'belanja bulan ini'}];
 assert.equal(dailyNeuronLimit(),8000);assert.equal(dailyNeuronLimit('999999'),8000);assert.equal(dailyNeuronLimit('NaN'),0);
 assert.equal(estimateNeurons('unknown',messages,450),null);assert.equal(estimateNeurons(model,messages,451),null);
 const cap=estimateNeurons(model,messages,450);
 assert.ok(cap>measuredNeurons(model,{prompt_tokens:20,completion_tokens:100}));
 assert.ok(estimateNeurons(model,[...messages,{role:'user',content:'x'.repeat(4000)}],450)>cap);
 assert.equal(measuredNeurons(model,{}),null);
});
test('D1 conditional reservation cannot exceed the daily budget and separates UTC days',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('./neuron-budget.sql',import.meta.url),'utf8'));
 const db={prepare(query){const stmt=sql.prepare(query);return {bind(...a){return {async run(){await Promise.resolve();return {meta:{changes:stmt.run(...a).changes}};}};}};}};
 try{
  const results=await Promise.all(Array.from({length:10},()=>reserveNeuronBudget(db,day,250,1000)));
  assert.equal(results.filter(Boolean).length,4);
  assert.equal(sql.prepare('SELECT reserved FROM ai_neuron_daily WHERE day=?').get(day).reserved,1000);
  assert.equal(await reserveNeuronBudget(db,day,1,1000),false);
  await adjustNeuronBudget(db,day,250,100);
  assert.equal(await reserveNeuronBudget(db,day,150,1000),true);
  assert.equal(await reserveNeuronBudget(db,'2026-12-30',1000,1000),true);
  // Missing usage report means no adjustment; a provider failure retains the reservation.
  assert.equal(await reserveNeuronBudget(db,day,1,1000),false);
 }finally{sql.close();}
});
