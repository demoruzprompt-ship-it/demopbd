import { h, ikon, jadual, kosong } from '../ui.js';
import { ambilModel, analisisHalaman, nom, pct } from './analisis-asas.js';
import { heatmap, penuh, ringkas, statSubjek, taburan, urutanGred } from '/shared/analisis.js';
import { donat, garis, lajur, teksAtas, warnaGred } from './carta.js';

// Bar bertindan kecil: satu segmen setiap gred, warna tetap
const miniTindan = (tab, urut) => {
  const jum = urut.reduce((a, g) => a + (tab[g] || 0), 0) || 1;
  return h('div', { class: 'mini-tindan', role: 'img', 'aria-label': urut.filter((g) => tab[g]).map((g) => `${g} ${tab[g]}`).join(', ') },
    urut.filter((g) => tab[g]).map((g) => h('span', { style: `width:${((tab[g] / jum) * 100).toFixed(2)}%;background:${warnaGred(g)};color:${teksAtas(warnaGred(g))}`, title: `${g}: ${tab[g]} (${((tab[g] / jum) * 100).toFixed(1)}%)` }, tab[g] / jum >= 0.07 ? String(tab[g]) : '')));
};

/** Hadkan setiap murid kepada satu subjek supaya semua kiraan ringkasan ikut subjek itu. */
const satuSubjek = (list, kod) => (!kod ? list : list.filter((m) => m.gred[kod]).map((m) => ({ ...m, gred: { [kod]: m.gred[kod] }, marks: { [kod]: m.marks[kod] }, gp: m.gred[kod].mata, purata: typeof m.marks[kod] === 'number' ? m.marks[kod] : null, ls: null })));

const JULAT = [['0-19', 0, '#DC3C3C'], ['20-39', 20, '#F08030'], ['40-49', 40, '#F4BC3A'], ['50-64', 50, '#22A45D'], ['65-79', 65, '#17A9BC'], ['80-100', 80, '#3B7BE8']];
const WARNA_KATEGORI = { 'Intervensi Kritikal': '#DC3C3C', 'Intervensi Bersasar': '#F08030', 'Potensi Peningkatan': '#F4BC3A', 'Pencapaian Mantap': '#3B7BE8', 'Potensi Cemerlang': '#22A45D' };
const senaraiDonat = (data) => { const jum = data.reduce((a, d) => a + d.nilai, 0) || 1; return h('ul', { class: 'donat-senarai' }, data.map((d) => h('li', {}, h('i', { style: `background:${d.warna}` }), d.label, h('b', {}, `${d.nilai} (${((d.nilai / jum) * 100).toFixed(1)}%)`)))); };
const jubin = (label, nilai, kelas = '') => h('div', { class: kelas }, label, h('b', {}, nilai));

/** GPS peperiksaan lain yang guna skala gred sama, supaya perbandingan adil. Maksimum 6 terkini. */
const simpananTrend = new Map(); // exam_id@versi -> senarai murid, supaya tukar tapisan tak panggil API semula
async function lukisTrend(kotak, { data, semua: semasa, exams, tingkatan, kelas, subjek }) {
  const ting = tingkatan ? [Number(tingkatan)] : data.exam.tingkatan;
  const skala = (e) => JSON.stringify(ting.map((t) => e.skala[t] || null));
  const pilih = exams.filter((e) => e.exam_id === data.exam.exam_id || (e.status !== 'DRAF' && ting.every((t) => e.tingkatan.includes(t)) && skala(e) === skala(data.exam)))
    .sort((a, b) => String(a.tahun).localeCompare(String(b.tahun)) || String(a.tarikh || '').localeCompare(String(b.tarikh || '')) || a.exam_id.localeCompare(b.exam_id)).slice(-6);
  try {
    const titik = [];
    for (const e of pilih) {
      const k = `${e.exam_id}@${data.versi}`;
      if (e.exam_id !== data.exam.exam_id && !simpananTrend.has(k)) simpananTrend.set(k, (await ambilModel(e.exam_id)).semua);
      const semua = e.exam_id === data.exam.exam_id ? semasa : simpananTrend.get(k);
      const l = satuSubjek(semua.filter((m) => ting.includes(m.tingkatan) && (!kelas || m.kelas_id === kelas)), subjek);
      const { gps } = penuh(l);
      if (gps != null) titik.push([`${e.nama} ${e.tahun}`, gps]);
    }
    kotak.replaceChildren(titik.length ? garis({ kategori: titik.map((t) => (t[0].length > 16 && titik.length > 3 ? `${t[0].slice(0, 15)}…` : t[0])), siri: [{ nama: 'GPS', warna: '#15803D', nilai: titik.map((t) => t[1]) }], fmt: (n) => n.toFixed(2), tajukY: 'GPS', W: 460 }) : kosong('Tiada data'),
      h('p', { class: 'muted' }, titik.length > 1 ? 'GPS lebih rendah = lebih baik.' : 'Trend akan terbentuk selepas ada lebih daripada satu peperiksaan dengan skala gred yang sama.'));
  } catch (e) { kotak.replaceChildren(kosong(`Trend tak dapat dimuatkan: ${e.message}`)); }
}

