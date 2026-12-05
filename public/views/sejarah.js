import { h, jadual, kosong, toast, confirmModal } from '../ui.js';
import { api } from '../api.js';
import { kpError, resolveKelas } from '/shared/murid.js';
import { parseMarksPaste } from '/shared/markah.js';

// S-16 Import Tahun Lalu: masukkan keputusan peperiksaan tahun lepas supaya boleh dibandingkan dalam Trend Tahunan.
export function sejarahView(root) {
  const kotak = h('div');
  root.append(h('h1', {}, 'Import Tahun Lalu'), kotak);
  let S; let semasa = String(new Date().getFullYear());
  const st = { tahun: '', nama: 'PASA T4', tarikh: '', teks: '', skala: {} };
  let hasil = null; let ralatServer = null; let sibuk = false;

  async function muat() {
    kotak.replaceChildren(h('div', { class: 'kad' }, kosong('Memuatkan...')));
    try {
      S = await api('/api/settings');
      const m = await api('/api/students');
      semasa = m.tahun_semasa || semasa;
    } catch (e) { kotak.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message), h('button', { type: 'button', onclick: muat }, 'Cuba Lagi'))); return; }
    st.tahun = st.tahun || String(Number(semasa) - 1);
    lukis();
  }

  function semak() {
    ralatServer = null;
    const p = parseMarksPaste(st.teks, S.subjek, S.subjek);
    if (p.ralat) { hasil = { ralat: p.ralat }; return; }
    const kelasList = S.kelas;
    const ting = new Set(); const masalah = [];
    p.rows.forEach((r, i) => {
      const e = kpError(r.no_kp); if (e) masalah.push(`Baris ${i + 1}: ${e}`);
      const k = resolveKelas(r.kelas, kelasList);
      if (!k) masalah.push(`Baris ${i + 1}: kelas "${r.kelas}" tak dijumpai (tambah di Tetapan jika belum ada)`); else ting.add(k.tingkatan);
      if (!r.nama) masalah.push(`Baris ${i + 1}: NAMA kosong (diperlukan jika murid belum ada dalam sistem)`);
    });
    [...ting].forEach((t) => { if (!st.skala[t]) st.skala[t] = t >= 4 && S.skala.some((x) => x.skema_id === 'MENENGAH_ATAS') ? 'MENENGAH_ATAS' : (S.skala.some((x) => x.skema_id === 'UASA') ? 'UASA' : S.skala[0]?.skema_id); });
    hasil = { p, ting: [...ting].sort(), masalah };
  }

  async function hantar() {
    const ok = await confirmModal({ title: `Import ${st.nama} ${st.tahun}?`, body: `${hasil.p.rows.length} murid akan dimasukkan. Murid yang belum ada dalam sistem akan dicipta dengan status TAMAT. Peperiksaan akan diterbitkan.`, confirmText: 'Import' });
    if (!ok) return;
    sibuk = true; lukis();
    try {
      const { versi } = await api('/api/settings');
      const r = await api('/api/import-sejarah', { method: 'POST', body: { versi, tahun: st.tahun, nama: st.nama, tarikh: st.tarikh, subjek: hasil.p.lajur.subjek, skala: Object.fromEntries(hasil.ting.map((t) => [t, st.skala[t]])), rows: hasil.p.rows.map((x) => ({ no_kp: x.no_kp, nama: x.nama, kelas: x.kelas, marks: x.marks })) } });
      toast(`${st.nama} ${st.tahun}: ${r.murid} murid diimport (${r.murid_baru} baharu)`, 'ok');
      st.teks = ''; hasil = null; ralatServer = null;
    } catch (e) { ralatServer = { mesej: e.message, ralat: e.data?.ralat || [] }; }
    sibuk = false; lukis();
  }

  function lukis() {
    const tahunOps = Array.from({ length: 8 }, (_, i) => String(Number(semasa) - 1 - i));
    const ta = h('textarea', { rows: 8, placeholder: 'Paste dari Excel: baris pertama NO IC, NAMA, KELAS, kemudian kod subjek (BM, SJ, ...)', 'aria-label': 'Data tahun lalu' });
    const btnSemak = h('button', { type: 'button', disabled: !st.teks.trim(), onclick: () => { semak(); lukis(); } }, 'Semak');
    ta.value = st.teks; ta.addEventListener('input', () => { st.teks = ta.value; hasil = null; btnSemak.disabled = !st.teks.trim(); });
    const sah = hasil && !hasil.ralat && !hasil.masalah.length && hasil.p.rows.length > 0;
    kotak.replaceChildren(...[
      h('div', { class: 'kad' },
        h('p', { class: 'muted' }, 'Untuk perbandingan 5 tahun. Gunakan nama peperiksaan yang sama dengan tahun lain (contoh PASA T4) supaya muncul dalam Trend Tahunan. Kelas lama mesti sudah ada di Tetapan. Murid yang belum ada dalam sistem akan dicipta dengan status TAMAT.'),
        h('div', { class: 'toolbar' },
          h('label', { class: 'medan-kecil' }, 'Tahun', h('select', { onchange: (e) => { st.tahun = e.target.value; } }, tahunOps.map((t) => h('option', { value: t, selected: t === st.tahun }, t)))),
          h('label', { class: 'medan-kecil' }, 'Nama peperiksaan', h('input', { type: 'text', value: st.nama, maxlength: 60, oninput: (e) => { st.nama = e.target.value; } })),
          h('label', { class: 'medan-kecil' }, 'Tarikh (pilihan, YYYY-MM-DD)', h('input', { type: 'text', value: st.tarikh, placeholder: `${st.tahun}-03-20`, oninput: (e) => { st.tarikh = e.target.value; } }))),
        ta, h('div', { class: 'baris', style: 'margin-top:12px' }, btnSemak)),
      hasil?.ralat ? h('div', { class: 'status bad', role: 'alert' }, hasil.ralat) : null,
      hasil && !hasil.ralat ? h('div', { class: 'kad' },
        h('h2', {}, 'Hasil semakan'),
        h('div', { class: 'ringkas' }, h('span', {}, 'Baris ', h('strong', {}, hasil.p.rows.length)), h('span', {}, 'Tingkatan ', h('strong', {}, hasil.ting.join(', ') || '-')), h('span', {}, 'Subjek ', h('strong', {}, hasil.p.lajur.subjek.join(', ') || '-'))),
        hasil.p.lajur.diabaikan.length ? h('p', { class: 'kecil' }, `Lajur diabaikan: ${hasil.p.lajur.diabaikan.join(', ')}`) : null,
        hasil.ting.length ? h('div', { class: 'toolbar' }, hasil.ting.map((t) => h('label', { class: 'medan-kecil' }, `Skala gred Tingkatan ${t}`, h('select', { onchange: (e) => { st.skala[t] = e.target.value; } }, S.skala.map((x) => h('option', { value: x.skema_id, selected: x.skema_id === st.skala[t] }, x.skema_id)))))) : null,
        hasil.masalah.length ? h('div', { class: 'status bad', role: 'alert' }, h('strong', {}, `${hasil.masalah.length} masalah, betulkan data dahulu:`), hasil.masalah.slice(0, 15).map((m) => h('div', {}, m)), hasil.masalah.length > 15 ? h('div', {}, `...dan ${hasil.masalah.length - 15} lagi`) : null) : h('div', { class: 'status ok' }, 'Data nampak sah. Pengesahan penuh dibuat sekali lagi oleh pelayan semasa import.'),
        h('button', { type: 'button', disabled: !sah || sibuk, onclick: hantar }, sibuk ? 'Mengimport...' : `Import ${st.nama} ${st.tahun}`)) : null,
      ralatServer ? h('div', { class: 'status bad', role: 'alert' }, h('strong', {}, ralatServer.mesej), ralatServer.ralat.slice(0, 20).map((r) => h('div', {}, `Baris ${r.baris}: ${r.mesej}`))) : null].filter(Boolean));
  }
  muat();
}
