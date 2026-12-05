// Parse dan sahkan markah import (F-06). Dikongsi browser (preview) dan Worker (pengesahan akhir).
import { HEADER_ALIAS, kpError, normalizeKp, squash } from './murid.js';

const up = (s) => squash(s).toUpperCase();

/** Satu sel markah. Pulang {nilai} (number | 'TH' | null) atau {ralat}. */
export function parseNilai(raw) {
  let s = String(raw ?? '').trim();
  if (s === '') return { nilai: null };
  if (/^TH$/i.test(s)) return { nilai: 'TH' };
  if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return { ralat: `Markah "${s.slice(0, 20)}" tak sah (nombor 0-100, TH, atau kosong)` };
  const n = Number(s);
  if (n > 100) return { ralat: `Markah ${n} luar julat 0-100` };
  if (Math.round(n * 100) / 100 !== n) return { ralat: `Markah ${n} lebih 2 tempat perpuluhan` };
  return { nilai: n };
}

/**
 * Parse paste kelas dari sheet (tab). Wajib ada baris tajuk dengan lajur No. KP.
 * subjekPeperiksaan / semuaSubjek: [{kod, nama}]
 * Pulang { ralat?, rows:[{no_kp,nama,kelas,marks:{KOD:raw},gred:{KOD:raw}}], lajur:{subjek:[kod], gred:[kod], diabaikan:[teks], bukanPeperiksaan:[kod], tiada:[kod]} }
 */
export function parseMarksPaste(text, subjekPeperiksaan, semuaSubjek = subjekPeperiksaan) {
  const lines = String(text ?? '').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!lines.length) return { rows: [], lajur: { subjek: [], gred: [], diabaikan: [], bukanPeperiksaan: [], tiada: [] } };
  const cells = lines.map((l) => l.split('\t').map((c) => c.trim()));
  const head = cells[0].map(up);
  const idx = (alias) => head.findIndex((c) => alias.includes(c));
  const iKp = idx(HEADER_ALIAS.no_kp);
  const iNama = idx(HEADER_ALIAS.nama);
  const iKelas = idx(HEADER_ALIAS.kelas);
  const kosongLajur = { subjek: [], gred: [], diabaikan: [], bukanPeperiksaan: [], tiada: [] };
  if (iKp === -1) return { ralat: 'Baris tajuk diperlukan: sertakan lajur NO IC dan kod subjek (BM, SJ, ...) pada baris pertama.', rows: [], lajur: kosongLajur };

  const kodDariTeks = (t, senarai) => senarai.find((s) => up(s.kod) === t || up(s.nama) === t)?.kod;
  const lajur = { subjek: [], gred: [], diabaikan: [], bukanPeperiksaan: [], tiada: [] };
  const subjIdx = {};
  const gredIdx = {};
  head.forEach((t, i) => {
    if (i === iKp || i === iNama || i === iKelas || t === '') return;
    const dalam = kodDariTeks(t, subjekPeperiksaan);
    if (dalam && !(dalam in subjIdx)) { subjIdx[dalam] = i; lajur.subjek.push(dalam); return; }
    const m = t.match(/^(.+?)\s+G$/);
    const asas = m && (kodDariTeks(m[1], semuaSubjek) || kodDariTeks(m[1], subjekPeperiksaan));
    if (asas) { gredIdx[asas] = i; lajur.gred.push(asas); return; }
    const lain = kodDariTeks(t, semuaSubjek);
    if (lain) { lajur.bukanPeperiksaan.push(lain); return; }
    lajur.diabaikan.push(cells[0][i]);
  });
  lajur.tiada = subjekPeperiksaan.map((s) => s.kod).filter((k) => !(k in subjIdx));
  const rows = cells.slice(1).map((r) => ({
    no_kp: normalizeKp(r[iKp] ?? ''),
    nama: iNama >= 0 ? r[iNama] ?? '' : '',
    kelas: iKelas >= 0 ? r[iKelas] ?? '' : '',
    marks: Object.fromEntries(Object.entries(subjIdx).map(([k, i]) => [k, r[i] ?? ''])),
    gred: Object.fromEntries(Object.entries(gredIdx).map(([k, i]) => [k, r[i] ?? ''])),
  }));
  return { rows, lajur };
}

