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

async function importMarkah(c, exam, fail) {
  const st = (await c.call('GET', '/api/students')).data.murid;
  const sett = (await c.call('GET', '/api/settings')).data;
  const subj = exam.subjek.map((k) => sett.subjek.find((s) => s.kod === k));
  const p = parseMarksPaste(baca(fail), subj, sett.subjek);
  const kelasNama = new Map(sett.kelas.map((k) => [k.kelas_id, [`${k.tingkatan} ${k.nama}`, k.nama, k.kod]]));
  const ctxV = { exam, muridByKp: new Map(st.map((m) => [m.no_kp, m])), muridById: new Map(st.map((m) => [m.murid_id, m])), enrol: new Map(st.filter((m) => m.tingkatan).map((m) => [m.murid_id, { tingkatan: m.tingkatan, kelas_id: m.kelas_id }])), sedia: new Set(), subjekTingkatan: new Map(sett.subjek.map((s) => [s.kod, new Set(s.tingkatan)])), kelasNama };
  const v = validateMarkRows(p.rows.map((r) => ({ no_kp: r.no_kp, nama: r.nama, kelas: r.kelas, marks: r.marks })), ctxV);
  return { p, v };
}

test('dummy: murid (135) masuk tanpa ralat; kelas dan enrolmen betul', async () => {
  const { c } = await sediakan();
  const l = (await c.call('GET', '/api/students')).data.murid;
  assert.equal(l.length, 135);
  assert.equal(l.filter((m) => m.tingkatan === 4).length, 51);
  assert.equal(new Set(l.map((m) => m.no_kp)).size, 135);
});

test('dummy: PASA T4 dua kelas, PAT, UASA T1-T3 diimport tanpa ralat atau amaran gred; jawapan semakan padan', async () => {
  const { c } = await sediakan();
  const sett = (await c.call('GET', '/api/settings')).data;
  const mk = async (b) => (await c.call('POST', '/api/exams', { versi: await c.versi(), ...b })).data.exam;
  const T4 = ['BM', 'SJ', 'MATH', 'BI', 'PAI', 'ADD MATH', 'FZ', 'KIM', 'BIO', 'HIFZ', 'MAH', 'BA', 'PJPK'];
  const pasa = await mk({ nama: 'PASA T4', tingkatan: [4], subjek: T4, skala: { 4: 'MENENGAH_ATAS' }, tarikh: '2026-03-20', kaedah_rank: 'GP' });
  for (const f of ['03-markah-PASA-T4-4-ibnu-amir.tsv', '03-markah-PASA-T4-4-ibnu-kathir.tsv']) {
    const { p, v } = await importMarkah(c, pasa, f);
    assert.equal(p.lajur.tiada.length, 0); assert.equal(p.lajur.diabaikan.length, 0);
    assert.equal(v.filter((x) => x.ralat.length).length, 0, f);
    assert.equal(v.filter((x) => x.amaran.length).length, 0, `${f}: gred paste patut sama dengan kiraan`);
    const r = await c.call('PUT', `/api/exams/${pasa.exam_id}/marks`, { versi: await c.versi(), rows: p.rows.map((x) => ({ no_kp: x.no_kp, marks: x.marks })) });
    assert.equal(r.status, 200, JSON.stringify(r.data).slice(0, 200));
  }
  const d = (await c.call('GET', `/api/exams/${pasa.exam_id}/data`)).data;
  const l = bina(d);
  assert.equal(l.length, 51);
  const r = ringkas(l);
  const jaw = baca('JAWAPAN-SEMAKAN.md');
  assert.ok(jaw.includes(`Purata markah: ${r.purata.toFixed(2)}`), 'purata sistem = jawapan');
  assert.ok(jaw.includes(`LS / TLS: ${r.ls} / ${r.tls}`));
  assert.ok(jaw.includes(`GP purata: ${r.gp.toFixed(2)}`));
  assert.ok(l.some((m) => m.kategori === 'Intervensi Kritikal'));
  assert.equal(l.filter((m) => m.marks.FZ === 'TH').length, 1);

  const pat = await mk({ nama: 'PAT T4', tingkatan: [4], subjek: T4, skala: { 4: 'MENENGAH_ATAS' }, tarikh: '2026-09-10', kaedah_rank: 'GP' });
  for (const f of ['04-markah-PAT-T4-4-ibnu-amir.tsv', '04-markah-PAT-T4-4-ibnu-kathir.tsv']) {
    const { v, p } = await importMarkah(c, pat, f);
    assert.equal(v.filter((x) => x.ralat.length).length, 0, f);
    assert.equal((await c.call('PUT', `/api/exams/${pat.exam_id}/marks`, { versi: await c.versi(), rows: p.rows.map((x) => ({ no_kp: x.no_kp, marks: x.marks })) })).status, 200);
  }
  const T123 = ['BM', 'BI', 'PAI', 'PJPK', 'MAT', 'SEJ', 'SN', 'GEO', 'RBT'];
  assert.ok(T123.every((k) => sett.subjek.find((s) => s.kod === k && [1, 2, 3].every((t) => s.tingkatan.includes(t)))), 'subjek T1-T3 mesti ada dalam Tetapan');
  const uasa = await mk({ nama: 'UASA', tingkatan: [1, 2, 3], subjek: T123, skala: { 1: 'UASA', 2: 'UASA', 3: 'UASA' }, tarikh: '2026-06-01', kaedah_rank: 'PURATA' });
  const { v, p } = await importMarkah(c, uasa, '05-markah-UASA-T1-T3.tsv');
  assert.equal(v.filter((x) => x.ralat.length).length, 0);
  assert.equal(p.rows.length, 64);
  assert.equal((await c.call('PUT', `/api/exams/${uasa.exam_id}/marks`, { versi: await c.versi(), rows: p.rows.map((x) => ({ no_kp: x.no_kp, marks: x.marks })) })).status, 200);
  const lu = bina((await c.call('GET', `/api/exams/${uasa.exam_id}/data`)).data);
  assert.equal(lu.length, 64);
  assert.ok(lu.every((m) => m.rankKelas));
});

test('dummy: fail ralat K1/K2 menghasilkan ralat yang dijangka', async () => {
  const { c, kelas } = await sediakan();
  const p = parsePaste(baca('K1-murid-ralat.tsv'));
  const st = (await c.call('GET', '/api/students')).data.murid;
  const v = validateRows(p.rows, { kelasList: kelas, existingKp: new Set(st.map((m) => m.no_kp)) });
  const bil = v.map((x) => x.ralat.length > 0);
  assert.deepEqual(bil, [false, true, true, false, true, true, false], 'KP sama (baris 2), 11 digit, kelas tak wujud, nama kosong; "=1+1" dan pasport sah');
  const pasa = (await c.call('POST', '/api/exams', { versi: await c.versi(), nama: 'PASA T4', tingkatan: [4], subjek: ['BM', 'SJ', 'MATH', 'BI', 'PAI', 'ADD MATH', 'FZ', 'KIM', 'BIO', 'HIFZ', 'MAH', 'BA', 'PJPK'], skala: { 4: 'MENENGAH_ATAS' } })).data.exam;
  const { v: v2 } = await importMarkah(c, pasa, 'K2-markah-ralat-PASA-T4.tsv');
  const ada = v2.map((x) => x.ralat.length > 0);
  assert.deepEqual(ada, [false, true, true, true, true, true, true], 'baris 1 sah; 101, abc, ulang, KP tak jumpa, 11 digit, murid T3 dalam peperiksaan T4');
});
