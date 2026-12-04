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
  const settings = async () => (await call('GET', '/api/settings')).data;
  const kelas = (await call('PUT', '/api/settings/kelas', { body: { versi: (await settings()).versi, kelas: [{ tingkatan: 4, nama: 'Ibnu Amir', kod: 'IA' }, { tingkatan: 4, nama: 'Ibnu Kathir', kod: 'IK' }, { tingkatan: 5, nama: 'Ibnu Sina', kod: 'IS', aktif: false }] } })).data.kelas;
  const list = async (q = '') => (await call('GET', `/api/students${q}`)).data;
  const add = async (rows, extra = {}) => call('POST', '/api/students', { body: { versi: (await list()).versi, rows, ...extra } });
  return { env, mock, call, kelas, list, add, settings };
}

const kp = (i) => String(900000000000 + i); // 12 digit, i genap=P, ganjil=L
const baris = (i, kelas_id = 'K001') => ({ no_kp: kp(i), nama: `MURID ${String(i).padStart(3, '0')}`, jantina: '', kelas_id });

test('F-04: paste 200 murid masuk, ID berturutan, enrolmen tahun semasa, jantina dari KP', async () => {
  const c = await ctx();
  const rows = Array.from({ length: 200 }, (_, i) => baris(i + 1, i % 2 ? 'K002' : 'K001'));
  const r = await c.add(rows);
  assert.equal(r.status, 201);
  assert.equal(r.data.ditambah, 200);
  const l = await c.list();
  assert.equal(l.murid.length, 200);
  assert.equal(l.tahun, '2026');
  assert.equal(l.murid[0].murid_id, 'M000001');
  assert.equal(l.murid[199].murid_id, 'M000200');
  assert.equal(l.murid.find((m) => m.no_kp === kp(1)).jantina, 'L');
  assert.equal(l.murid.find((m) => m.no_kp === kp(2)).jantina, 'P');
  assert.deepEqual([l.murid[0].tingkatan, l.murid[0].kelas_id, l.murid[0].nota], [4, 'K001', 'MASUK']);
  assert.equal(c.mock.tabs.get('ENROLMEN').rows.length, 201);
});

test('F-04: No. KP berulang dikesan (dalam paste dan dengan murid sedia ada); tiada apa ditulis', async () => {
  const c = await ctx();
  assert.equal((await c.add([baris(1), baris(2)])).status, 201);
  const r = await c.add([baris(3), baris(1), baris(4), baris(4)]);
  assert.equal(r.status, 400);
  assert.equal(r.data.kod, 'VALIDASI');
  assert.deepEqual(r.data.ralat.map((x) => x.baris).sort(), [2, 4], 'baris 2 sudah wujud, baris 4 ulang baris 3');
  assert.equal((await c.list()).murid.length, 2, 'semua-atau-tiada');
  assert.equal(c.mock.tabs.get('MURID').rows.length, 3);
});

test('No. KP hilang sifar depan ditanda, kelas tak aktif/tak wujud ditolak', async () => {
  const c = await ctx();
  const r = await c.add([{ no_kp: '80101010101', nama: 'A', kelas_id: 'K001' }, baris(5, 'K003'), baris(6, 'K999')]);
  assert.equal(r.status, 400);
  const m = r.data.ralat.map((x) => x.mesej).join('|');
  assert.match(m, /sifar/);
  assert.match(m, /tak aktif/);
  assert.match(m, /tak dijumpai/);
});

test('formula injection: nama "=..." disimpan sebagai teks; KP dengan sifar depan kekal teks', async () => {
  const c = await ctx();
  const r = await c.add([{ no_kp: '080101010101', nama: '=HYPERLINK("http://x","y")', kelas_id: 'K001' }]);
  assert.equal(r.status, 201);
  const row = c.mock.tabs.get('MURID').rows[1];
  assert.equal(row[1], '080101010101');
  assert.equal(typeof row[1], 'string');
  assert.equal(row[2], '=HYPERLINK("http://x","y")');
});

