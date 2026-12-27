import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDb } from '../src/db.js';
import { setupSystem } from '../src/setup.js';
import { signSession, COOKIE } from '../src/auth.js';
import { makeHandler } from '../src/worker.js';
import { createMockSheets, makeServiceKey } from './mock-sheets.mjs';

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
  const call = async (method, path, { as = ADMIN, body } = {}) => {
    const headers = { Cookie: `${COOKIE}=${await signSession(as, env, t)}` };
    if (method !== 'GET') headers.Origin = ORIGIN;
    const res = await h(new Request(ORIGIN + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    return { status: res.status, data: await res.json() };
  };
  const versi = async () => (await call('GET', '/api/settings')).data.versi;
  const kelas = (await call('PUT', '/api/settings/kelas', { body: { versi: await versi(), kelas: [{ tingkatan: 4, nama: 'Ibnu Amir', kod: 'IA' }, { tingkatan: 5, nama: 'Ibnu Sina', kod: 'IS' }] } })).data.kelas;
  const kp = (i) => String(900000000000 + i);
  const murid = await call('POST', '/api/students', { body: { versi: await versi(), rows: [1, 2, 3].map((i) => ({ no_kp: kp(i), nama: `MURID ${i}`, kelas_id: kelas[0].kelas_id })) } });
  assert.equal(murid.status, 201);
  const skema = (await call('GET', '/api/settings')).data.skala;
  const uasa = skema.find((s) => /UASA/.test(s.skema_id))?.skema_id || skema[0].skema_id;
  const buat = async (o = {}) => call('POST', '/api/exams', { body: { versi: await versi(), nama: 'PASA T4', tingkatan: [4], subjek: ['BM', 'BI', 'SJ'], skala: { 4: uasa }, tarikh: '2026-05-10', kaedah_rank: 'GP', ...o } });
  const simpan = async (id, rows, extra = {}) => call('PUT', `/api/exams/${id}/marks`, { body: { versi: await versi(), rows, ...extra } });
  return { env, mock, call, versi, kelas, kp, buat, simpan, uasa };
}

test('S-08: cipta peperiksaan, tab M_ wujud dengan header betul, ID berturutan', async () => {
  const c = await ctx();
  const r = await c.buat();
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.exam.exam_id, 'E2026_01');
  assert.equal(r.data.exam.status, 'DRAF');
  assert.deepEqual(c.mock.tabs.get('M_E2026_01').rows[0], ['murid_id', 'tingkatan', 'kelas_id', 'BM', 'BI', 'SJ']);
  assert.equal((await c.buat({ nama: 'PAT' })).data.exam.exam_id, 'E2026_02');
  const l = (await c.call('GET', '/api/exams')).data;
  assert.equal(l.exams.length, 2);
  assert.equal(l.exams[0].bil_murid, 0);
});

test('S-08: validasi input (subjek tak wujud, skala hilang, tarikh rosak, nama kosong)', async () => {
  const c = await ctx();
  assert.equal((await c.buat({ subjek: ['XX'] })).status, 400);
  assert.equal((await c.buat({ skala: {} })).status, 400);
  assert.equal((await c.buat({ tarikh: '2026-02-31' })).status, 400);
  assert.equal((await c.buat({ nama: '  ' })).status, 400);
  assert.equal((await c.buat({ tingkatan: [] })).status, 400);
  assert.equal((await c.call('GET', '/api/exams')).data.exams.length, 0);
});

test('F-05: kaedah ranking LULUS_GP disimpan, boleh ditukar; kaedah tak dikenali ditolak semasa edit', async () => {
  const c = await ctx();
  const r = await c.buat({ kaedah_rank: 'LULUS_GP' });
  assert.equal(r.data.exam.kaedah_rank, 'LULUS_GP');
  const id = r.data.exam.exam_id;
  const put = async (b) => c.call('PUT', '/api/exams', { body: { versi: await c.versi(), exam_id: id, ...b } });
  assert.equal((await c.call('GET', '/api/exams')).data.exams[0].kaedah_rank, 'LULUS_GP');
  assert.equal((await put({ kaedah_rank: 'GP' })).data.exam.kaedah_rank, 'GP');
  assert.equal((await put({ kaedah_rank: 'ENTAH' })).status, 400);
});

