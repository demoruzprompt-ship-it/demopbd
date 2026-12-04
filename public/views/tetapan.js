import { h, gridEditor, badge, toast, promptModal, kosong } from '../ui.js';
import { api } from '../api.js';

const TABS = [['sekolah', 'Sekolah'], ['subjek', 'Subjek'], ['kelas', 'Kelas'], ['skala', 'Skala Gred'], ['aturan', 'Aturan Intervensi'], ['ulasan', 'Bank Ulasan']];
const clone = (x) => JSON.parse(JSON.stringify(x));
const JENIS_LABEL = {
  KUMPULAN_LEMAH: 'Kumpulan gred lemah (format SKEMA:E,F;SKEMA2:E,G)',
  WAJIB_LULUS: 'Subjek wajib lulus (kod dipisah koma)',
  LEMAH_MIN: 'Bilangan minimum subjek lemah',
  LEMAH_ANTARA: 'Julat bilangan subjek lemah (cth 1-2)',
  NISBAH_A_MIN: 'Nisbah minimum subjek A (0 hingga 1)',
  NISBAH_CD_MIN: 'Nisbah minimum subjek C atau D (0 hingga 1)',
  LAIN_LAIN: 'Selain yang di atas',
};

// S-12 Tetapan
export function tetapanView(root) {
  let tab = 'sekolah';
  let S = null;
  const subtab = h('div', { class: 'subtab', role: 'group', 'aria-label': 'Jenis tetapan' });
  const isi = h('div');

  async function muat() {
    isi.replaceChildren(h('div', { class: 'kad' }, kosong('Memuatkan...')));
    try {
      S = await api('/api/settings');
    } catch (e) {
      isi.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message), h('button', { type: 'button', onclick: muat }, 'Cuba Lagi')));
      return;
    }
    render();
  }

  async function simpan(jenis, body, mesej) {
    try {
      S = await api(`/api/settings/${jenis}`, { method: 'PUT', body: { versi: S.versi, ...body } });
      toast(mesej, 'ok');
    } catch (e) {
      if (e.data?.kod === 'VERSI_BERUBAH') toast(`${e.message}`, 'bad');
      else toast(e.message, 'bad');
      if (e.data?.kod === 'VERSI_BERUBAH') return muat();
    }
    render();
  }

  const butangSimpan = (fn) => h('div', { class: 'baris' }, h('button', { type: 'button', onclick: fn }, 'Simpan'), h('button', { class: 'garis', type: 'button', onclick: render }, 'Buang perubahan'));

  function paparTab() {
    subtab.replaceChildren(...TABS.map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { tab = k; render(); } }, l)));
  }

  function render() {
    paparTab();
    ({ sekolah, subjek, kelas, skala, aturan, ulasan }[tab])();
  }
  const kad = (...c) => isi.replaceChildren(h('div', { class: 'kad' }, ...c));

  function sekolah() {
    const f = { ...S.sekolah };
    const medan = (k, label, max = 200) => {
      const i = h('input', { type: 'text', maxlength: String(max), value: f[k] });
      i.addEventListener('input', () => { f[k] = i.value; });
      return h('label', { class: 'medan' }, label, i);
    };
    const prev = S.sekolah.logo_url && /^(https:|\/)/.test(S.sekolah.logo_url) ? h('img', { class: 'logo-prev', src: S.sekolah.logo_url, alt: 'Logo sekolah' }) : null;
    kad(h('h2', {}, 'Maklumat Sekolah'), h('p', { class: 'muted' }, 'Dipapar pada kepala laporan dan slip.'),
      medan('nama_sekolah', 'Nama sekolah'), medan('logo_url', 'Pautan logo (https://... atau /logo.png)'), prev, medan('motto', 'Motto'), medan('nama_pengetua', 'Nama pengetua'), medan('nama_su_peperiksaan', 'Nama SU Peperiksaan'),
      butangSimpan(() => simpan('sekolah', f, 'Maklumat sekolah disimpan')));
  }

  function subjek() {
    const rows = clone(S.subjek);
    const ed = gridEditor(
      [{ key: 'kod', label: 'Kod', type: 'text', baru: true, max: 12 }, { key: 'nama', label: 'Nama subjek', type: 'text', max: 80 }, { key: 'tingkatan', label: 'Tingkatan', type: 'tingkatan' }, { key: 'aktif', label: 'Aktif', type: 'cek' }],
      rows, { onRemove: (r, i) => rows.splice(i, 1), kosongTeks: 'Belum ada subjek' });
    kad(h('h2', {}, 'Subjek'), h('p', { class: 'muted' }, 'Kod tak boleh diubah selepas disimpan. Subjek yang dah dipakai peperiksaan hanya boleh dinyahaktifkan.'), ed,
      h('div', { class: 'baris' }, h('button', { class: 'garis', type: 'button', onclick: () => { rows.push({ kod: '', nama: '', tingkatan: [4, 5], aktif: true, _baru: true }); ed.refresh(); } }, 'Tambah subjek')),
      h('p', {}), butangSimpan(() => simpan('subjek', { subjek: rows }, 'Subjek disimpan')));
  }

  function kelas() {
    const rows = clone(S.kelas);
    const ed = gridEditor(
      [{ key: 'tingkatan', label: 'Tingkatan', type: 'select', numeric: true, options: [1, 2, 3, 4, 5].map((t) => [t, `T${t}`]) }, { key: 'nama', label: 'Nama kelas', type: 'text', max: 60 }, { key: 'kod', label: 'Kod', type: 'text', max: 10 }, { key: 'guru_kelas', label: 'Guru kelas', type: 'text', max: 80 }, { key: 'aktif', label: 'Aktif', type: 'cek' }],
      rows, { onRemove: (r, i) => rows.splice(i, 1), kosongTeks: 'Belum ada kelas. Tambah kelas dahulu sebelum paste murid.' });
    kad(h('h2', {}, 'Kelas'), h('p', { class: 'muted' }, 'Kelas yang sudah ada murid hanya boleh dinyahaktifkan. Tukar nama kelas atau guru kelas boleh dibuat bila-bila masa.'), ed,
      h('div', { class: 'baris' }, h('button', { class: 'garis', type: 'button', onclick: () => { rows.push({ tingkatan: 4, nama: '', kod: '', guru_kelas: '', aktif: true, _baru: true }); ed.refresh(); } }, 'Tambah kelas')),
      h('p', {}), butangSimpan(() => simpan('kelas', { kelas: rows }, 'Kelas disimpan')));
  }

  function skala() {
    const skema = clone(S.skala);
    const kunci = new Set(S.skema_terkunci);
    const wrap = h('div');
    const lukis = () => {
      wrap.replaceChildren(...skema.map((s, si) => {
        const terkunci = kunci.has(s.skema_id);
        const ed = gridEditor(
          [{ key: 'gred', label: 'Gred', type: 'text', max: 3 }, { key: 'min', label: 'Markah minimum', type: 'number' }, { key: 'mata', label: 'Mata', type: 'number' }, { key: 'lulus', label: 'Lulus', type: 'select', options: [['YA', 'YA'], ['TIDAK', 'TIDAK']] }],
          s.gred, { onRemove: (r, i) => s.gred.splice(i, 1), lock: () => terkunci });
        return h('div', { class: 'skema' },
          h('h3', {}, s.skema_id, terkunci ? badge('Dikunci', 'dikunci') : null),
          terkunci ? h('p', { class: 'muted' }, 'Dipakai peperiksaan yang dikunci. Salin kepada skema baharu untuk ubah nilai.') : null,
          ed,
          h('div', { class: 'baris' },
            terkunci ? null : h('button', { class: 'garis kecil', type: 'button', onclick: () => { s.gred.push({ gred: '', min: 0, mata: 0, lulus: 'YA', _baru: true }); lukis(); } }, 'Tambah gred'),
            h('button', { class: 'garis kecil', type: 'button', onclick: async () => {
              const id = await promptModal({ title: 'Salin skema', label: `ID skema baharu (salinan ${s.skema_id})`, value: `${s.skema_id}_2`, validate: (v) => (!/^[A-Za-z0-9_]{1,30}$/.test(v.trim()) ? 'Huruf, nombor dan _ sahaja (maks 30)' : skema.some((x) => x.skema_id === v.trim().toUpperCase()) ? 'ID sudah wujud' : '') });
              if (id) { skema.push({ skema_id: id.trim().toUpperCase(), gred: clone(s.gred) }); lukis(); }
            } }, 'Salin skema'),
            terkunci ? null : h('button', { class: 'garis kecil', type: 'button', onclick: () => { skema.splice(si, 1); lukis(); } }, 'Buang skema')));
      }));
    };
    lukis();
    kad(h('h2', {}, 'Skala Gred'), h('p', { class: 'muted' }, 'Setiap peperiksaan memilih satu skema. Skema yang dipakai peperiksaan dikunci tak boleh diubah: salin kepada skema baharu supaya keputusan lama tak berubah. Mesti ada satu gred dengan minimum 0.'),
      wrap, h('div', { class: 'baris' }, h('button', { class: 'garis', type: 'button', onclick: async () => {
        const id = await promptModal({ title: 'Skema baharu', label: 'ID skema (cth UASA_2027)', validate: (v) => (!/^[A-Za-z0-9_]{1,30}$/.test(v.trim()) ? 'Huruf, nombor dan _ sahaja (maks 30)' : skema.some((x) => x.skema_id === v.trim().toUpperCase()) ? 'ID sudah wujud' : '') });
        if (id) { skema.push({ skema_id: id.trim().toUpperCase(), gred: [{ gred: 'F', min: 0, mata: 0, lulus: 'TIDAK', _baru: true }] }); lukis(); }
      } }, 'Tambah skema baharu')), h('p', {}), butangSimpan(() => simpan('skala', { skema }, 'Skala gred disimpan')));
  }

  function aturan() {
    const rows = clone(S.aturan).map((r) => ({ ...r, keterangan: JENIS_LABEL[r.jenis_syarat] || r.jenis_syarat }));
    const ed = gridEditor(
      [{ key: 'kategori', label: 'Kategori', type: 'ro' }, { key: 'keterangan', label: 'Syarat', type: 'ro' }, { key: 'nilai', label: 'Nilai', type: 'text', max: 100 }, { key: 'susunan', label: 'Susunan', type: 'number' }, { key: 'teks_cadangan', label: 'Teks cadangan', type: 'area', max: 200 }], rows);
    kad(h('h2', {}, 'Aturan Intervensi'), h('p', { class: 'muted' }, 'Kategori dinilai ikut susunan (kecil dahulu); padanan pertama dipakai. Baris KONFIG ialah tetapan pembantu, bukan kategori murid.'), ed, h('p', {}),
      butangSimpan(() => simpan('aturan', { aturan: rows.map(({ keterangan, ...r }) => r) }, 'Aturan disimpan')));
  }

  function ulasan() {
    const rows = clone(S.ulasan);
    const ed = gridEditor([{ key: 'teks', label: 'Ulasan guru kelas', type: 'area', max: 500 }], rows, { onRemove: (r, i) => rows.splice(i, 1), kosongTeks: 'Belum ada ulasan' });
    kad(h('h2', {}, 'Bank Ulasan Guru Kelas'), h('p', { class: 'muted' }, 'Ulasan yang boleh dipilih pada slip murid.'), ed,
      h('div', { class: 'baris' }, h('button', { class: 'garis', type: 'button', onclick: () => { rows.push({ teks: '' }); ed.refresh(); } }, 'Tambah ulasan')), h('p', {}),
      butangSimpan(() => simpan('ulasan', { ulasan: rows }, 'Bank ulasan disimpan')));
  }

  root.replaceChildren(h('h1', {}, 'Tetapan'), subtab, isi);
  muat();
}
