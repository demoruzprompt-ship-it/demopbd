import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDb } from '../src/db.js';
import { setupSystem } from '../src/setup.js';
import { signSession, COOKIE } from '../src/auth.js';
import { makeHandler } from '../src/worker.js';
import { createMockSheets, makeServiceKey } from './mock-sheets.mjs';

const ORIGIN = 'https://saps.test';
const ADMIN = 'admin@sekolah.my';

class FakeKV {
  m = new Map();
  async get(k) { return this.m.has(k) ? JSON.parse(this.m.get(k)) : null; }
  async put(k, v) { this.m.set(k, v); }
  async delete(k) { this.m.delete(k); }
}

async function ctx({ setup = true } = {}) {
  const { pem } = await makeServiceKey();
  const mock = createMockSheets();
  const kv = new FakeKV();
  const env = {
    SHEET_ID: 's', GOOGLE_SA_EMAIL: 'sa@x', GOOGLE_SA_PRIVATE_KEY: pem, ADMIN_EMAIL: ADMIN, GOOGLE_CLIENT_ID: 'cid',
    SESSION_SECRET: 'r'.repeat(40), CACHE: kv, ASSETS: { fetch: async () => new Response('aset') },
  };
  let t = Date.parse('2026-12-04T02:00:00Z');
  const deps = { fetchFn: mock.fetchFn, sleep: async () => {}, now: () => t, verifyIdToken: async (tok) => ({ email: tok }) };
  if (setup) await setupSystem(createDb(env, deps), env, { now: new Date(t) });
  const h = makeHandler(deps);
  const call = async (method, path, { as, body, origin = ORIGIN } = {}) => {
    const headers = {};
    if (as) headers.Cookie = `${COOKIE}=${await signSession(as, env, t)}`;
    if (method !== 'GET' && origin) headers.Origin = origin;
    if (body) headers['Content-Type'] = 'application/json';
    const res = await h(new Request(ORIGIN + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    return { status: res.status, data: await res.json().catch(() => null), res };
  };
  return { env, mock, kv, call, tick: (ms) => (t += ms), now: () => t };
}

const addGuru = (c, email = 'guru@moe-dl.edu.my') => c.call('POST', '/api/users', { as: ADMIN, body: { email, nama: 'Cikgu Aminah', role: 'GURU' } });

test('tanpa sesi: 401 pada API', async () => {
  const c = await ctx();
  assert.equal((await c.call('GET', '/api/me')).status, 401);
  assert.equal((await c.call('GET', '/api/users')).status, 401);
});

test('admin dari PENGGUNA boleh lihat /api/me dan senarai pengguna', async () => {
  const c = await ctx();
  const me = await c.call('GET', '/api/me', { as: ADMIN });
  assert.deepEqual([me.status, me.data.role, me.data.setup_selesai], [200, 'ADMIN', true]);
  const u = await c.call('GET', '/api/users', { as: ADMIN });
  assert.equal(u.data.users.length, 1);
  assert.equal(u.data.users[0].row, undefined, 'nombor baris tak didedahkan');
});

test('guru: /api/me OK, tetapi API admin dapat 403', async () => {
  const c = await ctx();
  assert.equal((await addGuru(c)).status, 201);
  const g = 'guru@moe-dl.edu.my';
  assert.equal((await c.call('GET', '/api/me', { as: g })).data.role, 'GURU');
  assert.equal((await c.call('GET', '/api/users', { as: g })).status, 403);
  assert.equal((await c.call('POST', '/api/users', { as: g, body: { email: 'a@b.my', nama: 'A', role: 'ADMIN' } })).status, 403);
  assert.equal((await c.call('PUT', '/api/users', { as: g, body: { email: g, role: 'ADMIN' } })).status, 403);
  assert.equal((await c.call('POST', '/api/setup', { as: g })).status, 403);
});

test('F-01: email luar ditolak (login dan sesi)', async () => {
  const c = await ctx();
  const l = await c.call('POST', '/api/login', { body: { credential: 'luar@gmail.com' } });
  assert.equal(l.status, 403);
  assert.equal(l.res.headers.get('Set-Cookie'), null);
  assert.equal((await c.call('GET', '/api/me', { as: 'luar@gmail.com' })).status, 403);
});

test('login berjaya set cookie HttpOnly Secure SameSite=Strict', async () => {
  const c = await ctx();
  const l = await c.call('POST', '/api/login', { body: { credential: ADMIN } });
  assert.equal(l.status, 200);
  const sc = l.res.headers.get('Set-Cookie');
  assert.match(sc, /^__Host-sesi=/);
  for (const f of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Max-Age=28800']) assert.ok(sc.includes(f), f);
});

test('login ditolak untuk pengguna TIDAK_AKTIF', async () => {
  const c = await ctx();
  await addGuru(c);
  await c.call('PUT', '/api/users', { as: ADMIN, body: { email: 'guru@moe-dl.edu.my', status: 'TIDAK_AKTIF' } });
  assert.equal((await c.call('POST', '/api/login', { body: { credential: 'guru@moe-dl.edu.my' } })).status, 403);
});

test('F-15: nyahaktif berkuat kuasa selepas cache luput (maks 60 saat)', async () => {
  const c = await ctx();
  await addGuru(c);
  const g = 'guru@moe-dl.edu.my';
  assert.equal((await c.call('GET', '/api/me', { as: g })).status, 200); // cache dipanaskan
  // Simulasi isolate lain yang cache-nya masih lama: ubah Sheet terus tanpa kosongkan KV
  const rows = c.mock.tabs.get('PENGGUNA').rows;
  rows.find((r) => r[0] === g)[3] = 'TIDAK_AKTIF';
  c.tick(30_000);
  assert.equal((await c.call('GET', '/api/me', { as: g })).status, 200, 'dalam tempoh cache');
  c.tick(31_000);
  assert.equal((await c.call('GET', '/api/me', { as: g })).status, 403, 'selepas cache luput');
});

test('nyahaktif melalui API terus mengosongkan cache', async () => {
  const c = await ctx();
  await addGuru(c);
  const g = 'guru@moe-dl.edu.my';
  await c.call('GET', '/api/me', { as: g });
  await c.call('PUT', '/api/users', { as: ADMIN, body: { email: g, status: 'TIDAK_AKTIF' } });
  assert.equal((await c.call('GET', '/api/me', { as: g })).status, 403);
});

test('mesti ada sekurang-kurangnya seorang ADMIN aktif', async () => {
  const c = await ctx();
  for (const body of [{ status: 'TIDAK_AKTIF' }, { role: 'GURU' }]) {
    const r = await c.call('PUT', '/api/users', { as: ADMIN, body: { email: ADMIN, ...body } });
    assert.equal(r.status, 409);
    assert.equal(r.data.kod, 'ADMIN_TERAKHIR');
  }
  await c.call('POST', '/api/users', { as: ADMIN, body: { email: 'admin2@moe-dl.edu.my', nama: 'Admin Dua', role: 'ADMIN' } });
  const ok = await c.call('PUT', '/api/users', { as: ADMIN, body: { email: ADMIN, role: 'GURU' } });
  assert.equal(ok.status, 200);
});

test('validasi: email tak sah, role tak sah, duplikat, nama kosong', async () => {
  const c = await ctx();
  const post = (body) => c.call('POST', '/api/users', { as: ADMIN, body });
  assert.equal((await post({ email: 'bukan-email', nama: 'A', role: 'GURU' })).status, 400);
  assert.equal((await post({ email: 'a@b.my', nama: 'A', role: 'SUPER' })).status, 400);
  assert.equal((await post({ email: 'a@b.my', nama: '  ', role: 'GURU' })).status, 400);
  assert.equal((await post({ email: 'a@b.my', nama: 'x'.repeat(121), role: 'GURU' })).status, 400);
  assert.equal((await post({ email: ADMIN.toUpperCase(), nama: 'A', role: 'GURU' })).status, 409);
  assert.equal((await c.call('PUT', '/api/users', { as: ADMIN, body: { email: 'tiada@b.my', role: 'GURU' } })).status, 404);
});

test('formula injection: nama bermula "=" disimpan sebagai teks mentah', async () => {
  const c = await ctx();
  const nama = '=HYPERLINK("http://jahat.example","klik")';
  const r = await c.call('POST', '/api/users', { as: ADMIN, body: { email: 'x@moe-dl.edu.my', nama, role: 'GURU' } });
  assert.equal(r.status, 201);
  assert.equal(c.mock.tabs.get('PENGGUNA').rows.find((x) => x[0] === 'x@moe-dl.edu.my')[1], nama);
});

test('email dinormalkan huruf kecil dan padanan tak sensitif huruf', async () => {
  const c = await ctx();
  await c.call('POST', '/api/users', { as: ADMIN, body: { email: '  Cikgu.Ali@MOE-DL.edu.my ', nama: 'Ali', role: 'GURU' } });
  assert.equal(c.mock.tabs.get('PENGGUNA').rows.at(-1)[0], 'cikgu.ali@moe-dl.edu.my');
  assert.equal((await c.call('POST', '/api/login', { body: { credential: 'CIKGU.ALI@moe-dl.edu.my' } })).status, 200);
});

test('LOG merekod tambah dan ubah tanpa data berlebihan', async () => {
  const c = await ctx();
  await addGuru(c);
  await c.call('PUT', '/api/users', { as: ADMIN, body: { email: 'guru@moe-dl.edu.my', role: 'ADMIN' } });
  const log = c.mock.tabs.get('LOG').rows.map((r) => r[2]);
  assert.ok(log.includes('PENGGUNA_TAMBAH') && log.includes('PENGGUNA_UBAH'));
});

test('sebelum setup: hanya ADMIN_EMAIL, hanya untuk /api/me dan /api/setup', async () => {
  const c = await ctx({ setup: false });
  assert.equal((await c.call('POST', '/api/login', { body: { credential: 'lain@x.my' } })).status, 403);
  assert.equal((await c.call('POST', '/api/login', { body: { credential: ADMIN } })).status, 200);
  const me = await c.call('GET', '/api/me', { as: ADMIN });
  assert.equal(me.data.setup_selesai, false);
  const u = await c.call('GET', '/api/users', { as: ADMIN });
  assert.equal(u.status, 403);
  assert.equal(u.data.kod, 'SETUP_BELUM_SELESAI');
  const s = await c.call('POST', '/api/setup', { as: ADMIN });
  assert.equal(s.data.report.setup_selesai, true);
  assert.equal((await c.call('GET', '/api/users', { as: ADMIN })).status, 200);
});

test('tulis tanpa header Origin yang betul ditolak', async () => {
  const c = await ctx();
  assert.equal((await c.call('POST', '/api/users', { as: ADMIN, origin: null, body: {} })).status, 403);
  assert.equal((await c.call('POST', '/api/users', { as: ADMIN, origin: 'https://jahat.example', body: {} })).status, 403);
});

test('header keselamatan ada pada respons', async () => {
  const c = await ctx();
  const r = await c.call('GET', '/api/config');
  assert.match(r.res.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
  assert.equal(r.res.headers.get('X-Content-Type-Options'), 'nosniff');
});