test('F-06: simpan markah, baca balik, TH dan kosong disimpan betul', async () => {
  const c = await ctx();
  const id = (await c.buat()).data.exam.exam_id;
  const r = await c.simpan(id, [{ no_kp: c.kp(1), marks: { BM: 80, BI: 'th', SJ: '' } }, { no_kp: c.kp(2), marks: { BM: '55.5', BI: 40, SJ: 0 } }]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.baru, 2);
  const m = (await c.call('GET', `/api/exams/${id}/marks`)).data;
  assert.equal(m.rows.length, 2);
  assert.deepEqual(m.rows[0].marks, { BM: 80, BI: 'TH', SJ: null });
  assert.deepEqual(m.rows[1].marks, { BM: 55.5, BI: 40, SJ: 0 });
  assert.equal(m.rows[0].tingkatan, 4);
  assert.equal((await c.call('GET', '/api/exams')).data.exams[0].bil_murid, 2);
});

test('F-06: ralat (KP tak jumpa, markah >100, subjek luar, berulang) -> tiada apa ditulis', async () => {
  const c = await ctx();
  const id = (await c.buat()).data.exam.exam_id;
  const r = await c.simpan(id, [{ no_kp: c.kp(1), marks: { BM: 101 } }, { no_kp: '111111111111', marks: { BM: 50 } }, { no_kp: c.kp(2), marks: { ZZ: 50 } }, { no_kp: c.kp(3), marks: { BM: 'abc' } }, { no_kp: c.kp(3), marks: { BM: 5 } }]);
  assert.equal(r.status, 400);
  assert.equal(r.data.kod, 'VALIDASI');
  assert.deepEqual([...new Set(r.data.ralat.map((x) => x.baris))].sort(), [1, 2, 3, 4, 5]);
  assert.equal(c.mock.tabs.get(`M_${id}`).rows.length, 1);
});

test('F-06: ganti markah perlu pengesahan; hanya subjek disebut diganti', async () => {
  const c = await ctx();
  const id = (await c.buat()).data.exam.exam_id;
  await c.simpan(id, [{ no_kp: c.kp(1), marks: { BM: 10, BI: 20, SJ: 30 } }]);
  const r1 = await c.simpan(id, [{ no_kp: c.kp(1), marks: { BM: 99 } }]);
  assert.equal(r1.status, 409);
  assert.equal(r1.data.kod, 'PERLU_PENGESAHAN');
  assert.equal(r1.data.bil_ganti, 1);
  const r2 = await c.simpan(id, [{ no_kp: c.kp(1), marks: { BM: 99 } }], { ganti: true });
  assert.equal(r2.status, 200);
  assert.equal(r2.data.diganti, 1);
  const m = (await c.call('GET', `/api/exams/${id}/marks`)).data;
  assert.deepEqual(m.rows[0].marks, { BM: 99, BI: 20, SJ: 30 });
  assert.equal(m.rows.length, 1);
});

test('Status: DRAF>TERBIT>DIKUNCI; dikunci tolak markah dan edit; buka semula; guru tak nampak DRAF', async () => {
  const c = await ctx();
  const id = (await c.buat()).data.exam.exam_id;
  await c.call('POST', '/api/users', { body: { versi: await c.versi(), email: 'guru@sekolah.my', nama: 'Cikgu', role: 'GURU' } });
  const guru = async () => (await c.call('GET', '/api/exams', { as: 'guru@sekolah.my' }));
  const put = async (b) => c.call('PUT', '/api/exams', { body: { versi: await c.versi(), exam_id: id, ...b } });
  assert.equal((await guru()).data.exams.length, 0);
  assert.equal((await put({ status: 'DIKUNCI' })).status, 409, 'DRAF tak boleh terus kunci');
  assert.equal((await put({ status: 'TERBIT' })).status, 200);
  assert.equal((await guru()).data.exams.length, 1);
  await c.simpan(id, [{ no_kp: c.kp(1), marks: { BM: 50 } }]);
  assert.equal((await put({ status: 'DIKUNCI' })).status, 200);
  const k = await c.simpan(id, [{ no_kp: c.kp(1), marks: { BM: 60 } }], { ganti: true });
  assert.equal(k.status, 403);
  assert.equal(k.data.kod, 'DIKUNCI');
  assert.equal((await put({ nama: 'Lain' })).status, 409);
  assert.equal((await put({ status: 'TERBIT' })).status, 200, 'buka semula');
  assert.equal((await c.simpan(id, [{ no_kp: c.kp(1), marks: { BM: 60 } }], { ganti: true })).status, 200);
});

