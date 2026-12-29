# Ragad Android Auto-Capture — zero-cost pilot runbook

Scope: Batch K1–K3, isolated test builds. No production Ragad, Firebase, Worker/D1, payment, or Telegram changes. No Android developer registration or paid service. This is a test plan, not evidence of device support.

## Build and delivery gate (K1)

- Use only a standard Ubuntu GitHub-hosted runner in the existing public repository, one build job with a timeout, no custom/large runner, no paid APIs, no deployment, no signing secrets, no cache expansion; retain a small debug artifact for one day. Verify the actual build/test job outcome and record the commit, APK SHA-256, package name, certificate fingerprint and size.
- On Windows, no Android Studio, emulator, Gradle or full SDK installation. For first phone testing use the official Android Platform-Tools portable ADB utility if needed, after the user agrees to the vendor download and chooses to enable USB debugging. Do not alter Windows system policy, install drivers from unknown sites, or expose ADB over the network.
- A debug APK is for the owner's development device, not public distribution. Its CI-generated debug signer can differ between jobs, so an update may require reinstalling the test app. Do not uninstall anything without user approval; no real data in the pilot. Do not publish to Play or register a developer account without approval.

## Physical phone gate (K2)

Ask the owner to connect the Oppo by USB, enable developer options/USB debugging on their own device, accept its paired computer only, and select the Ragad test notification permission after reviewing the disclosure. Do not collect unrelated device contents. ADB operations must be limited to status, install and launch of the known prototype and testing its own synthetic notification. Never use blanket logcat, SMS access, Accessibility access, root, bank credentials or notification scraping of unrelated apps.

Acceptance checklist (record pass/fail with actual evidence):
1. With capture off, send the app's own test notification; no draft.
2. After explicit permission and capture opt-in, generate a known test outgoing payment Rp25,000; precisely one local draft, no ledger activity. Repeat with same notification key/version: no duplicate.
3. Send test incoming payment, pending/failed and OTP-like fixtures; only valid completed events accepted. No raw text saved or logged.
4. Close the app, disconnect network, generate test notification where supported, reopen; normalized drafts remain local and recover or show a clear unavailable state. Do not promise Android delivers notifications while force-stopped.
5. Reopen after reboot when practical; expire records, pause, revoke access, clear the test queue, verify no unapproved new drafts. Keep test data separate from live accounts.
6. Only after passing the above, choose 2–3 financial apps with owner consent. Obtain redacted notification text examples, verify source package identity and installed signing certificate, then add narrow provider-specific parsers. Unknown formats fail closed. No payment or transfer is needed for testing; use user-approved examples of existing benign events or synthetic fixtures. Mark every provider as unverified until actual device evidence. Do not enable arbitrary application templates.
7. Disable USB debugging and revoke authorization after testing unless the owner actively wants it for subsequent development. Do not leave test notification access enabled unnecessarily.

## Web handoff gate (K3)

- Native TWA uses Chrome's official postMessage channel, exact separately approved HTTPS staging origin and Digital Asset Links (use_as_origin, plus handle_all_urls if needed). The certificate must be from the actual tested APK. No production Digital Asset Links changes. Do not enable any bridge on ragad.id during this prototype.
- Start with a loopback page using a simulated MessagePort; disabled by default elsewhere. Require explicit consent in the active workspace, random nonce, strict bound schema, max 20 small drafts, timestamps and replay protection, ignore unknown source. Clear RAM on scope/session change or timeout; reject demo/shared/foreign/stale contexts. No financial fields in URLs, clipboard, HTTP, or telemetry. Never interpret a web-origin event alone as proof of a DAL-verified native sender.
- The local static bundle builder is `node scripts/build-capture-stage.cjs <exact-pages-origin> <APK-cert-SHA256> <new-output-dir>`. It deliberately omits service worker, Functions, billing and production Firebase config; the test uses a fake fingerprint and never deploys.
- For an actual browser-to-native pilot, use an isolated HTTPS static test deployment (e.g., free Cloudflare Pages static assets, only after confirming exact origin/no paid plan and permission to deploy). Build a sanitized static bundle with local Firebase disabled, no secrets, no live service credentials, no Functions/Worker/D1, and only whitelisted application assets; test with synthetic local workspace. Publish DAL for the exact package and tested certificate only, with no wildcard. The web bridge must explicitly enable that exact staging origin; compile the native app for the same origin. If Android or Chrome refuses origin validation, stop; don't bypass browser security.
- On physical Android, verify genuine DAL handshake and MessagePort event origin/source semantics; web loopback simulation is not equivalent. Check wrong origin/cert, stale navigation, workspace switches, bad messages, lost ACK, retry and duplicate protection.
- A draft may be reviewed/edited in the existing transaction form; explicit save is the only operation that changes the ledger. Verify exactly one row, correct date/amount/type, and native ACK only after durable save. Cancel/disconnect must not consume or create ledger entries. Ordinary confirmed ledger sync would consume the existing allowances in production; test uses no Firebase.
- Public release requires consent, privacy/disclosure, security review, supported-source reliability, verified store policies, and a distribution/signing decision. No public release or payment activation in this pilot.

Official docs:
- https://docs.github.com/en/actions/concepts/billing-and-usage
- https://developer.android.com/tools/releases/platform-tools
- https://developer.android.com/studio/run/device
- https://developer.android.com/reference/android/service/notification/NotificationListenerService
- https://developer.chrome.com/docs/android/post-message-twa
- https://developers.cloudflare.com/pages/functions/pricing/
- https://support.google.com/android-developer-console/answer/16604405?hl=en
