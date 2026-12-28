# Telegram capture (staging only)

**Not deployed / disabled on ragad.id.** The separate local staging owner completed real bot pairing and a synthetic transaction. Public Ragad does not accept Telegram messages or write ledger entries. No bot token, Firebase Admin credential, or webhook secret belongs in the browser, in Git, or in documentation/examples.

## Flow
1. Signed-in Ragad user opens Integrasi Telegram from sidebar/Menu or Transaksi, in **personal** workspace. The authenticated API issues a random one-use pairing token (5 minutes, hash stored only).
2. User sends the generated /start code to the displayed bot in a private direct chat. Telegram replies with a separate random 8-character confirmation code. User types that second code into Ragad. Pairing fails on expiry, reuse, wrong account, conflicting chat, or five wrong guesses. Start a new request to retry.
3. User can send a single Indonesian Rupiah transaction (e.g. belanja 50rb or + gaji 5jt). The same deterministic parser as Quick entry rejects multi-amount, ambiguous, transfer, savings, debt, ZIS and relative-date input.
4. Webhook checks its Telegram secret, direct chat identity, timestamp and supported message type; only the bound account gets a draft. Replay protection and draft creation are one Firestore transaction. Replies never repeat financial details.
5. User reviews type, amount, date, category, wallet, and note in Ragad and explicitly saves. The privileged endpoint atomically creates only users/{uid}/transactions/{draftId} (privacy private, source telegram) and retires the draft. It uses create (never overwrite); repeated approval returns the existing outcome. After normal cloud sync the saved item appears in the personal ledger. Nothing goes into a family workspace.
6. Discard removes pending contents; disconnect via Ragad or /disconnect immediately invalidates the link and old pending drafts. The service attempts physical cleanup; retention TTL covers cleanup failure.

## Set up a separate staging project (owner authorization required before real bot setup)

