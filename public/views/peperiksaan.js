import { h, jadual, badge, kosong, toast, confirmModal } from '../ui.js';
import { api } from '../api.js';
import { KAEDAH_RANK } from '/shared/kira.js';

const STATUS_KELAS = { DRAF: 'warn', TERBIT: 'ok', DIKUNCI: 'bad' };
const tindakan = {
  DRAF: [['TERBIT', 'Terbitkan', ''], ],
  TERBIT: [['DIKUNCI', 'Kunci', ''], ['DRAF', 'Jadikan Draf', 'garis']],
  DIKUNCI: [['TERBIT', 'Buka Semula', 'garis']],
};
const TEKS_TUKAR = {
  TERBIT: 'Peperiksaan akan kelihatan kepada guru dan analisis.',
  DIKUNCI: 'Markah tak boleh diubah selepas dikunci. Admin masih boleh buka semula.',
  DRAF: 'Peperiksaan disembunyikan daripada guru.',
};

// S-08 Urus Peperiksaan
export function peperiksaanView(root) {
  let E = null; // { versi, exams }
  let S = null; // settings
  let borang = null;
  const atas = h('div');
  const panel = h('div');
  const senarai = h('div');
  root.append(atas, panel, senarai);

  async function muat() {
    senarai.replaceChildren(h('div', { class: 'kad' }, kosong('Memuatkan...')));
    try {
      [S, E] = await Promise.all([api('/api/settings'), api('/api/exams')]);
    } catch (e) {
      senarai.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message), h('button', { type: 'button', onclick: muat }, 'Cuba Lagi')));
      return;
    }
    render();
  }

  function render() {
    atas.replaceChildren(h('div', { class: 'baris', style: 'justify-content:space-between;margin-bottom:12px' }, h('h1', {}, 'Peperiksaan'), h('button', { type: 'button', onclick: () => { borang = { tingkatan: [], subjek: new Set(), skala: {}, nama: '', tarikh: '', kaedah: 'GP' }; renderPanel(); } }, 'Tambah Peperiksaan')));
    renderPanel();
    renderSenarai();
  }

  async function tukar(e, status) {
    const ya = await confirmModal({ title: `${e.nama}: ${e.status} > ${status}`, body: TEKS_TUKAR[status], confirmText: tindakan[e.status].find((t) => t[0] === status)[1] });
    if (!ya) return;
    try {
      await api('/api/exams', { method: 'PUT', body: { versi: E.versi, exam_id: e.exam_id, status } });
      toast('Status dikemas kini', 'ok');
    } catch (x) { toast(x.message, 'bad'); }
    muat();
  }

  async function padam(e) {
    const ya = await confirmModal({ title: `Padam ${e.nama}?`, body: 'Tab markah peperiksaan Draf ini akan dibuang. Tak boleh dibatalkan.', confirmText: 'Padam', danger: true });
    if (!ya) return;
    try { await api('/api/exams', { method: 'DELETE', body: { versi: E.versi, exam_id: e.exam_id } }); toast('Dipadam', 'ok'); } catch (x) { toast(x.message, 'bad'); }
    muat();
  }

  function renderSenarai() {
    senarai.replaceChildren(h('div', { class: 'kad' }, E.exams.length
      ? jadual([
        { label: 'Peperiksaan', render: (e) => h('div', {}, h('strong', {}, e.nama), h('div', { class: 'kecil' }, `${e.exam_id} · ${e.tarikh || 'tiada tarikh'}`)) },
        { label: 'Tingkatan', render: (e) => e.tingkatan.map((t) => `T${t}`).join(', ') },
        { label: 'Subjek', render: (e) => e.subjek.join(', ') },
        { label: 'Murid', render: (e) => String(e.bil_murid ?? 0) },
        { label: 'Status', render: (e) => badge(e.status, STATUS_KELAS[e.status]) },
        { label: '', render: (e) => h('div', { class: 'baris' },
          tindakan[e.status].map(([s, l, k]) => h('button', { class: `${k} kecil`, type: 'button', onclick: () => tukar(e, s) }, l)),
          e.status === 'DRAF' ? h('button', { class: 'garis kecil', type: 'button', onclick: () => padam(e) }, 'Padam') : null,
          e.status === 'DIKUNCI' ? h('span', { class: 'kecil' }, 'Dikunci, tak boleh diedit') : null) },
      ], E.exams)
      : kosong('Belum ada peperiksaan. Tekan "Tambah Peperiksaan" untuk mula.')));
  }

  function renderPanel() {
    if (!borang) { panel.replaceChildren(); return; }
    const aktifSubjek = S.subjek.filter((s) => s.aktif);
    const msg = h('div', { class: 'status bad', role: 'alert', hidden: true });
    const nama = h('input', { type: 'text', maxlength: '60', placeholder: 'cth. PASA T4 2026', 'aria-label': 'Nama peperiksaan', oninput: (ev) => { borang.nama = ev.target.value; } });
    nama.value = borang.nama;
    const tarikh = h('input', { type: 'date', 'aria-label': 'Tarikh', onchange: (ev) => { borang.tarikh = ev.target.value; } });
    tarikh.value = borang.tarikh;
    const kaedah = h('select', { 'aria-label': 'Kaedah ranking', onchange: (ev) => { borang.kaedah = ev.target.value; } }, KAEDAH_RANK.map(([v, l]) => h('option', { value: v, selected: borang.kaedah === v }, l)));
    const tingBox = h('div', { class: 'baris' }, [1, 2, 3, 4, 5].map((t) => h('label', { class: 'kecil-cek' }, h('input', { type: 'checkbox', class: 'cek', checked: borang.tingkatan.includes(t), onchange: (ev) => { const s = new Set(borang.tingkatan); ev.target.checked ? s.add(t) : s.delete(t); borang.tingkatan = [...s].sort(); renderPanel(); } }), `T${t}`)));
    const skalaBox = h('div', {}, borang.tingkatan.map((t) => h('label', { class: 'baris' }, h('span', {}, `Skala T${t}`), h('select', { 'aria-label': `Skala tingkatan ${t}`, onchange: (ev) => { borang.skala[t] = ev.target.value; } },
      h('option', { value: '' }, 'Pilih...'), S.skala.map((k) => h('option', { value: k.skema_id, selected: borang.skala[t] === k.skema_id }, k.skema_id))))));
    const subjBox = h('div', { class: 'baris' }, aktifSubjek.filter((s) => !borang.tingkatan.length || s.tingkatan.some((t) => borang.tingkatan.includes(t))).map((s) => h('label', { class: 'kecil-cek' }, h('input', { type: 'checkbox', class: 'cek', checked: borang.subjek.has(s.kod), onchange: (ev) => { ev.target.checked ? borang.subjek.add(s.kod) : borang.subjek.delete(s.kod); } }), s.kod)));
    const simpan = h('button', { type: 'button', onclick: async () => {
      msg.hidden = true;
      simpan.disabled = true;
      try {
        await api('/api/exams', { method: 'POST', body: { versi: E.versi, nama: borang.nama, tarikh: borang.tarikh, kaedah_rank: borang.kaedah, tingkatan: borang.tingkatan, subjek: [...borang.subjek], skala: borang.skala } });
        borang = null; toast('Peperiksaan dicipta (Draf)', 'ok'); muat();
      } catch (e) { msg.textContent = e.message; msg.hidden = false; simpan.disabled = false; }
    } }, 'Simpan Draf');
    panel.replaceChildren(h('div', { class: 'kad' }, h('h2', {}, 'Peperiksaan baharu'),
      h('label', {}, 'Nama', nama), h('label', {}, 'Tarikh', tarikh), h('label', {}, 'Ranking', kaedah),
      h('div', {}, h('strong', {}, 'Tingkatan'), tingBox), skalaBox,
      h('div', {}, h('strong', {}, 'Subjek'), subjBox), msg,
      h('div', { class: 'baris' }, simpan, h('button', { class: 'garis', type: 'button', onclick: () => { borang = null; renderPanel(); } }, 'Batal'))));
  }

  muat();
}
