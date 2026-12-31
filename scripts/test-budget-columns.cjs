const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{preview}=require('./preview.cjs');const server=http.createServer(preview);
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});const shots=process.env.RAGAD_BUDGET_COLUMN_SHOTS;
try{
 for(const [width,height] of [[390,844],[1024,960],[1440,960],[1440,540]])for(const lang of ['id','en']){
  const ctx=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Jakarta',serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[],unexpected=[];await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')&&['GET','HEAD'].includes(r.request().method())?r.continue():(unexpected.push(r.request().url()),r.abort()));
  await ctx.addInitScript(lang=>{localStorage.setItem('lang',lang);localStorage.removeItem('budgetOpen')},lang);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/index.html?demo=1#budgets');await p.locator('.budget-columns').waitFor();
  const snapshot=()=>p.evaluate(()=>JSON.stringify({budgets:app.state.mbudgets,items:app.state.items,cats:app.state.cats}));
  const original=await snapshot(),desktop=width>=900;
  // Clicking an off-screen summary can scroll the page or rail. Compare each card
  // in its own rail's content coordinates, not its position in the viewport.
  const layout=async sel=>p.locator(sel).evaluateAll(async els=>{
    await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    return els.map(el=>{const r=el.getBoundingClientRect(),parent=el.parentElement,q=parent.getBoundingClientRect();
      return {x:Math.round(r.x-q.x+parent.scrollLeft),y:Math.round(r.y-q.y+parent.scrollTop),w:Math.round(r.width),h:Math.round(r.height),open:el.open}});
  });
  const shot=async name=>{if(shots){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,name+'-'+height+'.png')});}};
  const items=p.locator('.budget-columns>.bgroup');assert((await items.count())>=3);
  const names=await items.evaluateAll(els=>els.map(el=>el.dataset.g));
  if(desktop){assert.deepEqual(names.slice(0,3),['Kebutuhan','Keinginan','Tabungan']);if(names.includes('Transfer'))assert.equal(names[3],'Transfer');}
  let before=await layout('.budget-columns>.bgroup');
  if(desktop){assert(before.every(x=>x.y===before[0].y));assert(new Set(before.map(x=>x.x)).size===before.length);}
  else assert(before.every((x,i)=>i===0||x.y>=before[i-1].y+before[i-1].h));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await shot('overview-before-open-'+width+'-'+lang);
  const target=p.locator('.budget-columns>.bgroup[data-g="Keinginan"]');
  const idx=names.indexOf('Keinginan');assert(idx>=0);
  await target.locator('summary').first().click();assert(await target.evaluate(el=>el.open));
  const after=await layout('.budget-columns>.bgroup');assert(after[idx].h>before[idx].h);
  if(desktop)for(let i=0;i<before.length;i++){assert.equal(after[i].x,before[i].x);assert.equal(after[i].y,before[i].y);if(i!==idx)assert.equal(after[i].h,before[i].h);}
  assert(await target.locator('.bg-body').isVisible());await shot('overview-wants-open-'+width+'-'+lang);
  if(width===1440&&names.length>4){
   const rail=p.locator('.budget-columns'); const fully=await rail.evaluate(el=>[...el.children].filter(c=>c.getBoundingClientRect().right<=el.getBoundingClientRect().right+2).length);assert.equal(fully,4);
   await p.locator('.budget-register [data-rail-next]').click();await p.waitForFunction(()=>document.querySelector('.budget-columns').scrollLeft>5);
   await p.locator('.budget-register [data-rail-prev]').click();await p.waitForFunction(()=>document.querySelector('.budget-columns').scrollLeft<5);
   await p.setViewportSize({width:390,height:844});
   await p.waitForFunction(()=>{const rail=document.querySelector('.budget-columns');return rail && [...rail.children].every(card=>Math.abs(card.getBoundingClientRect().left-rail.firstElementChild.getBoundingClientRect().left)<2);});
   assert(await target.evaluate(el=>el.open));
   await p.setViewportSize({width:1440,height:960});
   await p.waitForFunction(()=>document.querySelector('.budget-columns').firstElementChild.dataset.g==='Kebutuhan');
   assert(await target.evaluate(el=>el.open));
   assert.equal(await p.locator('.budget-register .budget-rail-tools').count(),1);
  }
  if(await target.locator('[data-budget]').count()){
    await target.locator('[data-budget]').first().click();await p.locator('#bf').waitFor();await p.keyboard.press('Escape');await p.locator('#sheet').waitFor({state:'hidden'});
  }
  assert.equal(await snapshot(),original);
  await p.locator('#bp-edit-saved').click();await p.locator('#bp-form').waitFor();
  if(desktop){
    const groups=p.locator('.bp-edit-group');assert((await groups.count())>=3);
    const a=await layout('.bp-edit-group');assert(a.every(item=>item.y===a[0].y));const g=p.locator('.bp-edit-group[data-category="Keinginan"]');const list=await groups.evaluateAll(els=>els.map(el=>el.dataset.category));const i=list.indexOf('Keinginan');assert(i>=0);
    await g.locator('summary').click();const b=await layout('.bp-edit-group');
    for(let j=0;j<a.length;j++){assert.equal(a[j].x,b[j].x);assert.equal(a[j].y,b[j].y);if(i!==j)assert.equal(a[j].h,b[j].h);}
    await g.locator('summary').click();assert(await g.evaluate(el=>el.open));
    await p.evaluate(()=>scrollTo(0,0));await shot('editor-columns-'+width+'-'+lang);
    if(width===1440){
     const field=p.locator('#bp-amount-0'),old=await field.inputValue();
     await field.fill('1234567');
     await p.setViewportSize({width:390,height:844});
     await p.waitForFunction(()=>!document.querySelector('.bp-edit-group'));
     assert.equal((await field.inputValue()).replace(/\D/g,''),'1234567');assert(await field.isVisible());
     await p.setViewportSize({width:1440,height:960});
     await p.waitForFunction(()=>!!document.querySelector('.bp-edit-group'));
     assert.equal((await field.inputValue()).replace(/\D/g,''),'1234567');assert(await field.isVisible());
     await field.fill(old);
    }
  } else {assert.equal(await p.locator('.bp-edit-group').count(),0);assert(await p.locator('#bp-amount-0').isVisible());}
  assert.equal(await snapshot(),original);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  // Bulk edit dialog keeps parallel categories on desktop and original chooser on mobile.
  await p.evaluate(async()=>{const {openBudgetEditor}=await import('/js/pages/budgets.js');openBudgetEditor(app.state.bmonth);});
  await p.locator('#bbf').waitFor();
  assert.equal(await p.locator('#budget-group').inputValue(),desktop?'all':'0');
  if(desktop){
   const a=await layout('.bulk-g-columns>.bulk-g');assert(a.every(x=>x.y===a[0].y));
   const list=await p.locator('.bulk-g-columns>.bulk-g').evaluateAll(el=>el.map(x=>x.dataset.group));const i=list.indexOf('Keinginan');
   await p.locator('.bulk-g[data-group="Keinginan"]>summary').click();const b=await layout('.bulk-g-columns>.bulk-g');for(let j=0;j<a.length;j++){assert.equal(a[j].x,b[j].x);assert.equal(a[j].y,b[j].y);if(i!==j)assert.equal(a[j].h,b[j].h);}
   await shot('bulk-editor-'+width+'-'+lang);
  }else assert.equal(await p.locator('.bulk-g:not([hidden])').count(),1);
  await p.keyboard.press('Escape');await p.locator('#sheet').waitFor({state:'hidden'});
  assert.equal(await snapshot(),original);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await ctx.close();
 }
 console.log('PASS budget columns: 390/1024/1440 ID/EN, including short desktop viewport, independent overview/plan/bulk disclosure, stable other columns and saved data, mobile single column.');
}finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
