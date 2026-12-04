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
  const get = async () => (await call('GET', '/api/settings')).data;
  const put = async (jenis, body) => { const s = await get(); return call('PUT', `/api/settings/${jenis}`, { body: { versi: s.versi, ...body } }); };
  return { env, mock, call, get, put };
}

test('seed: BM, BI, PAI, PJPK diajar T1-T5', async () => {
  const c = await ctx();
  const s = await c.get();
  for (const k of ['BM', 'BI', 'PAI', 'PJPK']) assert.deepEqual(s.subjek.find((x) => x.kod === k).tingkatan, [1, 2, 3, 4, 5], k);
  assert.deepEqual(s.subjek.find((x) => x.kod === 'FZ').tingkatan, [4, 5]);
  assert.equal(s.skala.length, 2);
});

test('guru boleh baca tetapan tetapi tak boleh ubah', async () => {
  const c = await ctx();
  await c.call('POST', '/api/users', { body: { email: 'g@x.my', nama: 'G', role: 'GURU' } });
  assert.equal((await c.call('GET', '/api/settings', { as: 'g@x.my' })).status, 200);
  const s = await c.get();
  assert.equal((await c.call('PUT', '/api/settings/sekolah', { as: 'g@x.my', body: { versi: s.versi } })).status, 403);
});

