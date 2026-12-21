// Newest first. The first entry sets the version displayed by the installed app.
export const releases = [
  {
    version: '6.8.0',
    id: {
      features: ['Coba Ragad tanpa akun dengan data contoh Keluarga Aruna.', 'Buka Ringkasan untuk membandingkan dompet dan melihat kalender transaksi.', 'Pilih tanggal untuk melihat rincian atau mencatat transaksi.'],
      fixes: []
    },
    en: {
      features: ['Explore Ragad without an account using the Aruna family sample data.', 'Compare wallets and view the transaction calendar in Summary.', 'Select a day to view details or add a transaction.'],
      fixes: []
    }
  },
  {
    version: '6.7.1',
    id: { features: ['Tampilan Beranda dan navigasi kembali seperti versi 6.6.1.', 'Buka Zakat & Kebaikan langsung dari ringkasan saldo.'], fixes: ['Video 3D dan demo interaktif kembali ke halaman perkenalan.'] },
    en: { features: ['The 6.6.1 dashboard and navigation are back.', 'Open the haul tracker directly from Home.'], fixes: ['Restored the 3D video and interactive demo.'] }
  },
  {
    version: '6.7.0',
    id: { features:['Catat pemasukan dan pantau harta menuju nisab.', 'Atur tanggal Hijriah dan unduh pengingat haul.', 'Catat zakat, infak dan sedekah secara terpisah.'], fixes:['Ruang tamu terpisah setelah logout.'] },
    en: { features:['Track wealth, haul and giving from daily entries.'], fixes:['Separate guest storage after sign-out.'] }
  },
  {
    version: '6.6.1',
    id: {
      features: [
        'Video 3D di halaman perkenalan menampilkan empat fitur Ragad dalam 20 detik.',
        'Di Beranda, pilih Ringkasan, Dompet, Analisis, atau Kebiasaan tanpa kehilangan informasi saldo dan anggaran.',
        'Di Laporan, buka Kategori untuk membandingkan pengeluaran dan ketuk kategori untuk melihat transaksinya.',
        'Pratinjau Otomasi menampilkan contoh jadwal tagihan Premium.'
      ],
      fixes: [
        'Daftar kategori panjang di Laporan kini memakai kedua kolom di layar lebar.',
        'Ringkasan Anggaran tampil sebelum daftar pelampauan yang bisa dibuka sesuai kebutuhan.',
        'Pemilih bulan di Transaksi mendapat ruang sendiri di ponsel. Nominal dan nama panjang menyesuaikan lebar kartu.'
      ]
    },
    en: {
      features: [
        'Watch a 20-second 3D tour of four Ragad features on the landing page.',
        'Switch between Overview, Wallets, Analysis and Habits on Home while keeping your balance and budget in view.',
        'Open Categories in Reports to compare spending and tap a category to see its transactions.',
        'The Automation preview shows a sample Premium bill schedule.'
      ],
      fixes: [
        'Long report categories now use both columns on wide screens.',
        'Budgets shows the summary before the expandable list of overruns.',
        'The transaction month picker has its own row on phones. Amounts and long names adapt to the card width.'
      ]
    }
  },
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
