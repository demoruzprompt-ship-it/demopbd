import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POLISI, gredDari, kedudukan, kiraMurid } from '../public/shared/kira.js';
import { buildSeeds } from '../src/schema.js';

const seed = buildSeeds({ adminEmail: 'a@b.my', tahun: 2026, nowIso: 'x' }).SKALA_GRED.rows;
const skala = (id) => seed.filter((r) => r[0] === id).map(([, gred, min, mata, lulus]) => ({ gred, min, mata, lulus }));
const UASA = skala('UASA');
const MA = skala('MENENGAH_ATAS');

test('F-06 sempadan skala UASA: 82,81,66,65,50,49,35,34,20,19', () => {
  const g = (m) => gredDari(m, UASA).gred;
  assert.deepEqual([82, 81, 66, 65, 50, 49, 35, 34, 20, 19].map(g), ['A', 'B', 'B', 'C', 'C', 'D', 'D', 'E', 'E', 'F']);
  assert.deepEqual([100, 0].map(g), ['A', 'F']);
});

test('sempadan skala MENENGAH_ATAS (semua min dan min-1)', () => {
  const g = (m) => gredDari(m, MA).gred;
  const jangka = [[90, 'A+'], [89, 'A'], [80, 'A'], [79, 'A-'], [70, 'A-'], [69, 'B+'], [65, 'B+'], [64, 'B'], [60, 'B'], [59, 'C+'], [55, 'C+'], [54, 'C'], [50, 'C'], [49, 'D'], [45, 'D'], [44, 'E'], [40, 'E'], [39, 'G'], [0, 'G'], [100, 'A+']];
  for (const [m, e] of jangka) assert.equal(g(m), e, `markah ${m}`);
});

test('markah perpuluhan: 81.99 masih B pada UASA, 82.0 A', () => {
  assert.equal(gredDari(81.99, UASA).gred, 'B');
  assert.equal(gredDari(82, UASA).gred, 'A');
  assert.equal(gredDari(-1, UASA), null);
  assert.equal(gredDari('70', UASA), null, 'hanya nombor');
});

test('kiraMurid: jumlah, purata, GP; kosong tak dikira; TH ikut polisi', () => {
  const r = kiraMurid({ BM: 90, SJ: 80, MATH: 39, FZ: null, BI: undefined }, MA, { wajibLulus: ['BM', 'SJ'], lsTls: true });
  assert.equal(r.jumlah, 209);
  assert.ok(Math.abs(r.purata - 209 / 3) < 1e-9);
  assert.equal(r.gp, (0 + 1 + 9) / 3);
  assert.equal(r.bilSubjek, 3);
  assert.deepEqual(r.gagal, ['MATH']);
  assert.equal(r.ls, true, 'MATH gagal tapi bukan subjek wajib');
  const th = kiraMurid({ BM: 90, SJ: 'TH' }, MA, { wajibLulus: ['BM', 'SJ'], lsTls: true });
  assert.equal(th.jumlah, 90);
  assert.equal(th.purata, 90, 'TH tak dikira dalam purata');
  assert.equal(th.gp, (0 + 9) / 2, 'TH = mata tertinggi skema (andaian)');
  assert.equal(th.ls, false, 'TH pada subjek wajib = gagal (andaian)');
  assert.deepEqual(kiraMurid({}, MA), { jumlah: 0, purata: null, gp: null, bilSubjek: 0, gred: {}, gagal: [], ls: null });
});

test('skema tanpa min 0 menyebabkan ralat jelas (bukan gred senyap)', () => {
  assert.throws(() => kiraMurid({ BM: 5 }, [{ gred: 'A', min: 50, mata: 1, lulus: 'YA' }]), /skema tak lengkap/);
});

test('kedudukan: seri dapat ranking sama (1,1,3); GP menaik kemudian jumlah menurun', () => {
  const r = kedudukan([
    { id: 'a', gp: 2, jumlah: 500, ls: true },
    { id: 'b', gp: 1, jumlah: 400, ls: true },
    { id: 'c', gp: 1, jumlah: 400, ls: true },
    { id: 'd', gp: 1, jumlah: 450, ls: true },
  ], 'GP');
  assert.deepEqual([r.get('d'), r.get('b'), r.get('c'), r.get('a')], [1, 2, 2, 4]);
});

