# Policy decisions to confirm with each school

These were assumptions in the first deployment because the specification was silent. Confirm each with the new school, in writing, before loading real results. Mark the answer; if it differs from the default, a code change plus test change is needed.

| # | Topic | Default | Impact |
|---|---|---|---|
| 1 | Absent (TH) | Counts as a failed subject, maximum grade points for GP, excluded from the average, treated as weak for intervention | LS/TLS, GP, category |
| 2 | Failing BM = TLS | Compulsory-pass subjects are BM and SJ (ATURAN `WAJIB_LULUS`) | LS/TLS, ranking |
| 3 | Ranking (upper secondary) | LS first, then GP ascending, then total marks descending, ties share rank (matched a 51-student sample 51/51; differs slightly from the written spec) | Class and form rank |
| 4 | % pass and % A | Computed over all subject grades, not over students | School KPIs |
| 5 | GPS | Sum of grade points over all grades divided by number of grades | Full analysis |
| 6 | Hadir semua, Semua A, Minimum C, LSMP | Defined in `README-FASA4.md` | Advanced analysis |
| 7 | Intervention categories | From ATURAN thresholds (3+ weak subjects = Kritikal, 1 to 2 = Bersasar, A ratio 0.5+ = Potensi Cemerlang, ...) | Student lists |
| 8 | BM/SJ codes | Subject codes `BM` and `SJ` are fixed in rules | Advanced analysis |
| 9 | Data retention | Not decided; set the school's policy for leavers' data | Privacy |
| 10 | Slip shows last 4 KP digits only | Yes | Privacy |
| 11 | Class-teacher comment editable after the exam is locked | Yes | Audit |
| 12 | Panitia summary text | Template-generated, editable, not saved | Reports |

The first client confirmed items 1 to 6. Items 7 to 9 were still open at handover. Do not assume a new school agrees because the first one did.
