// F-05 Urus Peperiksaan dan F-06 simpan markah. Satu tab M_{exam_id} bagi setiap peperiksaan.
import { HttpError } from '../util.js';
import { a1 } from '../db.js';
import { TABS } from '../schema.js';
import { assertVersion, bumpVersion, getVersion, parseMeta } from './meta.js';
import { KAEDAH_RANK } from '../../public/shared/kira.js';
import { validateMarkRows } from '../../public/shared/markah.js';
import { jantinaDariKp, normalizeKp, resolveKelas, squash, kpError, MAX_NAMA } from '../../public/shared/murid.js';
import { readAll } from './students.js';
import { buangSejarah, tulisSejarah } from './sejarah.js';

const norm = (v) => String(v ?? '').trim();
const bad = (m) => new HttpError(400, m, 'VALIDASI');
const conflict = (m, kod) => new HttpError(409, m, kod);
export const STATUS = ['DRAF', 'TERBIT', 'DIKUNCI'];
const KAEDAH = KAEDAH_RANK.map(([k]) => k);
const PERALIHAN = { DRAF: ['TERBIT'], TERBIT: ['DRAF', 'DIKUNCI'], DIKUNCI: ['TERBIT'] }; // DIKUNCI>TERBIT = buka semula
const MAX_ROWS = 500;
const FIXED = ['murid_id', 'tingkatan', 'kelas_id'];
const EXAM_ID = /^E\d{4}_\d{2,}$/;
const jsonSafe = (s) => { try { return JSON.parse(s); } catch { return null; } };
const colLetter = (n) => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

export function parseExams(rows) {
  return rows.map((r, i) => ({ r, row: i + 1 })).slice(1).filter(({ r }) => norm(r[0])).map(({ r, row }) => ({
    exam_id: norm(r[0]), tahun: norm(r[1]), nama: norm(r[2]),
    tingkatan: norm(r[3]).split(',').map(Number).filter(Boolean),
    subjek: norm(r[4]).split(',').map(norm).filter(Boolean),
    skala: jsonSafe(norm(r[5])) || {}, tarikh: norm(r[6]), status: norm(r[7]), tab: norm(r[8]), kaedah_rank: norm(r[9]) || 'GP', row,
  }));
}
const examRow = (e) => [e.exam_id, e.tahun, e.nama, e.tingkatan.join(','), e.subjek.join(','), JSON.stringify(e.skala), e.tarikh, e.status, e.tab, e.kaedah_rank];
const pub = ({ row, ...e }) => e;

const parseSubjek = (rows) => rows.slice(1).filter((r) => norm(r[0])).map((r) => ({ kod: norm(r[0]), nama: norm(r[1]), tingkatan: norm(r[2]).split(',').map(Number).filter(Boolean), aktif: norm(r[4]) !== 'TIDAK' }));
const parseSkemaIds = (rows) => new Set(rows.slice(1).map((r) => norm(r[0])).filter(Boolean));

async function readCore(db) {
  const [meta, pep, sub, ska] = await db.batchGet([a1('META', 'A1:B'), a1('PEPERIKSAAN', 'A1:J'), a1('SUBJEK', 'A1:E'), a1('SKALA_GRED', 'A1:B')]);
  return { meta: parseMeta(meta), exams: parseExams(pep), pepLen: pep.length, subjek: parseSubjek(sub), skema: parseSkemaIds(ska) };
}
const findExam = (exams, id) => {
  if (!EXAM_ID.test(String(id))) throw new HttpError(404, 'Peperiksaan tak dijumpai', 'TIADA');
  const e = exams.find((x) => x.exam_id === id);
  if (!e) throw new HttpError(404, 'Peperiksaan tak dijumpai', 'TIADA');
  return e;
};

