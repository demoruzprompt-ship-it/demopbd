# Customising per client

## Changed in Tetapan (no code)
School name, logo URL (https only), motto, pengetua, subjects and the tingkatan they are taught in, classes (name, code, class teacher, active), grade scales, intervention rules (ATURAN), comment bank, users.

## Changed in code (and then run `npm test`)
| Change | Where |
|---|---|
| Default subjects, default grade scales, default rules seeded by Setup Sistem | `src/schema.js` (`SUBJEK_ATAS`, `SUBJEK_RENDAH`, `SKALA_GRED`, `ATURAN`). Only affects a Sheet that has not run setup yet |
| TH (absent) treatment, LS/TLS ranking position | `POLISI` in `public/shared/kira.js` |
| Compulsory-pass subjects for LS | ATURAN row `KONFIG / WAJIB_LULUS` (default `BM,SJ`) |
| Weak-grade groups per scale | ATURAN row `KONFIG / KUMPULAN_LEMAH` |
| Branding colours | CSS variables at the top of `public/style.css` (`--navy`, `--oren`, ...) |
| Font | `public/fonts/` and the `@font-face` at the top of `style.css` |
| Banner and slip look | `public/app.js` (banner), `public/views/slip.js`, slip CSS in `style.css` |
| Worker name, KV id | `wrangler.jsonc` (use `scripts/konfigur-klien.mjs`) |

Before changing rules, read how it is tested: `test/kira.test.mjs` (boundaries 82/81/66/65/50/49/35/34/20/19), `test/analisis.test.mjs`. A rule change that is not matched by an updated test is not finished.

## Not supported (say so early, quote as extension)
- **Primary school (Tahun 1 to 6) and TP/PBD bands.** The grade engine, ranking and screens assume Tingkatan 1 to 5 with letter grades. A TP-based variant needs a new scale type, new analysis screens and a new import format.
- **Several schools in one deployment** (multi-tenant). See `penyerahan-dan-komersial.md`.
- Restore from a backup file, A4 landscape reports, pasting a new class list in one step, parent portal, teacher-entered marks, PBD tracking.
- Other exam bodies or marking schemes beyond the two seeded scales: possible by adding a scale in Tetapan if it is percentage-to-grade; anything else is code.

## Naming rules that bite
- The trend screen compares exams with the **same name** across years. Agree names with the school (e.g. `PASA T4`, `UASA`) and keep them identical every year.
- Class names in pasted data must match Tetapan (`4 Ibnu Amir`, `Ibnu Amir`, or the class code); otherwise rows are rejected as "kelas tak dijumpai".
- No. KP column must be text in Excel so leading zeros survive; the importer offers to add a leading zero to 11-digit values.
