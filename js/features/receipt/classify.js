// Parsed receipt -> which budget sub category and which wallet (bank / cash / e-wallet) it belongs to.
// Order of evidence: the user's own history with this shop, then shop / item keywords,
// then the month's budget (a budgeted sub beats an unbudgeted one).
import { CAT_ICONS, WALLET_ICONS } from '../../core/format.js';
import { allWallets, isAdjustment, isExpense, state } from '../../core/state.js';
import { monthBudget, budgetRows } from '../budget-model.js';
import { catGroups, catSubs, SYSTEM_CATS } from '../categories.js';

// shop name -> what it usually sells (words that CAT_ICONS understands)
const SHOP_HINTS = [
  [/indomaret|alfamart|alfamidi|alfa express|lawson|family mart|circle k|superindo|hypermart|giant|lotte|transmart|carrefour|hero|ranch|farmers|tip top|yogya|borma|griya|lulu|aeon|lucky|foodmart|pasar|toko|grosir|mart\b|swalayan/i, 'belanja harian'],
  [/pertamina|spbu|shell|bp\b|vivo|bensin|pertalite|pertamax|solar|parkir|tol\b|grab|gojek|maxim|bluebird|kai\b|krl|transjakarta/i, 'transport'],
  [/kfc|mcd|mcdonald|burger|pizza|hokben|solaria|richeese|a&w|rm\b|rumah makan|warung|warteg|resto|bakso|mie\b|sate|ayam|padang|geprek|cafe|kafe|starbucks|kopi|coffee|janji jiwa|kenangan|fore\b|chatime|mixue|boba|bakery|roti/i, 'makan'],
  [/apotek|apotik|k-?24|kimia farma|century|guardian|watsons|klinik|rumah sakit|hospital|laborator|dokter|bidan/i, 'obat'],
  [/pln|token listrik/i, 'listrik'], [/telkomsel|indosat|xl\b|smartfren|axis|by\.u|pulsa/i, 'pulsa'],
  [/indihome|biznet|first media|myrepublic|iconnet|wifi/i, 'internet'], [/gramedia|toko buku|fotocopy|atk/i, 'buku'],
  [/laundry|binatu/i, 'laundry'], [/ace hardware|informa|ikea|mr\.? ?d\.?i\.?y|depo bangunan|mitra ?10|material|bangunan/i, 'perabot'],
  [/uniqlo|h&m|zara|matahari|ramayana|miniso|sepatu|fashion/i, 'baju'], [/galon|isi ulang|gas elpiji|lpg/i, 'galon'],
  [/bioskop|xxi|cgv|cinepolis|timezone|wisata/i, 'hiburan'],
];
// item words -> topic; counted per item, so a basket of mostly soap lands in Rumah Tangga
const ITEM_HINTS = [
  [/sufor|formula|bebelac|sgm|lactogen|dancow|morinaga|chil ?kid|popok|pampers|mamypoko|merries|sweety|baby|bayi/i, 'sufor'],
  [/sabun|shampo|sampo|deterjen|rinso|so klin|attack|molto|downy|sunlight|mama lemon|wipol|super pell|pembersih|pewangi|tisu|tissue|pasta gigi|pepsodent|sikat gigi|pembalut|charm|laurier|kapas|baygon|hit\b/i, 'rumah tangga'],
  [/beras|minyak|gula|telur|tepung|garam|kecap|saos|sambal|indomie|mie|sarden|kornet|sayur|bawang|cabe|cabai|tomat|wortel|kentang|ayam|daging|ikan|tahu|tempe|buah|roti|susu uht|uht|aqua|air mineral|teh|kopi|snack|biskuit/i, 'belanja harian'],
  [/obat|paracetamol|panadol|bodrex|promag|tolak angin|vitamin|antangin|betadine|hansaplast|masker|minyak kayu putih/i, 'obat'],
  [/pertalite|pertamax|solar|dexlite|bensin/i, 'transport'],
  [/nasi|ayam goreng|burger|kentang goreng|es teh|es jeruk|latte|americano|cappuccino|frappe|rendang|soto|bakso/i, 'makan'],
  [/token|listrik/i, 'listrik'], [/pulsa|paket data|kuota/i, 'pulsa'],
];
const NEAR = { '🍜': ['🛒'], '🩺': ['🍼'], '🍼': ['🩺', '🛒'], '🛒': ['🧺', '🍜'], '🧺': ['🛒'], '💧': ['🛒'], '🎉': ['🍜'], '🛋️': ['🧺'], '👗': ['🧺'] };
const topic = (s) => CAT_ICONS.find(([rx]) => rx.test(s))?.[1] || '';
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const SEP = '::';

