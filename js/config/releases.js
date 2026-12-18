// Newest first. The first entry sets the version displayed by the installed app.
export const releases = [
  {
    version: '6.6.0',
    id: {
      features: [
        'Otomasi Premium mencatat tagihan rutin saat Ragad aktif atau dibuka kembali.',
        'Di web, tempel transaksi dari Excel atau CSV dan periksa total sebelum menyimpan.',
        'Beranda menampilkan sisa anggaran dan tiga transaksi terakhir.',
        'Baca kembali ringkasan ini di Pengaturan → Aplikasi → Riwayat pembaruan.'
      ],
      fixes: [
        'Menekan Simpan dua kali atau menjalankan jadwal yang sama bersamaan kini hanya mencatat satu transaksi.',
        'Transaksi dan anggaran lama tetap tersimpan jika penulisan cadangan gagal saat pemulihan.',
        'Ekspor keluarga mengecualikan transaksi pribadi. Data lokal tetap muncul saat offline.'
      ]
    },
    en: {
      features: [
        'Premium Automation records recurring bills while Ragad is active or when you reopen it.',
        'On the web, paste transactions from Excel or CSV, review the total and save them together.',
        'Home shows your remaining budget and three latest transactions.',
        'Revisit release notes in Settings → App → Update history.'
      ],
      fixes: [
        'Double taps on Save and simultaneous schedule checks now create only one entry.',
        'If writing a restored backup fails, your previous local transactions and budgets are preserved.',
        'Family exports exclude private transactions. Local records also load if the sync service is unavailable.'
      ]
    }
  },
  {
    version: '6.5.3',
    id: { features: ['Ringkasan anggaran menampilkan sisa atau kelebihan alokasi. Pilihan kategori pada input massal dikelompokkan dengan ikon.'] },
    en: { features: ['Budget summaries show remaining or excess allocations. Bulk entry groups category options with icons.'] }
  },
  {
    version: '6.5.2',
    id: { fixes: ['Login Google di GitHub Pages menggunakan jendela pop-up untuk mengatasi kendala penyimpanan lintas domain.'] },
    en: { fixes: ['Google sign-in on GitHub Pages uses a pop-up to work around cross-domain storage restrictions.'] }
  },
  {
    version: '6.5.1',
    id: { fixes: ['Tampilan input massal di ponsel dirapikan dan pemulihan sesi login diperbaiki.'] },
    en: { fixes: ['Improved the mobile bulk entry layout and restored sign-in sessions more reliably.'] }
  },
  {
    version: '6.5.0',
    id: { features: ['Ruang keluarga mendukung undangan lewat email Google serta transaksi dan dompet pribadi.'] },
    en: { features: ['Family workspaces support Google email invitations, private transactions and private wallets.'] }
  }
];

export const VERSION = releases[0].version;