function validateStruktur(b, core) {
  const tingkatan = [...new Set((b.tingkatan || []).map(Number))].filter((t) => Number.isInteger(t) && t >= 1 && t <= 5).sort();
  if (!tingkatan.length) throw bad('Pilih sekurang-kurangnya satu tingkatan');
  const subjek = [...new Set((b.subjek || []).map(norm))];
  if (!subjek.length) throw bad('Pilih sekurang-kurangnya satu subjek');
  if (subjek.length > 30) throw bad('Terlalu banyak subjek (maks 30)');
  for (const kod of subjek) {
    const s = core.subjek.find((x) => x.kod === kod);
    if (!s) throw bad(`Subjek ${kod} tak wujud`);
    if (!s.aktif) throw bad(`Subjek ${kod} tak aktif`);
    if (!s.tingkatan.some((t) => tingkatan.includes(t))) throw bad(`Subjek ${kod} tak diajar di tingkatan yang dipilih`);
  }
  const skala = {};
  for (const t of tingkatan) {
    const id = norm(b.skala?.[t]);
    if (!core.skema.has(id)) throw bad(`Pilih skala gred yang sah untuk tingkatan ${t}`);
    skala[t] = id;
  }
  return { tingkatan, subjek, skala };
}
function validateTarikh(v) {
  const t = norm(v);
  if (!t) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(Date.parse(t)) || new Date(t).toISOString().slice(0, 10) !== t) throw bad('Tarikh tak sah (guna YYYY-MM-DD)');
  return t;
}
function validateNama(v) {
  const n = norm(v).replace(/\s+/g, ' ');
  if (!n || n.length > 60) throw bad('Nama peperiksaan 1 hingga 60 aksara');
  if (/[\u0000-\u001f]/.test(n)) throw bad('Nama mengandungi aksara tak sah');
  return n;
}
const header = (subjek) => [...FIXED, ...subjek];

/** Senarai. Admin nampak semua + bilangan murid berkeputusan; guru hanya bukan DRAF (cache ikut versi). */
export async function listExams(env, db, { admin, now }) {
  const versi = await getVersion(env, db, { now, fresh: admin });
  const ck = `v${versi}:exams:guru`;
  if (!admin && env.CACHE) { const c = await env.CACHE.get(ck, 'json'); if (c) return c; }
  const pep = await db.getValues(a1('PEPERIKSAAN', 'A1:J'));
  let exams = parseExams(pep);
  if (admin && exams.length) {
    const cols = await db.batchGet(exams.map((e) => a1(e.tab, 'A2:A')));
    exams = exams.map((e, i) => ({ ...e, bil_murid: cols[i].filter((r) => norm(r[0])).length }));
  }
  const out = { versi, exams: (admin ? exams : exams.filter((e) => e.status !== 'DRAF')).map(pub) };
  if (!admin && env.CACHE) await env.CACHE.put(ck, JSON.stringify(out), { expirationTtl: 3600 });
  return out;
}