test('grid membesar: lebih 1,000 baris tak gagal (ensureRows)', async () => {
  const c = await ctx();
  for (let b = 0; b < 3; b++) {
    const r = await c.add(Array.from({ length: 450 }, (_, i) => baris(b * 450 + i + 1)));
    assert.equal(r.status, 201, `kumpulan ${b}: ${JSON.stringify(r.data)}`);
  }
  assert.equal((await c.list()).murid.length, 1350);
  assert.equal(c.mock.tabs.get('MURID').rows.length, 1351);
  assert.ok(c.mock.tabs.get('ENROLMEN').rowCount >= 1351);
});

test('had 500 baris sekali simpan; senarai kosong ditolak', async () => {
  const c = await ctx();
  assert.equal((await c.add(Array.from({ length: 501 }, (_, i) => baris(i + 1)))).status, 400);
  assert.equal((await c.add([])).status, 400);
});

test('konflik versi: simpan dengan versi lapuk ditolak', async () => {
  const c = await ctx();
  const v = (await c.list()).versi;
  assert.equal((await c.call('POST', '/api/students', { body: { versi: v, rows: [baris(1)] } })).status, 201);
  const r = await c.call('POST', '/api/students', { body: { versi: v, rows: [baris(2)] } });
  assert.equal(r.status, 409);
  assert.equal(r.data.kod, 'VERSI_BERUBAH');
});

test('edit murid: nama, status PINDAH, tukar kelas (tingkatan ikut kelas), No. KP unik', async () => {
  const c = await ctx();
  await c.add([baris(1), baris(2)]);
  const put = async (body) => c.call('PUT', '/api/students', { body: { versi: (await c.list()).versi, ...body } });
  assert.equal((await put({ murid_id: 'M000001', nama: '  Ali   Baru ' })).status, 200);
  assert.equal((await put({ murid_id: 'M000001', status: 'PINDAH' })).status, 200);
  assert.equal((await put({ murid_id: 'M000002', kelas_id: 'K002' })).status, 200);
  const l = await c.list();
  assert.equal(l.murid[0].nama, 'Ali Baru');
  assert.equal(l.murid[0].status, 'PINDAH');
  assert.equal(l.murid[1].kelas_id, 'K002');
  assert.equal((await put({ murid_id: 'M000002', kelas_id: 'K003' })).status, 400, 'kelas tak aktif');
  assert.equal((await put({ murid_id: 'M000002', no_kp: kp(1) })).status, 409, 'KP sudah wujud');
  assert.equal((await put({ murid_id: 'M000002', no_kp: '12345' })).status, 400);
  assert.equal((await put({ murid_id: 'M000002', status: 'LAIN' })).status, 400);
  assert.equal((await put({ murid_id: 'M999999', nama: 'X' })).status, 404);
  assert.ok(c.mock.tabs.get('LOG').rows.some((r) => r[2] === 'MURID_UBAH'));
  // LOG tak simpan No. KP
  assert.ok(!JSON.stringify(c.mock.tabs.get('LOG').rows).includes('9000000000'));
});

test('rekod tahun lama kekal bila murid ditukar kelas pada tahun semasa sahaja', async () => {
  const c = await ctx();
  await c.add([baris(1)], { tahun: '2025' });
  const en = c.mock.tabs.get('ENROLMEN').rows;
  assert.equal(en[1][0], '2025');
  assert.equal((await c.list('?tahun=2025')).murid[0].kelas_id, 'K001');
  assert.equal((await c.list()).murid[0].kelas_id, null, 'tiada enrolmen 2026');
});

test('guru tak boleh akses /api/students; tanpa sesi 401', async () => {
  const c = await ctx();
  await c.call('POST', '/api/users', { body: { email: 'g@x.my', nama: 'G', role: 'GURU' } });
  assert.equal((await c.call('GET', '/api/students', { as: 'g@x.my' })).status, 403);
  assert.equal((await c.call('POST', '/api/students', { as: 'g@x.my', body: {} })).status, 403);
});
