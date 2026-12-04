import { h, jadual, badge, kosong, toast } from '../ui.js';
import { api } from '../api.js';
import { kpError, normalizeKp, parsePaste, resolveKelas, validateRows } from '/shared/murid.js';

const PER_HALAMAN = 50;
const MAX_PASTE = 500;
const NOTA = [['MASUK', 'Murid baharu / pindah masuk'], ['NAIK', 'Naik tingkatan'], ['MENGULANG', 'Mengulang']];

// S-10 Urus Murid
export function muridView(root) {
  let D = null; // { versi, tahun, murid }
  let kelas = [];
  let f = { q: '', kelas: '', status: '', halaman: 0 };
  let edit = null;
  let paste = null; // { rows:[...], nota, ralatServer:[] }
  const atas = h('div');
  const panel = h('div');
  const senarai = h('div');

  const aktif = () => kelas.filter((k) => k.aktif);
  const namaKelas = (id) => { const k = kelas.find((x) => x.kelas_id === id); return k ? `${k.tingkatan} ${k.nama}` : '-'; };

  async function muat() {
    senarai.replaceChildren(h('div', { class: 'kad' }, kosong('Memuatkan...')));
    try {
      const [s, d] = await Promise.all([api('/api/settings'), api('/api/students')]);
      kelas = s.kelas;
      D = d;
    } catch (e) {
      senarai.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message), h('button', { type: 'button', onclick: muat }, 'Cuba Lagi')));
      return;
    }
    render();
  }

  function render() {
    renderAtas();
    renderPanel();
    renderSenarai();
  }

  function renderAtas() {
    const m = D.murid;
    const kpi = (label, angka, nota) => h('div', { class: 'kpi' }, h('div', { class: 'label' }, label), h('div', { class: 'angka' }, angka), h('div', { class: 'nota' }, nota));
    atas.replaceChildren(
      h('div', { class: 'kpi-grid' }, kpi('Jumlah murid', m.length, `rekod, tahun ${D.tahun}`), kpi('Aktif', m.filter((x) => x.status === 'AKTIF').length, 'status AKTIF'), kpi('Lelaki', m.filter((x) => x.jantina === 'L').length, ''), kpi('Perempuan', m.filter((x) => x.jantina === 'P').length, '')),
    );
  }

  // ---------- paste / tambah ----------
  function bukaPaste(rows = []) {
    paste = { rows, nota: 'MASUK', ralatServer: [], teks: '' };
    edit = null;
    render();
  }

  function renderPanel() {
    if (edit) return panelEdit();
    if (paste) return panelPaste();
    panel.replaceChildren();
  }

  function panelPaste() {
    const ctx = () => ({ kelasList: kelas, existingKp: new Set(D.murid.map((m) => normalizeKp(m.no_kp))) });
    const ta = h('textarea', { rows: '6', placeholder: 'Tampal terus dari Excel/Sheets.\nLajur: NO IC, NAMA PELAJAR, KELAS, (JANTINA). Baris tajuk boleh disertakan.', 'aria-label': 'Data murid', maxlength: '200000' });
    ta.value = paste.teks;
    const msg = h('div', { class: 'status', hidden: true });
    const pratonton = h('div');
    const ringkas = h('div', { class: 'ringkas' });
    const btnSimpan = h('button', { type: 'button' }, 'Simpan');
    const btnSifar = h('button', { class: 'garis', type: 'button' }, 'Tambah sifar depan (baris ditanda)');
    const btnBuang = h('button', { class: 'garis', type: 'button' }, 'Buang baris bermasalah');
    const nota = h('select', { 'aria-label': 'Jenis kemasukan', onchange: (e) => { paste.nota = e.target.value; } }, NOTA.map(([v, l]) => h('option', { value: v, selected: v === paste.nota }, l)));
    const celMesej = [];
    let hasil = [];

    const semak = () => {
      hasil = validateRows(paste.rows, ctx());
      const bil = hasil.filter((x) => x.ralat.length).length;
      ringkas.replaceChildren(h('span', {}, h('strong', {}, hasil.length - bil), ' sah'), h('span', {}, h('strong', {}, bil), ' ada ralat'));
      btnSimpan.disabled = bil > 0 || hasil.length === 0;
      btnSifar.hidden = !paste.rows.some((r) => /^\d{11}$/.test(normalizeKp(r.no_kp)));
      btnBuang.hidden = bil === 0;
      hasil.forEach((x, i) => {
        const c = celMesej[i];
        if (!c) return;
        c.tr.classList.toggle('ralat', x.ralat.length > 0);
        c.td.replaceChildren(...(x.ralat.length ? x.ralat.map((r) => h('div', { class: 'ralat-teks' }, r)) : [h('span', { class: 'sah-teks' }, 'Sah')]));
      });
    };

    const lukisJadual = () => {
      celMesej.length = 0;
      if (!paste.rows.length) { pratonton.replaceChildren(); semak(); return; }
      const opsKelas = [h('option', { value: '' }, '- pilih kelas -'), ...aktif().map((k) => h('option', { value: k.kelas_id }, `${k.tingkatan} ${k.nama}`))];
      pratonton.replaceChildren(h('div', { class: 'skrol' }, h('table', { class: 'edit' },
        h('thead', {}, h('tr', {}, ['#', 'No. KP', 'Nama', 'Kelas', 'L/P', 'Semakan', ''].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, paste.rows.map((r, i) => {
          const kp = h('input', { type: 'text', 'aria-label': `No. KP baris ${i + 1}`, maxlength: '20' }); kp.value = r.no_kp;
          kp.addEventListener('input', () => { r.no_kp = kp.value; semak(); });
          const nm = h('input', { type: 'text', 'aria-label': `Nama baris ${i + 1}`, maxlength: '200' }); nm.value = r.nama;
          nm.addEventListener('input', () => { r.nama = nm.value; semak(); });
          const kl = h('select', { 'aria-label': `Kelas baris ${i + 1}` }, ...opsKelas.map((o) => o.cloneNode(true)));
          kl.value = r.kelas_id || '';
          kl.addEventListener('change', () => { r.kelas_id = kl.value; semak(); });
          const jt = h('select', { 'aria-label': `Jantina baris ${i + 1}` }, h('option', { value: '' }, 'auto'), h('option', { value: 'L' }, 'L'), h('option', { value: 'P' }, 'P'));
          jt.value = ['L', 'P'].includes(String(r.jantina).toUpperCase()) ? String(r.jantina).toUpperCase() : '';
          jt.addEventListener('change', () => { r.jantina = jt.value; semak(); });
          const td = h('td', {});
          const tr = h('tr', {}, h('td', {}, i + 1), h('td', {}, kp), h('td', {}, nm), h('td', {}, kl), h('td', {}, jt), td,
            h('td', {}, h('button', { class: 'garis kecil', type: 'button', 'aria-label': `Buang baris ${i + 1}`, onclick: () => { paste.rows.splice(i, 1); lukisJadual(); } }, 'Buang')));
          celMesej[i] = { tr, td };
          return tr;
        })))));
      semak();
    };

    const muatDariTeks = () => {
      const { rows } = parsePaste(ta.value);
      if (rows.length > MAX_PASTE) { msg.textContent = `Maksimum ${MAX_PASTE} baris sekali paste. Pecahkan mengikut kelas.`; msg.className = 'status bad'; msg.hidden = false; return; }
      msg.hidden = true;
      paste.teks = ta.value;
      paste.rows = rows.map((r) => {
        const k = resolveKelas(r.kelas, kelas);
        return { no_kp: normalizeKp(r.no_kp), nama: r.nama, jantina: r.jantina, kelas: r.kelas, kelas_id: k && k.aktif ? k.kelas_id : '' };
      });
      lukisJadual();
    };

    btnSifar.addEventListener('click', () => {
      paste.rows.forEach((r) => { const k = normalizeKp(r.no_kp); if (/^\d{11}$/.test(k)) r.no_kp = `0${k}`; });
      lukisJadual();
    });
    btnBuang.addEventListener('click', () => {
      paste.rows = paste.rows.filter((_, i) => hasil[i] && !hasil[i].ralat.length);
      lukisJadual();
    });
    btnSimpan.addEventListener('click', async () => {
      btnSimpan.disabled = true;
      msg.textContent = 'Menyimpan...'; msg.className = 'status warn'; msg.hidden = false;
      try {
        const rows = hasil.map((x) => ({ no_kp: x.data.no_kp, nama: x.data.nama, jantina: x.data.jantina, kelas_id: x.data.kelas_id }));
        const r = await api('/api/students', { method: 'POST', body: { versi: D.versi, nota: paste.nota, rows } });
        toast(`${r.ditambah} murid disimpan`, 'ok');
        paste = null;
        await muat();
      } catch (e) {
        msg.className = 'status bad';
        msg.replaceChildren(e.message, ...(e.data?.ralat || []).slice(0, 20).map((x) => h('div', {}, `Baris ${x.baris}: ${x.mesej}`)));
        if (e.data?.kod === 'VERSI_BERUBAH') msg.append(h('div', {}, h('button', { class: 'garis kecil', type: 'button', onclick: async () => { const keep = paste; await muat(); paste = keep; render(); } }, 'Muat semula data')));
        btnSimpan.disabled = false;
      }
    });

    const tiadaKelas = aktif().length === 0;
    panel.replaceChildren(h('div', { class: 'kad' },
      h('h2', {}, 'Paste / Tambah Murid'),
      tiadaKelas ? h('div', { class: 'status warn' }, 'Belum ada kelas aktif. ', h('a', { href: '#/urus/tetapan' }, 'Tambah kelas di Tetapan'), ' dahulu.') : null,
      h('p', { class: 'muted' }, `Tahun ${D.tahun}. Tiada data disimpan sehingga semua baris sah. No. KP berulang dan yang hilang sifar depan akan ditanda.`),
      ta,
      h('div', { class: 'baris', role: 'group' }, h('button', { type: 'button', onclick: muatDariTeks }, 'Semak'), h('button', { class: 'garis', type: 'button', onclick: () => { paste.rows.push({ no_kp: '', nama: '', jantina: '', kelas_id: '' }); lukisJadual(); } }, 'Tambah baris kosong'), h('label', { class: 'medan' }, nota)),
      msg, ringkas, pratonton,
      h('div', { class: 'baris' }, btnSimpan, btnSifar, btnBuang, h('button', { class: 'garis', type: 'button', onclick: () => { paste = null; render(); } }, 'Batal'))));
    lukisJadual();
  }

  // ---------- edit satu murid ----------
  function panelEdit() {
    const m = edit;
    const nama = h('input', { type: 'text', maxlength: '120' }); nama.value = m.nama;
    const kp = h('input', { type: 'text', maxlength: '20' }); kp.value = m.no_kp;
    const jt = h('select', {}, h('option', { value: 'L' }, 'Lelaki'), h('option', { value: 'P' }, 'Perempuan')); jt.value = m.jantina;
    const kl = h('select', {}, h('option', { value: '' }, m.kelas_id ? namaKelas(m.kelas_id) : 'Tiada enrolmen'), ...aktif().filter((k) => k.kelas_id !== m.kelas_id).map((k) => h('option', { value: k.kelas_id }, `${k.tingkatan} ${k.nama}`)));
    const st = h('select', {}, ['AKTIF', 'PINDAH', 'TAMAT'].map((s) => h('option', { value: s }, s))); st.value = m.status;
    const msg = h('div', { class: 'ralat-medan', role: 'alert', hidden: true });
    const simpan = h('button', { type: 'button' }, 'Simpan');
    simpan.addEventListener('click', async () => {
      const body = { versi: D.versi, murid_id: m.murid_id };
      if (nama.value.trim() !== m.nama) body.nama = nama.value;
      const k = normalizeKp(kp.value);
      if (k !== m.no_kp) { const e = kpError(k); if (e) { msg.textContent = e; msg.hidden = false; return; } body.no_kp = k; }
      if (jt.value !== m.jantina) body.jantina = jt.value;
      if (st.value !== m.status) body.status = st.value;
      if (kl.value) body.kelas_id = kl.value;
      simpan.disabled = true;
      try {
        await api('/api/students', { method: 'PUT', body });
        toast('Murid dikemas kini', 'ok');
        edit = null;
        await muat();
      } catch (e) {
        msg.textContent = e.message; msg.hidden = false; simpan.disabled = false;
      }
    });
    panel.replaceChildren(h('div', { class: 'kad' }, h('h2', {}, `Edit murid ${m.murid_id}`),
      h('div', { class: 'borang-grid' }, h('label', { class: 'medan' }, 'Nama', nama), h('label', { class: 'medan' }, 'No. KP / Pasport', kp), h('label', { class: 'medan' }, 'Jantina', jt), h('span', {})),
      h('div', { class: 'borang-grid' }, h('label', { class: 'medan' }, `Tukar kelas (tahun ${D.tahun})`, kl), h('label', { class: 'medan' }, 'Status', st), h('span', {}), h('span', {})),
      h('p', { class: 'muted' }, 'PINDAH = pindah keluar sekolah. Rekod dan keputusan lama kekal.'), msg,
      h('div', { class: 'baris' }, simpan, h('button', { class: 'garis', type: 'button', onclick: () => { edit = null; render(); } }, 'Batal'))));
  }

  // ---------- senarai ----------
  function renderSenarai() {
    const q = f.q.trim().toUpperCase();
    const hasil = D.murid.filter((m) => (!f.kelas || m.kelas_id === f.kelas) && (!f.status || m.status === f.status) && (!q || m.nama.toUpperCase().includes(q) || m.no_kp.toUpperCase().includes(q)));
    const maks = Math.max(0, Math.ceil(hasil.length / PER_HALAMAN) - 1);
    f.halaman = Math.min(f.halaman, maks);
    const sat = hasil.slice(f.halaman * PER_HALAMAN, (f.halaman + 1) * PER_HALAMAN);
    const cari = h('input', { type: 'text', placeholder: 'Nama atau No. KP', 'aria-label': 'Cari', maxlength: '60' }); cari.value = f.q;
    cari.addEventListener('input', () => { f.q = cari.value; f.halaman = 0; clearTimeout(cari._t); cari._t = setTimeout(() => { renderSenarai(); document.querySelector('[aria-label=Cari]')?.focus(); }, 250); });
    const selKelas = h('select', { 'aria-label': 'Tapis kelas', onchange: (e) => { f.kelas = e.target.value; f.halaman = 0; renderSenarai(); } }, h('option', { value: '' }, 'Semua kelas'), ...kelas.map((k) => h('option', { value: k.kelas_id, selected: f.kelas === k.kelas_id }, `${k.tingkatan} ${k.nama}`)));
    const selStatus = h('select', { 'aria-label': 'Tapis status', onchange: (e) => { f.status = e.target.value; f.halaman = 0; renderSenarai(); } }, h('option', { value: '' }, 'Semua status'), ...['AKTIF', 'PINDAH', 'TAMAT'].map((s) => h('option', { value: s, selected: f.status === s }, s)));
    const lajur = [
      { label: 'No. KP', kelas: 'nowrap', render: (m) => m.no_kp },
      { label: 'Nama', render: (m) => m.nama },
      { label: 'L/P', render: (m) => m.jantina },
      { label: 'Kelas', kelas: 'nowrap', render: (m) => (m.kelas_id ? namaKelas(m.kelas_id) : '-') },
      { label: 'Status', render: (m) => badge(m.status === 'AKTIF' ? 'Aktif' : m.status === 'PINDAH' ? 'Pindah' : 'Tamat', m.status === 'AKTIF' ? 'aktif' : 'tidak_aktif') },
      { label: '', kelas: 'tindakan', render: (m) => h('button', { class: 'garis kecil', type: 'button', onclick: () => { edit = m; paste = null; render(); window.scrollTo({ top: 0 }); } }, 'Edit') },
    ];
    const kosongPaparan = D.murid.length === 0
      ? h('div', { class: 'kosong' }, h('p', {}, 'Belum ada murid.'), h('button', { type: 'button', onclick: () => bukaPaste() }, 'Paste murid'))
      : null;
    senarai.replaceChildren(h('div', { class: 'kad' },
      h('div', { class: 'toolbar' },
        h('label', { class: 'medan-kecil' }, 'Cari', cari), h('label', { class: 'medan-kecil' }, 'Kelas', selKelas), h('label', { class: 'medan-kecil' }, 'Status', selStatus),
        h('button', { type: 'button', onclick: () => bukaPaste() }, 'Paste murid'), h('button', { class: 'garis', type: 'button', onclick: () => bukaPaste([{ no_kp: '', nama: '', jantina: '', kelas_id: '' }]) }, 'Tambah seorang')),
      kosongPaparan || jadual(lajur, sat, { kosongTeks: 'Tiada murid sepadan dengan tapisan' }),
      !kosongPaparan && hasil.length > PER_HALAMAN ? h('div', { class: 'halaman' }, h('span', { class: 'muted' }, `${f.halaman * PER_HALAMAN + 1}-${Math.min(hasil.length, (f.halaman + 1) * PER_HALAMAN)} daripada ${hasil.length}`), h('button', { class: 'garis kecil', type: 'button', disabled: f.halaman === 0, onclick: () => { f.halaman--; renderSenarai(); } }, 'Sebelum'), h('button', { class: 'garis kecil', type: 'button', disabled: f.halaman >= maks, onclick: () => { f.halaman++; renderSenarai(); } }, 'Seterusnya')) : null));
  }

  root.replaceChildren(h('h1', {}, 'Urus Murid'), atas, panel, senarai);
  muat();
}
