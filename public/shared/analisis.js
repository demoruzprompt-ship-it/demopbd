// Analisis dikongsi browser dan Worker (F-07, F-08, F-09, F-17). Fungsi tulen di atas modul kira.js.
import { kiraMurid, kedudukan, isihSkema } from './kira.js';

export const SKEMA_LS = 'MENENGAH_ATAS'; // skema yang guna LS/TLS (BSD)
const norm = (v) => String(v ?? '').trim();
const adalahA = (g) => /^A/.test(g);
const adalahCD = (g) => /^[CD]/.test(g);
const bahagi = (a, b) => (b ? a / b : null);

/** Tafsir baris ATURAN: kumpulan lemah, subjek wajib lulus, senarai kategori ikut susunan. */
export function aturanKonfig(aturan = []) {
  const nilai = (j) => norm(aturan.find((a) => a.kategori === 'KONFIG' && a.jenis_syarat === j)?.nilai);
  const lemah = {};
  nilai('KUMPULAN_LEMAH').split(';').filter(Boolean).forEach((p) => {
    const [s, g = ''] = p.split(':');
    lemah[norm(s)] = new Set(g.split(',').map(norm).filter(Boolean));
  });
  const wajib = nilai('WAJIB_LULUS').split(',').map(norm).filter(Boolean);
  const kategori = aturan.filter((a) => a.kategori !== 'KONFIG').sort((a, b) => a.susunan - b.susunan);
  return { lemah, wajib, kategori };
}

/** Kategori intervensi: padanan pertama mengikut susunan dipakai (BSD ATURAN). */
export function kategoriMurid(hasil, cfg, skemaId) {
  const g = Object.values(hasil.gred);
  const n = g.length;
  if (!n) return { kategori: 'Tiada markah', teks_cadangan: '' };
  const set = cfg.lemah[skemaId] || new Set();
  const lemah = g.filter((x) => set.has(x.gred) || x.gred === 'TH').length;
  const bilA = g.filter((x) => adalahA(x.gred)).length;
  const bilCD = g.filter((x) => adalahCD(x.gred)).length;
  for (const a of cfg.kategori) {
    const v = norm(a.nilai);
    let padan = false;
    if (a.jenis_syarat === 'LEMAH_MIN') padan = lemah >= Number(v);
    else if (a.jenis_syarat === 'LEMAH_ANTARA') { const [lo, hi] = v.split('-').map(Number); padan = lemah >= lo && lemah <= (hi || lo); }
    else if (a.jenis_syarat === 'NISBAH_A_MIN') padan = bilA / n >= Number(v);
    else if (a.jenis_syarat === 'NISBAH_CD_MIN') padan = bilCD / n >= Number(v);
    else if (a.jenis_syarat === 'LAIN_LAIN') padan = true;
    if (padan) return { kategori: a.kategori, teks_cadangan: a.teks_cadangan };
  }
  return { kategori: 'Tiada kategori', teks_cadangan: '' };
}

/**
 * Bina senarai murid terkira daripada data mentah /api/exams/:id/data.
 * data: { exam, subjek, kelas, skala, aturan, murid, rows }
 */
