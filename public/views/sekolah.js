import { h, jadual, kosong } from '../ui.js';
import { analisisHalaman, bar, kpi, nom, pct } from './analisis-asas.js';
import { heatmap, ringkas, taburan, urutanGred } from '/shared/analisis.js';
import { legenda, teksAtas, warnaGred } from './carta.js';

// Bar bertindan kecil: satu segmen setiap gred, warna tetap
const miniTindan = (tab, urut) => {
  const jum = urut.reduce((a, g) => a + (tab[g] || 0), 0) || 1;
  return h('div', { class: 'mini-tindan', role: 'img', 'aria-label': urut.filter((g) => tab[g]).map((g) => `${g} ${tab[g]}`).join(', ') },
    urut.filter((g) => tab[g]).map((g) => h('span', { style: `width:${((tab[g] / jum) * 100).toFixed(2)}%;background:${warnaGred(g)};color:${teksAtas(warnaGred(g))}`, title: `${g}: ${tab[g]} (${((tab[g] / jum) * 100).toFixed(1)}%)` }, tab[g] / jum >= 0.07 ? String(tab[g]) : '')));
};

// S-03 Analisis Sekolah (F-07)
export function sekolahView(root) {
  analisisHalaman(root, {
    tajuk: 'Analisis Sekolah',
    lukis(kotak, { data, list }) {
      const r = ringkas(list);
      const urut = urutanGred(list, data.skala);
      const tab = taburan(list);
      const maks = Math.max(1, ...urut.map((g) => tab[g] || 0));
      const jumGred = urut.reduce((a, g) => a + (tab[g] || 0), 0);
      const kumpulan = (kunci, label) => {
        const peta = new Map();
        list.forEach((m) => { const k = m[kunci]; if (!peta.has(k)) peta.set(k, { nama: kunci === 'kelas_id' ? m.kelas : `Tingkatan ${m.tingkatan}`, ahli: [] }); peta.get(k).ahli.push(m); });
        const baris = [...peta.values()].sort((a, b) => String(a.nama).localeCompare(String(b.nama), 'ms')).map((x) => ({ nama: x.nama, ...ringkas(x.ahli), L: x.ahli.filter((m) => m.jantina === 'L').length, P: x.ahli.filter((m) => m.jantina === 'P').length, tab: taburan(x.ahli) }));
        return jadual([
          { label, render: (x) => x.nama }, { label: 'Murid', render: (x) => String(x.bil) }, { label: 'L', render: (x) => String(x.L) }, { label: 'P', render: (x) => String(x.P) }, { label: 'Purata', render: (x) => nom(x.purata) },
          { label: 'GP', render: (x) => nom(x.gp) }, { label: '% Lulus', render: (x) => pct(x.pLulus) }, { label: '% A', render: (x) => pct(x.pA) },
          ...(r.adaLS ? [{ label: 'LS / TLS', render: (x) => `${x.ls} / ${x.tls}` }] : []),
          { label: 'Taburan gred', render: (x) => miniTindan(x.tab, urut) },
        ], baris);
      };
      const kod = data.subjek.map((s) => s.kod);
      const hm = heatmap(list, kod);
      const warna = (v) => (v == null ? '' : `background:hsl(${Math.round(Math.max(0, Math.min(100, v)) * 1.2)},65%,${v >= 50 ? 82 : 78}%)`);
      kotak.replaceChildren(
        h('div', { class: 'kpi-grid' },
          kpi('Bilangan murid', String(r.bil)), kpi('Purata markah', nom(r.purata)), kpi('GP purata', nom(r.gp), 'lagi rendah lagi baik'),
          kpi('% lulus', pct(r.pLulus), 'semua gred subjek'), kpi('% A', pct(r.pA), 'semua gred subjek'),
          ...(r.adaLS ? [kpi('LS / TLS', `${r.ls} / ${r.tls}`)] : [])),
        h('div', { class: 'kad' }, h('h2', {}, 'Taburan gred'),
          urut.map((g) => h('div', { class: 'baris-bar' }, h('span', { class: 'label-bar' }, g), bar(tab[g] || 0, maks, `${tab[g] || 0} (${jumGred ? (((tab[g] || 0) / jumGred) * 100).toFixed(1) : '0.0'}%)`, warnaGred(g)))),
          legenda(urut.map((g) => ({ nama: g, warna: warnaGred(g) })))),
        data.exam.tingkatan.length > 1 && !list.every((m) => m.tingkatan === list[0].tingkatan) ? h('div', { class: 'kad' }, h('h2', {}, 'Keseluruhan setiap tingkatan'), h('p', { class: 'muted' }, 'Gambaran penuh Tingkatan 1 hingga 5 dalam satu jadual. Untuk satu tingkatan sahaja, guna pemilih Tingkatan di atas; butiran panitia, subjek dan murid ada pada tab masing-masing.'), kumpulan('tingkatan', 'Tingkatan')) : null,
        h('div', { class: 'kad' }, h('h2', {}, 'Banding kelas'), kumpulan('kelas_id', 'Kelas')),
        h('div', { class: 'kad' }, h('h2', {}, 'Heatmap purata markah: kelas x subjek'),
          hm.length ? h('div', { class: 'skrol' }, h('table', { class: 'heat' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Kelas'), kod.map((k) => h('th', { scope: 'col' }, k)))),
            h('tbody', {}, hm.map((b) => h('tr', {}, h('th', { scope: 'row' }, b.kelas), kod.map((k) => h('td', { style: warna(b.sel[k]) }, nom(b.sel[k], 1)))))))) : kosong('Tiada data')),
      );
    },
  });
}
