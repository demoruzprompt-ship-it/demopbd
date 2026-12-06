# Architecture (reference)

## Stack
- **Cloudflare Worker** (`src/worker.js`, `makeHandler(deps)`), static assets from `public/` via the `ASSETS` binding, `run_worker_first: true`.
- **Google Sheets** is the database, accessed with a service account (`src/db.js`: token, batchGet, getValues, append, batchUpdateValues, clear, ensureRows, batchUpdate; RAW writes).
- **Google Sign-In** (ID token verified server-side, `aud` must equal `GOOGLE_CLIENT_ID`); session cookie `__Host-sesi` (HMAC, HttpOnly, Secure, SameSite=Strict, 8 hours). Roles are read from the PENGGUNA tab on every request (60 second KV cache); never from the browser.
- **KV `CACHE`**: exam-data cache keyed by data version (`v{ver}:exam:{id}:{admin|guru}`), settings cache, user cache.
- **Frontend**: plain HTML/CSS/JS ES modules, no build step. CSP forbids inline `style` attributes and inline scripts, so `h()` in `public/ui.js` sets `style.cssText` via the DOM; never use `innerHTML`. Font Plus Jakarta Sans is self-hosted in `public/fonts/`.
- **Shared modules** (`public/shared/`) run in both browser and Worker: `murid.js`, `markah.js`, `kira.js` (grade and GP rules, `POLISI`), `analisis.js`, `rumusan.js`.
- Tests: `npm test` (Node test runner, mock Sheets in `test/mock-sheets.mjs`). Browser checks use Playwright against the real handler with mock Sheets.

## Sheet tabs (13, created by Setup Sistem)
META (schema_version, data_version, tahun_semasa, setup_selesai), TETAPAN (nama_sekolah, logo_url, motto, nama_pengetua, nama_su_peperiksaan), PENGGUNA, MURID, KELAS, ENROLMEN (per year: tahun, murid_id, tingkatan, kelas_id, nota), SUBJEK, SKALA_GRED, ATURAN, PEPERIKSAAN, ULASAN, ULASAN_MURID, LOG. Each exam adds a tab `M_E{tahun}_{nn}` (columns murid_id, tingkatan, kelas_id, then one column per subject). Locking an exam writes `SEJARAH_{tahun}` rows.

## Mechanisms worth knowing before you debug
- **Optimistic lock**: every write sends `versi`; mismatch returns 409 `VERSI_BERUBAH`. Clients reload and retry.
- **All-or-nothing imports**: students, marks and Import Tahun Lalu validate every row first and write nothing on any error.
- **Exam status**: DRAF (admin only) > TERBIT (teachers see) > DIKUNCI (read-only; reopening allowed). Only DRAF can be deleted.
- **Rollover** (`src/api/year.js`): T1 to T4 move up, T5 becomes TAMAT, options MENGULANG and PINDAH, typed-year confirmation, old ENROLMEN rows are kept so history survives.
- **Privacy**: teachers get No. KP masked server-side (`********1234`); slips show only the last 4 digits; CSV export neutralises formula injection.
- **Trend** compares exams with the same `nama` across years, one data request per selected year.

## API routes
Public: `GET /api/config`, `POST /api/login`, `POST /api/logout`. Any logged-in user: `GET /api/me`, `/api/settings`, `/api/exams`, `/api/exams/:id/data`, `/api/students/:id/history`. Admin only: `/api/setup`, `/api/users`, `/api/students`, `PUT /api/settings/:section`, exam create/update/delete, `PUT /api/exams/:id/marks|comments`, `/api/import-sejarah`, `/api/year/preview|commit`, `/api/export/:jenis`, `/api/backup`, `/api/logs`, `/api/cache/refresh`. Mutating requests must carry a same-origin `Origin` header.

## Calculation rules (verified against a real 51-student sample)
- Grades from the exam's scale per tingkatan. MENENGAH_ATAS: A+ from 90, only G fails. UASA: A from 82, F fails.
- GP = sum of grade points divided by subjects taken. Average excludes TH.
- Ranking: LS before TLS, then GP ascending, then total descending, ties share a rank.
- LS requires passing WAJIB_LULUS subjects (default BM and SJ).

## Known limits
Rate limiting on login is best-effort per isolate (use a Cloudflare Rate Limiting rule for a real limit). No restore from backup. Load only measured with mock Sheets (1,000 students x 12 subjects: data about 15 ms, compute about 30 ms). A leftover diagnostic page `public/test-signin.html` is served; delete it for production once Google domain checks are done.
