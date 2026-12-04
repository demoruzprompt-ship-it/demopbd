# Fasa 0: status dan cara test

## Yang dah siap (boleh diuji tanpa akaun Google)
- 0.3 Struktur repo, `wrangler.jsonc`, `.gitignore`, `.dev.vars.example`
- 0.4 `src/db.js` (token service account, batchGet, update, append, backoff 429/5xx)
- 0.5 S-02 (`public/index.html`) dan `setupSystem()` (`src/setup.js`, `src/schema.js`), idempotent
- Asas Fasa 1 yang diperlukan S-02: `src/auth.js` (ID token Google, sesi HMAC 8 jam), hanya ADMIN_EMAIL diterima
- `npm test`: 15 ujian lulus (mock Sheets: cipta tab, seed, run dua kali, sambung semula, header salah, retry 429, token palsu)

## Yang perlu awak buat (saya tak boleh, sebab perlukan akaun moe-dl dan akaun awak)
1. **0.1** Cipta service account + Sheet dummy (IPD seksyen 7 langkah 1-8). Dalam akaun moe-dl, share Sheet itu kepada email service account (Editor). Kemudian:
   ```bash
   node scripts/test-share.mjs ~/kunci-sa.json <SHEET_ID>
   ```
   Lulus = baca, tulis, padam tab ujian semua OK. Gagal 403 = moe-dl sekat share, rujuk TRD seksyen 12.
2. **0.2** Selepas deploy, buka `/test-signin.html` dan login dengan akaun moe-dl.
3. **0.3** Cipta KV `saps-cache`, letak ID dalam `wrangler.jsonc`; isi Variables dan Secrets (IPD langkah 12).
4. **0.5** Buka pautan, login, tekan "Run Setup Sistem". Semak 13 tab + seed dalam Sheet. Tekan sekali lagi: tiada apa berubah.

## Keputusan reka bentuk yang saya buat (spec tak tetapkan, sila sahkan)
- **ATURAN**: format `jenis_syarat`/`nilai` ialah reka bentuk saya (LEMAH_MIN=3, LEMAH_ANTARA=1-2, NISBAH_A_MIN=0.5, ...). Dua baris `kategori=KONFIG` simpan kumpulan gred lemah dan subjek wajib lulus (BM, SJ); enjin kategori Fasa 4 mesti langkau baris KONFIG.
- **SUBJEK tingkatan**: 13 subjek menengah atas diseed "4,5"; 5 subjek rendah "1,2,3". BM, BI, PAI, PJPK juga diajar T1-T3 tapi BSD tak cakap. Boleh ubah di S-12 (Fasa 2), atau saya ubah seed.
- **Tab `Sheet1`** lalai Google tak dipadam.
- Rate limit login hanya kasar dalam memori per isolate. Untuk had sebenar, guna Cloudflare Rate Limiting rule.
- Login post-setup (guru dan pengguna lain) belum ada; Fasa 1.
