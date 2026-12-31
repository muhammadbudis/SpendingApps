import { openTxSheet } from './transaction-form.js';
import { t as tr, locale } from '../core/i18n.js';
import { dayLabel, money, today, shiftDay } from '../core/format.js';
import { familyData, familyId, nextMaintenanceDate, saveFamilyData } from '../features/family-data.js';
import { $, $$, esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

function resetForm(page) {
  $('#maintenance-form', page).reset();
  $('#maintenance-id', page).value = '';
  $('#maintenance-due', page).value = today();
  $('#maintenance-form-title', page).textContent = tr('Tambah tugas perawatan');
  $('#maintenance-save', page).innerHTML = `${ic('plus')}${tr('Simpan tugas')}`;
  $('#maintenance-cancel', page).hidden = true;
}

export function renderMaintenance(page) {
  const data = familyData();
  const pending = data.maintenance.filter((x) => !x.completed).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const done = data.maintenance.filter((x) => x.completed).sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
  const td = today();
  const l=(id,en)=>locale()==='en-GB'?en:id;
  const soon=shiftDay(td,7);
  const buckets=[['late',l('Terlambat','Overdue'),pending.filter(x=>x.dueDate<td)],['soon',l('7 hari ke depan','Next 7 days'),pending.filter(x=>x.dueDate>=td&&x.dueDate<=soon)],['later',l('Nanti','Later'),pending.filter(x=>x.dueDate>soon)]];
  page.innerHTML = `
    <section class="family-hero card">
      <div class="family-hero-icon">${ic('refresh')}</div>
      <div><p class="eyebrow">${tr('Perawatan Rumah')}</p><h2>${tr('{n} tugas perlu diperhatikan', { n: pending.length })}</h2>
        <p class="muted small">${tr('Catat servis, penggantian, dan pekerjaan rumah. Biaya di sini hanya perkiraan dan tidak membuat transaksi keuangan.')}</p></div>
    </section>
    <section class="card family-section">
      <div class="card-head"><h2>${tr('Tugas berikutnya')}</h2></div>
      ${pending.length ? buckets.filter(([, ,items])=>items.length).map(([key,label,items])=>`<div class="maintenance-bucket" data-bucket="${key}"><h3>${label}<small>${items.length}</small></h3>${items.map((x) => `<article class="family-list-item ${x.dueDate < td ? 'is-overdue' : ''}">
        <button class="family-complete" type="button" data-complete-maintenance="${esc(x.id)}" aria-label="${tr('Tandai selesai')}">${ic('check')}</button>
        <div class="family-list-copy"><b>${esc(x.title)}</b><small>${x.dueDate < td ? `${tr('Terlambat')} · ` : ''}${esc(dayLabel(x.dueDate))}${x.repeat !== 'none' ? ` · ${tr(x.repeat === 'monthly' ? 'Berulang setiap bulan' : 'Berulang setiap tahun')}` : ''}${x.assignee ? ` · ${esc(x.assignee)}` : ''}</small>
          ${x.note ? `<small>${esc(x.note)}</small>` : ''}${x.cost ? `<small>${tr('Perkiraan biaya')}: ${money(x.cost)}</small>` : ''}${x.lastCompleted ? `<small>${tr('Terakhir dikerjakan')}: ${esc(dayLabel(x.lastCompleted))}</small>` : ''}</div>
        <button class="icon-btn flat" type="button" data-edit-maintenance="${esc(x.id)}" aria-label="${tr('Ubah tugas')}">${ic('edit')}</button>
        <button class="icon-btn flat" type="button" data-delete-maintenance="${esc(x.id)}" aria-label="${tr('Hapus tugas')}">${ic('trash')}</button>
      </article>`).join('')}</div>`).join('') : `<p class="muted small">${tr('Belum ada tugas perawatan. Tambahkan servis atau pekerjaan rumah berikutnya.')}</p>`}
    </section>
    <details class="card family-form-card family-on-demand" id="maintenance-compose">
      <summary>${ic('plus')} ${tr('Tambah tugas perawatan')} ${ic('chev')}</summary><h2 id="maintenance-form-title">${tr('Tambah tugas perawatan')}</h2>
      <form id="maintenance-form" class="family-form">
        <input id="maintenance-id" type="hidden">
        <label class="field"><span>${tr('Nama pekerjaan')}</span><input id="maintenance-title" maxlength="120" required></label>
        <div class="family-form-row">
          <label class="field"><span>${tr('Jatuh tempo')}</span><input id="maintenance-due" type="date" value="${today()}" required></label>
          <label class="field"><span>${tr('Ulangi')}</span><select id="maintenance-repeat">
            <option value="none">${tr('Tidak berulang')}</option><option value="monthly">${tr('Setiap bulan')}</option><option value="yearly">${tr('Setiap tahun')}</option>
          </select></label>
        </div>
        <div class="family-form-row">
          <label class="field"><span>${tr('Penanggung jawab (opsional)')}</span><input id="maintenance-assignee" maxlength="80"></label>
          <label class="field"><span>${tr('Perkiraan biaya (opsional, Rp)')}</span><input id="maintenance-cost" type="number" min="0" step="1000"></label>
        </div>
        <label class="field"><span>${tr('Catatan (opsional)')}</span><textarea id="maintenance-note" maxlength="500" rows="2"></textarea></label>
        <div class="family-form-actions"><button class="btn primary" id="maintenance-save" type="submit">${ic('plus')}${tr('Simpan tugas')}</button><button class="btn ghost" id="maintenance-cancel" type="button" hidden>${tr('Batal')}</button></div>
        <p class="error" id="maintenance-error" role="alert"></p>
      </form>
    </details>
    ${done.length ? `<details class="card family-completed"><summary>${tr('Tugas selesai')} (${done.length})</summary>${done.map((x) => `<article class="family-list-item">
      <span class="family-list-icon is-done">${ic('check')}</span><div class="family-list-copy"><b>${esc(x.title)}</b><small>${tr('Selesai {date}', { date: dayLabel(x.completedAt || x.dueDate) })}</small></div>
      <button class="icon-btn flat" type="button" data-delete-maintenance="${esc(x.id)}" aria-label="${tr('Hapus tugas')}">${ic('trash')}</button>
    </article>`).join('')}</details>` : ''}`;

  $$('[data-edit-maintenance]', page).forEach((button) => button.addEventListener('click', () => {
    const item = data.maintenance.find((x) => x.id === button.dataset.editMaintenance);
    if (!item) return;
    $('#maintenance-id', page).value = item.id;
    $('#maintenance-title', page).value = item.title;
    $('#maintenance-due', page).value = item.dueDate;
    $('#maintenance-repeat', page).value = item.repeat;
    $('#maintenance-assignee', page).value = item.assignee;
    $('#maintenance-cost', page).value = item.cost || '';
    $('#maintenance-note', page).value = item.note;
    $('#maintenance-form-title', page).textContent = tr('Ubah tugas perawatan');
    $('#maintenance-save', page).innerHTML = `${ic('check')}${tr('Simpan tugas')}`;
    $('#maintenance-cancel', page).hidden = false;
    $('#maintenance-compose',page).open=true;
    $('#maintenance-form', page).scrollIntoView({ block: 'center' });
  }));
  $('#maintenance-cancel', page).onclick = () => {resetForm(page);$('#maintenance-compose',page).open=false;};
  $$('[data-delete-maintenance]', page).forEach((button) => button.addEventListener('click', async () => {
    if (!confirm(tr('Hapus tugas ini?'))) return;
    try {
      await saveFamilyData({ ...data, maintenance: data.maintenance.filter((x) => x.id !== button.dataset.deleteMaintenance) });
      toast(tr('Tugas dihapus'));
      render();
    } catch (error) { toast(tr('Gagal menyimpan: {error}', { error: error.message || String(error) })); }
  }));
  $$('[data-complete-maintenance]', page).forEach((button) => button.addEventListener('click', async () => {
    const item = data.maintenance.find((x) => x.id === button.dataset.completeMaintenance);
    if (!item) return;
    const updated = item.repeat === 'none'
      ? { ...item, completed: true, completedAt: today(), lastCompleted: today() }
      : { ...item, dueDate: nextMaintenanceDate(item.dueDate, item.repeat), lastCompleted: today(), completed: false, completedAt: '' };
    try {
      await saveFamilyData({ ...data, maintenance: data.maintenance.map((x) => x.id === item.id ? updated : x) });
      toast(tr(item.repeat === 'none' ? 'Tugas ditandai selesai' : 'Jadwal berikutnya diperbarui'));
      render();
      if (confirm(tr('Catat biaya perawatan sekarang?'))) {
        openTxSheet(null, { note: item.title, amount: item.cost || 0, date: today() });
      }
    } catch (error) { toast(tr('Gagal menyimpan: {error}', { error: error.message || String(error) })); }
  }));
  $('#maintenance-form', page).addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = $('#maintenance-id', page).value;
    const previous = data.maintenance.find((x) => x.id === id);
    const item = {
      id: id || familyId(), title: $('#maintenance-title', page).value, dueDate: $('#maintenance-due', page).value,
      repeat: $('#maintenance-repeat', page).value, assignee: $('#maintenance-assignee', page).value,
      cost: $('#maintenance-cost', page).value, note: $('#maintenance-note', page).value,
      completed: previous?.completed || false, completedAt: previous?.completedAt || '', lastCompleted: previous?.lastCompleted || '',
    };
    const next = id ? data.maintenance.map((x) => x.id === id ? item : x) : [...data.maintenance, item];
    try {
      await saveFamilyData({ ...data, maintenance: next });
      toast(tr(id ? 'Tugas diperbarui' : 'Tugas disimpan'));
      render();
    } catch (error) { $('#maintenance-error', page).textContent = tr('Gagal menyimpan: {error}', { error: error.message || String(error) }); }
  });
}
