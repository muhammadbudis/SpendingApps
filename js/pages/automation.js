import { t as tr } from '../core/i18n.js';
import { LIMITS, validRule } from '../core/sanitize.js';
import { hasAutomation } from '../config/edition.js';
import { getKV, updateAutomation, workspaceKey } from '../core/db.js';
import { newId, walletBalances } from '../core/model.js';
import { allWallets, sortItems, state } from '../core/state.js';
import { daysInMonth, isHidden, money, num, shiftDay, shiftMonth, today } from '../core/format.js';
import { esc } from '../core/utils.js';
import { catGroups, catSubs, ensureCats, SYSTEM_CATS } from '../features/categories.js';
import { budgetRows } from '../features/budget-model.js';
import { checkBudgets } from '../features/budget-alerts.js';
import * as cloud from '../services/cloud.js';
import { ic } from '../ui/icons.js';
import { render, route, toast } from '../ui/shell.js';

function advance(rule) {
  if (rule.frequency !== 'monthly') return shiftDay(rule.next, rule.interval);
  const month = shiftMonth(rule.next.slice(0, 7), 1);
  const day = Math.min(Number(rule.first.slice(-2)), daysInMonth(month));
  return month + '-' + String(day).padStart(2, '0');
}

function align(rule, start) {
  while (rule.next < start) rule.next = advance(rule);
}

function warning(rule, pending = []) {
  const month = rule.next.slice(0, 7);
  const row = budgetRows(month).find(b => b.cat === rule.category && (!b.sub || b.sub === rule.subcategory));
  if (!row) return '';
  const extra = pending.filter(t => t.date.startsWith(month) && t.category === row.cat &&
    (!row.sub || t.subcategory === row.sub)).reduce((sum, t) => sum + t.amount, 0);
  return row.spent + extra + rule.amount > row.amount ? tr('Anggaran akan terlampaui.') : '';
}

function processRules(rules, items, edit) {
  const day = today();
  const balances = new Map(walletBalances(items));
  const ids = new Set(items.map(t => t.id));
  const added = [], messages = [];
  edit?.(rules);
  let changed = !!edit;
  for (const rule of rules) {
    if (!validRule(rule) || !rule.active) continue;
    // Limit a large backlog per pass. The committed cursor resumes it on the next tick.
    while (added.length < 250 && (!rule.end || rule.next <= rule.end)) {
      const date = rule.next;
      if (date > shiftDay(day, 1)) break;
      const id = 'auto-' + rule.id + '-' + date;
      if (ids.has(id)) {
        rule.last = date;
        rule.next = advance(rule);
        rule.message = '';
        changed = true;
        continue;
      }
      const balance = balances.get(rule.wallet) || 0;
      const full = items.length + added.length >= LIMITS.items;
      const blocked = balance < rule.amount || (state.sharedWorkspace && state.privateWallets.includes(rule.wallet));
      const alert = warning(rule, added);
      if (date > day || blocked || full) {
        const message = (date > day ? tr('Besok') + '. ' : tr('Tertunda') + '. ') +
          (full ? tr('Terlalu banyak transaksi.') : blocked ? tr('Periksa saldo dan akses dompet.') + ' ' : '') + alert;
        if (rule.message !== message || rule.noticeDate !== date) {
          rule.message = message;
          rule.noticeDate = date;
          messages.push(rule.name + ' · ' + message);
          changed = true;
        }
        break;
      }
      const { amount, category, subcategory, wallet } = rule;
      added.push({ id, amount, category, subcategory, wallet, date, type: 'expense',
        createdAt: Date.now(), note: rule.name, tags: [], time: '', toWallet: '',
        ...(state.sharedWorkspace ? { privacy: 'shared' } : {}) });
      ids.add(id);
      balances.set(wallet, balance - amount);
      messages.push(rule.name + ' ' + tr('tercatat') + ' · ' + date + ' ' + alert);
      rule.last = date;
      rule.message = '';
      rule.next = advance(rule);
      changed = true;
    }
  }
  return { added, messages, changed };
}

async function run(edit) {
  if (!hasAutomation) return;
  try {
    const tomorrow = shiftDay(today(), 1);
    const result = await updateAutomation(
      (rules, items) => processRules(rules, items, edit),
      rules => !!edit || (Array.isArray(rules) && rules.some(r => validRule(r) && r.active && r.next <= tomorrow && (!r.end || r.next <= r.end)))
    );
    if (!result) return;
    if (!result.changed) return true;
    const { added, messages } = result;
    if (added.length) {
      const known = new Set(state.items.map(t => t.id));
      state.items.push(...added.filter(t => !known.has(t.id)));
      sortItems();
      cloud.putMany(added);
      checkBudgets().catch(error => console.warn('Budget alerts', error));
    }
    if (added.length || route === 'automation') render();
    if (messages.length) {
      const text = messages.join(' • ');
      toast(text);
      if (state.settings.notify && window.Notification?.permission === 'granted') {
        const body = isHidden() ? tr('Periksa jadwal di menu Otomasi.') : text;
        navigator.serviceWorker?.getRegistration().then(reg => reg?.showNotification('Otomasi Ragad', { body }))
          .catch(error => console.warn('Notification', error));
      }
    }
    return true;
  } catch (error) {
    console.error(error);
    toast(tr('Otomasi gagal diproses. Periksa daftar aturan.'));
  }
}

