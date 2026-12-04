import { h } from '../ui.js';
import { nom, tarikhMY } from './analisis-asas.js';

const logoSah = (u) => /^https:\/\/[^\s"'<>]+$/.test(u || '');

/** Slip keputusan satu murid (F-10). Tiada No. KP penuh; hanya 4 digit akhir. */
export function binaSlip(m, data) {
  const { exam, sekolah = {}, subjek } = data;
  const kelas = data.kelas.find((k) => k.kelas_id === m.kelas_id);
  const kod = subjek.filter((s) => m.gred[s.kod]);
  const kp = m.no_kp ? `${'*'.repeat(Math.max(0, m.no_kp.length - 4))}${m.no_kp.slice(-4)}` : '-';
  const tab = {};
  Object.values(m.gred).forEach((g) => { tab[g.gred] = (tab[g.gred] || 0) + 1; });
  const ulasan = data.ulasan_murid?.[m.id] || '';
  return h('section', { class: 'slip' },
    h('header', { class: 'slip-kepala' },
      logoSah(sekolah.logo_url) ? h('img', { src: sekolah.logo_url, alt: '', class: 'slip-logo' }) : null,
      h('div', {}, h('div', { class: 'slip-sekolah' }, sekolah.nama_sekolah || 'Nama sekolah belum diisi'), sekolah.motto ? h('div', { class: 'kecil' }, sekolah.motto) : null,
        h('div', { class: 'slip-tajuk' }, `SLIP KEPUTUSAN ${exam.nama.toUpperCase()} ${exam.tahun}`), exam.tarikh ? h('div', { class: 'kecil' }, tarikhMY(exam.tarikh)) : null)),
    h('table', { class: 'slip-murid' }, h('tbody', {},
      h('tr', {}, h('th', { scope: 'row' }, 'Nama'), h('td', {}, m.nama), h('th', { scope: 'row' }, 'No. KP'), h('td', {}, kp)),
      h('tr', {}, h('th', { scope: 'row' }, 'Kelas'), h('td', {}, m.kelas), h('th', { scope: 'row' }, 'Jantina'), h('td', {}, m.jantina === 'L' ? 'Lelaki' : m.jantina === 'P' ? 'Perempuan' : '-')))),
    h('table', { class: 'slip-markah' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Subjek'), h('th', { scope: 'col' }, 'Markah'), h('th', { scope: 'col' }, 'Gred'))),
      h('tbody', {}, kod.map((s) => h('tr', {}, h('td', {}, s.nama || s.kod), h('td', { class: 'pusat' }, String(m.marks[s.kod])), h('td', { class: 'pusat' }, m.gred[s.kod].gred))))),
    h('table', { class: 'slip-ringkas' }, h('tbody', {},
      h('tr', {}, h('th', { scope: 'row' }, 'Jumlah markah'), h('td', {}, String(m.jumlah)), h('th', { scope: 'row' }, 'Purata'), h('td', {}, nom(m.purata))),
      h('tr', {}, h('th', { scope: 'row' }, 'GP'), h('td', {}, nom(m.gp)), h('th', { scope: 'row' }, 'Keputusan'), h('td', {}, m.ls === true ? 'LS' : m.ls === false ? 'TLS' : '-')),
      h('tr', {}, h('th', { scope: 'row' }, 'Kedudukan kelas'), h('td', {}, m.rankKelas ? `${m.rankKelas} / ${m.bilKelas}` : '-'), h('th', { scope: 'row' }, 'Kedudukan tingkatan'), h('td', {}, m.rankTing ? `${m.rankTing} / ${m.bilTing}` : '-')))),
    h('div', { class: 'slip-analisis' }, h('strong', {}, 'Analisis gred: '), Object.keys(tab).length ? Object.entries(tab).map(([g, b]) => `${g}: ${b}`).join(' · ') : '-'),
    h('div', { class: 'slip-ulasan' }, h('strong', {}, 'Ulasan guru kelas'), h('p', {}, ulasan || ' ')),
    h('div', { class: 'slip-tt' },
      h('div', {}, h('div', { class: 'garis-tt' }), h('div', { class: 'kecil' }, `Guru Kelas${kelas?.guru_kelas ? `: ${kelas.guru_kelas}` : ''}`)),
      h('div', {}, h('div', { class: 'garis-tt' }), h('div', { class: 'kecil' }, `Pengetua${sekolah.nama_pengetua ? `: ${sekolah.nama_pengetua}` : ''}`))));
}
