import { h, kosong } from '../ui.js';
import { api } from '../api.js';
import { ambilModel, kpi, nom } from './analisis-asas.js';
import { ringkas, statSubjek, taburan } from '/shared/analisis.js';
import { garis, lajur, legenda, radar, tindan, urutGred, warnaGred, warnaSel, warnaSiri, teksAtas } from './carta.js';

// S-15 Trend Tahunan (perbandingan beberapa tahun bagi jenis peperiksaan yang sama)
const adaA = (g) => /^A/.test(g);
const peratus = (v) => (v == null ? '-' : `${v.toFixed(1)}%`);
export const METRIK = {
  purata: { label: 'Purata markah', baik: 'tinggi', fmt: (v) => nom(v), semua: (l) => ringkas(l).purata, subjek: (l, k) => statSubjek(l, k).purata, maks: () => 100 },
  gp: { label: 'GP (lagi rendah lagi baik)', baik: 'rendah', fmt: (v) => nom(v), semua: (l) => ringkas(l).gp, subjek: (l, k) => statSubjek(l, k).gpmp, maks: (n) => Math.ceil(n) || 1 },
  pLulus: { label: '% Lulus', baik: 'tinggi', fmt: peratus, semua: (l) => { const v = ringkas(l).pLulus; return v == null ? null : v * 100; }, subjek: (l, k) => { const v = statSubjek(l, k).pLulus; return v == null ? null : v * 100; }, maks: () => 100 },
  pA: { label: '% mendapat A', baik: 'tinggi', fmt: peratus, semua: (l) => { const v = ringkas(l).pA; return v == null ? null : v * 100; }, subjek: (l, k) => { const st = statSubjek(l, k); return st.calon ? (Object.entries(st.gred).filter(([g]) => adaA(g)).reduce((a, [, n]) => a + n, 0) / st.calon) * 100 : null; }, maks: () => 100 },
  pLS: { label: '% Layak Sijil (LS)', baik: 'tinggi', fmt: peratus, semua: (l) => { const r = ringkas(l); return r.adaLS ? (r.ls / (r.ls + r.tls)) * 100 : null; }, subjek: () => null, maks: () => 100 },
  bil: { label: 'Bilangan murid', baik: 'tinggi', fmt: (v) => String(Math.round(v)), semua: (l) => l.length, subjek: (l, k) => statSubjek(l, k).calon, maks: (n) => n },
};
const PECAH = [['tiada', 'Keseluruhan (satu garisan)'], ['tingkatan', 'Tingkatan'], ['kelas', 'Kelas'], ['jantina', 'Jantina'], ['subjek', 'Subjek']];

const S = { jenis: '', tahun: new Set(), ting: '', kelas: '', subj: '', jantina: '', metrik: 'purata', pecah: 'tiada' };
let exams = null;
let muat = null; // { kunci, model: Map(tahun -> {exam, list, data}) }

export function trendView(root) {
  const kotak = h('div');
  root.append(h('h1', {}, 'Trend Tahunan'), kotak);
  mula(kotak);
}

async function mula(kotak) {
  kotak.replaceChildren(h('div', { class: 'kad' }, kosong('Memuatkan...')));
  try { exams = (await api('/api/exams')).exams; } catch (e) { kotak.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message), h('button', { type: 'button', onclick: () => mula(kotak) }, 'Cuba Lagi'))); return; }
  if (!exams.length) { kotak.replaceChildren(h('div', { class: 'kad' }, kosong('Belum ada peperiksaan. Admin boleh import tahun lalu di menu Urus > Import Tahun Lalu.'))); return; }
  await papar(kotak);
}

const kunciJenis = (n) => n.trim().toLowerCase();
function jenisSenarai() {
  const peta = new Map();
  exams.forEach((e) => { const k = kunciJenis(e.nama); if (!peta.has(k)) peta.set(k, { nama: e.nama, tahun: new Set() }); peta.get(k).tahun.add(e.tahun); });
  return [...peta.entries()].map(([k, v]) => ({ kunci: k, nama: v.nama, tahun: [...v.tahun].sort() })).sort((a, b) => b.tahun.length - a.tahun.length || a.nama.localeCompare(b.nama, 'ms'));
}
const examTahun = (jenis, tahun) => exams.filter((e) => kunciJenis(e.nama) === jenis && e.tahun === tahun).sort((a, b) => String(b.tarikh).localeCompare(String(a.tarikh)) || b.exam_id.localeCompare(a.exam_id))[0];

