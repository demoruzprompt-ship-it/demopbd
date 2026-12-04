import { h, jadual, kosong } from '../ui.js';
import { analisisHalaman, bar, nom, pct } from './analisis-asas.js';
import { gagalBMSJ, penuh, rankSubjek, ringkas, statSubjek } from '/shared/analisis.js';

const BAHAGIAN = [['gagal', 'Gagal BM / Sejarah'], ['jantina', 'Ikut jantina'], ['penuh', 'Analisis penuh'], ['rank', 'Ranking subjek'], ['graf', 'Graf subjek']];
let bhg = 'gagal';
let rankSub = '';
let rankSkop = 'tingkatan';
let tunjuk = ''; // senarai gagal dipilih

// S-14 Analisis Lanjutan (F-17)
export function lanjutanView(root) {
  analisisHalaman(root, {
    tajuk: 'Analisis Lanjutan',
    lukis(kotak, { data, list, rerender }) {
      const tab = h('div', { class: 'baris pemilih', role: 'tablist' }, BAHAGIAN.map(([id, t]) => h('button', { class: bhg === id ? '' : 'garis', type: 'button', role: 'tab', 'aria-selected': String(bhg === id), onclick: () => { bhg = id; rerender(); } }, t)));
      const kod = data.subjek.map((s) => s.kod);
      let isi;
      if (bhg === 'gagal') {
        const g = gagalBMSJ(list);
        const set = { bm: ['Gagal BM sahaja', g.bmSahaja], sj: ['Gagal Sejarah sahaja', g.sjSahaja], dua: ['Gagal kedua-dua', g.kedua] };
        const [tajukSenarai, senarai] = set[tunjuk] || [null, []];
        isi = [
          h('div', { class: 'kpi-grid' }, Object.entries(set).map(([k, [t, a]]) => h('button', { class: `kpi kpi-btn${tunjuk === k ? ' aktif' : ''}`, type: 'button', onclick: () => { tunjuk = tunjuk === k ? '' : k; rerender(); } }, h('div', { class: 'kpi-nilai' }, String(a.length)), h('div', { class: 'kpi-label' }, t)))),
          tunjuk ? h('div', { class: 'kad' }, h('h2', {}, `${tajukSenarai}: ${senarai.length}`), jadual([{ label: 'Nama', render: (m) => m.nama }, { label: 'Kelas', render: (m) => m.kelas }, { label: 'BM', render: (m) => `${m.marks.BM ?? '-'} (${m.gred.BM?.gred ?? '-'})` }, { label: 'SJ', render: (m) => `${m.marks.SJ ?? '-'} (${m.gred.SJ?.gred ?? '-'})` }], senarai, { kosongTeks: 'Tiada murid' })) : h('p', { class: 'kecil' }, 'Tekan satu kotak untuk lihat senarai murid.'),
        ];
      } else if (bhg === 'jantina') {
        const kump = [['Lelaki', list.filter((m) => m.jantina === 'L')], ['Perempuan', list.filter((m) => m.jantina === 'P')], ['Tiada maklumat', list.filter((m) => m.jantina !== 'L' && m.jantina !== 'P')]].filter(([, a]) => a.length);
        isi = [h('div', { class: 'kad' }, jadual([
          { label: 'Jantina', render: (x) => x.nama }, { label: 'Murid', render: (x) => String(x.r.bil) }, { label: 'Purata', render: (x) => nom(x.r.purata) }, { label: 'GP', render: (x) => nom(x.r.gp) },
          { label: '% Lulus', render: (x) => pct(x.r.pLulus) }, { label: '% A', render: (x) => pct(x.r.pA) }, { label: 'LS / TLS', render: (x) => (x.r.adaLS ? `${x.r.ls} / ${x.r.tls}` : '-') },
          { label: 'Semua A', render: (x) => String(x.p.semuaA) }, { label: 'LSMP', render: (x) => String(x.p.lsmp) },
        ], kump.map(([nama, a]) => ({ nama, r: ringkas(a), p: penuh(a) }))))];
      } else if (bhg === 'penuh') {
        const kelas = [...new Map(list.map((m) => [m.kelas_id, m.kelas])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'ms'));
        const baris = [...kelas.map(([id, nama]) => ({ nama, p: penuh(list.filter((m) => m.kelas_id === id)) })), { nama: 'Jumlah', p: penuh(list), tebal: true }];
        const maksA = Math.max(0, ...baris.map((b) => Math.max(0, ...Object.keys(b.p.taburanA).map(Number))));
        isi = [
          h('div', { class: 'kad' }, h('h2', {}, 'Ringkasan'), jadual([
            { label: 'Kelas', render: (b) => (b.tebal ? h('strong', {}, b.nama) : b.nama) }, { label: 'Daftar', render: (b) => String(b.p.daftar) }, { label: 'Hadir semua', render: (b) => String(b.p.hadirSemua) },
            { label: 'Semua A', render: (b) => String(b.p.semuaA) }, { label: 'Min. C', render: (b) => String(b.p.minC) }, { label: 'LSMP', render: (b) => String(b.p.lsmp) },
            { label: 'LS', render: (b) => String(b.p.ls) }, { label: 'TLS', render: (b) => String(b.p.tls) }, { label: 'GPS', render: (b) => nom(b.p.gps) },
          ], baris)),
          h('div', { class: 'kad' }, h('h2', {}, 'Taburan bilangan A (bilangan murid)'), jadual([
            { label: 'Kelas', render: (b) => b.nama }, ...Array.from({ length: maksA + 1 }, (_, n) => ({ label: `${n} A`, render: (b) => String(b.p.taburanA[n] || 0) })),
          ], baris)),
        ];
      } else if (bhg === 'rank') {
        const ada = data.subjek.filter((s) => list.some((m) => typeof m.marks[s.kod] === 'number'));
        if (!ada.some((s) => s.kod === rankSub)) rankSub = ada[0]?.kod || '';
        const r = rankSub ? rankSubjek(list, rankSub, rankSkop).sort((a, b) => String(a[rankSkop === 'kelas' ? 'kelas' : 'tingkatan']).localeCompare(String(b[rankSkop === 'kelas' ? 'kelas' : 'tingkatan']), 'ms') || a.rank - b.rank) : [];
        isi = [
          h('div', { class: 'toolbar' },
            h('label', { class: 'medan-kecil' }, 'Subjek', h('select', { onchange: (e) => { rankSub = e.target.value; rerender(); } }, ada.map((s) => h('option', { value: s.kod, selected: s.kod === rankSub }, s.kod)))),
            h('label', { class: 'medan-kecil' }, 'Ranking dalam', h('select', { onchange: (e) => { rankSkop = e.target.value; rerender(); } }, [['tingkatan', 'Tingkatan'], ['kelas', 'Kelas']].map(([v, t]) => h('option', { value: v, selected: v === rankSkop }, t))))),
          h('div', { class: 'kad' }, jadual([{ label: 'Kedudukan', render: (m) => String(m.rank) }, { label: 'Nama', render: (m) => m.nama }, { label: 'Kelas', render: (m) => m.kelas }, { label: 'Markah', render: (m) => String(m.markah) }, { label: 'Gred', render: (m) => m.gredSubjek }], r.slice(0, 200), { kosongTeks: 'Tiada markah' })),
          r.length > 200 ? h('p', { class: 'kecil' }, 'Papar 200 baris pertama.') : null,
        ];
      } else {
        const st = kod.map((k) => statSubjek(list, k)).filter((s) => s.calon);
        isi = [
          h('div', { class: 'kad' }, h('h2', {}, 'Purata markah ikut subjek'), st.length ? st.map((s) => h('div', { class: 'baris-bar' }, h('span', { class: 'label-bar lebar' }, s.kod), bar(s.purata || 0, 100, nom(s.purata, 1)))) : kosong('Tiada data')),
          h('div', { class: 'kad' }, h('h2', {}, '% lulus ikut subjek'), st.map((s) => h('div', { class: 'baris-bar' }, h('span', { class: 'label-bar lebar' }, s.kod), bar((s.pLulus || 0) * 100, 100, pct(s.pLulus))))),
          h('div', { class: 'kad' }, h('h2', {}, 'GPMP ikut subjek (lagi rendah lagi baik)'), (() => { const m = Math.max(1, ...st.map((s) => s.gpmp || 0)); return st.map((s) => h('div', { class: 'baris-bar' }, h('span', { class: 'label-bar lebar' }, s.kod), bar(s.gpmp || 0, m, nom(s.gpmp)))); })()),
        ];
      }
      kotak.replaceChildren(tab, ...isi);
    },
  });
}
