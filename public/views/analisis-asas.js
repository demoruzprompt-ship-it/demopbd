import { h, kosong, toast } from '../ui.js';
import { api } from '../api.js';
import { bina } from '/shared/analisis.js';
import { teksAtas } from './carta.js';

let pilihan = null; // exam_id dikongsi antara skrin analisis
const cache = new Map(); // `${exam_id}@${versi}` -> { data, list }

/** Muat dan kira data satu peperiksaan (cache ikut versi). Dikongsi dengan skrin profil dan panitia. */
export async function ambilModel(examId, paksa = false) {
  const data = await api(`/api/exams/${examId}/data`);
  const k = `${examId}@${data.versi}`;
  if (paksa || !cache.has(k)) cache.set(k, { data, list: bina(data) });
  const c = cache.get(k);
  return { data: c.data, semua: c.list };
}

export const pct = (v) => (v == null ? '-' : `${(v * 100).toFixed(1)}%`);
export const nom = (v, d = 2) => (v == null ? '-' : Number(v).toFixed(d));
export const tarikhMY = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : '');
export const bar = (nilai, maks, teks, warna = '') => h('div', { class: 'bar' }, h('div', { class: 'bar-isi', style: `width:${maks ? Math.max(0, Math.min(100, (nilai / maks) * 100)) : 0}%${warna ? `;background:${warna}` : ''}` }), h('span', { class: 'bar-teks', style: warna && maks && nilai / maks >= 0.12 ? `color:${teksAtas(warna)};text-shadow:none;font-weight:700` : '' }, teks));
export const kpi = (label, nilai, nota) => h('div', { class: 'kpi' }, h('div', { class: 'kpi-nilai' }, nilai), h('div', { class: 'kpi-label' }, label), nota ? h('div', { class: 'kecil' }, nota) : null);
export const lsTeks = (m) => (m.ls === true ? 'LS' : m.ls === false ? 'TLS' : '-');

/**
 * Rangka skrin analisis: pemilih peperiksaan + tapis tingkatan + cetak. lukis(kotak, ctx) dipanggil setiap kali data/tapis berubah.
 * ctx = { data, semua, list (selepas tapis tingkatan), tingkatan, admin }
 */
export function analisisHalaman(root, { tajuk, lukis, sembunyiTajukCetak = false, tapisPenuh = false }) {
  let exams = [];
  let model = null; // { data, semua }
  let tingkatan = '';
  let kelas = ''; let subjek = ''; // hanya bila tapisPenuh
  const pemilih = h('div', { class: 'toolbar pemilih' });
  const isi = h('div');
  root.append(h('h1', { class: sembunyiTajukCetak ? 'tidak-cetak' : '' }, tajuk), pemilih, isi);

  async function muatSenarai() {
    isi.replaceChildren(h('div', { class: 'kad skeleton' }, kosong('Memuatkan...')));
    try {
      exams = (await api('/api/exams')).exams;
    } catch (e) { return ralat(e, muatSenarai); }
    if (!exams.length) { pemilih.replaceChildren(); isi.replaceChildren(h('div', { class: 'kad' }, kosong('Belum ada markah untuk peperiksaan ini'))); return; }
    if (!exams.some((x) => x.exam_id === pilihan)) {
      const baik = (e) => e.status !== 'DRAF';
      const isih = [...exams].sort((a, b) => (baik(b) - baik(a)) || String(b.tarikh || '').localeCompare(String(a.tarikh || '')) || b.exam_id.localeCompare(a.exam_id));
      pilihan = isih[0].exam_id;
    }
    await muatData();
  }

  function ralat(e, ulang) {
    isi.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message), h('button', { type: 'button', onclick: ulang }, 'Cuba Lagi')));
  }

  async function muatData(paksa = false) {
    isi.replaceChildren(h('div', { class: 'kad skeleton' }, kosong('Memuatkan...')));
    try {
      const data = await api(`/api/exams/${pilihan}/data`);
      const k = `${pilihan}@${data.versi}`;
      if (paksa || !cache.has(k)) cache.set(k, { data, list: bina(data) });
      const c = cache.get(k);
      model = { data: c.data, semua: c.list };
    } catch (e) { return ralat(e, () => muatData(true)); }
    render();
  }

  function render() {
    const { data, semua } = model;
    if (!tingkatan || !data.exam.tingkatan.includes(Number(tingkatan))) tingkatan = '';
    const sel = h('select', { 'aria-label': 'Peperiksaan', onchange: (e) => { pilihan = e.target.value; muatData(); } },
      exams.map((x) => h('option', { value: x.exam_id, selected: x.exam_id === pilihan }, `${x.nama} ${x.tahun}${x.status === 'DRAF' ? ' (Draf)' : ''}`)));
    const ting = h('select', { 'aria-label': 'Tingkatan', onchange: (e) => { tingkatan = e.target.value; render(); } },
      h('option', { value: '' }, 'Semua tingkatan'), data.exam.tingkatan.map((t) => h('option', { value: t, selected: String(t) === String(tingkatan) }, `Tingkatan ${t}`)));
    let list = tingkatan ? semua.filter((m) => String(m.tingkatan) === String(tingkatan)) : semua;
    const tambahan = [];
    if (tapisPenuh) {
      const senaraiKelas = [...new Map(list.map((m) => [m.kelas_id, m.kelas]))].sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'ms'));
      if (!senaraiKelas.some(([id]) => id === kelas)) kelas = '';
      if (!data.subjek.some((x) => x.kod === subjek)) subjek = '';
      const pilih = (label, semuaTeks, nilai, ops, set) => h('label', { class: 'medan-kecil' }, label, h('select', { 'aria-label': label, onchange: (e) => { set(e.target.value); render(); } }, h('option', { value: '' }, semuaTeks), ops.map(([v, l]) => h('option', { value: v, selected: v === nilai }, l))));
      tambahan.push(pilih('Kelas', 'Semua kelas', kelas, senaraiKelas, (v) => { kelas = v; }), pilih('Subjek', 'Semua subjek', subjek, data.subjek.map((x) => [x.kod, x.nama]), (v) => { subjek = v; }));
      if (kelas) list = list.filter((m) => m.kelas_id === kelas);
    }
    pemilih.replaceChildren(
      h('label', { class: 'medan-kecil' }, 'Peperiksaan', sel), h('label', { class: 'medan-kecil' }, 'Tingkatan', ting), ...tambahan,
      h('div', { class: 'baris' },
        h('button', { class: 'garis kecil', type: 'button', onclick: () => muatData(true) }, 'Muat Semula'),
        h('button', { class: 'garis kecil', type: 'button', onclick: () => window.print() }, 'Cetak')),
      h('div', { class: 'kecil' }, `${data.exam.nama} ${data.exam.tahun}${data.exam.tarikh ? ` · ${tarikhMY(data.exam.tarikh)}` : ''} · ${data.exam.status}`));
    if (!semua.length) { isi.replaceChildren(h('div', { class: 'kad' }, kosong('Belum ada markah untuk peperiksaan ini'))); return; }
    const kotak = h('div');
    kotak.replaceChildren = (...x) => Element.prototype.replaceChildren.apply(kotak, x.flat().filter(Boolean));
    isi.replaceChildren(kotak);
    try { lukis(kotak, { data, semua, list, tingkatan, kelas, subjek, exams, rerender: render }); } catch (e) { toast(`Gagal papar: ${e.message}`, 'bad'); }
  }

  muatSenarai();
}
