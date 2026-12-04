// Rumusan automatik laporan panitia (F-11): berasaskan peraturan, bukan AI. Pengguna boleh edit sebelum cetak.
import { statSubjek } from './analisis.js';

const p = (v) => (v == null ? '-' : `${(v * 100).toFixed(1)}%`);
const n = (v) => (v == null ? '-' : Number(v).toFixed(2));

/** list = murid terkira (analisis.bina) dalam skop (tingkatan). Pulang senarai ayat. */
export function rumusanSubjek({ kod, nama, list, kelasList = null }) {
  const calon = list.filter((m) => m.gred[kod]);
  if (!calon.length) return ['Tiada markah untuk subjek ini dalam pilihan semasa.'];
  const st = statSubjek(calon, kod);
  const ayat = [];
  ayat.push(`Subjek ${nama || kod} dicalonkan oleh ${st.calon} murid dengan purata markah ${n(st.purata)}, peratus lulus ${p(st.pLulus)} dan GPMP ${n(st.gpmp)}.`);
  const kelas = kelasList || [...new Map(calon.map((m) => [m.kelas_id, m.kelas])).entries()];
  if (kelas.length > 1) {
    const s = kelas.map(([id, nm]) => ({ nm, ...statSubjek(calon.filter((m) => m.kelas_id === id), kod) })).filter((x) => x.calon && x.purata != null).sort((a, b) => b.purata - a.purata);
    if (s.length > 1) ayat.push(`Kelas terbaik ialah ${s[0].nm} (purata ${n(s[0].purata)}), manakala kelas terendah ialah ${s[s.length - 1].nm} (purata ${n(s[s.length - 1].purata)}), jurang ${(s[0].purata - s[s.length - 1].purata).toFixed(2)} markah.`);
  }
  const bilA = calon.filter((m) => /^A/.test(m.gred[kod].gred)).length;
  const gagal = calon.filter((m) => m.gred[kod].lulus === 'TIDAK');
  ayat.push(`${bilA} murid (${p(bilA / calon.length)}) memperoleh gred A dan ${gagal.length} murid (${p(gagal.length / calon.length)}) tidak lulus.`);
  const kritikal = calon.filter((m) => m.kategori === 'Intervensi Kritikal').length;
  const bersasar = calon.filter((m) => m.kategori === 'Intervensi Bersasar').length;
  if (kritikal || bersasar) ayat.push(`Daripada calon subjek ini, ${kritikal} murid berada dalam kategori Intervensi Kritikal dan ${bersasar} murid dalam Intervensi Bersasar.`);
  if (st.pLulus != null && st.pLulus < 0.8) ayat.push('Cadangan: laksanakan kelas pemulihan atau bimbingan bersasar untuk murid yang tidak lulus, dan semak teknik pengajaran topik yang paling lemah.');
  else if (st.pA != null && bilA / calon.length < 0.2) ayat.push('Cadangan: pencapaian lulus memuaskan, tetapi tumpukan program pengayaan untuk meningkatkan bilangan murid bergred A.');
  else ayat.push('Cadangan: kekalkan strategi semasa dan teruskan pemantauan prestasi murid yang berisiko.');
  return ayat;
}
