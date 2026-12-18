import { locale, t as tr } from '../core/i18n.js';
import { dayLabel, shiftMonth, today } from '../core/format.js';
import { familyData, familyId, saveFamilyData } from '../features/family-data.js';
import { $, $$, esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

let visibleMonth = today().slice(0, 7);
let selectedDate = today();

function monthDays(ym) {
  const [year, month] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(first.getTime() + (i - mondayOffset) * 86400000).toISOString().slice(0, 10));
}

function resetForm(page) {
  $('#event-form', page).reset();
  $('#event-id', page).value = '';
  $('#event-date', page).value = selectedDate;
  $('#event-form-title', page).textContent = tr('Tambah agenda');
  $('#event-save', page).innerHTML = `${ic('plus')}${tr('Simpan agenda')}`;
  $('#event-cancel', page).hidden = true;
}

export function renderCalendar(page) {
  const data = familyData();
  const events = data.events.slice().sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  const days = monthDays(visibleMonth);
  const weekdayNames = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, i + 1)).toLocaleDateString(locale(), { weekday: 'short', timeZone: 'UTC' }));
  const list = localStorage.getItem('ragad-calendar-view') === 'list';
  const forDay = events.filter(x => list ? x.date >= today() : x.date === selectedDate);
  page.innerHTML = `
    <div class="seg section-picker" id="agenda-view">
      <button data-mode="month" aria-pressed="${!list}">${tr('Kalender')}</button>
      <button data-mode="list" aria-pressed="${list}">${tr('Agenda berikutnya')}</button>
    </div>
    <section class="family-calendar card" ${list ? 'hidden' : ''}>
      <div class="family-month-head"><button class="icon-btn flat" type="button" data-month-step="-1" aria-label="${tr('Bulan sebelumnya')}">${ic('left')}</button>
        <h2>${new Date(`${visibleMonth}-01T00:00:00`).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}</h2>
        <button class="icon-btn flat" type="button" data-month-step="1" aria-label="${tr('Bulan berikutnya')}">${ic('right')}</button></div>
      <div class="family-calendar-grid" role="grid" aria-label="${tr('Kalender keluarga')}">
        ${weekdayNames.map((x) => `<span class="family-weekday">${esc(x)}</span>`).join('')}
        ${days.map((d) => `<button type="button" role="gridcell" class="family-day ${d.slice(0, 7) !== visibleMonth ? 'is-other' : ''} ${d === selectedDate ? 'is-selected' : ''} ${events.some((x) => x.date === d) ? 'has-events' : ''}" data-day="${d}" aria-label="${esc(dayLabel(d))}" aria-pressed="${d === selectedDate}"><span>${Number(d.slice(8))}</span>${events.some((x) => x.date === d) ? '<i></i>' : ''}</button>`).join('')}
      </div>
      <button class="btn soft family-today" type="button" id="calendar-today">${ic('calendar')}${tr('Hari ini')}</button>
    </section>
    <section class="card family-section">
      <div class="card-head"><h2>${list ? tr('Agenda berikutnya') : esc(dayLabel(selectedDate))}</h2><span class="muted small">${tr('{n} agenda', { n: forDay.length })}</span></div>
      ${forDay.length ? forDay.map((x) => `<article class="family-list-item">
        <span class="family-list-icon">${ic(x.kind === 'appointment' ? 'clock' : x.kind === 'school' ? 'file' : 'calendar')}</span>
        <div class="family-list-copy"><b>${esc(x.title)}</b><small>${list ? esc(dayLabel(x.date)) + ' · ' : ''}${x.time ? `${esc(x.time)} · ` : ''}${tr(x.kind === 'appointment' ? 'Janji' : x.kind === 'school' ? 'Sekolah' : x.kind === 'other' ? 'Lainnya' : 'Keluarga')}${x.note ? ` · ${esc(x.note)}` : ''}</small></div>
        <button class="icon-btn flat" type="button" data-edit-event="${esc(x.id)}" aria-label="${tr('Ubah agenda')}">${ic('edit')}</button>
        <button class="icon-btn flat" type="button" data-delete-event="${esc(x.id)}" aria-label="${tr('Hapus agenda')}">${ic('trash')}</button>
      </article>`).join('') : `<p class="muted small">${tr(list ? 'Belum ada agenda mendatang.' : 'Belum ada agenda untuk tanggal ini.')}</p>`}
    </section>
    <section class="card family-form-card">
      <h2 id="event-form-title">${tr('Tambah agenda')}</h2>
      <form id="event-form" class="family-form">
        <input id="event-id" type="hidden">
        <label class="field"><span>${tr('Nama acara')}</span><input id="event-title" maxlength="120" required></label>
        <div class="family-form-row">
          <label class="field"><span>${tr('Tanggal')}</span><input id="event-date" type="date" value="${esc(selectedDate)}" required></label>
          <label class="field"><span>${tr('Waktu (opsional)')}</span><input id="event-time" type="time"></label>
        </div>
        <label class="field"><span>${tr('Jenis agenda')}</span><select id="event-kind">
          <option value="family">${tr('Keluarga')}</option><option value="appointment">${tr('Janji')}</option><option value="school">${tr('Sekolah')}</option><option value="other">${tr('Lainnya')}</option>
        </select></label>
        <label class="field"><span>${tr('Catatan (opsional)')}</span><textarea id="event-note" maxlength="500" rows="2"></textarea></label>
        <div class="family-form-actions"><button class="btn primary" id="event-save" type="submit">${ic('plus')}${tr('Simpan agenda')}</button><button class="btn ghost" id="event-cancel" type="button" hidden>${tr('Batal')}</button></div>
        <p class="error" id="event-error" role="alert"></p>
      </form>
    </section>`;

  $$('#agenda-view button', page).forEach(button => {
    button.onclick = () => {
      const mode = button.dataset.mode;
      if (button.getAttribute('aria-pressed') === 'true') return;
      const draft = $('.family-form-card', page);
      localStorage.setItem('ragad-calendar-view', mode);
      render();
      $('.family-form-card', page).replaceWith(draft);
    };
  });
  $$('[data-day]', page).forEach((button) => button.addEventListener('click', () => {
    selectedDate = button.dataset.day;
    render();
  }));
  $$('[data-month-step]', page).forEach((button) => button.addEventListener('click', () => {
    visibleMonth = shiftMonth(visibleMonth, Number(button.dataset.monthStep));
    selectedDate = `${visibleMonth}-01`;
    render();
  }));
  $('#calendar-today', page).onclick = () => {
    selectedDate = today();
    visibleMonth = selectedDate.slice(0, 7);
    render();
  };
  $$('[data-edit-event]', page).forEach((button) => button.addEventListener('click', () => {
    const item = data.events.find((x) => x.id === button.dataset.editEvent);
    if (!item) return;
    $('#event-id', page).value = item.id;
    $('#event-title', page).value = item.title;
    $('#event-date', page).value = item.date;
    $('#event-time', page).value = item.time;
    $('#event-kind', page).value = item.kind;
    $('#event-note', page).value = item.note;
    $('#event-form-title', page).textContent = tr('Ubah agenda');
    $('#event-save', page).innerHTML = `${ic('check')}${tr('Simpan agenda')}`;
    $('#event-cancel', page).hidden = false;
    $('#event-form', page).scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
  $('#event-cancel', page).onclick = () => resetForm(page);
  $$('[data-delete-event]', page).forEach((button) => button.addEventListener('click', async () => {
    if (!confirm(tr('Hapus agenda ini?'))) return;
    try {
      await saveFamilyData({ ...data, events: data.events.filter((x) => x.id !== button.dataset.deleteEvent) });
      toast(tr('Agenda dihapus'));
      render();
    } catch (error) { toast(tr('Gagal menyimpan: {error}', { error: error.message || String(error) })); }
  }));
  $('#event-form', page).addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = $('#event-id', page).value;
    const item = {
      id: id || familyId(), title: $('#event-title', page).value, date: $('#event-date', page).value,
      time: $('#event-time', page).value, kind: $('#event-kind', page).value, note: $('#event-note', page).value,
    };
    const next = id ? data.events.map((x) => x.id === id ? item : x) : [...data.events, item];
    try {
      await saveFamilyData({ ...data, events: next });
      selectedDate = item.date;
      visibleMonth = item.date.slice(0, 7);
      toast(tr(id ? 'Agenda diperbarui' : 'Agenda disimpan'));
      render();
    } catch (error) { $('#event-error', page).textContent = tr('Gagal menyimpan: {error}', { error: error.message || String(error) }); }
  });
}
