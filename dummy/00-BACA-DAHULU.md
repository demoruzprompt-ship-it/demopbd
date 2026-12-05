# Data dummy untuk cuba sistem

Semua nama dan No. KP adalah rekaan. Kod tempat dalam No. KP ialah "99" yang tak wujud pada MyKad sebenar, jadi tiada kaitan dengan orang sebenar. 135 murid: Tingkatan 1 (20), 2 (20), 3 (24), 4 (51), 5 (20).

Gunakan Google Sheet salinan atau Sheet baharu untuk percubaan. Jangan campur dengan data sebenar sekolah.

## Cara paste
Buka fail `.tsv` dengan Notepad (atau tab dalam `dummy-semua.xlsx`), Ctrl+A, Ctrl+C, lalu paste ke kotak di sistem. Baris pertama (tajuk) mesti disertakan. Kalau guna Excel, copy sel termasuk baris tajuk.

## Langkah, ikut turutan
1. **S-12 Tetapan > Subjek**: pastikan BM, BI, PAI, PJPK, MAT, SEJ, SN, GEO, RBT ada Tingkatan 1, 2, 3 (BM, BI, PAI, PJPK juga 4 dan 5). Subjek ADD MATH, FZ, KIM, BIO, HIFZ, MAH, BA, SJ, MATH untuk Tingkatan 4, 5.
2. **S-12 Tetapan > Kelas**: tambah 7 kelas:

| Tingkatan | Nama | Kod | Guru kelas |
|---|---|---|---|
| 1 | Ibnu Amir | IA | Ustaz Rosli |
| 2 | Ibnu Amir | IA | Ustazah Salmah |
| 3 | Ibnu Amir | IA | Cikgu Faridah |
| 3 | Ibnu Kathir | IK | Ustaz Hasbullah |
| 4 | Ibnu Amir | IA | Cikgu Norliza |
| 4 | Ibnu Kathir | IK | Ustaz Zamri |
| 5 | Ibnu Amir | IA | Cikgu Azhar |

3. **S-10 Urus Murid > Paste murid**: paste `02-murid-semua.tsv` (135 murid, satu kali). Semua mesti sah.
4. **S-08 Peperiksaan > Tambah**:
   - `PASA T4`: Tingkatan 4, skala MENENGAH_ATAS, 13 subjek (BM, SJ, MATH, BI, PAI, ADD MATH, FZ, KIM, BIO, HIFZ, MAH, BA, PJPK), ranking GP.
   - `PAT T4`: sama seperti PASA T4 (untuk lihat trend).
   - `UASA`: Tingkatan 1, 2, 3, skala UASA, 9 subjek (BM, BI, PAI, PJPK, MAT, SEJ, SN, GEO, RBT), ranking purata.
5. **S-09 Import Markah**, pilih peperiksaan, paste:
   - PASA T4: `03-markah-PASA-T4-4-ibnu-amir.tsv` kemudian `03-markah-PASA-T4-4-ibnu-kathir.tsv`. Ada lajur gred (BM G, SJ G...) yang diabaikan, sistem bandingkan dengan kiraannya sendiri.
   - PAT T4: `04-markah-PAT-T4-*.tsv` (tanpa lajur gred).
   - UASA: `05-markah-UASA-T1-T3.tsv` (64 murid sekali paste).
6. Terbitkan peperiksaan di S-08, kemudian buka Sekolah, Subjek, Murid, Lanjutan, Panitia. Semak angka PASA T4 dengan `JAWAPAN-SEMAKAN.md`.
7. Buka profil seorang murid: slip, trend PASA ke PAT, tulis ulasan. Cuba Cetak.
8. Kunci PASA T4, semak tab `SEJARAH_2026` muncul dalam Sheet.
9. (Pilihan, mengubah data) S-11 Buka Tahun Baru. Buat backup dulu di S-13.

## Kes ralat, untuk uji sistem menolak data buruk
- `K1-murid-ralat.tsv` (paste di S-10): dijangka baris 2 (KP sama), 3 (KP 11 digit), 5 (kelas tak wujud), 6 (nama kosong) ditolak. Baris 1, 4 (nama `=1+1`, disimpan sebagai teks biasa) dan 7 (nombor pasport) sah. Jangan sahkan simpan sebelum buang baris bermasalah, atau terus buang kesemua murid ujian ini selepas itu.
- `K2-markah-ralat-PASA-T4.tsv` (paste di S-09 untuk PASA T4): dijangka baris 1 sah, baris 2 hingga 7 ditolak (markah 101, "abc", murid berulang, KP tak jumpa, KP 11 digit, murid Tingkatan 3 dalam peperiksaan Tingkatan 4). Butang Simpan mesti mati. Cuba "Tambah sifar depan" dan "Buang baris bermasalah".

## Kes khas dalam PASA T4 (untuk peraturan yang belum disahkan)
Nama murid kes khas ada dalam `JAWAPAN-SEMAKAN.md`: seorang gagal BM sahaja, seorang gagal Sejarah sahaja, seorang TH dalam Fizik, seorang sangat lemah dan seorang semua A. Semak keputusan LS/TLS mereka dan beritahu saya jika peraturan sekolah berbeza.

Fail dijana oleh `scripts/jana-dummy.mjs` (boleh dijalankan semula untuk data berbeza dengan menukar seed).


## Bonus: data 2023 hingga 2025 untuk Trend Tahunan
Fail `06-sejarah-*.tsv` ialah keputusan tahun lalu (murid rekaan baharu). Guna menu Urus > **Import Tahun Lalu** (bukan Import Markah):

| Fail | Tahun | Nama peperiksaan | Skala |
|---|---|---|---|
| 06-sejarah-PASA-T4-2023.tsv | 2023 | PASA T4 | MENENGAH_ATAS |
| 06-sejarah-PASA-T4-2024.tsv | 2024 | PASA T4 | MENENGAH_ATAS |
| 06-sejarah-PASA-T4-2025.tsv | 2025 | PASA T4 | MENENGAH_ATAS |
| 06-sejarah-UASA-2024.tsv | 2024 | UASA | UASA |
| 06-sejarah-UASA-2025.tsv | 2025 | UASA | UASA |

Nama peperiksaan mesti sama dengan tahun semasa (PASA T4, UASA). Selepas itu buka menu **Trend**. Murid tahun lalu ditanda TAMAT dan tidak masuk senarai murid aktif.
