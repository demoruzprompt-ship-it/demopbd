// F-14 Export CSV dan backup JSON; F-16 paparan log; muat semula cache.
import { HttpError } from '../util.js';
import { a1 } from '../db.js';
import { bina } from '../../public/shared/analisis.js';
import { bumpVersion, assertVersion } from './meta.js';
import { getExamData } from './examdata.js';
import { readAll } from './students.js';

const norm = (v) => String(v ?? '').trim();

/** Sel CSV: tutup petikan, dan neutralkan formula (=,+,-,@) supaya Excel tak menjalankannya. */
export function csvSel(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const csv = (rows) => `﻿${rows.map((r) => r.map(csvSel).join(',')).join('\r\n')}\r\n`;

export function failCsv(nama, kandungan) {
  return new Response(kandungan, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nama}"`, 'Cache-Control': 'no-store' } });
}

export async function exportCsv(env, db, jenis, { now }) {
  if (jenis === 'murid') {
    const d = await readAll(db);
    const tahun = norm(d.meta.tahun_semasa?.nilai);
    const en = new Map(d.enrol.filter((e) => e.tahun === tahun).map((e) => [e.murid_id, e]));
    const kelas = new Map(d.kelas.map((k) => [k.kelas_id, `${k.tingkatan} ${k.nama}`]));
    const rows = [['murid_id', 'no_kp', 'nama', 'jantina', 'status', 'tahun', 'tingkatan', 'kelas'], ...d.murid.map((m) => { const e = en.get(m.murid_id); return [m.murid_id, m.no_kp, m.nama, m.jantina, m.status, e ? tahun : '', e?.tingkatan ?? '', e ? kelas.get(e.kelas_id) || e.kelas_id : '']; })];
    return failCsv(`murid-${tahun}.csv`, csv(rows));
  }
  const m = /^exam-(E\d{4}_\d{2,})$/.exec(jenis);
  if (!m) throw new HttpError(404, 'Jenis export tak dikenali', 'TIADA');
  const data = await getExamData(env, db, m[1], { admin: true, now });
  const list = bina(data);
  const kod = data.subjek.map((s) => s.kod);
  const rows = [['no_kp', 'nama', 'jantina', 'kelas', ...kod, ...kod.map((k) => `${k} G`), 'jumlah', 'purata', 'gp', 'keputusan', 'kedudukan_kelas', 'kedudukan_tingkatan', 'kategori'],
    ...list.map((s) => [s.no_kp, s.nama, s.jantina, s.kelas, ...kod.map((k) => (s.marks[k] ?? '')), ...kod.map((k) => s.gred[k]?.gred ?? ''), s.jumlah, s.purata == null ? '' : s.purata.toFixed(2), s.gp == null ? '' : s.gp.toFixed(2), s.ls === true ? 'LS' : s.ls === false ? 'TLS' : '', s.rankKelas ?? '', s.rankTing ?? '', s.kategori])];
  return failCsv(`${m[1]}.csv`, csv(rows));
}

/** Salinan penuh semua tab sebagai JSON. */
export async function backup(env, db, actor, nowIso) {
  const sheets = await db.listSheets();
  const tab = {};
  const hasil = await db.batchGet(sheets.map((s) => a1(s.title, 'A1:ZZ')));
  sheets.forEach((s, i) => { tab[s.title] = hasil[i]; });
  await db.append('LOG', [[nowIso, actor, 'BACKUP', '', `${sheets.length} tab`]]);
  const kandungan = JSON.stringify({ format: 'saps-backup', versi_format: 1, dicipta: nowIso, tab });
  return new Response(kandungan, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="saps-backup-${nowIso.slice(0, 10)}.json"`, 'Cache-Control': 'no-store' } });
}

/** Log terkini dahulu. Hanya medan dalam BSD; log tak pernah simpan KP atau markah. */
export async function listLogs(db, { q = '', tindakan = '', offset = 0, limit = 100 }) {
  const rows = (await db.getValues(a1('LOG', 'A1:E'))).slice(1).filter((r) => norm(r[0]));
  const semua = rows.map((r) => ({ masa: norm(r[0]), email: norm(r[1]), tindakan: norm(r[2]), rujukan: norm(r[3]), ringkasan: norm(r[4]) })).reverse();
  const cari = norm(q).toLowerCase();
  const tapis = semua.filter((l) => (!tindakan || l.tindakan === tindakan) && (!cari || `${l.email} ${l.rujukan} ${l.ringkasan}`.toLowerCase().includes(cari)));
  const o = Math.max(0, Number(offset) || 0); const n = Math.min(200, Math.max(1, Number(limit) || 100));
  return { jumlah: tapis.length, tindakan: [...new Set(semua.map((l) => l.tindakan))].sort(), log: tapis.slice(o, o + n) };
}

/** Muat semula cache: naikkan versi data supaya semua cache lama tak dipakai (BSD seksyen 1). */
export async function muatSemulaCache(env, db, actor, body, nowIso) {
  const ver = await assertVersion(db, body.versi);
  const versi = await bumpVersion(env, db, ver);
  await db.append('LOG', [[nowIso, actor, 'CACHE_MUAT_SEMULA', '', '']]);
  return { versi };
}
