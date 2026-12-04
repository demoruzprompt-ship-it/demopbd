// Definisi tab dan data seed. Rujukan: BSD seksyen 3 dan 6.

export const TABS = {
  META: ['kunci', 'nilai'],
  TETAPAN: ['kunci', 'nilai'],
  PENGGUNA: ['email', 'nama', 'role', 'status', 'dicipta_pada'],
  MURID: ['murid_id', 'no_kp', 'nama', 'jantina', 'status'],
  KELAS: ['kelas_id', 'tingkatan', 'nama', 'kod', 'guru_kelas', 'aktif'],
  ENROLMEN: ['tahun', 'murid_id', 'tingkatan', 'kelas_id', 'nota'],
  SUBJEK: ['kod', 'nama', 'tingkatan', 'susunan', 'aktif'],
  SKALA_GRED: ['skema_id', 'gred', 'min', 'mata', 'lulus', 'susunan'],
  ATURAN: ['kategori', 'jenis_syarat', 'nilai', 'susunan', 'teks_cadangan'],
  PEPERIKSAAN: ['exam_id', 'tahun', 'nama', 'tingkatan', 'subjek', 'skala', 'tarikh', 'status', 'tab', 'kaedah_rank'],
  ULASAN: ['ulasan_id', 'teks', 'susunan'],
  ULASAN_MURID: ['exam_id', 'murid_id', 'teks'],
  LOG: ['masa', 'email', 'tindakan', 'rujukan', 'ringkasan'],
};

// Lajur no_kp mesti format teks supaya sifar depan tak hilang (BSD seksyen 6)
export const TEXT_COLUMNS = { MURID: [1] };

const SUBJEK_ATAS = [
  ['BM', 'Bahasa Melayu'],
  ['SJ', 'Sejarah'],
  ['MATH', 'Matematik'],
  ['BI', 'Bahasa Inggeris'],
  ['PAI', 'Pendidikan Islam'],
  ['ADD MATH', 'Matematik Tambahan'],
  ['FZ', 'Fizik'],
  ['KIM', 'Kimia'],
  ['BIO', 'Biologi'],
  ['HIFZ', 'Hifz Al-Quran'],
  ['MAH', 'Maharat Al-Quran'],
  ['BA', 'Bahasa Arab'],
  ['PJPK', 'Pendidikan Jasmani dan Kesihatan'],
];
// Nama daripada screenshot T2, perlu disahkan cikgu (BSD seksyen 6)
// Subjek yang diajar di semua tingkatan (disahkan: BM, BI, PAI, PJPK diajar T1-T5)
const SEMUA_TINGKATAN = new Set(['BM', 'BI', 'PAI', 'PJPK']);
const SUBJEK_RENDAH = [
  ['MAT', 'Matematik'],
  ['SEJ', 'Sejarah'],
  ['SN', 'Sains'],
  ['GEO', 'Geografi'],
  ['RBT', 'Reka Bentuk dan Teknologi'],
];

const UASA = [
  ['A', 82, 1, 'YA'],
  ['B', 66, 2, 'YA'],
  ['C', 50, 3, 'YA'],
  ['D', 35, 4, 'YA'],
  ['E', 20, 5, 'YA'],
  ['F', 0, 6, 'TIDAK'],
];
// Mata 0-9, disahkan: GP murid pertama sample = 19 mata / 13 subjek = 1.4615
const MENENGAH_ATAS = [
  ['A+', 90, 0, 'YA'],
  ['A', 80, 1, 'YA'],
  ['A-', 70, 2, 'YA'],
  ['B+', 65, 3, 'YA'],
  ['B', 60, 4, 'YA'],
  ['C+', 55, 5, 'YA'],
  ['C', 50, 6, 'YA'],
  ['D', 45, 7, 'YA'],
  ['E', 40, 8, 'YA'],
  ['G', 0, 9, 'TIDAK'],
];

// Format ATURAN (reka bentuk Fasa 0, BSD tak tetapkan format nilai):
//  - kategori "KONFIG" = tetapan pembantu, bukan kategori intervensi; enjin kategori mesti langkau.
//  - baris kategori dinilai ikut `susunan`, padanan pertama dipakai.
const ATURAN = [
  ['KONFIG', 'KUMPULAN_LEMAH', 'UASA:E,F;MENENGAH_ATAS:E,G', 0, ''],
  ['KONFIG', 'WAJIB_LULUS', 'BM,SJ', 0, ''],
  ['Intervensi Kritikal', 'LEMAH_MIN', '3', 1, 'Perlukan intervensi segera dalam beberapa subjek.'],
  ['Intervensi Bersasar', 'LEMAH_ANTARA', '1-2', 2, 'Perlukan bimbingan bersasar dalam subjek yang lemah.'],
  ['Potensi Cemerlang', 'NISBAH_A_MIN', '0.5', 3, 'Berpotensi cemerlang, kekalkan momentum.'],
  ['Potensi Peningkatan', 'NISBAH_CD_MIN', '0.5', 4, 'Berpotensi meningkat dengan usaha tambahan.'],
  ['Pencapaian Mantap', 'LAIN_LAIN', '', 5, 'Pencapaian stabil, teruskan usaha.'],
];

/**
 * Seed setiap tab. `key` = indeks lajur yang menentukan baris sudah wujud (idempotent).
 * META tak dimasukkan di sini kerana setup_selesai ditulis paling akhir.
 */
export function buildSeeds({ adminEmail, tahun, nowIso }) {
  const subjek = [
    ...SUBJEK_ATAS.map(([k, n], i) => [k, n, SEMUA_TINGKATAN.has(k) ? '1,2,3,4,5' : '4,5', i + 1, 'YA']),
    ...SUBJEK_RENDAH.map(([k, n], i) => [k, n, '1,2,3', SUBJEK_ATAS.length + i + 1, 'YA']),
  ];
  return {
    META: { key: [0], rows: [['schema_version', '1'], ['data_version', '1'], ['tahun_semasa', String(tahun)]] },
    TETAPAN: {
      key: [0],
      rows: ['nama_sekolah', 'logo_url', 'motto', 'nama_pengetua', 'nama_su_peperiksaan'].map((k) => [k, '']),
    },
    PENGGUNA: { key: [0], rows: [[adminEmail.toLowerCase(), 'Admin', 'ADMIN', 'AKTIF', nowIso]] },
    SUBJEK: { key: [0], rows: subjek },
    SKALA_GRED: {
      key: [0, 1],
      rows: [
        ...UASA.map(([g, min, mata, lulus], i) => ['UASA', g, min, mata, lulus, i + 1]),
        ...MENENGAH_ATAS.map(([g, min, mata, lulus], i) => ['MENENGAH_ATAS', g, min, mata, lulus, i + 1]),
      ],
    },
    ATURAN: { key: [0, 1], rows: ATURAN },
  };
}
