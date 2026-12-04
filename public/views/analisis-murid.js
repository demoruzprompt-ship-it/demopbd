import { h, jadual, kosong, badge } from '../ui.js';
import { analisisHalaman, lsTeks, nom } from './analisis-asas.js';

const PER = 50;
let f = { q: '', kelas: '', jantina: '', kategori: '', isih: 'rankTing', halaman: 0 };

// S-05 Analisis Murid (F-09)
export function analisisMuridView(root) {
  analisisHalaman(root, {
    tajuk: 'Analisis Murid',
    lukis(kotak, { data, list, rerender }) {
      const kelas = [...new Map(list.map((m) => [m.kelas_id, m.kelas])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'ms'));
      const kategori = [...new Set(list.map((m) => m.kategori))];
      const q = f.q.trim().toUpperCase();
      let hasil = list.filter((m) => (!q || m.nama.toUpperCase().includes(q) || m.no_kp.includes(q)) && (!f.kelas || m.kelas_id === f.kelas) && (!f.jantina || m.jantina === f.jantina) && (!f.kategori || m.kategori === f.kategori));
      const kunci = { rankTing: (m) => m.rankTing ?? 1e9, rankKelas: (m) => m.rankKelas ?? 1e9, nama: (m) => m.nama, gp: (m) => m.gp ?? 1e9 };
      hasil = [...hasil].sort((a, b) => { const x = kunci[f.isih](a); const y = kunci[f.isih](b); return typeof x === 'string' ? x.localeCompare(y, 'ms') : x - y; });
      const jum = Math.max(1, Math.ceil(hasil.length / PER));
      if (f.halaman >= jum) f.halaman = 0;
      const sel = (label, nilai, pilihan, set) => h('label', { class: 'medan-kecil' }, label, h('select', { onchange: (e) => { set(e.target.value); f.halaman = 0; rerender(); } }, pilihan.map(([v, t]) => h('option', { value: v, selected: v === nilai }, t))));
      const cari = h('input', { type: 'search', placeholder: 'Nama atau No. KP', 'aria-label': 'Cari murid', oninput: (e) => { f.q = e.target.value; f.halaman = 0; clearTimeout(cari._t); cari._t = setTimeout(rerender, 250); } });
      cari.value = f.q;
      const katKelas = (k) => ({ 'Intervensi Kritikal': 'bad', 'Intervensi Bersasar': 'warn', 'Potensi Cemerlang': 'ok' }[k] || '');
      const baris = hasil.slice(f.halaman * PER, (f.halaman + 1) * PER);
      kotak.replaceChildren(
        h('div', { class: 'toolbar' },
          h('label', { class: 'medan-kecil' }, 'Cari', cari),
          sel('Kelas', f.kelas, [['', 'Semua kelas'], ...kelas], (v) => { f.kelas = v; }),
          sel('Jantina', f.jantina, [['', 'Semua'], ['L', 'Lelaki'], ['P', 'Perempuan']], (v) => { f.jantina = v; }),
          sel('Kategori', f.kategori, [['', 'Semua kategori'], ...kategori.map((k) => [k, k])], (v) => { f.kategori = v; }),
          sel('Isih', f.isih, [['rankTing', 'Kedudukan tingkatan'], ['rankKelas', 'Kedudukan kelas'], ['gp', 'GP'], ['nama', 'Nama']], (v) => { f.isih = v; })),
        h('p', { class: 'kecil' }, `${hasil.length} murid`),
        h('div', { class: 'kad' }, jadual([
          { label: 'Nama', render: (m) => h('details', {}, h('summary', {}, m.nama), h('a', { href: `#/${'profil/' + m.id}`, class: 'kecil' }, 'Profil dan slip'), h('div', { class: 'kecil' }, Object.entries(m.gred).map(([k, g]) => `${k} ${m.marks[k] === 'TH' ? 'TH' : m.marks[k]} (${g.gred})`).join(' · ')), m.cadangan ? h('div', { class: 'kecil' }, m.cadangan) : null) },
          { label: 'Kelas', render: (m) => m.kelas }, { label: 'L/P', render: (m) => m.jantina || '-' },
          { label: 'Jumlah', render: (m) => String(m.jumlah) }, { label: 'Purata', render: (m) => nom(m.purata) }, { label: 'GP', render: (m) => nom(m.gp) },
          { label: 'LS/TLS', render: (m) => lsTeks(m) },
          { label: 'Kelas', render: (m) => (m.rankKelas ? `${m.rankKelas}/${m.bilKelas}` : '-') }, { label: 'Tingkatan', render: (m) => (m.rankTing ? `${m.rankTing}/${m.bilTing}` : '-') },
          { label: 'Kategori', render: (m) => badge(m.kategori, katKelas(m.kategori)) },
        ], baris, { kosongTeks: 'Tiada murid sepadan' })),
        jum > 1 ? h('div', { class: 'baris' },
          h('button', { class: 'garis kecil', type: 'button', disabled: f.halaman === 0, onclick: () => { f.halaman--; rerender(); } }, 'Sebelum'),
          h('span', {}, `${f.halaman + 1} / ${jum}`),
          h('button', { class: 'garis kecil', type: 'button', disabled: f.halaman >= jum - 1, onclick: () => { f.halaman++; rerender(); } }, 'Seterusnya')) : null);
    },
  });
}
