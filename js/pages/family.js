import { t as tr, lang } from '../core/i18n.js';
import { dayLabel, today } from '../core/format.js';
import { demo } from '../config/demo.js';
import { familyData } from '../features/family-data.js';
import * as cloud from '../services/cloud.js';
import { esc } from '../core/utils.js';
import { ic } from '../ui/icons.js';
import { planningJourney } from '../ui/planning-journey.js';
import { mountSharedWalletPanel } from '../features/shared-wallet-panel.js';

const l=(id,en)=>lang==='en'?en:id;
export function renderFamily(page) {
  const workspace=cloud.isFamilyWorkspace();
  const family=workspace?cloud.getFamily():null;
  const role=family?.role;
  const roleText=demo?l('Ruang demo','Demo workspace'):role==='owner'?l('Pemilik workspace keluarga','Family workspace owner'):role==='member'?l('Anggota workspace keluarga','Family workspace member'):workspace?l('Peran belum tersedia','Role unavailable'):l('Ruang pribadi','Personal workspace');
  const roleHint=demo?l('Data contoh terisolasi; belum ada peran akun yang aktif.','Sample data is isolated; no active account role.'):role==='owner'?l('Pemilik dapat mengundang atau menghapus akses anggota workspace.','The owner can invite or remove workspace members.'):role==='member'?l('Anggota dapat melihat data workspace sesuai akses yang diberikan.','A member can view workspace data according to granted access.'):workspace?l('Peran perlu diverifikasi.','Role needs verification.'):l('Catatan pribadi tetap terpisah dari dompet bersama.','Personal records remain separate from the shared wallet.');
  const data = familyData();
  const td = today();
  const events = data.events.filter((x) => x.date >= td).sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  const tasks = data.maintenance.filter((x) => !x.completed).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const overdue = tasks.filter((x) => x.dueDate < td).length;
  const dateCard = (date, title, note, icon) => `<div class="family-preview"><span class="mi">${ic(icon)}</span><div><b>${esc(title)}</b><small>${esc(date)}${note ? ` · ${esc(note)}` : ''}</small></div></div>`;
  page.innerHTML = `
    <section class="family-hero card">
      <div class="family-hero-icon">${ic('home')}</div>
      <div><p class="eyebrow">${tr('Family Hub')}</p><h2>${tr('Rencana keluarga hari ini')}</h2>
        <p class="muted small">${events.length ? esc(dayLabel(events[0].date)) + ' · ' + esc(events[0].title) : tr('Mulai dari kalender untuk menjadwalkan kegiatan keluarga.')}</p></div>
    </section>

    <section class="card family-workspace-role"><span class="family-role-icon">${ic('shield')}</span><div><small>${l('Ruang saat ini','Current workspace')}</small><b>${roleText}</b><p>${roleHint}</p></div></section>
    <section id="shared-wallet-panel"></section>
    ${planningJourney('family')}
    <div class="family-overview">
    <section class="card family-section">
      <div class="card-head"><h2>${tr('Agenda berikutnya')}</h2><a class="link" href="#calendar">${tr('Lihat kalender')}</a></div>
      ${events.length ? events.slice(0, 3).map((x) => dateCard(dayLabel(x.date) + (x.time ? ` · ${x.time}` : ''), x.title, x.kind === 'appointment' ? tr('Janji') : x.kind === 'school' ? tr('Sekolah') : '', 'calendar')).join('') : `<p class="muted small">${tr('Belum ada agenda. Tambahkan acara keluarga di kalender.')}</p>`}
    </section>
    <section class="card family-section">
      <div class="card-head"><h2>${tr('Perawatan yang perlu diperhatikan')}</h2><a class="link" href="#maintenance">${tr('Kelola tugas')}</a></div>
      ${tasks.length ? tasks.slice(0, 3).map((x) => dateCard(dayLabel(x.dueDate), x.title, x.dueDate < td ? tr('Terlambat') : '', 'refresh')).join('') : `<p class="muted small">${tr('Tidak ada tugas perawatan terbuka.')}</p>`}
    </section></div>
    <section class="family-quick-grid">
      <a class="family-quick-card" href="#calendar"><span>${ic('calendar')}</span><b>${tr('Kalender & Agenda')}</b><small>${tr('{n} agenda mendatang', { n: events.length })}</small></a>
      <a class="family-quick-card" href="#maintenance"><span>${ic('refresh')}</span><b>${tr('Perawatan Rumah')}</b><small>${tr(overdue ? '{n} tugas terlambat' : '{n} tugas terbuka', { n: overdue || tasks.length })}</small></a>
      <a class="family-quick-card" href="#couple"><span>${ic('heart')}</span><b>${tr('Berdua & Jurnal')}</b><small>${tr('Momen, jurnal, dan tautan penting')}</small></a>
    </section>
    <p class="family-privacy-note">${ic('lock')}<span>${tr(cloud.isFamilyWorkspace() ? 'Data Family Hub ini dibagikan kepada anggota workspace keluarga.' : !cloud.currentUser() ? 'Catatan keluarga tersimpan di perangkat ini.' : 'Data Family Hub ini tersimpan di ruang pribadi akun Google Anda.')}</span></p>`;
  mountSharedWalletPanel(page.querySelector('#shared-wallet-panel'));
}
