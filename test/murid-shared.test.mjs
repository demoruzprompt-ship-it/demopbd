import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jantinaDariKp, kpError, normalizeKp, parsePaste, resolveKelas, validateRows } from '../public/shared/murid.js';

const kelas = [
  { kelas_id: 'K001', tingkatan: 4, nama: 'Ibnu Amir', kod: 'IA', aktif: true },
  { kelas_id: 'K002', tingkatan: 4, nama: 'Ibnu Kathir', kod: 'IK', aktif: true },
  { kelas_id: 'K003', tingkatan: 5, nama: 'Ibnu Amir', kod: 'IA', aktif: false },
];
const ctx = (existing = []) => ({ kelasList: kelas, existingKp: new Set(existing) });

test('No. KP: normalisasi dan semakan', () => {
  assert.equal(normalizeKp(" '080101-01-0101 "), '080101010101');
  assert.equal(kpError('080101010101'), null);
  assert.match(kpError('80101010101'), /sifar/);
  assert.match(kpError('12345'), /12 digit/);
  assert.equal(kpError('A12345678'), null);
  assert.match(kpError(''), /kosong/);
  assert.match(kpError('<script>'), /tak sah/);
});

test('jantina dari digit akhir KP', () => {
  assert.equal(jantinaDariKp('080101010101'), 'L');
  assert.equal(jantinaDariKp('080101010102'), 'P');
  assert.equal(jantinaDariKp('A12345678'), null);
});

test('resolveKelas: nama penuh, kod, tanpa ruang, ambigu', () => {
  assert.equal(resolveKelas('4 IBNU AMIR', kelas).kelas_id, 'K001');
  assert.equal(resolveKelas('4 ia', kelas).kelas_id, 'K001');
  assert.equal(resolveKelas('4IK', kelas).kelas_id, 'K002');
  assert.equal(resolveKelas('IK', kelas).kelas_id, 'K002');
  assert.equal(resolveKelas('IA', kelas), null, 'IA wujud di T4 dan T5 = ambigu');
  assert.equal(resolveKelas('3 XX', kelas), null);
});

test('parsePaste: dengan header sheet lama (lajur NO, NO IC, NAMA PELAJAR, KELAS)', () => {
  const t = 'NO\tNO IC\tNAMA PELAJAR\tKELAS\tBM\n1\t080101010101\tALI\t4 IBNU AMIR\t70\n2\t080202020202\tSITI\t4 IBNU KATHIR\t80\n';
  const { rows, header } = parsePaste(t);
  assert.equal(header, true);
  assert.deepEqual(rows[0], { no_kp: '080101010101', nama: 'ALI', kelas: '4 IBNU AMIR', jantina: '' });
  assert.equal(rows.length, 2);
});

test('parsePaste: tanpa header guna turutan no_kp, nama, kelas, jantina', () => {
  const { rows, header } = parsePaste('080101010101\tALI\t4 IA\tL\r\n\r\n080202020202\tSITI\t4 IK\tP');
  assert.equal(header, false);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].jantina, 'P');
});

test('validateRows: baris sah, jantina dicadang dari KP', () => {
  const [r] = validateRows([{ no_kp: '080101010101', nama: '  Ali   bin Abu ', kelas: '4 IA', jantina: '' }], ctx());
  assert.deepEqual(r.ralat, []);
  assert.deepEqual(r.data, { no_kp: '080101010101', nama: 'Ali bin Abu', jantina: 'L', kelas_id: 'K001', tingkatan: 4 });
});

test('validateRows: ralat KP berulang, wujud, hilang sifar, kelas, nama', () => {
  const r = validateRows(
    [
      { no_kp: '080101010101', nama: 'A', kelas: '4 IA' },
      { no_kp: '080101010101', nama: 'B', kelas: '4 IA' },
      { no_kp: '080303030303', nama: 'C', kelas: '4 IA' },
      { no_kp: '80404040404', nama: 'D', kelas: '4 IA' },
      { no_kp: '080505050505', nama: 'E', kelas: '9 ZZ' },
      { no_kp: '080606060606', nama: '', kelas: '4 IA' },
      { no_kp: '080707070707', nama: 'F', kelas: '5 IA' },
    ],
    ctx(['080303030303']),
  );
  assert.deepEqual(r[0].ralat, [], 'kejadian pertama kekal sah');
  assert.match(r[1].ralat[0], /sama dengan baris 1/);
  assert.match(r[2].ralat[0], /sudah wujud/);
  assert.match(r[3].ralat[0], /sifar/);
  assert.match(r[4].ralat.join(), /tak dijumpai/);
  assert.match(r[5].ralat.join(), /Nama kosong/);
  assert.match(r[6].ralat.join(), /tak aktif/);
});

test('validateRows: pasport wajib ada jantina', () => {
  const [a] = validateRows([{ no_kp: 'A12345678', nama: 'X', kelas: '4 IA' }], ctx());
  assert.match(a.ralat.join(), /Jantina diperlukan/);
  const [b] = validateRows([{ no_kp: 'A12345678', nama: 'X', kelas: '4 IA', jantina: 'perempuan' }], ctx());
  assert.deepEqual(b.ralat, []);
  const [c] = validateRows([{ no_kp: '080101010101', nama: 'X', kelas: '4 IA', jantina: 'Z' }], ctx());
  assert.match(c.ralat.join(), /L atau P/);
});

test('validateRows: formula/HTML dalam nama dibiar (selamat diescape/RAW), tetapi aksara kawalan ditolak', () => {
  const [a] = validateRows([{ no_kp: '080101010101', nama: '=cmd|x', kelas: '4 IA' }], ctx());
  assert.deepEqual(a.ralat, []);
  const [b] = validateRows([{ no_kp: '080101010102', nama: 'A\u0007B', kelas: '4 IA' }], ctx());
  assert.match(b.ralat.join(), /aksara tak sah/);
});

test('F-06 amaran kelas: "4 IBNU AMIR", "IBNU AMIR" dan kod diterima; kelas lain diberi amaran', async () => {
  const { validateMarkRows } = await import('../public/shared/markah.js');
  const ctx = { exam: { tahun: '2026', tingkatan: [4], subjek: ['BM'] }, muridByKp: new Map([['100101995001', { murid_id: 'M1', nama: 'A', status: 'AKTIF' }]]), muridById: new Map(), enrol: new Map([['M1', { tingkatan: 4, kelas_id: 'K1' }]]), sedia: new Set(), subjekTingkatan: new Map(), kelasNama: new Map([['K1', ['4 Ibnu Amir', 'Ibnu Amir', 'IA']]]) };
  const w = (kelas) => validateMarkRows([{ no_kp: '100101995001', kelas, marks: { BM: 50 } }], ctx)[0].amaran.length;
  assert.deepEqual(['4 IBNU AMIR', 'ibnu amir', 'IA', ''].map(w), [0, 0, 0, 0]);
  assert.equal(w('4 IBNU KATHIR'), 1);
});
