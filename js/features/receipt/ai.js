// Optional: read the receipt photo with Claude instead of on-device OCR (better on crumpled or
// handwritten receipts). Uses the user's own Anthropic API key, stored only on this device
// (IndexedDB key "receiptKey": not in settings, backups or cloud sync).
import * as db from '../../core/db.js';
import { amount, str } from '../../core/sanitize.js';

const SDK = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.7.0/+esm';
const MODEL = 'claude-opus-5-5';

export const getKey = async () => (await db.getKV('receiptKey')) || '';
export const setKey = (key) => db.setKV('receiptKey', String(key || '').trim());

const schema = (keys) => ({
  type: 'object',
  additionalProperties: false,
  properties: {
    is_receipt: { type: 'boolean', description: 'false if the photo is not a receipt, bill or payment slip' },
    merchant: { type: 'string', description: 'shop or biller name, short' },
    date: { type: 'string', description: 'YYYY-MM-DD, or empty if not printed' },
    time: { type: 'string', description: 'HH:MM 24h, or empty' },
    total: { type: 'integer', description: 'final amount paid in rupiah, after discounts and tax, without change' },
    payment_method: { type: 'string', enum: ['cash', 'card', 'qris', 'ewallet', 'transfer', 'unknown'] },
    payment_name: { type: 'string', description: 'bank or e-wallet name printed (bca, bri, bsi, mandiri, gopay, ovo, dana...), or empty' },
    items: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { name: { type: 'string' }, amount: { type: 'integer' } }, required: ['name', 'amount'] } },
    category: { type: 'string', enum: [...keys, ''], description: 'the budget line this spending belongs to, or empty' },
  },
  required: ['is_receipt', 'merchant', 'date', 'time', 'total', 'payment_method', 'payment_name', 'items', 'category'],
});

// image: { base64, mediaType }; options: [{ key: 'Kebutuhan::Listrik', left }]
export async function readWithClaude(image, options, today) {
  const apiKey = await getKey();
  if (!apiKey) throw new Error('NO_KEY');
  const { default: Anthropic } = await import(SDK);
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const keys = options.map((o) => o.key);
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: schema(keys) } },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.base64 } },
        { type: 'text', text: `This is a photo of a shopping receipt, bill or payment slip, most likely from Indonesia (amounts in rupiah, "." as thousands separator). Today is ${today}.
Read it and fill the fields. "total" is what was actually paid. For "category", pick the one budget line from this list that the purchase belongs to; for a mixed basket pick the line that holds most of the money:
${keys.join('\n')}` },
      ],
    }],
  });
  if (res.stop_reason === 'refusal') throw new Error('REFUSED');
  const text = res.content.find((b) => b.type === 'text')?.text || '';
  const out = JSON.parse(text);
  if (!out || !out.is_receipt) throw new Error('NOT_RECEIPT');
  // the reply is data: keep only known values, bounded, and a category from our own list
  const pick = keys.includes(out.category) ? out.category : '';
  const [category, subcategory] = pick ? pick.split('::') : ['', ''];
  const method = ['cash', 'card', 'qris', 'ewallet'].includes(out.payment_method) ? out.payment_method : out.payment_method === 'transfer' ? 'card' : '';
  return {
    total: Math.max(0, amount(out.total)),
    totalHow: 'ai',
    date: /^\d{4}-\d{2}-\d{2}$/.test(out.date) ? out.date : '',
    time: /^\d{2}:\d{2}$/.test(out.time) ? out.time : '',
    merchant: str(out.merchant, 60),
    items: (Array.isArray(out.items) ? out.items : []).slice(0, 60).map((i) => ({ name: str(i?.name, 60), amount: Math.max(0, amount(i?.amount)) })).filter((i) => i.name),
    payment: { method, name: str(out.payment_name, 20).toLowerCase().replace(/[^a-z0-9 ]/g, '') },
    category: category || '',
    subcategory: subcategory || '',
    lines: [],
  };
}
