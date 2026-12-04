import { h, jadual, kosong } from '../ui.js';
import { analisisHalaman, bar, kpi, nom, pct } from './analisis-asas.js';
import { heatmap, ringkas, taburan, urutanGred } from '/shared/analisis.js';

// S-03 Analisis Sekolah (F-07)
export function sekolahView(root) {
  analisisHalaman(root, {
    tajuk: 'Analisis Sekolah',
    lukis(kotak, { data, list }) {
      const r = ringkas(list);
      const urut = urutanGred(list, data.skala);
      const tab = taburan(list);
      const maks = Math.max(1, ...urut.map((g) => tab[g] || 0));
      const kumpulan = (kunci, label) => {
        const peta = new Map();
        list.forEach((m) => { const k = m[kunci]; if (!peta.has(k)) peta.set(k, { nama: kunci === 'kelas_id' ? m.kelas : `Tingkatan ${m.tingkatan}`, ahli: [] }); peta.get(k).ahli.push(m); });
        const baris = [...peta.values()].sort((a, b) => String(a.nama).localeCompare(String(b.nama), 'ms')).map((x) => ({ nama: x.nama, ...ringkas(x.ahli) }));
        return jadual([
          { label, render: (x) => x.nama }, { label: 'Murid', render: (x) => String(x.bil) }, { label: 'Purata', render: (x) => nom(x.purata) },
          { label: 'GP', render: (x) => nom(x.gp) }, { label: '% Lulus', render: (x) => pct(x.pLulus) }, { label: '% A', render: (x) => pct(x.pA) },
          ...(r.adaLS ? [{ label: 'LS / TLS', render: (x) => `${x.ls} / ${x.tls}` }] : []),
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
          urut.map((g) => h('div', { class: 'baris-bar' }, h('span', { class: 'label-bar' }, g), bar(tab[g] || 0, maks, String(tab[g] || 0))))),
        data.exam.tingkatan.length > 1 && !list.every((m) => m.tingkatan === list[0].tingkatan) ? h('div', { class: 'kad' }, h('h2', {}, 'Banding tingkatan'), kumpulan('tingkatan', 'Tingkatan')) : null,
        h('div', { class: 'kad' }, h('h2', {}, 'Banding kelas'), kumpulan('kelas_id', 'Kelas')),
        h('div', { class: 'kad' }, h('h2', {}, 'Heatmap purata markah: kelas x subjek'),
          hm.length ? h('div', { class: 'skrol' }, h('table', { class: 'heat' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Kelas'), kod.map((k) => h('th', { scope: 'col' }, k)))),
            h('tbody', {}, hm.map((b) => h('tr', {}, h('th', { scope: 'row' }, b.kelas), kod.map((k) => h('td', { style: warna(b.sel[k]) }, nom(b.sel[k], 1)))))))) : kosong('Tiada data')),
      );
    },
  });
}
