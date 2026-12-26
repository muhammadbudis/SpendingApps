// Only for the local Firestore emulator, with synthetic data.
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, deleteDoc, setLogLevel } = require('firebase/firestore');
async function run() {
  setLogLevel('silent');
  const file = process.env.RAGAD_RULES_FILE;
  const rules = file ? require('node:fs').readFileSync(file,'utf8') : process.env.RAGAD_EMULATOR_RULES;
  if (!rules) throw new Error('Provide an external RAGAD_RULES_FILE for emulator testing.');
  delete process.env.RAGAD_EMULATOR_RULES;
  const env = await initializeTestEnvironment({
    projectId: 'demo-ragad',
    firestore: { host: '127.0.0.1', port: 18587, rules },
  });
  try {
    const a = env.authenticatedContext('a').firestore();
    const b = env.authenticatedContext('b').firestore();
    const guest = env.unauthenticatedContext().firestore();
    for (const path of [
      'users/a/transactions/demo',
      'users/a/meta/state',
      'users/a/meta/private',
      'users/a/meta/sync',
    ]) {
      await assertSucceeds(setDoc(doc(a, path), { test: true }));
      await assertSucceeds(getDoc(doc(a, path)));
      for (const db of [guest, b]) {
        await assertFails(getDoc(doc(db, path)));
        await assertFails(setDoc(doc(db, path), { test: false }));
        await assertFails(deleteDoc(doc(db, path)));
      }
      await assertSucceeds(deleteDoc(doc(a, path)));
    }
    for (const path of ['families/demo', 'familyInvites/demo', 'pushUsers/a']) {
      await assertFails(getDoc(doc(a, path)));
      await assertFails(setDoc(doc(a, path), { test: true }));
    }
    for(const path of ['ragadSandboxAccounts/a','ragadSandboxOrders/demo']){
      for(const client of [a,b,guest]){
        await assertFails(getDoc(doc(client,path)));
        await assertFails(setDoc(doc(client,path),{state:'paid'}));
        await assertFails(deleteDoc(doc(client,path)));
      }
    }
    console.log('60 Firestore emulator assertions OK');
  } finally {
    await env.cleanup();
  }
}
run().catch((e) => {
  console.error('Emulator checks failed. Verify local configuration and test assertions.');
  process.exitCode = 1;
});