export async function createExam(env, db, actor, body, nowIso) {
  const ver = await assertVersion(db, body.versi);
  const core = await readCore(db);
  const tahun = norm(body.tahun) || norm(core.meta.tahun_semasa?.nilai);
  if (!/^\d{4}$/.test(tahun)) throw bad('Tahun tak sah');
  const nama = validateNama(body.nama);
  const st = validateStruktur(body, core);
  const kaedah = KAEDAH.includes(body.kaedah_rank) ? body.kaedah_rank : 'GP';
  const tarikh = validateTarikh(body.tarikh);
  const seq = Math.max(0, ...core.exams.filter((e) => e.tahun === tahun).map((e) => Number(e.exam_id.split('_')[1]) || 0)) + 1;
  const exam_id = `E${tahun}_${String(seq).padStart(2, '0')}`;
  const tab = `M_${exam_id}`;
  const exam = { exam_id, tahun, nama, ...st, tarikh, status: 'DRAF', tab, kaedah_rank: kaedah };

  const sheets = await db.listSheets();
  const sedia = sheets.find((s) => s.title === tab);
  if (sedia) {
    const cur = await db.getValues(a1(tab, 'A1:ZZ'));
    if (cur.length > 1) throw conflict(`Tab ${tab} sudah wujud dan mengandungi data. Semak Sheet.`, 'TAB_WUJUD');
  } else {
    const sheetId = Math.max(0, ...sheets.map((s) => s.sheetId)) + 1;
    await db.batchUpdate([
      { addSheet: { properties: { sheetId, title: tab, gridProperties: { rowCount: 1000, columnCount: Math.max(10, FIXED.length + st.subjek.length), frozenRowCount: 1 } } } },
      { repeatCell: { range: { sheetId, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } },
    ]);
  }
  await db.batchUpdateValues([
    { range: a1(tab, 'A1'), values: [header(st.subjek)] },
    { range: a1('PEPERIKSAAN', `A${Math.max(core.pepLen, 1) + 1}`), values: [examRow(exam)] },
  ]);
  const versi = await bumpVersion(env, db, ver);
  await db.append('LOG', [[nowIso, actor, 'PEPERIKSAAN_CIPTA', exam_id, `${nama}, T${st.tingkatan.join(',')}, ${st.subjek.length} subjek`]]);
  return { exam: exam, versi };
}

async function bilMurid(db, tab) {
  return (await db.getValues(a1(tab, 'A2:A'))).filter((r) => norm(r[0])).length;
}

export async function updateExam(env, db, actor, body, nowIso) {
  const ver = await assertVersion(db, body.versi);
  const core = await readCore(db);
  const e = findExam(core.exams, body.exam_id);
  const next = { ...e };
  const ubah = [];
  const hanyaBukaSemula = e.status === 'DIKUNCI' && body.status === 'TERBIT' && ['nama', 'tarikh', 'kaedah_rank', 'tingkatan', 'subjek', 'skala'].every((k) => body[k] === undefined);
  if (e.status === 'DIKUNCI' && !hanyaBukaSemula) throw conflict('Peperiksaan dikunci tak boleh diedit. Buka semula dahulu jika perlu.', 'DIKUNCI');

  if (body.nama !== undefined) next.nama = validateNama(body.nama);
  if (body.tarikh !== undefined) next.tarikh = validateTarikh(body.tarikh);
  if (body.kaedah_rank !== undefined) {
    if (!KAEDAH.includes(body.kaedah_rank)) throw bad('Kaedah ranking tak sah');
    next.kaedah_rank = body.kaedah_rank;
  }
  const struktur = ['tingkatan', 'subjek', 'skala'].some((k) => body[k] !== undefined);
  let tulisHeader = false;
  if (struktur) {
    if (e.status !== 'DRAF') throw conflict('Tingkatan, subjek dan skala hanya boleh diubah semasa status Draf.', 'BUKAN_DRAF');
    const s = validateStruktur({ tingkatan: body.tingkatan ?? e.tingkatan, subjek: body.subjek ?? e.subjek, skala: body.skala ?? e.skala }, core);
    const subjekBerubah = JSON.stringify(s.subjek) !== JSON.stringify(e.subjek);
    const tingBerubah = JSON.stringify(s.tingkatan) !== JSON.stringify(e.tingkatan);
    if ((subjekBerubah || tingBerubah) && (await bilMurid(db, e.tab)) > 0) throw conflict('Markah sudah diimport. Subjek dan tingkatan tak boleh diubah; padam peperiksaan Draf ini dan cipta semula jika perlu.', 'ADA_MARKAH');
    next.tingkatan = s.tingkatan; next.subjek = s.subjek; next.skala = s.skala;
    tulisHeader = subjekBerubah;
  }
  if (body.status !== undefined) {
    if (!STATUS.includes(body.status)) throw bad('Status tak sah');
    if (body.status !== e.status && !PERALIHAN[e.status].includes(body.status)) throw conflict(`Tak boleh tukar status ${e.status} terus ke ${body.status}.`, 'PERALIHAN');
    next.status = body.status;
  }
  for (const k of ['nama', 'tarikh', 'kaedah_rank', 'status']) if (next[k] !== e[k]) ubah.push(k === 'status' ? `status ${e.status}>${next.status}` : k);
  if (JSON.stringify([next.tingkatan, next.subjek, next.skala]) !== JSON.stringify([e.tingkatan, e.subjek, e.skala])) ubah.push('struktur');
  if (!ubah.length) return { exam: pub(e), versi: ver.cur };

  const upd = [{ range: a1('PEPERIKSAAN', `A${e.row}:J${e.row}`), values: [examRow(next)] }];
  if (tulisHeader) {
    const lebar = FIXED.length + Math.max(e.subjek.length, next.subjek.length);
    const h = header(next.subjek);
    upd.push({ range: a1(e.tab, 'A1'), values: [[...h, ...Array(lebar - h.length).fill('')]] });
  }
  // Sejarah murid (F-13): jana bila dikunci, buang bila dibuka semula. Dibuat sebelum status ditulis supaya kegagalan membatalkan kunci.
  if (next.status === 'DIKUNCI' && e.status !== 'DIKUNCI') await tulisSejarah(env, db, e, Date.parse(nowIso));
  if (e.status === 'DIKUNCI' && next.status !== 'DIKUNCI') await buangSejarah(db, e);
  await db.batchUpdateValues(upd);
  const versi = await bumpVersion(env, db, ver);
  await db.append('LOG', [[nowIso, actor, 'PEPERIKSAAN_UBAH', e.exam_id, ubah.join(', ')]]);
  return { exam: pub(next), versi };
}

export async function deleteExam(env, db, actor, body, nowIso) {
  const ver = await assertVersion(db, body.versi);
  const core = await readCore(db);
  const e = findExam(core.exams, body.exam_id);
  if (e.status !== 'DRAF') throw conflict('Hanya peperiksaan berstatus Draf boleh dipadam.', 'BUKAN_DRAF');
  const baki = core.exams.filter((x) => x.exam_id !== e.exam_id).map(examRow);
  await db.ensureRows({ PEPERIKSAAN: baki.length + 1 });
  if (baki.length) await db.batchUpdateValues([{ range: a1('PEPERIKSAAN', `A2:J${baki.length + 1}`), values: baki }]);
  await db.clear([a1('PEPERIKSAAN', `A${baki.length + 2}:J${core.exams.length + 1}`)]);
  const sheet = (await db.listSheets()).find((s) => s.title === e.tab);
  if (sheet) await db.batchUpdate([{ deleteSheet: { sheetId: sheet.sheetId } }]);
  const versi = await bumpVersion(env, db, ver);
  await db.append('LOG', [[nowIso, actor, 'PEPERIKSAAN_PADAM', e.exam_id, e.nama]]);
  return { versi };
}

// ---------- markah ----------
const nilaiSel = (v) => { const s = norm(v); return s === '' ? null : s.toUpperCase() === 'TH' ? 'TH' : Number.isFinite(Number(s)) ? Number(s) : null; };

export async function getMarks(db, examId) {
  const core = await readCore(db);
  const e = findExam(core.exams, examId);
  const rows = await db.getValues(a1(e.tab, 'A1:ZZ'));
  const head = (rows[0] || []).map(norm);
  const subj = head.slice(FIXED.length).filter(Boolean);
  const out = rows.slice(1).filter((r) => norm(r[0])).map((r) => ({
    murid_id: norm(r[0]), tingkatan: Number(r[1]) || null, kelas_id: norm(r[2]),
    marks: Object.fromEntries(subj.map((k, i) => [k, nilaiSel(r[FIXED.length + i])])),
  }));
  return { versi: Number(core.meta.data_version?.nilai || 1), exam: pub(e), rows: out };
}

/**
 * Simpan markah (import atau edit). Semua-atau-tiada.
 * body: { versi, ganti?:boolean, rows:[{no_kp|murid_id, marks:{KOD: nilai|'TH'|null}}] }
 * Hanya subjek yang disebut dalam marks diubah; subjek lain murid itu kekal.
 */
export async function saveMarks(env, db, actor, examId, body, nowIso) {
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) throw bad('Tiada baris untuk disimpan');
  if (rows.length > MAX_ROWS) throw bad(`Maksimum ${MAX_ROWS} baris sekali simpan`);
  const ver = await assertVersion(db, body.versi);
  const [core, murid, enrol, kelas] = await Promise.all([readCore(db), db.getValues(a1('MURID', 'A1:E')), db.getValues(a1('ENROLMEN', 'A1:E')), db.getValues(a1('KELAS', 'A1:C'))]);
  const e = findExam(core.exams, examId);
  if (e.status === 'DIKUNCI') throw new HttpError(403, 'Peperiksaan dikunci. Markah tak boleh diubah.', 'DIKUNCI');
  const tab = await db.getValues(a1(e.tab, 'A1:ZZ'));
  const head = (tab[0] || []).map(norm);
  if (head.slice(0, 3).join() !== FIXED.join()) throw conflict(`Tab ${e.tab} rosak (header tak sepadan).`, 'TAB_ROSAK');
  const subjCols = head.slice(FIXED.length).filter(Boolean);

  const muridList = murid.slice(1).filter((r) => norm(r[0])).map((r) => ({ murid_id: norm(r[0]), no_kp: normalizeKp(r[1]), nama: norm(r[2]), status: norm(r[4]) }));
  const ctx = {
    exam: e,
    muridByKp: new Map(muridList.map((m) => [m.no_kp, m])),
    muridById: new Map(muridList.map((m) => [m.murid_id, m])),
    enrol: new Map(enrol.slice(1).filter((r) => norm(r[0]) === e.tahun).map((r) => [norm(r[1]), { tingkatan: Number(r[2]), kelas_id: norm(r[3]) }])),
    sedia: new Set(),
    subjekTingkatan: new Map(core.subjek.map((s) => [s.kod, new Set(s.tingkatan)])),
    kelasNama: new Map(kelas.slice(1).map((r) => [norm(r[0]), [`${norm(r[1])} ${norm(r[2])}`, norm(r[2]), norm(r[3])]])),
  };
  const lokasi = new Map(); // murid_id -> nombor baris dalam tab
  tab.forEach((r, i) => { if (i > 0 && norm(r[0])) { ctx.sedia.add(norm(r[0])); lokasi.set(norm(r[0]), i + 1); } });

  const hasil = validateMarkRows(rows.map((r) => ({ no_kp: r.no_kp, murid_id: r.murid_id, marks: r.marks })), ctx);
  const ralat = hasil.flatMap((x, i) => x.ralat.map((mesej) => ({ baris: i + 1, mesej })));
  if (ralat.length) throw Object.assign(new HttpError(400, `${ralat.length} ralat dijumpai. Tiada data disimpan.`, 'VALIDASI'), { ralat: ralat.slice(0, 100) });
  const bilGanti = hasil.filter((x) => x.ganti).length;
  if (bilGanti && body.ganti !== true) throw Object.assign(conflict(`${bilGanti} murid sudah ada markah dalam peperiksaan ini. Sahkan untuk menggantikan markah murid berkenaan.`, 'PERLU_PENGESAHAN'), { ralat: undefined, bil_ganti: bilGanti });

  const upd = [];
  let seterusnya = Math.max(tab.length, 1) + 1;
  const baru = [];
  for (const { data } of hasil) {
    const nilai = (kod) => (kod in data.marks ? data.marks[kod] ?? '' : undefined);
    const barisSedia = lokasi.get(data.murid_id);
    if (barisSedia) {
      const lama = tab[barisSedia - 1];
      const r = [data.murid_id, data.tingkatan, data.kelas_id, ...subjCols.map((k, i) => { const v = nilai(k); return v === undefined ? (lama[FIXED.length + i] ?? '') : v; })];
      upd.push({ range: a1(e.tab, `A${barisSedia}:${colLetter(r.length - 1)}${barisSedia}`), values: [r] });
    } else {
      baru.push([data.murid_id, data.tingkatan, data.kelas_id, ...subjCols.map((k) => { const v = nilai(k); return v === undefined ? '' : v; })]);
    }
  }
  if (baru.length) {
    await db.ensureRows({ [e.tab]: seterusnya + baru.length });
    upd.push({ range: a1(e.tab, `A${seterusnya}:${colLetter(baru[0].length - 1)}${seterusnya + baru.length - 1}`), values: baru });
  }
  await db.batchUpdateValues(upd);
  const versi = await bumpVersion(env, db, ver);
  await db.append('LOG', [[nowIso, actor, 'MARKAH_SIMPAN', e.exam_id, `${hasil.length} murid (${bilGanti} diganti)`]]);
  return { disimpan: hasil.length, baru: baru.length, diganti: bilGanti, versi };
}

