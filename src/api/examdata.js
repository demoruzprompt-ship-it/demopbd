// GET /api/exams/:id/data (TRD 6, F-07..F-11, F-17). Data mentah; kiraan dibuat dalam modul dikongsi.
// Cache KV ikut versi data dan role (admin / guru). No. KP guru dibertopeng sebelum dihantar.
import { HttpError } from '../util.js';
import { a1 } from '../db.js';
import { getVersion } from './meta.js';
import { getSettings } from './settings.js';
import { parseExams } from './exams.js';

const norm = (v) => String(v ?? '').trim();
const FIXED = 3;
const EXAM_ID = /^E\d{4}_\d{2,}$/;
export const topengKp = (kp) => (kp.length > 4 ? `${'*'.repeat(kp.length - 4)}${kp.slice(-4)}` : '****');
const nilai = (v) => { const s = norm(v); return s === '' ? null : s.toUpperCase() === 'TH' ? 'TH' : Number.isFinite(Number(s)) ? Number(s) : null; };

export async function getExamData(env, db, examId, { admin, now = Date.now() }) {
  if (!EXAM_ID.test(String(examId))) throw new HttpError(404, 'Peperiksaan tak dijumpai', 'TIADA');
  const versi = await getVersion(env, db, { now, fresh: admin });
  const ck = `v${versi}:exam:${examId}:${admin ? 'admin' : 'guru'}`;
  if (env.CACHE) { const c = await env.CACHE.get(ck, 'json'); if (c) return c; }

  const exams = parseExams(await db.getValues(a1('PEPERIKSAAN', 'A1:J')));
  const e = exams.find((x) => x.exam_id === examId);
  if (!e || (!admin && e.status === 'DRAF')) throw new HttpError(404, 'Peperiksaan tak dijumpai', 'TIADA');
  const [tab, murid, um] = await db.batchGet([a1(e.tab, 'A1:ZZ'), a1('MURID', 'A1:E'), a1('ULASAN_MURID', 'A1:C')]);
  const settings = await getSettings(env, db, { now, fresh: admin });
  const head = (tab[0] || []).map(norm);
  const kod = head.slice(FIXED).filter(Boolean);
  const rows = tab.slice(1).filter((r) => norm(r[0])).map((r) => ({
    murid_id: norm(r[0]), tingkatan: Number(r[1]) || null, kelas_id: norm(r[2]),
    marks: Object.fromEntries(kod.map((k, i) => [k, nilai(r[FIXED + i])])),
  }));
  const ada = new Set(rows.map((r) => r.murid_id));
  const { row, ...exam } = e;
  const out = {
    versi, exam,
    subjek: kod.map((k) => settings.subjek.find((s) => s.kod === k) || { kod: k, nama: k }),
    kelas: settings.kelas, skala: settings.skala, aturan: settings.aturan, sekolah: settings.sekolah, ulasan_bank: settings.ulasan,
    ulasan_murid: Object.fromEntries(um.slice(1).filter((r) => norm(r[0]) === examId && norm(r[1])).map((r) => [norm(r[1]), norm(r[2])])),
    murid: murid.slice(1).filter((r) => ada.has(norm(r[0]))).map((r) => ({ murid_id: norm(r[0]), no_kp: admin ? norm(r[1]) : topengKp(norm(r[1])), nama: norm(r[2]), jantina: norm(r[3]), status: norm(r[4]) })),
    rows,
  };
  if (env.CACHE) await env.CACHE.put(ck, JSON.stringify(out), { expirationTtl: 3600 });
  return out;
}
