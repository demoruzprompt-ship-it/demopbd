import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDb } from '../src/db.js';
import { setupSystem } from '../src/setup.js';
import { signSession, COOKIE } from '../src/auth.js';
import { makeHandler } from '../src/worker.js';
import { createMockSheets, makeServiceKey } from './mock-sheets.mjs';
import { csvSel } from '../src/api/export.js';

const ORIGIN = 'https://saps.test';
const ADMIN = 'admin@sekolah.my';
class FakeKV { m = new Map(); async get(k) { return this.m.has(k) ? JSON.parse(this.m.get(k)) : null; } async put(k, v) { this.m.set(k, v); } async delete(k) { this.m.delete(k); } }

async function ctx() {
  const { pem } = await makeServiceKey();
  const mock = createMockSheets();
  const env = { SHEET_ID: 's', GOOGLE_SA_EMAIL: 'sa@x', GOOGLE_SA_PRIVATE_KEY: pem, ADMIN_EMAIL: ADMIN, GOOGLE_CLIENT_ID: 'c', SESSION_SECRET: 'r'.repeat(40), CACHE: new FakeKV(), ASSETS: { fetch: async () => new Response('') } };
  const t = Date.parse('2026-12-04T02:00:00Z');
  const deps = { fetchFn: mock.fetchFn, sleep: async () => {}, now: () => t };
  await setupSystem(createDb(env, deps), env, { now: new Date(t) });
  const h = makeHandler(deps);
  const raw = async (method, path, { as = ADMIN, body } = {}) => {
    const headers = { Cookie: `${COOKIE}=${await signSession(as, env, t)}` };
    if (method !== 'GET') headers.Origin = ORIGIN;
    return h(new Request(ORIGIN + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
  };
  const call = async (...a) => { const r = await raw(...a); return { status: r.status, data: await r.json() }; };
  const versi = async () => (await call('GET', '/api/settings')).data.versi;
  const kelas = (await call('PUT', '/api/settings/kelas', { body: { versi: await versi(), kelas: [1, 2, 3, 4, 5].flatMap((t) => [{ tingkatan: t, nama: 'Ibnu Amir', kod: `A${t}` }, { tingkatan: t, nama: 'Ibnu Kathir', kod: `K${t}` }]) } })).data.kelas;
  const kid = (t, n) => kelas.find((k) => k.tingkatan === t && k.nama === n).kelas_id;
  const kp = (i) => String(900000000000 + i);
  // 10 murid: 2 setiap tingkatan, satu kelas Amir satu Kathir
  const rows = [];
  for (let t = 1; t <= 5; t++) { rows.push({ no_kp: kp(t * 2), nama: `T${t} AMIR`, kelas_id: kid(t, 'Ibnu Amir') }); rows.push({ no_kp: kp(t * 2 + 1), nama: `T${t} KATHIR`, kelas_id: kid(t, 'Ibnu Kathir') }); }
  assert.equal((await call('POST', '/api/students', { body: { versi: await versi(), rows } })).status, 201);
  return { env, mock, call, raw, versi, kid, kp };
}

const sahkan = (p, extra = {}) => ({ versi: p.versi, tahun_sasaran: p.tahun_sasaran, sahkan_tahun: p.tahun_sasaran, rows: p.murid.map((m) => ({ murid_id: m.murid_id, tindakan: m.usul.tindakan, kelas_id: m.usul.kelas_id })), ...extra });

test('6.1 preview: T1-4 naik, T5 tamat, kelas dicadang ikut nama', async () => {
  const c = await ctx();
  const p = (await c.call('POST', '/api/year/preview')).data;
  assert.equal(p.tahun_semasa, '2026'); assert.equal(p.tahun_sasaran, '2027'); assert.equal(p.sudah_ada, 0);
  assert.equal(p.murid.length, 10);
  const t3 = p.murid.find((m) => m.nama === 'T3 KATHIR');
  assert.deepEqual([t3.usul.tindakan, t3.usul.tingkatan, t3.usul.kelas_id], ['NAIK', 4, c.kid(4, 'Ibnu Kathir')]);
  const t5 = p.murid.find((m) => m.nama === 'T5 AMIR');
  assert.deepEqual([t5.usul.tindakan, t5.usul.kelas_id], ['TAMAT', '']);
});

test('6.1 commit 2026>2027: enrolmen baharu, lama kekal, T5 tamat, tahun_semasa 2027', async () => {
  const c = await ctx();
  const p = (await c.call('POST', '/api/year/preview')).data;
  const r = await c.call('POST', '/api/year/commit', { body: sahkan(p) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.ringkas, { NAIK: 8, TAMAT: 2 });
  const en = c.mock.tabs.get('ENROLMEN').rows.filter((x) => x[0]);
  assert.equal(en.filter((x) => x[0] === '2026').length, 10, 'rekod 2026 kekal');
  assert.equal(en.filter((x) => x[0] === '2027').length, 8);
  const l = (await c.call('GET', '/api/students')).data;
  assert.equal(l.tahun, '2027');
  assert.equal(l.murid.find((m) => m.nama === 'T3 AMIR').tingkatan, 4);
  assert.equal(l.murid.find((m) => m.nama === 'T3 AMIR').nota, 'NAIK');
  assert.equal(l.murid.find((m) => m.nama === 'T5 AMIR').status, 'TAMAT');
  assert.equal(l.murid.find((m) => m.nama === 'T5 AMIR').tingkatan, null);
  assert.equal((await c.call('GET', '/api/students?tahun=2026')).data.murid.find((m) => m.nama === 'T5 AMIR').tingkatan, 5, 'sejarah 2026 utuh');
  assert.equal((await c.call('POST', '/api/year/preview')).data.tahun_sasaran, '2028');
});

test('6.1 mengulang, pindah, pengesahan tahun, murid tertinggal, kelas salah: tiada apa ditulis', async () => {
  const c = await ctx();
  const p = (await c.call('POST', '/api/year/preview')).data;
  const base = sahkan(p);
  const salah = async (b, kata) => { const r = await c.call('POST', '/api/year/commit', { body: b }); assert.equal(r.status, 400, kata); return r.data; };
  await salah({ ...base, sahkan_tahun: '2026' }, 'tahun sahkan salah');
  await salah({ ...base, rows: base.rows.slice(1) }, 'murid tertinggal');
  const kelasSalah = base.rows.map((x) => ({ ...x })); kelasSalah[0].kelas_id = c.kid(1, 'Ibnu Amir');
  const e = await salah({ ...base, rows: kelasSalah }, 'kelas tingkatan salah');
  assert.equal(e.ralat[0].baris, 1);
  const t5naik = base.rows.map((x) => ({ ...x })); const i5 = p.murid.findIndex((m) => m.nama === 'T5 AMIR'); t5naik[i5].tindakan = 'NAIK';
  await salah({ ...base, rows: t5naik }, 'T5 tak boleh naik');
  const t1tamat = base.rows.map((x) => ({ ...x })); t1tamat[p.murid.findIndex((m) => m.nama === 'T1 AMIR')].tindakan = 'TAMAT';
  await salah({ ...base, rows: t1tamat }, 'T1 tak boleh tamat');
  assert.equal(c.mock.tabs.get('ENROLMEN').rows.filter((x) => x[0] === '2027').length, 0);
  assert.equal((await c.call('GET', '/api/students')).data.tahun, '2026');
  const ok = base.rows.map((x) => ({ ...x }));
  const j = p.murid.findIndex((m) => m.nama === 'T2 AMIR'); ok[j] = { murid_id: p.murid[j].murid_id, tindakan: 'MENGULANG', kelas_id: c.kid(2, 'Ibnu Amir') };
  const k = p.murid.findIndex((m) => m.nama === 'T2 KATHIR'); ok[k] = { murid_id: p.murid[k].murid_id, tindakan: 'PINDAH' };
  assert.equal((await c.call('POST', '/api/year/commit', { body: { ...base, rows: ok } })).status, 200);
  const l = (await c.call('GET', '/api/students')).data;
  const x = l.murid.find((m) => m.nama === 'T2 AMIR');
  assert.deepEqual([x.tingkatan, x.nota], [2, 'MENGULANG']);
  assert.equal(l.murid.find((m) => m.nama === 'T2 KATHIR').status, 'PINDAH');
  assert.equal(l.murid.find((m) => m.nama === 'T2 KATHIR').tingkatan, null);
});

test('6.1 versi lapuk 409; guru ditolak; boleh diulang tanpa rekod berganda (enrolmen sasaran dihidupkan semula)', async () => {
  const c = await ctx();
  const p = (await c.call('POST', '/api/year/preview')).data;
  assert.equal((await c.call('POST', '/api/year/commit', { body: { ...sahkan(p), versi: 1 } })).status, 409);
  await c.call('POST', '/api/users', { body: { versi: await c.versi(), email: 'guru@sekolah.my', nama: 'C', role: 'GURU' } });
  assert.equal((await c.call('POST', '/api/year/preview', { as: 'guru@sekolah.my' })).status, 403);
  // simulasi gangguan: enrolmen 2027 sudah wujud tetapi tahun_semasa masih 2026
  const sebelum = c.mock.tabs.get('ENROLMEN').rows.length;
  const m = p.murid.find((x) => x.nama === 'T1 AMIR');
  c.mock.tabs.get('ENROLMEN').rows.push(['2027', m.murid_id, 2, c.kid(2, 'Ibnu Amir'), 'NAIK']);
  const p2 = (await c.call('POST', '/api/year/preview')).data;
  assert.equal(p2.sudah_ada, 1, 'amaran tahun sasaran sudah ada');
  assert.equal((await c.call('POST', '/api/year/commit', { body: sahkan(p2) })).status, 200);
  const en2027 = c.mock.tabs.get('ENROLMEN').rows.filter((x) => x[0] === '2027' && x[1] === m.murid_id);
  assert.equal(en2027.length, 1, 'tiada rekod berganda');
  assert.ok(sebelum >= 11);
});

test('6.2 export CSV murid dan peperiksaan: BOM, petikan, formula dineutralkan, guru ditolak', async () => {
  assert.equal(csvSel('=HYPERLINK("x")'), `'=HYPERLINK("x")`.includes('"') ? `"'=HYPERLINK(""x"")"` : '');
  assert.equal(csvSel('+1'), "'+1"); assert.equal(csvSel('a,b'), '"a,b"'); assert.equal(csvSel(null), ''); assert.equal(csvSel(5), '5');
  const c = await ctx();
  const r = await c.raw('GET', '/api/export/murid');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /attachment; filename="murid-2026\.csv"/);
  const bait = new Uint8Array(await r.clone().arrayBuffer());
  assert.deepEqual([...bait.slice(0, 3)], [0xEF, 0xBB, 0xBF], 'BOM UTF-8 untuk Excel');
  const t = await r.text();
  assert.ok(t.startsWith('murid_id,no_kp,nama'));
  assert.equal(t.trim().split('\r\n').length, 11);
  assert.ok(t.includes('900000000002'));
  const ex = (await c.call('POST', '/api/exams', { body: { versi: await c.versi(), nama: '=cmd|x', tingkatan: [4], subjek: ['BM', 'BI'], skala: { 4: 'MENENGAH_ATAS' } } })).data.exam.exam_id;
  await c.call('PUT', `/api/exams/${ex}/marks`, { body: { versi: await c.versi(), rows: [{ no_kp: c.kp(8), marks: { BM: 90, BI: 40 } }] } });
  const e = await (await c.raw('GET', `/api/export/exam-${ex}`)).text();
  const baris = e.trim().split('\r\n');
  assert.ok(baris[0].startsWith('no_kp,nama,jantina,kelas,BM,BI,BM G,BI G,jumlah'));
  assert.ok(baris[1].includes('T4 AMIR') && baris[1].includes(',90,40,A+,E,130'), baris[1]);
  assert.equal((await c.raw('GET', '/api/export/exam-E2026_99')).status, 404);
  assert.equal((await c.raw('GET', '/api/export/..%2FMURID')).status, 404);
  assert.equal((await c.raw('GET', '/api/export/lain')).status, 404);
  await c.call('POST', '/api/users', { body: { versi: await c.versi(), email: 'guru@sekolah.my', nama: 'C', role: 'GURU' } });
  assert.equal((await c.raw('GET', '/api/export/murid', { as: 'guru@sekolah.my' })).status, 403);
});

test('6.2 backup JSON: semua tab, hanya POST, hanya admin, direkod dalam log', async () => {
  const c = await ctx();
  const r = await c.raw('POST', '/api/backup');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /saps-backup-2026-12-04\.json/);
  const j = await r.json();
  assert.equal(j.format, 'saps-backup');
  for (const t of ['META', 'MURID', 'ENROLMEN', 'KELAS', 'SUBJEK', 'SKALA_GRED', 'ATURAN', 'PEPERIKSAAN', 'LOG', 'PENGGUNA']) assert.ok(j.tab[t], t);
  assert.equal(j.tab.MURID.length, 11);
  assert.equal((await c.raw('GET', '/api/backup')).status, 404);
  await c.call('POST', '/api/users', { body: { versi: await c.versi(), email: 'guru@sekolah.my', nama: 'C', role: 'GURU' } });
  assert.equal((await c.raw('POST', '/api/backup', { as: 'guru@sekolah.my' })).status, 403);
  const log = (await c.call('GET', '/api/logs?tindakan=BACKUP')).data;
  assert.equal(log.log.length, 1);
});

test('6.3 log: terkini dahulu, tapis tindakan dan carian, halaman; tiada markah/KP dalam log; guru ditolak', async () => {
  const c = await ctx();
  const ex = (await c.call('POST', '/api/exams', { body: { versi: await c.versi(), nama: 'UJIAN', tingkatan: [4], subjek: ['BM'], skala: { 4: 'MENENGAH_ATAS' } } })).data.exam.exam_id;
  await c.call('PUT', `/api/exams/${ex}/marks`, { body: { versi: await c.versi(), rows: [{ no_kp: c.kp(8), marks: { BM: 77 } }] } });
  const all = (await c.call('GET', '/api/logs')).data;
  assert.ok(all.jumlah >= 3);
  assert.equal(all.log[0].tindakan, 'MARKAH_SIMPAN');
  assert.ok(all.tindakan.includes('PEPERIKSAAN_CIPTA'));
  assert.equal((await c.call('GET', '/api/logs?tindakan=PEPERIKSAAN_CIPTA')).data.log.length, 1);
  assert.equal((await c.call('GET', `/api/logs?q=${ex.toLowerCase()}`)).data.log.length >= 2, true);
  assert.equal((await c.call('GET', '/api/logs?limit=1&offset=1')).data.log.length, 1);
  const teks = JSON.stringify(all);
  assert.ok(!teks.includes(c.kp(8)) && !teks.includes('77'));
  await c.call('POST', '/api/users', { body: { versi: await c.versi(), email: 'guru@sekolah.my', nama: 'C', role: 'GURU' } });
  assert.equal((await c.call('GET', '/api/logs', { as: 'guru@sekolah.my' })).status, 403);
});

test('6.x muat semula cache: versi naik, cache lama tak dipakai', async () => {
  const c = await ctx();
  const v = await c.versi();
  const r = await c.call('POST', '/api/cache/refresh', { body: { versi: v } });
  assert.equal(r.status, 200);
  assert.equal(r.data.versi, v + 1);
  assert.equal((await c.call('POST', '/api/cache/refresh', { body: { versi: v } })).status, 409);
});
