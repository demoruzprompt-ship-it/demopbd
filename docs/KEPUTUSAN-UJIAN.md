# Keputusan Pelan Testing (IPD seksyen 6)

103 test automatik lulus (`npm test`, Node test runner). Setiap fasa juga dijalankan dalam Chromium sebenar (Playwright) terhadap Worker tulen dengan Google Sheets tiruan. Yang BELUM diuji ditulis jelas di bawah.

| Ujian (IPD) | Hasil | Bukti |
|---|---|---|
| Login setiap role | Lulus (sebahagian) | Admin dan guru diuji tanpa Google (token disahkan oleh test). Login Google sebenar dengan akaun admin diuji pemilik pada Fasa 0. **Belum disahkan**: login akaun `moe-dl` dan akaun guru sebenar. `test/auth.test.mjs`, `test/access.test.mjs` |
| Akses tanpa kebenaran | Lulus | Guru panggil API admin: 403 (pengguna, murid, peperiksaan, markah, ulasan, tahun baru, export, backup, log). `access`, `exams`, `fasa6` |
| Tanpa sesi | Lulus | Semua laluan API tanpa cookie: 401. `access.test.mjs` |
| Privasi | Lulus | Respons guru: No. KP bertopeng `********1234`, KP penuh tak muncul dalam JSON, dibuang di server. Slip hanya papar 4 digit akhir. `exams.test.mjs` (4.1) |
| Formula injection | Lulus | Nama `=HYPERLINK(...)` disimpan sebagai teks (RAW). CSV export menambah `'` pada sel bermula `= + - @`. `access`, `murid`, `fasa6` |
| Sempadan gred | Lulus | 82,81,66,65,50,49,35,34,20,19 = A,B,B,C,C,D,D,E,E,F, serta semua sempadan MENENGAH_ATAS. `kira.test.mjs` |
| Padanan sample | Lulus | 51 murid PASA T4: jumlah, purata, GP, LS/TLS, 663 gred, kedudukan kelas dan tingkatan padan 100%. `kira.test.mjs`, `analisis.test.mjs`. Padanan dengan **tab analisis** sheet lama belum dibuat (tab itu tak ada pada kami) |
| Import ganda | Lulus | Paste murid sama dua kali: KP berulang ditolak, tiada baris berganda. Paste markah sama: perlu pengesahan ganti, subjek lain kekal. `murid`, `exams` |
| Kunci | Lulus | Markah dan edit peperiksaan dikunci ditolak di server (403/409). `exams.test.mjs` |
| Tahun baharu | Lulus | 2026 ke 2027: rekod 2026 kekal, T5 Tamat, boleh diulang tanpa rekod berganda. `fasa6.test.mjs` |
| Beban | **Separa** | 1,000 murid x 12 subjek (mock Sheets): `/data` ~15 ms, kiraan browser ~30 ms. **Belum diukur terhadap Google Sheets sebenar** dan tidak 5 tahun penuh. Risiko had CPU Worker Free dianggar rendah sebab kiraan dibuat di browser, tetapi belum dibuktikan. |
| Mobile | Lulus (viewport 375px) | Tiada skrol mendatar pada Sekolah, Murid, Peperiksaan, Profil/Slip, Buka Tahun Baru, Log. **Belum diuji pada telefon sebenar.** |
| Cetak | Lulus (PDF Chrome) | Slip 1 muka A4, laporan 1 muka, 26 slip kelas = 26 muka, tiada teks terpotong. **Belum diuji dengan dialog cetak Chrome dan pencetak sebenar.** A4 landskap belum dibuat. |

## Pepijat ditemui dan dibetulkan semasa Fasa 7
- Import Markah memberi amaran "kelas berbeza" pada setiap baris kerana "4 IBNU AMIR" dibandingkan dengan "Ibnu Amir". Dibetulkan, ada test.
- Lajur Catatan (mesej ralat) berada di hujung kanan selepas semua subjek dan tak kelihatan tanpa skrol. Dialihkan ke sebelah Nama.
- Butang "Buang" pada setiap baris paste markah tak pernah dipaparkan (kurungan berlebih). Dibetulkan.
- Baris murid tingkatan salah menghasilkan satu ralat bagi setiap subjek. Diringkaskan kepada satu ralat.

## Yang belum diuji (jujur)
- Google Sheets sebenar di bawah beban: kuota API, pengguna serentak, masa respons.
- Had Cloudflare Workers Free (CPU 10 ms, 50 subrequest) dengan data sebenar. Backup besar, export dan kunci peperiksaan berpotensi menghampiri had; ukur selepas ada data sebenar.
- Pelayar selain Chromium (Safari, Firefox), telefon sebenar.
- Pemulihan daripada fail backup (tiada fungsi restore).
- Rate limit login hanya "best effort" per isolate; had sebenar perlu Cloudflare Rate Limiting rules.
