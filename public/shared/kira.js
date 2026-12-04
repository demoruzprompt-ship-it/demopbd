// Modul kiraan dikongsi browser dan Worker (BSD seksyen 3, "Peraturan kiraan"). Fungsi tulen, tiada akses DOM/rangkaian.
//
// POLISI: peraturan yang MASIH PERLU DISAHKAN cikgu. Tukar di sini sahaja.
export const POLISI = {
  TH_GP: 'MATA_MAKSIMUM', // TH dikira subjek diambil dengan mata tertinggi dalam skema (sample tiada TH; andaian BSD)
  TH_LULUS: 'GAGAL', // TH dikira gagal bagi LS/TLS (andaian BSD)
  TLS_DI_BAWAH: true, // Ranking GP: semua LS dahulu, TLS selepasnya. DISAHKAN: padan 51/51 murid sample PASA T4 2026
};

const bulat = (n) => Math.round(n * 1e9) / 1e9;

/** Isih gred daripada markah minimum tertinggi. skema = [{gred, min, mata, lulus:'YA'|'TIDAK'}] */
export const isihSkema = (skema) => [...skema].sort((a, b) => b.min - a.min);

/** Gred bagi satu markah nombor. Pulang objek skema yang sepadan, atau null jika di bawah semua min. */
export function gredDari(markah, skema) {
  if (typeof markah !== 'number' || Number.isNaN(markah)) return null;
  return isihSkema(skema).find((g) => markah >= g.min) || null;
}

export const mataTertinggi = (skema) => Math.max(...skema.map((g) => g.mata));
export const adalahNombor = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * Kira keputusan seorang murid.
 * marks: { KOD: number | 'TH' | null }   (null/undefined = tidak ambil subjek)
 * skema: skema gred bagi tingkatan murid
 * opsyen: { wajibLulus: [kod], lsTls: boolean }
 */
export function kiraMurid(marks, skema, { wajibLulus = [], lsTls = false } = {}) {
  const gred = {};
  let jumlah = 0;
  let bilNombor = 0;
  let mata = 0;
  let bilDiambil = 0;
  const gagal = [];
  for (const [kod, v] of Object.entries(marks)) {
    if (v === null || v === undefined || v === '') continue; // tak ambil
    bilDiambil++;
    if (v === 'TH') {
      gred[kod] = { gred: 'TH', mata: POLISI.TH_GP === 'MATA_MAKSIMUM' ? mataTertinggi(skema) : 0, lulus: POLISI.TH_LULUS === 'GAGAL' ? 'TIDAK' : 'YA' };
      mata += gred[kod].mata;
      if (gred[kod].lulus === 'TIDAK') gagal.push(kod);
      continue;
    }
    const g = gredDari(v, skema);
    if (!g) throw new Error(`Tiada gred untuk markah ${v}: skema tak lengkap (perlu min 0)`);
    gred[kod] = { gred: g.gred, mata: g.mata, lulus: g.lulus };
    jumlah += v;
    bilNombor++;
    mata += g.mata;
    if (g.lulus === 'TIDAK') gagal.push(kod);
  }
  const out = {
    jumlah,
    purata: bilNombor ? jumlah / bilNombor : null, // TH tak dikira dalam purata (PRD seksyen 8.6)
    gp: bilDiambil ? mata / bilDiambil : null,
    bilSubjek: bilDiambil,
    gred,
    gagal,
    ls: null,
  };
  if (lsTls) out.ls = !wajibLulus.some((k) => gred[k] && gred[k].lulus === 'TIDAK');
  return out;
}

/**
 * Kedudukan (seri dapat ranking sama: 1,1,3).
 * items: [{id, gp, jumlah, purata, ls}], kaedah: 'GP' | 'PURATA'
 * GP: LS dahulu (jika TLS_DI_BAWAH), GP menaik, jumlah menurun. PURATA: purata menurun.
 * Pulang Map id -> kedudukan. Murid tanpa markah langsung tak diberi kedudukan.
 */
export function kedudukan(items, kaedah = 'GP') {
  const sah = items.filter((x) => (kaedah === 'GP' ? x.gp !== null && x.gp !== undefined : x.purata !== null && x.purata !== undefined));
  const kunci = (x) =>
    kaedah === 'GP' ? [POLISI.TLS_DI_BAWAH && x.ls === false ? 1 : 0, bulat(x.gp), -bulat(x.jumlah)] : [-bulat(x.purata)];
  const cmp = (a, b) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return 0;
  };
  const isih = sah.map((x) => ({ id: x.id, k: kunci(x) })).sort((a, b) => cmp(a.k, b.k));
  const out = new Map();
  let prev = null;
  let rank = 0;
  isih.forEach((x, i) => {
    if (!prev || cmp(prev, x.k) !== 0) {
      rank = i + 1;
      prev = x.k;
    }
    out.set(x.id, rank);
  });
  return out;
}