- Use Node 24 and the existing billing dependencies (run npm ci in billing on the staging host). Use a separate Firebase project, not the public Ragad project. Test Firebase Auth and Firestore permissions with synthetic accounts only.
- Configure Application Default Credentials for that project's Firebase Admin service account, scoped to staging; require verified email ID tokens and revocation checks.
- Set RAGAD_TELEGRAM_STAGE=staging, RAGAD_TELEGRAM_TEST_PROJECT and GOOGLE_CLOUD_PROJECT to the test project, RAGAD_TELEGRAM_APP_ORIGIN to a separate HTTPS origin (not ragad.id or any of its subdomains), RAGAD_TELEGRAM_BOT_USERNAME to the real staging bot username, and RAGAD_TELEGRAM_WEBHOOK_SECRET to a random 32+ character base64url secret. Optional RAGAD_TELEGRAM_PORT defaults 8793. Keep credentials in the host secret store.
- Create HTTPS reverse-proxy route /api/telegram/* to the loopback Node service, then start node billing/telegram-server.mjs. Do not expose the service port directly. Disable caching, redact authorization headers and request bodies in proxy/app logs, and apply edge rate limits.
- Add <meta name="ragad-telegram" content="staging"> to the separated staging web build only. The production host refuses the UI even if a meta tag is inserted. When absent the Integrasi Telegram page explicitly says not active and issues no requests.
- Set Firestore client rules to **deny all** access to ragadTelegramAccounts, ragadTelegramChats, ragadTelegramPairings, ragadTelegramUpdates and ragadTelegramDrafts (including all nested collections). Admin SDK bypasses client rules, so test owner isolation and all paths. Beware that permissive recursive allow rules can override an explicit denial; verify with emulator tests using actual intended rules.
- Configure Firestore TTL on deleteAfter for collection groups ragadTelegramPairings, ragadTelegramUpdates, and ragadTelegramPending. Pair expiry is enforced server-side even before TTL; draft expiry is enforced at 7 days. Dedup receipts retained 7 days, old messages over 24 hours rejected; capture limited to 25 drafts/day/account, pairing to 5/hour. TTL deletion can lag; confirm policy and retention before release.
- Via BotFather create a staging bot with separate credentials, disallow groups, and keep privacy mode enabled. With protected tooling (no shell history/logging) call Telegram Bot API setWebhook using HTTPS endpoint /api/telegram/webhook, the matching secret_token, and allowed_updates=["message"]. Never put the bot token in the browser or a URL shared in chat. Do not set a real webhook until explicitly authorized. Official reference: https://core.telegram.org/bots/api#setwebhook and https://core.telegram.org/bots/api#making-requests-when-getting-updates.
- Test pairing expired/replay, wrong code, two users/devices, group/forwarded chat, account switching, duplicate webhook, duplicate approval, discard/disconnect, Firestore sync, rules, and deletion. Ensure users understand Telegram receives messages in addition to Ragad; do not send sensitive bank information, PIN or OTP. A bot is not end-to-end encrypted.
- Only after owner approval, tested production security rules, privacy/retention review, and monitored deployment plan should production be enabled in a separate checked release. This commit intentionally cannot start against the current public Ragad Firebase project.

## Tests
node --test billing/telegram.test.mjs uses a synthetic serializable Firestore-compatible store and an actual loopback HTTP server. No Google or Telegram network calls, no real credentials, no real data. Tests cover token secrecy, pairing verification/expiry/ownership, webhook secret/authentication and body limits, private-chat validation, deduplication, draft capture, atomic single personal record and cleanTx compatibility, rate limits, discard and disconnect. Actual Firestore emulator and HTTPS reverse proxy remain deployment gates.

## Optional private, no-public-tunnel localhost stage (Windows / Node 24)

For a single owner testing on this computer, use outbound Telegram long polling; do not set a webhook or expose a port. This is a separate, explicit mode, not a production rollout. It binds only 127.0.0.1 and serves http://localhost:8793; browsers consider localhost a secure context. Production and remote origins cannot enable this local UI. The process must stay running to receive Telegram messages; Telegram keeps unreceived updates only for a limited time. Use a fresh browser profile and a dedicated port, never import production financial data into the test project.

Prerequisites: a separate Firebase Spark/test project with Firestore and Google provider enabled, localhost added in Authentication authorized domains, owner-only test Firestore rules, Firebase Admin ADC for that test project, one allowed Google test email, and the authorized staging bot's token. No paid service or public tunnel is required. The user must sign in with the chosen verified Google account. Production Ragad intentionally remains off.

From the repository root in a fresh PowerShell window (replace placeholders with values from the test project):

~~~powershell
$env:RAGAD_TELEGRAM_STAGE = 'local'
$env:RAGAD_TELEGRAM_TEST_PROJECT = '<test-project-id>'
$env:GOOGLE_CLOUD_PROJECT = $env:RAGAD_TELEGRAM_TEST_PROJECT
$env:GOOGLE_APPLICATION_CREDENTIALS = '<absolute outside-repository path to test service account JSON>'
$env:RAGAD_TELEGRAM_PUBLIC_CONFIG = Get-Content -Raw -LiteralPath '<absolute path to PUBLIC Firebase web SDK config JSON>'
$env:RAGAD_TELEGRAM_TEST_EMAIL = '<verified test Google email>'
$env:RAGAD_TELEGRAM_BOT_USERNAME = 'RagadStagingBot'
$env:RAGAD_TELEGRAM_PORT = '8793'
# Optional: if the owner's Telegram chat ID is already known, restrict polling to it.
# $env:RAGAD_TELEGRAM_ALLOWED_CHAT_ID = '<numeric private chat ID>'
# Do not paste bot token into a command, log or Git. Enter it into the protected prompt:
$env:RAGAD_TELEGRAM_BOT_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'Staging bot token' -AsSecureString)).Password
try { node billing/telegram-local-stage.mjs } finally { Remove-Item Env:RAGAD_TELEGRAM_BOT_TOKEN -ErrorAction SilentlyContinue }
~~~

The PUBLIC config JSON must contain projectId, apiKey, authDomain (<test-project-id>.firebaseapp.com), appId, and optional storageBucket/messagingSenderId/measurementId. It is not the Admin credential JSON. The service refuses unknown fields, the public Ragad project, mismatched auth domains, or other verified Google emails. Admin credential file must remain outside the web allowlist/repository.

Startup makes a read-only test Firestore probe, checks the bot identity with getMe and requires getWebhookInfo.url to be empty. It never calls setWebhook/deleteWebhook. If a webhook or another poller is active, stop and check why instead of changing the bot configuration blindly. The incoming /api/telegram/webhook path is disabled in local mode. Only loopback Host/Origin are allowed; Firebase ID tokens are still verified for revocation, project and Google identity. Outbound Bot API requests are HTTPS, never redirected or logged. Duplicate updates are still handled atomically by the same Firestore service.

After the ready message, open http://localhost:8793 in a new test browser profile, use Google sign-in with the allowed account, Integrasi Telegram (sidebar / Menu mobile, or Transaksi > Catat lewat Telegram) > Kelola Telegram. Generate /start code, send it in private to the staging bot, refresh Ragad, enter the bot's reply confirmation code, then send a synthetic transaction like belanja 50rb. Verify that it appears as a pending draft only. Review an existing wallet/category and save explicitly; confirm the personal test ledger sync. Stop with Ctrl+C; no background service or auto-start is installed. If a reply is lost, retry /start with the still-valid pairing token or generate a new token. Revoked/discarded drafts remain inaccessible; before production use, verify TTL and cleanup policy. If Spark cannot configure TTL, keep the test small and remove synthetic test records using the test project's console only after owner approval.

Additional regression: node --test billing/telegram-local.test.mjs (mock Bot API, loopback HTTP, secure config isolation, no live credentials or deployment).