export function bina(data) {
  const { exam, kelas, skala, aturan, murid, rows } = data;
  const cfg = aturanKonfig(aturan);
  const skemaOf = (t) => skala.find((s) => s.skema_id === exam.skala[t])?.gred || [];
  const mById = new Map(murid.map((m) => [m.murid_id, m]));
  const kById = new Map(kelas.map((k) => [k.kelas_id, k]));
  const list = rows.map((r) => {
    const skemaId = exam.skala[r.tingkatan];
    const skema = skemaOf(r.tingkatan);
    const h = kiraMurid(r.marks, skema, { wajibLulus: cfg.wajib, lsTls: skemaId === SKEMA_LS });
    const m = mById.get(r.murid_id) || {};
    const k = kById.get(r.kelas_id);
    const minC = (skema.find((x) => x.gred === 'C') || skema.find((x) => x.gred === 'C+') || { min: 0 }).min;
    const gs = Object.entries(h.gred);
    const kat = kategoriMurid(h, cfg, skemaId);
    const markahMin = (kod) => skema.find((x) => x.gred === h.gred[kod].gred)?.min ?? 0;
    return {
      ...h, id: r.murid_id, no_kp: m.no_kp || '', nama: m.nama || r.murid_id, jantina: m.jantina || '', status: m.status || '',
      tingkatan: r.tingkatan, kelas_id: r.kelas_id, kelas: k ? `${k.tingkatan} ${k.nama}` : r.kelas_id, skemaId, marks: r.marks,
      kategori: kat.kategori, cadangan: kat.teks_cadangan,
      hadirSemua: gs.length > 0 && gs.every(([, g]) => g.gred !== 'TH'),
      semuaA: gs.length > 0 && gs.every(([, g]) => adalahA(g.gred)),
      minC: gs.length > 0 && gs.every(([kod, g]) => g.gred !== 'TH' && markahMin(kod) >= minC),
      lsmp: gs.length > 0 && h.gagal.length === 0,
      bilA: gs.filter(([, g]) => adalahA(g.gred)).length,
    };
  });
  const kaedah = exam.kaedah_rank || 'GP';
  const kumpul = (kunci) => {
    const peta = new Map();
    list.forEach((m) => { const k = m[kunci]; if (!peta.has(k)) peta.set(k, []); peta.get(k).push(m); });
    return peta;
  };
  for (const [kunci, rank, jumlah] of [['kelas_id', 'rankKelas', 'bilKelas'], ['tingkatan', 'rankTing', 'bilTing']]) {
    for (const ahli of kumpul(kunci).values()) {
      const kd = kedudukan(ahli.map((m) => ({ id: m.id, gp: m.gp, jumlah: m.jumlah, purata: m.purata, ls: m.ls, lulusSemua: m.lsmp })), kaedah);
      ahli.forEach((m) => { m[rank] = kd.get(m.id) ?? null; m[jumlah] = kd.size; });
    }
  }
  return list;
}

/** KPI ringkas bagi satu kumpulan murid. % lulus dan % A dikira ke atas semua gred subjek (bukan bilangan murid). */
export function ringkas(list) {
  let ent = 0; let lulus = 0; let a = 0; let sp = 0; let np = 0; let sg = 0; let ng = 0; let ls = 0; let tls = 0;
  for (const m of list) {
    if (m.purata !== null) { sp += m.purata; np++; }
    if (m.gp !== null) { sg += m.gp; ng++; }
    if (m.ls === true) ls++; else if (m.ls === false) tls++;
    for (const g of Object.values(m.gred)) { ent++; if (g.lulus === 'YA') lulus++; if (adalahA(g.gred)) a++; }
  }
  return { bil: list.length, purata: bahagi(sp, np), gp: bahagi(sg, ng), pLulus: bahagi(lulus, ent), pA: bahagi(a, ent), ls, tls, adaLS: ls + tls > 0 };
}

/** Susunan label gred merentas skema yang dipakai (A+ ... G), TH di hujung jika ada. */
export function urutanGred(list, skala) {
  const guna = new Set(list.map((m) => m.skemaId));
  const out = [];
  for (const s of skala) if (guna.has(s.skema_id)) isihSkema(s.gred).forEach((g) => !out.includes(g.gred) && out.push(g.gred));
  if (list.some((m) => Object.values(m.gred).some((g) => g.gred === 'TH'))) out.push('TH');
  return out;
}

/** Bilangan setiap gred. kod = satu subjek, atau semua subjek jika kosong. */
export function taburan(list, kod = null) {
  const c = {};
  for (const m of list) for (const [k, g] of Object.entries(m.gred)) if (!kod || k === kod) c[g.gred] = (c[g.gred] || 0) + 1;
  return c;
}

