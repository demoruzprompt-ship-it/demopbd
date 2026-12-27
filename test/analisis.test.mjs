import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aturanKonfig, bina, gagalBMSJ, heatmap, penuh, rankSubjek, ringkas, statSubjek, taburan, urutanGred } from '../public/shared/analisis.js';
import { buildSeeds } from '../src/schema.js';

const seeds = buildSeeds({ adminEmail: 'a@b.my', tahun: 2026, nowIso: 'x' });
const skala = ['UASA', 'MENENGAH_ATAS'].map((id) => ({ skema_id: id, gred: seeds.SKALA_GRED.rows.filter((r) => r[0] === id).map(([, gred, min, mata, lulus]) => ({ gred, min, mata, lulus })) }));
const aturan = seeds.ATURAN.rows.map(([kategori, jenis_syarat, nilai, susunan, teks_cadangan]) => ({ kategori, jenis_syarat, nilai: String(nilai), susunan: Number(susunan), teks_cadangan }));
const fx = JSON.parse(readFileSync(new URL('./fixtures/pasa_t4_dummy.json', import.meta.url)));

function data() {
  const kelas = [...new Set(fx.map((s) => s.kelas))].map((k, i) => ({ kelas_id: `K${i + 1}`, tingkatan: 4, nama: k.replace('4 ', ''), kod: `K${i}`, aktif: true }));
  const kod = [...new Set(fx.flatMap((s) => Object.keys(s.marks)))];
  return {
    exam: { exam_id: 'E2026_01', tingkatan: [4], subjek: kod, skala: { 4: 'MENENGAH_ATAS' }, kaedah_rank: 'GP', status: 'TERBIT' },
    subjek: kod.map((k) => ({ kod: k, nama: k })), kelas, skala, aturan,
    murid: fx.map((s, i) => ({ murid_id: `M${i}`, no_kp: s.no_kp, nama: s.nama, jantina: i % 2 ? 'P' : 'L', status: 'AKTIF' })),
    rows: fx.map((s, i) => ({ murid_id: `M${i}`, tingkatan: 4, kelas_id: kelas.find((k) => s.kelas.endsWith(k.nama.toUpperCase()) || s.kelas.toUpperCase().endsWith(k.nama.toUpperCase())).kelas_id, marks: s.marks })),
  };
}

test('bina: padan sample (LS/TLS, kedudukan kelas dan tingkatan) 51/51', () => {
  const l = bina(data());
  assert.equal(l.length, 51);
  l.forEach((m, i) => {
    assert.equal(m.ls ? 'LS' : 'TLS', fx[i].keputusan);
    assert.equal(m.rankTing, Number(fx[i].kdt.split('/')[0]), m.nama);
    assert.equal(m.rankKelas, Number(fx[i].kdk.split('/')[0]), m.nama);
    assert.equal(m.bilTing, 51);
  });
});

test('bina: kaedah LULUS_GP pada skala UASA menyusun murid ada F atau TH selepas yang lulus semua', () => {
  const d = data();
  const markah = { M0: { BM: 90, SJ: 90, BI: 10 }, M1: { BM: 40, SJ: 40, BI: 40 }, M2: { BM: 90, SJ: 90, BI: 'TH' }, M3: { BM: 70, SJ: 70, BI: null } };
  d.rows = Object.entries(markah).map(([murid_id, marks]) => ({ murid_id, tingkatan: 1, kelas_id: 'K1', marks }));
  d.exam = { ...d.exam, tingkatan: [1], subjek: ['BM', 'SJ', 'BI'], skala: { 1: 'UASA' }, kaedah_rank: 'LULUS_GP' };
  const ikut = (kaedah) => Object.fromEntries(bina({ ...d, exam: { ...d.exam, kaedah_rank: kaedah } }).map((m) => [m.id, [m.rankKelas, m.rankTing]]));
  assert.deepEqual(ikut('LULUS_GP'), { M3: [1, 1], M1: [2, 2], M0: [3, 3], M2: [4, 4] });
  assert.deepEqual(ikut('GP'), { M3: [1, 1], M0: [2, 2], M2: [3, 3], M1: [4, 4] });
});

test('ringkas: KPI sama dengan kiraan bebas daripada fixture', () => {
  const l = bina(data());
  const r = ringkas(l);
  const purata = fx.reduce((s, x) => s + x.purata, 0) / 51;
  const gp = fx.reduce((s, x) => s + x.gp, 0) / 51;
  let ent = 0; let lulus = 0; let a = 0;
  for (const x of fx) for (const g of Object.values(x.gred)) { ent++; if (g !== 'G') lulus++; if (g.startsWith('A')) a++; }
  assert.equal(r.bil, 51);
  assert.ok(Math.abs(r.purata - purata) < 1e-9);
  assert.ok(Math.abs(r.gp - gp) < 1e-9);
  assert.equal(r.ls, fx.filter((x) => x.keputusan === 'LS').length);
  assert.equal(r.ls + r.tls, 51);
  assert.ok(Math.abs(r.pA - a / ent) < 1e-12);
  assert.ok(Math.abs(r.pLulus - lulus / ent) < 1e-12, 'lulus ikut medan lulus skala (G sahaja gagal? semak skala)');
});

