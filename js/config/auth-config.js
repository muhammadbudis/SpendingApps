// Public-only authentication options for Ragad.
// NEVER put secret keys, Turnstile secrets, SMTP credentials, or service accounts here.
export const authConfig = {
  // Optional: public Cloudflare Turnstile site key for ragad.id.
  // When empty, no widget is rendered (never fake a security verification badge).
  turnstileSiteKey: '0x4AAAAAAHDVYg0HdMYJQWWK',

  // Optional: HTTPS origin of your deployed auth worker (e.g. 'https://auth-api.ragad.id')
  // for custom 6-digit email OTP verification (verified server-side with Turnstile) and passkeys.
  // Leave empty to use Firebase Auth's passwordless email link when enabled in console.
  authWorkerUrl: '',
};
