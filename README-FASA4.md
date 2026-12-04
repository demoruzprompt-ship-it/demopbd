# Fasa 4: Analisis

## Apa yang siap
- **S-03 Sekolah**: KPI (bil murid, purata, GP, % lulus, % A, LS/TLS), taburan gred, banding tingkatan dan kelas, heatmap kelas x subjek.
- **S-04 Subjek**: pilih subjek, KPI subjek (calon, purata, % lulus, GPMP, tertinggi, terendah), pecahan gred, gred ikut kelas. Klik nombor dalam jadual untuk senarai murid gred itu.
- **S-05 Murid**: carian nama/No. KP, tapis kelas/jantina/kategori, isih, kedudukan kelas dan tingkatan, kategori intervensi (ikut ATURAN dalam Tetapan), klik nama untuk gred setiap subjek dan cadangan.
- **S-14 Lanjutan**: gagal BM sahaja / Sejarah sahaja / kedua-dua, ikut jantina, analisis penuh (daftar, hadir semua, semua A, minimum C, LSMP, LS, TLS, taburan bilangan A, GPS), ranking murid ikut subjek, graf subjek. Butang Cetak ada di semua skrin.
- `GET /api/exams/:id/data`: cache KV ikut versi data dan role. Guru nampak No. KP bertopeng (`********1234`), dikeluarkan di server, bukan di browser.
- Kiraan dalam `public/shared/analisis.js`, dikongsi browser dan Worker.

## Cara test
1. Pastikan ada peperiksaan berstatus Terbit atau Dikunci dengan markah (Fasa 3).
2. Buka Sekolah, Subjek, Murid, Lanjutan. Pemilih peperiksaan dan tingkatan ada di atas setiap skrin.
3. Banding angka dengan kiraan manual satu kelas, dan dengan tab analisis dalam sheet lama (lihat di bawah).
4. Log masuk sebagai guru: No. KP bertopeng, peperiksaan Draf tak kelihatan.
5. Ubah markah di S-09, tekan Muat Semula di skrin analisis.

## Definisi yang saya pilih (sahkan)
- **% lulus / % A**: dikira ke atas semua gred subjek (bukan bilangan murid). Kalau sheet lama kira peratus murid, bagitahu.
- **Lulus**: ikut medan `lulus` dalam skala. Dalam MENENGAH_ATAS asal, hanya G gagal.
- **Hadir semua**: tiada TH dalam subjek yang diambil. **Semua A**: semua subjek bergred A+/A/A-. **Minimum C**: semua subjek gred C atau lebih baik. **LSMP**: tiada gred gagal.
- **GPS**: jumlah mata semua gred / bilangan semua gred (BSD minta disahkan dengan cikgu).
- **Kategori intervensi**: TH dikira lemah. Subjek A dikira bermula huruf A, subjek C/D bermula C atau D.
- Gagal BM/Sejarah guna kod subjek `BM` dan `SJ` tetap.

## Keputusan ujian
- Sampel 51 murid: LS/TLS, kedudukan kelas dan tingkatan padan 100%.
- Beban (mock Sheets, 1,000 murid x 12 subjek): `/data` ~15 ms, kiraan dalam browser ~30 ms. Angka sebenar dengan Google Sheets belum diukur; kos utama ialah panggilan Sheets, dan hanya berlaku sekali setiap versi data kerana cache.
- Server hanya baca, tapis KP dan cache. Kiraan berat dibuat di browser, jadi risiko had CPU Worker Free rendah.

## Belum dibuat / tidak dapat disahkan
- **Banding dengan angka tab analisis sheet lama**: saya tiada akses kepada tab analisis itu (hanya data murid sampel). Kalau awak hantar tangkapan skrin atau eksport tab analisis, saya banding dan betulkan perbezaan.
- Ujian beban 5 tahun belum jalan terhadap Sheets sebenar.
- Fasa 5: profil murid, slip, trend, laporan panitia.