async function papar(kotak) {
  const js = jenisSenarai();
  if (!js.some((x) => x.kunci === S.jenis)) { S.jenis = js[0].kunci; S.tahun = new Set(js[0].tahun.slice(-5)); }
  const jenis = js.find((x) => x.kunci === S.jenis);
  S.tahun = new Set([...S.tahun].filter((t) => jenis.tahun.includes(t)));
  if (!S.tahun.size) S.tahun = new Set(jenis.tahun.slice(-5));
  const tahunPilih = [...S.tahun].sort();
  const warnaTahun = new Map(jenis.tahun.map((t, i) => [t, warnaSiri(i)]));

  // muat data setiap tahun terpilih (cache ikut versi dalam analisis-asas)
  const perlu = tahunPilih.map((t) => examTahun(S.jenis, t)).filter(Boolean);
  const kunci = `${S.jenis}|${perlu.map((e) => e.exam_id).join(',')}`;
  if (!muat || muat.kunci !== kunci) {
    kotak.replaceChildren(h('div', { class: 'kad' }, kosong('Memuatkan data tahun terpilih...')));
    try {
      const hasil = await Promise.all(perlu.map(async (e) => ({ e, m: await ambilModel(e.exam_id) })));
      muat = { kunci, model: new Map(hasil.map(({ e, m }) => [e.tahun, { exam: e, list: m.semua, data: m.data }])) };
    } catch (e) { kotak.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message), h('button', { type: 'button', onclick: () => { muat = null; papar(kotak); } }, 'Cuba Lagi'))); return; }
  }
  const ulang = () => papar(kotak);
  const model = muat.model;
  const semuaList = [...model.values()].flatMap((x) => x.list);
  const tingkatanAda = [...new Set(semuaList.map((m) => m.tingkatan))].sort();
  const kelasAda = [...new Set(semuaList.filter((m) => !S.ting || String(m.tingkatan) === S.ting).map((m) => m.kelas))].sort((a, b) => String(a).localeCompare(String(b), 'ms'));
  if (S.ting && !tingkatanAda.map(String).includes(S.ting)) S.ting = '';
  if (S.kelas && !kelasAda.includes(S.kelas)) S.kelas = '';
  const subjekMap = new Map();
  [...model.values()].forEach((x) => x.data.subjek.forEach((s) => subjekMap.set(s.kod, s.nama || s.kod)));
  if (S.subj && !subjekMap.has(S.subj)) S.subj = '';

  const tapis = (list) => list.filter((m) => (!S.ting || String(m.tingkatan) === S.ting) && (!S.kelas || m.kelas === S.kelas) && (!S.jantina || m.jantina === S.jantina));
  const data = tahunPilih.filter((t) => model.has(t)).map((t) => ({ tahun: t, list: tapis(model.get(t).list), exam: model.get(t).exam }));
  const M = METRIK[S.metrik];
  const nilai = (list, kod = S.subj) => (!list.length ? null : kod ? M.subjek(list, kod) : M.semua(list));

  const pil = (label, nilaiSel, opsyen, onchange) => h('label', { class: 'medan-kecil' }, label, h('select', { onchange: (e) => onchange(e.target.value) }, opsyen.map(([v, t]) => h('option', { value: v, selected: String(v) === String(nilaiSel) }, t))));
  const penapis = h('div', { class: 'kad tidak-cetak' },
    h('div', { class: 'toolbar' },
      pil('Jenis peperiksaan', S.jenis, js.map((x) => [x.kunci, `${x.nama} (${x.tahun.length} tahun)`]), (v) => { S.jenis = v; S.tahun = new Set(); S.kelas = ''; muat = null; ulang(); }),
      pil('Tingkatan', S.ting, [['', 'Semua tingkatan'], ...tingkatanAda.map((t) => [String(t), `Tingkatan ${t}`])], (v) => { S.ting = v; ulang(); }),
      pil('Kelas', S.kelas, [['', 'Semua kelas'], ...kelasAda.map((k) => [k, k])], (v) => { S.kelas = v; ulang(); }),
      pil('Subjek', S.subj, [['', 'Semua subjek'], ...[...subjekMap].map(([k, n]) => [k, `${k} - ${n}`])], (v) => { S.subj = v; if (v && S.pecah === 'subjek') S.pecah = 'tiada'; ulang(); }),
      pil('Jantina', S.jantina, [['', 'Semua'], ['L', 'Lelaki'], ['P', 'Perempuan']], (v) => { S.jantina = v; ulang(); })),
    h('div', { class: 'toolbar' },
      pil('Ukuran', S.metrik, Object.entries(METRIK).map(([k, v]) => [k, v.label]), (v) => { S.metrik = v; ulang(); }),
      pil('Pecahkan garisan mengikut', S.pecah, PECAH.filter(([k]) => !(k === 'subjek' && S.subj)), (v) => { S.pecah = v; ulang(); }),
      h('button', { class: 'garis', type: 'button', onclick: () => window.print() }, 'Cetak')),
    h('div', { class: 'tahun-pilih', role: 'group', 'aria-label': 'Pilih tahun' },
      h('span', { class: 'kecil' }, 'Tahun:'),
      jenis.tahun.map((t) => {
        const on = S.tahun.has(t);
        const cb = h('input', { type: 'checkbox', class: 'cek', checked: on, 'aria-label': `Tahun ${t}` });
        cb.addEventListener('change', () => { if (cb.checked) S.tahun.add(t); else if (S.tahun.size > 1) S.tahun.delete(t); ulang(); });
        return h('label', { class: `chip-tahun${on ? ' on' : ''}`, style: `border-color:${warnaTahun.get(t)};${on ? `background:${warnaTahun.get(t)};color:${teksAtas(warnaTahun.get(t))}` : ''}` }, cb, t);
      })));

  if (!data.length || data.every((d) => !d.list.length)) { kotak.replaceChildren(penapis, h('div', { class: 'kad' }, kosong('Tiada murid sepadan dengan penapis ini.'))); return; }

  const labelT = data.map((d) => d.tahun);
  // --- siri garisan ---
  let siri;
  if (S.pecah === 'tiada') {
    siri = [{ nama: 'Keseluruhan', warna: '#0A2A54', nilai: data.map((d) => nilai(d.list)), warnaTitik: data.map((d) => warnaTahun.get(d.tahun)) }];
  } else {
    const kunciKumpulan = { tingkatan: (m) => `Tingkatan ${m.tingkatan}`, kelas: (m) => m.kelas, jantina: (m) => (m.jantina === 'L' ? 'Lelaki' : m.jantina === 'P' ? 'Perempuan' : 'Lain') }[S.pecah];
    const nama = S.pecah === 'subjek' ? [...subjekMap.keys()] : [...new Set(data.flatMap((d) => d.list.map(kunciKumpulan)))].sort((a, b) => String(a).localeCompare(String(b), 'ms'));
    siri = nama.map((n, i) => ({
      nama: S.pecah === 'subjek' ? `${n}` : n, warna: warnaSiri(i),
      nilai: data.map((d) => (S.pecah === 'subjek' ? nilai(d.list, n) : nilai(d.list.filter((m) => kunciKumpulan(m) === n)))),
    })).filter((x) => x.nilai.some((v) => v != null));
  }
  const tajukSub = S.subj ? ` · ${S.subj}` : '';
  const sempit = [S.ting && `Tingkatan ${S.ting}`, S.kelas, S.jantina && (S.jantina === 'L' ? 'Lelaki' : 'Perempuan')].filter(Boolean).join(' · ');

  // --- KPI ---
  const akhir = data[data.length - 1]; const sebelum = data.length > 1 ? data[data.length - 2] : null;
  const vA = nilai(akhir.list); const vB = sebelum ? nilai(sebelum.list) : null;
  const delta = vA != null && vB != null ? vA - vB : null;
  const baikNaik = delta != null && (M.baik === 'tinggi' ? delta > 0 : delta < 0);
  const rA = ringkas(akhir.list);
  const kpiGrid = h('div', { class: 'kpi-grid' },
    kpi(`Murid ${akhir.tahun}`, String(akhir.list.length), `${data.length} tahun dibandingkan`),
    kpi(`${M.label} ${akhir.tahun}`, vA == null ? '-' : M.fmt(vA), tajukSub.slice(3) || 'semua subjek'),
    kpi(`Perubahan vs ${sebelum ? sebelum.tahun : '-'}`, delta == null ? '-' : `${delta > 0 ? '+' : delta < 0 ? '-' : ''}${S.metrik === 'bil' ? Math.abs(Math.round(delta)) : Math.abs(delta).toFixed(2)}${['pLulus', 'pA', 'pLS'].includes(S.metrik) ? '%' : ''}`, delta == null ? '' : baikNaik ? 'lebih baik' : delta === 0 ? 'tiada perubahan' : 'kurang baik'),
    kpi(`GP ${akhir.tahun}`, nom(rA.gp), 'lagi rendah lagi baik'),
    ...(rA.adaLS ? [kpi(`LS / TLS ${akhir.tahun}`, `${rA.ls} / ${rA.tls}`)] : []));

  // --- tindan gred ---
  const adaG = new Set(); const tindanData = data.map((d) => { const t = taburan(d.list, S.subj || null); Object.keys(t).forEach((g) => adaG.add(g)); return { label: d.tahun, nilai: t, jumlah: Object.values(t).reduce((a, b) => a + b, 0) }; });
  const gredUrut = urutGred(adaG);

  // --- heatmap subjek x tahun ---
  const kodSubj = S.subj ? [S.subj] : [...subjekMap.keys()];
  const sel = kodSubj.map((k) => ({ k, v: data.map((d) => (d.list.some((m) => m.gred[k]) ? M.subjek(d.list.filter((m) => m.gred[k]), k) : null)) }));
  const semuaSel = sel.flatMap((x) => x.v).filter((v) => v != null);
  const lo = Math.min(...semuaSel); const hi = Math.max(...semuaSel);
  const anak = (a, b) => { if (a == null || b == null) return null; const d = a - b; if (Math.abs(d) < 0.005) return h('span', { class: 'kecil' }, '='); const baik = M.baik === 'tinggi' ? d > 0 : d < 0; return h('span', { class: baik ? 'naik' : 'turun' }, `${d > 0 ? '▲' : '▼'}${Math.abs(d).toFixed(S.metrik === 'bil' ? 0 : 1)}`); };
  const heat = S.metrik === 'pLS' ? h('p', { class: 'muted' }, 'Ukuran % LS hanya untuk keseluruhan, bukan setiap subjek.') : h('div', { class: 'skrol' }, h('table', { class: 'heat' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Subjek'), data.map((d) => h('th', { scope: 'col', style: `background:${warnaTahun.get(d.tahun)};color:${teksAtas(warnaTahun.get(d.tahun))}` }, d.tahun)))),
    h('tbody', {}, sel.map(({ k, v }) => h('tr', {}, h('th', { scope: 'row' }, `${k}`), v.map((x, i) => h('td', { style: warnaSel(x, lo, hi, M.baik) }, x == null ? '-' : M.fmt(x), ' ', i > 0 ? anak(x, v[i - 1]) : null)))))));

  // --- radar ---
  const adaRadar = !S.subj && kodSubj.length >= 3 && S.metrik !== 'pLS';
  const maksRadar = M.maks(Math.max(...semuaSel, 0));
  const minRadar = S.metrik === 'gp' || S.metrik === 'bil' ? 0 : Math.max(0, Math.floor((Math.min(...semuaSel, maksRadar) - 5) / 10) * 10);
  const radarEl = adaRadar ? radar({ paksi: kodSubj, siri: data.map((d, i) => ({ nama: d.tahun, warna: warnaTahun.get(d.tahun), nilai: sel.map((x) => x.v[i]) })), maks: maksRadar, min: minRadar, fmt: M.fmt }) : null;

  // --- jadual terperinci ---
  const lajurGred = gredUrut;
  const baris = data.map((d) => {
    const r = ringkas(d.list); const t = taburan(d.list, S.subj || null);
    const st = S.subj ? statSubjek(d.list, S.subj) : null;
    return { d, r, t, st, L: d.list.filter((m) => m.jantina === 'L').length, P: d.list.filter((m) => m.jantina === 'P').length };
  });
  const sel2 = (teks, gaya = '') => h('td', { class: 'pusat', style: gaya }, teks);
  const jadualT = h('div', { class: 'skrol' }, h('table', { class: 'trend-jadual' },
    h('thead', {}, h('tr', {},
      ['Tahun', 'Murid', 'L', 'P', ...(S.subj ? ['Calon', 'Purata', 'Tertinggi', 'Terendah', '% Lulus', 'GPMP'] : ['Purata', 'GP', '% Lulus', '% A', 'LS / TLS'])].map((x) => h('th', { scope: 'col' }, x)),
      lajurGred.map((g) => h('th', { scope: 'col', style: `background:${warnaGred(g)};color:${teksAtas(warnaGred(g))}` }, g)))),
    h('tbody', {}, baris.map(({ d, r, t, st, L, P }) => h('tr', {},
      h('th', { scope: 'row', style: `background:${warnaTahun.get(d.tahun)};color:${teksAtas(warnaTahun.get(d.tahun))}` }, d.tahun),
      sel2(String(d.list.length)), sel2(String(L)), sel2(String(P)),
      ...(S.subj ? [sel2(String(st.calon)), sel2(nom(st.purata)), sel2(st.tertinggi ?? '-'), sel2(st.terendah ?? '-'), sel2(st.pLulus == null ? '-' : peratus(st.pLulus * 100)), sel2(nom(st.gpmp))]
        : [sel2(nom(r.purata)), sel2(nom(r.gp)), sel2(r.pLulus == null ? '-' : peratus(r.pLulus * 100)), sel2(r.pA == null ? '-' : peratus(r.pA * 100)), sel2(r.adaLS ? `${r.ls} / ${r.tls}` : '-')]),
      lajurGred.map((g) => { const n = t[g] || 0; const tot = Object.values(t).reduce((a, b) => a + b, 0) || 1; const w = warnaGred(g); return h('td', { class: 'pusat', style: n ? `background:${w}33;border-bottom:3px solid ${w}` : '' }, n ? h('span', {}, h('b', {}, n), h('span', { class: 'kecil' }, ` (${((n / tot) * 100).toFixed(0)}%)`)) : '-'); }))))));

  kotak.replaceChildren(...[
    penapis,
    h('p', { class: 'muted' }, `${jenis.nama}${tajukSub}${sempit ? ` · ${sempit}` : ''} · ${labelT.join(', ')}`),
    kpiGrid,
    h('div', { class: 'kad' }, h('h2', {}, `Trend ${M.label.toLowerCase()}`), garis({ kategori: labelT, siri, fmt: M.fmt, tajukY: M.label }), S.pecah === 'tiada' ? legenda(data.map((d) => ({ nama: d.tahun, warna: warnaTahun.get(d.tahun) }))) : legenda(siri.map((x) => ({ nama: x.nama, warna: x.warna })))),
    h('div', { class: 'kad' }, h('h2', {}, `Perbandingan tahun: ${M.label.toLowerCase()}`), lajur({ data: data.map((d) => ({ label: d.tahun, nilai: nilai(d.list), warna: warnaTahun.get(d.tahun) })), fmt: M.fmt, mulaiSifar: S.metrik !== 'gp' })),
    h('div', { class: 'kad' }, h('h2', {}, 'Taburan gred mengikut tahun'), tindan({ data: tindanData, gred: gredUrut }), legenda(gredUrut.map((g) => ({ nama: g, warna: warnaGred(g) })))),
    S.subj && S.metrik === 'pLS' ? null : h('div', { class: 'kad' }, h('h2', {}, S.subj ? 'Subjek mengikut tahun' : 'Subjek x tahun (warna: merah lemah, hijau baik)'), heat,
      radarEl ? h('div', { class: 'radar-kotak' }, h('h3', {}, 'Profil subjek'), radarEl, legenda(data.map((d) => ({ nama: d.tahun, warna: warnaTahun.get(d.tahun) })))) : null),
    h('div', { class: 'kad' }, h('h2', {}, 'Jadual terperinci'), jadualT),
    h('p', { class: 'muted' }, 'Hanya peperiksaan dengan nama yang sama dibandingkan. Skala gred setiap tahun mengikut peperiksaan itu sendiri.')].filter(Boolean));
}