test('taburan, urutan gred, statistik subjek, heatmap', () => {
  const l = bina(data());
  const t = taburan(l, 'BM');
  assert.equal(Object.values(t).reduce((s, v) => s + v, 0), 51);
  assert.deepEqual(urutanGred(l, skala).slice(0, 3), ['A+', 'A', 'A-']);
  const s = statSubjek(l, 'BM');
  assert.equal(s.calon, 51);
  const manual = fx.reduce((a, x) => a + x.marks.BM, 0) / 51;
  assert.ok(Math.abs(s.purata - manual) < 1e-9);
  assert.equal(s.tertinggi, Math.max(...fx.map((x) => x.marks.BM)));
  const hm = heatmap(l, ['BM']);
  assert.equal(hm.length, 2);
  const k1 = fx.filter((x) => x.kelas === '4 IBNU AMIR');
  const sel = hm.find((h) => /AMIR/i.test(h.kelas)).sel.BM;
  assert.ok(Math.abs(sel - k1.reduce((a, x) => a + x.marks.BM, 0) / k1.length) < 1e-9);
});

test('kategori intervensi ikut ATURAN: lemah (E,G) 3+ kritikal, 1-2 bersasar, A separuh cemerlang', () => {
  const d = data();
  const sk = (marks) => bina({ ...d, murid: [{ murid_id: 'X', no_kp: '1', nama: 'X' }], rows: [{ murid_id: 'X', tingkatan: 4, kelas_id: d.kelas[0].kelas_id, marks }] })[0].kategori;
  assert.equal(sk({ BM: 10, BI: 10, SJ: 10, MATH: 90 }), 'Intervensi Kritikal');
  assert.equal(sk({ BM: 10, BI: 90, SJ: 90, MATH: 90 }), 'Intervensi Bersasar');
  assert.equal(sk({ BM: 95, BI: 92, SJ: 60, MATH: 61 }), 'Potensi Cemerlang');
  assert.equal(sk({ BM: 50, BI: 55, SJ: 60, MATH: 62 }), 'Potensi Peningkatan');
  assert.equal(sk({ BM: 66, BI: 66, SJ: 62, MATH: 70 }), 'Pencapaian Mantap');
  assert.equal(sk({ BM: null }), 'Tiada markah');
  assert.equal(sk({ BM: 'TH', BI: 'TH', SJ: 'TH', MATH: 90 }), 'Intervensi Kritikal', 'TH dikira lemah');
  assert.equal(aturanKonfig(aturan).wajib.join(), 'BM,SJ');
});

test('F-17: gagal BM/SJ, analisis penuh, ranking subjek dengan seri', () => {
  const l = bina(data());
  const g = gagalBMSJ(l);
  assert.ok(g.bmSahaja.length + g.sjSahaja.length + g.kedua.length <= l.length);
  const p = penuh(l);
  assert.equal(p.daftar, 51);
  assert.equal(p.ls + p.tls, 51);
  assert.equal(p.semuaA, fx.filter((x) => Object.values(x.gred).every((v) => v.startsWith('A'))).length);
  assert.equal(p.lsmp, fx.filter((x) => !Object.values(x.gred).includes('G')).length);
  assert.equal(Object.values(p.taburanA).reduce((s, v) => s + v, 0), 51);
  const rk = rankSubjek(l, 'BM', 'tingkatan');
  assert.equal(rk.length, 51);
  assert.equal(rk[0].rank, 1);
  assert.equal(rk[0].markah, Math.max(...fx.map((x) => x.marks.BM)));
  assert.ok(rk.every((x, i) => i === 0 || x.markah <= rk[i - 1].markah));
  assert.equal(rankSubjek(l, 'BM', 'kelas').filter((x) => x.rank === 1).length >= 2, true, 'rank 1 setiap kelas');
});

test('TH: bilangan murid tak hilang, hadir semua tak kira murid TH', () => {
  const d = data();
  d.rows[0].marks.BM = 'TH';
  const l = bina(d);
  assert.equal(l[0].hadirSemua, false);
  assert.equal(l[0].ls, false, 'TH dalam BM = TLS ikut polisi');
  assert.equal(penuh(l).hadirSemua, 50);
});

test('F-11 rumusan automatik: ayat berasaskan angka, boleh diramal', async () => {
  const { rumusanSubjek } = await import('../public/shared/rumusan.js');
  const l = bina(data());
  const r = rumusanSubjek({ kod: 'BM', nama: 'Bahasa Melayu', list: l });
  assert.match(r[0], /dicalonkan oleh 51 murid/);
  assert.ok(r.some((x) => /Kelas terbaik ialah/.test(x)));
  assert.ok(r.some((x) => /^Cadangan:/.test(x)));
  assert.match(r[0], new RegExp(statSubjek(l, 'BM').purata.toFixed(2)));
  assert.deepEqual(rumusanSubjek({ kod: 'XX', list: l }), ['Tiada markah untuk subjek ini dalam pilihan semasa.']);
  assert.deepEqual(rumusanSubjek({ kod: 'BM', nama: 'BM', list: l }), rumusanSubjek({ kod: 'BM', nama: 'BM', list: l }));
});
