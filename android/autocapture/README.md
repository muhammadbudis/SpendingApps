# Ragad Auto-Capture K1 (private synthetic prototype)

This project is a small Kotlin Android debug app for testing a genuine system
notification -> local encrypted draft path. It is deliberately **not Ragad's
production app**, not a bank integration, not an autonomous ledger writer, and
not a Play Store build. The package is `id.ragad.autocapture.k1` (Android 10/API 29+,
because exact notification UID and operation package checks are required).

## Test on a physical phone after an approved APK build

- The CI workflow **Android Auto-Capture K1 test** runs with Java 17, Gradle 8.9,
  AGP 8.7.3, Kotlin 2.0.21, AndroidX Browser 1.8.0, SDK 35. It uses the standard
  GitHub-hosted Ubuntu runner, no production credentials, no cache and no
  deployment. A debug APK is available as a one-day artifact after tests pass.
- This project intentionally contains no Gradle wrapper binary or Android SDK.
  Use the pinned version with official SDK command-line tools or CI.
- Install the test APK on your own phone only if you choose, e.g. with the official
  ADB development workflow. CI uses an ephemeral debug signing key. A subsequent
  debug APK may have a different signature; Android may reject an update.
  Do not uninstall a previous build without deciding what to do with its local
  test data first. No signing key or Play registration is created here.
- Read the disclosure, toggle the app opt-in, then use the separate Android
  Notification Access settings button. Android grants broad notification
  visibility to this service at system level, but the prototype checks exact
  package, operation package and UID before inspecting content. It processes
  only its own synthetic notification, including strict tag/channel/title/body.
  Notification posting permission is separate (Android 13+).
- Press **Post test expense** then **Refresh local drafts**. You must actually
  see the system notification and a draft Rp35.000; this is not a fake button
  that writes directly to the queue.
- Send income Rp100.000, send the pending fixture (must be ignored), and repost
  the last valid fixture (must not duplicate). No actual purchases or bank
  messages are needed. BSI, ShopeePay, Mandiri and BCA are **unsupported** until
  there are sanitized existing examples and verified exact package variants.
- Pause capture and revoke system permission in Android Settings at any time.
  Existing synthetic drafts remain on device; clear them explicitly if desired.
  All existing drafts are normalized and encrypted via AES-GCM with Android
  Keystore, in app-private no-backup storage with AtomicFile. The 24-hour TTL is
  checked on access; expired records are logically unavailable and purged on
  next read/write (not guaranteed wall-clock erasure while stopped). Dedupe
  tombstones survive ack/clear until expiry. Cap: 100 pending, 256 IDs; no
  silent eviction of unreviewed drafts. If encrypted storage cannot be opened,
  the app fails closed without overwriting it. Nothing uses an AI provider.
- Actual Android permission lifecycle, OEM battery throttling, notification
  delivery, process restart and encryption-at-rest are device-test gates.
  JVM tests and successful CI compilation do not demonstrate on-device capture.

## Staging-only TWA bridge (off in ordinary CI)

The build default is no test origin (bridge disabled; service disabled; no
network navigation). A later separately approved staging build can opt in:

```sh
gradle -p android/autocapture -PragadCaptureTestOrigin=https://your-approved-staging.pages.dev :app:assembleDebug
```

The example host is not a real deployment. With a configured staging origin this builds the separate package id.ragad.autocapture.k3, preserving K1 and its local synthetic queue. The code namespace stays id.ragad.autocapture.k1; no production signing key is used. Only an exact HTTPS *.pages.dev staging origin is
accepted, no query/path/fragment/userinfo/port, and `ragad.id` and all its
subdomains are explicitly blocked. The build must be separately reviewed and
the app's exact package + signer certificate fingerprint must be authorized
at the chosen test host with Digital Asset Links `use_as_origin` and
`handle_all_urls`; there is no live DAL change here. No production signing,
bank accounts, Firebase credentials or payment endpoints. The disabled bridge
is only preparatory until K3 browser support and real DAL/device lifecycle
testing are verified. Any current staging build remains synthetic only.

With valid local opt-in and OS permission, Chrome is bound explicitly using
Custom Tabs. Both matching origin validations must succeed before launching the
staging root URL. On initial navigation finished, request a postMessage channel
for that exact source AND target origin. Only after channel readiness is a
hello sent. Further navigation/hidden tab/disconnect or expired session drops
the session and leaves the queue. No data or nonce in URL, clipboard or logs.

Protocol: `ragad.capture.hello` v1; request v1 + 32 lowercase hex nonce +
max 1–20; unique nonce -> one batch (<=20 drafts, <=24KiB); ack only IDs actually
offered for the exact nonce. Multiple disjoint ACK subsets are accepted for one nonce until its offered IDs are exhausted. Empty ack consumes no data; malformed/replayed
acks do not delete anything. Drafts are only positive integer IDR amounts,
<=1e9, lower-case UUID, 24h recent timestamp (+60s clock skew), exact safe test
merchant and source `ragad-test`. Individual offered IDs can be acknowledged
and tombstoned, unacknowledged IDs remain. No ledger or account sync here.

Official references:
- https://developer.android.com/reference/android/service/notification/NotificationListenerService
- https://developer.android.com/reference/android/service/notification/StatusBarNotification
- https://developer.android.com/privacy-and-security/keystore
- https://developer.chrome.com/docs/android/post-message-twa
- https://developer.android.com/build/releases/about-agp
