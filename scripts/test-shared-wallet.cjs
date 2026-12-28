// Browser fixture exercises the actual Family Hub entry point and gated UI with mock client only.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const {preview}=require('./preview.cjs');
const version=require('../version.json').version;
const server=http.createServer(preview);
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({channel:process.env.MVP_BROWSER||'chrome'});
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',timezoneId:'Asia/Jakarta'});
    await ctx.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
    const p=await ctx.newPage();p.setDefaultTimeout(15000);
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(v=>{localStorage.setItem('welcomeSkip','1');localStorage.setItem('ragad:release:/',v)},version);
    await p.goto(origin+'/index.html#home');
    if(await p.locator('#wl-skip').isVisible())await p.locator('#wl-skip').click();
    await p.waitForFunction(()=>!!window.app);
    await p.evaluate(async()=>{
      const {setLang}=await import('/js/core/i18n.js');setLang('id');
      app.state.startedFree=false;app.state.settings.hide=false;app.state.settings.autoHide=false;app.state.revealed=true;
      location.hash='family';app.render();
    });
    const panel=p.locator('#shared-wallet-panel');
    await panel.waitFor();
    assert.match(await panel.innerText(),/Belum aktif/);
    assert.equal(await panel.locator('form').count(),0,'Production cannot initiate sharing');
    await p.evaluate(async()=>{
      const {mountSharedWalletPanel}=await import('/js/features/shared-wallet-panel.js');
      const service=await import('/js/services/shared-wallet.js');
      let profile=null,rows=[],inviteList=[],serial=0;
      const calls=[];
      const owner='fixture-owner';
      const code='12345678-1234-1234-1234-123456789abc.aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
      const fixture={
        async load(){return profile?{wallet:{name:profile},uid:owner,role:'owner',entries:rows,summary:service.sharedWalletSummary(rows),members:[{uid:owner,email:'owner@example.test',role:'owner'}],invites:inviteList}:null},
        async createWallet(name){calls.push('create');profile=name},
        async createInvite(email){calls.push('invite');inviteList=[{id:'invite-fixture',invitedEmail:email}];return code},
        async addEntry(values){calls.push('add');rows.push({...service.validateSharedEntry(values),id:'entry-'+(++serial),authorUid:owner})},
        async deleteEntry(id){calls.push('delete');rows=rows.filter(x=>x.id!==id)},
        async revokeInvite(id){calls.push('revoke');inviteList=inviteList.filter(x=>x.id!==id)},
      };
      window.sharedFixture={calls,code};
      mountSharedWalletPanel(document.querySelector('#shared-wallet-panel'),{enabled:true,clientFactory:()=>fixture});
    });
    await panel.locator('#sw-create').waitFor();
    await panel.locator('[name=name]').fill('Belanja bersama');
    await panel.locator('#sw-create [type=submit]').click();
    await panel.locator('#sw-add').waitFor();
    assert.match(await panel.innerText(),/Belanja bersama/);
    await panel.locator('[name=kind]').selectOption('income');
    await panel.locator('[name=amount]').fill('300000');
    await panel.locator('[name=note]').fill('Dana keluarga');
    await panel.locator('#sw-add [type=submit]').click();
    await panel.getByText('Dana keluarga',{exact:true}).waitFor();
    assert.match(await panel.locator('.shared-wallet-summary strong').innerText(),/300.000/);
    await panel.locator('[name=email]').fill('partner@example.test');
    await panel.locator('#sw-invite [type=submit]').click();
    await panel.locator('#sw-code').waitFor();
    assert.match(await panel.locator('#sw-code').inputValue(),/12345678-/);
    p.once('dialog',d=>d.accept());
    await panel.locator('[data-sw=revoke-invite]').click();
    await panel.locator('[data-sw=revoke-invite]').waitFor({state:'detached'});
    p.once('dialog',d=>d.accept());
    await panel.locator('[data-sw=delete-entry]').click();
    await panel.getByText('Dana keluarga',{exact:true}).waitFor({state:'detached'});
    assert.equal(await p.evaluate(()=>app.state.items.length),0,'Shared fixture never inserts a personal transaction');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Mobile layout');
    // Network loss wipes visible data; reload does not use persistent cache.
    await p.evaluate(()=>window.dispatchEvent(new Event('offline')));
    await panel.locator('[data-sw=refresh]').waitFor();
    assert.equal(await panel.locator('.shared-wallet-summary').count(),0);
    await p.evaluate(async()=>{
      const {mountSharedWalletPanel}=await import('/js/features/shared-wallet-panel.js');
      const service=await import('/js/services/shared-wallet.js');
      const host=document.querySelector('#shared-wallet-panel'),replacement=host.cloneNode(false);
      host.replaceWith(replacement);
      let joined=false;
      const fixture={
        async load(){return joined?{wallet:{name:'Fixture pasangan'},uid:'fixture-member',role:'member',entries:[{kind:'income',amount:20000,date:'2026-12-28',note:'Dana',id:'fixture',authorUid:'other'}],summary:service.sharedWalletSummary([{kind:'income',amount:20000}]),members:[],invites:[]}:null},
        async inspectInvite(){return {name:'Fixture pasangan'}},
        async acceptInvite(){joined=true},
        async leave(){joined=false},
      };
      app.state.settings.hide=true;app.state.revealed=false;
      mountSharedWalletPanel(replacement,{enabled:true,clientFactory:()=>fixture});
    });
    await panel.locator('#sw-inspect').waitFor();
    await panel.locator('[name=code]').fill('test-invite-code');
    await panel.locator('#sw-inspect [type=submit]').click();
    await panel.locator('[data-sw=accept]').waitFor();
    assert.equal(await panel.locator('#sw-add').count(),0,'Preview must not grant access');
    await panel.locator('[data-sw=accept]').click();
    await panel.locator('#sw-add').waitFor();
    assert.equal(await panel.locator('#sw-invite').count(),0,'Members cannot administer invitations');
    assert.equal(await panel.locator('[data-sw=delete-entry]').count(),0,'Cannot delete someone else’s entry');
    assert.ok(await panel.locator('.hidden-amt').count()>=3,'Nominal privacy respected');
    p.once('dialog',d=>d.accept());await panel.locator('[data-sw=leave]').click();
    await panel.locator('#sw-inspect').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS: gated Family Hub, mock create/invite/record/revoke/leave flows, no personal mutation, nominal privacy and mobile layout.');
  }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;server.close()});
