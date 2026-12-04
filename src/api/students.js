// F-04: Urus murid. MURID simpan identiti; ENROLMEN simpan kelas setiap tahun.
import { HttpError } from '../util.js';
import { a1 } from '../db.js';
import { assertVersion, bumpVersion, parseMeta } from './meta.js';
import { jantinaDariKp, kpError, normJantina, normalizeKp, squash, validateRows, MAX_NAMA } from '../../public/shared/murid.js';

const norm = (v) => String(v ?? '').trim();
const bad = (m) => new HttpError(400, m, 'VALIDASI');
const NOTA = ['MASUK', 'NAIK', 'MENGULANG'];
const STATUS = ['AKTIF', 'PINDAH', 'TAMAT'];
const MAX_BATCH = 500;

const parseKelas = (rows) => rows.slice(1).filter((r) => norm(r[0])).map((r) => ({ kelas_id: norm(r[0]), tingkatan: Number(r[1]), nama: norm(r[2]), kod: norm(r[3]), guru_kelas: norm(r[4]), aktif: norm(r[5]) !== 'TIDAK' }));
const parseMurid = (rows) => rows.map((r, i) => ({ r, row: i + 1 })).slice(1).filter(({ r }) => norm(r[0])).map(({ r, row }) => ({ murid_id: norm(r[0]), no_kp: norm(r[1]), nama: norm(r[2]), jantina: norm(r[3]), status: norm(r[4]), row }));
const parseEnrol = (rows) => rows.map((r, i) => ({ r, row: i + 1 })).slice(1).filter(({ r }) => norm(r[0])).map(({ r, row }) => ({ tahun: norm(r[0]), murid_id: norm(r[1]), tingkatan: Number(r[2]), kelas_id: norm(r[3]), nota: norm(r[4]), row }));

export async function readAll(db) {
  const [meta, murid, enrol, kelas] = await db.batchGet([a1('META', 'A1:B'), a1('MURID', 'A1:E'), a1('ENROLMEN', 'A1:E'), a1('KELAS', 'A1:F')]);
  return { meta: parseMeta(meta), murid: parseMurid(murid), enrol: parseEnrol(enrol), kelas: parseKelas(kelas), muridLen: murid.length, enrolLen: enrol.length };
}

const tahunSemasa = (meta) => norm(meta.tahun_semasa?.nilai) || String(new Date().getFullYear());

export async function listStudents(db, tahunQ) {
  const d = await readAll(db);
  const tahun = norm(tahunQ) || tahunSemasa(d.meta);
  if (!/^\d{4}$/.test(tahun)) throw bad('Tahun tak sah');
  const en = new Map(d.enrol.filter((e) => e.tahun === tahun).map((e) => [e.murid_id, e]));
  const murid = d.murid.map(({ row, ...m }) => {
    const e = en.get(m.murid_id);
    return { ...m, tingkatan: e?.tingkatan ?? null, kelas_id: e?.kelas_id ?? null, nota: e?.nota ?? null };
  });
  return { versi: Number(d.meta.data_version?.nilai || 1), tahun, tahun_semasa: tahunSemasa(d.meta), murid };
}