test('sekolah: simpan nama dan logo, tolak logo javascript:', async () => {
  const c = await ctx();
  const r = await c.put('sekolah', { nama_sekolah: 'SMK Contoh', logo_url: 'https://x.my/logo.png', motto: 'Maju', nama_pengetua: 'Pn A', nama_su_peperiksaan: 'En B' });
  assert.equal(r.status, 200);
  assert.equal(r.data.sekolah.nama_sekolah, 'SMK Contoh');
  assert.equal((await c.put('sekolah', { logo_url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await c.put('sekolah', { nama_sekolah: 'x'.repeat(201) })).status, 400);
});

test('versi: simpan menaikkan versi; versi lapuk ditolak 409', async () => {
  const c = await ctx();
  const s = await c.get();
  const r1 = await c.call('PUT', '/api/settings/sekolah', { body: { versi: s.versi, nama_sekolah: 'A' } });
  assert.equal(r1.data.versi, s.versi + 1);
  const r2 = await c.call('PUT', '/api/settings/sekolah', { body: { versi: s.versi, nama_sekolah: 'B' } });
  assert.equal(r2.status, 409);
  assert.equal(r2.data.kod, 'VERSI_BERUBAH');
  assert.equal((await c.get()).sekolah.nama_sekolah, 'A');
});

test('subjek: ubah tingkatan, tambah, nyahaktif; validasi kod berulang dan tingkatan kosong', async () => {
  const c = await ctx();
  const s = await c.get();
  const list = s.subjek.map((x) => (x.kod === 'FZ' ? { ...x, tingkatan: [4, 5], aktif: false } : x));
  list.push({ kod: 'SN2', nama: 'Sains Tambahan', tingkatan: [1, 2], aktif: true });
  const ok = await c.put('subjek', { subjek: list });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.subjek.find((x) => x.kod === 'FZ').aktif, false);
  assert.ok(ok.data.subjek.find((x) => x.kod === 'SN2'));
  assert.equal((await c.put('subjek', { subjek: [...ok.data.subjek, ok.data.subjek[0]] })).status, 400);
  assert.equal((await c.put('subjek', { subjek: [{ kod: 'X', nama: 'X', tingkatan: [] }] })).status, 400);
  // buang subjek: baris dalam Sheet berkurang dengan betul
  const kurang = await c.put('subjek', { subjek: ok.data.subjek.slice(0, 5) });
  assert.equal(kurang.data.subjek.length, 5);
  assert.equal(c.mock.tabs.get('SUBJEK').rows.filter((r) => r && r.length).length, 6);
});

test('subjek: tak boleh buang subjek yang dipakai peperiksaan', async () => {
  const c = await ctx();
  c.mock.tabs.get('PEPERIKSAAN').rows.push(['E2026_01', '2026', 'PASA', '4', 'BM,SJ', '{"4":"MENENGAH_ATAS"}', '', 'DIKUNCI', 'M_E2026_01', 'GP']);
  const s = await c.get();
  const r = await c.put('subjek', { subjek: s.subjek.filter((x) => x.kod !== 'BM') });
  assert.equal(r.status, 409);
  assert.equal(r.data.kod, 'DIPAKAI');
});

test('kelas: tambah dapat ID automatik, guru kelas, validasi, tak boleh buang kelas berenrolmen', async () => {
  const c = await ctx();
  const r = await c.put('kelas', { kelas: [{ tingkatan: 4, nama: 'Ibnu Amir', kod: 'ia', guru_kelas: 'GURU 01', aktif: true }, { tingkatan: 4, nama: 'Ibnu Kathir', kod: 'IK', guru_kelas: 'GURU 02' }] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.kelas.map((k) => [k.kelas_id, k.kod]), [['K001', 'IA'], ['K002', 'IK']]);
  assert.equal((await c.put('kelas', { kelas: [...r.data.kelas, { tingkatan: 4, nama: 'Dup', kod: 'IA' }] })).status, 400);
  assert.equal((await c.put('kelas', { kelas: [{ tingkatan: 9, nama: 'X', kod: 'X' }] })).status, 400);
  c.mock.tabs.get('ENROLMEN').rows.push(['2026', 'M000001', '4', 'K002', 'MASUK']);
  const buang = await c.put('kelas', { kelas: r.data.kelas.filter((k) => k.kelas_id !== 'K002') });
  assert.equal(buang.status, 409);
  const ok = await c.put('kelas', { kelas: r.data.kelas.filter((k) => k.kelas_id !== 'K001') });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.kelas.length, 1);
});

test('F-03: skema yang dipakai peperiksaan dikunci tak boleh diubah, tetapi boleh disalin', async () => {
  const c = await ctx();
  c.mock.tabs.get('PEPERIKSAAN').rows.push(['E2026_01', '2026', 'PASA', '4', 'BM', '{"4":"MENENGAH_ATAS"}', '', 'DIKUNCI', 'M_E2026_01', 'GP']);
  const s = await c.get();
  assert.deepEqual(s.skema_terkunci, ['MENENGAH_ATAS']);
  const ubah = s.skala.map((k) => (k.skema_id === 'MENENGAH_ATAS' ? { ...k, gred: k.gred.map((g) => (g.gred === 'A+' ? { ...g, min: 91 } : g)) } : k));
  const r = await c.put('skala', { skema: ubah });
  assert.equal(r.status, 409);
  assert.equal(r.data.kod, 'SKEMA_TERKUNCI');
  // salin sebagai skema baharu dengan nilai berbeza: dibenarkan, dan yang asal tak berubah
  const asal = s.skala.find((k) => k.skema_id === 'MENENGAH_ATAS');
  const salin = { skema_id: 'MENENGAH_ATAS_2027', gred: asal.gred.map((g) => (g.gred === 'A+' ? { ...g, min: 91 } : g)) };
  const ok = await c.put('skala', { skema: [...s.skala, salin] });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.data.skala.find((k) => k.skema_id === 'MENENGAH_ATAS').gred, asal.gred);
  assert.equal(ok.data.skala.find((k) => k.skema_id === 'MENENGAH_ATAS_2027').gred[0].min, 91);
  // buang skema yang dipakai ditolak
  assert.equal((await c.put('skala', { skema: ok.data.skala.filter((k) => k.skema_id !== 'MENENGAH_ATAS') })).status, 409);
});

