// Finding copies of the same transactions that ended up in the cloud under different ids.
// How it happened (v6.4 / v6.4.1): every device uploaded all of its local transactions that the cloud
// did not have by id. A device that had imported the same Excel file on its own (each import makes new ids),
// or that still held items deleted / replaced on another device, added its whole copy again.
//
// Rule used to clean up, safe for real repeated spending:
// - Only items that came from an import batch are looked at. An import gives its rows createdAt = start + row,
//   so a batch is a run of createdAt values less than BATCH_GAP ms apart with at least BATCH_MIN items.
//   Things typed in by hand are never touched: they always keep one id, so sync never copied them.
// - For each identical content (date, type, amount, category, sub, wallet, note), keep as many as the largest
//   single batch has (two identical rows inside one Excel file stay two), and remove the extra copies that
//   came from other batches. The choice is the same on every device: oldest first, then by id.
import { contentKey } from './model.js';

const BATCH_GAP = 1000; // ms between rows of one import
const BATCH_MIN = 10;

// first occurrence of each id wins
export function uniqueById(items) {
  const seen = new Set();
  return items.filter((t) => t && t.id && !seen.has(t.id) && seen.add(t.id));
}

function batchesOf(items) {
  const sorted = items.filter((t) => t.source !== 'bulk' && !String(t.id).startsWith('auto-') && Number.isFinite(t.createdAt) && t.createdAt > 0).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  const batchOf = new Map();
  let run = [];
  const close = () => { if (run.length >= BATCH_MIN) { const b = run[0].createdAt + ':' + run[0].id; for (const t of run) batchOf.set(t.id, b); } run = []; };
  for (const t of sorted) {
    if (run.length && t.createdAt - run[run.length - 1].createdAt > BATCH_GAP) close();
    run.push(t);
  }
  close();
  return batchOf;
}

/** ids of the extra copies to remove */
export function duplicateIds(items) {
  const batchOf = batchesOf(items);
  const groups = new Map(); // content -> imported items
  for (const t of items) {
    if (!batchOf.has(t.id)) continue;
    const k = contentKey(t);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const extra = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const perBatch = new Map();
    for (const t of list) { const b = batchOf.get(t.id); perBatch.set(b, (perBatch.get(b) || 0) + 1); }
    if (perBatch.size < 2) continue; // all from one file: real repeated rows
    const keep = Math.max(...perBatch.values());
    list.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    for (const t of list.slice(keep)) extra.push(t.id);
  }
  return extra;
}
