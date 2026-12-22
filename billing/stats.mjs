// Operator only. No analytics SDK, transaction contents or identifiers in the output.
import { auth, db } from './firebase.mjs';
const counts = { googleAccounts: 0, withSyncedTransactions: 0 };
let page;
do {
  const result = await auth.listUsers(500, page);
  const users = result.users.filter(
    (u) => !u.disabled && u.providerData.some((p) => p.providerId === 'google.com'),
  );
  counts.googleAccounts += users.length;
  for (let i = 0; i < users.length; i += 10) {
    const snapshots = await Promise.all(
      users
        .slice(i, i + 10)
        .map((u) => db.collection('users').doc(u.uid).collection('transactions').select().limit(1).get()),
    );
    counts.withSyncedTransactions += snapshots.filter((s) => !s.empty).length;
  }
  page = result.pageToken;
} while (page);
counts.syncedPercent = counts.googleAccounts
  ? Math.round((1000 * counts.withSyncedTransactions) / counts.googleAccounts) / 10
  : null;
counts.sandboxPaid = (
  await db.collection('ragadSandboxAccounts').where('state', '==', 'paid').count().get()
).data().count;
console.log(JSON.stringify(counts, null, 2));