test('kedudukan GP: TLS selepas semua LS walaupun GP lebih baik', () => {
  const r = kedudukan([{ id: 'tls', gp: 1, jumlah: 900, ls: false }, { id: 'ls', gp: 6, jumlah: 100, ls: true }], 'GP');
  assert.equal(r.get('ls'), 1);
  assert.equal(r.get('tls'), 2);
});

test('kedudukan LULUS_GP: lulus semua dahulu, kemudian GP menaik, jumlah menurun, seri dikongsi', () => {
  const items = [
    { id: 'adaF', gp: 2, jumlah: 700, ls: null, lulusSemua: false },
    { id: 'lulusLemah', gp: 4, jumlah: 400, ls: null, lulusSemua: true },
    { id: 'lulusA', gp: 3, jumlah: 500, ls: null, lulusSemua: true },
    { id: 'lulusB', gp: 3, jumlah: 500, ls: null, lulusSemua: true },
    { id: 'lulusC', gp: 3, jumlah: 510, ls: null, lulusSemua: true },
    { id: 'kosong', gp: null, jumlah: 0, ls: null, lulusSemua: false },
  ];
  const r = kedudukan(items, 'LULUS_GP');
  assert.deepEqual(['lulusC', 'lulusA', 'lulusB', 'lulusLemah', 'adaF'].map((k) => r.get(k)), [1, 2, 2, 4, 5]);
  assert.equal(r.has('kosong'), false);
  assert.equal(kedudukan(items, 'GP').get('adaF'), 1, 'kaedah GP tak berubah');
});

test('kedudukan PURATA: menurun; murid tanpa markah tiada kedudukan', () => {
  const r = kedudukan([{ id: 'a', purata: 70 }, { id: 'b', purata: 80 }, { id: 'c', purata: 70 }, { id: 'x', purata: null }], 'PURATA');
  assert.deepEqual([r.get('b'), r.get('a'), r.get('c')], [1, 2, 2]);
  assert.equal(r.has('x'), false);
});

test('PADANAN SAMPLE PASA T4 2026 (51 murid): gred, jumlah, purata, GP, ranking kelas dan tingkatan', () => {
  const data = JSON.parse(readFileSync(new URL('./fixtures/pasa_t4_dummy.json', import.meta.url)));
  assert.equal(data.length, 51);
  const hasil = data.map((s) => ({ s, k: kiraMurid(s.marks, MA, { wajibLulus: ['BM', 'SJ'], lsTls: true }) }));
  let gredBeza = 0;
  for (const { s, k } of hasil) {
    for (const [kod, g] of Object.entries(s.gred)) if (k.gred[kod].gred !== g) gredBeza++;
    assert.equal(k.jumlah, s.jumlah, s.nama);
    assert.ok(Math.abs(k.purata - s.purata) < 1e-9, `purata ${s.nama}`);
    assert.ok(Math.abs(k.gp - s.gp) < 1e-9, `GP ${s.nama}`);
    assert.equal(k.ls ? 'LS' : 'TLS', s.keputusan, `keputusan ${s.nama}`);
  }
  assert.equal(gredBeza, 0, '663 gred sepadan');
  const item = ({ s, k }) => ({ id: s.no_kp, gp: k.gp, jumlah: k.jumlah, purata: k.purata, ls: k.ls });
  const rt = kedudukan(hasil.map(item), 'GP');
  for (const { s } of hasil) assert.equal(rt.get(s.no_kp), Number(s.kdt.split('/')[0]), `KDT ${s.nama}`);
  for (const kelas of new Set(data.map((s) => s.kelas))) {
    const rk = kedudukan(hasil.filter((h) => h.s.kelas === kelas).map(item), 'GP');
    for (const { s } of hasil.filter((h) => h.s.kelas === kelas)) assert.equal(rk.get(s.no_kp), Number(s.kdk.split('/')[0]), `KDK ${s.nama}`);
  }
});
