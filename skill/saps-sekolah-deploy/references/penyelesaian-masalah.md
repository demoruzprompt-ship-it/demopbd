# Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Google button says `origin_mismatch` | The Worker URL is not in the OAuth Client's authorized JavaScript origins. Add the exact `https://...workers.dev` (and any custom domain). Changes can take minutes. |
| Login says account not allowed | Email missing or inactive in PENGGUNA, or it is not `ADMIN_EMAIL` before setup. Add or activate in Menu > Pengguna. |
| Setup returns 403 or "tidak dapat akses Sheet" | Sheet not shared with the service-account email as Editor, wrong `SHEET_ID`, Sheets API not enabled, or the domain blocks sharing. Run `scripts/test-share.mjs`. |
| `GOOGLE_SA_PRIVATE_KEY` errors | Secret pasted without the full PEM, or quotes added. Paste the `private_key` value exactly; literal `\n` is accepted. |
| 401 on everything after login | `SESSION_SECRET` missing or changed, or cookies blocked. The cookie is `__Host-` prefixed, so the site must be on https. |
| 403 "Origin tidak dibenarkan" | Request sent from a different origin, or a proxy strips `Origin`. Use the Worker URL directly. |
| 409 `VERSI_BERUBAH` | Another admin saved first. Reload and repeat. |
| New marks do not show | Press Muat Semula. If the Sheet was edited by hand, Menu > Pengguna > Muat Semula Cache. Teachers see cached data for up to the cache window. |
| Import rejects "kelas tak dijumpai" | Class name differs from Tetapan, or the class is inactive. Fix the name or add the class. For old years add the old class first. |
| Import rejects "No. KP 11 digit" | Leading zero lost in Excel. Use the "tambah sifar depan" button or format the column as Text. |
| "Murid tiada enrolmen tahun X" | The student is not enrolled in that exam's year. For past years use Import Tahun Lalu. |
| Trend shows only one year | Exam names differ between years (e.g. `PASA` vs `PASA T4`). Use identical names. |
| Blank page, CSP errors in console | Inline style or script was added. Use `h()` with `style` strings or CSS classes; never `innerHTML` or inline handlers. |
| Print cuts slips or adds a blank page | Use A4, margins default, "Headers and footers" off, scale 100%. A hidden element after the last slip can cause an extra page; keep hints outside the `.slip-kelas` container. |
| `wrangler deploy` overwrote variables | `keep_vars` missing in `wrangler.jsonc`. Restore it and re-enter variables. |
| Free-tier limit hit | Check request count and KV writes (1,000 a day on Free). Upgrade the plan or reduce refresh clicks. |