/** Statistik satu subjek. GPMP = jumlah mata / calon (BSD). */
export function statSubjek(list, kod) {
  const ada = list.filter((m) => m.gred[kod]);
  const nombor = ada.map((m) => m.marks[kod]).filter((v) => typeof v === 'number');
  const mata = ada.reduce((s, m) => s + m.gred[kod].mata, 0);
  const lulus = ada.filter((m) => m.gred[kod].lulus === 'YA').length;
  return {
    kod, calon: ada.length, purata: bahagi(nombor.reduce((s, v) => s + v, 0), nombor.length), tertinggi: nombor.length ? Math.max(...nombor) : null, terendah: nombor.length ? Math.min(...nombor) : null,
    pLulus: bahagi(lulus, ada.length), gpmp: bahagi(mata, ada.length), gred: taburan(ada, kod),
  };
}

/** Purata markah subjek bagi setiap kelas (heatmap). */
export function heatmap(list, kodSubjek) {
  const kelas = [...new Map(list.map((m) => [m.kelas_id, m.kelas])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'ms'));
  return kelas.map(([id, nama]) => {
    const ahli = list.filter((m) => m.kelas_id === id);
    return { kelas_id: id, kelas: nama, sel: Object.fromEntries(kodSubjek.map((k) => [k, statSubjek(ahli, k).purata])) };
  });
}

/** Ranking murid dalam satu subjek (seri dikongsi: 1,1,3). skop: 'tingkatan' | 'kelas'. */
export function rankSubjek(list, kod, skop = 'tingkatan') {
  const ada = list.filter((m) => typeof m.marks[kod] === 'number');
  const kunci = skop === 'kelas' ? 'kelas_id' : 'tingkatan';
  const out = [];
  const kumpul = new Map();
  ada.forEach((m) => { const k = m[kunci]; if (!kumpul.has(k)) kumpul.set(k, []); kumpul.get(k).push(m); });
  for (const ahli of kumpul.values()) {
    ahli.sort((a, b) => b.marks[kod] - a.marks[kod]);
    let rank = 0; let prev = null;
    ahli.forEach((m, i) => { if (prev !== m.marks[kod]) { rank = i + 1; prev = m.marks[kod]; } out.push({ ...m, rank, markah: m.marks[kod], gredSubjek: m.gred[kod].gred }); });
  }
  return out;
}

/** Analisis penuh (F-17) bagi satu kumpulan: daftar, hadir semua, semua A, minimum C, LSMP, LS, TLS, taburan bilangan A, GPS. */
export function penuh(list) {
  const tab = {};
  let mata = 0; let ent = 0;
  for (const m of list) {
    tab[m.bilA] = (tab[m.bilA] || 0) + 1;
    for (const g of Object.values(m.gred)) { mata += g.mata; ent++; }
  }
  return {
    daftar: list.length, hadirSemua: list.filter((m) => m.hadirSemua).length, semuaA: list.filter((m) => m.semuaA).length,
    minC: list.filter((m) => m.minC).length, lsmp: list.filter((m) => m.lsmp).length,
    ls: list.filter((m) => m.ls === true).length, tls: list.filter((m) => m.ls === false).length, taburanA: tab, gps: bahagi(mata, ent),
  };
}

/** Gagal BM sahaja / Sejarah sahaja / kedua-dua (F-17). */
export function gagalBMSJ(list, bm = 'BM', sj = 'SJ') {
  const gagal = (m, k) => m.gred[k]?.lulus === 'TIDAK';
  return {
    bmSahaja: list.filter((m) => gagal(m, bm) && !gagal(m, sj)),
    sjSahaja: list.filter((m) => gagal(m, sj) && !gagal(m, bm)),
    kedua: list.filter((m) => gagal(m, bm) && gagal(m, sj)),
  };
}
