// Newest first. The first entry sets the version displayed by the installed app.
export const releases = [
  {
    version: '6.12.14',
    id: {
      features: [
        'Anggaran menampilkan dana rencana, jumlah dialokasikan dan dana belum dialokasikan secara terpisah.',
        'Komposisi tiga kategori berada di atas tab anggaran, dapat dibuka-tutup tanpa mengubah penyaring.',
        'Editor anggaran menampilkan subtotal tiap kelompok secara langsung; desktop berkolom, mobile dapat dibuka per kelompok.'
      ],
      fixes: [
        'Label bawaan ID/EN diselaraskan di seluruh menu yang diuji; nama pos dan data pribadi tetap dipertahankan.',
        'Input anggaran mendukung pemisah ribuan ID/EN. PWA menggunakan cache versi baru; akses Premium dan integrasi produksi tetap.'
      ]
    },
    en: {
      features: [
        'Budgets show planned funds, allocated amounts and unallocated funds separately.',
        'The three-category breakdown appears above budget tabs, with independent expand and collapse.',
        'Live subtotals by group in the budget editor; desktop columns and collapsible mobile groups.'
      ],
      fixes: [
        'Built-in ID/EN labels aligned across tested menus; user-defined names and personal records are preserved.',
        'Budget inputs support ID/EN thousands separators. Updated PWA cache version; Premium access and production integrations are unchanged.'
      ]
    }
  },
  {
    version: '6.12.13',
    id: {
      features: [
        'Dompet harian terpisah, pilihan 106 bank/brand perbankan dan 11 e-wallet, 38 logo resmi transparan; opsi lain dapat diisi manual.',
        'Anggaran desktop berkolom dengan drill-down independen, editor per kategori, dan pratinjau kurs referensi valas tanpa mengubah saldo IDR.',
        'Tampilan mobile lebih ringkas, Laporan dengan temuan utama, Ringkasan aktivitas periode, serta agenda dan perawatan keluarga berbasis daftar.',
        'Zakat & Kebaikan lebih terarah, AI Ragad menampilkan konteks periode dan biaya koin, serta impor menampilkan tahapan pilih, tinjau, simpan.'
      ],
      fixes: ['Draf anggaran tetap terjaga saat ukuran layar berubah. PWA offline dan ID/EN; pembayaran, Telegram publik, sinkronisasi keluarga dan Android auto-capture tetap belum aktif.']
    },
    en: {
      features: [
        'Dedicated daily wallets, 106 bank/banking-brand options and 11 e-wallets, 38 official transparent logos; other providers can be entered manually.',
        'Desktop budget columns with independent drill-down, category editing and reference FX estimates without changing IDR balances.',
        'More compact mobile layouts, key report findings, period activity overview, and list-first family agenda and maintenance.',
        'Clearer zakat and giving navigation, period context and coin cost in Ragad AI, and choose/review/save import steps.'
      ],
      fixes: ['Budget drafts survive viewport changes. Offline PWA and bilingual UI; payments, public Telegram, family sync and Android auto-capture remain inactive.']
    }
  },
  {
    version: '6.12.12',
    id: {
      features: [
        'Beranda, Aset, Anggaran, Transaksi, Ringkasan dan Laporan mengutamakan angka, grafik dan tindakan yang relevan.',
        'Kotak Masuk ringkas, Bagikan ke Ragad untuk bukti transaksi melalui PWA, serta Cek Hari Ini tanpa mencatat otomatis.',
        'Tambah dompet dengan pencarian 12 bank dan 5 e-wallet, logo transparan dan nama bebas; dropdown memakai ikon daftar.',
        'Kesehatan keuangan berada di Ringkasan dan alokasi tiga kategori di Anggaran. Edit anggaran lebih mudah di web dan mobile.'
      ],
      fixes: ['PWA offline dan tampilan ID/EN terang/gelap; hak akses, logika hitung dan pengaturan billing produksi tetap. Pembayaran, Telegram publik, sinkronisasi keluarga dan auto-capture Android belum aktif.']
    },
    en: {
      features: [
        'Home, Assets, Budgets, Transactions, Overview and Reports prioritize key figures, charts and relevant actions.',
        'Compact Inbox, Share to Ragad for transaction evidence via the PWA, and a daily check without automatic ledger entries.',
        'Add wallets using a searchable list of 12 banks and 5 e-wallets, transparent logos and custom names; list-style dropdown indicators.',
        'Financial health is in Overview and three-category allocation is in Budgets. Budget editing is simpler on web and mobile.'
      ],
      fixes: ['Offline PWA, bilingual light and dark modes; existing access rights, calculations and production billing remain unchanged. Payments, public Telegram, family sync and Android auto-capture remain inactive.']
    }
  },
  {
    version: '6.12.11',
    id: {
      features: [
        'Video pengenalan Ragad dengan narasi, musik dan caption ID/EN; diputar hanya saat diminta.',
        'Beranda menjadi pusat keputusan harian: jatah aman, tagihan mendatang, progres anggaran dan review berdasarkan transaksi tercatat.',
        'Catat Cepat mendukung beberapa transaksi; Kotak Masuk dan impor mutasi lokal menampilkan draf untuk ditinjau sebelum disimpan.',
        'Navigasi mobile, tampilan masuk, grafik, rencana keluarga dan informasi zakat lebih konsisten; ekspor backup dapat dienkripsi dengan kata sandi.'
      ],
      fixes: ['Demo menggunakan data contoh; pembelian, Telegram publik dan sinkronisasi keluarga tetap belum aktif. Tidak ada perubahan hak akses produksi.']
    },
    en: {
      features: [
        'Ragad product film with bilingual narration, music and captions; plays only on request.',
        'Home becomes a daily decision hub: safe spending, upcoming bills, budget progress and reviews based on recorded transactions.',
        'Quick Entry supports multiple transactions; the Inbox and local statement imports show drafts for review before saving.',
        'More consistent mobile navigation, sign-in, charts, family planning and zakat information; optional password-encrypted backup export.'
      ],
      fixes: ['Demo uses sample data; purchases, public Telegram and family sync remain inactive. No changes to production access rights.']
    }
  },
  {
    version: '6.12.10',
    id: { fixes: ['Verifikasi keamanan login menyesuaikan ukuran layar kecil; tata letak asli tetap dipertahankan.', 'Pengujian ukuran layar menunggu layout stabil pada berbagai OS.'] },
    en: { fixes: ['Sign-in security verification adjusts to smaller screens while retaining the existing design.', 'Responsive tests wait for layout stability across operating systems.'] }
  },
  {
    version: '6.12.9',
    id: {
      features: [
        'Landing page dengan spacing konsisten, simulasi gaji dan motion graphic yang dapat diputar ulang.',
        'Navigasi desktop dan seluler dengan floating dock, transisi, respons sentuhan dan pencarian; tampilan masuk tetap seperti sebelumnya.',
        'Catat Cepat menampilkan pratinjau draf; Beranda memperjelas patokan akhir bulan/gajian, dasar hitungan dan tagihan yang belum tercatat.',
        'Showcase Premium menekankan Zakat & Kebaikan dan AI berbasis koin dengan rincian rencana harga. Telegram dipisahkan ke Segera hadir.'
      ],
      fixes: ['Demo menampilkan antarmuka asli dengan data contoh, label paket, dan aksi berbayar yang terkunci. Pembelian, Telegram publik dan sinkronisasi pasangan masih belum diaktifkan.']
    },
    en: {
      features: [
        'Landing page with consistent spacing, a salary simulator and replayable allocation motion graphic.',
        'Desktop and mobile navigation with a floating dock, transitions, touch feedback and search; familiar sign-in retained.',
        'Quick entry previews a draft; Home clarifies month-end/payday spending estimates, their calculation basis and unrecorded bills.',
        'Premium showcase emphasizes zakat and giving and coin-based AI with planned prices. Telegram is listed separately as coming soon.'
      ],
      fixes: ['Demo uses the actual interface with sample data, plan labels and locked paid actions. Purchases, public Telegram and partner sync remain disabled.']
    }
  },
  {
    version: '6.12.8',
    id: {
      fixes: [
        'Sinkronisasi cloud lebih hemat: satu listener untuk data awal dan perubahan berikutnya.',
        'Data lokal tetap tersedia saat koneksi atau kuota cloud bermasalah; snapshot cache tidak menggantikan riwayat transaksi.',
        'AI Ragad memiliki penjaga estimasi kuota harian sebelum permintaan diproses.'
      ]
    },
    en: {
      fixes: [
        'More efficient cloud sync: a single listener for the initial data and subsequent changes.',
        'Local data remains available if connectivity or cloud quota fails; cached snapshots never replace the ledger.',
        'Ragad AI checks an estimated daily quota budget before processing a request.'
      ]
    }
  },
  {
    version: '6.12.7',
    id: {
      features: ['Menu Integrasi Telegram tersedia dari sidebar, menu ponsel dan Transaksi.'],
      fixes: ['Pairing bot, draf dan pencatatan transaksi dummy telah diverifikasi di staging terpisah. Integrasi Telegram publik masih belum aktif.']
    },
    en: {
      features: ['Telegram integration has a dedicated sidebar, mobile menu and Transactions shortcut.'],
      fixes: ['Bot pairing, drafts and synthetic transaction recording were verified in separate staging. Public Telegram integration is not active yet.']
    }
  },
  {
    version: '6.12.6',
    id: {
      features: [
        'Coba simulasi gaji keluarga langsung di halaman produk tanpa daftar atau menyimpan data.',
        'Beranda memperkirakan jatah aman belanja harian berdasarkan saldo, anggaran, kewajiban, dan siklus gajian yang tercatat.'
      ],
      fixes: [
        'Dompet bersama pasangan terpisah dari catatan pribadi, dalam persiapan pengujian akses. Sinkronisasi pasangan belum diaktifkan.',
        'Integrasi Telegram disiapkan untuk meninjau dan menyimpan draf transaksi; bot belum tersedia untuk umum.'
      ]
    },
    en: {
      features: [
        'Try a family salary simulation on the product page without signing up or saving data.',
        'Home estimates daily safe spending from recorded funds, budget, commitments and the payday cycle.'
      ],
      fixes: [
        'Separate shared wallet access is in security testing. Partner sync is not active yet.',
        'Telegram integration is prepared for reviewing and saving transaction drafts; the bot is not publicly available yet.'
      ]
    }
  },
  {
    version: '6.12.5',
    id: {
      features: [
        'Catat cepat di Beranda dan Transaksi: ketik belanja 50rb atau + gaji 5jt, lalu periksa dan simpan transaksi.',
        'Review keuangan mingguan: bandingkan dua periode tujuh hari berdasarkan catatan dan lihat langkah berikutnya untuk anggaran, cicilan dan tabungan.'
      ],
      fixes: [
        'Tombol menu desktop tetap berada di pojok kiri atas, tepat di samping sidebar.',
        'Kesiapan pengujian pembayaran Basic dan Premium di sandbox; pembayaran asli masih belum dibuka.'
      ]
    },
    en: {
      features: [
        'Quick entry on Home and Transactions: type groceries 50k or + salary 5 million, then review and save.',
        'Weekly financial review: compare two seven-day windows of recorded activity and see next steps for budgets, repayments and savings.'
      ],
      fixes: [
        'Desktop menu toggle stays at the top-left edge next to the sidebar.',
        'Basic and Premium sandbox payment testing readiness; real purchases remain closed.'
      ]
    }
  },
  {
    version: '6.12.4',
    id: {
      fixes: [
        'Sidebar web lebih ringkas dengan ikon, tombol menu, dan pilihan ukuran yang tersimpan. Navigasi ponsel tetap sama.',
        'Riwayat pembaruan menampilkan lima versi terbaru saja.'
      ]
    },
    en: {
      fixes: [
        'Compact desktop icon sidebar, accessible menu toggle and remembered width. Mobile navigation is unchanged.',
        'Update history shows the five latest releases.'
      ]
    }
  },
  {
    version: '6.12.3',
    id: {
      features: [
        'Rencana Gajian Keluarga: gunakan pendapatan tercatat, sisihkan anggaran cicilan, dan atur kebutuhan, tabungan serta berbagi.',
        'Ringkasan anggaran tersimpan yang dapat disalin untuk diskusi bersama pasangan.',
        'Pantau sisa utang tercatat, target pembayaran bulanan, dan perkiraan waktu lunas.'
      ],
      fixes: [
        'Tampilan kolom input AI Ragad dan Anggaran selaras dengan Transaksi.',
        'Dana berbagi dilindungi dari patokan belanja harian dan saran alokasi tabungan.'
      ]
    },
    en: {
      features: [
        'Family Payday Plan: use recorded income, reserve debt repayments, and allocate spending, savings and giving.',
        'Copy a saved budget summary for a discussion with your partner.',
        'Track recorded debt, monthly repayment targets and an estimated payoff time.'
      ],
      fixes: [
        'Ragad AI and Budget fields match transaction input styling.',
        'Giving funds are excluded from daily spending guidance and savings allocation suggestions.'
      ]
    }
  },
  {
    version: '6.12.2',
    id: {
      features: [
        'Anggaran baru: dana tersedia dan sisa alokasi tetap terlihat, template cepat, salin anggaran, dan simpan langsung.',
        'Arahan setelah menyimpan anggaran dan estimasi patokan belanja hingga akhir bulan.',
        'Ragad AI dengan ruang obrolan satu kolom, pilihan bantuan, dan arsip.'
      ],
      fixes: [
        'Pilihan paket langsung menuju daftar minat yang sesuai; informasi Gratis, Basic dan Premium konsisten.',
        'Daftar tunggu menampilkan konfirmasi yang jelas. Pembelian belum dibuka.'
      ]
    },
    en: {
      features: [
        'New budget planner: visible remaining funds, quick templates, budget copying and quick save.',
        'Next steps after saving and an estimated daily spending guide through month-end.',
        'Ragad AI with a single-column chat workspace, quick prompts and an archive.'
      ],
      fixes: [
        'Plan choices link to the matching waitlist; Free, Basic and Premium benefits are consistent.',
        'Clear waitlist confirmation. Purchases are not open yet.'
      ]
    }
  },
  {
    version: '6.12.1',
    id: {
      features: [
        'Halaman AI Advisor dua kolom baru dengan riwayat chat tersimpan lokal, tombol Chat Baru, Pro tip, dan chip pertanyaan cepat.',
        'Modal Tambah Koin AI (Bibit, Tumbuh, Mekar, Panen) yang bisa dibuka dari pill saldo koin.',
        'Percakapan multi-turn di server AI agar jawaban mengikuti konteks obrolan sebelumnya.'
      ],
      fixes: [
        'Tampilan responsif mobile untuk daftar riwayat chat AI Advisor.'
      ]
    },
    en: {
      features: [
        'New two-column AI Advisor workspace with local chat history, New Chat, Pro tip card, and quick prompts.',
        'Add AI Coins modal (Bibit, Tumbuh, Mekar, Panen) accessible from the live coin badge.',
        'Multi-turn server context so AI replies follow earlier messages in the thread.'
      ],
      fixes: [
        'Responsive mobile layout for AI Advisor chat threads.'
      ]
    }
  },
  {
    version: '6.12.0',
    id: {
      features: [
        'Asisten AI Ragad bawaan tanpa perlu kode API — akun Google baru mendapat 5 koin gratis.',
        'Siklus gajian kustom (tanggal 25 sampai akhir bulan) dan status pace Hemat / Pas / Agak cepat di Beranda.',
        'Simulasi "Kalau belanja sekarang?" dan anggaran pertama kini punya chip nominal cepat dan format ribuan otomatis.'
      ],
      fixes: [
        'Pemindaian struk berjalan privat langsung di perangkat tanpa input kode API.',
        'Ikon Ringkasan dan Agenda dibedakan, plus dukungan penuh Bahasa Inggris pada daftar tunggu promo.'
      ]
    },
    en: {
      features: [
        'Built-in Ragad AI Assistant with no API keys required — new Google accounts get 5 free coins.',
        'Custom payday cycle (day 25 to month end) and Saving / On pace / Spending fast badge on Home.',
        'Quick amount chips and automatic thousands formatting for purchase previews and starter budgets.'
      ],
      fixes: [
        'Receipt scanning runs privately on-device with no API key settings.',
        'Distinct icons for Summary and Planner, plus English translations for the launch waitlist.'
      ]
    }
  },
  {
    version: '6.11.1',
    id: {
      features: [
        'Tampilan masuk baru dengan login Google tanpa nama domain teknis, tautan masuk email, dan verifikasi keamanan Cloudflare Turnstile.',
        'Daftar tunggu promo peluncuran di halaman paket dan halaman Syarat & Ketentuan resmi.',
        'Kesiapan pemisahan hak akses Basic vs Premium dan status refund untuk peluncuran pembayaran.'
      ],
      fixes: [
        'Pesan galat masuk lebih jelas tanpa menampilkan teks teknis penyedia.'
      ]
    },
    en: {
      features: [
        'Redesigned sign-in card with first-party Google login domain, email sign-in links, and Cloudflare Turnstile verification.',
        'Launch pricing waitlist on the plans page and official Terms of Service page.',
        'Prepared Basic vs Premium entitlement separation and refund status handling ahead of checkout launch.'
      ],
      fixes: [
        'Clearer sign-in error messages without exposing internal provider wording.'
      ]
    }
  },
  {
    version: '6.11.0',
    id: {
      features: ['Tanya Ragad di halaman produk dan hubungi CS melalui email.', 'Buat anggaran pertama di Beranda dan unduh pengingat mingguan.', 'Simulasikan belanja dari Beranda dan lanjutkan ke formulir dengan nominal serta pos terisi.'],
      fixes: ['Beranda dan Anggaran memakai patokan harian yang sama.']
    },
    en: {
      features: ['Ask Ragad on the product page and reach support by email.', 'Set your first budget from Home and download weekly reminders.', 'Preview a purchase on Home and review a prefilled expense.'],
      fixes: ['Home and Budgets share the same daily calculation.']
    }
  },
  {
    version: '6.10.0',
    id: {
      features: [
        'Lihat patokan belanja hari ini, tabungan, dan pemberian di Beranda.',
        'Ikuti perjalanan nisab dan haul, lalu atur pengingat tahunan.',
        'Buka Laporan → Kebaikan untuk melihat riwayat per jenis dan mengunduh kartu tanpa data pribadi.',
        'Coba simulasi anggaran di halaman awal dan buka menu profil dari sidebar.'
      ],
      fixes: ['Penjelasan harga emas, utang dan estimasi haul lebih mudah ditemukan.']
    },
    en: {
      features: [
        'Check your daily allowance, savings and giving from Home.',
        'Follow nisab and haul milestones and set an annual reminder.',
        'Open Reports → Giving to see your breakdown and download a reminder without personal data.',
        'Try the landing page budget simulator and sidebar profile menu.'
      ],
      fixes: ['Clarified the assumptions behind gold prices, debt and the estimated haul.']
    }
  },
  {
    version: '6.9.0',
    id: {
      features: [
        'Pilih warna Burgundy atau Hijau dan font sistem di Pengaturan → Tampilan.',
        'Buka Perlu dicek atau Belum diatur di Anggaran. Kategori di desktop kini tersusun ke bawah.',
        'Ketuk pemasukan atau pengeluaran di Laporan untuk melihat rincian transaksi.',
        'Mulai dari demo, bagikan tautannya, atau langsung catat transaksi pertama.'
      ],
      fixes: ['Tombol Masuk membuka kembali pilihan akun bagi pengguna lokal.', 'Saat sembunyikan otomatis aktif, tampilan ikut tertutup ketika aplikasi masuk latar belakang.']
    },
    en: {
      features: [
        'Choose Burgundy or Green and your system font in appearance settings.',
        'Review budget alerts and unplanned spending in a single column on desktop.',
        'Select income or expenses in Reports to see the underlying transactions.',
        'Share the demo or start recording your own transactions.'
      ],
      fixes: ['Sign in works after using local mode.', 'Auto-hide covers the screen when the app moves to the background.']
    }
  },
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
