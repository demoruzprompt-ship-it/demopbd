// Jana data dummy untuk cuba sistem. Semua nama dan No. KP rekaan (kod tempat "99" tak wujud pada MyKad sebenar).
// Guna: node scripts/jana-dummy.mjs  -> tulis ke folder dummy/
import fs from 'node:fs';
import { buildSeeds } from '../src/schema.js';
import { kiraMurid, kedudukan } from '../public/shared/kira.js';

const OUT = new URL('../dummy/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
let s = 2026;
const rnd = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const pilih = (a) => a[Math.floor(rnd() * a.length)];
const klip = (n) => Math.max(0, Math.min(100, Math.round(n)));

const seed = buildSeeds({ adminEmail: 'a@b.my', tahun: 2026, nowIso: 'x' }).SKALA_GRED.rows;
const skala = (id) => seed.filter((r) => r[0] === id).map(([, gred, min, mata, lulus]) => ({ gred, min, mata, lulus }));
const UASA = skala('UASA'); const MA = skala('MENENGAH_ATAS');

const LELAKI = ['Ahmad', 'Muhammad', 'Mohd', 'Amir', 'Hakim', 'Irfan', 'Danish', 'Haziq', 'Farhan', 'Zikri', 'Aiman', 'Syafiq', 'Najmi', 'Adlan', 'Arif', 'Imran', 'Faiz', 'Hafiz', 'Luqman', 'Zulkifli'];
const PEREMPUAN = ['Nur', 'Siti', 'Aisyah', 'Balqis', 'Husna', 'Nabilah', 'Sofea', 'Alya', 'Farah', 'Damia', 'Aina', 'Insyirah', 'Qistina', 'Hannah', 'Zahra', 'Atiqah', 'Mawar', 'Liyana', 'Syazwani', 'Humaira'];
const AYAH = ['Abdullah', 'Rahman', 'Ismail', 'Yusof', 'Hassan', 'Kamarudin', 'Zainal', 'Razak', 'Othman', 'Samad', 'Jamal', 'Latif', 'Halim', 'Zakaria', 'Mahmud', 'Rashid'];
const NAMA_AKHIR = ['Azman', 'Hidayat', 'Ramli', 'Shukri', 'Wahab', 'Idris', 'Naim', 'Fauzi', 'Kassim', 'Bakar'];

const KELAS = [
  { t: 1, nama: 'Ibnu Amir', kod: 'IA', guru: 'Ustaz Rosli', n: 20, tahunLahir: 2013 },
  { t: 2, nama: 'Ibnu Amir', kod: 'IA', guru: 'Ustazah Salmah', n: 20, tahunLahir: 2012 },
  { t: 3, nama: 'Ibnu Amir', kod: 'IA', guru: 'Cikgu Faridah', n: 12, tahunLahir: 2011 },
  { t: 3, nama: 'Ibnu Kathir', kod: 'IK', guru: 'Ustaz Hasbullah', n: 12, tahunLahir: 2011 },
  { t: 4, nama: 'Ibnu Amir', kod: 'IA', guru: 'Cikgu Norliza', n: 26, tahunLahir: 2010 },
  { t: 4, nama: 'Ibnu Kathir', kod: 'IK', guru: 'Ustaz Zamri', n: 25, tahunLahir: 2010 },
  { t: 5, nama: 'Ibnu Amir', kod: 'IA', guru: 'Cikgu Azhar', n: 20, tahunLahir: 2009 },
];

const guna = new Set(); const kpGuna = new Set();
function namaBaru(L) {
  for (;;) {
    const depan = pilih(L ? LELAKI : PEREMPUAN);
    const n = `${depan} ${pilih(NAMA_AKHIR)} ${L ? 'bin' : 'binti'} ${pilih(AYAH)}`.toUpperCase();
    if (!guna.has(n)) { guna.add(n); return n; }
  }
}
function kpBaru(tahun, L) {
  for (;;) {
    const mm = String(1 + Math.floor(rnd() * 12)).padStart(2, '0'); const dd = String(1 + Math.floor(rnd() * 28)).padStart(2, '0');
    const seq = String(Math.floor(rnd() * 1000)).padStart(3, '0');
    const akhir = L ? pilih([1, 3, 5, 7, 9]) : pilih([0, 2, 4, 6, 8]);
    const kp = `${String(tahun).slice(2)}${mm}${dd}99${seq}${akhir}`;
    if (!kpGuna.has(kp)) { kpGuna.add(kp); return kp; }
  }
}

const murid = [];
for (const k of KELAS) {
  for (let i = 0; i < k.n; i++) {
    const L = i % 2 === 0 ? rnd() < 0.5 : rnd() < 0.5;
    murid.push({ t: k.t, kelas: `${k.t} ${k.nama.toUpperCase()}`, kodKelas: k.kod, nama: namaBaru(L), kp: kpBaru(k.tahunLahir, L), L, upaya: 66 + gauss() * 13 });
  }
}
murid.sort((a, b) => a.t - b.t || a.kelas.localeCompare(b.kelas) || a.nama.localeCompare(b.nama));

const SUBJ_T4 = ['BM', 'SJ', 'MATH', 'BI', 'PAI', 'ADD MATH', 'FZ', 'KIM', 'BIO', 'HIFZ', 'MAH', 'BA', 'PJPK'];
const SUBJ_T123 = ['BM', 'BI', 'PAI', 'PJPK', 'MAT', 'SEJ', 'SN', 'GEO', 'RBT'];
const OFFSET = { BM: 3, SJ: -2, MATH: -6, BI: -3, PAI: 6, 'ADD MATH': -16, FZ: -11, KIM: -11, BIO: -7, HIFZ: 11, MAH: 9, BA: 3, PJPK: 6, MAT: -5, SEJ: 0, SN: -3, GEO: 0, RBT: 2 };
const markah = (m, kod, drift = 0) => klip(m.upaya + drift + (OFFSET[kod] || 0) + gauss() * 8);

// ---- kes khas dalam PASA T4 (untuk uji peraturan) ----
const t4 = murid.filter((m) => m.t === 4);
const khas = {
  gagalBM: t4[3], th: t4[10], lemah: t4[20], semuaA: t4[30], gagalSJ: t4[40],
};
function jana(senarai, subj, drift, tanda = false) {
  for (const m of senarai) {
    m.marks = Object.fromEntries(subj.map((k) => [k, markah(m, k, drift + (m.lemahBonus || 0))]));
  }
  return senarai;
}
t4.forEach((m) => { m.marks = null; });
const eks = {};
eks.pasa = jana(t4, SUBJ_T4, 0);
khas.gagalBM.marks.BM = 34; khas.gagalBM.marks.SJ = Math.max(khas.gagalBM.marks.SJ, 55);
khas.th.marks.FZ = 'TH';
for (const k of SUBJ_T4) { khas.lemah.marks[k] = klip(18 + rnd() * 26); }
for (const k of SUBJ_T4) { khas.semuaA.marks[k] = klip(82 + rnd() * 17); }
khas.gagalSJ.marks.SJ = 31;
const pastikan = (m) => { m.upayaLama = m.upaya; };
// PAT T4: prestasi bergerak sedikit (trend); kes khas BM/SJ diperbaiki, murid lemah sedikit naik
const patMarks = new Map();
for (const m of t4) {
  const lama = m.marks;
  patMarks.set(m, Object.fromEntries(SUBJ_T4.map((k) => [k, typeof lama[k] === 'number' ? klip(lama[k] + gauss() * 6 + (m === khas.lemah ? 14 : 2)) : klip(m.upaya + (OFFSET[k] || 0) + gauss() * 8)])));
}
patMarks.get(khas.gagalBM).BM = 58;
patMarks.get(khas.gagalSJ).SJ = 52;
const uasaList = murid.filter((m) => m.t <= 3);
jana(uasaList, SUBJ_T123, 0);

// ---- output ----
const skemaDari = (t) => (t >= 4 ? MA : UASA);
const tulis = (nama, baris) => fs.writeFileSync(OUT + nama, `${baris.map((r) => r.join('\t')).join('\n')}\n`);
tulis('02-murid-semua.tsv', [['NO IC', 'NAMA', 'KELAS', 'JANTINA'], ...murid.map((m) => [m.kp, m.nama, m.kelas, m.L ? 'L' : 'P'])]);
for (const [t, kelas] of [[4, '4 IBNU AMIR'], [4, '4 IBNU KATHIR']]) tulis(`02-murid-${kelas.toLowerCase().replace(/ /g, '-')}.tsv`, [['NO IC', 'NAMA', 'KELAS', 'JANTINA'], ...murid.filter((m) => m.kelas === kelas).map((m) => [m.kp, m.nama, m.kelas, m.L ? 'L' : 'P'])]);

function failMarkah(nama, senarai, subj, getMarks, denganGred, t) {
  const skema = skemaDari(t);
  const kepala = ['NO IC', 'NAMA', 'KELAS', ...subj.flatMap((k) => (denganGred ? [k, `${k} G`] : [k]))];
  const baris = senarai.map((m) => {
    const mk = getMarks(m);
    const h = kiraMurid(mk, skema, { wajibLulus: ['BM', 'SJ'], lsTls: t >= 4 });
    return [m.kp, m.nama, m.kelas, ...subj.flatMap((k) => (denganGred ? [mk[k], h.gred[k]?.gred ?? ''] : [mk[k]]))];
  });
  tulis(nama, [kepala, ...baris]);
}
for (const kelas of ['4 IBNU AMIR', '4 IBNU KATHIR']) {
  const slug = kelas.toLowerCase().replace(/ /g, '-');
  failMarkah(`03-markah-PASA-T4-${slug}.tsv`, t4.filter((m) => m.kelas === kelas), SUBJ_T4, (m) => m.marks, true, 4);
  failMarkah(`04-markah-PAT-T4-${slug}.tsv`, t4.filter((m) => m.kelas === kelas), SUBJ_T4, (m) => patMarks.get(m), false, 4);
}
failMarkah('05-markah-UASA-T1-T3.tsv', uasaList, SUBJ_T123, (m) => m.marks, false, 1);

// ---- kes ralat ----
const [a, b, c] = [t4[0], t4[1], t4[2]];
const lain = murid.find((m) => m.t === 3);
tulis('K1-murid-ralat.tsv', [['NO IC', 'NAMA', 'KELAS', 'JANTINA'],
  ['100101995001', 'MURID RALAT SATU', '4 IBNU AMIR', 'L'],
  ['100101995001', 'MURID KP SAMA', '4 IBNU AMIR', 'L'],
  ['10010199502', 'KP HILANG SIFAR', '4 IBNU AMIR', 'P'],
  ['100101995033', '=1+1', '4 IBNU AMIR', 'L'],
  ['100101995044', 'KELAS TAK WUJUD', '6 TAK ADA', 'P'],
  ['100101995055', '', '4 IBNU AMIR', 'L'],
  ['A1234567', 'MURID PASPORT SAH', '4 IBNU KATHIR', 'P']]);
const rv = (m, o = {}) => [m.kp, m.nama, m.kelas, ...SUBJ_T4.map((k) => o[k] ?? m.marks[k])];
tulis('K2-markah-ralat-PASA-T4.tsv', [['NO IC', 'NAMA', 'KELAS', ...SUBJ_T4],
  rv(a), rv(b, { BM: 101 }), rv(c, { SJ: 'abc' }), rv(a), ['999999999999', 'TAK WUJUD', '4 IBNU AMIR', ...SUBJ_T4.map(() => 50)],
  ['0' === '1' ? '' : c.kp.slice(1), 'KP 11 DIGIT', '4 IBNU AMIR', ...SUBJ_T4.map(() => 50)],
  rv(lain, {}).map((v, i) => (i >= 3 ? 50 : v))]);

// ---- jawapan semakan ----
const ringkas = (list, skema, t) => {
  const hasil = list.map((m) => ({ m, h: kiraMurid(m.mk, skema, { wajibLulus: ['BM', 'SJ'], lsTls: t >= 4 }) }));
  const rank = kedudukan(hasil.map(({ m, h }) => ({ id: m.kp, gp: h.gp, jumlah: h.jumlah, purata: h.purata, ls: h.ls })), 'GP');
  return { hasil, rank };
};
t4.forEach((m) => { m.mk = m.marks; });
const R = ringkas(t4, MA, 4);
const ls = R.hasil.filter((x) => x.h.ls).length;
const purataSek = R.hasil.reduce((s, x) => s + x.h.purata, 0) / R.hasil.length;
const gpSek = R.hasil.reduce((s, x) => s + x.h.gp, 0) / R.hasil.length;
const top = [...R.hasil].sort((x, y) => R.rank.get(x.m.kp) - R.rank.get(y.m.kp)).slice(0, 5);
const per = (k) => { const a2 = R.hasil.filter((x) => x.m.kelas === k); return `${a2.length} murid, purata ${(a2.reduce((s, x) => s + x.h.purata, 0) / a2.length).toFixed(2)}, LS ${a2.filter((x) => x.h.ls).length}`; };
const k = (m) => { const x = R.hasil.find((y) => y.m === m); return `${m.nama} (${m.kelas}): jumlah ${x.h.jumlah}, purata ${x.h.purata.toFixed(2)}, GP ${x.h.gp.toFixed(2)}, ${x.h.ls ? 'LS' : 'TLS'}, kedudukan tingkatan ${R.rank.get(m.kp)}`; };
fs.writeFileSync(OUT + 'JAWAPAN-SEMAKAN.md', `# Jawapan semakan (PASA T4, selepas import 03-markah-PASA-T4-*)

Angka ini dikira daripada data dummy menggunakan modul kiraan yang sama dengan sistem. Gunakan untuk memastikan import betul, dan semak beberapa murid secara manual dengan kalkulator.

## Sekolah (Tingkatan 4, ${t4.length} murid)
- Purata markah: ${purataSek.toFixed(2)}
- GP purata: ${gpSek.toFixed(2)}
- LS / TLS: ${ls} / ${t4.length - ls}
- 4 Ibnu Amir: ${per('4 IBNU AMIR')}
- 4 Ibnu Kathir: ${per('4 IBNU KATHIR')}

## 5 teratas (kedudukan tingkatan)
${top.map((x) => `- ${k(x.m)}`).join('\n')}

## Kes khas (untuk uji peraturan)
- Gagal BM sahaja (BM 34, gred G): ${k(khas.gagalBM)}
- Gagal Sejarah sahaja (SJ 31, gred G): ${k(khas.gagalSJ)}
- TH dalam Fizik: ${k(khas.th)}
- Murid sangat lemah (kategori Intervensi Kritikal dijangka): ${k(khas.lemah)}
- Murid semua A: ${k(khas.semuaA)}

Nota: peraturan TH dan "gagal BM = TLS" masih andaian yang belum disahkan. Hasil kes TH dan gagal BM bergantung pada andaian itu.
`);
console.log(JSON.stringify({ murid: murid.length, t4: t4.length, uasa: uasaList.length, ls, purataSek: purataSek.toFixed(2) }));

// ---- tahun lalu (untuk Trend Tahunan): murid rekaan baharu, diimport melalui "Import Tahun Lalu" ----
// Diletakkan di hujung supaya janaan rawak data sedia ada (PASA/PAT/UASA 2026) tidak berubah.
const sejarah = (tahun, jenis, kelasList, subj, drift, ting) => {
  const senarai = [];
  for (const k of kelasList) {
    for (let i = 0; i < k.n; i++) {
      const L = rnd() < 0.5;
      senarai.push({ kelas: `${k.t} ${k.nama.toUpperCase()}`, nama: namaBaru(L), kp: kpBaru(2010 - (tahun - 2026) - (k.t - 4), L), upaya: 66 + drift + gauss() * 13 });
    }
  }
  const kepala = ['NO IC', 'NAMA', 'KELAS', ...subj];
  const baris = senarai.map((m) => [m.kp, m.nama, m.kelas, ...subj.map((kod) => markah(m, kod, 0))]);
  tulis(`06-sejarah-${jenis}-${tahun}.tsv`, [kepala, ...baris]);
  return senarai.length;
};
const T4K = (a, b) => [{ t: 4, nama: 'Ibnu Amir', n: a }, { t: 4, nama: 'Ibnu Kathir', n: b }];
const T123K = (n) => [{ t: 1, nama: 'Ibnu Amir', n }, { t: 2, nama: 'Ibnu Amir', n }, { t: 3, nama: 'Ibnu Amir', n: Math.round(n / 2) }, { t: 3, nama: 'Ibnu Kathir', n: Math.round(n / 2) }];
const bilSejarah = {
  'PASA T4 2023': sejarah(2023, 'PASA-T4', T4K(22, 21), SUBJ_T4, -5),
  'PASA T4 2024': sejarah(2024, 'PASA-T4', T4K(24, 23), SUBJ_T4, -2),
  'PASA T4 2025': sejarah(2025, 'PASA-T4', T4K(25, 24), SUBJ_T4, 1),
  'UASA 2024': sejarah(2024, 'UASA', T123K(19), SUBJ_T123, -3),
  'UASA 2025': sejarah(2025, 'UASA', T123K(20), SUBJ_T123, 0),
};
console.log('Sejarah:', bilSejarah);