test('Struktur: subjek hanya boleh diubah dalam DRAF tanpa markah; header ditulis semula', async () => {
  const c = await ctx();
  const id = (await c.buat()).data.exam.exam_id;
  const put = async (b) => c.call('PUT', '/api/exams', { body: { versi: await c.versi(), exam_id: id, ...b } });
  assert.equal((await put({ subjek: ['BM', 'SJ'] })).status, 200);
  assert.deepEqual(c.mock.tabs.get(`M_${id}`).rows[0].slice(0, 5), ['murid_id', 'tingkatan', 'kelas_id', 'BM', 'SJ']);
  await c.simpan(id, [{ no_kp: c.kp(1), marks: { BM: 50 } }]);
  const r = await put({ subjek: ['BM'] });
  assert.equal(r.status, 409);
  assert.equal(r.data.kod, 'ADA_MARKAH');
});

test('Padam: hanya DRAF; tab dibuang; baris lain kekal', async () => {
  const c = await ctx();
  const a = (await c.buat()).data.exam.exam_id;
  const b = (await c.buat({ nama: 'B' })).data.exam.exam_id;
  const del = async (id) => c.call('DELETE', '/api/exams', { body: { versi: await c.versi(), exam_id: id } });
  await c.call('PUT', '/api/exams', { body: { versi: await c.versi(), exam_id: b, status: 'TERBIT' } });
  assert.equal((await del(b)).status, 409);
  assert.equal((await del(a)).status, 200);
  assert.equal(c.mock.tabs.has(`M_${a}`), false);
  const l = (await c.call('GET', '/api/exams')).data.exams;
  assert.deepEqual(l.map((e) => e.exam_id), [b]);
});

test('Keselamatan: versi lapuk 409, guru tak boleh tulis/baca markah, id jahat 404', async () => {
  const c = await ctx();
  const id = (await c.buat()).data.exam.exam_id;
  const lapuk = await c.call('POST', '/api/exams', { body: { versi: 1, nama: 'X', tingkatan: [4], subjek: ['BM'], skala: { 4: c.uasa } } });
  assert.equal(lapuk.status, 409);
  assert.equal(lapuk.data.kod, 'VERSI_BERUBAH');
  await c.call('POST', '/api/users', { body: { versi: await c.versi(), email: 'guru@sekolah.my', nama: 'Cikgu', role: 'GURU' } });
  assert.equal((await c.call('PUT', '/api/exams', { as: 'guru@sekolah.my', body: { versi: await c.versi(), exam_id: id, status: 'TERBIT' } })).status, 403);
  assert.equal((await c.call('GET', `/api/exams/${id}/marks`, { as: 'guru@sekolah.my' })).status, 403);
  assert.equal((await c.call('GET', '/api/exams/..%2FMURID/marks')).status, 404);
  assert.equal((await c.call('GET', '/api/exams/E2026_99/marks')).status, 404);
  const inj = await c.buat({ nama: '=HYPERLINK("http://x")' });
  assert.equal(inj.status, 201);
});

test('Skala: 500 baris sekali simpan melepasi had 1000 baris grid', async () => {
  const c = await ctx();
  const id = (await c.buat()).data.exam.exam_id;
  const rows = Array.from({ length: 500 }, (_, i) => ({ no_kp: String(800000000000 + i), nama: `B${i}`, kelas_id: c.kelas[0].kelas_id }));
  for (let i = 0; i < 2; i++) {
    const slice = rows.slice(i * 250, i * 250 + 250);
    assert.equal((await c.call('POST', '/api/students', { body: { versi: await c.versi(), rows: slice } })).status, 201);
  }
  const mk = rows.map((r, i) => ({ no_kp: r.no_kp, marks: { BM: i % 101, BI: 50, SJ: 'TH' } }));
  const r = await c.simpan(id, mk);
  assert.equal(r.status, 200, JSON.stringify(r.data).slice(0, 300));
  assert.equal((await c.call('GET', `/api/exams/${id}/marks`)).data.rows.length, 500);
  assert.equal((await c.simpan(id, [...mk, mk[0]])).status, 400, 'lebih 500');
});

