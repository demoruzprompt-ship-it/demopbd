import { h, jadual, kosong } from '../ui.js';
import { analisisHalaman, bar, kpi, nom, pct } from './analisis-asas.js';
import { statSubjek, taburan, urutanGred } from '/shared/analisis.js';

let subjekPilih = '';
let gredPilih = ''; // 'kelas_id|gred' (kelas kosong = semua)

// S-04 Analisis Subjek (F-08)
export function subjekView(root) {
  analisisHalaman(root, {
    tajuk: 'Analisis Subjek',
    lukis(kotak, { data, list, rerender }) {
      const ada = data.subjek.filter((s) => list.some((m) => m.gred[s.kod]));
      if (!ada.length) { kotak.replaceChildren(h('div', { class: 'kad' }, kosong('Tiada markah untuk subjek dalam pilihan ini'))); return; }
      if (!ada.some((s) => s.kod === subjekPilih)) { subjekPilih = ada[0].kod; gredPilih = ''; }
      const [gKelas, gGred] = gredPilih ? gredPilih.split('|') : ['', ''];
      const kod = subjekPilih;
      const calon = list.filter((m) => m.gred[kod]);
      const st = statSubjek(calon, kod);
      const urut = urutanGred(calon, data.skala);
      const maks = Math.max(1, ...urut.map((g) => st.gred[g] || 0));
      const kelas = [...new Map(calon.map((m) => [m.kelas_id, m.kelas])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'ms'));
      const pilih = h('select', { 'aria-label': 'Subjek', onchange: (e) => { subjekPilih = e.target.value; gredPilih = ''; rerender(); } },
        ada.map((s) => h('option', { value: s.kod, selected: s.kod === kod }, `${s.kod}${s.nama && s.nama !== s.kod ? ` - ${s.nama}` : ''}`)));
      const senaraiMurid = gredPilih ? calon.filter((m) => m.gred[kod].gred === gGred && (!gKelas || m.kelas_id === gKelas)).sort((a, b) => (typeof b.marks[kod] === 'number' ? b.marks[kod] : -1) - (typeof a.marks[kod] === 'number' ? a.marks[kod] : -1)) : [];
      kotak.replaceChildren(
        h('div', { class: 'toolbar' }, h('label', { class: 'medan-kecil' }, 'Subjek', pilih)),
        h('div', { class: 'kpi-grid' },
          kpi('Calon', String(st.calon)), kpi('Purata', nom(st.purata)), kpi('% lulus', pct(st.pLulus)), kpi('GPMP', nom(st.gpmp), 'mata / calon'),
          kpi('Tertinggi', st.tertinggi ?? '-'), kpi('Terendah', st.terendah ?? '-')),
        h('div', { class: 'kad' }, h('h2', {}, 'Pecahan gred'),
          urut.map((g) => h('div', { class: 'baris-bar' }, h('span', { class: 'label-bar' }, g), bar(st.gred[g] || 0, maks, String(st.gred[g] || 0))))),
        h('div', { class: 'kad' }, h('h2', {}, 'Gred ikut kelas'),
          jadual([{ label: 'Kelas', render: (k) => k.nama }, { label: 'Calon', render: (k) => String(k.calon) }, { label: 'Purata', render: (k) => nom(k.purata) }, { label: '% Lulus', render: (k) => pct(k.pLulus) },
            ...urut.map((g) => ({ label: g, kelas: 'pusat', render: (k) => h('button', { class: `pautan-gred${gredPilih === `${k.id}|${g}` ? ' aktif' : ''}`, type: 'button', 'aria-label': `Lihat murid gred ${g} ${k.nama}`, onclick: () => { gredPilih = `${k.id}|${g}`; rerender(); } }, String(k.tab[g] || 0)) }))],
          [{ id: '', nama: 'Semua', ...statSubjek(calon, kod), tab: st.gred }, ...kelas.map(([id, nama]) => { const a = calon.filter((m) => m.kelas_id === id); return { id, nama, ...statSubjek(a, kod), tab: taburan(a, kod) }; })])),
        gredPilih ? h('div', { class: 'kad' }, h('h2', {}, `Murid gred ${gGred}${gKelas ? ` (${calon.find((m) => m.kelas_id === gKelas)?.kelas})` : ''}: ${senaraiMurid.length}`),
          jadual([{ label: 'Nama', render: (m) => m.nama }, { label: 'Kelas', render: (m) => m.kelas }, { label: 'Markah', render: (m) => String(m.marks[kod]) }],
            senaraiMurid, { kosongTeks: 'Tiada murid' }),
          h('button', { class: 'garis kecil', type: 'button', onclick: () => { gredPilih = ''; rerender(); } }, 'Tutup senarai')) : null,
      );
    },
  });
}
