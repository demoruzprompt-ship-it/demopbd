// F-03: Tetapan. GET baca semua (cache ikut versi); PUT /api/settings/:jenis ganti satu jenis.
import { HttpError } from '../util.js';
import { a1 } from '../db.js';
import { TABS } from '../schema.js';
import { assertVersion, bumpVersion, getVersion } from './meta.js';

const norm = (v) => String(v ?? '').trim();
const bad = (m) => new HttpError(400, m, 'VALIDASI');
const conflict = (m, kod = 'KONFLIK') => new HttpError(409, m, kod);
const pad = (n, w = 3) => String(n).padStart(w, '0');
const num = (v) => (norm(v) === '' ? NaN : Number(v));
export const JENIS = ['sekolah', 'subjek', 'kelas', 'skala', 'aturan', 'ulasan'];
const SEKOLAH_KEYS = ['nama_sekolah', 'logo_url', 'motto', 'nama_pengetua', 'nama_su_peperiksaan'];

const jsonSafe = (s) => { try { return JSON.parse(s); } catch { return null; } };
const rowsOf = (rows) => rows.slice(1).filter((r) => r.some((c) => norm(c) !== ''));

// ---------- pembacaan ----------
function parse(r) {
  const [tet, sub, kel, ska, atu, ulu, pep] = r;
  const sekolah = Object.fromEntries(SEKOLAH_KEYS.map((k) => [k, '']));
  for (const [k, v] of rowsOf(tet)) if (SEKOLAH_KEYS.includes(norm(k))) sekolah[norm(k)] = norm(v);
  const subjek = rowsOf(sub).map((x) => ({ kod: norm(x[0]), nama: norm(x[1]), tingkatan: norm(x[2]).split(',').map((t) => Number(t)).filter(Boolean), susunan: Number(x[3]) || 0, aktif: norm(x[4]) !== 'TIDAK' }));
  const kelas = rowsOf(kel).map((x) => ({ kelas_id: norm(x[0]), tingkatan: Number(x[1]), nama: norm(x[2]), kod: norm(x[3]), guru_kelas: norm(x[4]), aktif: norm(x[5]) !== 'TIDAK' }));
  const skemaMap = new Map();
  for (const x of rowsOf(ska)) {
    const id = norm(x[0]);
    if (!skemaMap.has(id)) skemaMap.set(id, []);
    skemaMap.get(id).push({ gred: norm(x[1]), min: Number(x[2]), mata: Number(x[3]), lulus: norm(x[4]) === 'YA' ? 'YA' : 'TIDAK' });
  }
  const skala = [...skemaMap].map(([skema_id, gred]) => ({ skema_id, gred: gred.sort((a, b) => b.min - a.min) }));
  const aturan = rowsOf(atu).map((x) => ({ kategori: norm(x[0]), jenis_syarat: norm(x[1]), nilai: norm(x[2]), susunan: Number(x[3]) || 0, teks_cadangan: norm(x[4]) }));
  const ulasan = rowsOf(ulu).map((x) => ({ ulasan_id: norm(x[0]), teks: norm(x[1]), susunan: Number(x[2]) || 0 }));
  const peperiksaan = rowsOf(pep).map((x) => ({ exam_id: norm(x[0]), subjek: norm(x[4]).split(',').map(norm).filter(Boolean), skala: jsonSafe(norm(x[5])) || {}, status: norm(x[7]) }));
  return { sekolah, subjek, kelas, skala, aturan, ulasan, peperiksaan };
}

const TAB_RANGES = ['TETAPAN', 'SUBJEK', 'KELAS', 'SKALA_GRED', 'ATURAN', 'ULASAN', 'PEPERIKSAAN'].map((t) => a1(t, 'A1:Z'));
const readParsed = async (db) => parse(await db.batchGet(TAB_RANGES));