/** Tambah murid pukal. Semua-atau-tiada: jika ada ralat, tiada apa ditulis. */
export async function addStudents(env, db, actor, body, nowIso) {
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) throw bad('Tiada baris untuk disimpan');
  if (rows.length > MAX_BATCH) throw bad(`Maksimum ${MAX_BATCH} baris sekali simpan`);
  const nota = NOTA.includes(body.nota) ? body.nota : 'MASUK';
  const ver = await assertVersion(db, body.versi);
  const d = await readAll(db);
  const tahun = norm(body.tahun) || tahunSemasa(d.meta);
  if (!/^\d{4}$/.test(tahun)) throw bad('Tahun tak sah');
  const existingKp = new Set(d.murid.map((m) => normalizeKp(m.no_kp)));
  const result = validateRows(rows.map((r) => ({ no_kp: r.no_kp, nama: r.nama, jantina: r.jantina, kelas_id: r.kelas_id })), { kelasList: d.kelas, existingKp });
  const ralat = result.flatMap((x, i) => x.ralat.map((mesej) => ({ baris: i + 1, mesej })));
  if (ralat.length) throw Object.assign(new HttpError(400, `${ralat.length} ralat dijumpai. Tiada data disimpan.`, 'VALIDASI'), { ralat: ralat.slice(0, 100) });

  let maxId = Math.max(0, ...d.murid.map((m) => Number(m.murid_id.slice(1)) || 0));
  const muridRows = [];
  const enrolRows = [];
  for (const { data } of result) {
    const id = `M${String(++maxId).padStart(6, '0')}`;
    muridRows.push([id, data.no_kp, data.nama, data.jantina, 'AKTIF']);
    enrolRows.push([tahun, id, data.tingkatan, data.kelas_id, nota]);
  }
  // Satu panggilan values:batchUpdate untuk kedua-dua tab supaya tak tinggal rekod separuh
  const mStart = Math.max(d.muridLen, 1) + 1;
  const eStart = Math.max(d.enrolLen, 1) + 1;
  await db.ensureRows({ MURID: mStart + muridRows.length, ENROLMEN: eStart + enrolRows.length });
  await db.batchUpdateValues([
    { range: a1('MURID', `A${mStart}`), values: muridRows },
    { range: a1('ENROLMEN', `A${eStart}`), values: enrolRows },
  ]);
  const versi = await bumpVersion(env, db, ver);
  await db.append('LOG', [[nowIso, actor, 'MURID_TAMBAH', tahun, `${muridRows.length} murid (${nota})`]]);
  return { ditambah: muridRows.length, versi };
}

/** Ubah nama/jantina/status/no_kp, atau tukar kelas pada tahun yang diberi. */
export async function updateStudent(env, db, actor, body, nowIso) {
  const ver = await assertVersion(db, body.versi);
  const d = await readAll(db);
  const m = d.murid.find((x) => x.murid_id === norm(body.murid_id));
  if (!m) throw new HttpError(404, 'Murid tak dijumpai', 'TIADA');
  const next = { ...m };
  const changes = [];
  if (body.nama !== undefined) {
    next.nama = squash(body.nama);
    if (!next.nama || next.nama.length > MAX_NAMA || /[\u0000-\u001f]/.test(next.nama)) throw bad('Nama tak sah');
  }
  if (body.jantina !== undefined) {
    next.jantina = normJantina(body.jantina);
    if (!next.jantina) throw bad('Jantina mesti L atau P');
  }
  if (body.status !== undefined) {
    if (!STATUS.includes(body.status)) throw bad('Status tak sah');
    next.status = body.status;
  }
  if (body.no_kp !== undefined) {
    const kp = normalizeKp(body.no_kp);
    const e = kpError(kp);
    if (e) throw bad(e);
    if (d.murid.some((x) => x.murid_id !== m.murid_id && normalizeKp(x.no_kp) === kp)) throw new HttpError(409, 'No. KP sudah wujud pada murid lain', 'DUPLIKAT');
    next.no_kp = kp;
    if (body.jantina === undefined && !normJantina(m.jantina)) next.jantina = jantinaDariKp(kp) || m.jantina;
  }
  for (const k of ['nama', 'jantina', 'status', 'no_kp']) if (next[k] !== m[k]) changes.push(k);

  const upd = [];
  if (changes.length) upd.push({ range: a1('MURID', `B${m.row}:E${m.row}`), values: [[next.no_kp, next.nama, next.jantina, next.status]] });
  if (body.kelas_id !== undefined) {
    const tahun = norm(body.tahun) || tahunSemasa(d.meta);
    const kelas = d.kelas.find((k) => k.kelas_id === body.kelas_id);
    if (!kelas || !kelas.aktif) throw bad('Kelas tak sah atau tak aktif');
    const en = d.enrol.find((e) => e.tahun === tahun && e.murid_id === m.murid_id);
    if (!en) throw new HttpError(404, `Murid ini tiada enrolmen tahun ${tahun}`, 'TIADA');
    if (en.kelas_id !== kelas.kelas_id) {
      upd.push({ range: a1('ENROLMEN', `C${en.row}:D${en.row}`), values: [[kelas.tingkatan, kelas.kelas_id]] });
      changes.push(`kelas ${en.kelas_id}>${kelas.kelas_id}`);
    }
  }
  if (!changes.length) return { versi: ver.cur };
  await db.batchUpdateValues(upd);
  const versi = await bumpVersion(env, db, ver);
  await db.append('LOG', [[nowIso, actor, 'MURID_UBAH', m.murid_id, changes.join(', ')]]);
  return { versi };
}
