# Shared wallet v1 — security candidate, not enabled

The current family workspace gate in cloud.js stays false. The independent shared-wallet v1 gate SHARED_WALLET_RULES_READY stays false too. Family Hub shows an explicit "not active yet" notice. No actual user sharing is enabled and no external backend or Firebase Rules have been deployed by this change.

## Data boundary

- sharedWalletsV1/{walletId}: immutable wallet name and owner UID.
- sharedWalletsV1/{walletId}/members/{uid}: owner/member, verified email and membership timestamp; roster owner-only, members may see their own membership.
- sharedWalletsV1/{walletId}/invites/{inviteId}: random UUID, recipient's normalized verified email, expiration, pending/accepted/revoked status. Owner creates and revokes. Invite recipient explicitly previews and accepts; never automatically accepts a received invitation.
- sharedWalletsV1/{walletId}/entries/{entryId}: manually entered shared income or expense (whole IDR, date, bounded note, author UID). Active members can read and add, only the original author can delete an entry. No arbitrary field updates or impersonation.
- sharedWalletAccessV1/{uid}: one wallet per verified account for this MVP. Self-readable only. Membership and access index created/deleted atomically; owner cannot silently transfer ownership. Revocation or leave prevents future server reads and writes. Old entries remain.

This does NOT use or migrate users/{uid}/transactions, existing family workspace collections, categories, goals, budgets, personal balances, or IndexedDB. Shared wallet records are not included in the personal ledger or balance. Users choose to enter only the information they intend to share.

The new browser client uses the currently signed-in Firebase user's ID token, Firestore REST requests over HTTPS, cache:no-store, credentials:omit, no persistent local storage, no SDK offline cache, no third-party analytics payload, and no token logging. It rejects stale account responses. UI clears loaded shared data after 60 seconds, when hidden/offline or when leaving the page. Shared wallet access is online-only; revocation cannot retract screenshots or already copied data.

## Rule review and test procedure

shared-wallet-v1.rules.fragment is a scoped fragment only, inside the database documents match. **Do not deploy it as a standalone production ruleset or replace the existing rules.** Existing production rules remain outside the repository. During merge, review any overlapping catch-all rules; Firestore allows a request if ANY matching rule allows it, so a permissive wildcard would defeat these checks. Preserve all other collections' existing permissions unchanged.

Verify the standalone candidate against the Firestore emulator before any external deployment:
- Node 24, Java 21.
- Install @firebase/rules-unit-testing@6.0.0 and firebase@13.5.1 in a temporary test prefix, set NODE_PATH to its node_modules.
- Use official Firestore emulator (existing CI uses v1.19.8, port 18587), project demo-ragad-shared-wallet.
- node scripts/test-shared-wallet-rules.cjs (composes this fragment with only a synthetic own-user fixture rule; no production rule secret, no real data).
- node scripts/test-shared-wallet.mjs (REST transport/mock).
- node scripts/test-shared-wallet.cjs (Playwright/browser mock UI; no external calls).

Local Node and browser tests use mock data; the emulator acceptance/denial suite must also pass, and a separately authorized rollout must verify the **merged** rules against a dedicated staging project using two verified accounts plus an unauthorized account. Test expiry/replay, revoke/leave, private collection isolation, auth switching, no cached reads, and rollback. Only after reviewed rules are deployed and actual staged security is verified should the feature gate be considered for activation. The frontend gate is not a security boundary; backend rules are essential.
