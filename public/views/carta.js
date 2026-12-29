// Carta SVG tanpa pustaka luar. Semua teks melalui setAttribute/textContent (tiada innerHTML, selamat CSP).
import { h } from '../ui.js';

const NS = 'http://www.w3.org/2000/svg';
export function s(tag, attr = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attr)) if (v != null && v !== false) e.setAttribute(k, String(v));
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}

/** Warna tetap bagi setiap gred supaya mudah dibezakan di semua skrin. */
export const WARNA_GRED = {
  'A+': '#166B3A', A: '#22A45D', 'A-': '#7CC08F', 'B+': '#1D4ED8', B: '#3B7BE8', 'C+': '#D99A0B', C: '#F4BC3A', D: '#F08030', E: '#9650DC', F: '#DC3C3C', G: '#B91C1C', TH: '#64748B',
};
export const ATURAN_GRED = ['A+', 'A', 'A-', 'B+', 'B', 'C+', 'C', 'D', 'E', 'F', 'G', 'TH'];
export const warnaGred = (g) => WARNA_GRED[g] || '#94A3B8';
/** Warna teks (hitam/putih) yang terang di atas warna latar. */
export function teksAtas(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? '#0F172A' : '#FFFFFF';
}
export const urutGred = (ada) => ATURAN_GRED.filter((g) => ada.has(g));

/** Palet siri (tahun/kelas/subjek): sengaja berbeza jauh antara satu sama lain. */
export const PALET = ['#2563EB', '#F97316', '#16A34A', '#DC2626', '#9333EA', '#0891B2', '#CA8A04', '#DB2777', '#4D7C0F', '#0F766E', '#7C3AED', '#B45309'];
export const warnaSiri = (i) => PALET[i % PALET.length];

export function legenda(items) {
  return h('div', { class: 'legenda' }, items.map((x) => h('span', { class: 'legenda-item' }, h('i', { style: `background:${x.warna}` }), x.nama)));
}

const bulat = (n, d = 2) => (Number.isFinite(n) ? Number(n.toFixed(d)) : 0);
function skalaY(nilai, ruang = 0.12) {
  const ada = nilai.filter((v) => v != null && Number.isFinite(v));
  if (!ada.length) return { min: 0, max: 1, langkah: 0.2 };
  let lo = Math.min(...ada); let hi = Math.max(...ada);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * ruang;
  lo -= pad; hi += pad;
  const kasar = (hi - lo) / 5;
  const mag = 10 ** Math.floor(Math.log10(kasar));
  const langkah = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= kasar) || mag;
  return { min: Math.floor(lo / langkah) * langkah, max: Math.ceil(hi / langkah) * langkah, langkah };
}

/**
 * Carta garisan. kategori: label paksi-x. siri: [{nama, warna, nilai:[number|null]}]. fmt: (n)=>teks
 */