function skemaStatus(peperiksaan) {
  const dipakai = new Set();
  const terkunci = new Set();
  for (const e of peperiksaan) for (const id of Object.values(e.skala)) { dipakai.add(id); if (e.status === 'DIKUNCI') terkunci.add(id); }
  return { dipakai, terkunci };
}

/** fresh = baca terus (admin, dan selepas simpan) supaya versi yang dipapar tak lapuk akibat cache. */
export async function getSettings(env, db, { now, fresh = false } = {}) {
  const versi = await getVersion(env, db, { now, fresh });
  const ck = `v${versi}:settings`;
  if (env.CACHE && !fresh) {
    const c = await env.CACHE.get(ck, 'json');
    if (c) return c;
  }
  const p = await readParsed(db);
  const { terkunci } = skemaStatus(p.peperiksaan);
  const out = { versi, sekolah: p.sekolah, subjek: p.subjek, kelas: p.kelas, skala: p.skala, aturan: p.aturan, ulasan: p.ulasan, skema_terkunci: [...terkunci] };
  if (env.CACHE) await env.CACHE.put(ck, JSON.stringify(out), { expirationTtl: 3600 });
  return out;
}

// ---------- penulisan ----------
async function replaceRows(db, tab, rows, oldCount) {
  const width = TABS[tab].length;
  const end = (n) => `${String.fromCharCode(64 + width)}${n}`;
  await db.ensureRows({ [tab]: rows.length + 1 });
  if (rows.length) await db.batchUpdateValues([{ range: a1(tab, `A2:${end(rows.length + 1)}`), values: rows }]);
  if (oldCount > rows.length) await db.clear([a1(tab, `A${rows.length + 2}:${end(oldCount + 1)}`)]);
}