// S-03 Dashboard (F-07)
export function sekolahView(root, { me } = {}) {
  analisisHalaman(root, {
    tajuk: 'Dashboard',
    tapisPenuh: true,
    lukis(kotak, ctx) {
      const { data, subjek } = ctx;
      const penuhList = ctx.list;
      const list = satuSubjek(penuhList, subjek);
      const sumber = h('div', { class: 'sumber' }, h('span', { class: 'kecil' }, ''), me?.role === 'ADMIN' ? h('a', { class: 'btn tidak-cetak', href: '#/urus/import' }, ikon('import'), 'Import data') : null);
      if (!list.length) { kotak.replaceChildren(sumber, h('div', { class: 'kad' }, kosong('Tiada murid mengambil subjek ini dalam pilihan semasa'))); return; }
      const r = ringkas(list);
      sumber.firstChild.textContent = `${[`${data.exam.nama} ${data.exam.tahun}`, ctx.kelas ? list[0].kelas : ctx.tingkatan ? `Tingkatan ${ctx.tingkatan}` : '', data.subjek.find((x) => x.kod === subjek)?.nama].filter(Boolean).join(' · ')} · ${r.bil} murid · purata markah ${nom(r.purata)}${r.adaLS ? ` · LS ${r.ls} / TLS ${r.tls}` : ''}`;
      const urut = urutanGred(list, data.skala);
      const tab = taburan(list);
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
      const kod = subjek ? [subjek] : data.subjek.map((s) => s.kod);
      const bilAC = urut.filter((g) => /^[ABC]/.test(g)).reduce((a, g) => a + (tab[g] || 0), 0);
      const gred = urut.map((g) => ({ label: g === 'TH' ? 'Tidak hadir (TH)' : `Gred ${g}`, nilai: tab[g] || 0, warna: warnaGred(g) }));
      const purata = list.map((m) => m.purata).filter((v) => v != null);
      const julat = JULAT.map(([label, min, warna], i) => ({ label, warna, nilai: purata.filter((v) => v >= min && v < (JULAT[i + 1]?.[1] ?? 101)).length }));
      const band = (a, b) => { const n = julat.slice(a, b).reduce((x, d) => x + d.nilai, 0); return `${n} (${purata.length ? ((n / purata.length) * 100).toFixed(1) : '0.0'}%)`; };
      const stat = data.subjek.map((x) => { const l = penuhList.filter((m) => m.gred[x.kod]); return { nama: x.nama, ...statSubjek(l, x.kod), ac: l.filter((m) => /^[ABC]/.test(m.gred[x.kod].gred)).length }; }).filter((x) => x.calon).sort((a, b) => a.gpmp - b.gpmp || b.purata - a.purata);
      const n = Math.min(5, Math.floor(stat.length / 2));
      const kadSubjek = (tajuk, kelas, senarai) => h('div', { class: `kad ${kelas}` }, h('h2', {}, tajuk), jadual([
        { label: 'Subjek', render: (x) => h('span', {}, h('span', { class: 'no-bulat' }, String(senarai.indexOf(x) + 1)), x.nama) },
        { label: 'GPMP', render: (x) => h('span', { class: 'pil-gp' }, nom(x.gpmp)) }, { label: '% A-C', render: (x) => pct(x.ac / x.calon) }], senarai), h('p', { class: 'muted' }, 'Disusun ikut GPMP.'));
      const kira = new Map();
      penuhList.forEach((m) => kira.set(m.kategori, (kira.get(m.kategori) || 0) + 1));
      const kategori = [...kira].map(([label, nilai], i) => ({ label, nilai, warna: WARNA_KATEGORI[label] || ['#9650DC', '#17A9BC', '#64748B'][i % 3] })).sort((a, b) => b.nilai - a.nilai);
      const trend = h('div', {}, kosong('Memuatkan...'));
      const hm = heatmap(list, kod);
      const warna = (v) => (v == null ? '' : `background:hsl(${Math.round(Math.max(0, Math.min(100, v)) * 1.2)},65%,${v >= 50 ? 82 : 78}%)`);
      kotak.replaceChildren(
        sumber,
        h('div', { class: 'papan' },
          h('div', { class: 'kad' }, h('h2', {}, 'Analisis Gred'),
            h('div', { class: 'donat' }, donat({ data: gred, tengah: ['Keputusan', String(jumGred)], label: 'Taburan gred' }), senaraiDonat(gred)),
            h('div', { class: 'jubin' }, jubin('GPS', nom(penuh(list).gps)), jubin('% A-C', pct(jumGred ? bilAC / jumGred : null)), jubin('% Lulus', pct(r.pLulus))),
            h('p', { class: 'muted' }, 'GPS lebih rendah = lebih baik. TH dikira sebagai gagal.')),
          h('div', { class: 'kad' }, h('h2', {}, 'Prestasi Murid'), h('p', { class: 'muted' }, 'Bilangan murid ikut julat purata markah'),
            lajur({ data: julat, fmt: (v) => String(Math.round(v * 10) / 10), W: 460 }),
            h('div', { class: 'jubin' }, jubin('Rendah (0-39)', band(0, 2), 'rendah'), jubin('Sederhana (40-64)', band(2, 4), 'sederhana'), jubin('Tinggi (65-100)', band(4, 6), 'tinggi'))),
          n ? kadSubjek(`Top ${n} Subjek Terbaik`, 'hijau', stat.slice(0, n)) : null,
          n ? kadSubjek(`${n} Subjek Perlu Dibimbing`, 'merah', stat.slice(-n).reverse()) : null,
          h('div', { class: 'kad' }, h('h2', {}, 'Trend GPS'), trend),
          h('div', { class: 'kad' }, h('h2', {}, 'Kategori Intervensi'),
            h('div', { class: 'donat' }, donat({ data: kategori, tengah: ['Murid', String(penuhList.length)], label: 'Kategori intervensi' }), senaraiDonat(kategori)),
            subjek ? h('p', { class: 'muted' }, 'Kategori dikira daripada semua subjek murid.') : null)),
        data.exam.tingkatan.length > 1 && !list.every((m) => m.tingkatan === list[0].tingkatan) ? h('div', { class: 'kad' }, h('h2', {}, 'Keseluruhan setiap tingkatan'), h('p', { class: 'muted' }, 'Gambaran penuh Tingkatan 1 hingga 5 dalam satu jadual. Untuk satu tingkatan sahaja, guna pemilih Tingkatan di atas; butiran panitia, subjek dan murid ada pada tab masing-masing.'), kumpulan('tingkatan', 'Tingkatan')) : null,
        h('div', { class: 'kad' }, h('h2', {}, 'Banding kelas'), kumpulan('kelas_id', 'Kelas')),
        h('div', { class: 'kad' }, h('h2', {}, 'Heatmap purata markah: kelas x subjek'),
          hm.length ? h('div', { class: 'skrol' }, h('table', { class: 'heat' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Kelas'), kod.map((k) => h('th', { scope: 'col' }, k)))),
            h('tbody', {}, hm.map((b) => h('tr', {}, h('th', { scope: 'row' }, b.kelas), kod.map((k) => h('td', { style: warna(b.sel[k]) }, nom(b.sel[k], 1)))))))) : kosong('Tiada data')),
      );
      lukisTrend(trend, ctx);
    },
  });
}