export function garis({ kategori, siri, fmt = (n) => String(bulat(n)), tajukY = '', W = 720 }) {
  const H = 320; const m = { a: 16, k: 24, b: 40, kr: 56 };
  const semua = siri.flatMap((x) => x.nilai);
  const y = skalaY(semua);
  const px = (i) => m.kr + (kategori.length === 1 ? (W - m.kr - m.k) / 2 : (i * (W - m.kr - m.k)) / (kategori.length - 1));
  const py = (v) => m.a + (1 - (v - y.min) / (y.max - y.min || 1)) * (H - m.a - m.b);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'carta', role: 'img', 'aria-label': tajukY ? `Carta garisan ${tajukY}` : 'Carta garisan' });
  for (let v = y.min; v <= y.max + 1e-9; v += y.langkah) {
    svg.append(s('line', { x1: m.kr, x2: W - m.k, y1: py(v), y2: py(v), stroke: '#E2E8F0' }), s('text', { x: m.kr - 8, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#475569' }, fmt(v)));
  }
  kategori.forEach((k, i) => svg.append(s('text', { x: kategori.length > 1 && i === kategori.length - 1 ? W - 4 : px(i), y: H - 14, 'text-anchor': kategori.length > 1 && i === kategori.length - 1 ? 'end' : 'middle', 'font-size': 13, 'font-weight': 700, fill: '#0F172A' }, k)));
  siri.forEach((x) => {
    const titik = x.nilai.map((v, i) => (v == null ? null : [px(i), py(v), v, i])).filter(Boolean);
    if (titik.length > 1) svg.append(s('polyline', { points: titik.map((t) => `${bulat(t[0])},${bulat(t[1])}`).join(' '), fill: 'none', stroke: x.warna, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    titik.forEach((t) => {
      const wt = x.warnaTitik?.[t[3]] || x.warna;
      svg.append(s('circle', { cx: bulat(t[0]), cy: bulat(t[1]), r: x.warnaTitik ? 8 : 5, fill: x.warnaTitik ? wt : '#fff', stroke: x.warnaTitik ? '#fff' : wt, 'stroke-width': x.warnaTitik ? 2 : 3 }, s('title', {}, `${x.nama}, ${kategori[t[3]]}: ${fmt(t[2])}`)));
      if (siri.length <= 3) svg.append(s('text', { x: bulat(t[0]), y: bulat(t[1]) - 11, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: x.warna }, fmt(t[2])));
    });
  });
  return svg;
}

/** Carta bar bertindan 100% (taburan gred setiap tahun). data: [{label, nilai:{gred:bil}, jumlah}] */
export function tindan({ data, gred }) {
  const W = 720; const H = 340; const m = { a: 12, k: 16, b: 44, kr: 44 };
  const lebar = (W - m.kr - m.k) / data.length;
  const bw = Math.min(90, lebar * 0.62);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'carta', role: 'img', 'aria-label': 'Taburan gred mengikut tahun' });
  [0, 25, 50, 75, 100].forEach((p) => {
    const yy = m.a + (1 - p / 100) * (H - m.a - m.b);
    svg.append(s('line', { x1: m.kr, x2: W - m.k, y1: yy, y2: yy, stroke: '#E2E8F0' }), s('text', { x: m.kr - 6, y: yy + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#475569' }, `${p}%`));
  });
  data.forEach((d, i) => {
    const x = m.kr + i * lebar + (lebar - bw) / 2;
    let acc = 0;
    gred.forEach((g) => {
      const n = d.nilai[g] || 0;
      if (!n || !d.jumlah) return;
      const p = (n / d.jumlah) * 100;
      const y0 = m.a + (1 - (acc + p) / 100) * (H - m.a - m.b);
      const tinggi = (p / 100) * (H - m.a - m.b);
      const w = warnaGred(g);
      svg.append(s('rect', { x: bulat(x), y: bulat(y0), width: bulat(bw), height: bulat(tinggi), fill: w, stroke: '#fff', 'stroke-width': 1 }, s('title', {}, `${d.label}, ${g}: ${n} (${p.toFixed(1)}%)`)));
      if (tinggi > 16) svg.append(s('text', { x: bulat(x + bw / 2), y: bulat(y0 + tinggi / 2 + 4), 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: teksAtas(w) }, `${p.toFixed(0)}%`));
      acc += p;
    });
    svg.append(s('text', { x: bulat(x + bw / 2), y: H - 22, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: '#0F172A' }, d.label), s('text', { x: bulat(x + bw / 2), y: H - 6, 'text-anchor': 'middle', 'font-size': 11, fill: '#475569' }, `n=${d.jumlah}`));
  });
  return svg;
}

/** Carta radar. paksi: [label]; siri: [{nama, warna, nilai:[number|null]}]; maks: nilai penuh. */
export function radar({ paksi, siri, maks = 100, min = 0, fmt = (n) => String(bulat(n, 1)) }) {
  const W = 460; const C = W / 2; const R = 160;
  const svg = s('svg', { viewBox: `0 0 ${W} ${W}`, class: 'carta carta-radar', role: 'img', 'aria-label': 'Carta radar profil subjek' });
  const n = paksi.length;
  const sudut = (i) => (Math.PI * 2 * i) / n - Math.PI / 2;
  [0.25, 0.5, 0.75, 1].forEach((f) => svg.append(s('polygon', { points: paksi.map((_, i) => `${bulat(C + Math.cos(sudut(i)) * R * f)},${bulat(C + Math.sin(sudut(i)) * R * f)}`).join(' '), fill: 'none', stroke: '#E2E8F0' }), s('text', { x: C + 3, y: bulat(C - R * f - 2), 'font-size': 10, fill: '#64748B' }, fmt(min + (maks - min) * f))));
  paksi.forEach((p, i) => {
    svg.append(s('line', { x1: C, y1: C, x2: bulat(C + Math.cos(sudut(i)) * R), y2: bulat(C + Math.sin(sudut(i)) * R), stroke: '#E2E8F0' }),
      s('text', { x: bulat(C + Math.cos(sudut(i)) * (R + 18)), y: bulat(C + Math.sin(sudut(i)) * (R + 18) + 4), 'text-anchor': Math.cos(sudut(i)) > 0.2 ? 'start' : Math.cos(sudut(i)) < -0.2 ? 'end' : 'middle', 'font-size': 12, 'font-weight': 600, fill: '#0F172A' }, p));
  });
  siri.forEach((x) => {
    const pts = x.nilai.map((v, i) => { const f = Math.max(0, Math.min(1, ((v ?? min) - min) / ((maks - min) || 1))); return [C + Math.cos(sudut(i)) * R * f, C + Math.sin(sudut(i)) * R * f, v]; });
    svg.append(s('polygon', { points: pts.map((p) => `${bulat(p[0])},${bulat(p[1])}`).join(' '), fill: x.warna, 'fill-opacity': 0.12, stroke: x.warna, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
    pts.forEach((p, i) => p[2] != null && svg.append(s('circle', { cx: bulat(p[0]), cy: bulat(p[1]), r: 3.5, fill: x.warna }, s('title', {}, `${x.nama}, ${paksi[i]}: ${fmt(p[2])}`))));
  });
  return svg;
}

/** Warna sel heatmap: skala merah ke kuning ke hijau mengikut kedudukan dalam julat. lebihBaik = 'tinggi' | 'rendah'. */
export function warnaSel(v, lo, hi, lebihBaik = 'tinggi') {
  if (v == null || !Number.isFinite(v)) return '';
  let t = hi === lo ? 0.5 : (v - lo) / (hi - lo);
  if (lebihBaik === 'rendah') t = 1 - t;
  return `background:hsl(${Math.round(t * 125)},72%,${t > 0.5 ? 76 : 74}%);color:#0F172A`;
}

/** Carta lajur: satu lajur setiap tahun, setiap tahun warna berbeza. data: [{label, nilai, warna}] */
export function lajur({ data, fmt = (n) => String(bulat(n)), mulaiSifar = true, W = 720 }) {
  const H = 300; const m = { a: 26, k: 16, b: 34, kr: 52 };
  const y = skalaY([...data.map((d) => d.nilai), ...(mulaiSifar ? [0] : [])], 0.1);
  if (mulaiSifar && data.every((d) => d.nilai == null || d.nilai >= 0)) y.min = 0;
  const lebar = (W - m.kr - m.k) / data.length;
  const bw = Math.min(96, lebar * 0.6);
  const py = (v) => m.a + (1 - (v - y.min) / (y.max - y.min || 1)) * (H - m.a - m.b);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'carta', role: 'img', 'aria-label': 'Perbandingan tahun' });
  for (let v = y.min; v <= y.max + 1e-9; v += y.langkah) svg.append(s('line', { x1: m.kr, x2: W - m.k, y1: py(v), y2: py(v), stroke: '#E2E8F0' }), s('text', { x: m.kr - 8, y: py(v) + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#475569' }, fmt(v)));
  data.forEach((d, i) => {
    const x = m.kr + i * lebar + (lebar - bw) / 2;
    svg.append(s('text', { x: bulat(x + bw / 2), y: H - 12, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: '#0F172A' }, d.label));
    if (d.nilai == null) return;
    const y0 = py(Math.max(d.nilai, y.min)); const yb = py(Math.max(0, y.min));
    svg.append(s('rect', { x: bulat(x), y: bulat(Math.min(y0, yb)), width: bulat(bw), height: bulat(Math.max(2, Math.abs(yb - y0))), rx: 6, fill: d.warna }, s('title', {}, `${d.label}: ${fmt(d.nilai)}`)),
      s('text', { x: bulat(x + bw / 2), y: bulat(Math.min(y0, yb) - 7), 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 800, fill: d.warna }, fmt(d.nilai)));
  });
  return svg;
}

/** Carta donat. data: [{label, nilai, warna}]; tengah: [teks kecil, teks besar]. Senarai nilai dipapar di sisi oleh pemanggil. */
export function donat({ data, tengah, label }) {
  const ada = data.filter((d) => d.nilai > 0);
  const jum = ada.reduce((a, d) => a + d.nilai, 0) || 1;
  const R = 72; const L = 2 * Math.PI * R;
  const svg = s('svg', { viewBox: '0 0 200 200', class: 'donat-svg', role: 'img', 'aria-label': `${label}: ${ada.map((d) => `${d.label} ${d.nilai}`).join(', ')}` });
  let acc = 0;
  const teks = [];
  ada.forEach((d) => {
    const f = d.nilai / jum;
    const celah = ada.length > 1 ? Math.min(2, f * L * 0.3) : 0;
    svg.append(s('circle', { cx: 100, cy: 100, r: R, fill: 'none', stroke: d.warna, 'stroke-width': 36, 'stroke-dasharray': `${f * L - celah} ${L - f * L + celah}`, 'stroke-dashoffset': -acc * L, transform: 'rotate(-90 100 100)' }, s('title', {}, `${d.label}: ${d.nilai} (${(f * 100).toFixed(1)}%)`)));
    if (f >= 0.06) { const a = (acc + f / 2) * 2 * Math.PI - Math.PI / 2; teks.push(s('text', { x: bulat(100 + Math.cos(a) * R), y: bulat(104 + Math.sin(a) * R), 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: teksAtas(d.warna) }, d.nilai)); }
    acc += f;
  });
  svg.append(...teks, s('text', { x: 100, y: 92, 'text-anchor': 'middle', 'font-size': 12, fill: '#475569' }, tengah[0]), s('text', { x: 100, y: 118, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 800, fill: '#06203F' }, tengah[1]));
  return svg;
}
