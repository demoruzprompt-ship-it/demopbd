# Fasa 8: Trend Tahunan, warna gred, keseluruhan tingkatan

- Menu Trend: perbandingan hingga 5 tahun, penapis tahun/tingkatan/kelas/subjek/jantina, carta garisan, lajur, bertindan, radar, heatmap dan jadual terperinci (`public/views/trend.js`, `public/views/carta.js`).
- Import Tahun Lalu: `POST /api/import-sejarah` (ADMIN), cipta peperiksaan, murid TAMAT, enrolmen dan markah dalam satu langkah (`imporSejarah` dalam `src/api/exams.js`, `public/views/sejarah.js`).
- Analisis Sekolah: taburan gred berwarna, jadual keseluruhan setiap tingkatan dengan L/P dan bar gred.
- Dummy: `dummy/06-sejarah-*.tsv`. Ujian: `test/sejarah.test.mjs`.