// ---------- ulasan guru kelas (F-10) ----------
/** body: { versi, rows:[{murid_id, teks}] }. teks kosong = buang ulasan. Dibenarkan walaupun peperiksaan dikunci (bukan markah). */
export async function saveComments(env, db, actor, examId, body, nowIso) {
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) throw bad('Tiada ulasan untuk disimpan');
  if (rows.length > MAX_ROWS) throw bad(`Maksimum ${MAX_ROWS} ulasan sekali simpan`);
  const ver = await assertVersion(db, body.versi);
  const core = await readCore(db);
  const e = findExam(core.exams, examId);
  const ada = new Set((await db.getValues(a1(e.tab, 'A2:A'))).map((r) => norm(r[0])).filter(Boolean));
  const baru = new Map();
  const ralat = [];
  rows.forEach((r, i) => {
    const id = norm(r.murid_id);
    const teks = norm(r.teks).replace(/\s+/g, ' ');
    if (!ada.has(id)) ralat.push({ baris: i + 1, mesej: 'Murid tiada dalam peperiksaan ini' });
    else if (teks.length > 300) ralat.push({ baris: i + 1, mesej: 'Ulasan maksimum 300 aksara' });
    else if (/[\u0000-\u001f]/.test(teks)) ralat.push({ baris: i + 1, mesej: 'Aksara tak sah' });
    else baru.set(id, teks);
  });
  if (ralat.length) throw Object.assign(new HttpError(400, `${ralat.length} ralat dijumpai. Tiada ulasan disimpan.`, 'VALIDASI'), { ralat });
  const lama = await db.getValues(a1('ULASAN_MURID', 'A1:C'));
  const kekal = lama.slice(1).filter((r) => norm(r[0]) && !(norm(r[0]) === e.exam_id && baru.has(norm(r[1]))));
  const semua = [...kekal, ...[...baru].filter(([, t]) => t).map(([id, t]) => [e.exam_id, id, t])];
  await db.ensureRows({ ULASAN_MURID: semua.length + 1 });
  if (semua.length) await db.batchUpdateValues([{ range: a1('ULASAN_MURID', `A2:C${semua.length + 1}`), values: semua }]);
  if (lama.length - 1 > semua.length) await db.clear([a1('ULASAN_MURID', `A${semua.length + 2}:C${lama.length + 1}`)]);
  const versi = await bumpVersion(env, db, ver);
  await db.append('LOG', [[nowIso, actor, 'ULASAN_SIMPAN', e.exam_id, `${baru.size} murid`]]);
  return { disimpan: baru.size, versi };
}

