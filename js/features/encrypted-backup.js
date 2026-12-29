// Portable encrypted backup files only (not encrypted IndexedDB or cloud sync).
// Version 1 uses Web Crypto primitives, not custom cryptography. Keep the version,
// algorithm constants and bound checks paired; future formats need explicit migration.
export const BACKUP_FORMAT = 'ragad-encrypted-backup';
export const BACKUP_VERSION = 1;
export const BACKUP_ITERATIONS = 600000;
export const BACKUP_MAX_BYTES = 32000000;
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const aad = encoder.encode('ragad-encrypted-backup/v1/PBKDF2-SHA-256/600000/AES-256-GCM');
const fields = ['format', 'version', 'kdf', 'iterations', 'cipher', 'salt', 'iv', 'ciphertext'];
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
export const encryptionAvailable = () => !!(globalThis.crypto?.subtle && globalThis.crypto?.getRandomValues);
export const isEncryptedBackup = (input) => input?.format === BACKUP_FORMAT;
export const validBackupPassword = (password) => typeof password === 'string' && password.trim().length >= PASSWORD_MIN && password.length <= PASSWORD_MAX;

// Split only at multiples of 3 for safe Base64 chunking without spread limits.
function toBase64(bytes) {
  const blocks = [];
  for (let start = 0; start < bytes.length; start += 24576) {
    blocks.push(btoa(String.fromCharCode(...bytes.subarray(start, start + 24576))));
  }
  return blocks.join('');
}
function base64Length(value, min, max) {
  if (typeof value !== 'string' || value.length < 4 || value.length % 4 || value.length > Math.ceil(max / 3) * 4 || !/^[a-zA-Z0-9+/]*={0,2}$/.test(value)) fail('invalid-envelope');
  const length = value.length / 4 * 3 - (value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0);
  if (length < min || length > max) fail('invalid-envelope');
  return length;
}
function fromBase64(value, min, max) {
  const length = base64Length(value, min, max);
  let binary;
  try { binary = atob(value); } catch { fail('invalid-envelope'); }
  if (binary.length !== length) fail('invalid-envelope');
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) out[i] = binary.charCodeAt(i);
  return out;
}
// Reject unknown versions, parameters and excessive work before asking for a password.
export function validateEncryptedBackup(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== fields.length ||
      fields.some(key => !Object.hasOwn(input, key)) || input.format !== BACKUP_FORMAT || input.version !== BACKUP_VERSION ||
      input.kdf !== 'PBKDF2-SHA-256' || input.iterations !== BACKUP_ITERATIONS || input.cipher !== 'AES-256-GCM') fail('invalid-envelope');
  base64Length(input.salt, SALT_LENGTH, SALT_LENGTH);
  base64Length(input.iv, IV_LENGTH, IV_LENGTH);
  base64Length(input.ciphertext, TAG_LENGTH + 1, BACKUP_MAX_BYTES + TAG_LENGTH);
  return true;
}
async function derive(password, salt) {
  if (!encryptionAvailable()) fail('crypto-unavailable');
  if (!validBackupPassword(password)) fail('password');
  const bytes = encoder.encode(password);
  try {
    const base = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
    return await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: BACKUP_ITERATIONS }, base,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  } finally { bytes.fill(0); }
}

export async function encryptBackup(data, password) {
  if (!encryptionAvailable()) fail('crypto-unavailable');
  if (!validBackupPassword(password)) fail('password');
  const json = JSON.stringify(data);
  if (typeof json !== 'string' || json.length > BACKUP_MAX_BYTES) fail('backup-too-large');
  const bytes = encoder.encode(json);
  try {
    if (!bytes.length || bytes.length > BACKUP_MAX_BYTES) fail('backup-too-large');
    const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const key = await derive(password, salt);
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 }, key, bytes);
    return {
      format: BACKUP_FORMAT, version: BACKUP_VERSION, kdf: 'PBKDF2-SHA-256', iterations: BACKUP_ITERATIONS,
      cipher: 'AES-256-GCM', salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext))
    };
  } finally { bytes.fill(0); }
}
export async function decryptBackup(envelope, password) {
  validateEncryptedBackup(envelope);
  const salt = fromBase64(envelope.salt, SALT_LENGTH, SALT_LENGTH);
  const iv = fromBase64(envelope.iv, IV_LENGTH, IV_LENGTH);
  const ciphertext = fromBase64(envelope.ciphertext, TAG_LENGTH + 1, BACKUP_MAX_BYTES + TAG_LENGTH);
  const key = await derive(password, salt);
  let bytes;
  try {
    bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 }, key, ciphertext));
    if (!bytes.length || bytes.length > BACKUP_MAX_BYTES) fail('invalid-envelope');
    return JSON.parse(decoder.decode(bytes));
  } catch { fail('decrypt-failed'); }
  finally { bytes?.fill(0); }
}
