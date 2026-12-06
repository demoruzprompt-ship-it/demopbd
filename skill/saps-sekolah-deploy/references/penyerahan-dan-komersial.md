# Handover, training, costs, SaaS

## Handover checklist
- [ ] At least two active admins.
- [ ] Cloudflare, Google Cloud, GitHub owned by the client (or ownership agreed in the contract).
- [ ] Service-account key lives only in Cloudflare Secrets. If it was ever shared in chat or email, delete it and issue a new one.
- [ ] `SESSION_SECRET` random and unique to this client.
- [ ] Sheet shared only with the service account and admins.
- [ ] Smoke test green; real phone login tested with an admin and a teacher.
- [ ] One real exam imported and spot-checked against the school's own spreadsheet.
- [ ] First backup downloaded and stored.
- [ ] `public/test-signin.*` removed; demo data removed.
- [ ] Policy decisions recorded (`andaian-polisi.md`).
- [ ] Written consent for processing student data obtained by the school.

## Training agenda (about 2 hours)
10 min overview (the Sheet is the database, do not edit it by hand), 20 min Tetapan/classes/students (paste), 25 min exams and Import Markah (draft, publish, lock, common errors), 25 min analysis, slips, panitia, printing A4, 15 min users/log/backup/export, 15 min rollover on a dummy Sheet, 10 min free practice with `dummy/00-BACA-DAHULU.md`.

## Routine
After each exam is locked: download a backup. Before year end: backup, add next year's classes in Tetapan, then Buka Tahun Baru. Each term: deactivate teachers who left, skim the log.

## Limits and costs (verify with real usage)
Cloudflare Workers Free has daily request and CPU limits; the paid plan is about US$5 a month. Google Sheets API has per-minute quotas per project (about 300 reads a minute is from memory, verify); the KV cache keeps reads low. 1,000 students over many years has only been tested with mock Sheets. Measure with real data in the first month and tell the client what you saw.

## Commercial skeleton
See `assets/templat-skop-quotation.md`. Typical items: setup and configuration, import of historical data, training session, a fixed number of revision rounds within PRD scope, optional annual maintenance (backup check, rule changes). Add-ons: PBD/TP variant, teacher-entered marks, parent portal, restore function, landscape reports.

## Turning it into SaaS
- **Managed single-tenant (do this first, up to about 10 schools):** one Worker, Sheet and set of secrets per school, in the school's own accounts or yours. Almost no code change, strong data isolation, onboarding is manual.
- **True multi-tenant (only when a second paying school exists):** tenant registry (school to Sheet ID), subdomain or tenant login, self-serve onboarding, super-admin console, per-tenant backup and monitoring, billing (Billplz, CHIP, Stripe). The Sheets quota is shared per Google Cloud project, so expect to migrate storage to Cloudflare D1 as schools grow, which means rewriting the data layer.
- **Non-technical blockers:** PDPA (the school is data user, you are processor; you need a data-processing agreement, privacy policy, terms), cross-border hosting questions, KPM rules for government schools (unverified; ask PPD or the school before selling), and who handles support. Support cost usually exceeds server cost.
- **IP:** if clients own their accounts, the contract must say the code and licence stay with you.
