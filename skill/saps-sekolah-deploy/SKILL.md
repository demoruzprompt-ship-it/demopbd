---
name: saps-sekolah-deploy
description: Deploy, customise and hand over "SAPS Sekolah" (Malaysian secondary-school exam analysis system on Cloudflare Workers + Google Sheets + Google Sign-In, no build step) for a NEW school or client. Use whenever the user wants to set up SAPS Sekolah for another school/client/PPD, migrate the demo into a client's own Google/Cloudflare/GitHub accounts, onboard a school (Tetapan, kelas, subjek, skala gred, murid, markah, tahun lalu), prepare a demo with dummy data, write the handover/training/quotation, or asks about turning it into a multi-school SaaS. Also trigger on phrases like "pasang sistem analisis peperiksaan untuk sekolah lain", "migrate ke emel client", "onboard sekolah baru", "SAPS client baru", "deploy demopbd", or errors during that process (Setup Sistem, origin_mismatch, 403 share Sheet, VERSI_BERUBAH).
---

# SAPS Sekolah: deploy for a new school

SAPS Sekolah analyses school exam results: school/subject/student analysis, slips, panitia reports, 5-year trend, year rollover, backup. One school = one Worker + one Google Sheet (single-tenant). The reference implementation lives in the repo `demoruzprompt-ship-it/demopbd` (branch `main`). This skill is the runbook for replicating it.

Talk to the user in colloquial Malaysian Malay with English technical terms (deploy, secret, KV), direct answer first, short. Dates DD/MM/YYYY, currency RM. Flag every assumption and say "not sure" when you are not.

## Read the right reference, only when needed
| Need | File |
|---|---|
| How the system is built, tabs, routes, rules | `references/arkitektur.md` |
| Step-by-step provisioning in the client's accounts | `references/pemasangan-klien.md` |
| What to change per client (seeds, skala, polisi, branding) and what is NOT supported | `references/kustomisasi.md` |
| Policy decisions the school must confirm | `references/andaian-polisi.md` |
| Handover, training, backup routine, costs, PDPA, SaaS path | `references/penyerahan-dan-komersial.md` |
| Something broke | `references/penyelesaian-masalah.md` |
| Intake form to give the client | `assets/borang-intake.md` |
| Scope/quotation skeleton | `assets/templat-skop-quotation.md` |
| Smoke test of a live deployment | `scripts/semak-deploy.mjs` |
| Point a repo copy at a client's Worker name and KV id | `scripts/konfigur-klien.mjs` |

## Workflow

Work phase by phase and stop at the end of each phase to confirm with the user. The user owns decisions about scope, schema and policy; do not change them silently.

### 1. Qualify fit (2 minutes)
Confirm it is a **secondary school** (Tingkatan 1 to 5) using UASA/PASA-style marks and letter grades. Primary-school TP/PBD bands are not built; say so and treat it as paid extension work (see `kustomisasi.md`). Ask how many students, how many teachers, and whether it is a government school (KPM data-hosting rules are unverified; tell the user to check before promising).

### 2. Intake
Give the user `assets/borang-intake.md` or collect the same answers conversationally: school name, logo URL (https), motto, pengetua, admin emails (minimum two), class list, subjects per tingkatan, exam names and grade scales, and which policies differ (`andaian-polisi.md`). Missing intake answers are the main cause of rework, so do not skip this even for a quick demo.

### 3. Decide account ownership
- **Demo**: deploy under the user's own accounts with dummy data only. Never put real student data in a demo.
- **Client production**: the client creates Google Cloud, Cloudflare and (optionally) GitHub accounts under their own email; the user is a temporary collaborator and removes themselves at handover. The contract states the client gets a licence to use and the code stays the user's IP. Do not skip this: transferring a Cloud project later is painful, redeploying into fresh accounts is easy.

### 4. Provision
Follow `references/pemasangan-klien.md`. Key points: new service account + new key, new OAuth Client ID with the new Worker URL as authorized origin, a **copy** of the Sheet template shared with the service account (Editor), a new KV namespace (put its id in `wrangler.jsonc`, `scripts/konfigur-klien.mjs` does this), variables and secrets entered in the Cloudflare dashboard, `SESSION_SECRET` freshly generated. Never ask the user to paste a private key or secret into the chat; they enter it directly in Cloudflare. If they already pasted one, tell them to rotate it.

### 5. Smoke test, then Setup Sistem
Run `node scripts/semak-deploy.mjs https://<worker-url>`. All checks must pass (unauthenticated API returns 401, CSP present, config returns a client id). Then the client admin logs in with Google and presses **Run Setup Sistem** once (idempotent). Verify the 13 tabs exist in the Sheet.

### 6. Configure the school
In Tetapan: school info, subjects (tick tingkatan), classes (kelas names must match what will be pasted later), grade scales, intervention rules. Walk through `andaian-polisi.md` with the school and record the answers; policy lives in `public/shared/kira.js` (`POLISI`) and the ATURAN tab. Changing calculation rules means changing code and tests, so confirm before building anything on them.

### 7. Rehearse with dummy data, then load real data
1. Rehearse on a **copy** Sheet with `dummy/` (see `dummy/00-BACA-DAHULU.md`; regenerate with `node scripts/jana-dummy.mjs`).
2. Real data order: classes, students (Urus Murid paste), exam (Draf), Import Markah, Terbit, spot-check a few students against the school's own spreadsheet, then Kunci.
3. Previous years for trend: Import Tahun Lalu, using the same exam names each year.

### 8. Handover
Use `penyerahan-dan-komersial.md`: second admin, first backup downloaded, training agenda (about 2 hours), account ownership transferred, rotation of any key that was ever shared, open decisions written down, a date for the first review.

## Rules and why
- **One Sheet per client.** Student IDs and No. KP are personal data of minors; mixing schools in one Sheet makes a breach affect everyone.
- **Secrets only in Cloudflare.** Chat history and repos are not safe places; a leaked service-account key exposes the whole Sheet.
- **Do not edit the Sheet by hand** except for emergencies. The app uses a `data_version` lock and a KV cache; hand edits need Muat Semula Cache and can desync ranking.
- **Do not commit** `.dev.vars`, keys, real student data, or the demo video.
- **Do not promise** what is unverified: real-Sheets load at scale, KPM approval, Cloudflare free-tier limits under real use, restore-from-backup (does not exist).
- Run `npm test` after any code change (106 tests at the time of writing); a client customisation that breaks tests is a bug, not a variation.

## Done means
Smoke test green, admin and a guru account both logged in on a real phone, one real exam imported and spot-checked, backup downloaded, handover checklist signed off, open decisions written down.
