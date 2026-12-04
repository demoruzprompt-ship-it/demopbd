// F-12 Buka Tahun Baru: naik tingkatan dengan preview dan pengesahan. Rekod ENROLMEN lama tak diubah.
import { HttpError } from '../util.js';
import { a1 } from '../db.js';
import { assertVersion, bumpVersion } from './meta.js';
import { readAll } from './students.js';

const norm = (v) => String(v ?? '').trim();
const bad = (m) => new HttpError(400, m, 'VALIDASI');
const TINDAKAN = ['NAIK', 'MENGULANG', 'PINDAH', 'TAMAT'];
const MAX_TING = 5;

const tahunDari = (d) => norm(d.meta.tahun_semasa?.nilai) || String(new Date().getFullYear());

/** Cadang: T1-4 naik, T5 tamat; kelas sasaran = kelas aktif tingkatan baharu yang sama nama. */
export async function previewTahun(db) {
  const d = await readAll(db);
  const semasa = tahunDari(d);
  const sasaran = String(Number(semasa) + 1);
  const kelasById = new Map(d.kelas.map((k) => [k.kelas_id, k]));
  const enSemasa = new Map(d.enrol.filter((e) => e.tahun === semasa).map((e) => [e.murid_id, e]));
  const sudahAda = d.enrol.filter((e) => e.tahun === sasaran).length;
  const murid = [];
  for (const m of d.murid) {
    const e = enSemasa.get(m.murid_id);
    if (!e || m.status !== 'AKTIF') continue;
    const k = kelasById.get(e.kelas_id);
    let tindakan = 'NAIK'; let tingkatan = e.tingkatan + 1; let kelas_id = '';
    if (e.tingkatan >= MAX_TING) { tindakan = 'TAMAT'; tingkatan = null; }
    else kelas_id = d.kelas.find((x) => x.aktif && x.tingkatan === tingkatan && k && x.nama.toLowerCase() === k.nama.toLowerCase())?.kelas_id || '';
    murid.push({ murid_id: m.murid_id, nama: m.nama, tingkatan: e.tingkatan, kelas_id: e.kelas_id, usul: { tindakan, tingkatan, kelas_id } });
  }
  return {
    versi: Number(d.meta.data_version?.nilai || 1), tahun_semasa: semasa, tahun_sasaran: sasaran, sudah_ada: sudahAda,
    kelas: d.kelas.filter((k) => k.aktif), murid,
  };
}

/** body: { versi, tahun_sasaran, sahkan_tahun, rows:[{murid_id, tindakan, kelas_id?}] }. Semua-atau-tiada, selamat diulang (menimpa enrolmen sasaran). */
export async function commitTahun(env, db, actor, body, nowIso) {
  const ver = await assertVersion(db, body.versi);
  const d = await readAll(db);
  const semasa = tahunDari(d);
  const sasaran = String(Number(semasa) + 1);
  if (norm(body.tahun_sasaran) !== sasaran) throw bad(`Tahun sasaran mesti ${sasaran}`);
  if (norm(body.sahkan_tahun) !== sasaran) throw bad(`Taip ${sasaran} untuk mengesahkan`);
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) throw bad('Tiada murid untuk diproses');
  const kelasById = new Map(d.kelas.map((k) => [k.kelas_id, k]));
  const enSemasa = new Map(d.enrol.filter((e) => e.tahun === semasa).map((e) => [e.murid_id, e]));
  const muridById = new Map(d.murid.map((m) => [m.murid_id, m]));
  const wajib = new Set(d.murid.filter((m) => m.status === 'AKTIF' && enSemasa.has(m.murid_id)).map((m) => m.murid_id));
  const ralat = [];
  const dilihat = new Set();
  const plan = [];
  rows.forEach((r, i) => {
    const id = norm(r.murid_id);
    const err = (mesej) => ralat.push({ baris: i + 1, mesej });
    const m = muridById.get(id); const e = enSemasa.get(id);
    if (!m || !e) return err('Murid tiada enrolmen tahun semasa');
    if (dilihat.has(id)) return err('Murid berulang');
    dilihat.add(id);
    const t = norm(r.tindakan);
    if (!TINDAKAN.includes(t)) return err('Tindakan tak sah');
    if (t === 'TAMAT' && e.tingkatan < MAX_TING) return err('Hanya murid Tingkatan 5 boleh ditanda tamat');
    if (t === 'NAIK' && e.tingkatan >= MAX_TING) return err('Murid Tingkatan 5 tak boleh naik');
    if (t === 'NAIK' || t === 'MENGULANG') {
      const ting = t === 'NAIK' ? e.tingkatan + 1 : e.tingkatan;
      const k = kelasById.get(norm(r.kelas_id));
      if (!k || !k.aktif) return err('Pilih kelas sasaran yang aktif');
      if (k.tingkatan !== ting) return err(`Kelas mesti Tingkatan ${ting}`);
      plan.push({ m, t, tingkatan: ting, kelas_id: k.kelas_id });
    } else plan.push({ m, t });
  });
  const tertinggal = [...wajib].filter((id) => !dilihat.has(id)).length;
  if (tertinggal) ralat.push({ baris: 0, mesej: `${tertinggal} murid aktif belum ditentukan` });
  if (ralat.length) throw Object.assign(new HttpError(400, `${ralat.length} ralat dijumpai. Tiada apa diubah.`, 'VALIDASI'), { ralat: ralat.slice(0, 100) });

  const sedia = new Map(d.enrol.filter((e) => e.tahun === sasaran).map((e) => [e.murid_id, e]));
  const upd = [];
  const baru = [];
  const kekal = new Set(plan.filter((p) => p.kelas_id).map((p) => p.m.murid_id));
  for (const p of plan) {
    if (p.kelas_id) {
      const baris = [sasaran, p.m.murid_id, p.tingkatan, p.kelas_id, p.t === 'NAIK' ? 'NAIK' : 'MENGULANG'];
      const s = sedia.get(p.m.murid_id);
      if (s) upd.push({ range: a1('ENROLMEN', `A${s.row}:E${s.row}`), values: [baris] });
      else baru.push(baris);
    } else {
      upd.push({ range: a1('MURID', `E${p.m.row}`), values: [[p.t === 'TAMAT' ? 'TAMAT' : 'PINDAH']] });
    }
  }
  // Enrolmen sasaran sedia ada bagi murid yang kini PINDAH/TAMAT dibuang supaya tiada rekod hantu.
  const buang = [...sedia.values()].filter((s) => plan.some((p) => p.m.murid_id === s.murid_id && !kekal.has(s.murid_id)));
  for (const s of buang) upd.push({ range: a1('ENROLMEN', `A${s.row}:E${s.row}`), values: [['', '', '', '', '']] });
  if (baru.length) {
    await db.ensureRows({ ENROLMEN: d.enrolLen + baru.length + 1 });
    upd.push({ range: a1('ENROLMEN', `A${d.enrolLen + 1}:E${d.enrolLen + baru.length}`), values: baru });
  }
  upd.push({ range: a1('META', `B${d.meta.tahun_semasa.row}`), values: [[sasaran]] });
  await db.batchUpdateValues(upd);
  const versi = await bumpVersion(env, db, ver);
  const ringkas = plan.reduce((a, p) => ({ ...a, [p.t]: (a[p.t] || 0) + 1 }), {});
  await db.append('LOG', [[nowIso, actor, 'TAHUN_BARU', sasaran, Object.entries(ringkas).map(([k, v]) => `${k} ${v}`).join(', ')]]);
  return { tahun: sasaran, ringkas, versi };
}