// ---------- import tahun lalu (Trend Tahunan) ----------
/**
 * Import satu peperiksaan tahun lepas dalam satu langkah: cipta peperiksaan, murid baharu (status TAMAT) jika KP belum ada,
 * enrolmen tahun berkenaan, dan markah. Semua disahkan dahulu; tiada apa ditulis jika ada ralat.
 * body: { versi, tahun, nama, tarikh?, kaedah_rank?, subjek:[kod], skala:{tingkatan:skema_id}, rows:[{no_kp,nama,kelas,jantina?,marks:{kod:raw}}] }
 */
export async function imporSejarah(env, db, actor, body, nowIso) {
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) throw bad('Tiada baris untuk diimport');
  if (rows.length > MAX_ROWS) throw bad(`Maksimum ${MAX_ROWS} baris sekali import`);
  await assertVersion(db, body.versi);
  const [d, core] = await Promise.all([readAll(db), readCore(db)]);
  const tahun = norm(body.tahun);
  const semasa = norm(core.meta.tahun_semasa?.nilai);
  if (!/^\d{4}$/.test(tahun)) throw bad('Tahun tak sah');
  if (semasa && Number(tahun) >= Number(semasa)) throw bad(`Import tahun lalu hanya untuk tahun sebelum ${semasa}. Guna Import Markah biasa untuk tahun semasa.`);
  const nama = validateNama(body.nama);
  if (core.exams.some((e) => e.tahun === tahun && e.nama.toLowerCase() === nama.toLowerCase())) throw conflict(`Peperiksaan "${nama}" ${tahun} sudah wujud.`, 'WUJUD');

  const muridByKp = new Map(d.murid.map((m) => [normalizeKp(m.no_kp), m]));
  const muridById = new Map(d.murid.map((m) => [m.murid_id, m]));
  const enrol = new Map(d.enrol.filter((e) => e.tahun === tahun).map((e) => [e.murid_id, { tingkatan: e.tingkatan, kelas_id: e.kelas_id }]));
  let maxId = Math.max(0, ...d.murid.map((m) => Number(m.murid_id.slice(1)) || 0));
  const muridBaru = []; const enrolBaru = []; const ralat = [];
  const tingkatan = new Set();
  const tambahRalat = (i, mesej) => ralat.push({ baris: i + 1, mesej });
  const dilihat = new Map();
  rows.forEach((r, i) => {
    const kp = normalizeKp(r.no_kp);
    const e = kpError(kp);
    if (e) return tambahRalat(i, e);
    if (dilihat.has(kp)) return tambahRalat(i, `No. KP berulang dalam paste (sama dengan baris ${dilihat.get(kp) + 1})`);
    dilihat.set(kp, i);
    const kelas = resolveKelas(r.kelas, d.kelas);
    let m = muridByKp.get(kp);
    if (!m) {
      const n = squash(r.nama);
      if (!n) return tambahRalat(i, 'Murid belum ada dalam sistem: lajur NAMA diperlukan');
      if (n.length > MAX_NAMA || /[\u0000-\u001f]/.test(n)) return tambahRalat(i, 'Nama tak sah');
      const j = ['L', 'P'].includes(String(r.jantina || '').toUpperCase()) ? String(r.jantina).toUpperCase() : jantinaDariKp(kp);
      if (!j) return tambahRalat(i, 'Jantina diperlukan (nombor pasport)');
      m = { murid_id: `M${String(++maxId).padStart(6, '0')}`, no_kp: kp, nama: n, jantina: j, status: 'TAMAT' };
      muridByKp.set(kp, m); muridById.set(m.murid_id, m); muridBaru.push(m);
    }
    if (!enrol.has(m.murid_id)) {
      if (!kelas) return tambahRalat(i, r.kelas ? `Kelas "${r.kelas}" tak dijumpai. Tambah kelas di Tetapan dahulu.` : 'Kelas diperlukan untuk tahun ini');
      enrol.set(m.murid_id, { tingkatan: kelas.tingkatan, kelas_id: kelas.kelas_id });
      enrolBaru.push([tahun, m.murid_id, kelas.tingkatan, kelas.kelas_id, 'MASUK']);
    }
    tingkatan.add(Number(enrol.get(m.murid_id).tingkatan));
  });
  if (ralat.length) throw Object.assign(new HttpError(400, `${ralat.length} ralat dijumpai. Tiada data disimpan.`, 'VALIDASI'), { ralat: ralat.slice(0, 100) });

  const st = validateStruktur({ tingkatan: [...tingkatan].sort(), subjek: body.subjek, skala: body.skala }, core);
  const ctx = {
    exam: { tahun, ...st }, muridByKp, muridById, enrol, sedia: new Set(),
    subjekTingkatan: new Map(core.subjek.map((s) => [s.kod, new Set(s.tingkatan)])),
  };
  const hasil = validateMarkRows(rows.map((r) => ({ no_kp: r.no_kp, marks: r.marks })), ctx);
  const ralatMarkah = hasil.flatMap((x, i) => x.ralat.map((mesej) => ({ baris: i + 1, mesej })));
  if (ralatMarkah.length) throw Object.assign(new HttpError(400, `${ralatMarkah.length} ralat dijumpai. Tiada data disimpan.`, 'VALIDASI'), { ralat: ralatMarkah.slice(0, 100) });

  // Tulis: peperiksaan > murid + enrolmen > markah > terbit. Pengesahan di atas menjadikan kegagalan separuh jalan jarang berlaku.
  const c1 = await createExam(env, db, actor, { versi: body.versi, tahun, nama, tarikh: body.tarikh, kaedah_rank: body.kaedah_rank, tingkatan: st.tingkatan, subjek: st.subjek, skala: st.skala }, nowIso);
  let versi = c1.versi;
  if (muridBaru.length || enrolBaru.length) {
    const ver = await assertVersion(db, versi);
    const mStart = Math.max(d.muridLen, 1) + 1; const eStart = Math.max(d.enrolLen, 1) + 1;
    await db.ensureRows({ MURID: mStart + muridBaru.length, ENROLMEN: eStart + enrolBaru.length });
    const tulis = [];
    if (muridBaru.length) tulis.push({ range: a1('MURID', `A${mStart}`), values: muridBaru.map((m) => [m.murid_id, m.no_kp, m.nama, m.jantina, m.status]) });
    if (enrolBaru.length) tulis.push({ range: a1('ENROLMEN', `A${eStart}`), values: enrolBaru });
    await db.batchUpdateValues(tulis);
    versi = await bumpVersion(env, db, ver);
  }
  const mk = await saveMarks(env, db, actor, c1.exam.exam_id, { versi, rows: rows.map((r) => ({ no_kp: r.no_kp, marks: r.marks })) }, nowIso);
  const t = await updateExam(env, db, actor, { versi: mk.versi, exam_id: c1.exam.exam_id, status: 'TERBIT' }, nowIso);
  await db.append('LOG', [[nowIso, actor, 'IMPOR_SEJARAH', c1.exam.exam_id, `${nama} ${tahun}: ${rows.length} murid (${muridBaru.length} baharu, ditanda TAMAT)`]]);
  return { exam: t.exam, murid: rows.length, murid_baru: muridBaru.length, versi: t.versi };
}
