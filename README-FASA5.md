# Fasa 5: Slip, Trend, Laporan Panitia

## Apa yang siap
- **S-06 Profil Murid** (Murid > klik nama > "Profil dan slip", atau `#/profil/M000001`): slip keputusan A4, trend purata merentas peperiksaan, jadual markah ikut subjek, kedudukan kelas dan tingkatan. Admin boleh tulis ulasan guru kelas (pilih dari bank ulasan atau taip, maks 300 aksara).
- **S-07 Panitia** (menu Panitia):
  - *Laporan subjek*: KPI, taburan gred, banding kelas, rumusan automatik (berasaskan peraturan, bukan AI). Klik pada rumusan untuk edit sebelum cetak. Edit kekal selagi tab browser dibuka, tak disimpan ke Sheet.
  - *Slip satu kelas*: pilih kelas, cetak semua slip, satu murid satu muka A4.
- **Sejarah (F-13)**: bila peperiksaan dikunci, sistem tulis `SEJARAH_{tahun}` dalam Sheet. Dikunci semula: baris diganti. Dibuka semula: baris dibuang. Kalau tab sejarah tiada, sistem kira semula dari markah.
- API baru: `GET /api/students/:id/history`, `PUT /api/exams/:id/comments`. `/data` kini bawa nama sekolah, bank ulasan dan ulasan murid.

## Cara test
1. Kunci satu peperiksaan (Urus > Peperiksaan). Semak tab `SEJARAH_2026` muncul dalam Sheet. Buka semula, baris hilang.
2. Murid > pilih seorang > Profil dan slip. Tulis ulasan, simpan, slip terus kemas kini.
3. Tekan Cetak Slip. Pilih A4, tanpa header/footer browser. Slip mesti muat satu muka.
4. Panitia > Laporan subjek > edit rumusan > Cetak laporan.
5. Panitia > Slip satu kelas > Cetak. Bilangan muka = bilangan murid.
6. Log masuk sebagai guru: tiada borang ulasan, No. KP bertopeng.

## Keputusan reka bentuk (sahkan)
- Slip hanya papar 4 digit akhir No. KP, termasuk untuk admin (TRD: slip tak papar KP penuh).
- Ulasan boleh diubah walaupun peperiksaan dikunci, sebab ia bukan markah. Boleh diketatkan kalau mahu.
- `SEJARAH_*` ikut lajur BSD sahaja (tiada GP). Trend guna purata dan kedudukan.
- Format slip saya bina ikut senarai medan PRD (subjek, markah, gred, jumlah, purata, GP, analisis gred, kedudukan, ulasan). Saya tiada fail slip sheet lama untuk dibanding rupa tepat.
- Laporan panitia A4 potret sahaja. A4 landskap untuk jadual penuh belum dibuat.
- Rumusan ialah ayat templat yang diisi angka. Kalau mahu nada ayat lain, bagi contoh.

## Ujian
- Cetak diuji dengan PDF Chrome: slip 1 muka A4, laporan 1 muka, 26 slip = 26 muka.
- Test automatik: kunci/buka/kunci semula tak gandakan baris sejarah, ulasan simpan/ganti/buang, guru tak boleh tulis ulasan, id jahat 404.

## Belum dibuat
Fasa 6: Buka Tahun Baru (naik tingkatan), export CSV dan backup, paparan log.
