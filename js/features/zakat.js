import { hasCharityTools } from '../config/edition.js';
// Zakat & sedekah: when this month's income (payday) is recorded, check it against the nisab
// (85 g of gold ÷ 12, BAZNAS) and suggest zakat 2.5%, or a sadaqah goal when below the nisab.
// The numbers come from js/shared/notify-rules.js so the card and the notifications always agree.
import { t as tr, lang } from '../core/i18n.js';
import { money, monthName, today } from '../core/format.js';
import { allWallets, isExpense, state } from '../core/state.js';
import { esc } from '../core/utils.js';
import { catGroups, catSubs } from './categories.js';
import { ic } from '../ui/icons.js';

export const zakatOn = () => hasCharityTools && state.settings.zakat !== false;
export function zakatNow(ym = today().slice(0, 7)) {
  return self.NotifyRules?.zakatStatus(state.items, state.settings, ym) || null;
}
const pctTxt = (p) => String(p).replace('.', lang === 'en' ? '.' : ',');

// wealth for zakat maal: positive wallet balances and eligible assets, less configured deductions
export function wealth() {
  const wallets = allWallets().reduce((a, [, v]) => a + Math.max(0, v), 0);
  const assets = (state.assets || []).filter((x) => ['emas', 'likuid', 'deposito', 'investasi'].includes(x.kind)).reduce((a, x) => a + Math.max(0, x.value || 0), 0);
  const config = state.zakat || {};
  return Math.max(0, wallets + assets + Math.max(0, config.otherZakatableAssets || 0) - Math.max(0, config.deductibleDebt || 0));
}

// where a zakat / sadaqah payment is recorded: the user's own habit first
export function payPreset(kind, amount) {
  const R = self.NotifyRules;
  const rx = kind === 'zakat' ? R.ZAKAT_RX : R.SEDEKAH_RX;
  const m = monthName(today().slice(0, 7));
  const note = kind === 'zakat' ? tr('Zakat penghasilan {m}', { m }) : tr('Sedekah {m}', { m });
  const base = { type: 'expense', amount, note };
  const subs = catGroups('expense').flatMap((g) => catSubs(g.name).map((sub) => ({ g: g.name, sub })));
  const walletOf = (cat, sub) => state.items.find((t) => isExpense(t) && t.category === cat && t.subcategory === sub)?.wallet;
  // a sub category named after it (Zakat / Sedekah) wins; zakat goes next to the sadaqah one
  const own = subs.find((x) => (kind === 'zakat' ? /zakat/i : /sedekah|shodaqoh|infa[qk]/i).test(x.sub)) || (kind === 'sedekah' && subs.find((x) => rx.test(x.sub)));
  if (own) return { ...base, category: own.g, subcategory: own.sub, wallet: walletOf(own.g, own.sub) };
  const social = subs.find((x) => /sedekah|shodaqoh|infa[qk]/i.test(x.sub)) || subs.find((x) => R.SEDEKAH_RX.test(x.sub));
  if (social) return { ...base, category: social.g, subcategory: kind === 'zakat' ? 'Zakat' : 'Sedekah', wallet: walletOf(social.g, social.sub) };
  const txt = (t) => `${t.category} ${t.subcategory} ${t.note}`;
  const last = state.items.find((t) => isExpense(t) && rx.test(txt(t)));
  if (last) return { ...base, category: last.category, subcategory: last.subcategory, wallet: last.wallet };
  return { ...base, category: social?.name || catGroups('expense')[0]?.name || 'Kebutuhan', subcategory: kind === 'zakat' ? 'Zakat' : 'Sedekah' };
}

export function zakatCard() {
  if (!zakatOn()) return '';
  const z = zakatNow();
  if (!z || !z.income) return '';
  const m = monthName(z.ym).split(' ')[0];
  const bar = (a, b, cls) => `<div class="progress ${cls}"><i style="width:${b ? Math.min(100, (a / b) * 100) : 0}%"></i></div>`;
  let body;
  if (z.wajib) {
    const done = z.paid >= z.due;
    body = `<p class="zk-lead">${tr('Penghasilan {m} {i} sudah mencapai nisab, jadi wajib zakat penghasilan 2,5%.', { m, i: `<b>${money(z.income)}</b>` })}</p>
      <div class="zk-nums"><div><small>${tr('Zakat 2,5%')}</small><b>${money(z.due)}</b></div><div><small>${tr('Sudah ditunaikan')}</small><b class="${done ? 'pos' : ''}">${money(z.paid)}</b></div></div>
      ${bar(z.paid, z.due, 'save')}
      ${done ? `<p class="zk-done">${ic('check')}${tr('Zakat bulan ini sudah ditunaikan. Semoga berkah.')}</p>`
        : `<button class="btn primary block" data-pay="zakat" data-amt="${z.due - z.paid}">${ic('plus')}${tr('Catat Zakat {a}', { a: money(z.due - z.paid, { force: true }) })}</button>`}`;
  } else {
    const done = z.sedTarget && z.sedPaid >= z.sedTarget;
    body = `<p class="zk-lead">${tr('Penghasilan {m} {i} belum mencapai nisab, jadi belum wajib zakat penghasilan. Tetap bisa bersedekah.', { m, i: `<b>${money(z.income)}</b>` })}</p>
      ${z.sedTarget ? `<div class="zk-nums"><div><small>${tr('Target sedekah {p}%', { p: pctTxt(z.pct) })}</small><b>${money(z.sedTarget)}</b></div><div><small>${tr('Sudah disedekahkan')}</small><b class="${done ? 'pos' : ''}">${money(z.sedPaid)}</b></div></div>
      ${bar(z.sedPaid, z.sedTarget, 'save')}` : ''}
      ${done ? `<p class="zk-done">${ic('check')}${tr('Target sedekah bulan ini tercapai. Semoga berkah.')}</p>`
        : `<button class="btn soft block" data-pay="sedekah" data-amt="${Math.max(0, z.sedTarget - z.sedPaid)}">${ic('plus')}${tr('Catat Sedekah')}</button>`}`;
  }
  const w = wealth();
  const maal = w >= z.nisabYear
    ? `<p class="zk-maal">${ic('info')}<span>${tr('Harta Anda {w} juga sudah melewati nisab zakat maal ({n}). Bila sudah tersimpan 1 tahun (haul), zakatnya 2,5% ≈ {a}.', { w: money(w), n: money(z.nisabYear), a: money(Math.round(w * 0.025)) })}</span></p>` : '';
  return `<section class="card zakat">
    <div class="card-head"><h2><span class="hi">${ic('gift')}</span>${tr('Zakat & sedekah')}</h2><a class="link" href="#zakat">${tr('Lihat detail')}</a></div>
    <span class="tag">${esc(monthName(z.ym))}</span>
    ${body}${maal}
    <details class="explain"><summary>${ic('info')}${tr('Cara menghitung')}</summary>
      <p>${tr('Nisab zakat penghasilan setara 85 gram emas per tahun, atau {n} per bulan dengan harga emas hari ini{e}. Bila pemasukan sebulan mencapai nisab, zakatnya 2,5% dari pemasukan. Transaksi zakat yang bukan Zakat Mal atau Zakat Fitrah dihitung sebagai pembayaran zakat penghasilan; sedekah, infak, donasi, wakaf, dan dana sosial dihitung sebagai sedekah.', { n: money(z.nisab, { force: true }), e: z.estimated ? ' ' + tr('(perkiraan, harga emas belum terambil)') : '' })}</p>
    </details>
  </section>`;
}