/**
 * Sahkan baris markah.
 * baris: {no_kp? | murid_id?, nama?, kelas?, marks:{KOD:raw}}
 * ctx: { exam:{tahun,tingkatan:[],subjek:[kod]}, muridByKp:Map, muridById:Map, enrol:Map(murid_id->{tingkatan,kelas_id}),
 *        sedia:Set(murid_id), subjekTingkatan:Map(kod->Set<tingkatan>), subjekNama?:Map(kod->nama), kelasNama?:Map(kelas_id->teks) }
 * Pulang [{data:{murid_id,tingkatan,kelas_id,marks}, ralat:[], amaran:[], ganti:boolean}]
 */
export function validateMarkRows(baris, ctx) {
  const dalamExam = new Set(ctx.exam.subjek);
  const pertama = new Map();
  return baris.map((b, i) => {
    const ralat = [];
    const amaran = [];
    let murid = null;
    if (b.murid_id) {
      murid = ctx.muridById.get(b.murid_id) || null;
      if (!murid) ralat.push('Murid tak dijumpai');
    } else {
      const kp = normalizeKp(b.no_kp);
      const e = kpError(kp);
      if (e) ralat.push(e);
      else {
        murid = ctx.muridByKp.get(kp) || null;
        if (!murid) ralat.push(/^\d{11}$/.test(kp) && ctx.muridByKp.has(`0${kp}`) ? 'No. KP 11 digit: mungkin hilang sifar di depan' : 'No. KP tak dijumpai dalam senarai murid');
      }
    }
    let en = null;
    if (murid) {
      if (pertama.has(murid.murid_id)) ralat.push(`Murid berulang dalam paste (sama dengan baris ${pertama.get(murid.murid_id) + 1})`);
      else pertama.set(murid.murid_id, i);
      en = ctx.enrol.get(murid.murid_id) || null;
      if (!en) ralat.push(`Murid tiada enrolmen tahun ${ctx.exam.tahun}`);
      else if (!ctx.exam.tingkatan.includes(Number(en.tingkatan))) ralat.push(`Tingkatan ${en.tingkatan} tiada dalam peperiksaan ini`);
      if (murid.status && murid.status !== 'AKTIF') amaran.push(`Status murid ${murid.status}`);
      if (b.nama && up(b.nama) !== up(murid.nama)) amaran.push(`Nama dalam paste "${squash(b.nama)}" tak sama dengan sistem "${murid.nama}"`);
      if (b.kelas && en && ctx.kelasNama?.get(en.kelas_id)) {
        const terima = [].concat(ctx.kelasNama.get(en.kelas_id)).map(up); // nama kelas boleh disenaraikan: "4 IBNU AMIR", "IBNU AMIR", "IA"
        if (!terima.includes(up(b.kelas))) amaran.push(`Kelas dalam paste "${squash(b.kelas)}" berbeza dengan enrolmen "${[].concat(ctx.kelasNama.get(en.kelas_id))[0]}"`);
      }
    }
    const marks = {};
    for (const [kod, raw] of Object.entries(b.marks || {})) {
      if (!dalamExam.has(kod)) { ralat.push(`Subjek ${kod} bukan dalam peperiksaan ini`); continue; }
      const p = parseNilai(raw);
      if (p.ralat) { ralat.push(`${kod}: ${p.ralat}`); continue; }
      if (p.nilai !== null && en && ctx.exam.tingkatan.includes(Number(en.tingkatan))) { // tingkatan salah sudah dilapor sekali di atas
        const t = ctx.subjekTingkatan.get(kod);
        if (t && !t.has(Number(en.tingkatan))) { ralat.push(`${kod}: subjek tak diajar di tingkatan ${en.tingkatan}`); continue; }
      }
      marks[kod] = p.nilai;
    }
    return {
      data: { murid_id: murid?.murid_id || '', tingkatan: en ? Number(en.tingkatan) : null, kelas_id: en?.kelas_id || '', marks },
      ralat,
      amaran,
      ganti: !!(murid && ctx.sedia.has(murid.murid_id)),
    };
  });
}
