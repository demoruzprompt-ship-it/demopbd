# Fasa 6: Tahun Baru, Export & Backup, Log

## Apa yang siap
- **S-11 Buka Tahun Baru** (Urus > Buka Tahun Baru): sistem cadang T1-4 naik, T5 tamat, kelas dicadang ikut nama sama (cth "Ibnu Amir" T3 ke "Ibnu Amir" T4). Buka kumpulan kelas untuk tukar tindakan (Naik / Mengulang / Pindah / Tamat) atau kelas setiap murid, atau tetapkan satu kelas untuk semua sekali gus. Ringkasan bilangan setiap kelas dikemas kini terus. Taip tahun sasaran untuk mengesahkan.
  - Rekod ENROLMEN tahun lama tak diubah. Tahun semasa (META) bertukar ke tahun baharu.
  - Murid T5 ditanda status TAMAT, murid pindah ditanda PINDAH. Kedua-duanya tak dapat enrolmen baharu.
  - Selamat diulang: kalau enrolmen tahun sasaran sudah wujud, sistem beri amaran dan menimpa rekod itu, tiada rekod berganda.
- **S-13 > Log Aktiviti**: terkini dahulu, tapis ikut tindakan, cari, 100 setiap halaman, masa ikut waktu Malaysia. Log tak simpan No. KP atau markah.
- **S-13 > Export & Backup**:
  - Backup sekarang: satu fail JSON semua tab Sheet.
  - Export CSV: senarai murid, dan markah setiap peperiksaan (markah, gred, jumlah, purata, GP, LS/TLS, kedudukan, kategori). Fail ada BOM supaya Excel baca huruf betul, dan sel yang bermula `=`, `+`, `-`, `@` dineutralkan.
  - Muat Semula Cache: naikkan versi data supaya paparan ambil data terkini selepas anda edit Sheet terus.

## Cara test
1. Urus > Buka Tahun Baru. Semak ringkasan, tukar seorang murid ke Mengulang, seorang ke Pindah. Taip 2027, sahkan.
2. Urus > Murid: tahun bertukar 2027, kelas betul. Sheet `ENROLMEN`: baris 2026 kekal, baris 2027 ditambah.
3. Urus > Pengguna, Log & Backup > Log Aktiviti: ada `TAHUN_BARU`.
4. Export & Backup: muat turun backup dan CSV, buka dalam Excel.

PERINGATAN: simulasi ini mengubah data sebenar. Jangan jalankan di Sheet sebenar sebelum tahun baharu. Guna Sheet salinan atau data dummy, dan buat backup dulu.

## Keputusan reka bentuk (sahkan)
- Hanya Tahun Semasa + 1 boleh dibuka. Tak boleh langkau tahun.
- Semua murid aktif mesti ditentukan sebelum sahkan.
- Hanya murid T5 boleh ditanda Tamat.
- Murid T1 baharu dan pindah masuk ditambah selepas itu di Urus Murid (tahun semasa sudah jadi tahun baharu).
- **Tak dibuat**: paste senarai kelas baharu (AFD sebut). Kelas diurus di Tetapan, jadi tambah kelas baharu di S-12 sebelum buka tahun. Beritahu kalau paste kelas diperlukan.
- **Tak dibuat**: pemulihan (restore) daripada fail backup. Fail JSON untuk simpanan dan rujukan, dan boleh dipulihkan manual ke Sheet.
- **Tambahan di luar TRD**: `POST /api/cache/refresh` (BSD sebut butang "Muat Semula Cache" di S-13 tapi TRD tak senaraikan endpoint).
- Backup dibaca sekali gus dalam satu request. Untuk Sheet yang sangat besar (banyak tab M_*), perlu diuji terhadap had masa Worker.

## Ujian
- 99 test automatik lulus, termasuk simulasi 2026 ke 2027 (10 murid, semua tindakan), pengesahan salah, murid tertinggal, kelas salah tingkatan, versi lapuk, ulang selepas gangguan, export, backup dan log.
- Diuji dalam browser: alur penuh, muat turun backup dan CSV, tiada ralat console, tiada overflow mobile.

## Fasa seterusnya
Fasa 7: pelan testing, manual admin bergambar, training dan serahan.