test('4.1 /data: guru nampak KP bertopeng, admin penuh; guru tak nampak DRAF; cache dua varian', async () => {
  const c = await ctx();
  const id = (await c.buat()).data.exam.exam_id;
  await c.simpan(id, [{ no_kp: c.kp(1), marks: { BM: 80, BI: 'TH', SJ: 50 } }]);
  await c.call('POST', '/api/users', { body: { versi: await c.versi(), email: 'guru@sekolah.my', nama: 'Cikgu', role: 'GURU' } });
  const guru = (p) => c.call('GET', p, { as: 'guru@sekolah.my' });
  assert.equal((await guru(`/api/exams/${id}/data`)).status, 404, 'DRAF tersembunyi');
  const a = await c.call('GET', `/api/exams/${id}/data`);
  assert.equal(a.status, 200);
  assert.equal(a.data.murid[0].no_kp, c.kp(1));
  assert.deepEqual(a.data.rows[0].marks, { BM: 80, BI: 'TH', SJ: 50 });
  assert.ok(a.data.skala.length >= 2 && a.data.aturan.length && a.data.kelas.length);
  await c.call('PUT', '/api/exams', { body: { versi: await c.versi(), exam_id: id, status: 'TERBIT' } });
  const g = await guru(`/api/exams/${id}/data`);
  assert.equal(g.status, 200);
  assert.equal(g.data.murid[0].no_kp, `********${c.kp(1).slice(-4)}`);
  assert.ok(!JSON.stringify(g.data).includes(c.kp(1)), 'KP penuh tak bocor kepada guru');
  const keys = [...c.env.CACHE.m.keys()].filter((k) => k.includes(':exam:'));
  assert.equal(keys.length, 2, 'varian admin dan guru');
  assert.equal((await c.call('GET', '/api/exams/..%2Fx/data')).status, 404);
});

test('4.4 beban: 1000 murid x 15 subjek, 3 tahun; masa /data dan bina()', async () => {
  const { bina, ringkas, penuh } = await import('../public/shared/analisis.js');
  const c = await ctx();
  const kod = (await c.call('GET', '/api/settings')).data.subjek.filter((s) => s.tingkatan.includes(4)).map((s) => s.kod).slice(0, 12);
  const id = (await c.buat({ subjek: kod })).data.exam.exam_id;
  const N = 1000;
  const mur = Array.from({ length: N }, (_, i) => ({ no_kp: String(700000000000 + i), nama: `MURID ${i}`, kelas_id: c.kelas[0].kelas_id }));
  for (let i = 0; i < N; i += 250) assert.equal((await c.call('POST', '/api/students', { body: { versi: await c.versi(), rows: mur.slice(i, i + 250) } })).status, 201);
  for (let i = 0; i < N; i += 250) {
    const rows = mur.slice(i, i + 250).map((m, j) => ({ no_kp: m.no_kp, marks: Object.fromEntries(kod.map((k, x) => [k, (i + j * 7 + x * 13) % 101])) }));
    assert.equal((await c.simpan(id, rows)).status, 200);
  }
  let t = performance.now();
  const r = await c.call('GET', `/api/exams/${id}/data`);
  const ms = performance.now() - t;
  assert.equal(r.data.rows.length, N);
  t = performance.now();
  const l = bina(r.data); ringkas(l); penuh(l);
  const msBina = performance.now() - t;
  console.log(`# beban: /data ${ms.toFixed(0)} ms, bina+ringkas 1000 murid ${msBina.toFixed(0)} ms`);
  assert.ok(msBina < 1500);
  assert.equal(l.length, N);
});

