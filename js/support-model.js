// Local nearest-neighbour intent classification. Only curated answers reach the UI.
import { catalog } from './config/catalog.js';
const price = tier => 'Rp'+catalog[tier].launch.toLocaleString('id-ID');
const topics = [
  ['intro','halo|hai|hello|hi|apa itu ragad|fungsi ragad|what is ragad',
    'Ragad membantu mencatat transaksi, mengatur anggaran dan memantau zakat keluarga. Tanyakan cara mulai, membuat anggaran atau mencadangkan data.',
    'Ragad helps track transactions, budgets and family zakat. Ask about getting started, setting a budget or backing up records.'],
  ['gold','harga emas|emas hari ini|gold price|gold rate',
    'Saya tidak punya harga emas langsung. Periksa sumber dan tanggal harga di Zakat & Kebaikan sebelum memakai estimasinya.',
    'I do not have live gold prices. Check the price source and date in Zakat & Giving before using estimates.', './index.html#zakat','Periksa sumber','Check source'],
  ['compare','beda basic dan premium|bedanya basic dan premium|bandingkan paket|perbedaan paket|compare plans|basic vs premium',
    'Gratis mencakup transaksi, anggaran dan kalender transaksi. Basic direncanakan menambah laporan dan target tabungan. Premium juga mencakup agenda, fitrah dan otomasi. Pembelian belum dibuka.',
    'Free includes transactions, budgets and the transaction calendar. Basic is planned to add reports and savings goals. Premium also includes the planner, fitrah and automation. Sales are closed.', '#paket','Lihat paket','View plans'],
  ['trouble','aplikasi tidak bisa dibuka|layar kosong|gagal memuat|halaman blank|app not loading|blank screen|app wont open',
    'Cek koneksi dan coba muat ulang halaman. Jangan hapus data situs karena catatan lokal bisa hilang. Jika tetap bermasalah, kirim nama browser, perangkat dan langkah terakhir ke CS.',
    'Check your connection and reload. Do not clear site data because local records may be lost. If the issue persists, email support with your browser, device and last step.'],
  ['start','mulai gratis|cara pakai ragad|daftar akun|tanpa login|coba demo|how to start|try demo|sign up|without account',
    'Pilih Mulai gratis lalu Mulai di perangkat ini. Untuk mencoba dengan data contoh, buka demo terpisah. Catatan demo tidak berpindah ke akunmu.',
    'Choose Start free, then start on this device. Demo records are separate and will not move to your account.', './index.html?demo=1','Coba demo','Try demo'],
  ['budget','buat anggaran|atur budget|jatah belanja harian|sisa anggaran|patokan hari ini|simulasi belanja|daily budget|daily allowance|spending limit|set budget',
    'Di Beranda, tampilkan nominal dan pilih pos pertama. Masukkan alokasi bulan ini lalu simpan. Patokan harian membagi sisa anggaran dengan sisa hari termasuk hari ini. Coba simulasi sebelum mencatat.',
    'On Home, reveal amounts, choose a budget item, enter the monthly allocation and save. The daily guide divides the remaining budget by days left including today. Preview a purchase before recording it.', './index.html#home','Buka Beranda','Open Home'],
  ['record','catat transaksi|tambah pengeluaran|catat belanja|input pemasukan|ubah transaksi|edit transaksi|add transaction|record expense|edit transaction|add income',
    'Di Beranda, pilih Pengeluaran atau Pemasukan. Periksa nominal, tanggal, kategori dan dompet, lalu simpan. Untuk koreksi, buka catatan di Transaksi.',
    'Choose Expense or Income on Home. Check amount, date, category and wallet, then save. Open a record in Transactions to correct it.', './index.html#tx','Lihat transaksi','View transactions'],
  ['login','gagal login|tidak bisa masuk|masuk google|login google|popup diblokir|login error|cannot log in|sign in with google|google login|blocked popup',
    'Buka Ragad di browser utama, izinkan pop-up untuk ragad.id dan pilih Lanjut dengan Google. Periksa akun yang dipilih. Jika gagal lagi, kirim jenis perangkat dan pesan galat yang sudah disamarkan ke CS.',
    'Open Ragad in your main browser, allow pop-ups for ragad.id and continue with Google. Check the account. If it fails again, email support with your device type and a redacted error message.', './index.html?start=login','Masuk','Sign in'],
  ['missing','data hilang|saldo hilang|catatan hilang|mengembalikan data|transaksi hilang|data tidak muncul|data tidak sinkron|ganti hp|pindah perangkat|sinkronisasi|missing records|lost data|sync issue|new phone',
    'Jangan hapus data browser atau langsung memulihkan cadangan. Periksa perangkat, profil browser, akun Google dan status sinkronisasi. Jika catatan masih ada di perangkat lama, ekspor JSON dahulu. Hubungi CS bila belum ditemukan.',
    'Do not clear browser data or restore over your records. Check the device, browser profile, Google account and sync status. Export JSON first if the old device still has records. Contact support if needed.'],
  ['backup','backup|membackup catatan|cadangkan catatan|cadangan|ekspor data|impor data|restore json|unduh csv|pulihkan data|export records|import data|restore backup',
    'Buka Impor & Ekspor. Pilih JSON untuk cadangan lengkap atau CSV untuk transaksi. Simpan salinan sebelum memulihkan karena pemulihan bisa mengganti data tersinkron. Jangan kirim cadangan ke CS.',
    'Open Import & Export. Use JSON for a full backup or CSV for transactions. Back up before restoring because synced records can be replaced. Do not email backups.', './index.html#data','Impor & Ekspor','Import & Export'],
  ['price','harga|tanya tentang paket|berapa biaya|paket premium|harga basic|berlangganan|beli premium|paket gratis|cara bayar|biaya langganan|pricing|premium price|plans|how much|subscribe|buy premium',
    `Gratis tersedia. Pembelian belum dibuka. Rencana harga perkenalan sekali bayar untuk 7 hari pertama adalah Basic ${price('basic')} dan Premium ${price('premium')}. Jangan transfer uang ke siapa pun.`,
    `Free is available. Sales are closed. Planned one-time introductory prices for the first 7 days are Basic ${price('basic')} and Premium ${price('premium')}. Do not transfer money.`, '#paket','Bandingkan paket','Compare plans'],
  ['family','akun keluarga|undang pasangan|berbagi akun|sinkron keluarga|suami istri|family sharing|invite spouse|shared account',
    'Selama beta, kelola anggaran dalam satu akun. Sinkronisasi antaranggota keluarga belum tersedia. Jangan bagikan sandi atau kode masuk.',
    'Use one account to manage household budgets during beta. Sharing between family accounts is not available. Never share passwords or sign-in codes.'],
  ['install','install|instal aplikasi|pasang ragad|layar utama|android|iphone|tanpa internet|offline|install app|home screen',
    'Buka aplikasi di browser. Jika tersedia, pilih Pasang aplikasi atau Tambahkan ke layar utama dari menu browser. Buka saat online dahulu agar aplikasi dapat menyiapkan akses offline.',
    'Open the app in your browser. Choose Install app or Add to Home Screen if available. Open online first to prepare offline access.', './index.html','Buka aplikasi','Open app'],
  ['privacy','privasi|keamanan data|data aman|chat disimpan|privacy|data security|chat history',
    'Chat diproses di browser. Tutup panel untuk menghapus percakapan. Tanpa akun, catatan keuangan tersimpan di profil browser. Gunakan perangkat pribadi dan buat cadangan.',
    'Chat runs in the browser. Close the panel to clear the conversation. Without an account, records stay in the browser profile. Use a personal device and make backups.', './privasi.html','Privasi','Privacy'],
  ['zakat','zakat|nisab|haul|sedekah|fitrah|zakat tracker',
    'Zakat & Kebaikan direncanakan sebagai fitur Premium untuk pengguna baru. Coba estimasi gratis dengan data contoh di demo. Ragad tidak menerima atau menyalurkan dana. Untuk keputusan pribadi, konsultasikan dengan lembaga zakat resmi.',
    'Zakat & Giving is planned for Premium for new users. Try free estimates with sample data in the demo. Ragad does not collect or distribute funds. Ask an official zakat institution for individual guidance.', './index.html?demo=1#zakat','Zakat & Kebaikan','Zakat & Giving'],
  ['contact','hubungi cs|customer service|agen manusia|admin|email|hapus akun|refund|pengembalian dana|rekening|delete account|human support|contact support',
    'Tim CS dapat membantu lewat email di bawah. Sebutkan perangkat dan langkah yang bermasalah. Penghapusan akun atau pemeriksaan pembayaran tidak bisa dilakukan lewat chat.',
    'Use the email below to contact support. Include the device and steps that failed. Chat cannot delete accounts or verify payments.']
];

