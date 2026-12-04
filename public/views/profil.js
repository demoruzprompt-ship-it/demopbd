import { h, jadual, kosong, toast } from '../ui.js';
import { api } from '../api.js';
import { ambilModel, nom, tarikhMY } from './analisis-asas.js';
import { binaSlip } from './slip.js';

// S-06 Profil Murid (F-10, F-13)
export function profilView(root, { id, admin }) {
  let H = null; let eid = null; let model = null;
  const atas = h('div', { class: 'tidak-cetak' });
  const isi = h('div');
  root.append(atas, isi);

  async function muat() {
    isi.replaceChildren(h('div', { class: 'kad skeleton' }, kosong('Memuatkan...')));
    try { H = await api(`/api/students/${id}/history`); } catch (e) {
      isi.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.status === 404 ? 'Murid tak dijumpai' : e.message), h('a', { href: '#/murid' }, 'Kembali ke Analisis Murid')));
      return;
    }
    if (!H.rows.length) { isi.replaceChildren(h('div', { class: 'kad' }, kosong('Belum ada sejarah'), h('a', { href: '#/murid' }, 'Kembali'))); return; }
    if (!eid || !H.rows.some((r) => r.exam_id === eid)) eid = H.rows[H.rows.length - 1].exam_id;
    await muatExam();
  }

  async function muatExam(paksa = false) {
    try { model = await ambilModel(eid, paksa); } catch (e) { toast(e.message, 'bad'); return; }
    render();
  }

  function render() {
    const m = model.semua.find((x) => x.id === id);
    const sel = h('select', { 'aria-label': 'Peperiksaan', onchange: (e) => { eid = e.target.value; muatExam(); } }, H.rows.map((r) => h('option', { value: r.exam_id, selected: r.exam_id === eid }, `${r.nama} ${r.tahun}`)));
    atas.replaceChildren(h('a', { href: '#/murid' }, '← Analisis Murid'), h('h1', {}, H.murid.nama),
      h('p', { class: 'kecil' }, `${H.murid.no_kp} · ${H.murid.jantina === 'L' ? 'Lelaki' : H.murid.jantina === 'P' ? 'Perempuan' : '-'} · ${H.murid.status}`),
      h('div', { class: 'toolbar' }, h('label', { class: 'medan-kecil' }, 'Slip untuk', sel), h('button', { class: 'garis kecil', type: 'button', onclick: () => window.print() }, 'Cetak Slip')));
    const maks = 100;
    const trend = h('div', { class: 'kad tidak-cetak' }, h('h2', {}, 'Trend prestasi'),
      H.rows.map((r) => h('div', { class: 'baris-bar' }, h('span', { class: 'label-bar lebar' }, `${r.nama.slice(0, 8)} ${r.tahun}`), h('div', { class: 'bar' }, h('div', { class: 'bar-isi', style: `width:${Math.min(100, ((r.purata ?? 0) / maks) * 100)}%` }), h('span', { class: 'bar-teks' }, `purata ${nom(r.purata, 1)}`)))),
      jadual([{ label: 'Peperiksaan', render: (r) => `${r.nama} ${r.tahun}${r.tarikh ? ` (${tarikhMY(r.tarikh)})` : ''}` }, { label: 'Kelas', render: (r) => r.kelas }, { label: 'Purata', render: (r) => nom(r.purata) },
        { label: 'Kelas', render: (r) => r.rank_kelas ?? '-' }, { label: 'Tingkatan', render: (r) => r.rank_tingkatan ?? '-' }, { label: 'Sumber', render: (r) => (r.sumber === 'SEJARAH' ? 'Dikunci' : 'Semasa') }], H.rows));
    const kodSemua = [...new Set(H.rows.flatMap((r) => Object.keys(r.markah)))];
    const banding = h('div', { class: 'kad tidak-cetak' }, h('h2', {}, 'Markah ikut subjek'),
      h('div', { class: 'skrol' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Subjek'), H.rows.map((r) => h('th', { scope: 'col' }, `${r.nama} ${r.tahun}`)))),
        h('tbody', {}, kodSemua.map((k) => h('tr', {}, h('th', { scope: 'row' }, k), H.rows.map((r) => h('td', {}, r.markah[k] == null ? '-' : `${r.markah[k]} (${r.gred[k] ?? '-'})`))))))));
    const kandungan = [trend, banding];
    if (m) {
      kandungan.push(h('div', { class: 'tidak-cetak kad' }, h('h2', {}, 'Ulasan guru kelas'), admin ? ulasanBorang(m) : h('p', {}, model.data.ulasan_murid?.[id] || 'Tiada ulasan')));
      kandungan.push(binaSlip(m, model.data));
    } else kandungan.push(h('div', { class: 'kad' }, kosong('Murid tiada markah dalam peperiksaan ini')));
    isi.replaceChildren(...kandungan);
  }

  function ulasanBorang(m) {
    const bank = model.data.ulasan_bank || [];
    const ta = h('textarea', { rows: '3', maxlength: '300', 'aria-label': 'Ulasan guru kelas' });
    ta.value = model.data.ulasan_murid?.[id] || '';
    const pilih = h('select', { 'aria-label': 'Pilih dari bank ulasan', onchange: (e) => { if (e.target.value) ta.value = e.target.value; e.target.value = ''; } }, h('option', { value: '' }, 'Pilih dari bank ulasan...'), bank.map((u) => h('option', { value: u.teks }, u.teks.length > 70 ? `${u.teks.slice(0, 70)}...` : u.teks)));
    const simpan = h('button', { type: 'button', onclick: async () => {
      simpan.disabled = true;
      try { await api(`/api/exams/${eid}/comments`, { method: 'PUT', body: { versi: model.data.versi, rows: [{ murid_id: id, teks: ta.value }] } }); toast('Ulasan disimpan', 'ok'); await muatExam(true); } catch (e) { toast(e.message, 'bad'); simpan.disabled = false; }
    } }, 'Simpan Ulasan');
    return h('div', {}, pilih, ta, h('div', { class: 'baris' }, simpan));
  }

  muat();
}
