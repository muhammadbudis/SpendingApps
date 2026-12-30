// Financial health score.
import { t as tr, lang } from '../core/i18n.js';
import { main } from '../app.js';
import { compact, shiftMonth, isHidden } from '../core/format.js';
import { clamp01, monthsIn, periodStats } from '../core/periods.js';
import { allWallets, inMonth, isExpense, months, state, sum } from '../core/state.js';
import { $, esc } from '../core/utils.js';
import { budgetRows } from './budget-model.js';
import { ic } from '../ui/icons.js';

// ---------- financial health score ----------
export function emergencyWallets() {
  if (Array.isArray(state.settings.emergencyWallets)) return state.settings.emergencyWallets;
  return allWallets().map(([w]) => w).filter((w) => /tabungan|darurat|saving|emergency/i.test(w));
}
export function health(p) {
  const st = periodStats(p);
  const parts = [];
  // 1. savings ratio: saving 20% of income = full score
  parts.push({ key: 'save', label: 'Rasio tabungan', weight: 0.4, score: st.income ? clamp01(st.ratio / 0.2) : 0, note: tr('{p} dari pemasukan ditabung', { p: Math.round(st.ratio * 100) + '%' }) });
  // 2. budget discipline: share of (budget × month) pairs that stayed within limit
  if (Object.keys(state.mbudgets).length) {
    let ok = 0, n = 0;
    for (const m of monthsIn(p)) {
      if (!inMonth(m).length) continue;
      for (const b of budgetRows(m).filter((x) => !x.saving)) { n++; if (b.spent <= b.amount) ok++; }
    }
    parts.push({ key: 'budget', label: 'Disiplin anggaran', weight: 0.3, score: n ? ok / n : 1, note: tr('{a} dari {b} anggaran aman', { a: ok, b: n }) });
  } else {
    parts.push({ key: 'budget', label: 'Disiplin anggaran', weight: 0, score: null, note: tr('Belum ada anggaran') });
  }
  // 3. emergency fund: balance of emergency wallets vs average monthly expense (6 months = full score)
  const ew = emergencyWallets();
  const bal = allWallets().filter(([w]) => ew.includes(w)).reduce((a, [, v]) => a + v, 0);
  const endM = p.to.slice(0, 7);
  const avgM = [1, 2, 3].map((i) => sum(inMonth(shiftMonth(endM, -i)).filter(isExpense)));
  const avg = avgM.reduce((a, b) => a + b, 0) / Math.max(1, avgM.filter(Boolean).length);
  const monthsCovered = avg ? Math.max(0, bal) / avg : 0;
  parts.push({ key: 'emerg', label: 'Dana darurat', weight: ew.length ? 0.3 : 0, score: ew.length ? clamp01(monthsCovered / 6) : null,
    note: ew.length ? tr('Cukup untuk {n} bulan', { n: monthsCovered.toFixed(1).replace('.', lang === 'en' ? '.' : ',') }) : tr('Pilih dompet dana darurat di Pengaturan') });
  const wsum = parts.reduce((a, x) => a + (x.score == null ? 0 : x.weight), 0);
  const score = Math.round((parts.reduce((a, x) => a + (x.score == null ? 0 : x.score * x.weight), 0) / Math.max(0.0001, wsum)) * 100);
  const level = score >= 80 ? ['Sangat sehat', 'var(--income)'] : score >= 60 ? ['Sehat', 'var(--primary)'] : score >= 40 ? ['Cukup', 'var(--warn)'] : ['Perlu perhatian', 'var(--expense)'];
  return { score, level, parts, st };
}
export function ring(score, color, size = 132) {
  const r = 50, c = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="11"/>
    <circle cx="60" cy="60" r="${r}" fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${(score / 100) * c} ${c}" transform="rotate(-90 60 60)"/></svg>
    <div class="ring-c"><b style="color:${color}">${score}</b><span>/ 100</span></div></div>`;
}
export function healthCard(p,scope='') {
  if (!state.items.length) return '';
  const l=(id,en)=>lang==='en'?en:id;
  const title=tr('Skor Kesehatan Finansial');
  const label=esc(scope);
  const head='<span class="health-title">'+ic('heart')+'<span><b>'+title+'</b><small class="health-scope muted">'+label+'</small></span></span>';
  if(isHidden())return '<section class="card summary-health health-private">'+head+'<span class="muted small">'+l('Skor disembunyikan','Score hidden')+'</span></section>';
  if(!periodStats(p).items.length)return '<section class="card summary-health health-private">'+head+'<span class="muted small">'+l('Belum ada transaksi periode ini','No transactions in this period')+'</span></section>';
  const h=health(p);
  const colors = { save: 'var(--income)', budget: '#9a86c9', emerg: 'var(--transfer)' };
  const where = { save: '#goals', budget: '#budgets', emerg: '#settings' };
  return `<details class="card summary-health" id="summary-health" aria-labelledby="summary-health-title"><summary>
      <span id="summary-health-title">${head}</span>
      <span class="health-summary-score">${ring(h.score,h.level[1],64)}<span class="tag" style="color:${h.level[1]}">${tr(h.level[0])}</span></span><span class="health-summary-chevron">${ic('chev')}</span>
    </summary><div class="health-details">
      <p class="muted small">${tr('Dihitung dari rasio tabungan, disiplin anggaran, dan dana darurat.')} ${l('Dana darurat memakai saldo tercatat saat ini.','Emergency fund uses the current recorded balance.')}</p>
      <div class="health-parts">${h.parts.map(x=>`<a class="hp" href="${where[x.key]}"><div class="top"><span>${tr(x.label)}</span><b style="color:${colors[x.key]}">${x.score==null?'–':Math.round(x.score*100)+'%'}</b></div><div class="progress"><i style="width:${(x.score||0)*100}%;background:${colors[x.key]}"></i></div><small class="muted">${esc(x.note)}</small></a>`).join('')}</div>
    </div></details>`;
}