const normalize = text => text.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
  .split(' ').filter(w=>!['saya','aku','tolong','bagaimana','gimana','cara','bisa','ya','dong','mau','the','to','i','my','can','please','a','do'].includes(w)).join(' ');
function features(text) {
  const values = new Set();
  for (const word of normalize(text).split(' ').filter(Boolean)) {
    values.add('word:'+word);
    const padded = '^'+word+'$';
    for(let i=0;i+2<padded.length;i++) values.add(padded.slice(i,i+3));
  }
  return [...values];
}
const examples = topics.flatMap(([id,phrases])=>phrases.split('|').map(q=>({id,terms:features(q)})));
const weights = new Map();
for (const {terms} of examples) for (const term of terms) weights.set(term,(weights.get(term)||0)+1);
function vector(terms) {
  const v = new Map(terms.map(term=>[term,Math.log((examples.length+1)/(1+(weights.get(term)||0)))+1]));
  const length = Math.hypot(...v.values());
  for(const [term,value] of v) v.set(term,value/length);
  return v;
}
const index = examples.map(({id,terms})=>({id,v:vector(terms)}));
export function classify(text) {
  if (/\b(?:harga emas|gold price)\b/i.test(text)) return 'gold';
  if (/\b(?:cs|admin|komplain|keluhan|premium saya tidak aktif|manusia|human|refund|penipuan|scam|ditagih|terpotong|hapus akun|delete account|charged|dibajak)\b/i.test(text)) return 'contact';
  const query = vector(features(text.slice(0,320)));
  const scores = new Map();
  for (const {id,v} of index) {
    let score=0;
    for(const [term,value] of v) score += value*(query.get(term)||0);
    scores.set(id, Math.max(score,scores.get(id)||0));
  }
  const [best,next] = [...scores].sort((a,b)=>b[1]-a[1]);
  return best[1] >= .42 && best[1]-next[1] >= .055 ? best[0] : 'unknown';
}
export function answer(id,en) {
  const row = topics.find(r=>r[0]===id);
  if (!row) return {text:en ? 'I am not sure. Try a short question about Ragad or email support below.' : 'Saya belum yakin. Coba pertanyaan singkat tentang Ragad atau hubungi CS lewat email di bawah.'};
  return {text:row[en?3:2], href:row[4], label:row[en?6:5]};
}
