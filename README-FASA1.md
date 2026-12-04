# Fasa 1: login ikut role, urus pengguna, rangka UI

## Siap
- **1.1 S-01 dan sesi** (TRD 5): login hanya untuk email dalam PENGGUNA berstatus AKTIF. Cookie `__Host-sesi` HMAC, HttpOnly, Secure, SameSite=Strict, 8 jam. Sebelum setup selesai hanya ADMIN_EMAIL diterima.
- **1.2 `requireUser`** (`src/access.js`): setiap API baca semula role dan status dari PENGGUNA (cache KV maks 60 saat). Role tak pernah datang dari browser.
- **1.3 S-13 Pengguna** (`/api/users`): tambah, tukar role, nyahaktif/aktifkan. Mesti sentiasa ada seorang ADMIN aktif. Tindakan direkod dalam LOG.
- **1.4 Rangka UI** ikut DBD: nav 5 analisis (tab bawah di mobile), menu Urus untuk admin sahaja, pemilih Tahun/Peperiksaan, komponen butang, jadual, badge, toast, modal pengesahan. Skrin lain ialah placeholder dengan keadaan kosong rasmi.

## Diuji
- `npm test`: 30 ujian lulus (login, 401/403, guru panggil API admin, email luar, nyahaktif selepas cache luput, ADMIN terakhir, validasi, formula injection, Origin, pra-setup).
- Browser (Chromium, API ditiru): tiada skrol mendatar pada 390px dan 1280px; nama `<img onerror>` dipapar sebagai teks; guru tak nampak menu Urus dan dialihkan dari halaman admin.

## Cara test di sistem sebenar
1. Login sebagai ADMIN_EMAIL. Pergi menu (ikon tiga garis) > Pengguna, Log & Backup.
2. Tambah satu email guru (Gmail ujian). Buka tab incognito, login dengan email itu: nampak 5 tab analisis, tiada menu Urus.
3. Di incognito tampal `#/urus/pengguna` pada URL: dialihkan ke Sekolah.
4. Nyahaktif guru tadi. Dalam masa 1 minit, tindakan seterusnya di incognito dihantar balik ke login.
5. Cuba nyahaktif diri sendiri sebagai satu-satunya admin: ditolak.

## Nota
- Had KV Free: 1,000 tulis/hari. Cache `state` ditulis paling banyak sekali seminit semasa ada aktiviti, jadi cukup untuk waktu sekolah. Pantau di Fasa 4.
- Font Inter tak dimuat dari Google (CSP tak benarkan); guna `system-ui` sebagai fallback. Boleh letak fail font dalam `public/` kemudian.
- ADMIN_EMAIL hanya istimewa sebelum setup dan untuk butang Run Setup. Selepas setup ia tertakluk kepada PENGGUNA seperti pengguna lain.
