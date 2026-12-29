// One household planning path; links only, all access decisions stay with the router.
import { lang } from '../core/i18n.js';
import { ic } from './icons.js';

const l=(id,en)=>lang==='en'?en:id;

export function planningJourney(active, compact=false) {
  const steps=[
    ['budgets','wallet',l('Atur gaji','Plan income'),l('Dana dan alokasi bulanan','Monthly funds & allocations')],
    ['automation','calendar',l('Siapkan tagihan','Prepare bills'),l('Komitmen dan tanggal rutin','Commitments & recurring dates')],
    ['assets','target',l('Kelola utang','Manage debts'),l('Saldo utang yang tercatat','Recorded debt balances')],
    ['goals','flag',l('Siapkan tujuan','Build savings'),l('Dana darurat dan pengeluaran besar','Emergency fund & future expenses')],
    ['zakat','gift',l('Tunaikan & berbagi','Zakat & giving'),l('Nisab, haul dan fitrah','Nisab, haul & fitrah')]
  ];
  const body = `<section class="journey-card" aria-label="${l('Rencana keuangan keluarga','Household money journey')}">
    <div class="journey-head"><div><small>${l('SATU RENCANA KELUARGA','ONE HOUSEHOLD PLAN')}</small><h2>${l('Dari gaji ke tujuan','From payday to purpose')}</h2></div><a href="#advisor" class="journey-advisor">${ic('spark')}<span>${l('Tanya AI','Ask AI')}</span></a></div>
    <p>${l('Bukan lima tugas terpisah. Rencanakan pengeluaran, utang, tabungan dan zakat dengan satu anggaran keluarga.','Not five separate jobs. Plan bills, debt, savings and giving within one household budget.')}</p>
    <ol class="journey-steps">${steps.map(([route,icon,title,desc],i)=>`<li>${active===route?`<span class="journey-step is-current" aria-current="step"><span class="journey-icon">${ic(icon)}</span><span><small>${l('Langkah','Step')} ${i+1}</small><b>${title}</b><span>${desc}</span></span></span>`:`<a class="journey-step" href="#${route}"><span class="journey-icon">${ic(icon)}</span><span><small>${l('Langkah','Step')} ${i+1}</small><b>${title}</b><span>${desc}</span></span><span class="journey-arrow">${ic('right')}</span></a>`}</li>`).join('')}</ol>
    <p class="journey-note">${ic('lock')} ${l('Tiap langkah membuka menu terkait sesuai hak akses. Tidak ada transaksi otomatis dari panduan ini.','Each step opens the relevant menu with existing access rights. This guide creates no automatic transactions.')}</p>
  </section>`;
  return compact ? `<details class="journey-disclosure"><summary><span class="journey-icon">${ic("wallet")}</span><span><b>${l("Dari gaji ke tujuan","From payday to purpose")}</b><small>${l("Lihat 5 langkah rencana keluarga","See the 5 household planning steps")}</small></span><span class="journey-arrow">${ic("chev")}</span></summary>${body}</details>` : body;
}