// every expense sub the user can pick, with its budget this month
function candidates(ym) {
  const budget = monthBudget(ym);
  const rows = new Map(budgetRows(ym).map((b) => [b.key, b]));
  const out = [];
  for (const g of catGroups('expense')) {
    if (SYSTEM_CATS.has(g.name)) continue;
    for (const s of catSubs(g.name)) {
      const key = g.name + SEP + s;
      out.push({ cat: g.name, sub: s, key, topic: topic(s) || topic(g.name), budget: budget[key] || 0, row: rows.get(key) || null });
    }
  }
  return out;
}

// how often each cat::sub was used, and for which shop names
function history() {
  const uses = new Map(), byShop = new Map();
  for (const t of state.items) {
    if (!isExpense(t) || !t.category) continue;
    const key = t.category + SEP + (t.subcategory || '');
    uses.set(key, (uses.get(key) || 0) + 1);
    const n = norm(t.note).split(' ')[0];
    if (n && n.length >= 4) {
      const m = byShop.get(n) || new Map();
      m.set(key, (m.get(key) || 0) + 1);
      byShop.set(n, m);
    }
  }
  return { uses, byShop };
}

export function guessCategory(r, ym) {
  const list = candidates(ym);
  if (!list.length) return null;
  const { uses, byShop } = history();
  const score = new Map(list.map((c) => [c.key, 0]));
  const why = new Map();
  const add = (key, n, reason) => { if (!score.has(key)) return; score.set(key, score.get(key) + n); if (!why.has(key) || n >= 5) why.set(key, reason); };

  // 1. this shop before -> the same sub as last times
  const shop = norm(r.merchant).split(' ')[0];
  for (const [key, n] of byShop.get(shop) || []) add(key, 20 + n * 5, 'history');
  // 2. keywords from the shop name and the items
  const topics = new Map();
  const bump = (word, w) => { const tp = topic(word); if (tp) topics.set(tp, (topics.get(tp) || 0) + w); };
  for (const [rx, word] of SHOP_HINTS) if (rx.test(r.merchant || '') || rx.test((r.lines || []).slice(0, 4).join(' '))) bump(word, 12);
  for (const it of r.items || []) for (const [rx, word] of ITEM_HINTS) if (rx.test(it.name)) { bump(word, 4); break; }
  if (r.hint) bump(r.hint, 15); // from the AI reader
  // a topic the user has no sub for falls back to its nearest one (restaurant -> groceries, medicine -> child health)
  const have = new Set(list.map((c) => c.topic));
  for (const [tp, w] of [...topics]) if (!have.has(tp) && NEAR[tp]) { const n = NEAR[tp].find((x) => have.has(x)); if (n) topics.set(n, (topics.get(n) || 0) + w * 0.8); }
  for (const c of list) if (topics.has(c.topic)) add(c.key, topics.get(c.topic), 'keyword');
  // 3. the month's budget, then plain usage, as tie breakers
  for (const c of list) {
    if (c.budget) add(c.key, 3, why.get(c.key) || 'budget');
    add(c.key, Math.min(2, Math.log10(1 + (uses.get(c.key) || 0))), why.get(c.key) || 'usage');
  }
  const best = list.map((c) => ({ ...c, score: score.get(c.key), reason: why.get(c.key) || 'usage' })).sort((a, b) => b.score - a.score)[0];
  // nothing but tie breakers: still prefill, but say it is a guess
  return { category: best.cat, subcategory: best.sub, reason: best.score >= 4 ? best.reason : 'guess', budget: best.budget };
}

// payment on the receipt -> one of the user's wallets
export function guessWallet(payment = {}) {
  const wallets = allWallets().map(([w]) => w);
  if (!wallets.length) return '';
  const used = new Map();
  for (const t of state.items) if (t.type === 'expense' && !isAdjustment(t) && t.wallet) used.set(t.wallet, (used.get(t.wallet) || 0) + 1);
  const byUse = (arr) => [...arr].sort((a, b) => (used.get(b) || 0) - (used.get(a) || 0));
  const kind = (w) => WALLET_ICONS.find(([rx]) => rx.test(w))[1];
  const { method, name } = payment;
  if (name) {
    const rx = new RegExp(`\\b${name.replace(/[^a-z0-9]/gi, '')}`, 'i');
    const hit = byUse(wallets.filter((w) => rx.test(w.replace(/[\s-]/g, '')) || rx.test(w)));
    if (hit.length) return hit[0];
  }
  const pick = (emoji) => byUse(wallets.filter((w) => emoji.includes(kind(w))))[0];
  if (method === 'cash') return pick(['💵']) || byUse(wallets)[0];
  if (method === 'card') return pick(['🏦']) || byUse(wallets)[0];
  if (method === 'ewallet') return pick(['📱']) || byUse(wallets)[0];
  if (method === 'qris') return pick(['🏦', '📱']) || byUse(wallets)[0];
  return byUse(wallets)[0];
}
