// Google account card and sync status.
import * as cloud from '../services/cloud.js';
import { t as tr } from '../core/i18n.js';
import { avatar, money } from '../core/format.js';
import { sum } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { ADJ } from '../pages/assets.js';
import { ic } from '../ui/icons.js';
import { toast } from '../ui/shell.js';
import { bindCloudSetup, cloudSetupExtras } from './welcome.js';

// ---------- account / cloud ----------
export function accountCard() {
  const st = cloud.getStatus();
  if (!cloud.enabled()) {
    return `<div class="card account"><span class="mi">${ic('globe')}</span><div class="txt"><b>${tr('Belum tersambung ke cloud')}</b>
      <small>${tr('Data saat ini hanya tersimpan di perangkat ini. Login dengan Google agar data tersimpan otomatis di cloud.')}</small></div>
      <button class="btn google" id="cs-open">${googleLogo()}${tr('Sambungkan ke Google')}</button></div>`;
  }
  if (!st.user) {
    return `<div class="card account"><span class="mi">${ic('globe')}</span><div class="txt"><b>${tr('Simpan data di akun Google')}</b>
      <small>${tr('Login supaya data tersimpan otomatis di cloud dan sama di HP dan laptop.')}</small></div>
      <button class="btn google" id="gsign">${googleLogo()}${tr('Masuk dengan Google')}</button>${st.status === 'error' ? `<small class="neg">${esc(st.error)}</small>` : ''}${cloudSetupExtras()}</div>`;
  }
  const label = { syncing: 'Menyinkronkan…', synced: 'Tersinkron', offline: 'Offline, tersimpan di perangkat', error: 'Gagal sinkron' }[st.status] || '';
  const family = cloud.getFamily();
  const familyCard = family
    ? `<div class="card family-space">
        <div class="family-space-head"><div><b>${tr('Workspace keluarga: {name}', { name: esc(family.name) })}</b><small>${tr(cloud.isFamilyWorkspace() ? 'Data yang dibuat di sini dibagikan dengan anggota keluarga.' : 'Anda sedang memakai ruang pribadi.')}</small></div>
          <button class="btn ghost sm" id="family-switch">${tr(cloud.isFamilyWorkspace() ? 'Beralih ke ruang pribadi' : 'Buka workspace keluarga')}</button></div>
        ${cloud.isFamilyWorkspace() && family.role === 'owner' ? `<form class="family-invite" id="family-invite">
          <label class="field"><span>${tr('Undang anggota lewat email Google')}</span><input type="email" id="family-email" autocomplete="email" required placeholder="nama@email.com"></label>
          <button class="btn primary" type="submit">${ic('plus')}${tr('Buat tautan undangan')}</button>
        </form><div class="family-members" id="family-members"><small class="muted">${tr('Memuat anggota…')}</small></div>` : ''}
        ${cloud.isFamilyWorkspace() && family.role === 'member' ? `<button class="btn danger sm" id="family-leave">${tr('Keluar dari workspace keluarga')}</button>` : ''}
        <small class="family-privacy">${ic('lock')}${tr('Data lama tetap di ruang pribadi. Transaksi atau dompet privat tidak dibagikan.')}</small>
      </div>`
    : `<div class="card family-space">
        <div><b>${tr('Berbagi keuangan keluarga')}</b><small>${tr('Buat workspace baru. Data pribadi lama tidak dipindahkan.')}</small></div>
        <form class="family-create" id="family-create"><input class="input" id="family-name" maxlength="60" placeholder="${tr('Nama keluarga (opsional)')}" aria-label="${tr('Nama keluarga (opsional)')}">
          <button class="btn primary" type="submit">${ic('plus')}${tr('Buat workspace')}</button></form>
        <small class="family-privacy">${ic('lock')}${tr('Hanya anggota yang diundang dapat membuka data bersama.')}</small>
      </div>`;
  return `<div class="card account">${st.user.photoURL ? `<img class="avatar" src="${esc(st.user.photoURL)}" alt="" referrerpolicy="no-referrer">` : `<span class="mi">${ic('globe')}</span>`}
    <div class="txt"><b>${esc(st.user.displayName || st.user.email)}</b><small>${esc(st.user.email || '')}</small>
    <small class="${st.status === 'error' ? 'neg' : 'pos'}">● ${tr(label)}${st.status === 'error' ? ': ' + esc(st.error) : ''}</small></div>
    <button class="btn ghost" id="gout">${tr('Keluar')}</button>${cloudSetupExtras()}</div>${cloud.familyRulesEnabled ? familyCard : ''}`;
}
export function accountChip() {
  const st = cloud.getStatus();
  if (!cloud.enabled()) return '';
  if (!st.user) return `<a href="#settings" class="acct-chip">${googleLogo()}<span>${tr('Masuk dengan Google')}</span></a>`;
  return `<a href="#settings" class="acct-chip">${st.user.photoURL ? `<img src="${esc(st.user.photoURL)}" alt="" referrerpolicy="no-referrer">` : ic('globe')}<span>${esc(st.user.displayName || st.user.email)}<small class="${st.status === 'error' ? 'neg' : ''}">${tr(st.status === 'synced' ? 'Tersinkron' : st.status === 'error' ? 'Gagal sinkron' : st.status === 'offline' ? 'Offline' : 'Menyinkronkan…')}</small></span></a>`;
}
export function bindAccount(root) {
  bindCloudSetup(root);
  $('#gsign', root)?.addEventListener('click', async () => {
    try { await cloud.signIn(); toast(tr('Berhasil masuk')); } catch (e) { toast(tr('Gagal masuk: ') + (e.message || e)); }
  });
  $('#gout', root)?.addEventListener('click', async () => {
    if (!confirm(tr('Keluar dari akun Google? Data tetap ada di perangkat ini.'))) return;
    await cloud.signOut(); toast(tr('Sudah keluar'));
  });
  $('#family-create', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = $('button[type="submit"]', e.currentTarget);
    button.disabled = true;
    try {
      await cloud.createFamily($('#family-name', root).value);
      toast(tr('Workspace keluarga dibuat. Data lama tetap pribadi.'));
    } catch (err) {
      toast(tr('Gagal membuat workspace: ') + (err.message || err));
      button.disabled = false;
    }
  });
  $('#family-switch', root)?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    try {
      await cloud.switchFamilyWorkspace(!cloud.isFamilyWorkspace());
      toast(tr(cloud.isFamilyWorkspace() ? 'Workspace keluarga dibuka' : 'Ruang pribadi dibuka'));
    } catch (err) {
      toast(tr('Gagal mengganti workspace: ') + (err.message || err));
      e.currentTarget.disabled = false;
    }
  });
  $('#family-invite', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = $('button[type="submit"]', e.currentTarget);
    button.disabled = true;
    try {
      const link = await cloud.createInvite($('#family-email', root).value);
      try { await navigator.clipboard.writeText(link); toast(tr('Tautan undangan disalin. Kirim hanya kepada anggota keluarga yang dituju.')); }
      catch { prompt(tr('Salin tautan undangan ini dan kirim hanya kepada anggota yang dituju:'), link); }
      $('#family-email', root).value = '';
    } catch (err) {
      toast(tr('Gagal membuat undangan: ') + (err.message || err));
    } finally { button.disabled = false; }
  });
  $('#family-leave', root)?.addEventListener('click', async (e) => {
    if (!confirm(tr('Keluar dari workspace keluarga? Data bersama tidak akan dihapus untuk anggota lain.'))) return;
    e.currentTarget.disabled = true;
    try { await cloud.leaveFamily(); toast(tr('Anda keluar dari workspace keluarga')); }
    catch (err) { toast(tr('Gagal keluar dari workspace: ') + (err.message || err)); e.currentTarget.disabled = false; }
  });
  if ($('#family-members', root)) refreshFamilyMembers(root);
}
async function refreshFamilyMembers(root) {
  const box = $('#family-members', root);
  if (!box) return;
  try {
    const members = await cloud.listFamilyMembers();
    if (!$('#family-members', root)) return;
    box.innerHTML = `<b>${tr('Anggota')}</b>${members.map((m) => `<div class="family-member"><span>${esc(m.email || tr('Akun Google'))}<small>${tr(m.role === 'owner' ? 'Pemilik' : 'Anggota')}</small></span>${m.role !== 'owner' ? `<button type="button" class="btn danger sm" data-remove-member="${esc(m.uid)}">${tr('Keluarkan')}</button>` : ''}</div>`).join('')}`;
    $$('[data-remove-member]', box).forEach((button) => button.addEventListener('click', async () => {
      const member = members.find((m) => m.uid === button.dataset.removeMember);
      if (!member || !confirm(tr('Keluarkan {email} dari workspace keluarga?', { email: member.email || '' }))) return;
      try { await cloud.removeFamilyMember(member.uid); toast(tr('Anggota dikeluarkan')); await refreshFamilyMembers(root); }
      catch (err) { toast(tr('Gagal mengeluarkan anggota: ') + (err.message || err)); }
    }));
  } catch (err) {
    if (box) box.innerHTML = `<small class="neg">${esc(err.message || err)}</small>`;
  }
}
export const googleLogo = () => '<svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

export function adjustCard(items) {
  const adj = items.filter((t) => t.category === ADJ);
  if (!adj.length) return '';
  const up = adj.filter((t) => t.type === 'income'), down = adj.filter((t) => t.type === 'expense');
  return `<div class="card"><div class="card-head"><h2>${tr('Penyesuaian saldo')}</h2></div>
    <div class="stats"><div><span class="muted small">${tr('Naik')}</span><b class="pos" style="display:block;font-size:18px">${money(sum(up))}</b><small class="muted">${tr('{n} transaksi', { n: up.length })}</small></div>
    <div><span class="muted small">${tr('Turun')}</span><b class="neg" style="display:block;font-size:18px">${money(sum(down))}</b><small class="muted">${tr('{n} transaksi', { n: down.length })}</small></div></div>
    <p class="muted small" style="margin-top:8px">${tr('Tidak dihitung sebagai pemasukan atau pengeluaran.')}</p></div>`;
}
