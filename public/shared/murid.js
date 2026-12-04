// Logik murid yang dikongsi browser (preview) dan Worker (pengesahan akhir). Tiada akses DOM atau rangkaian.

export const HEADER_ALIAS = {
  no_kp: ['NO IC', 'NO. IC', 'NO KP', 'NO. KP', 'NOKP', 'IC', 'NO KP/PASPORT', 'NO. KP/PASPORT', 'NO PASPORT'],
  nama: ['NAMA', 'NAMA PELAJAR', 'NAMA MURID', 'NAMA PENUH'],
  kelas: ['KELAS'],
  jantina: ['JANTINA', 'JANTINA (L/P)', 'L/P'],
};
export const MAX_NAMA = 120;

export const normalizeKp = (v) => String(v ?? '').trim().replace(/^'/, '').replace(/[\s-]/g, '').toUpperCase();
export const squash = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');

/** Pulang mesej ralat atau null. */
export function kpError(kp) {
  if (!kp) return 'No. KP kosong';
  if (/^\d{12}$/.test(kp)) return null;
  if (/^\d+$/.test(kp)) {
    if (kp.length === 11) return 'No. KP 11 digit: mungkin hilang sifar di depan';
    return `No. KP mesti 12 digit (ada ${kp.length})`;
  }
  if (/^(?=.*[A-Z])[A-Z0-9]{6,15}$/.test(kp)) return null; // nombor pasport
  return 'No. KP tak sah (12 digit atau nombor pasport)';
}

export function jantinaDariKp(kp) {
  return /^\d{12}$/.test(kp) ? (Number(kp[11]) % 2 === 1 ? 'L' : 'P') : null;
}

export function normJantina(v) {
  const s = String(v ?? '').trim().toUpperCase();
  if (['L', 'LELAKI', 'M', 'MALE'].includes(s)) return 'L';
  if (['P', 'PEREMPUAN', 'F', 'FEMALE'].includes(s)) return 'P';
  return null;
}

const key = (s) => squash(s).toUpperCase();

/** Cari kelas daripada teks seperti "4 IBNU AMIR", "4 IA", "4IA" atau "IA" (jika unik). */
export function resolveKelas(teks, kelasList) {
  const t = key(teks);
  if (!t) return null;
  const hits = kelasList.filter((k) => {
    const nama = key(k.nama);
    const kod = key(k.kod);
    return [`${k.tingkatan} ${nama}`, `${k.tingkatan} ${kod}`, `${k.tingkatan}${kod}`, `${k.tingkatan}${nama}`].includes(t);
  });
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) return null;
  const loose = kelasList.filter((k) => key(k.nama) === t || key(k.kod) === t);
  return loose.length === 1 ? loose[0] : null;
}

/** Tampal dari Excel/Sheets (tab). Pulang { rows:[{no_kp,nama,kelas,jantina}], header } */
export function parsePaste(text) {
  const lines = String(text ?? '').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!lines.length) return { rows: [], header: false };
  const cells = lines.map((l) => l.split('\t').map((c) => c.trim()));
  const first = cells[0].map(key);
  const find = (alias) => first.findIndex((c) => alias.includes(c));
  const idx = Object.fromEntries(Object.entries(HEADER_ALIAS).map(([k, a]) => [k, find(a)]));
  const header = idx.no_kp !== -1 && idx.nama !== -1;
  const map = header ? idx : { no_kp: 0, nama: 1, kelas: 2, jantina: 3 }; // tanpa header: no_kp, nama, kelas, jantina
  const rows = (header ? cells.slice(1) : cells).map((r) => ({
    no_kp: map.no_kp >= 0 ? r[map.no_kp] ?? '' : '',
    nama: map.nama >= 0 ? r[map.nama] ?? '' : '',
    kelas: map.kelas >= 0 ? r[map.kelas] ?? '' : '',
    jantina: map.jantina >= 0 ? r[map.jantina] ?? '' : '',
  }));
  return { rows, header };
}

/**
 * Sahkan baris murid. Setiap baris: { no_kp, nama, jantina, kelas_id? atau kelas (teks) }.
 * ctx: { kelasList:[{kelas_id,tingkatan,nama,kod,aktif}], existingKp:Set<string> }
 * Pulang array {data:{no_kp,nama,jantina,kelas_id,tingkatan}, ralat:[...]} ikut turutan input.
 */
export function validateRows(rows, { kelasList, existingKp }) {
  const seen = new Map();
  rows.forEach((r, i) => {
    const kp = normalizeKp(r.no_kp);
    if (kp && !kpError(kp)) seen.set(kp, [...(seen.get(kp) || []), i]);
  });
  return rows.map((r, i) => {
    const ralat = [];
    const kp = normalizeKp(r.no_kp);
    const e = kpError(kp);
    if (e) ralat.push(e);
    else if (existingKp.has(kp)) ralat.push('No. KP sudah wujud dalam sistem');
    else if (seen.get(kp)[0] !== i) ralat.push(`No. KP berulang dalam paste (sama dengan baris ${seen.get(kp)[0] + 1})`); // baris pertama kekal sah
    const nama = squash(r.nama);
    if (!nama) ralat.push('Nama kosong');
    else if (nama.length > MAX_NAMA) ralat.push(`Nama melebihi ${MAX_NAMA} aksara`);
    else if (/[\u0000-\u001f]/.test(nama)) ralat.push('Nama mengandungi aksara tak sah');
    let kelas = null;
    if (r.kelas_id) kelas = kelasList.find((k) => k.kelas_id === r.kelas_id) || null;
    else if (r.kelas) kelas = resolveKelas(r.kelas, kelasList);
    if (!kelas) ralat.push(r.kelas_id || r.kelas ? `Kelas "${r.kelas_id || r.kelas}" tak dijumpai` : 'Kelas kosong');
    else if (kelas.aktif === false) ralat.push(`Kelas ${kelas.nama} tak aktif`);
    let jantina = normJantina(r.jantina);
    if (!jantina && String(r.jantina ?? '').trim() !== '') ralat.push('Jantina mesti L atau P');
    if (!jantina && !e) jantina = jantinaDariKp(kp);
    if (!jantina && !ralat.some((x) => x.startsWith('Jantina'))) ralat.push('Jantina diperlukan (nombor pasport)');
    return { data: { no_kp: kp, nama, jantina: jantina || '', kelas_id: kelas?.kelas_id || '', tingkatan: kelas?.tingkatan ?? null }, ralat };
  });
}
