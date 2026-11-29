// Impor Anggaran: fill a month's budget from an Excel / CSV / JSON file (only budgets, transactions untouched),
// and a template to fill in Excel with every sub category of the month.
import { t as tr } from '../core/i18n.js';
import { money, monthName, num } from '../core/format.js';
import { state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { amount, checkFile, cleanBudget, csvSafe, safeKey, str } from '../core/sanitize.js';
import { readXlsx } from '../lib/xlsx-reader.js';
import { catGroups, catOf, catSubs, saveCats, SYSTEM_CATS } from './categories.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

const H = { cat: /^(kategori|category|grup|group)$/i, sub: /^(sub ?kategori|subcategory|sub category|pos)$/i, amt: /^(anggaran|alokasi|jumlah|budget|amount|nominal|limit)$/i, month: /^(bulan|month|periode)$/i };
const budgetGroups = () => [...catGroups('expense', true), ...catGroups('transfer', true)].filter((g) => !SYSTEM_CATS.has(g.name));
const toAmount = (v) => Math.max(0, amount(typeof v === 'number' ? v : Number(String(v ?? '').slice(0, 20).replace(/[^\d]/g, '')) || 0));

export function downloadBudgetTemplate(ym) {
  const cur = state.mbudgets[ym] || {};
  const q = (v) => { const s = csvSafe(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = ['sep=;', 'Kategori;Sub Kategori;Anggaran'];
  for (const g of budgetGroups()) for (const s of catSubs(g.name, true)) lines.push([q(g.name), q(s), cur[`${g.name}::${s}`] || ''].join(';'));
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })),
    download: `anggaran-${ym}.csv`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  toast(tr('Template anggaran diunduh. Isi kolom Anggaran, lalu impor.'));
}

function parseCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() && !/^sep=/i.test(l));
  const sep = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ';' : ',';
  return lines.map((l) => {
    const out = []; let cur = '', inQ = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (inQ) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') inQ = false; else cur += c; }
      else if (c === '"') inQ = true; else if (c === sep) { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur);
    return out.map((x) => x.trim());
  });
}

// rows (array of arrays) -> [{ cat, sub, amount, month, isNew }]
function rowsToBudget(rows) {
  const hi = rows.findIndex((r) => r.some((c) => H.amt.test(String(c ?? '').trim())));
  if (hi < 0) throw new Error(tr('Kolom Anggaran / Alokasi / Jumlah tidak ditemukan.'));
  const head = rows[hi].map((c) => String(c ?? '').trim());
  const col = (rx) => head.findIndex((h) => rx.test(h));
  const ci = col(H.cat), si = col(H.sub), ai = col(H.amt), mi = col(H.month);
  const groups = budgetGroups();
  const out = [];
  for (const r of rows.slice(hi + 1)) {
    let cat = ci >= 0 ? str(r[ci]) : '';
    let sub = si >= 0 ? str(r[si]) : '';
    if (!safeKey(cat) || !safeKey(sub)) continue;
    const amount = toAmount(r[ai]);
    if ((!cat && !sub) || !amount) continue;
    // Budggt lists the sub category as "Kategori": find its group
    if (!catOf(cat) || SYSTEM_CATS.has(cat)) {
      const name = sub || cat;
      const g = groups.find((x) => x.subs.some((s) => s.name.toLowerCase() === name.toLowerCase()));
      sub = g ? g.subs.find((s) => s.name.toLowerCase() === name.toLowerCase()).name : name;
      cat = g?.name || (catOf(cat) ? cat : groups.find((x) => x.name === 'Kebutuhan')?.name || groups[0]?.name || 'Kebutuhan');
    }
    let g = catOf(cat);
    let known = g?.subs.find((s) => s.name.toLowerCase() === sub.toLowerCase());
    if (!known && sub) {
      const other = groups.find((x) => x.type === g?.type && x.subs.some((s) => s.name.toLowerCase() === sub.toLowerCase()));
      if (other) { g = other; cat = other.name; known = other.subs.find((s) => s.name.toLowerCase() === sub.toLowerCase()); }
    }
    if (known) sub = known.name;
    const month = mi >= 0 && /^\d{4}-\d{2}/.test(String(r[mi] ?? '')) ? String(r[mi]).slice(0, 7) : '';
    out.push({ cat, sub, amount, month, isNew: !!sub && !known });
  }
  return out;
}

