import { h, jadual, kosong } from '../ui.js';
import { analisisHalaman, bar, kpi, nom, pct, tarikhMY } from './analisis-asas.js';
import { statSubjek, urutanGred } from '/shared/analisis.js';
import { rumusanSubjek } from '/shared/rumusan.js';
import { binaSlip } from './slip.js';

let mod = 'laporan'; let subj = ''; let kls = ''; let carian = ''; let pilihId = '';
const edit = new Map(); // `${exam}|${subjek}|${kelas}` -> ayat diedit (hanya dalam sesi ini)

// S-07 Laporan Panitia dan slip satu kelas (F-11, F-10)
export function panitiaView(root) {
  analisisHalaman(root, {
    tajuk: 'Laporan Panitia',
    sembunyiTajukCetak: true,
    lukis(kotak, { data, list, rerender }) {
      const tab = h('div', { class: 'baris tidak-cetak', role: 'tablist' }, [['laporan', 'Laporan subjek'], ['slip', 'Slip satu kelas'], ['cari', 'Cari murid (temu waris)']].map(([id, t]) => h('button', { class: mod === id ? '' : 'garis', type: 'button', role: 'tab', 'aria-selected': String(mod === id), onclick: () => { mod = id; rerender(); } }, t)));
      const kelas = [...new Map(list.map((m) => [m.kelas_id, m.kelas])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'ms'));
      if (!kelas.some(([id]) => id === kls)) kls = '';
      const pilKelas = (semua) => h('label', { class: 'medan-kecil' }, 'Kelas', h('select', { onchange: (e) => { kls = e.target.value; rerender(); } }, semua ? h('option', { value: '' }, 'Semua kelas') : null, kelas.map(([id, n]) => h('option', { value: id, selected: id === kls }, n))));
      if (mod === 'cari') {
        // Guru nampak No. KP bertopeng sahaja; carian guna nama atau 4 digit akhir No. KP (12 digit ditaip pun diterima, 4 digit akhir dipadankan).
        const q = carian.trim().toLowerCase();
        const digit = carian.replace(/\D/g, '');
        const hasil = !q ? [] : list.filter((m) => m.nama.toLowerCase().includes(q) || (digit.length >= 4 && String(m.no_kp || '').endsWith(digit.slice(-4)))).sort((a, b) => a.nama.localeCompare(b.nama, 'ms')).slice(0, 12);
        const dipilih = hasil.find((m) => m.id === pilihId) || (hasil.length === 1 ? hasil[0] : null);
        const input = h('input', { type: 'text', value: carian, placeholder: 'Taip nama atau 4 digit akhir No. KP', autocomplete: 'off', 'aria-label': 'Cari murid' });
        input.addEventListener('input', () => { carian = input.value; pilihId = ''; rerender(); const n = document.querySelector('.carian input'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
        kotak.replaceChildren(tab,
          h('div', { class: 'toolbar tidak-cetak' }, h('label', { class: 'medan-kecil carian' }, 'Cari nama atau No. KP', input),
            h('button', { type: 'button', disabled: !dipilih, onclick: () => window.print() }, 'Cetak / Simpan PDF')),
          q && !hasil.length ? h('div', { class: 'kad tidak-cetak' }, kosong('Tiada murid dijumpai')) : null,
          hasil.length > 1 ? h('div', { class: 'hasil-cari tidak-cetak' }, hasil.map((m) => h('button', { type: 'button', 'aria-pressed': String(m.id === pilihId), onclick: () => { pilihId = m.id; rerender(); } }, h('span', {}, h('strong', {}, m.nama), ` · ${m.kelas}`), h('span', { class: 'kecil' }, m.no_kp ? `${'*'.repeat(8)}${String(m.no_kp).slice(-4)}` : '')))) : null,
          hasil.length > 1 && !dipilih ? h('p', { class: 'muted tidak-cetak' }, 'Pilih seorang murid untuk papar slip.') : null,
          dipilih ? h('p', { class: 'muted tidak-cetak' }, 'Untuk PDF: tekan Cetak, pilih "Save as PDF" sebagai pencetak.') : null,
          dipilih ? h('div', { class: 'slip-kelas' }, binaSlip(dipilih, data)) : null,
          !q ? h('div', { class: 'kad tidak-cetak' }, kosong('Taip nama murid atau 4 digit akhir No. KP')) : null);
        return;
      }
      if (mod === 'slip') {
        if (!kls) kls = kelas[0]?.[0] || '';
        const murid = list.filter((m) => m.kelas_id === kls).sort((a, b) => a.nama.localeCompare(b.nama, 'ms'));
        kotak.replaceChildren(tab, h('div', { class: 'toolbar tidak-cetak' }, pilKelas(false), h('button', { type: 'button', disabled: !murid.length, onclick: () => window.print() }, `Cetak ${murid.length} slip`)),
          murid.length ? h('div', { class: 'slip-kelas' }, murid.map((m) => binaSlip(m, data))) : h('div', { class: 'kad' }, kosong('Tiada murid')));
        return;
      }
      const ada = data.subjek.filter((s) => list.some((m) => m.gred[s.kod]));
      if (!ada.length) { kotak.replaceChildren(tab, h('div', { class: 'kad' }, kosong('Tiada markah'))); return; }
      if (!ada.some((s) => s.kod === subj)) subj = ada[0].kod;
      const sub = ada.find((s) => s.kod === subj);
      const skop = kls ? list.filter((m) => m.kelas_id === kls) : list;
      const calon = skop.filter((m) => m.gred[subj]);
      const st = statSubjek(calon, subj);
      const urut = urutanGred(calon, data.skala);
      const maks = Math.max(1, ...urut.map((g) => st.gred[g] || 0));
      const kunciEdit = `${data.exam.exam_id}|${subj}|${kls}`;
      const ayat = edit.get(kunciEdit) || rumusanSubjek({ kod: subj, nama: sub.nama, list: skop });
      const rumus = h('div', { class: 'rumusan', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Rumusan (boleh diedit)' }, ayat.map((a) => h('p', {}, a)));
      rumus.addEventListener('input', () => edit.set(kunciEdit, [...rumus.querySelectorAll('p')].map((p) => p.textContent)));
      const sekolah = data.sekolah || {};
      const kelasStat = kelas.filter(([id]) => !kls || id === kls).map(([id, nama]) => ({ nama, ...statSubjek(list.filter((m) => m.kelas_id === id), subj) })).filter((x) => x.calon);
      kotak.replaceChildren(tab,
        h('div', { class: 'toolbar tidak-cetak' },
          h('label', { class: 'medan-kecil' }, 'Subjek', h('select', { onchange: (e) => { subj = e.target.value; rerender(); } }, ada.map((s) => h('option', { value: s.kod, selected: s.kod === subj }, `${s.kod} - ${s.nama}`)))),
          pilKelas(true),
          h('button', { class: 'garis', type: 'button', onclick: () => { edit.delete(kunciEdit); rerender(); } }, 'Jana semula rumusan'),
          h('button', { type: 'button', onclick: () => window.print() }, 'Cetak laporan')),
        h('article', { class: 'laporan' },
          h('header', { class: 'slip-kepala' }, h('div', {}, h('div', { class: 'slip-sekolah' }, sekolah.nama_sekolah || 'Nama sekolah belum diisi'),
            h('div', { class: 'slip-tajuk' }, `LAPORAN DIALOG PRESTASI: ${(sub.nama || subj).toUpperCase()}`), h('div', { class: 'kecil' }, `${data.exam.nama} ${data.exam.tahun}${data.exam.tarikh ? ` · ${tarikhMY(data.exam.tarikh)}` : ''}${kls ? ` · ${kelas.find(([id]) => id === kls)?.[1]}` : ''}`))),
          h('div', { class: 'kpi-grid' }, kpi('Calon', String(st.calon)), kpi('Purata', nom(st.purata)), kpi('% lulus', pct(st.pLulus)), kpi('GPMP', nom(st.gpmp))),
          h('h2', {}, 'Taburan gred'), urut.map((g) => h('div', { class: 'baris-bar' }, h('span', { class: 'label-bar' }, g), bar(st.gred[g] || 0, maks, String(st.gred[g] || 0)))),
          h('h2', {}, 'Perbandingan kelas'), jadual([{ label: 'Kelas', render: (k) => k.nama }, { label: 'Calon', render: (k) => String(k.calon) }, { label: 'Purata', render: (k) => nom(k.purata) }, { label: '% Lulus', render: (k) => pct(k.pLulus) }, { label: 'GPMP', render: (k) => nom(k.gpmp) }], kelasStat),
          h('h2', {}, 'Rumusan'), rumus,
          h('div', { class: 'slip-tt' }, h('div', {}, h('div', { class: 'garis-tt' }), h('div', { class: 'kecil' }, 'Disediakan oleh')), h('div', {}, h('div', { class: 'garis-tt' }), h('div', { class: 'kecil' }, `Disahkan oleh${sekolah.nama_pengetua ? `: ${sekolah.nama_pengetua}` : ''}`)))));
    },
  });
}
