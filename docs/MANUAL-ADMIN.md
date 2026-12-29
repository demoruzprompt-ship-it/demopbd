# Manual Admin: SAPS Sekolah

Untuk admin sekolah. Gambar diambil daripada data dummy (rekaan). Menu "Urus" hanya kelihatan kepada admin. Guru hanya nampak Sekolah, Subjek, Murid, Panitia dan Lanjutan.

## 1. Kali pertama
1. Buka pautan sistem, tekan **Sign in with Google** guna akaun admin.
2. Skrin Setup Sistem: tekan **Run Setup Sistem** sekali sahaja. Tab dan data asas dicipta dalam Google Sheet.
3. Buka **Tetapan** (menu kiri, bahagian Data & Urus): isi nama sekolah, pengetua, logo (URL https), semak subjek, kelas, skala gred, aturan intervensi, bank ulasan.
4. **Pengguna, Log & Backup**: tambah emel guru. Pastikan sekurang-kurangnya 2 admin.

## 2. Tetapan: kelas dan subjek
![Tetapan kelas](img/s12-kelas.png)
- Kelas dikaitkan dengan tingkatan, bukan tahun. Nama kelas yang sama pada tingkatan berbeza memudahkan cadangan naik tingkatan.
- Subjek: tanda tingkatan yang mengajar. Skala gred yang sudah dipakai peperiksaan dikunci tak boleh diedit; salin kepada skala baharu.

## 3. Murid
![Urus Murid](img/s10-murid.png)
1. **Urus Murid** > Paste. Salin dari Excel termasuk baris tajuk: `NO IC`, `NAMA`, `KELAS`, `JANTINA`.
2. Tekan **Semak**. Sistem tanda ralat sebelum simpan: KP berulang, KP 11 digit (hilang sifar depan, boleh betulkan dengan "Tambah sifar depan"), kelas tak dijumpai, nama kosong.
3. Tiada apa disimpan selagi ada satu baris bermasalah. Betulkan atau Buang baris itu.

![Paste ralat](img/s10-paste-ralat.png)

## 4. Peperiksaan
![Peperiksaan](img/s08-peperiksaan.png)
1. **Peperiksaan** > Tambah Peperiksaan: nama, tarikh, tingkatan, subjek, skala gred setiap tingkatan, kaedah ranking: **Mengikut GP**, **Lulus semua dahulu, kemudian GP** (murid yang ada F atau TH disusun selepas semua murid yang lulus semua subjek) atau **Mengikut purata**.
2. Status: **Draf** (admin sahaja) > **Terbit** (guru nampak) > **Dikunci** (markah tak boleh diubah). Terbit dan Kunci boleh dibuka semula. Hanya Draf boleh dipadam.
3. Mengunci menjana ringkasan sejarah murid dalam tab `SEJARAH_{tahun}`.

## 5. Import Markah
![Import markah dengan ralat](img/s09-import-ralat.png)
1. **Import Markah** > pilih peperiksaan > paste dari tab kelas (baris tajuk wajib: `NO IC` dan kod subjek). Lajur gred (cth `BM G`) diabaikan; sistem bandingkan dengannya dan beri amaran jika beza.
2. **Semak**. Baris merah ada ralat dan mesejnya di lajur Catatan. Sel markah boleh diedit terus. Butang Simpan mati selagi ada ralat.
3. Markah: nombor 0 hingga 100 (maks 2 perpuluhan), `TH`, atau kosong (tak ambil).
4. Jika murid sudah ada markah, sistem minta pengesahan ganti. Hanya subjek dalam paste diganti.
5. Maks 500 baris sekali paste. Paste mengikut kelas.

## 6. Analisis
- **Menu kiri**: tekan anak panah di atas menu untuk kecilkan atau besarkan. Pada telefon, tekan ikon menu di kiri atas.
- **Pasang sebagai aplikasi (PWA)**: Chrome atau Edge > menu > *Pasang aplikasi*; iPhone: Safari > Kongsi > *Tambah ke Skrin Utama*. Data murid tidak disimpan pada peranti, jadi internet masih diperlukan.
- **Dashboard** (dahulu Sekolah): tapis ikut peperiksaan, tingkatan, kelas dan subjek; carta gred, prestasi murid, subjek terbaik dan perlu dibimbing, trend GPS, kategori intervensi, **keseluruhan setiap tingkatan** (jumlah murid, L/P, purata, GP, gred), banding kelas dan heatmap. ![Sekolah](img/s03-sekolah-tingkatan.png)
- **Subjek**: pilih subjek, klik nombor untuk senarai murid gred itu. ![Subjek](img/s04-subjek.png)
- **Murid**: cari, tapis, kedudukan, kategori intervensi. Klik nama untuk profil dan slip. ![Murid](img/s05-murid.png)
- **Lanjutan**: gagal BM/Sejarah, jantina, analisis penuh, ranking subjek, graf. ![Lanjutan](img/s14-lanjutan.png)
- Pemilih peperiksaan dan tingkatan di atas setiap skrin. **Muat Semula** ambil data terkini. **Cetak** untuk cetak skrin.