test('skala: validasi markah minimum 0, gred berulang, min berulang, lulus', async () => {
  const c = await ctx();
  const baru = (gred) => ({ skema: [{ skema_id: 'UJI', gred }] });
  const g = (gred, min, mata = 1, lulus = 'YA') => ({ gred, min, mata, lulus });
  assert.equal((await c.put('skala', baru([g('A', 50)]))).status, 400, 'tiada min 0');
  assert.equal((await c.put('skala', baru([g('A', 50), g('A', 0)]))).status, 400, 'gred berulang');
  assert.equal((await c.put('skala', baru([g('A', 50), g('B', 50), g('C', 0)]))).status, 400, 'min berulang');
  assert.equal((await c.put('skala', baru([g('A', 101), g('C', 0)]))).status, 400);
  assert.equal((await c.put('skala', baru([g('A', 50, 1, 'MUNGKIN'), g('C', 0)]))).status, 400);
  assert.equal((await c.put('skala', { skema: [{ skema_id: 'huruf kecil!', gred: [g('A', 0)] }] })).status, 400);
  const ok = await c.put('skala', { skema: [...(await c.get()).skala, { skema_id: 'UJI', gred: [g('A', 50), g('F', 0, 2, 'TIDAK')] }] });
  assert.equal(ok.status, 200);
});

test('aturan: edit nilai sah; tolak nilai/gred/subjek tak sah; tak boleh tambah kategori', async () => {
  const c = await ctx();
  const s = await c.get();
  const ubah = (fn) => s.aturan.map((r) => fn(r) || r);
  const ok = await c.put('aturan', { aturan: ubah((r) => r.jenis_syarat === 'LEMAH_MIN' && { ...r, nilai: '4' }) });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.aturan.find((r) => r.jenis_syarat === 'LEMAH_MIN').nilai, '4');
  const t = async (jenis, nilai) => (await c.put('aturan', { aturan: ubah((r) => r.jenis_syarat === jenis && { ...r, nilai }) })).status;
  assert.equal(await t('KUMPULAN_LEMAH', 'UASA:E,Z'), 400);
  assert.equal(await t('KUMPULAN_LEMAH', 'TIADA:E'), 400);
  assert.equal(await t('KUMPULAN_LEMAH', 'UASA:E,F;MENENGAH_ATAS:G'), 200);
  assert.equal(await t('WAJIB_LULUS', 'BM,XYZ'), 400);
  assert.equal(await t('WAJIB_LULUS', 'BM,SJ,MATH'), 200);
  assert.equal(await t('LEMAH_MIN', '0'), 400);
  assert.equal(await t('LEMAH_ANTARA', '3-1'), 400);
  assert.equal(await t('NISBAH_A_MIN', '1.5'), 400);
  assert.equal(await t('LAIN_LAIN', 'x'), 400);
  assert.equal((await c.put('aturan', { aturan: [...s.aturan, { kategori: 'Baru', jenis_syarat: 'LAIN_LAIN', nilai: '', susunan: 9 }] })).status, 400);
});

test('ulasan: tambah, ID automatik, kurangkan baris', async () => {
  const c = await ctx();
  const a = await c.put('ulasan', { ulasan: [{ teks: 'Tahniah' }, { teks: 'Usaha lagi' }, { teks: 'Bagus' }] });
  assert.deepEqual(a.data.ulasan.map((u) => u.ulasan_id), ['U001', 'U002', 'U003']);
  const b = await c.put('ulasan', { ulasan: [a.data.ulasan[1]] });
  assert.equal(b.data.ulasan.length, 1);
  assert.equal(b.data.ulasan[0].teks, 'Usaha lagi');
  assert.equal((await c.put('ulasan', { ulasan: [{ teks: '' }] })).status, 400);
  assert.equal((await c.put('ulasan', { ulasan: [{ ulasan_id: 'U999', teks: 'x' }] })).status, 400);
});

test('jenis tak dikenali: 404; LOG merekod perubahan', async () => {
  const c = await ctx();
  const s = await c.get();
  assert.equal((await c.call('PUT', '/api/settings/rahsia', { body: { versi: s.versi } })).status, 404);
  await c.put('sekolah', { nama_sekolah: 'X' });
  assert.ok(c.mock.tabs.get('LOG').rows.some((r) => r[2] === 'TETAPAN_UBAH'));
});