function validateSekolah(b) {
  const out = {};
  for (const k of SEKOLAH_KEYS) {
    const v = norm(b[k]);
    if (v.length > 200) throw bad(`${k} terlalu panjang (maks 200)`);
    if (/[\u0000-\u001f]/.test(v)) throw bad(`${k} mengandungi aksara tak sah`);
    out[k] = v;
  }
  if (out.logo_url && !/^(https:\/\/[^\s"'<>]+|\/[A-Za-z0-9._\/-]+)$/.test(out.logo_url)) throw bad('logo_url mesti pautan https:// atau laluan fail seperti /logo.png');
  return out;
}

function validateSubjek(list, cur, exams) {
  if (!Array.isArray(list) || !list.length) throw bad('Senarai subjek kosong');
  if (list.length > 60) throw bad('Terlalu banyak subjek (maks 60)');
  const seen = new Set();
  const rows = list.map((s, i) => {
    const kod = norm(s.kod).toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9 ._-]{0,11}$/.test(kod)) throw bad(`Kod subjek baris ${i + 1} tak sah (maks 12 aksara, huruf besar/nombor)`);
    if (seen.has(kod)) throw bad(`Kod subjek berulang: ${kod}`);
    seen.add(kod);
    const nama = norm(s.nama);
    if (!nama || nama.length > 80) throw bad(`Nama subjek ${kod} tak sah`);
    const t = [...new Set((s.tingkatan || []).map(Number))].filter((x) => x >= 1 && x <= 5).sort();
    if (!t.length) throw bad(`Subjek ${kod}: pilih sekurang-kurangnya satu tingkatan`);
    return [kod, nama, t.join(','), i + 1, s.aktif === false ? 'TIDAK' : 'YA'];
  });
  const guna = new Set(exams.flatMap((e) => e.subjek));
  for (const s of cur) if (!seen.has(s.kod) && guna.has(s.kod)) throw conflict(`Subjek ${s.kod} sudah dipakai peperiksaan. Nyahaktifkan sahaja, jangan buang.`, 'DIPAKAI');
  return rows;
}

async function validateKelas(list, cur, db) {
  if (!Array.isArray(list)) throw bad('Format kelas tak sah');
  if (list.length > 200) throw bad('Terlalu banyak kelas (maks 200)');
  const known = new Map(cur.map((k) => [k.kelas_id, k]));
  let maxId = Math.max(0, ...cur.map((k) => Number(k.kelas_id.slice(1)) || 0));
  const kods = new Set();
  const rows = list.map((k, i) => {
    const t = Number(k.tingkatan);
    if (!Number.isInteger(t) || t < 1 || t > 5) throw bad(`Kelas baris ${i + 1}: tingkatan mesti 1 hingga 5`);
    const nama = norm(k.nama);
    const kod = norm(k.kod).toUpperCase();
    if (!nama || nama.length > 60) throw bad(`Kelas baris ${i + 1}: nama tak sah`);
    if (!/^[A-Z0-9]{1,10}$/.test(kod)) throw bad(`Kelas baris ${i + 1}: kod mesti 1 hingga 10 huruf/nombor tanpa ruang`);
    const dup = `${t}|${kod}`;
    if (kods.has(dup)) throw bad(`Kod kelas berulang dalam tingkatan ${t}: ${kod}`);
    kods.add(dup);
    const guru = norm(k.guru_kelas);
    if (guru.length > 80 || /[\u0000-\u001f]/.test(guru)) throw bad(`Kelas ${nama}: nama guru kelas tak sah`);
    let id = norm(k.kelas_id);
    if (id && !known.has(id)) throw bad(`kelas_id tak dikenali: ${id}`);
    if (!id) id = `K${pad(++maxId)}`;
    return [id, t, nama, kod, guru, k.aktif === false ? 'TIDAK' : 'YA'];
  });
  const ids = new Set(rows.map((r) => r[0]));
  const removed = cur.filter((k) => !ids.has(k.kelas_id));
  if (removed.length) {
    const used = new Set((await db.getValues(a1('ENROLMEN', 'D2:D'))).map((r) => norm(r[0])));
    const hit = removed.find((k) => used.has(k.kelas_id));
    if (hit) throw conflict(`Kelas ${hit.nama} sudah ada rekod murid. Nyahaktifkan sahaja, jangan buang.`, 'DIPAKAI');
  }
  return rows;
}

const canon = (gred) => JSON.stringify([...gred].sort((a, b) => b.min - a.min).map((g) => [g.gred, g.min, g.mata, g.lulus]));

function validateSkala(body, cur, exams) {
  const list = body.skema;
  if (!Array.isArray(list) || !list.length) throw bad('Senarai skema kosong');
  if (list.length > 20) throw bad('Terlalu banyak skema (maks 20)');
  const ids = new Set();
  const out = list.map((s) => {
    const id = norm(s.skema_id).toUpperCase();
    if (!/^[A-Z0-9_]{1,30}$/.test(id)) throw bad(`skema_id tak sah: "${s.skema_id}" (huruf besar, nombor, _ sahaja)`);
    if (ids.has(id)) throw bad(`skema_id berulang: ${id}`);
    ids.add(id);
    if (!Array.isArray(s.gred) || !s.gred.length || s.gred.length > 20) throw bad(`Skema ${id}: bilangan gred tak sah`);
    const gs = new Set();
    const mins = new Set();
    const gred = s.gred.map((g) => {
      const gr = norm(g.gred).toUpperCase();
      const min = num(g.min);
      const mata = num(g.mata);
      if (!/^[A-Z][A-Z+-]{0,2}$/.test(gr)) throw bad(`Skema ${id}: gred "${g.gred}" tak sah`);
      if (gs.has(gr)) throw bad(`Skema ${id}: gred ${gr} berulang`);
      gs.add(gr);
      if (!Number.isInteger(min) || min < 0 || min > 100) throw bad(`Skema ${id}, gred ${gr}: markah minimum mesti nombor bulat 0 hingga 100`);
      if (mins.has(min)) throw bad(`Skema ${id}: markah minimum ${min} berulang`);
      mins.add(min);
      if (!Number.isFinite(mata) || mata < 0 || mata > 20) throw bad(`Skema ${id}, gred ${gr}: mata mesti 0 hingga 20`);
      if (!['YA', 'TIDAK'].includes(g.lulus)) throw bad(`Skema ${id}, gred ${gr}: lulus mesti YA atau TIDAK`);
      return { gred: gr, min, mata, lulus: g.lulus };
    });
    if (!mins.has(0)) throw bad(`Skema ${id}: mesti ada gred dengan minimum 0 supaya semua markah ada gred`);
    return { skema_id: id, gred: gred.sort((a, b) => b.min - a.min) };
  });
  const { dipakai, terkunci } = skemaStatus(exams);
  for (const id of dipakai) if (!ids.has(id)) throw conflict(`Skema ${id} dipakai peperiksaan, tak boleh dibuang.`, 'DIPAKAI');
  for (const id of terkunci) {
    const lama = cur.find((c) => c.skema_id === id);
    const baru = out.find((c) => c.skema_id === id);
    if (lama && baru && canon(lama.gred) !== canon(baru.gred)) throw conflict(`Skema ${id} dipakai peperiksaan yang dikunci dan tak boleh diubah. Salin kepada skema baharu.`, 'SKEMA_TERKUNCI');
  }
  return out.flatMap((s) => s.gred.map((g, i) => [s.skema_id, g.gred, g.min, g.mata, g.lulus, i + 1]));
}

const ATURAN_JENIS = ['KUMPULAN_LEMAH', 'WAJIB_LULUS', 'LEMAH_MIN', 'LEMAH_ANTARA', 'NISBAH_A_MIN', 'NISBAH_CD_MIN', 'LAIN_LAIN'];

function validateAturan(list, cur, { skala, subjek }) {
  if (!Array.isArray(list)) throw bad('Format aturan tak sah');
  const pair = (r) => `${r.kategori}|${r.jenis_syarat}`;
  const need = new Set(cur.map(pair));
  const got = new Set(list.map(pair));
  if (need.size !== got.size || [...need].some((p) => !got.has(p)) || list.length !== cur.length) throw bad('Senarai kategori aturan tak boleh ditambah atau dibuang');
  const skemaMap = new Map(skala.map((s) => [s.skema_id, new Set(s.gred.map((g) => g.gred))]));
  const kodSubjek = new Set(subjek.map((s) => s.kod));
  const susunan = new Set();
  return list.map((r) => {
    const jenis = norm(r.jenis_syarat);
    const nilai = norm(r.nilai);
    if (!ATURAN_JENIS.includes(jenis)) throw bad(`Jenis syarat tak dikenali: ${jenis}`);
    const teks = norm(r.teks_cadangan);
    if (teks.length > 200 || /[\u0000-\u001f]/.test(teks)) throw bad(`Teks cadangan "${r.kategori}" tak sah (maks 200 aksara)`);
    let s = Number(r.susunan);
    if (!Number.isInteger(s) || s < 0 || s > 99) throw bad(`Susunan "${r.kategori}" tak sah`);
    if (r.kategori !== 'KONFIG') {
      if (susunan.has(s)) throw bad('Susunan kategori mesti berbeza');
      susunan.add(s);
    }
    if (jenis === 'KUMPULAN_LEMAH') {
      for (const part of nilai.split(';')) {
        const m = part.match(/^([A-Z0-9_]+):([A-Z+-]+(?:,[A-Z+-]+)*)$/);
        if (!m) throw bad('Kumpulan gred lemah mesti berformat SKEMA:E,F;SKEMA2:E,G');
        const grades = skemaMap.get(m[1]);
        if (!grades) throw bad(`Kumpulan gred lemah: skema ${m[1]} tak wujud`);
        for (const g of m[2].split(',')) if (!grades.has(g)) throw bad(`Kumpulan gred lemah: gred ${g} tiada dalam skema ${m[1]}`);
      }
    } else if (jenis === 'WAJIB_LULUS') {
      const ks = nilai.split(',').map(norm).filter(Boolean);
      if (!ks.length) throw bad('Subjek wajib lulus tak boleh kosong');
      for (const k of ks) if (!kodSubjek.has(k)) throw bad(`Subjek wajib lulus: kod ${k} tak wujud`);
    } else if (jenis === 'LEMAH_MIN') {
      const n = Number(nilai);
      if (!Number.isInteger(n) || n < 1 || n > 20) throw bad('Bilangan subjek lemah minimum mesti nombor bulat 1 hingga 20');
    } else if (jenis === 'LEMAH_ANTARA') {
      const m = nilai.match(/^(\d+)-(\d+)$/);
      if (!m || Number(m[1]) > Number(m[2])) throw bad('Julat subjek lemah mesti berformat 1-2');
    } else if (jenis === 'NISBAH_A_MIN' || jenis === 'NISBAH_CD_MIN') {
      const n = Number(nilai);
      if (!(n > 0 && n <= 1)) throw bad('Nisbah mesti antara 0 (tidak termasuk) dan 1');
    } else if (nilai !== '') throw bad('Kategori ini tak menerima nilai');
    return [norm(r.kategori), jenis, nilai, s, teks];
  });
}

function validateUlasan(list, cur) {
  if (!Array.isArray(list)) throw bad('Format ulasan tak sah');
  if (list.length > 200) throw bad('Terlalu banyak ulasan (maks 200)');
  const known = new Set(cur.map((u) => u.ulasan_id));
  let maxId = Math.max(0, ...cur.map((u) => Number(u.ulasan_id.slice(1)) || 0));
  return list.map((u, i) => {
    const teks = norm(u.teks);
    if (!teks || teks.length > 500) throw bad(`Ulasan baris ${i + 1}: teks 1 hingga 500 aksara`);
    if (/[\u0000-\u001f]/.test(teks)) throw bad(`Ulasan baris ${i + 1}: aksara tak sah`);
    let id = norm(u.ulasan_id);
    if (id && !known.has(id)) throw bad(`ulasan_id tak dikenali: ${id}`);
    if (!id) id = `U${pad(++maxId)}`;
    return [id, teks, i + 1];
  });
}

export async function saveSettings(env, db, jenis, body, actor, nowIso) {
  if (!JENIS.includes(jenis)) throw new HttpError(404, 'Jenis tetapan tak dikenali');
  const ver = await assertVersion(db, body.versi);
  const p = await readParsed(db);
  if (jenis === 'sekolah') {
    const v = validateSekolah(body);
    const rows = (await db.getValues(a1('TETAPAN', 'A1:B'))).map((r, i) => ({ k: norm(r[0]), row: i + 1 }));
    const upd = [];
    const add = [];
    for (const k of SEKOLAH_KEYS) {
      const f = rows.find((r, i) => i > 0 && r.k === k);
      if (f) upd.push({ range: a1('TETAPAN', `B${f.row}`), values: [[v[k]]] });
      else add.push([k, v[k]]);
    }
    await db.batchUpdateValues(upd);
    if (add.length) await db.append('TETAPAN', add);
  } else {
    const spec = {
      subjek: () => ['SUBJEK', validateSubjek(body.subjek, p.subjek, p.peperiksaan), p.subjek.length],
      kelas: async () => ['KELAS', await validateKelas(body.kelas, p.kelas, db), p.kelas.length],
      skala: () => ['SKALA_GRED', validateSkala(body, p.skala, p.peperiksaan), p.skala.reduce((n, s) => n + s.gred.length, 0)],
      aturan: () => ['ATURAN', validateAturan(body.aturan, p.aturan, p), p.aturan.length],
      ulasan: () => ['ULASAN', validateUlasan(body.ulasan, p.ulasan), p.ulasan.length],
    }[jenis];
    const [tab, rows, oldCount] = await spec();
    await replaceRows(db, tab, rows, oldCount);
  }
  const versi = await bumpVersion(env, db, ver);
  await db.append('LOG', [[nowIso, actor, 'TETAPAN_UBAH', jenis, `versi ${versi}`]]);
  return versi;
}
