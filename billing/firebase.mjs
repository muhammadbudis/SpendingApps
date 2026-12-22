import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
if (!process.env.GOOGLE_CLOUD_PROJECT) throw Error('Set GOOGLE_CLOUD_PROJECT for the test project');
const app = initializeApp({ projectId: process.env.GOOGLE_CLOUD_PROJECT });
export const auth = getAuth(app);
export const db = getFirestore(app);
const accounts = db.collection('ragadSandboxAccounts');
const orders = db.collection('ragadSandboxOrders');
export const store = {
  async read(uid) {
    return (await accounts.doc(uid).get()).data();
  },
  async owner(id) {
    return (await orders.doc(id).get()).get('uid');
  },
  async update(uid, change) {
    return db.runTransaction(async (tx) => {
      const ref = accounts.doc(uid);
      const before = (await tx.get(ref)).data();
      const after = change(before);
      if (after && before !== after) {
        tx.set(ref, after);
        tx.set(orders.doc(after.id), { uid, ...after });
      }
      return after;
    });
  },
};
