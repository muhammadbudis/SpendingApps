import { t as tr, locale, lang } from '../core/i18n.js';
import { LIMITS, validRule } from '../core/sanitize.js';
import { demo } from '../config/demo.js';
import { hasAutomation, premiumLink } from '../config/edition.js';
import { getKV, updateAutomation, workspaceKey } from '../core/db.js';
import { newId, walletBalances } from '../core/model.js';
import { allWallets, sortItems, state } from '../core/state.js';
import { formatInput, daysInMonth, isHidden, money, num, shiftDay, shiftMonth, today } from '../core/format.js';
import { esc } from '../core/utils.js';
import { catGroups, catSubs, ensureCats, SYSTEM_CATS } from '../features/categories.js';
import { budgetRows, groupCap, groupItems } from '../features/budget-model.js';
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

const l = (id,en) => lang === 'en' ? en : id;
const scheduled = r => r.active && (!r.end || r.next <= r.end);
const rulePriority = (r, day) => !scheduled(r) ? 3 : r.next <= day ? 0 : r.message ? 1 : 2;
const dateText = iso => new Date(iso + 'T00:00:00').toLocaleDateString(locale(), { day:'numeric', month:'short', year:'numeric' });
function upcoming(rule) {
  const dates = [];
  const cursor = { ...rule };
  while (dates.length < 3 && (!cursor.end || cursor.next <= cursor.end)) {
    dates.push(dateText(cursor.next));
    cursor.next = advance(cursor);
  }
  return dates.join(' / ');
}

