// Target Tabungan (savings goals) page.
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { t as tr } from '../core/i18n.js';
import { main } from '../app.js';
import { colorOf, money, monthName, num, today } from '../core/format.js';
import { newId } from '../core/model.js';
import { clamp01 } from '../core/periods.js';
import { state } from '../core/state.js';
import { $, $$, esc } from '../core/utils.js';
import { ring } from '../features/health.js';
import { ic } from '../ui/icons.js';
import { render, toast } from '../ui/shell.js';

// ---------- savings goals ----------
export function renderGoals(page) {
  const goals = state.goals;
  const totalT = goals.reduce((a, g) => a + g.target, 0);
  const totalS = goals.reduce((a, g) => a + Math.min(g.saved, g.target), 0);
  page.innerHTML = `
    ${goals.length ? `<section class="hero"><div class="lbl">${tr('Total terkumpul')}</div><div class="big" style="margin-bottom:10px">${money(totalS)}</div>
      <div class="progress" style="background:rgb(255 255 255 / .2)"><i style="width:${(totalS / Math.max(1, totalT)) * 100}%;background:#fff"></i></div>
      <div class="small" style="opacity:.88;margin-top:8px">${tr('{p}% dari total target {t}', { p: Math.round((totalS / Math.max(1, totalT)) * 100), t: money(totalT) })}</div></section>` : ''}
    ${goals.map((g) => {
      const pct = clamp01(g.saved / g.target);
      const c = colorOf(g.name);
      let need = '';
      if (g.deadline && g.saved < g.target) {
        const left = Math.max(1, (Number(g.deadline.slice(0, 4)) - Number(today().slice(0, 4))) * 12 + Number(g.deadline.slice(5, 7)) - Number(today().slice(5, 7)) + 1);
        need = tr('Sisihkan {x}/bulan selama {n} bulan', { x: money((g.target - g.saved) / left), n: left });
      }
      return `<div class="card goal"><div class="goal-top">${ring(Math.round(pct * 100), c, 76)}
        <div class="main"><h3>${esc(g.name)}</h3><p class="muted small">${money(g.saved)} / ${money(g.target)}</p>
        ${g.deadline ? `<p class="small">${ic('calendar')} ${monthName(g.deadline)}</p>` : ''}</div></div>
        ${pct >= 1 ? `<p class="pos small"><b>${tr('Target tercapai!')}</b></p>` : need ? `<p class="small muted">${need}</p>` : ''}
        <div class="actions"><button class="btn ghost" data-edit="${g.id}">${tr('Ubah')}</button><button class="btn soft" data-add="${g.id}">${ic('plus')}${tr('Tambah dana')}</button></div></div>`;
    }).join('') || `<div class="card empty"><div class="art">${ic('flag')}</div><h3>${tr('Belum ada target')}</h3><p class="small">${tr('Buat target tabungan, misalnya dana darurat, kurban, atau sekolah anak, lalu pantau progresnya.')}</p></div>`}
    <button class="btn primary block" id="add-goal">${ic('plus')}${tr('Buat target')}</button>`;
  $('#add-goal').onclick = () => openGoalSheet();
  $$('[data-edit]', page).forEach((b) => b.onclick = () => openGoalSheet(state.goals.find((g) => g.id === b.dataset.edit)));
  $$('[data-add]', page).forEach((b) => b.onclick = () => openGoalFundSheet(state.goals.find((g) => g.id === b.dataset.add)));
}
export const saveGoals = async () => { await db.setKV('goals', state.goals); cloud.saveMeta(); };
export function moneyInput(el) { el.oninput = (e) => { const d = e.target.value.replace(/\D/g, ''); e.target.value = d ? num(Number(d)) : ''; }; }
export const readMoney = (el) => Number(el.value.replace(/\D/g, '')) || 0;
export function openGoalSheet(g) {
  const sheet = $('#sheet');
  sheet.innerHTML = `<form class="sheet-in" id="gf"><div class="grab"></div>
    <div class="sheet-head"><h2>${tr(g ? 'Ubah target' : 'Buat target')}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <label class="field"><span>${tr('Nama target')}</span><input id="gname" value="${esc(g?.name || '')}" placeholder="${tr('mis. Dana darurat, Kurban 2027')}" autocomplete="off"></label>
    <div class="row"><label class="field"><span>${tr('Target (Rp)')}</span><input id="gtarget" inputmode="numeric" value="${g ? num(g.target) : ''}" placeholder="0"></label>
      <label class="field"><span>${tr('Sudah terkumpul')}</span><input id="gsaved" inputmode="numeric" value="${g ? num(g.saved) : ''}" placeholder="0"></label></div>
    <label class="field"><span>${tr('Tenggat (opsional)')}</span><input id="gdead" type="month" value="${g?.deadline || ''}"></label>
    <p class="error" id="gerr"></p>
    <div class="actions">${g ? `<button type="button" class="btn danger" id="gdel">${ic('trash')}${tr('Hapus')}</button>` : ''}<button class="btn primary" type="submit">${tr('Simpan')}</button></div></form>`;
  $('[data-close]', sheet).onclick = () => sheet.close();
  moneyInput($('#gtarget', sheet)); moneyInput($('#gsaved', sheet));
  $('#gdel', sheet)?.addEventListener('click', async () => {
    if (!confirm(tr('Hapus target ini?'))) return;
    state.goals = state.goals.filter((x) => x.id !== g.id); await saveGoals(); sheet.close(); render();
  });
  $('#gf', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#gname', sheet).value.trim();
    const target = readMoney($('#gtarget', sheet));
    if (!name) return void ($('#gerr', sheet).textContent = tr('Nama target wajib diisi.'));
    if (!target) return void ($('#gerr', sheet).textContent = tr('Jumlah harus lebih dari 0.'));
    const item = { id: g?.id || newId(), name, target, saved: readMoney($('#gsaved', sheet)), deadline: $('#gdead', sheet).value };
    if (g) state.goals[state.goals.findIndex((x) => x.id === g.id)] = item; else state.goals.push(item);
    await saveGoals(); sheet.close(); toast(tr('Target disimpan')); render();
  };
  sheet.showModal();
}
export function openGoalFundSheet(g) {
  const sheet = $('#sheet');
  sheet.innerHTML = `<form class="sheet-in" id="gff"><div class="grab"></div>
    <div class="sheet-head"><h2>${esc(g.name)}</h2><button type="button" class="icon-btn flat" data-close aria-label="${tr('Tutup')}">${ic('close')}</button></div>
    <div class="seg" id="gmode"><button type="button" data-v="1" aria-pressed="true">${tr('Tambah dana')}</button><button type="button" data-v="-1" aria-pressed="false">${tr('Ambil dana')}</button></div>
    <label class="amount-in"><span>Rp</span><input id="gamt" inputmode="numeric" placeholder="0" aria-label="${tr('Jumlah')}"></label>
    <button class="btn primary block" type="submit">${tr('Simpan')}</button></form>`;
  let dir = 1;
  $('[data-close]', sheet).onclick = () => sheet.close();
  moneyInput($('#gamt', sheet));
  $$('#gmode button', sheet).forEach((b) => b.onclick = () => { dir = Number(b.dataset.v); $$('#gmode button', sheet).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
  $('#gff', sheet).onsubmit = async (e) => {
    e.preventDefault();
    const v = readMoney($('#gamt', sheet));
    if (!v) return;
    g.saved = Math.max(0, g.saved + dir * v);
    await saveGoals(); sheet.close();
    toast(g.saved >= g.target ? tr('Target tercapai!') : tr('Target disimpan'));
    render();
  };
  sheet.showModal();
  $('#gamt', sheet).focus();
}
