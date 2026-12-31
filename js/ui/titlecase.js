// Every heading and menu label in Title Case ("Tambah Aset", "Add Asset"), in both languages,
// without touching the translations: headings are converted when they appear on screen.
// Short connecting words stay lowercase ("Utang & Piutang", "Impor dan Ekspor", "Income vs Expense").
import { lang } from '../core/i18n.js';

const SMALL = {
  id: new Set(['dan', 'di', 'ke', 'dari', 'yang', 'untuk', 'atau', 'per', 'vs', 'dengan', 'pada', 'dalam', 'oleh']),
  en: new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'for', 'by', 'vs', 'per', 'with', 'from', 'as']),
};
export function titleCase(s, l = lang) {
  const small = SMALL[l === 'en' ? 'en' : 'id'];
  let first = true;
  return s.replace(/[^\s]+/g, (w) => {
    const lower = w.toLowerCase();
    const keep = !first && small.has(lower.replace(/[^\p{L}]/gu, ''));
    first = false;
    if (keep) return lower;
    if (/^v\d/.test(w)) return w; // version numbers: v5.6
    // capitalise the first letter of each part (Utang/Piutang, Rata-Rata); keep the rest (CSV, PWA, iPhone)
    return w.split(/([/-])/).map((part) => part.replace(/\p{L}/u, (c) => c.toLocaleUpperCase(l === 'en' ? 'en' : 'id'))).join('');
  });
}

// where headings live: page title, sheet and card titles, group headers, menus
const HEADINGS = [
  '.topbar h1', '.sheet-head h2', '.card-head h2', '.bg-head h2', '.health-title h2', '#page h2',
  'details.grp > summary .gt > b', 'details.bulk-g .gname > b',
  '.nav a > span', '.dw-list a > span', '.dw-bottom a > span', '.side-label', '.section-title',
  '.menu a > .txt', '.menu .item > .txt',
].join(',');
const SKIP = 'small, .sub, .muted, .tag, .badge, input, select, option, textarea';

function fix(root) {
  for (const el of root.querySelectorAll(HEADINGS)) {
    if(el.closest('[data-sentence-case]'))continue;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => { const s = n.parentElement.closest(SKIP); return s && el.contains(s) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; },
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.data.trim()) continue;
      const t = titleCase(n.data);
      if (t !== n.data) n.data = t;
    }
  }
}

export function initTitleCase() {
  let queued = false;
  const run = () => { queued = false; fix(document.body); };
  fix(document.body);
  // re-run whenever pages, sheets or menus are drawn (text edits do not trigger it, so no loop)
  new MutationObserver(() => { if (!queued) { queued = true; queueMicrotask(run); } }).observe(document.body, { childList: true, subtree: true });
}
