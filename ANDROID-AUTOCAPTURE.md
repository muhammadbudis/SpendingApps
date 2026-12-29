# Batch K — Ragad Auto-Capture Android (proposal, not implemented)

## Objective

Stop requiring users to remember every digital purchase. An opted-in Android app
captures qualifying notifications, constructs a local draft and makes the draft
available for review in the existing Ragad PWA. Cash and missing notifications are
still supported through Batch I share/capture and Batch J day review. Only an
explicit review and save affects the ledger, budgets, zakat or cloud sync.

## Proposed architecture

- Keep Ragad.id HTML/CSS/JS and the current authentication/entitlements; avoid a
  full React Native rewrite. Use a small Kotlin Android app and a Trusted Web
  Activity (TWA) as the front door to Ragad. Native notification access uses
  Android NotificationListenerService and explicit system permission; a plain
  installed PWA cannot obtain other apps' notifications.
- On the device, support an opt-in allowlist of selected bank/e-wallet app
  package identities; validate app identities and use narrow, tested templates.
  No SMS or Accessibility Service permission; ignore unrelated apps, login/OTP,
  failed/pending payments, balance-only notices and marketing. Do not attempt
  to bypass sensitive-notification redaction in Android.
- Store only normalized draft fields (source label, amount, currency, direction,
  event time, tentative merchant and a bounded dedupe key) in app-private local
  storage, with device-backed encryption as appropriate, expiry, clear history,
  pause, source selection and revocation. Never store or log raw notification
  messages, account numbers, OTPs, PINs, tokens, balances or personal message
  contents. Do not request or store bank credentials.
- For initial proof of concept, a native local inbox reviews synthetic events.
  For a Ragad-integrated pilot, use authenticated origin-bound TWA postMessage
  with Digital Asset Links and a session/nonce, exact message schema, bounded
  size, explicit app/account binding, replay resistance and acknowledgement.
  Never carry financial content in URL/query/hash, clipboard, telemetry or
  unreviewed network calls. Do not assert automatic cross-context sync from a
  plain TWA: implement and exercise the native bridge and browser lifecycle.
  If the PWA is closed, drafts stay in the native queue until next app open;
  the PWA cannot pull arbitrary native private storage in the background.
- On open, display private drafts in Ragad's existing capture workflow for
  review. Transfers between own wallets, refunds, double notifications and
  uncertain amounts go to manual review, not automatic ledger changes.
  A single confirmed transaction uses the existing normal ledger save, with
  namespace/account checks. No new Firebase reads/writes for transient drafts.
- Keep public capture disabled until the device tests, permission disclosure,
  Play Data Safety/financial-feature declaration and security review are done.
  No production Digital Asset Links changes, signing key creation, policy
  acceptance or billing activation at this stage.

## Cost and effort (estimate, not quote)

| Item | Estimate |
| --- | --- |
| Kotlin / Android SDK command-line tools | no subscription; free toolchain |
| React Native alternative | open-source; no paid framework subscription required |
| Own-device development test | no registration cost; Android developer verification does not remove the ADB development workflow |
| Parsing and queue on device | no per-notification AI/API cost |
| Firebase / Workers | no extra demand for drafts; ordinary confirmed transaction sync still consumes existing quotas |
| Google Play account | USD 25 one-time registration if publishing, excluding taxes/FX |
| New personal Play Console account | minimum 12 enrolled closed testers continuously for 14 days before applying for production access |
| Ongoing operations | template updates, tester recruitment, privacy and support; variable Play fees if digital products are sold in Play-distributed app |

Prototype with synthetic fixture and own device: 3–5 engineering days (estimate).
Initial reliability pilot across 3–5 chosen source apps: 1–2 weeks (estimate).
Closed testing adds at least 14 days when applicable; review is not guaranteed.
Do not buy a subscription or publish blindly. Android tools were not found in the
current laptop PATH or standard Android Studio/SDK locations during the initial
check. No Android Studio IDE or emulator is required: edit in VS Code/Codex, use a lightweight JDK + Android SDK command-line tools + Gradle locally, then test via ADB on a physical phone. Alternatively build in a cloud CI runner with the SDK installed there (subject to runner quota). Actual notification access still needs a native APK, not a browser preview or Expo Go. Install only official tools if approved. Public sideloading is not a way
around Android developer verification in Indonesia; follow the official process.
A future Android distribution plan must be reviewed for Play Payments policy,
including any alternate billing program requirements and fees. Ragad's Sumopod
checkout should not simply be exposed in a Play release by default.

## Acceptance gates

1. User chooses capture source(s), actively enables/disables permission, can
   pause and delete pending drafts. No capture without opt-in.
2. Synthetic fixtures: valid incoming/outgoing, Indonesian thousand separators,
   duplicate/reposted, own-account transfer, refund, pending/failed, currency
   mismatch, masked content, OTP/PIN/security alert, unknown format.
3. Real device pilot on user-approved test notifications only, including an
   Android restart, offline, force-stop, battery limits, permission revoked and
   next Ragad open. Show unsupported/incomplete capture honestly.
4. Authenticated native-to-PWA handoff, no data across accounts/demo, no replay;
   stale sessions rejected, no sensitive data in logs, URLs or HTTP traces.
5. Human confirmation saves exactly one correct ledger record or none;
   deletion/cancel, duplicate prevention and manual import fallback verified.
6. Verify permission disclosures and store rules before distributing. Never
   enable production billing or promise every bank's notifications work.

## Official references

- https://reactnative.dev/docs/intro-react-native-components
- https://developer.android.com/studio/
- https://developer.android.com/build/building-cmdline
- https://developer.android.com/studio/run/device
- https://developer.android.com/reference/android/service/notification/NotificationListenerService
- https://developer.android.com/about/versions/15/behavior-changes-all
- https://developer.chrome.com/docs/android/post-message-twa
- https://developer.android.com/developer-verification/guides
- https://support.google.com/googleplay/android-developer/answer/6112435
- https://support.google.com/googleplay/android-developer/answer/14151465
- https://support.google.com/googleplay/android-developer/answer/9858738