test('5.1 sejarah: kunci jana SEJARAH_2026, kunci semula ganti, buka semula buang; history guna sejarah', async () => {
  const c = await ctx();
  const id = (await c.buat()).data.exam.exam_id;
  await c.simpan(id, [1, 2, 3].map((i) => ({ no_kp: c.kp(i), marks: { BM: 50 + i * 10, BI: 70, SJ: 60 } })));
  const put = async (b) => c.call('PUT', '/api/exams', { body: { versi: await c.versi(), exam_id: id, ...b } });
  await put({ status: 'TERBIT' });
  assert.equal(c.mock.tabs.has('SEJARAH_2026'), false);
  const h0 = (await c.call('GET', '/api/students/M000003/history')).data;
  assert.equal(h0.rows[0].sumber, 'KIRA');
  assert.equal(h0.rows[0].rank_tingkatan, 1);
  assert.equal((await put({ status: 'DIKUNCI' })).status, 200);
  const t = c.mock.tabs.get('SEJARAH_2026').rows;
  assert.deepEqual(t[0], ['exam_id', 'murid_id', 'tingkatan', 'kelas_id', 'markah_json', 'gred_json', 'purata', 'rank_kelas', 'rank_tingkatan']);
  assert.equal(t.length, 4);
  const h = (await c.call('GET', '/api/students/M000003/history')).data;
  assert.equal(h.rows[0].sumber, 'SEJARAH');
  assert.deepEqual(h.rows[0].markah, { BM: 80, BI: 70, SJ: 60 });
  assert.equal(h.rows[0].rank_kelas, 1);
  assert.equal(h.murid.nama, 'MURID 3');
  await put({ status: 'TERBIT' });
  assert.equal(c.mock.tabs.get('SEJARAH_2026').rows.filter((r) => r[0]).length, 1, 'dibuang bila dibuka semula');
  await c.simpan(id, [{ no_kp: c.kp(1), marks: { BM: 99 } }], { ganti: true });
  await put({ status: 'DIKUNCI' });
  assert.equal(c.mock.tabs.get('SEJARAH_2026').rows.filter((r) => r[0]).length, 4);
  assert.equal((await c.call('GET', '/api/students/M000001/history')).data.rows[0].markah.BM, 99);
  await put({ status: 'TERBIT' }); await put({ status: 'DIKUNCI' });
  assert.equal(c.mock.tabs.get('SEJARAH_2026').rows.filter((r) => r[0]).length, 4, 'kunci semula tak gandakan baris');
  assert.equal((await c.call('GET', '/api/students/M999999/history')).status, 404);
  assert.equal((await c.call('GET', '/api/students/..%2Fx/history')).status, 404);
});

test('5.1 ulasan guru kelas: simpan, ganti, buang, dalam /data; dibenarkan walau dikunci; validasi', async () => {
  const c = await ctx();
  const id = (await c.buat()).data.exam.exam_id;
  await c.simpan(id, [1, 2].map((i) => ({ no_kp: c.kp(i), marks: { BM: 50 } })));
  const sv = async (rows) => c.call('PUT', `/api/exams/${id}/comments`, { body: { versi: await c.versi(), rows } });
  assert.equal((await sv([{ murid_id: 'M000001', teks: 'Bagus, teruskan.' }, { murid_id: 'M000002', teks: 'Perlu usaha.' }])).status, 200);
  let d = (await c.call('GET', `/api/exams/${id}/data`)).data;
  assert.deepEqual(d.ulasan_murid, { M000001: 'Bagus, teruskan.', M000002: 'Perlu usaha.' });
  assert.equal(c.mock.tabs.get('ULASAN_MURID').rows.filter((r) => r[0]).length, 3);
  await sv([{ murid_id: 'M000001', teks: 'Baharu' }, { murid_id: 'M000002', teks: '' }]);
  d = (await c.call('GET', `/api/exams/${id}/data`)).data;
  assert.deepEqual(d.ulasan_murid, { M000001: 'Baharu' });
  assert.equal(c.mock.tabs.get('ULASAN_MURID').rows.filter((r) => r[0]).length, 2);
  assert.equal((await sv([{ murid_id: 'M000009', teks: 'x' }])).status, 400, 'murid tiada dalam peperiksaan');
  assert.equal((await sv([{ murid_id: 'M000001', teks: 'x'.repeat(301) }])).status, 400);
  await c.call('PUT', '/api/exams', { body: { versi: await c.versi(), exam_id: id, status: 'TERBIT' } });
  await c.call('PUT', '/api/exams', { body: { versi: await c.versi(), exam_id: id, status: 'DIKUNCI' } });
  assert.equal((await sv([{ murid_id: 'M000001', teks: 'Selepas kunci' }])).status, 200);
  await c.call('POST', '/api/users', { body: { versi: await c.versi(), email: 'guru@sekolah.my', nama: 'C', role: 'GURU' } });
  assert.equal((await c.call('PUT', `/api/exams/${id}/comments`, { as: 'guru@sekolah.my', body: { versi: await c.versi(), rows: [{ murid_id: 'M000001', teks: 'x' }] } })).status, 403);
  assert.ok(!JSON.stringify(d.ulasan_bank).includes('undefined'));
  assert.ok('nama_sekolah' in d.sekolah);
});