function warning(rule, pending = []) {
  const month = rule.next.slice(0, 7);
  const cap = groupCap(month, rule.category);
  if (cap) {
    const spent = groupItems([...state.items, ...pending], rule.category)
      .reduce((sum, t) => sum + (t.date.startsWith(month) ? t.amount : 0), 0);
    if (spent + rule.amount > cap) return tr('Anggaran akan terlampaui.');
  }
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
  if (demo || !hasAutomation) return;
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
      const text = messages.length > 3 ? tr('{n} pembaruan jadwal', { n: messages.length }) : messages.join(' • ');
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

let automationStarted = false;
export function initAutomation() {
  if (demo || !hasAutomation || automationStarted) return;
  automationStarted = true;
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
  if (demo || !hasAutomation) {
    root.innerHTML = `<section class="card automation-preview"><div><span class="tag">Premium</span>
      <h2>${l('Jadwalkan pencatatan tagihan','Schedule bill records')}</h2>

      <p class="muted">${tr('Dapatkan pengingat sehari sebelumnya. Pengeluaran masuk ke riwayat dan mengurangi anggaran kategori.')}</p><p class="p1-inline-note">${l('Ragad hanya mencatat. Pembayaran tetap kamu lakukan di bank atau e-wallet.','Ragad records only. You pay through your bank or e-wallet.')}</p>
      <p>${tr('Gratis & Basic · 0 aturan · Premium · Tanpa batas')}</p>
      <a class="btn primary" href="${premiumLink()}">${tr('Lihat Premium')}</a></div>
      <div class="auto-sample">
        <span>${ic('clock')} ${tr('Contoh jadwal')}</span>
        <strong>${tr('Listrik')}</strong>
        <b>${money(350000, { force:true })}</b>
        <label>${tr('Tanggal pertama')}<input type="date" min="${today()}" max="9998-12-31" value="${today()}"></label>
        <span>${ic('calendar')} ${tr('Bulanan')}</span><div class="auto-sample-next"><small>${l('Contoh jadwal berikutnya','Example upcoming dates')}</small><output aria-live="polite"></output></div>
        <small>${tr('Simulasi saja. Tidak ada transaksi yang disimpan.')}</small>
      </div></section>`;
    const first = root.querySelector('input');
    const sample = () => {
      root.querySelector('output').textContent = first.value && first.validity.valid ?
        upcoming({ first:first.value, next:first.value, frequency:'monthly' }) : '';
    };
    first.oninput = sample;
    sample();
    root.insertAdjacentHTML('beforeend', recurringIdeas(true));
    return;
  }
  const workspace = workspaceKey();
  const stored = await getKV('automation') || [];
  const rules = Array.isArray(stored) ? stored.filter(validRule) : [];
  if (!root.isConnected || workspace !== workspaceKey()) return;
  const day = today();
  const upcomingRules = rules.filter(scheduled).sort((a,b) => a.next.localeCompare(b.next));
  const next = upcomingRules[0];
  const ordered = rules.map((r,i)=>({r,i})).sort((a,b)=> rulePriority(a.r,day)-rulePriority(b.r,day) || a.r.next.localeCompare(b.r.next));
  root.innerHTML = `<section class="card"><div class="card-head"><h2>${l('Jadwal pencatatan','Recording schedule')}</h2>
    <button class="btn primary" id="new-rule">${tr('+ Aturan')}</button></div>
    <div class="schedule-modes"><span>${ic('bell')}${l('Pengingat H−1','Reminder one day before')}</span><span>${ic('calendar')}${l('Pencatatan saat Ragad aktif','Records while Ragad is active')}</span><span>${ic('shield')}${l('Bukan pembayaran bank','Not a bank payment')}</span></div><p class="small muted">${tr('Premium · Tanpa batas. Aturan berjalan di perangkat ini saat Ragad aktif. Buka aplikasi untuk pengingat H−1 dan pencatatan jadwal yang terlewat.')}</p></section>
    ${!Array.isArray(stored) || rules.length !== stored.length ? `<p class="neg">${l('Jadwal tidak valid dilewati. Periksa cadangan.','Invalid schedules were skipped. Check your backup.')}</p>` : ''}
    ${next ? `<section class="card auto-next"><span class="auto-next-icon" aria-hidden="true">${ic('calendar')}</span><div><small>${next.next <= day ? l('Jadwal perlu perhatian','Schedule needs attention') : l('Jadwal berikutnya','Next scheduled bill')}</small><h2>${esc(next.name)}</h2><time datetime="${next.next}">${dateText(next.next)}</time></div><b>${money(next.amount)}</b></section>` : ''}
    ${rules.length ? '' : `<p class="schedule-info">${tr('Belum ada jadwal. Tambahkan tagihan pertama untuk melihat tanggal pencatatan.')}</p>`}
    <div class="rule-list">${ordered.map(({r,i}) => `<section class="card rule-card" data-rule-priority="${rulePriority(r,day)}"><div class="card-head"><h2>${esc(r.name)}</h2><b>${money(r.amount)}</b></div>
      <p>${esc([r.category,r.subcategory,r.wallet].filter(Boolean).join(' · '))}</p>
      <p>${frequencyLabel(r)} &middot; ${r.estimate ? tr('Estimasi') : tr('Tetap')}</p>
      <div class="rule-next-line"><span>${!r.active ? tr('Dijeda') : r.end && r.next > r.end ? tr('Selesai') : r.next <= day ? l('Jatuh tempo','Due now') : tr('Berikutnya')}</span>${scheduled(r) ? `<time datetime="${r.next}">${dateText(r.next)}</time>` : ''}</div>
      ${r.last ? `<p class="muted">${tr('Terakhir tercatat')} ${dateText(r.last)}</p>` : ''}
      ${r.active && r.message ? `<p class="neg rule-message">${esc(r.message)}</p>` : ''}
      ${r.active && r.next <= today() && (!r.end || r.next <= r.end) ? `<a class="btn soft" href="#wallets">${tr('Periksa saldo')}</a>` : ''}
      <div class="rule-actions"><button class="btn soft" data-edit="${i}">${tr('Ubah')}</button>
      ${r.end && r.next > r.end ? '' : `<button class="btn soft" data-toggle="${i}">${r.active ? tr('Jeda') : tr('Lanjutkan')}</button>`}
      <button class="btn soft" data-remove="${i}">${tr('Hapus aturan')}</button></div></section>`).join('')}</div>`;
  root.insertAdjacentHTML('beforeend', recurringIdeas(false));
  root.onclick = e => {
    if (workspace !== workspaceKey()) return;
    const idea=e.target.closest('[data-rule-example]');
    if(idea && hasAutomation && !demo) {
      const item=recurringTemplates().find(x=>x[0]===idea.dataset.ruleExample);
      if(item)createRule(workspace,undefined,{name:item[2]});
      return;
    }
    if (e.target.id === 'new-rule') return createRule(workspace);
    const { toggle, remove, edit } = e.target.dataset;
    if (edit != null) return createRule(workspace, rules[edit]);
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

const recurringTemplates=()=>[
  ['electricity','pulse',l('Listrik & air','Electricity & water')],
  ['internet','globe',l('Internet','Internet')],
  ['school','calendar',l('Iuran sekolah','School fees')]
];
function recurringIdeas(locked){
  return `<section class="journey-practice" aria-labelledby="bill-ideas-title"><h3 id="bill-ideas-title">${l('Tagihan yang berulang','Recurring bills')}</h3><p>${locked?l('Pratinjau contoh nama tagihan. Aturan otomatis hanya tersedia jika akses Premium aktif.','Examples of bill names. Automatic rules require active Premium access.'):l('Mulai dari nama tagihan. Tentukan nominal, dompet, kategori, frekuensi dan tanggal sebelum menyimpan.','Start with a bill name. Set its amount, wallet, category, frequency and date before saving.')}</p><div class="journey-examples">${recurringTemplates().map(([key,icon,title])=>`<button type="button" data-rule-example="${key}" ${locked?'disabled':''}>${ic(icon)}${title}</button>`).join('')}</div><p style="margin:12px 0 0">${l('Pajak kendaraan, servis dan mudik yang tidak bulanan lebih cocok direncanakan sebagai target; aturan ini tidak menghitung jatuh tempo tahunan otomatis.','Non-monthly vehicle taxes, servicing and holiday travel are better planned as goals; these rules do not calculate annual due dates automatically.')}</p><div class="journey-examples" style="margin-top:8px"><a href="#goals">${ic('flag')}${l('Buat target biaya besar','Plan larger expenses')}</a><a href="#budgets">${ic('wallet')}${l('Tinjau anggaran','Review budget')}</a></div></section>`;
}

function createRule(workspace, existing, preset = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'rule-dialog';
  const wallets = allWallets().filter(([w]) => !state.sharedWorkspace || !state.privateWallets.includes(w));
  ensureCats();
  const pairs = catGroups('expense').filter(g => !SYSTEM_CATS.has(g.name))
    .flatMap(g => ['', ...catSubs(g.name)].map(sub => [g.name, sub]));
  dialog.innerHTML = `<form class="automation">
    <div class="card-head"><h2>${tr(existing ? 'Ubah aturan' : 'Aturan baru')}</h2><button type="button" class="btn soft">${tr('Batal')}</button></div>
    <label class="field">${tr('Nama')}<input name="title" pattern=".*\\S.*" maxlength="100" required placeholder="${tr('Listrik')}"></label>
    <label class="rule-amount"><span>Rp</span><input name="amount" inputmode="numeric" aria-label="${tr('Nominal (Rp)')}" autocomplete="off" placeholder="0" required></label>
    <label><input type="checkbox" name="estimate"> ${tr('Estimasi · sesuaikan nanti di riwayat')}</label>
    <label class="field">${tr('Kategori')}<select name="pair" required>${pairs.map(([c,s],i) => `<option value="${i}">${esc(s ? c + ' · ' + s : c)}</option>`).join('')}</select></label>
    ${pairs.length ? '' : `<a href="#categories">${tr('Buat kategori pengeluaran terlebih dahulu')}</a>`}
    <label class="field">${tr('Dompet sumber')}<select name="wallet" required>${wallets.map(([w,b]) => `<option value="${esc(w)}">${esc(w)} · Rp ${isHidden() ? '•••••' : num(b)}</option>`).join('')}</select></label>
    ${wallets.length ? '' : `<p>${tr('Tambahkan dompet melalui menu Aset terlebih dahulu.')}</p>`}
    <label class="field">${tr('Frekuensi')}<select name="frequency"><option value="monthly">${tr('Bulanan')}</option><option value="weekly">${tr('Mingguan')}</option><option value="custom">${tr('Kustom')}</option></select></label>
    <label class="field" hidden>${tr('Setiap berapa hari')}<input name="interval" type="number" min="1" max="3650" value="14" required></label>
    <label class="field">${tr('Tanggal pertama')}<input name="first" min="1900-01-01" max="9998-12-31" type="date" required value="${today()}"></label>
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
  if (!existing && preset.name) fields.title.value = preset.name;
  if (existing) {
    fields.title.value = existing.name;
    fields.amount.value = num(existing.amount);
    fields.wallet.value = existing.wallet;
    fields.pair.value = String(pairs.findIndex(([g,s]) => g === existing.category && s === existing.subcategory));
    fields.frequency.value = existing.frequency;
    fields.interval.value = existing.interval;
    fields.first.value = existing.first;
    fields.start.value = existing.start > today() ? existing.start : '';
    fields.end.value = existing.end || '';
    fields.estimate.checked = existing.estimate;
    fields.active.checked = existing.active;
  }
  function preview() {
    form.querySelector('output').textContent = '';
    const amount = Number(fields.amount.value.replace(/\D/g, ''));
    fields.amount.setCustomValidity(amount > LIMITS.amount ? tr('Nominal melebihi batas.') : !amount ? tr('Jumlah harus lebih dari 0.') : '');
    fields.interval.disabled = fields.frequency.value !== 'custom';
    fields.interval.parentElement.hidden = fields.interval.disabled;
    fields.end.setCustomValidity('');
    const data = Object.fromEntries(new FormData(form));
    const [category, subcategory] = pairs[data.pair] || [];
    const { first, start, end, frequency, wallet } = data;
    const rule = { first, start, end, frequency, wallet, category, subcategory,
      name: data.title.trim(), amount,
      estimate: !!data.estimate, active: !!data.active, next: data.first,
      interval: data.frequency === 'weekly' ? 7 : Number(data.interval || 1) };
    if (!fields.first.validity.valid || !fields.start.validity.valid || !rule.first || !fields.interval.validity.valid || !category) return;
    const unchanged = existing && existing.frequency === frequency && existing.interval === rule.interval &&
      existing.first === first && (existing.start > today() ? existing.start : '') === start;
    if (existing?.last) rule.last = existing.last;
    if (unchanged) rule.next = existing.next;
    if (!unchanged || (!existing.active && rule.active)) align(rule, rule.start || today());
    if (rule.last && rule.next <= rule.last) align(rule, shiftDay(rule.last, 1));
    if (rule.end && rule.end < rule.next) fields.end.setCustomValidity(tr('Berakhir sebelum eksekusi pertama.'));
    form.querySelector('output').textContent = !rule.active ? tr('Dijeda') :
      fields.end.validationMessage || [tr('Berikutnya'), upcoming(rule),
        rule.next <= today() ? tr('Jadwal jatuh tempo akan diproses saat disimpan.') : '',
        amount && wallet && (wallets.find(([name]) => name === wallet)?.[1] || 0) < amount ? tr('Periksa saldo dan akses dompet.') : '',
        warning(rule)].filter(Boolean).join(' / ');
    return rule;
  }
  form.oninput = e => {
    if (e.target === fields.amount) formatInput(e.target);
    preview();
  };
  preview();
  form.onsubmit = async e => {
    e.preventDefault();
    const rule = preview();
    if (!rule?.name || !form.reportValidity() || workspace !== workspaceKey()) return;
    const button = form.querySelector('[type=submit]');
    if (button.disabled) return;
    rule.id = existing?.id || newId();
    if (!validRule(rule)) return toast(tr('Periksa nama, nominal dan tanggal aturan.'));
    button.disabled = true;
    let saved = false;
    const success = await run(list => {
      if (!existing) list.push(rule);
      else {
        const index = list.findIndex(item => item.id === existing.id);
        if (index < 0 || JSON.stringify(list[index]) !== JSON.stringify(existing)) return;
        list[index] = rule;
      }
      saved = true;
    });
    if (success && saved) dialog.close();
    else if (success) toast(tr('Jadwal sudah berubah. Tutup dan buka kembali aturan ini.'));
    button.disabled = false;
  };
  dialog.showModal();
}
