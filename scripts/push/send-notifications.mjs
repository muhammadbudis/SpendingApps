// Push server for Ragad Apps, run every hour by GitHub Actions.
// For every user who turned on push in the app (pushUsers/{uid}), it loads this month's
// transactions and budgets from Firestore, runs the same rules as the app (js/shared/notify-rules.js)
// and sends anything new through Firebase Cloud Messaging.
//
// Local test without sending anything:  DRY_RUN=1 FIREBASE_SERVICE_ACCOUNT="$(cat key.json)" node send-notifications.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../../js/shared/notify-rules.js');

export function pickNew(data, sent, now) {
  return rules.compute(data, now).filter((n) => !sent[n.key]);
}

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) { console.log('FIREBASE_SERVICE_ACCOUNT is not set: push is not configured yet, nothing to do.'); return; }
  const dry = !!process.env.DRY_RUN;
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getFirestore, FieldValue } = await import('firebase-admin/firestore');
  const { getMessaging } = await import('firebase-admin/messaging');
  initializeApp({ credential: cert(JSON.parse(raw)) });
  const fs = getFirestore();
  const fcm = getMessaging();
  const now = new Date();

  const subs = await fs.collection('pushUsers').get();
  console.log(`${subs.size} device group(s) with push turned on`);
  for (const doc of subs.docs) {
    const uid = doc.id;
    const push = doc.data();
    const prefs = push.prefs || {};
    const tokens = push.tokens || [];
    if (!prefs.notify || !tokens.length) continue;
    const offsetMin = Number.isFinite(push.offsetMin) ? push.offsetMin : 420;
    const { month } = rules.localParts(now, offsetMin);
    const [stateSnap, txSnap] = await Promise.all([
      fs.doc(`users/${uid}/meta/state`).get(),
      fs.collection(`users/${uid}/transactions`).where('date', '>=', `${month}-01`).get(),
    ]);
    const st = stateSnap.data() || {};
    const data = {
      items: txSnap.docs.map((d) => d.data()), settings: prefs, mbudgets: st.mbudgets || {}, cats: st.cats || [], assets: st.assets || [], goals: st.goals || [],
      zakatConfig: st.zakatConfig || {}, lang: prefs.lang, offsetMin,
    };
    const fresh = pickNew(data, push.sent || {}, now);
    if (!fresh.length) continue;
    console.log(`user …${uid.slice(-4)}: ${fresh.length} new notification(s)`);
    const dead = [];
    for (const n of fresh) {
      if (dry) { console.log('  would send:', n.title); continue; }
      const res = await fcm.sendEachForMulticast({
        tokens,
        data: { title: n.title, body: n.body, url: n.url, tag: n.key },
        webpush: { headers: { Urgency: 'high', TTL: '43200' } },
      });
      res.responses.forEach((r, i) => {
        const code = r.error && r.error.code;
        if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-argument') dead.push(tokens[i]);
      });
    }
    if (dry) continue;
    // remember what was sent, forget entries older than 45 days
    const sent = { ...(push.sent || {}) };
    const cutoff = Date.now() - 45 * 86400000;
    for (const [k, t] of Object.entries(sent)) if (t < cutoff) delete sent[k];
    for (const n of fresh) sent[n.key] = Date.now();
    const update = { sent, lastRun: Date.now() };
    if (dead.length) update.tokens = FieldValue.arrayRemove(...new Set(dead));
    await doc.ref.update(update);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
