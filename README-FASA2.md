# Fasa 2: Tetapan (S-12) dan Urus Murid (S-10)

## Siap
- **F-03 Tetapan** (`/api/settings`, `PUT /api/settings/:jenis`): sekolah (nama, logo, motto, pengetua, SU), subjek (kod, nama, tingkatan T1-T5, aktif), kelas (guru kelas), skala gred, aturan intervensi, bank ulasan.
  - Skema gred yang dipakai peperiksaan DIKUNCI tak boleh diubah atau dibuang. Guna "Salin skema" untuk skema baharu, jadi keputusan lama tak berubah.
  - Subjek dan skema yang dipakai peperiksaan, serta kelas yang ada rekod murid, tak boleh dibuang (nyahaktif sahaja).
  - Aturan: kategori tetap lima ditambah dua baris KONFIG; nilai disahkan (gred mesti wujud dalam skema, subjek wajib lulus mesti wujud).
  - Setiap simpan menaikkan `data_version`. Jika versi sudah berubah sejak skrin dibuka, simpan ditolak (409) dan pengguna diminta muat semula (AFD seksyen 6).
- **F-04 Urus Murid** (`/api/students`): paste dari Excel/Sheets (dengan atau tanpa baris tajuk; lajur NO IC / NAMA PELAJAR / KELAS / JANTINA), preview boleh diedit, semakan No. KP (12 digit atau pasport), KP berulang (dalam paste dan dengan murid sedia ada), sifar depan hilang ditanda dengan butang "Tambah sifar depan", jantina dicadang dari digit akhir KP, kelas dipadankan ikut nama atau kod ("4 IBNU AMIR", "4 IA"). Simpan semua-atau-tiada. Edit satu-satu, tukar kelas, PINDAH/TAMAT. Rekod MURID dan ENROLMEN ditulis dalam satu panggilan.
- Perubahan seed: BM, BI, PAI, PJPK diajar T1-T5.
- Grid Sheet membesar automatik (`db.ensureRows`) supaya MURID dan ENROLMEN tak tersekat pada 1,000 baris.

## PENTING: Sheet sedia ada
Setup tak menimpa data sedia ada, jadi subjek BM, BI, PAI, PJPK dalam Sheet awak masih "4,5". Betulkan di S-12 > Subjek: tandakan T1 hingga T3 untuk empat subjek itu, kemudian Simpan.

## Diuji
- `npm test`: 61 ujian lulus (termasuk 200 murid, KP berulang, > 1,000 baris, skema terkunci, konflik versi, formula injection, guru 403).
- Pelayar sebenar + Worker sebenar (Sheets ditiru): paste 200 murid dengan baris tajuk sheet lama, 4 ralat ditanda, betulkan, simpan, senarai berhalaman 50, tukar kelas. Tiada skrol mendatar pada 390px dan 1280px, tiada ralat konsol.

## Cara test di sistem sebenar
1. S-12 > Subjek: betulkan T1-T3 untuk BM, BI, PAI, PJPK. S-12 > Sekolah: isi nama sekolah.
2. S-12 > Kelas: tambah kelas (cth 4 Ibnu Amir / IA / guru kelas) dan Simpan.
3. S-10: Paste murid. Tampal data dummy dari tab kelas sheet lama (termasuk baris tajuk NO, NO IC, NAMA PELAJAR, KELAS). Semak ralat, betulkan, Simpan.
4. Cuba paste kelas yang sama sekali lagi: semua baris mesti ditanda "sudah wujud".
5. Buka Sheet: tab MURID dan ENROLMEN. Pastikan lajur no_kp kekal teks dengan sifar di depan.

## Nota
- Susunan subjek/kelas/ulasan ikut turutan baris; butang naik/turun belum ada.
- Pemadanan kelas dalam paste: jika nama/kod kelas sama wujud di dua tingkatan dan paste tak sebut tingkatan, ia ditanda tak dijumpai (pilih kelas secara manual).
