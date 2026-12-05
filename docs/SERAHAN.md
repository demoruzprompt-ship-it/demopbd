# Serahan: SAPS Sekolah

## 1. Apa yang diserahkan
- Pautan sistem (Cloudflare Worker) dan repo GitHub (kod, tiada build step).
- Google Sheet (pangkalan data) dan akaun servis Google.
- Manual admin (`docs/MANUAL-ADMIN.md`), data dummy (`dummy/`), keputusan ujian (`docs/KEPUTUSAN-UJIAN.md`), README setiap fasa.

## 2. Senarai semak serahan
- [ ] Sekurang-kurangnya 2 admin aktif dalam Pengguna.
- [ ] Akaun Cloudflare, GitHub dan Google Cloud didaftarkan atas emel sekolah atau pemilik yang dipersetujui (kepemilikan ditulis dalam quotation).
- [ ] Kunci akaun servis: simpan dalam Cloudflare Secrets sahaja. Jika pernah dikongsi dalam chat atau emel, padam kunci lama dan jana baharu (Google Cloud > Service Accounts > Keys), kemas kini `GOOGLE_SA_PRIVATE_KEY`.
- [ ] `SESSION_SECRET` rawak 40 aksara atau lebih, tersimpan sebagai Secret.
- [ ] Sheet hanya dikongsi dengan emel servis (Editor) dan admin. Guru tak perlu akses Sheet.
- [ ] Login dicuba dengan akaun guru sebenar (`moe-dl` jika digunakan). Belum disahkan.
- [ ] Setup Sistem dijalankan, Tetapan diisi (sekolah, subjek, kelas, skala, aturan).
- [ ] Data dummy dibuang atau Sheet baharu dipakai untuk data sebenar.
- [ ] Backup pertama dimuat turun dan disimpan.
- [ ] Persetujuan sekolah untuk data murid (No. KP, markah) diperoleh. Guru nampak KP bertopeng sahaja.

## 3. Cadangan sesi training (sekitar 2 jam)
1. (10 min) Gambaran: Sheet ialah pangkalan data, jangan edit terus.
2. (20 min) Tetapan, kelas, murid (paste).
3. (25 min) Peperiksaan dan import markah, ralat lazim, status Draf, Terbit, Kunci.
4. (25 min) Analisis dan intervensi, slip, laporan panitia, cetak A4.
5. (15 min) Pengguna, log, backup, export.
6. (15 min) Buka tahun baru (guna Sheet dummy dahulu).
7. (10 min) Latihan sendiri dengan `dummy/00-BACA-DAHULU.md`.

## 4. Rutin
- Selepas setiap peperiksaan dikunci: Backup sekarang, simpan fail.
- Sebelum akhir tahun: backup, semak kelas baharu di Tetapan, Buka Tahun Baru.
- Setiap suku tahun: semak Pengguna (nyahaktifkan guru yang berpindah), semak Log.

## 5. Had dan kos (perlu disahkan semasa penggunaan sebenar)
- Cloudflare Workers Free: had CPU dan permintaan harian; pelan berbayar sekitar US$5/bulan jika terlebih.
- Google Sheets API: ada kuota baca dan tulis setiap minit. Cache KV mengurangkan bacaan; pengguna serentak yang ramai belum diuji.
- Sheet 1,000 baris asal: sistem menambah baris secara automatik. Skala 1,000 murid x banyak tahun belum diuji dengan Sheets sebenar.

## 6. Andaian terbuka (belum disahkan sekolah)
| # | Perkara | Andaian sekarang | Kesan |
|---|---|---|---|
| 1 | Murid TH | Dikira gagal, mata maksimum untuk GP, tak masuk purata, dikira lemah untuk intervensi | LS/TLS, GP, kategori |
| 2 | Gagal BM = TLS | Subjek wajib lulus BM dan SJ (Tetapan > Aturan) | LS/TLS, ranking |
| 3 | Ranking MENENGAH_ATAS | LS dahulu, kemudian GP menaik, kemudian jumlah menurun, seri kongsi kedudukan (padan sample 51/51; berbeza sedikit daripada teks BSD) | Kedudukan |
| 4 | % lulus dan % A | Dikira ke atas semua gred subjek, bukan bilangan murid | KPI |
| 5 | GPS | Jumlah mata semua gred / bilangan gred | Analisis penuh |
| 6 | Hadir semua, Semua A, Minimum C, LSMP | Takrifan dalam README-FASA4 | Analisis lanjutan |
| 7 | Kategori intervensi | Mengikut ATURAN dalam Tetapan; TH dikira lemah | Senarai murid |
| 8 | Gagal BM/Sejarah | Kod subjek `BM` dan `SJ` tetap | Lanjutan |
| 9 | Tahap tamat data murid | Tempoh simpan ikut polisi sekolah | Privasi |

## 7. Tidak termasuk (add-on)
PBD, input markah oleh guru subjek, portal ibu bapa, banyak sekolah, restore automatik daripada backup, A4 landskap, paste senarai kelas baharu, perubahan format KPM yang perlukan kod baharu.

## 8. Maintenance
Bil revisi dan caj ditulis dalam quotation. Cadangan: 2 pusingan revisi dalam skop PRD.