async function readFile(file) {
  const name = file.name.toLowerCase();
  checkFile(file, name.endsWith('.xlsx') ? 'xlsx' : 'csv');
  if (name.endsWith('.json')) {
    const data = JSON.parse(await file.text());
    const obj = cleanBudget(data.mbudgets ? Object.values(data.mbudgets).at(-1) : data);
    return rowsToBudget([['Kategori', 'Sub Kategori', 'Anggaran'], ...Object.entries(obj).map(([k, v]) => { const [c, s] = k.split('::'); return [c, s || '', v]; })]);
  }
  if (name.endsWith('.csv') || name.endsWith('.txt')) return rowsToBudget(parseCsv(await file.text()));
  const { rows } = await readXlsx(await file.arrayBuffer(), 'Anggaran');
  return rowsToBudget(rows);
}

export function pickBudgetFile(ym) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.xlsx,.csv,.json,text/csv,application/json' });
  input.id = 'bimport-file';
  input.hidden = true;
  document.body.append(input);
  input.onchange = async () => {
    const file = input.files[0];
    input.remove();
    if (!file) return;
    try { openImportSheet(ym, await readFile(file), file.name); } catch (e) { toast(tr('Gagal membaca file: {e}', { e: e.message })); }
  };
  input.click();
}

export function openImportSheet(ym, rows, fileName = '') {
  const sheet = $('#sheet');
  if (!rows.length) return toast(tr('Tidak ada baris anggaran di file ini.'));
  // a file for one month (Bulan column) goes to that month, whichever month is on screen
  const fileMonths = [...new Set(rows.map((r) => r.month).filter(Boolean))];
  if (fileMonths.length === 1 && rows.every((r) => r.month)) ym = fileMonths[0];
  const has = Object.keys(state.mbudgets[ym] || {}).length > 0;
  let mode = has ? 'merge' : 'replace';
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const byGroup = new Map();
  for (const r of rows) byGroup.set(r.cat, [...(byGroup.get(r.cat) || []), r]);
  const draw = () => {
    sheet.innerHTML = `<form class="sheet-in" id="bif"><div class="grab"></div>
      <div class="sheet-head"><h2>${tr('Impor anggaran')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
      <p class="small muted">${tr('{n} pos dari {f}, total {t}. Masuk ke anggaran {m}.', { n: rows.length, f: esc(fileName), t: money(total, { force: true }), m: monthName(ym) })}</p>
      ${has ? `<div class="seg" id="bimode"><button type="button" data-v="merge" aria-pressed="${mode === 'merge'}">${tr('Gabungkan')}</button><button type="button" data-v="replace" aria-pressed="${mode === 'replace'}">${tr('Ganti semua')}</button></div>
        <p class="small muted">${tr(mode === 'merge' ? 'Pos yang ada di file menimpa nilai lama, pos lain tetap.' : 'Anggaran {m} yang lama dihapus dan diganti isi file.', { m: monthName(ym) })}</p>` : ''}
      <div class="bi-list">${[...byGroup.entries()].map(([g, list]) => `<div class="bi-g"><div class="bi-gh"><b>${esc(tr(g))}</b><span>${money(list.reduce((a, r) => a + r.amount, 0), { force: true })}</span></div>
        ${list.map((r) => `<div class="bi-row"><span>${esc(r.sub || tr('Seluruh {x}', { x: tr(g) }))}${r.isNew ? ` <span class="tag small">${tr('baru')}</span>` : ''}</span><b>${num(r.amount)}</b></div>`).join('')}</div>`).join('')}</div>
      <button class="btn primary block" type="submit">${ic('check')}${tr('Simpan anggaran {m}', { m: monthName(ym) })}</button></form>`;
    $('[data-close]', sheet).onclick = () => sheet.close();
    $$('#bimode button', sheet).forEach((b) => b.onclick = () => { mode = b.dataset.v; draw(); });
    $('#bif', sheet).onsubmit = async (e) => {
      e.preventDefault();
      const { saveBudgets } = await import('../pages/budgets.js');
      const target = mode === 'replace' ? {} : { ...(state.mbudgets[ym] || {}) };
      for (const r of rows) {
        const m = r.month || ym;
        const dest = m === ym ? target : (state.mbudgets[m] ||= {});
        const k = r.sub ? `${r.cat}::${r.sub}` : r.cat;
        dest[k] = r.amount;
        const g = catOf(r.cat);
        if (g && r.sub && !g.subs.some((s) => s.name === r.sub)) g.subs.push({ name: r.sub, hidden: false });
      }
      state.mbudgets[ym] = target;
      await Promise.all([saveBudgets(), saveCats()]);
      sheet.close();
      toast(tr('Anggaran {m} diisi ({n} pos)', { m: monthName(ym), n: rows.length }));
      render();
    };
  };
  draw();
  sheet.showModal();
}
