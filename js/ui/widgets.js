import { demo } from '../config/demo.js';
// Reusable pieces: transaction rows, donut chart, budget rows.
import { t as tr } from '../core/i18n.js';
import { main } from '../app.js';
import { avatar, colorOf, compact, dayLabel, isHidden, money, shiftDay, today } from '../core/format.js';
import { TYPES, walletBalances } from '../core/model.js';
import { isExpense, state, sum } from '../core/state.js';
import { $, esc } from '../core/utils.js';
import { openTxSheet } from '../pages/transaction-form.js';

// ---------- shared widgets ----------
export function txRow(t) {
  const categoryDisplay=t.subcategory?(demo?tr(t.subcategory):t.subcategory):tr(t.category||'');
  const title = t.note || categoryDisplay || tr(TYPES[t.type]);
  const meta = t.type === 'transfer'
    ? `${t.wallet} → ${t.toWallet}`
    : [categoryDisplay, t.wallet, ...(t.tags || []).map((g) => '#' + g)].filter(Boolean).join(' · ');
  const amt = t.type === 'expense' ? money(-t.amount) : t.type === 'income' ? money(t.amount, { sign: true }) : money(t.amount);
  const cls = t.type === 'expense' ? 'neg' : t.type === 'income' ? 'pos' : 'transfer';
  return `<button class="tx" data-id="${esc(t.id)}">${avatar(t)}
    <span class="main"><span class="t1">${esc(title)}</span><span class="t2">${t.id.startsWith('auto-') ? tr('Otomatis') + ' · ' : ''}${esc(meta)}</span></span>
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
    html += `<div class="tx-group"><h2 class="tx-day"><time datetime="${esc(d)}">${esc(dayLabel(d))}</time><span>${out ? money(-out) : ''}</span></h2>
      <div class="tx-list">${items.map(txRow).join('')}</div></div>`;
  }
  return html;
}

export function donut(parts, total, centerLabel) {
  const r = 52, c = 2 * Math.PI * r;
  let off = 0;
  const segs = parts.map((p, i) => {
    const len = total ? (p.value / total) * c : 0;
    const s = `<circle class="seg" data-dseg="${i}" r="${r}" cx="70" cy="70" fill="none" stroke="${p.color}" stroke-width="18" stroke-dasharray="${Math.max(0, len - 1.5)} ${c}" stroke-dashoffset="${-off}"><title>${esc(p.label||p.name)}</title></circle>`;
    off += len;
    return s;
  }).join('');
  return `<div class="donut"><svg viewBox="0 0 140 140"><circle r="${r}" cx="70" cy="70" fill="none" stroke="var(--surface-2)" stroke-width="18"/>${segs}</svg>
    <div class="center"><span data-dc-l>${esc(centerLabel)}</span><b data-dc-v>${isHidden() ? '•••' : compact(total)}</b><small data-dc-p></small></div></div>`;
}
export function breakdown(items, field = 'subcategory', top = 5) {
  const m = new Map();
  for (const t of items) { const k = t[field] || t.category || tr('Tanpa kategori'); m.set(k, (m.get(k) || 0) + t.amount); }
  const arr = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value, color: colorOf(name) }));
  if (arr.length > top + 1) {
    const rest = arr.splice(top);
    arr.push({ name: tr('Lainnya'), value: rest.reduce((s, x) => s + x.value, 0), color: '#a9b1ad', other: true });
  }
  return arr;
}
// range = { from, to } so a tap can open the matching transactions
export function donutCard(items, title, field = 'subcategory', range = {}) {
  const total = sum(items);
  if (!total) return '';
  const parts = breakdown(items, field);
  for (const p of parts) {
    if (p.other) continue;
    const t = items.find((x) => (x[field] || x.category || tr('Tanpa kategori')) === p.name);
    p.cat = t?.category || ''; p.sub = t?.[field] ? t[field] : '';
    p.label=demo || field==='category' || !p.sub ? tr(p.name) : p.name;
  }
  const data = esc(JSON.stringify({ total, from: range.from || '', to: range.to || '', parts: parts.map((p) => ({ n: p.label||p.name, v: p.value, c: p.cat || '', s: p.sub || '', o: !!p.other })) }));
  return `<div class="card donut-card" data-donut="${data}"><div class="card-head"><h2>${tr(title)}</h2><button type="button" class="link dn-go" hidden>${tr('Lihat transaksi')} →</button></div>
    <div class="donut-wrap">${donut(parts, total, tr('Total'))}
      <div class="legend">${parts.map((p, i) => `<button type="button" class="li" data-dseg="${i}"><i class="dot" style="background:${p.color}"></i><span class="nm">${esc(p.label||p.name)}</span><span class="pc">${Math.round((p.value / total) * 100)}%</span></button>`).join('')}</div>
    </div>
    <p class="chart-hint">${tr('Ketuk bagian grafik untuk detail')}</p></div>`;
}

// ---------- chart taps (one listener for every page) ----------
const goTx = (f) => {
  import('../pages/transactions.js').then(({ resetFilter }) => {
    resetFilter();
    Object.assign(state.filter, f);
    if (location.hash === '#tx') import('./shell.js').then((m) => m.render()); else location.hash = 'tx';
  });
};
function selectDonut(card, i) {
  const d = JSON.parse(card.dataset.donut);
  const cur = card.dataset.sel;
  const next = cur === String(i) ? '' : String(i);
  card.dataset.sel = next;
  card.querySelectorAll('[data-dseg]').forEach((el) => el.classList.toggle('dim', next !== '' && el.dataset.dseg !== next));
  card.querySelectorAll('.legend .li').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.dseg === next)));
  const p = d.parts[next];
  card.querySelector('[data-dc-l]').textContent = p ? p.n : tr('Total');
  card.querySelector('[data-dc-v]').textContent = isHidden() ? '•••' : compact(p ? p.v : d.total);
  card.querySelector('[data-dc-p]').textContent = p ? Math.round((p.v / d.total) * 100) + '%' : '';
  card.querySelector('.donut .center').classList.toggle('sel', !!p);
  const go = card.querySelector('.dn-go');
  go.hidden = !p || p.o;
}
document.addEventListener('click', (e) => {
  const seg = e.target.closest('.donut-card [data-dseg]');
  if (seg) return selectDonut(seg.closest('.donut-card'), seg.dataset.dseg);
  const go = e.target.closest('.dn-go');
  if (go) {
    const card = go.closest('.donut-card');
    const d = JSON.parse(card.dataset.donut);
    const p = d.parts[card.dataset.sel];
    if (p) goTx({ type: 'expense', cat: p.c, sub: p.s, from: d.from, to: d.to });
    return;
  }
  const bar = e.target.closest('[data-dday]');
  if (bar) {
    const box = bar.closest('.card');
    box.querySelectorAll('[data-dday]').forEach((x) => x.classList.toggle('on', x === bar && !x.classList.contains('on')));
    const on = bar.classList.contains('on');
    const out = box.querySelector('.daily-sel');
    out.innerHTML = on ? `<span><b>${esc(dayLabel(bar.dataset.dday))}</b> · ${money(Number(bar.dataset.v))} · ${tr('{n} transaksi', { n: bar.dataset.n })}</span>${Number(bar.dataset.n) ? `<button type="button" class="link" data-dgo="${bar.dataset.dday}">${tr('Lihat')} →</button>` : ''}` : '';
    return;
  }
  const dgo = e.target.closest('[data-dgo]');
  if (dgo) return goTx({ type: 'expense', from: dgo.dataset.dgo, to: dgo.dataset.dgo });
  const flt = e.target.closest('[data-gotx]');
  if (flt) { e.preventDefault(); goTx(JSON.parse(flt.dataset.gotx)); }
});

// Switch related sections without discarding unsaved form input.
export function sectionPicker(key, labels, panels) {
  const picker = document.createElement('div');
  picker.className = 'seg section-picker';
  const buttons = labels.map((label, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = tr(label);
    button.onclick = () => select(index);
    picker.append(button);
    return button;
  });
  function select(index) {
    state[key] = index;
    buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === index));
      panels[i].forEach(panel => { panel.hidden = i !== index; });
    });
  }
  panels[0][0].before(picker);
  select(buttons[state[key]] ? state[key] : 0);
  return picker;
}

export function balanceTrend() {
  if (isHidden()) return '';
  const end = today();
  const dates = Array.from({ length: 14 }, (_, i) => shiftDay(end, i - 13));
  const entries = new Map(dates.map(day => [day, []]));
  for (const item of state.items) {
    if (item.date <= end) entries.get(item.date < dates[0] ? dates[0] : item.date)?.push(item);
  }
  let total = 0;
  const balances = dates.map(day => {
    for (const [, amount] of walletBalances(entries.get(day))) total += amount;
    return total;
  });
  const low = Math.min(...balances),
    range = Math.max(...balances) - low || 1;
  const line = balances.map((v, i) => `${i * 12},${57 - (50 * (v - low)) / range}`).join(' ');
  return `<svg class="balance-trend" viewBox="0 0 156 65" role="img" aria-label="${tr('Perubahan saldo dompet selama 14 hari')}"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#a8e7c2" stop-opacity=".44"/><stop offset="1" stop-color="#a8e7c2" stop-opacity="0"/></linearGradient></defs><polygon points="0,65 ${line} 156,65" fill="url(#fade)"/><polyline points="${line}" stroke="#a8e7c2" stroke-width="2.4" fill="none" stroke-linejoin="round"/></svg>`;
}
