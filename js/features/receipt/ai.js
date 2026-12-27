// Cloud receipt AI is moving to the Ragad server-side coin gateway (no browser API keys).
// On-device OCR (ocr.js) remains free, private, and offline-ready.
export const getKey = async () => '';
export const setKey = async () => {};
export async function readWithClaude() {
  throw new Error('MOVED_TO_SERVER');
}
