import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDb } from '../src/db.js';
import { setupSystem } from '../src/setup.js';
import { signSession, COOKIE } from '../src/auth.js';
import { makeHandler } from '../src/worker.js';
import { createMockSheets, makeServiceKey } from './mock-sheets.mjs';
import { parsePaste, validateRows } from '../public/shared/murid.js';
import { parseMarksPaste, validateMarkRows } from '../public/shared/markah.js';
import { bina, ringkas } from '../public/shared/analisis.js';

const ORIGIN = 'https://saps.test';
const ADMIN = 'admin@sekolah.my';
const baca = (f) => readFileSync(new URL(`../dummy/${f}`, import.meta.url), 'utf8');
class FakeKV { m = new Map(); async get(k) { return this.m.has(k) ? JSON.parse(this.m.get(k)) : null; } async put(k, v) { this.m.set(k, v); } async delete(k) { this.m.delete(k); } }

async function ctx() {
  const { pem } = await makeServiceKey();
  const mock = createMockSheets();
  const env = { SHEET_ID: 's', GOOGLE_SA_EMAIL: 'sa@x', GOOGLE_SA_PRIVATE_KEY: pem, ADMIN_EMAIL: ADMIN, GOOGLE_CLIENT_ID: 'c', SESSION_SECRET: 'r'.repeat(40), CACHE: new FakeKV(), ASSETS: { fetch: async () => new Response('') } };
  const t = Date.parse('2026-12-04T02:00:00Z');
  const deps = { fetchFn: mock.fetchFn, sleep: async () => {}, now: () => t };
  await setupSystem(createDb(env, deps), env, { now: new Date(t) });
  const h = makeHandler(deps);
  const call = async (method, path, body) => {
    const headers = { Cookie: `${COOKIE}=${await signSession(ADMIN, env, t)}` };
    if (method !== 'GET') headers.Origin = ORIGIN;
    const r = await h(new Request(ORIGIN + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    return { status: r.status, data: await r.json() };
  };
  const versi = async () => (await call('GET', '/api/settings')).data.versi;
  return { call, versi };
}

async function sediakan() {
  const c = await ctx();
  const senarai = [[1, 'Ibnu Amir', 'IA'], [2, 'Ibnu Amir', 'IA'], [3, 'Ibnu Amir', 'IA'], [3, 'Ibnu Kathir', 'IK'], [4, 'Ibnu Amir', 'IA'], [4, 'Ibnu Kathir', 'IK'], [5, 'Ibnu Amir', 'IA']];
  const kelas = (await c.call('PUT', '/api/settings/kelas', { versi: await c.versi(), kelas: senarai.map(([tingkatan, nama, kod]) => ({ tingkatan, nama, kod })) })).data.kelas;
  const parse = parsePaste(baca('02-murid-semua.tsv'));
  const v = validateRows(parse.rows, { kelasList: kelas, existingKp: new Set() });
  assert.equal(v.filter((x) => x.ralat.length).length, 0, JSON.stringify(v.filter((x) => x.ralat.length).slice(0, 2)));
  const r = await c.call('POST', '/api/students', { versi: await c.versi(), rows: v.map((x) => x.data) });
  assert.equal(r.status, 201, JSON.stringify(r.data).slice(0, 200));
  return { c, kelas };
}


const jejak = (f) => { const [h, ...r] = baca(f).trim().split('\n').map((l) => l.split('\t')); return { h, r }; };
const muatSejarah = (f, subj) => { const { h, r } = jejak(f); const idx = Object.fromEntries(subj.map((k) => [k, h.indexOf(k)])); return r.map((x) => ({ no_kp: x[0], nama: x[1], kelas: x[2], marks: Object.fromEntries(subj.map((k) => [k, x[idx[k]]])) })); };
const T4 = ['BM', 'SJ', 'MATH', 'BI', 'PAI', 'ADD MATH', 'FZ', 'KIM', 'BIO', 'HIFZ', 'MAH', 'BA', 'PJPK'];
const T123 = ['BM', 'BI', 'PAI', 'PJPK', 'MAT', 'SEJ', 'SN', 'GEO', 'RBT'];

test('sejarah: import PASA T4 2023-2025 dan UASA 2025 cipta peperiksaan, murid TAMAT, enrolmen dan markah', async () => {
  const { c } = await sediakan();
  for (const [tahun, f, subj, skala, ting] of [[2023, '06-sejarah-PASA-T4-2023.tsv', T4, { 4: 'MENENGAH_ATAS' }], [2024, '06-sejarah-PASA-T4-2024.tsv', T4, { 4: 'MENENGAH_ATAS' }], [2025, '06-sejarah-PASA-T4-2025.tsv', T4, { 4: 'MENENGAH_ATAS' }], [2025, '06-sejarah-UASA-2025.tsv', T123, { 1: 'UASA', 2: 'UASA', 3: 'UASA' }]]) {
    const rows = muatSejarah(f, subj);
    const nama = f.includes('UASA') ? 'UASA' : 'PASA T4';
    const r = await c.call('POST', '/api/import-sejarah', { versi: await c.versi(), tahun: String(tahun), nama, subjek: subj, skala, rows });
    assert.equal(r.status, 201, JSON.stringify(r.data).slice(0, 300));
    assert.equal(r.data.murid, rows.length);
    assert.equal(r.data.murid_baru, rows.length);
    assert.equal(r.data.exam.status, 'TERBIT');
    const d = (await c.call('GET', `/api/exams/${r.data.exam.exam_id}/data`)).data;
    assert.equal(d.rows.length, rows.length);
    assert.equal(bina(d).length, rows.length);
    assert.ok(ringkas(bina(d)).purata > 40);
  }
  const senarai = (await c.call('GET', '/api/exams')).data.exams;
  assert.deepEqual(senarai.map((e) => `${e.nama} ${e.tahun}`).sort(), ['PASA T4 2023', 'PASA T4 2024', 'PASA T4 2025', 'UASA 2025']);
  const st = (await c.call('GET', '/api/students?tahun=2026')).data.murid;
  assert.equal(st.filter((m) => m.status === 'TAMAT').length, 43 + 47 + 49 + 60);
  assert.equal(st.filter((m) => m.status === 'AKTIF').length, 135);
});

test('sejarah: KP sedia ada guna semula murid itu (tiada murid berganda)', async () => {
  const { c } = await sediakan();
  const aktif = (await c.call('GET', '/api/students')).data.murid.find((m) => m.tingkatan === 4);
  const rows = muatSejarah('06-sejarah-PASA-T4-2025.tsv', T4);
  rows[0].no_kp = aktif.no_kp;
  const r = await c.call('POST', '/api/import-sejarah', { versi: await c.versi(), tahun: '2025', nama: 'PASA T4', subjek: T4, skala: { 4: 'MENENGAH_ATAS' }, rows });
  assert.equal(r.status, 201, JSON.stringify(r.data).slice(0, 300));
  assert.equal(r.data.murid_baru, rows.length - 1);
  assert.equal((await c.call('GET', '/api/students')).data.murid.length, 135 + rows.length - 1);
});

test('sejarah: ralat tidak menulis apa-apa (tahun semasa, kelas tak wujud, nama berganda, markah tak sah)', async () => {
  const { c } = await sediakan();
  const rows = muatSejarah('06-sejarah-PASA-T4-2024.tsv', T4);
  const hantar = async (b) => c.call('POST', '/api/import-sejarah', { versi: await c.versi(), tahun: '2024', nama: 'PASA T4', subjek: T4, skala: { 4: 'MENENGAH_ATAS' }, rows, ...b });
  assert.equal((await hantar({ tahun: '2026' })).status, 400);
  const buruk = structuredClone(rows); buruk[1].kelas = '4 TIADA';
  const r = await hantar({ rows: buruk });
  assert.equal(r.status, 400);
  assert.equal(r.data.ralat.length, 1);
  assert.match(r.data.ralat[0].mesej, /Kelas/);
  const buruk2 = structuredClone(rows); buruk2[2].marks.BM = '150';
  const r2 = await hantar({ rows: buruk2 });
  assert.equal(r2.status, 400);
  assert.equal(r2.data.ralat.length, 1);
  assert.equal((await c.call('GET', '/api/exams')).data.exams.length, 0);
  assert.equal((await c.call('GET', '/api/students')).data.murid.length, 135);
  assert.equal((await hantar({})).status, 201);
  assert.equal((await hantar({})).status, 409);
});