export function initAutomation() {
  if (!hasAutomation) return;
  const tick = () => { if (!document.hidden) run(); };
  tick();
  setInterval(tick, 60000);
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('focus', tick);
}

const frequencyLabel = rule => rule.frequency === 'monthly' ? tr('Bulanan') :
  rule.frequency === 'weekly' ? tr('Mingguan') : tr('Setiap {n} hari', { n: rule.interval });

export async function renderAutomation(page) {
  const root = document.createElement('div');
  root.className = 'automation';
  page.replaceChildren(root);
  if (!hasAutomation) {
    root.innerHTML = `<section class="card automation-preview"><div><span class="tag">Premium</span>
      <h2>${tr('Catat tagihan rutin secara otomatis')}</h2>

      <p class="muted">${tr('Dapatkan pengingat sehari sebelumnya. Pengeluaran masuk ke riwayat dan mengurangi anggaran kategori.')}</p>
      <p>${tr('Gratis & Basic · 0 aturan · Premium · Tanpa batas')}</p>
      <a class="btn primary" href="./landing.html#premium">${tr('Lihat Premium')}</a></div>
      <div class="auto-sample">
        <span>${ic('clock')} ${tr('Contoh jadwal')}</span>
        <strong>${tr('Listrik')}</strong>
        <b>${money(350000)}</b>
        <span>${ic('calendar')} ${tr('Setiap tanggal 5')}</span>
      </div></section>`;
    return;
  }
  const workspace = workspaceKey();
  const stored = await getKV('automation') || [];
  const rules = Array.isArray(stored) ? stored.filter(validRule) : [];
  if (!root.isConnected || workspace !== workspaceKey()) return;
  root.innerHTML = `<section class="card"><div class="card-head"><h2>${tr('Pengeluaran rutin')}</h2>
    <button class="btn primary" id="new-rule">${tr('+ Aturan')}</button></div>
    <p class="small muted">${tr('Premium · Tanpa batas. Aturan berjalan di perangkat ini saat Ragad aktif. Buka aplikasi untuk pengingat H−1 dan pencatatan jadwal yang terlewat.')}</p></section>
    ${!Array.isArray(stored) || rules.length !== stored.length ? '<p class="neg">Jadwal tidak valid dilewati. Periksa cadangan.</p>' : ''}
    ${rules.map((r,i) => `<section class="card"><div class="card-head"><h2>${esc(r.name)}</h2><b>${money(r.amount)}</b></div>
      <p>${esc([r.category,r.subcategory,r.wallet].filter(Boolean).join(' · '))}</p>
      <p>${frequencyLabel(r)} · ${r.estimate ? tr('Estimasi') : tr('Tetap')} · ${!r.active ? tr('Dijeda') : r.end && r.next > r.end ? tr('Selesai') : tr('Berikutnya') + ' ' + r.next}</p>
      ${r.last ? `<p class="muted">${tr('Terakhir tercatat')} ${r.last}</p>` : ''}
      <p class="neg">${esc(r.active ? r.message || '' : '')}</p>
      ${r.active && r.next <= today() && (!r.end || r.next <= r.end) ? `<a class="btn soft" href="#wallets">${tr('Periksa saldo')}</a>` : ''}
      <button class="btn soft" data-toggle="${i}">${r.active ? tr('Jeda') : tr('Lanjutkan')}</button>
      <button class="btn soft" data-remove="${i}">${tr('Hapus aturan')}</button></section>`).join('')}`;
  root.onclick = e => {
    if (workspace !== workspaceKey()) return;
    if (e.target.id === 'new-rule') return createRule(workspace);
    const { toggle, remove } = e.target.dataset;
    const selected = rules[toggle ?? remove];
    if (!selected || (remove != null && !confirm(tr('Hapus aturan ini? Transaksi lama tetap tersimpan.')))) return;
    run(list => {
      const index = list.findIndex(r => r?.id === selected.id);
      if (index < 0) return;
      if (remove != null) return list.splice(index, 1);
      const rule = list[index];
      rule.active = !selected.active;
      rule.message = '';
      if (rule.active) align(rule, today());
    });
  };
}

