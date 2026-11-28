// Reusable pieces: transaction rows, donut chart, budget rows.
import { t as tr } from '../core/i18n.js';
import { main } from '../app.js';
import { avatar, colorOf, compact, dayLabel, isHidden, money } from '../core/format.js';
import { TYPES } from '../core/model.js';
import { isExpense, state, sum } from '../core/state.js';
import { $, esc } from '../core/utils.js';
import { openTxSheet } from '../pages/transaction-form.js';

// ---------- shared widgets ----------
export function txRow(t) {
  const title = t.note || t.subcategory || t.category || tr(TYPES[t.type]);
  const meta = t.type === 'transfer'
    ? `${t.wallet} → ${t.toWallet}`
    : [t.subcategory || t.category, t.wallet].filter(Boolean).join(' · ');
  const amt = t.type === 'expense' ? money(-t.amount) : t.type === 'income' ? money(t.amount, { sign: true }) : money(t.amount);
  const cls = t.type === 'expense' ? 'neg' : t.type === 'income' ? 'pos' : 'transfer';
  return `<button class="tx" data-id="${t.id}">${avatar(t)}
    <span class="main"><span class="t1">${esc(title)}</span><span class="t2">${esc(meta)}</span></span>
    <span class="amt ${cls}">${amt}</span></button>`;
}
export function bindTxRows(root) {
  root.addEventListener('click', (e) => {
    const row = e.target.closest('.tx[data-id]');
    if (row) openTxSheet(state.items.find((t) => t.id === row.dataset.id));
  });
}
export function groupedList(list) {
  const groups = new Map();
  for (const t of list) {
    if (!groups.has(t.date)) groups.set(t.date, []);
    groups.get(t.date).push(t);
  }
  let html = '';
  for (const [d, items] of groups) {
    const out = sum(items.filter(isExpense));
    html += `<div class="tx-group"><div class="tx-day"><span>${esc(dayLabel(d))}</span><span>${out ? money(-out) : ''}</span></div>
      <div class="tx-list">${items.map(txRow).join('')}</div></div>`;
  }
  return html;
}

export function donut(parts, total, centerLabel) {
  const r = 52, c = 2 * Math.PI * r;
  let off = 0;
  const segs = parts.map((p) => {
    const len = total ? (p.value / total) * c : 0;
    const s = `<circle r="${r}" cx="70" cy="70" fill="none" stroke="${p.color}" stroke-width="18" stroke-dasharray="${Math.max(0, len - 1.5)} ${c}" stroke-dashoffset="${-off}"/>`;
    off += len;
    return s;
  }).join('');
  return `<div class="donut"><svg viewBox="0 0 140 140"><circle r="${r}" cx="70" cy="70" fill="none" stroke="var(--surface-2)" stroke-width="18"/>${segs}</svg>
    <div class="center"><span>${esc(centerLabel)}</span><b>${isHidden() ? '•••' : compact(total)}</b></div></div>`;
}
export function breakdown(items, field = 'subcategory', top = 5) {
  const m = new Map();
  for (const t of items) { const k = t[field] || t.category || tr('Tanpa kategori'); m.set(k, (m.get(k) || 0) + t.amount); }
  const arr = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value, color: colorOf(name) }));
  if (arr.length > top + 1) {
    const rest = arr.splice(top);
    arr.push({ name: tr('Lainnya'), value: rest.reduce((s, x) => s + x.value, 0), color: '#a9b1ad' });
  }
  return arr;
}
export function donutCard(items, title, field = 'subcategory') {
  const total = sum(items);
  if (!total) return '';
  const parts = breakdown(items, field);
  return `<div class="card"><div class="card-head"><h2>${tr(title)}</h2></div>
    <div class="donut-wrap">${donut(parts, total, tr('Total'))}
      <div class="legend">${parts.map((p) => `<div class="li"><i class="dot" style="background:${p.color}"></i><span class="nm">${esc(p.name)}</span><span class="pc">${Math.round((p.value / total) * 100)}%</span></div>`).join('')}</div>
    </div></div>`;
}