## 6b. Trend Tahunan (perbandingan beberapa tahun)
![Trend tahunan](img/s15-trend.png)
- Menu **Trend** (tab ke-6). Pilih **Jenis peperiksaan** (contoh PASA T4), kemudian tandakan tahun yang mahu dibandingkan (2023 hingga 2027, termasuk tahun semasa). Setiap tahun ada warna sendiri.
- Penapis: **Tingkatan, Kelas, Subjek, Jantina**. **Ukuran**: purata markah, GP, % lulus, % A, % LS, bilangan murid. **Pecahkan garisan** mengikut tingkatan, kelas, jantina atau subjek.
- Carta: garisan trend, lajur perbandingan tahun, bar bertindan taburan gred (warna tetap setiap gred), jadual warna subjek x tahun (anak panah naik atau turun), radar profil subjek, dan jadual terperinci (jumlah murid, L/P, purata, GP, bilangan setiap gred).
- Hanya peperiksaan dengan **nama sama** dibandingkan, jadi guna nama konsisten (contoh "PASA T4") setiap tahun.
![Trend ikut kelas](img/s15-trend-kelas.png)

## 6c. Import Tahun Lalu (admin)
![Import tahun lalu](img/s16-import-tahun-lalu.png)
Untuk memasukkan keputusan 2023, 2024, 2025 supaya Trend Tahunan ada data.
1. Pastikan kelas lama wujud di Tetapan (contoh 4 Ibnu Amir).
2. Menu Urus > **Import Tahun Lalu**. Pilih tahun, taip nama peperiksaan (sama dengan tahun lain), paste dengan lajur NO IC, NAMA, KELAS dan subjek. Semak, pilih skala gred, Import.
3. Murid yang belum ada dalam sistem dicipta dengan status **TAMAT**. Murid sedia ada guna semula rekod mereka. Peperiksaan terus diterbitkan.
4. Hanya untuk tahun sebelum tahun semasa. Maksimum 500 baris sekali. Jika ada ralat, tiada apa disimpan.

## 7. Slip dan Laporan Panitia
![Profil dan slip](img/s06-profil.png)
- Profil murid: slip A4, trend, markah ikut subjek. Admin tulis **ulasan guru kelas** (bank ulasan atau taip sendiri).
- Cetak: pilih **A4**, matikan "Headers and footers", skala 100%.

![Laporan panitia](img/s07-panitia.png)
- **Panitia** > Laporan subjek: pilih subjek dan kelas, semak **rumusan** (dijana ikut peraturan), edit terus pada teks, Cetak. Edit tak disimpan selepas tab ditutup.
- **Slip satu kelas**: pilih kelas, Cetak. Satu murid satu muka.

## 8. Buka Tahun Baru
![Buka tahun baru](img/s11-tahun.png)
1. **Buat backup dahulu** (bahagian 9).
2. Buka **Buka Tahun Baru**. Semak cadangan: T1 hingga T4 naik, T5 tamat. Buka setiap kelas untuk tukar tindakan (Naik, Mengulang, Pindah, Tamat) atau kelas.
3. Taip tahun sasaran untuk mengesahkan. Rekod tahun lama kekal.
4. Tambah murid Tingkatan 1 dan pindah masuk di **Urus Murid**.
5. Tambah kelas baharu di Tetapan **sebelum** langkah 2 jika perlu.

## 9. Backup, Export dan Log
![Backup](img/s13-backup.png)
- **Backup sekarang**: fail JSON semua data. Mengandungi No. KP penuh, simpan di tempat selamat. Buat selepas setiap peperiksaan dikunci dan sebelum buka tahun baru.
- **Export CSV**: senarai murid dan markah setiap peperiksaan, boleh dibuka dalam Excel.
- **Muat Semula Cache**: tekan jika anda edit Google Sheet terus.

![Log](img/s13-log.png)
- **Log Aktiviti**: siapa import, ubah, kunci, buka tahun. Tiada No. KP atau markah dalam log.

## 10. Masalah lazim
| Masalah | Sebab dan tindakan |
|---|---|
| "Akaun tak dibenarkan" | Emel belum ditambah atau tidak aktif. Tambah di Pengguna. |
| "Data telah berubah" (409) | Admin lain menyimpan dahulu. Muat semula halaman dan cuba lagi. |
| Markah baru tak muncul | Tekan Muat Semula. Jika edit Sheet terus, tekan Muat Semula Cache. |
| KP hilang sifar depan | Guna "Tambah sifar depan". Dalam Excel, format lajur KP sebagai Text. |
| Peperiksaan tak boleh diedit | Dikunci. Buka semula dahulu. |
| Skrin kosong "Belum ada markah" | Peperiksaan belum Terbit atau belum ada markah. |
| Sesi tamat | Sign in semula (sesi 8 jam). |

## 11. Peraturan yang masih perlu disahkan sekolah
Rujuk `docs/SERAHAN.md` bahagian "Andaian terbuka".
