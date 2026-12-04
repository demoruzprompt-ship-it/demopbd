// F-13: SEJARAH_{tahun} (ringkasan setiap murid bila peperiksaan dikunci) dan sejarah seorang murid.
import { HttpError } from '../util.js';
import { a1 } from '../db.js';
import { bina } from '../../public/shared/analisis.js';
import { getExamData } from './examdata.js';
import { parseExams } from './exams.js';
import { getSettings } from './settings.js';
import { topengKp } from './examdata.js';

const norm = (v) => String(v ?? '').trim();
export const HEAD = ['exam_id', 'murid_id', 'tingkatan', 'kelas_id', 'markah_json', 'gred_json', 'purata', 'rank_kelas', 'rank_tingkatan'];
const tabNama = (tahun) => `SEJARAH_${tahun}`;
const jsonSafe = (s) => { try { return JSON.parse(s); } catch { return {}; } };

async function pastikanTab(db, title) {
  const sheets = await db.listSheets();
  if (sheets.some((s) => s.title === title)) return true;
  const sheetId = Math.max(0, ...sheets.map((s) => s.sheetId)) + 1;
  await db.batchUpdate([
    { addSheet: { properties: { sheetId, title, gridProperties: { rowCount: 1000, columnCount: HEAD.length, frozenRowCount: 1 } } } },
    { repeatCell: { range: { sheetId, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } },
  ]);
  await db.batchUpdateValues([{ range: a1(title, 'A1'), values: [HEAD] }]);
  return true;
}

async function gantiBaris(db, exam, baru) {
  const tab = tabNama(exam.tahun);
  const ada = (await db.listSheets()).some((s) => s.title === tab);
  if (!ada && !baru.length) return;
  if (!ada) await pastikanTab(db, tab);
  const lama = await db.getValues(a1(tab, `A1:I`));
  const simpan = lama.slice(1).filter((r) => norm(r[0]) && norm(r[0]) !== exam.exam_id);
  const semua = [...simpan, ...baru];
  await db.ensureRows({ [tab]: semua.length + 1 });
  if (semua.length) await db.batchUpdateValues([{ range: a1(tab, `A2:I${semua.length + 1}`), values: semua }]);
  if (lama.length - 1 > semua.length) await db.clear([a1(tab, `A${semua.length + 2}:I${lama.length + 1}`)]);
}

/** Dipanggil sebelum status jadi DIKUNCI. Ganti baris lama peperiksaan ini jika dikunci semula. */
export async function tulisSejarah(env, db, exam, now) {
  const data = await getExamData(env, db, exam.exam_id, { admin: true, now });
  const list = bina(data);
  const baru = list.map((m) => [
    exam.exam_id, m.id, m.tingkatan, m.kelas_id, JSON.stringify(m.marks),
    JSON.stringify(Object.fromEntries(Object.entries(m.gred).map(([k, g]) => [k, g.gred]))),
    m.purata ?? '', m.rankKelas ?? '', m.rankTing ?? '',
  ]);
  await gantiBaris(db, exam, baru);
}

/** Dipanggil bila peperiksaan dibuka semula. */
export async function buangSejarah(db, exam) {
  await gantiBaris(db, exam, []);
}

export async function getHistory(env, db, muridId, { admin, now }) {
  if (!/^M\d{6,}$/.test(String(muridId))) throw new HttpError(404, 'Murid tak dijumpai', 'TIADA');
  const [murid, pep] = await db.batchGet([a1('MURID', 'A1:E'), a1('PEPERIKSAAN', 'A1:J')]);
  const r = murid.slice(1).find((x) => norm(x[0]) === muridId);
  if (!r) throw new HttpError(404, 'Murid tak dijumpai', 'TIADA');
  const kp = norm(r[1]);
  const m = { murid_id: muridId, no_kp: admin ? kp : topengKp(kp), nama: norm(r[2]), jantina: norm(r[3]), status: norm(r[4]) };
  const exams = parseExams(pep).filter((e) => e.status !== 'DRAF').sort((a, b) => a.tahun.localeCompare(b.tahun) || a.tarikh.localeCompare(b.tarikh) || a.exam_id.localeCompare(b.exam_id));
  const settings = await getSettings(env, db, { now, fresh: admin });
  const kelasNama = new Map(settings.kelas.map((k) => [k.kelas_id, `${k.tingkatan} ${k.nama}`]));
  const tahunKunci = [...new Set(exams.filter((e) => e.status === 'DIKUNCI').map((e) => e.tahun))];
  const ada = new Set((await db.listSheets()).map((s) => s.title));
  const tahunAda = tahunKunci.filter((t) => ada.has(tabNama(t)));
  const sej = tahunAda.length ? await db.batchGet(tahunAda.map((t) => a1(tabNama(t), 'A1:I'))) : [];
  const sejRow = new Map();
  sej.forEach((rows) => rows.slice(1).forEach((x) => { if (norm(x[1]) === muridId) sejRow.set(norm(x[0]), x); }));

  const rows = [];
  for (const e of exams) {
    const x = e.status === 'DIKUNCI' ? sejRow.get(e.exam_id) : null;
    const dasar = { exam_id: e.exam_id, nama: e.nama, tahun: e.tahun, tarikh: e.tarikh, status: e.status };
    if (x) {
      rows.push({ ...dasar, tingkatan: Number(x[2]) || null, kelas: kelasNama.get(norm(x[3])) || norm(x[3]), markah: jsonSafe(norm(x[4])), gred: jsonSafe(norm(x[5])), purata: x[6] === '' || x[6] == null ? null : Number(x[6]), rank_kelas: Number(x[7]) || null, rank_tingkatan: Number(x[8]) || null, sumber: 'SEJARAH' });
      continue;
    }
    const data = await getExamData(env, db, e.exam_id, { admin, now });
    const s = bina(data).find((y) => y.id === muridId);
    if (!s) continue;
    rows.push({ ...dasar, tingkatan: s.tingkatan, kelas: s.kelas, markah: s.marks, gred: Object.fromEntries(Object.entries(s.gred).map(([k, g]) => [k, g.gred])), purata: s.purata, rank_kelas: s.rankKelas, rank_tingkatan: s.rankTing, sumber: 'KIRA' });
  }
  return { murid: m, rows };
}
