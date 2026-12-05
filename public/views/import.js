import { h, jadual, kosong, toast, confirmModal, badge } from '../ui.js';
import { api } from '../api.js';
import { kpError, normalizeKp } from '/shared/murid.js';
import { parseMarksPaste, validateMarkRows } from '/shared/markah.js';
import { gredDari } from '/shared/kira.js';

const MAX = 500;

// S-09 Import Markah
export function importView(root) {
  let S = null; let exams = null; let murid = null; let enrolBy = null;
  let exam = null; let sedia = new Set(); let versi = 0;
  let paste = null; // { rows, lajur }
  const atas = h('div');
  const kawalan = h('div');
  const hasilBox = h('div');
  root.append(atas, kawalan, hasilBox);

  async function muat() {
    kawalan.replaceChildren(h('div', { class: 'kad' }, kosong('Memuatkan...')));
    try {
      let st;
      [S, exams, st] = await Promise.all([api('/api/settings'), api('/api/exams'), api('/api/students')]);
      murid = st.murid; versi = exams.versi;
    } catch (e) {
      kawalan.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message), h('button', { type: 'button', onclick: muat }, 'Cuba Lagi')));
      return;
    }
    atas.replaceChildren(h('h1', {}, 'Import Markah'));
    renderKawalan();
  }

  const boleh = () => exams.exams.filter((e) => e.status !== 'DIKUNCI');

  async function pilih(id) {
    exam = exams.exams.find((e) => e.exam_id === id) || null;
    paste = null; hasilBox.replaceChildren();
    if (exam) {
      try {
        const m = await api(`/api/exams/${exam.exam_id}/marks`);
        sedia = new Set(m.rows.map((r) => r.murid_id)); versi = m.versi;
      } catch (e) { toast(e.message, 'bad'); }
    }
    renderKawalan();
  }

  function ctx() {
    return {
      exam,
      muridByKp: new Map(murid.map((m) => [m.no_kp, m])),
      muridById: new Map(murid.map((m) => [m.murid_id, m])),
      enrol: new Map(murid.filter((m) => m.tingkatan).map((m) => [m.murid_id, { tingkatan: m.tingkatan, kelas_id: m.kelas_id }])),
      sedia,
      subjekTingkatan: new Map(S.subjek.map((s) => [s.kod, new Set(s.tingkatan)])),
      kelasNama: new Map(S.kelas.map((k) => [k.kelas_id, [`${k.tingkatan} ${k.nama}`, k.nama, `${k.tingkatan} ${k.kod}`, `${k.tingkatan}${k.kod}`, k.kod]])),
    };
  }

  function renderKawalan() {
    if (!exams.exams.length) { kawalan.replaceChildren(h('div', { class: 'kad' }, kosong('Belum ada peperiksaan. Cipta dahulu di Peperiksaan.'))); return; }
    const sel = h('select', { 'aria-label': 'Pilih peperiksaan', onchange: (e) => pilih(e.target.value) }, h('option', { value: '' }, 'Pilih peperiksaan...'), boleh().map((e) => h('option', { value: e.exam_id, selected: exam?.exam_id === e.exam_id }, `${e.nama} (${e.status})`)));
    const ta = h('textarea', { rows: '8', 'aria-label': 'Tampal markah dari sheet', placeholder: 'Tampal dari Excel/Sheet termasuk baris tajuk: NO IC, kod subjek (BM, BI, ...)' });
    const kandungan = exam ? [
      h('p', { class: 'kecil' }, `Subjek: ${exam.subjek.join(', ')} · Tingkatan: ${exam.tingkatan.map((t) => `T${t}`).join(', ')} · ${sedia.size} murid sudah ada markah`),
      ta,
      h('div', { class: 'baris' }, h('button', { type: 'button', onclick: () => semak(ta.value) }, 'Semak'), h('span', { class: 'kecil' }, `Maks ${MAX} baris sekali`)),
    ] : [];
    kawalan.replaceChildren(h('div', { class: 'kad' }, sel, ...kandungan));
  }

  function semak(teks) {
    const semuaSubjek = S.subjek;
    const subjekPep = exam.subjek.map((k) => semuaSubjek.find((s) => s.kod === k) || { kod: k, nama: k });
    const p = parseMarksPaste(teks, subjekPep, semuaSubjek);
    if (p.ralat) { hasilBox.replaceChildren(h('div', { class: 'status bad', role: 'alert' }, p.ralat)); paste = null; return; }
    if (p.rows.length > MAX) { hasilBox.replaceChildren(h('div', { class: 'status bad', role: 'alert' }, `Maksimum ${MAX} baris sekali. Pecahkan mengikut kelas.`)); paste = null; return; }
    paste = p;
    lukis();
  }

  const skemaT = (t) => S.skala.find((k) => k.skema_id === exam.skala[t])?.gred || [];

  function lukis() {
    const v = validateMarkRows(paste.rows.map((r) => ({ no_kp: r.no_kp, nama: r.nama, kelas: r.kelas, marks: r.marks })), ctx());
    // amaran gred beza (lajur G dalam paste)
    v.forEach((x, i) => {
      for (const [kod, g] of Object.entries(paste.rows[i].gred)) {
        const nilai = x.data.marks[kod];
        if (g && typeof nilai === 'number' && x.data.tingkatan) {
          const kira = gredDari(nilai, skemaT(x.data.tingkatan))?.gred;
          if (kira && kira.toUpperCase() !== g.trim().toUpperCase()) x.amaran.push(`${kod}: gred paste ${g} ≠ kiraan ${kira}`);
        }
      }
    });
    const bil = { sah: v.filter((x) => !x.ralat.length).length, salah: v.filter((x) => x.ralat.length).length, ganti: v.filter((x) => !x.ralat.length && x.ganti).length, amaran: v.filter((x) => x.amaran.length).length };
    const L = paste.lajur;
    const nota = [];
    if (L.tiada.length) nota.push(`Subjek tiada dalam paste (tak diubah): ${L.tiada.join(', ')}`);
    if (L.bukanPeperiksaan.length) nota.push(`Lajur bukan dalam peperiksaan ini (diabaikan): ${L.bukanPeperiksaan.join(', ')}`);
    if (L.diabaikan.length) nota.push(`Lajur tak dikenali (diabaikan): ${L.diabaikan.join(', ')}`);
    const msg = h('div', { class: 'status bad', role: 'alert', hidden: true });
    const simpan = h('button', { type: 'button', disabled: !bil.sah || bil.salah > 0, onclick: async () => {
      if (bil.ganti) {
        const ya = await confirmModal({ title: 'Ganti markah sedia ada?', body: `${bil.ganti} murid sudah ada markah. Subjek dalam paste akan diganti.`, confirmText: 'Ganti', danger: true });
        if (!ya) return;
      }
      simpan.disabled = true; msg.hidden = true;
      try {
        const r = await api(`/api/exams/${exam.exam_id}/marks`, { method: 'PUT', body: { versi, ganti: bil.ganti > 0, rows: paste.rows.map((row) => ({ no_kp: normalizeKp(row.no_kp), marks: row.marks })) } });
        toast(`${r.disimpan} murid disimpan (${r.baru} baharu, ${r.diganti} diganti)`, 'ok');
        paste = null; hasilBox.replaceChildren(); await pilih(exam.exam_id);
      } catch (e) {
        if (e.status === 409 && e.data?.kod === 'VERSI_BERUBAH') await pilih(exam.exam_id);
        msg.textContent = e.message; msg.hidden = false; simpan.disabled = false;
      }
    } }, `Simpan ${bil.sah} murid`);
    const buang = h('button', { class: 'garis', type: 'button', disabled: !bil.salah, onclick: () => { paste.rows = paste.rows.filter((_, i) => !v[i].ralat.length); lukis(); } }, 'Buang baris bermasalah');
    const sifar = h('button', { class: 'garis', type: 'button', hidden: !paste.rows.some((r) => /^\d{11}$/.test(normalizeKp(r.no_kp))), onclick: () => { paste.rows.forEach((r) => { const k = normalizeKp(r.no_kp); if (/^\d{11}$/.test(k)) r.no_kp = `0${k}`; }); lukis(); } }, 'Tambah sifar depan');
    const subj = exam.subjek.filter((k) => paste.lajur.subjek.includes(k));
    hasilBox.replaceChildren(h('div', { class: 'kad' },
      h('div', { class: 'baris' }, badge(`${bil.sah} sah`, 'ok'), bil.salah ? badge(`${bil.salah} bermasalah`, 'bad') : null, bil.ganti ? badge(`${bil.ganti} akan ganti`, 'warn') : null, bil.amaran ? badge(`${bil.amaran} amaran`, 'warn') : null),
      nota.map((n) => h('p', { class: 'kecil' }, n)),
      h('div', { class: 'skrol' }, h('table', { class: 'edit' },
        h('thead', {}, h('tr', {}, ['#', 'No. KP', 'Nama', 'Catatan', ...subj, ''].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, paste.rows.map((r, i) => h('tr', { class: v[i].ralat.length ? 'ralat' : '' },
          h('td', {}, String(i + 1)),
          h('td', {}, r.no_kp),
          h('td', {}, v[i].ralat.length ? r.nama : (ctx().muridById.get(v[i].data.murid_id)?.nama || r.nama)),
          h('td', {}, [...v[i].ralat.map((m) => h('div', { class: 'ralat-teks' }, m)), ...v[i].amaran.map((m) => h('div', { class: 'kecil' }, m)), v[i].ganti && !v[i].ralat.length ? h('div', { class: 'kecil' }, 'Akan ganti markah sedia ada') : null]),
          ...subj.map((k) => h('td', {}, h('input', { type: 'text', class: 'markah', 'aria-label': `${k} baris ${i + 1}`, value: r.marks[k] ?? '', onchange: (e) => { r.marks[k] = e.target.value; lukis(); } }))),
          h('td', {}, h('button', { class: 'garis kecil', type: 'button', onclick: () => { paste.rows.splice(i, 1); lukis(); } }, 'Buang'))))))),
      msg, h('div', { class: 'baris' }, simpan, buang, sifar)));
  }

  muat();
}
