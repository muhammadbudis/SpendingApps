import { sectionPicker } from '../ui/widgets.js';
import { t as tr } from '../core/i18n.js';
import { dayLabel, today } from '../core/format.js';
import { familyData, familyId, saveFamilyData } from '../features/family-data.js';
import * as cloud from '../services/cloud.js';
import { $, $$, esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

function resetForm(page, kind) {
  const form = $(`#${kind}-form`, page);
  form.reset();
  $(`#${kind}-id`, page).value = '';
  if (kind !== 'link') $(`#${kind}-date`, page).value = today();
  $(`#${kind}-form-title`, page).textContent = tr(kind === 'moment' ? 'Simpan kenangan bersama' : kind === 'journal' ? 'Tulis jurnal' : 'Tambah tautan penting');
  $(`#${kind}-save`, page).innerHTML = `${ic('plus')}${tr('Simpan')}`;
  $(`#${kind}-cancel`, page).hidden = true;
  $(`#${kind}-error`, page).textContent = '';
}

export function renderCouple(page) {
  const data = familyData();
  const moments = data.moments.slice().sort((a, b) => b.date.localeCompare(a.date));
  const journal = data.journal.slice().sort((a, b) => b.date.localeCompare(a.date));
  const links = data.links.slice().sort((a, b) => a.title.localeCompare(b.title));
  const moodLabel = (mood) => tr(({ syukur: 'Bersyukur', bahagia: 'Bahagia', tenang: 'Tenang', lelah: 'Lelah', sedih: 'Sedih' })[mood] || 'Tenang');
  page.innerHTML = `
    <section class="family-hero card couple-compact-hero">
      <div class="family-hero-icon">${ic('heart')}</div>
      <div><p class="eyebrow">${tr('Berdua')}</p><h2>${tr('Rawat kedekatan lewat momen kecil')}</h2>
        <p class="muted small">${tr('Catat kenangan, refleksi harian, dan simpan tautan yang sering dibutuhkan.')}</p></div>
    </section>
    <p class="family-privacy-note">${ic('lock')}<span>${tr(cloud.isFamilyWorkspace() ? 'Data Family Hub ini dibagikan kepada anggota workspace keluarga.' : !cloud.currentUser() ? 'Catatan keluarga tersimpan di perangkat ini.' : 'Data Family Hub ini tersimpan di ruang pribadi akun Google Anda.')}</span></p>
    <section class="card family-form-card">
      <div class="card-head"><h2>${tr('Momen berdua')}</h2><span class="muted small">${tr('{n} kenangan', { n: moments.length })}</span></div>
      ${moments.length ? `<div class="family-timeline">${moments.map((x) => `<article class="family-timeline-item">
        <span class="family-timeline-mark">${ic('heart')}</span><div class="family-timeline-copy"><small>${esc(dayLabel(x.date))}</small><b>${esc(x.title)}</b>${x.note ? `<p>${esc(x.note)}</p>` : ''}</div>
        <div class="family-item-actions"><button class="icon-btn flat" type="button" data-edit-moment="${esc(x.id)}" aria-label="${tr('Ubah kenangan')}">${ic('edit')}</button><button class="icon-btn flat" type="button" data-delete-moment="${esc(x.id)}" aria-label="${tr('Hapus kenangan')}">${ic('trash')}</button></div>
      </article>`).join('')}</div>` : `<p class="muted small">${tr('Simpan momen yang ingin dikenang bersama.')}</p>`}
      <details class="family-add-details"><summary>${tr('Tambah kenangan')}</summary>
        <form id="moment-form" class="family-form">
          <input id="moment-id" type="hidden"><h3 id="moment-form-title">${tr('Simpan kenangan bersama')}</h3>
          <label class="field"><span>${tr('Judul momen')}</span><input id="moment-title" maxlength="120" required></label>
          <label class="field"><span>${tr('Tanggal')}</span><input id="moment-date" type="date" value="${today()}" required></label>
          <label class="field"><span>${tr('Cerita singkat (opsional)')}</span><textarea id="moment-note" maxlength="700" rows="3"></textarea></label>
          <div class="family-form-actions"><button class="btn primary" id="moment-save" type="submit">${ic('plus')}${tr('Simpan')}</button><button class="btn ghost" id="moment-cancel" type="button" hidden>${tr('Batal')}</button></div>
          <p class="error" id="moment-error" role="alert"></p>
        </form>
      </details>
    </section>
    <section class="card family-form-card">
      <div class="card-head"><h2>${tr('Jurnal keluarga')}</h2><span class="muted small">${tr('{n} catatan', { n: journal.length })}</span></div>
      ${journal.length ? journal.map((x) => `<article class="family-journal-item">
        <div class="family-journal-meta"><b>${esc(moodLabel(x.mood))}</b><small>${esc(dayLabel(x.date))}</small></div><p>${esc(x.note)}</p>
        <div class="family-item-actions"><button class="icon-btn flat" type="button" data-edit-journal="${esc(x.id)}" aria-label="${tr('Ubah jurnal')}">${ic('edit')}</button><button class="icon-btn flat" type="button" data-delete-journal="${esc(x.id)}" aria-label="${tr('Hapus jurnal')}">${ic('trash')}</button></div>
      </article>`).join('') : `<p class="muted small">${tr('Belum ada catatan. Tulis hal yang ingin disyukuri atau dibicarakan bersama.')}</p>`}
      <details class="family-add-details"><summary>${tr('Tulis catatan')}</summary>
        <form id="journal-form" class="family-form">
          <input id="journal-id" type="hidden"><h3 id="journal-form-title">${tr('Tulis jurnal')}</h3>
          <div class="family-form-row">
            <label class="field"><span>${tr('Tanggal')}</span><input id="journal-date" type="date" value="${today()}" required></label>
            <label class="field"><span>${tr('Suasana hati')}</span><select id="journal-mood">
              <option value="syukur">${tr('Bersyukur')}</option><option value="bahagia">${tr('Bahagia')}</option><option value="tenang">${tr('Tenang')}</option><option value="lelah">${tr('Lelah')}</option><option value="sedih">${tr('Sedih')}</option>
            </select></label>
          </div>
          <label class="field"><span>${tr('Catatan')}</span><textarea id="journal-note" maxlength="1000" rows="4" required></textarea></label>
          <div class="family-form-actions"><button class="btn primary" id="journal-save" type="submit">${ic('plus')}${tr('Simpan')}</button><button class="btn ghost" id="journal-cancel" type="button" hidden>${tr('Batal')}</button></div>
          <p class="error" id="journal-error" role="alert"></p>
        </form>
      </details>
    </section>
    <section class="card family-form-card">
      <div class="card-head"><h2>${tr('Tautan penting')}</h2><span class="muted small">${tr('{n} tautan', { n: links.length })}</span></div>
      ${links.length ? links.map((x) => `<article class="family-list-item">
        <span class="family-list-icon">${ic('globe')}</span><div class="family-list-copy"><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(x.title)}</b></a>${x.note ? `<small>${esc(x.note)}</small>` : ''}</div>
        <button class="icon-btn flat" type="button" data-edit-link="${esc(x.id)}" aria-label="${tr('Ubah tautan')}">${ic('edit')}</button><button class="icon-btn flat" type="button" data-delete-link="${esc(x.id)}" aria-label="${tr('Hapus tautan')}">${ic('trash')}</button>
      </article>`).join('') : `<p class="muted small">${tr('Simpan tautan sekolah, klinik, dokumen, atau layanan keluarga.')}</p>`}
      <details class="family-add-details"><summary>${tr('Tambah tautan')}</summary>
        <form id="link-form" class="family-form">
          <input id="link-id" type="hidden"><h3 id="link-form-title">${tr('Tambah tautan penting')}</h3>
          <label class="field"><span>${tr('Nama tautan')}</span><input id="link-title" maxlength="120" required></label>
          <label class="field"><span>${tr('Alamat situs (URL)')}</span><input id="link-url" type="url" maxlength="500" placeholder="https://..." required></label>
          <label class="field"><span>${tr('Kegunaan (opsional)')}</span><input id="link-note" maxlength="300"></label>
          <div class="family-form-actions"><button class="btn primary" id="link-save" type="submit">${ic('plus')}${tr('Simpan')}</button><button class="btn ghost" id="link-cancel" type="button" hidden>${tr('Batal')}</button></div>
          <p class="error" id="link-error" role="alert"></p>
        </form>
      </details>
    </section>`;

  const picker=sectionPicker('journalSection', ['Momen', 'Jurnal', 'Tautan'],
    $$('.family-form-card', page).map(panel => [panel]));
  [moments.length,journal.length,links.length].forEach((n,i)=>{const count=document.createElement('small');count.className='couple-count';count.textContent=String(n);picker.children[i]?.append(count);});
  const bindTextForm = (kind, collection, fields) => {
    const form = $(`#${kind}-form`, page);
    $$(`[data-edit-${kind}]`, page).forEach((button) => button.addEventListener('click', () => {
      const item = data[collection].find((x) => x.id === button.dataset[`edit${kind[0].toUpperCase()}${kind.slice(1)}`]);
      if (!item) return;
      $(`#${kind}-id`, page).value = item.id;
      for (const [field, key] of Object.entries(fields)) $(`#${kind}-${field}`, page).value = item[key] || '';
      $(`#${kind}-form-title`, page).textContent = tr(kind === 'moment' ? 'Ubah kenangan' : kind === 'journal' ? 'Ubah jurnal' : 'Ubah tautan');
      form.closest('details').open = true;
      $(`#${kind}-cancel`, page).hidden = false;
      $(`#${kind}-form-title`, page).scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));
    $(`#${kind}-cancel`, page).onclick = () => resetForm(page, kind);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const id = $(`#${kind}-id`, page).value;
      const item = { id: id || familyId() };
      for (const [field, key] of Object.entries(fields)) item[key] = $(`#${kind}-${field}`, page).value;
      if (kind === 'link') {
        let url;
        try { url = new URL(item.url); } catch {
          $('#link-error', page).textContent = tr('Masukkan URL yang diawali http:// atau https://.');
          return;
        }
        if (!['http:', 'https:'].includes(url.protocol)) {
          $('#link-error', page).textContent = tr('Masukkan URL yang diawali http:// atau https://.');
          return;
        }
        item.url = url.href;
      }
      const next = id ? data[collection].map((x) => x.id === id ? item : x) : [...data[collection], item];
      try {
        await saveFamilyData({ ...data, [collection]: next });
        toast(tr(id ? 'Catatan diperbarui' : 'Catatan disimpan'));
        render();
      } catch (error) { $(`#${kind}-error`, page).textContent = tr('Gagal menyimpan: {error}', { error: error.message || String(error) }); }
    });
    $$(`[data-delete-${kind}]`, page).forEach((button) => button.addEventListener('click', async () => {
      if (!confirm(tr('Hapus catatan ini?'))) return;
      const id = button.dataset[`delete${kind[0].toUpperCase()}${kind.slice(1)}`];
      try {
        await saveFamilyData({ ...data, [collection]: data[collection].filter((x) => x.id !== id) });
        toast(tr('Catatan dihapus'));
        render();
      } catch (error) { toast(tr('Gagal menyimpan: {error}', { error: error.message || String(error) })); }
    }));
  };
  bindTextForm('moment', 'moments', { title: 'title', date: 'date', note: 'note' });
  bindTextForm('journal', 'journal', { date: 'date', mood: 'mood', note: 'note' });
  bindTextForm('link', 'links', { title: 'title', url: 'url', note: 'note' });
}