function createRule(workspace) {
  const dialog = document.createElement('dialog');
  dialog.className = 'rule-dialog';
  const wallets = allWallets().filter(([w]) => !state.sharedWorkspace || !state.privateWallets.includes(w));
  ensureCats();
  const pairs = catGroups('expense').filter(g => !SYSTEM_CATS.has(g.name))
    .flatMap(g => ['', ...catSubs(g.name)].map(sub => [g.name, sub]));
  dialog.innerHTML = `<form class="automation">
    <div class="card-head"><h2>${tr('Aturan baru')}</h2><button type="button" class="btn soft">${tr('Batal')}</button></div>
    <label class="field">${tr('Nama')}<input name="title" pattern=".*\\S.*" maxlength="100" required placeholder="${tr('Listrik')}"></label>
    <label class="field">${tr('Nominal (Rp)')}<input name="amount" type="number" min="1" max="10000000000000" required></label>
    <label><input type="checkbox" name="estimate"> ${tr('Estimasi · sesuaikan nanti di riwayat')}</label>
    <label class="field">${tr('Kategori')}<select name="pair" required>${pairs.map(([c,s],i) => `<option value="${i}">${esc(s ? c + ' · ' + s : c)}</option>`).join('')}</select></label>
    ${pairs.length ? '' : `<a href="#categories">${tr('Buat kategori pengeluaran terlebih dahulu')}</a>`}
    <label class="field">${tr('Dompet sumber')}<select name="wallet" required>${wallets.map(([w,b]) => `<option value="${esc(w)}">${esc(w)} · Rp ${isHidden() ? '•••••' : num(b)}</option>`).join('')}</select></label>
    ${wallets.length ? '' : `<p>${tr('Tambahkan dompet melalui menu Aset terlebih dahulu.')}</p>`}
    <label class="field">${tr('Frekuensi')}<select name="frequency"><option value="monthly">${tr('Bulanan')}</option><option value="weekly">${tr('Mingguan')}</option><option value="custom">${tr('Kustom')}</option></select></label>
    <label class="field" hidden>${tr('Setiap berapa hari')}<input name="interval" type="number" min="1" max="3650" value="14" required></label>
    <label class="field">${tr('Tanggal eksekusi acuan')}<input name="first" min="1900-01-01" max="9998-12-31" type="date" required value="${today()}"></label>
    <label class="field">${tr('Mulai (opsional, paling awal hari ini)')}<input name="start" max="9998-12-31" type="date" min="${today()}"></label>
    <label class="field">${tr('Berakhir (opsional)')}<input name="end" type="date"></label>
    <label><input type="checkbox" name="active" checked> ${tr('Aktif')}</label>
    <output></output><button class="btn primary" type="submit">${tr('Simpan aturan')}</button></form>`;
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  const form = dialog.querySelector('form');
  form.querySelector('a')?.addEventListener('click', () => dialog.close());
  form.querySelector('button').onclick = () => dialog.close();
  const fields = form.elements;
  function preview() {
    fields.interval.disabled = fields.frequency.value !== 'custom';
    fields.interval.parentElement.hidden = fields.interval.disabled;
    fields.end.setCustomValidity('');
    const data = Object.fromEntries(new FormData(form));
    const [category, subcategory] = pairs[data.pair] || [];
    const { first, start, end, frequency, wallet } = data;
    const rule = { first, start, end, frequency, wallet, category, subcategory,
      name: data.title.trim(), amount: Number(data.amount),
      estimate: !!data.estimate, active: !!data.active, next: data.first,
      interval: data.frequency === 'weekly' ? 7 : Number(data.interval || 1) };
    if (!fields.first.validity.valid || !fields.start.validity.valid || !rule.first || !fields.interval.validity.valid || !category) return;
    align(rule, rule.start || today());
    if (rule.end && rule.end < rule.next) fields.end.setCustomValidity(tr('Berakhir sebelum eksekusi pertama.'));
    form.querySelector('output').textContent = [tr('Eksekusi pertama'), rule.next, warning(rule)].filter(Boolean).join(' · ');
    return rule;
  }
  form.oninput = preview;
  preview();
  form.onsubmit = async e => {
    e.preventDefault();
    const rule = preview();
    if (!rule?.name || !form.reportValidity() || workspace !== workspaceKey()) return;
    const button = form.querySelector('[type=submit]');
    if (button.disabled) return;
    rule.id = newId();
    if (!validRule(rule)) return toast(tr('Periksa nama, nominal dan tanggal aturan.'));
    button.disabled = true;
    if (await run(list => list.push(rule))) dialog.close();
    button.disabled = false;
  };
  dialog.showModal();
}
