# Fasa 3: Peperiksaan, Import Markah, Modul Kiraan

## Apa yang siap
- **S-08 Peperiksaan** (menu Urus > Peperiksaan): tambah peperiksaan (nama, tarikh, tingkatan, subjek, skala gred setiap tingkatan, kaedah ranking GP/purata). Status Draf > Terbit > Dikunci, boleh buka semula. Padam hanya untuk Draf.
- **S-09 Import Markah** (menu Urus > Import Markah): pilih peperiksaan, tampal dari Sheet/Excel (baris tajuk wajib), semak, betulkan sel terus, buang baris bermasalah, simpan.
- **Modul kiraan** `public/shared/kira.js`: gred, jumlah, purata, GP, LS/TLS, kedudukan. Diuji padan 51/51 murid sampel PASA T4.
- Setiap peperiksaan ada tab `M_E{tahun}_{nn}` dalam Sheet: `murid_id, tingkatan, kelas_id, <subjek...>`.

## Cara test (dalam browser)
1. Urus > Peperiksaan > Tambah Peperiksaan. Pilih T4, skala, subjek BM/BI/SJ. Simpan Draf.
2. Urus > Import Markah. Pilih peperiksaan. Dalam Sheet/Excel pilih lajur NO IC + subjek (termasuk baris tajuk), copy, paste, tekan Semak.
3. Cuba: No. KP salah, markah 101, TH, baris berulang. Butang Simpan mati selagi ada baris bermasalah.
4. Simpan. Paste semula untuk murid yang sama, akan keluar pengesahan "Ganti".
5. Terbitkan, kemudian Kunci. Peperiksaan dikunci tak muncul dalam pilihan import.
6. Semak tab `M_E2026_01` dalam Google Sheet.

## Peraturan penting
- Markah: nombor 0-100 (maks 2 perpuluhan), `TH` atau kosong.
- Lajur gred (cth `BM G`) dalam paste diabaikan, tapi dibandingkan dengan kiraan sistem sebagai amaran.
- Hanya subjek yang ada dalam paste diganti; subjek lain murid itu kekal.
- Maks 500 baris sekali paste. Semua-atau-tiada: kalau ada satu ralat, tiada apa ditulis.
- Dikunci: server tolak penulisan markah dan edit.

## Perlu keputusan anda (andaian belum disahkan)
1. **Murid TH**: sekarang TH dikira gagal dan mata maksimum untuk GP, tak masuk purata. Sampel tiada TH, jadi tak dapat disahkan.
2. **Gagal BM = TLS**: ikut aturan WAJIB_LULUS (BM, SJ) dalam tetapan. Sampel tiada kes ini.
3. **Ranking**: sampel menunjukkan LS didahulukan sebelum TLS, kemudian GP menaik, kemudian jumlah menurun, sama = kongsi kedudukan (1,1,3). Ini berbeza sedikit daripada teks BSD; saya ikut data sampel.
4. **Tambahan di luar TRD**: `DELETE /api/exams` (padam Draf). TRD hanya senaraikan POST/PUT. Boleh buang kalau tak mahu.

## Belum ada (Fasa 4)
Paparan analisis (kedudukan, intervensi) dan pemilih tahun/peperiksaan di skrin analisis.
