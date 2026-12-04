import { h, kosong, toast, badge } from '../ui.js';
import { api } from '../api.js';

const TINDAKAN = [['NAIK', 'Naik'], ['MENGULANG', 'Mengulang'], ['PINDAH', 'Pindah'], ['TAMAT', 'Tamat']];

// S-11 Buka Tahun Baru (F-12)
export function tahunView(root) {
  let P = null; // preview
  let R = null; // murid_id -> { tindakan, kelas_id }
  let selesai = null;
  const isi = h('div');
  root.append(h('h1', {}, 'Buka Tahun Baru'), isi);

  async function muat() {
    isi.replaceChildren(h('div', { class: 'kad' }, kosong('Memuatkan...')));
    try { P = await api('/api/year/preview', { method: 'POST' }); } catch (e) {
      isi.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message), h('button', { type: 'button', onclick: muat }, 'Cuba Lagi')));
      return;
    }
    R = new Map(P.murid.map((m) => [m.murid_id, { tindakan: m.usul.tindakan, kelas_id: m.usul.kelas_id }]));
    render();
  }

  const kelasUntuk = (m, tindakan) => { const t = tindakan === 'NAIK' ? m.tingkatan + 1 : m.tingkatan; return P.kelas.filter((k) => k.tingkatan === t); };
  const namaKelas = (id) => { const k = P.kelas.find((x) => x.kelas_id === id); return k ? `${k.tingkatan} ${k.nama}` : id || '-'; };

  function ringkasan() {
    const kira = new Map(); let tamat = 0; let pindah = 0; let belum = 0;
    for (const m of P.murid) {
      const r = R.get(m.murid_id);
      if (r.tindakan === 'TAMAT') tamat++;
      else if (r.tindakan === 'PINDAH') pindah++;
      else if (!r.kelas_id) belum++;
      else kira.set(r.kelas_id, (kira.get(r.kelas_id) || 0) + 1);
    }
    return { kira, tamat, pindah, belum };
  }

  function render() {
    if (selesai) {
      isi.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status ok', role: 'status' }, `Tahun ${selesai.tahun} dibuka. ${Object.entries(selesai.ringkas).map(([k, v]) => `${k}: ${v}`).join(', ')}.`),
        h('p', {}, 'Rekod tahun lama kekal. Tambah murid Tingkatan 1 dan pindah masuk di Urus Murid.'), h('a', { href: '#/urus/murid' }, 'Pergi ke Urus Murid')));
      return;
    }
    if (!P.murid.length) { isi.replaceChildren(h('div', { class: 'kad' }, kosong(`Tiada murid aktif dengan enrolmen ${P.tahun_semasa}.`))); return; }
    const s = ringkasan();
    const kumpulan = new Map();
    P.murid.forEach((m) => { if (!kumpulan.has(m.kelas_id)) kumpulan.set(m.kelas_id, []); kumpulan.get(m.kelas_id).push(m); });
    const susun = [...kumpulan.entries()].sort((a, b) => namaKelas(a[0]).localeCompare(namaKelas(b[0]), 'ms'));

    const taip = h('input', { type: 'text', inputmode: 'numeric', maxlength: '4', 'aria-label': `Taip ${P.tahun_sasaran} untuk sahkan`, placeholder: P.tahun_sasaran });
    const msg = h('div', { class: 'status bad', role: 'alert', hidden: true });
    const btn = h('button', { type: 'button', disabled: true, onclick: async () => {
      btn.disabled = true; msg.hidden = true;
      try {
        const r = await api('/api/year/commit', { method: 'POST', body: { versi: P.versi, tahun_sasaran: P.tahun_sasaran, sahkan_tahun: taip.value.trim(), rows: P.murid.map((m) => ({ murid_id: m.murid_id, ...R.get(m.murid_id) })) } });
        selesai = r; toast(`Tahun ${r.tahun} dibuka`, 'ok'); render();
      } catch (e) {
        msg.textContent = e.message + (e.data?.ralat ? `: ${e.data.ralat.slice(0, 3).map((x) => `baris ${x.baris} ${x.mesej}`).join('; ')}` : ''); msg.hidden = false;
        if (e.status === 409) muat(); else btn.disabled = false;
      }
    } }, `Sahkan dan Buka Tahun ${P.tahun_sasaran}`);
    const semak = () => { btn.disabled = taip.value.trim() !== P.tahun_sasaran || s.belum > 0; };
    taip.addEventListener('input', semak); semak();

    isi.replaceChildren(
      P.sudah_ada ? h('div', { class: 'status warn', role: 'alert' }, `${P.sudah_ada} rekod enrolmen tahun ${P.tahun_sasaran} sudah wujud. Mengesahkan akan menimpa rekod itu untuk murid berkenaan (tiada rekod berganda).`) : null,
      h('div', { class: 'kad' }, h('h2', {}, `${P.tahun_semasa} ke ${P.tahun_sasaran}`),
        h('p', { class: 'kecil' }, 'Sistem cadang: Tingkatan 1-4 naik, Tingkatan 5 tamat. Kelas dicadang ikut nama yang sama. Tukar mengikut keperluan sebelum sahkan.'),
        h('div', { class: 'baris' }, [...s.kira].sort((a, b) => namaKelas(a[0]).localeCompare(namaKelas(b[0]), 'ms')).map(([id, n]) => badge(`${namaKelas(id)}: ${n}`, 'ok')), s.tamat ? badge(`Tamat: ${s.tamat}`) : null, s.pindah ? badge(`Pindah: ${s.pindah}`, 'warn') : null, s.belum ? badge(`Belum pilih kelas: ${s.belum}`, 'bad') : null)),
      ...susun.map(([kid, ahli]) => kumpulanKad(kid, ahli)),
      h('div', { class: 'kad' }, h('h2', {}, 'Pengesahan'), h('p', {}, `Taip ${P.tahun_sasaran} untuk mengesahkan. Rekod ${P.tahun_semasa} tak diubah.`), h('label', {}, 'Tahun', taip), msg, btn));
  }

  function kumpulanKad(kid, ahli) {
    const d = h('details', { class: 'kad' });
    const tajuk = h('summary', {}, `${namaKelas(kid)} (${ahli.length} murid)`);
    const badan = h('div');
    const lukis = () => {
      const t0 = R.get(ahli[0].murid_id).tindakan;
      const pil = kelasUntuk(ahli[0], t0 === 'TAMAT' || t0 === 'PINDAH' ? 'NAIK' : t0);
      const pukal = h('select', { 'aria-label': `Kelas sasaran untuk semua murid ${namaKelas(kid)}`, onchange: (e) => { ahli.forEach((m) => { const r = R.get(m.murid_id); if (r.tindakan === 'NAIK') r.kelas_id = e.target.value; }); render(); } },
        h('option', { value: '' }, 'Tetapkan kelas untuk semua yang naik...'), pil.map((k) => h('option', { value: k.kelas_id }, `${k.tingkatan} ${k.nama}`)));
      badan.replaceChildren(h('div', { class: 'toolbar' }, h('label', { class: 'medan-kecil' }, 'Kelas sasaran', pukal)),
        h('div', { class: 'skrol' }, h('table', { class: 'edit' }, h('thead', {}, h('tr', {}, ['Nama', 'Tindakan', 'Kelas sasaran'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, ahli.map((m) => {
            const r = R.get(m.murid_id);
            const pilihan = m.tingkatan >= 5 ? ['TAMAT', 'MENGULANG', 'PINDAH'] : ['NAIK', 'MENGULANG', 'PINDAH'];
            const tind = h('select', { 'aria-label': `Tindakan ${m.nama}`, onchange: (e) => {
              r.tindakan = e.target.value;
              const nama = namaKelas(m.kelas_id).replace(/^\d+ /, '');
              if (r.tindakan === 'NAIK') r.kelas_id = m.usul.kelas_id || '';
              else if (r.tindakan === 'MENGULANG') r.kelas_id = kelasUntuk(m, 'MENGULANG').find((k) => k.nama === nama)?.kelas_id || '';
              else r.kelas_id = '';
              render();
            } }, TINDAKAN.filter(([v]) => pilihan.includes(v)).map(([v, l]) => h('option', { value: v, selected: r.tindakan === v }, l)));
            const kls = r.tindakan === 'NAIK' || r.tindakan === 'MENGULANG'
              ? h('select', { 'aria-label': `Kelas sasaran ${m.nama}`, onchange: (e) => { r.kelas_id = e.target.value; render(); } }, h('option', { value: '' }, 'Pilih kelas...'), kelasUntuk(m, r.tindakan).map((k) => h('option', { value: k.kelas_id, selected: k.kelas_id === r.kelas_id }, `${k.tingkatan} ${k.nama}`)))
              : h('span', { class: 'kecil' }, '-');
            return h('tr', {}, h('td', {}, m.nama), h('td', {}, tind), h('td', {}, kls));
          })))));
    };
    d.addEventListener('toggle', () => { if (d.open) lukis(); else badan.replaceChildren(); });
    if (openKumpulan.has(kid)) { d.open = true; lukis(); }
    d.addEventListener('toggle', () => (d.open ? openKumpulan.add(kid) : openKumpulan.delete(kid)));
    d.append(tajuk, badan);
    return d;
  }
  const openKumpulan = new Set();
  muat();
}
