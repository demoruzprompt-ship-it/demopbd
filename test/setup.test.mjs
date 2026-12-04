import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, a1 } from '../src/db.js';
import { setupSystem } from '../src/setup.js';
import { TABS } from '../src/schema.js';
import { createMockSheets, makeServiceKey } from './mock-sheets.mjs';

async function ctx() {
  const { pem } = await makeServiceKey();
  const mock = createMockSheets();
  const env = { SHEET_ID: 'sid', GOOGLE_SA_EMAIL: 'sa@x.iam.gserviceaccount.com', GOOGLE_SA_PRIVATE_KEY: pem.replace(/\n/g, '\\n'), ADMIN_EMAIL: 'Admin@Sekolah.EDU.my' };
  const db = createDb(env, { fetchFn: mock.fetchFn, sleep: async () => {} });
  return { env, db, mock };
}
const snapshot = (mock, skip = ['LOG']) =>
  JSON.stringify([...mock.tabs].filter(([k]) => !skip.includes(k)).map(([k, t]) => [k, t.rows]));

test('setup cipta semua tab dengan header, beku, no_kp format teks', async () => {
  const { env, db, mock } = await ctx();
  const r = await setupSystem(db, env, { now: new Date('2026-12-04T01:00:00Z') });
  assert.equal(r.setup_selesai, true);
  assert.equal(r.tab_dibuat.length, Object.keys(TABS).length);
  for (const [name, headers] of Object.entries(TABS)) {
    const t = mock.tabs.get(name);
    assert.deepEqual(t.rows[0], headers, name);
    assert.equal(t.frozen, 1, name);
  }
  assert.ok(mock.tabs.get('MURID').textCols.has(1));
  assert.ok(mock.tabs.has('Sheet1'), 'tab sedia ada tak dipadam');
});

test('seed betul: admin, skala, subjek, meta', async () => {
  const { env, db, mock } = await ctx();
  await setupSystem(db, env, { now: new Date('2026-12-04T01:00:00Z') });
  const rows = (n) => mock.tabs.get(n).rows.slice(1);
  assert.deepEqual(rows('PENGGUNA')[0].slice(0, 4), ['admin@sekolah.edu.my', 'Admin', 'ADMIN', 'AKTIF']);
  assert.equal(rows('SUBJEK').length, 18);
  assert.equal(rows('SKALA_GRED').filter((r) => r[0] === 'UASA').length, 6);
  const ma = rows('SKALA_GRED').filter((r) => r[0] === 'MENENGAH_ATAS');
  assert.deepEqual(ma.map((r) => r[1]), ['A+', 'A', 'A-', 'B+', 'B', 'C+', 'C', 'D', 'E', 'G']);
  assert.deepEqual(ma.map((r) => r[3]), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(ma.filter((r) => r[4] === 'TIDAK').map((r) => r[1]), ['G']);
  const meta = Object.fromEntries(rows('META'));
  assert.deepEqual(meta, { schema_version: '1', data_version: '1', tahun_semasa: '2026', setup_selesai: 'YA' });
});

test('F-02: run dua kali tak padam atau gandakan data', async () => {
  const { env, db, mock } = await ctx();
  await setupSystem(db, env);
  const before = snapshot(mock);
  const r2 = await setupSystem(db, env);
  assert.equal(snapshot(mock), before);
  assert.deepEqual(r2.seed_ditambah, {});
  assert.deepEqual(r2.tab_dibuat, []);
  assert.equal(r2.setup_selesai, true);
});

test('boleh disambung: tab separuh siap dan data pengguna dikekalkan', async () => {
  const { env, db, mock } = await ctx();
  mock.tabs.set('PENGGUNA', { sheetId: 50, rows: [TABS.PENGGUNA, ['guru@x.my', 'Guru', 'GURU', 'AKTIF', 'x']], frozen: 0, textCols: new Set() });
  mock.tabs.set('META', { sheetId: 51, rows: [TABS.META, ['data_version', '7']], frozen: 0, textCols: new Set() });
  await setupSystem(db, env);
  assert.equal(mock.tabs.get('PENGGUNA').rows.length, 3);
  assert.equal(mock.tabs.get('PENGGUNA').rows[1][0], 'guru@x.my');
  const meta = Object.fromEntries(mock.tabs.get('META').rows.slice(1));
  assert.equal(meta.data_version, '7', 'nilai sedia ada tak ditimpa');
  assert.equal(meta.setup_selesai, 'YA');
});

test('header tak sepadan: tab dilangkau, amaran, setup tak ditanda siap', async () => {
  const { env, db, mock } = await ctx();
  mock.tabs.set('MURID', { sheetId: 60, rows: [['lain', 'lagi']], frozen: 0, textCols: new Set() });
  const r = await setupSystem(db, env);
  assert.equal(r.setup_selesai, false);
  assert.equal(r.amaran.length, 1);
  assert.deepEqual(mock.tabs.get('MURID').rows, [['lain', 'lagi']]);
  assert.ok(!Object.fromEntries(mock.tabs.get('META').rows.slice(1)).setup_selesai);
});

test('retry 429 dan token di-cache', async () => {
  const { env, db, mock } = await ctx();
  mock.stats.fail429 = 2;
  const sheets = await db.listSheets();
  assert.equal(sheets[0].title, 'Sheet1');
  await db.listSheets();
  assert.equal(mock.stats.tokenCalls <= 1, true);
});

test('a1 escape nama tab', () => {
  assert.equal(a1("M_E1"), "'M_E1'");
  assert.equal(a1("O'Brien", 'A1:Z'), "'O''Brien'!A1:Z");
});
