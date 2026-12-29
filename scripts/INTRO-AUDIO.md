# Ragad intro audio edition (2026-12-29)

The two MP4s at assets/ragad-intro-{id,en}.mp4 preserve the H.264 visual track of commit e6c132a unchanged. Both run for approximately 44 seconds, 1280x720; AAC stereo narration and an entirely original synthesized underscore were added. No Tumra audio or music was used. The scripts capture-motion-screens.cjs and render-motion-intro.cjs regenerate the silent visuals; this audio edition is mixed separately before deployment.

| Scene | Time (seconds) | Indonesia | English |
| --- | --- | --- | --- |
| Intro | 0.25–4.25 | Atur gaji, jaga tujuan keluarga, bersama Ragad. | Plan your payday. Make room for family goals, with Ragad. |
| Capture | 4.75–12.25 | Tulis belanja dalam satu kalimat. Periksa kategori dan dompet, lalu simpan. | Record several purchases in one sentence. Review each category and wallet before saving. |
| Daily | 12.75–19.25 | Lihat patokan belanja harian dari catatanmu, sampai gajian. | See a daily spending guide based on your records, until payday. |
| Plan | 19.75–26.25 | Rencanakan tagihan, cicilan, dan tabungan. Fokus pada yang perlu ditinjau. | Plan bills, debts, and savings. Focus on what needs your attention. |
| Zakat | 26.75–33.25 | Siapkan zakat keluarga dengan acuan nisab, haul, dan fitrah. | Prepare family zakat with nisab, haul, and fitrah guidance. |
| Privacy | 33.75–39.25 | Lindungi file cadangan dengan frasa sandi yang kamu pilih. | Protect your backup file with your own passphrase. |
| Close | 39.75–43.65 | Coba demo gratis di Ragad titik I D. | Try the free demo at Ragad dot I D. |

Synthetic narration voices: Indonesian GadisNeural and English JennyNeural. The score is a newly composed procedural electric-key/pad/bass/percussion bed; music is attenuated by 7 dB under speech. FFmpeg mux used stream copy of the source video; the video-packet SHA256 matched each silent source. Integrated loudness measured −16 LUFS in both versions, true peaks −3.9 dBFS (ID) and −2.2 dBFS (EN). WebVTT captions match speech segments and are opt-in via native controls.

Landing has no autoplay or eager MP4 downloads, and switching locale resets media. No speech service runs in the app (render-time only); no Firebase, Worker, billing, or additional external app API requests. No MP4 is cached by the PWA. User controls sound. Only poster is precached. Actual device/listening review remains recommended.
