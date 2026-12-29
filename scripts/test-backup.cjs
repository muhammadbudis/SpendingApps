// Run from repo root. Only the temporary browser context receives the backup.
const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { isDeepStrictEqual: equal } = require('node:util');

async function run() {
  const input = fs.readFileSync(process.argv[2]);
  const original = JSON.parse(input);
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    page.setDefaultTimeout(8000);
    const origin = 'https://ragad.invalid';
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.slice(1);
      if (
        url.origin !== origin ||
        !/^(index\.html|version\.json|data\/gold\.json|(?:js|css|assets)\/[\w./-]+)$/.test(path)
      )
        return route.abort();
      if (path === 'js/config/firebase-config.js')
        return route.fulfill({
          contentType: 'text/javascript',
          body: 'export const firebaseConfig=null,vapidKey=""',
        });
      return route.fulfill({ path });
    });
    await page.goto(origin + '/index.html#data');
    await page.waitForSelector('#restore', { state: 'attached' });
    const restore = async (buffer) => {
      let confirmed = false;
      const accept = (dialog) => {
        confirmed = true;
        return dialog.accept();
      };
      page.on('dialog', accept);
      await page.evaluate(async (bytes) => {
        const field = document.querySelector('#restore');
        const dt = new DataTransfer();
        dt.items.add(new File([bytes], 'test.json', { type: 'application/json' }));
        field.files = dt.files;
        await field.onchange({ target: field });
      }, buffer.toString());
      page.off('dialog', accept);
      return confirmed;
    };
    const download = async (id) => {
      const pending = page.waitForEvent('download');
      await page.locator(id).evaluate((el) => el.click());
      return fs.readFileSync(await (await pending).path(), 'utf8');
    };
    const rows = original.transactions;
    const byId = (entries) => new Map(entries.map((t) => [t.id, t]));
    assert(await restore(input), 'Restore rejected');
    await page.reload();
    await page.waitForSelector('#backup', { state: 'attached' });
    const exported = await download('#backup');
    const backup = JSON.parse(exported);
    const compare = (entries) => {
      const map = byId(entries);
      assert(entries.length === rows.length && map.size === rows.length);
      for (const t of rows) {
        const saved = map.get(t.id);
        assert(
          saved &&
            ['date', 'amount', 'type', 'wallet', 'toWallet'].every((k) => (saved[k] ?? '') === (t[k] ?? '')),
          'Ledger mismatch',
        );
      }
    };
    compare(backup.transactions);
    const changed = Object.keys(original).filter(
      (k) =>
        k !== 'exportedAt' &&
        !equal(
          k === 'transactions' ? byId(rows) : original[k],
          k === 'transactions' ? byId(backup.transactions) : backup[k],
        ),
    );
    console.log('JSON rows:', rows.length, 'Changed sections:', changed.join(', ') || 'none');
    const values = await page.evaluate(async () => {
      const { goldValue, isDynamicGold, antamUnit } = await import('./js/services/gold.js');
      return app.state.assets.map((a) =>
        isDynamicGold(a)
          ? { value: goldValue(a), priceDate: antamUnit(a) ? app.state.gold.antam.date : app.state.gold.date }
          : null,
      );
    });
    assert(changed.every((key) => ['transactions', 'assets', 'automation'].includes(key)));
    for (const key of ['transactions', 'assets']) {
      const map = byId(backup[key]);
      const counts = {};
      for (const [i, before] of original[key].entries()) {
        const after = before.id ? map.get(before.id) : backup[key][i];
        assert(after, 'Missing record');
        for (const field of new Set([...Object.keys(before), ...Object.keys(after)])) {
          if (equal(before[field], after[field])) continue;
          const normalizedTime =
            key === 'transactions' && field === 'time' && !before.time && after.time === '';
          const repriced =
            key === 'assets' &&
            ['value', 'priceDate'].includes(field) &&
            after[field] === values[backup.assets.indexOf(after)]?.[field];
          assert(normalizedTime || repriced, 'Unexpected change in ' + key + '.' + field);
          const label = field + (field in before ? (field in after ? ':modified' : ':removed') : ':added');
          counts[label] = (counts[label] || 0) + 1;
        }
      }
      console.log(key, counts);
    }
    const csv = await download('#csv');
    const parsed = await page.evaluate(
      async (text) => (await import('./js/core/csv.js')).parseCsvRows(text),
      csv,
    );
    assert(parsed.length === rows.length + 1);
    assert(
      backup.transactions.every(
        (t, i) => parsed[i + 1][0] === t.date && Number(parsed[i + 1][2]) === t.amount,
      ),
    );
    console.log('CSV dates and amounts OK');
    assert(await restore(exported));
    const ledger = () => page.evaluate(() => app.db.getAll());
    compare(await ledger());
    assert(!(await restore(JSON.stringify({ ...backup, transactions: [rows[0], rows[0]] }))));
    compare(await ledger());
    await page.evaluate(async () => {
      const db = app.db;
      const current = db.workspaceKey();
      try {
        await db.commitLedger([{ id: 'dup' }, { id: 'dup' }], { replace: true, insertOnly: true });
        throw Error('Expected rollback');
      } catch (e) {
        if (e.name !== 'ConstraintError') throw e;
      }
      for (const ns of ['personal-a', 'personal-b', 'family-1-a', 'family-1-b']) {
        if ((await db.getAllInNamespace(ns)).length) throw Error('Workspace overlap');
        await db.putInNamespace(ns, { id: 'test' });
      }
      if (current !== db.workspaceKey()) throw Error('Unexpected workspace change');
    });
    compare(await ledger());
    console.log('Second restore, duplicate rejection, rollback and namespace isolation OK');
    await page.evaluate(async () => {
      await app.db.setKV('cloudOwnerUid', 'a');
      localStorage.setItem('ragadLastUser', 'a');
    });
    await page.reload();
    await page.waitForSelector('#backup', { state: 'attached' });
    assert((await ledger()).length === 0);
    assert(
      await page.evaluate(() => app.db.workspaceKey() === 'catatan-belanja-guest' && !app.state.items.length),
    );
    compare(await page.evaluate(() => app.db.getAllInNamespace('')));
    console.log('Guest startup hides claimed ledger and preserves original OK');
    // Auth callbacks run locally. Fail the profile read to exercise offline account changes.
    await page.evaluate(() =>
      localStorage.setItem(
        'firebaseConfig',
        JSON.stringify({
          apiKey: 'AIza' + 'a'.repeat(35),
          authDomain: 'demo-test.firebaseapp.com',
          projectId: 'demo-test',
          appId: '1:123456:web:abcdef123456',
        }),
      ),
    );
    const mocks = {
      app: 'export const initializeApp=()=>({})',
      auth: `export const getAuth=()=>({}), getRedirectResult=async()=>null,
        onAuthStateChanged=(_,cb)=>{window.authChange=cb;cb({uid:'b'})},
        GoogleAuthProvider=class { setCustomParameters(){} },
        signInWithPopup=async()=>{
          if (!window.retryLogin) {
            window.retryLogin=true;
            throw Object.assign(new Error('mock blocked'),{code:'auth/popup-blocked'});
          }
          await window.authChange({uid:'b'});
        },
        signOut=()=>window.authChange(null)`,
      firestore: 'export const getFirestore=()=>({}),doc=()=>({}),getDoc=async()=>{throw Error("offline")}',
    };
    await page.route('https://www.gstatic.com/firebasejs/**/firebase-*.js', (route) => {
      const name = route
        .request()
        .url()
        .match(/firebase-(\w+)\.js$/)?.[1];
      return route.fulfill({ contentType: 'text/javascript', body: mocks[name] || '' });
    });
    await page.reload();
    await page.waitForSelector('#backup', { state: 'attached' });
    assert(await page.evaluate(() => app.db.workspaceKey() === 'catatan-belanja-personal-b'));
    await page.evaluate(() => window.authChange({ uid: 'a' }));
    assert(await page.evaluate(() => app.db.workspaceKey() === 'catatan-belanja-personal-a'));
    await page.evaluate(() => app.cloud.signOut());
    assert(
      await page.evaluate(() => app.db.workspaceKey() === 'catatan-belanja-guest' && !app.state.items.length),
    );
    await page.click('#wl-google',{timeout:6000});
    await page.waitForSelector('#wl-google-error:not([hidden])',{timeout:6000});
    assert.match(await page.innerText('#wl-google-error'), /pop-up/i);
    await page.click('#wl-google',{timeout:6000});
    await page.waitForSelector('#welcome',{state:'hidden',timeout:6000});
    assert(await page.evaluate(() => app.db.workspaceKey() === 'catatan-belanja-personal-b'));
    console.log('Mock Auth offline account change, sign-out and popup retry OK');
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
