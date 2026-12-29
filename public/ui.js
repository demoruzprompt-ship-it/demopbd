// Komponen UI asas (DBD seksyen 6). Semua teks masuk melalui textContent/createTextNode, tiada innerHTML.
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v; // CSSOM dibenarkan CSP; atribut style tidak
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) {
    if (c == null || c === false) continue;
    e.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return e;
}

const NS = 'http://www.w3.org/2000/svg';
const PATHS = {
  sekolah: 'M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6',
  subjek: 'M4 19V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2M8 7h7',
  murid: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  panitia: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6',
  lanjutan: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  dashboard: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z',
  peperiksaan: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M9 13l2 2 4-4',
  import: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  urusMurid: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M19 8v6M16 11h6',
  sejarah: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
  tahun: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  tetapan: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  pengguna: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  setup: 'M14 6a4 4 0 0 0 5 5l-9 9-4-4 9-9z',
  keluar: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  lipat: 'M15 6l-6 6 6 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  tutup: 'M6 6l12 12M18 6L6 18',
};
export function ikon(nama) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ikon');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', PATHS[nama] || '');
  s.append(p);
  return s;
}

export function toast(teks, jenis = '') {
  const el = h('div', { class: `toast ${jenis}`, role: jenis === 'bad' ? 'alert' : 'status' }, teks);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), jenis === 'bad' ? 7000 : 3500);
}

/** Modal pengesahan. Pulang Promise<boolean>. */
export function confirmModal({ title, body, confirmText = 'Teruskan', danger = false }) {
  return new Promise((resolve) => {
    const root = document.getElementById('modal-root');
    const tutup = (v) => {
      document.removeEventListener('keydown', onKey);
      latar.remove();
      resolve(v);
    };
    const onKey = (e) => e.key === 'Escape' && tutup(false);
    const ya = h('button', { class: danger ? 'bahaya' : '', type: 'button', onclick: () => tutup(true) }, confirmText);
    const latar = h(
      'div',
      { class: 'latar', onclick: (e) => e.target === latar && tutup(false) },
      h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h2', {}, title), h('p', {}, body), h('div', { class: 'baris' }, h('button', { class: 'garis', type: 'button', onclick: () => tutup(false) }, 'Batal'), ya)),
    );
    document.addEventListener('keydown', onKey);
    root.append(latar);
    ya.focus();
  });
}

export const badge = (teks, kelas = '') => h('span', { class: `badge ${kelas || String(teks).toLowerCase()}` }, teks);
export const kosong = (teks) => h('div', { class: 'kosong' }, teks);

/** Jadual dalam bekas boleh skrol (halaman tak skrol mendatar). */
export function jadual(lajur, baris, { kosongTeks = 'Tiada rekod' } = {}) {
  if (!baris.length) return kosong(kosongTeks);
  return h(
    'div',
    { class: 'skrol' },
    h(
      'table',
      {},
      h('thead', {}, h('tr', {}, lajur.map((l) => h('th', { scope: 'col' }, l.label)))),
      h('tbody', {}, baris.map((b) => h('tr', {}, lajur.map((l) => h('td', { class: l.kelas || '' }, l.render(b)))))),
    ),
  );
}

/** Modal input teks. Pulang Promise<string|null>. validate(v) pulang mesej ralat atau ''. */
export function promptModal({ title, label, value = '', confirmText = 'Simpan', validate = () => '' }) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'text', value, maxlength: '30' });
    const ralat = h('div', { class: 'ralat-medan', hidden: true, role: 'alert' });
    const tutup = (v) => { document.removeEventListener('keydown', onKey); latar.remove(); resolve(v); };
    const onKey = (e) => e.key === 'Escape' && tutup(null);
    const hantar = () => {
      const m = validate(input.value);
      if (m) { ralat.textContent = m; ralat.hidden = false; return; }
      tutup(input.value);
    };
    input.addEventListener('keydown', (e) => e.key === 'Enter' && hantar());
    const latar = h('div', { class: 'latar', onclick: (e) => e.target === latar && tutup(null) },
      h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('h2', {}, title), h('label', { class: 'medan' }, label, input), ralat,
        h('div', { class: 'baris' }, h('button', { class: 'garis', type: 'button', onclick: () => tutup(null) }, 'Batal'), h('button', { type: 'button', onclick: hantar }, confirmText))));
    document.addEventListener('keydown', onKey);
    document.getElementById('modal-root').append(latar);
    input.focus();
  });
}

/**
 * Editor jadual untuk senarai rekod. rows = tatasusunan objek yang diubah terus (draf).
 * columns: {key,label,type:'text'|'number'|'ro'|'select'|'cek'|'tingkatan'|'area', options:[[v,l]], baru:true (hanya boleh diedit pada baris baharu)}
 */
export function gridEditor(columns, rows, { onRemove, canRemove = () => true, kosongTeks = 'Tiada baris', lock = () => false } = {}) {
  const wrap = h('div', { class: 'skrol' });
  const render = () => {
    if (!rows.length) { wrap.replaceChildren(kosong(kosongTeks)); return; }
    const cell = (r, c) => {
      const mati = lock(r) || c.type === 'ro' || (c.baru && !r._baru);
      if (c.type === 'ro') return h('span', {}, r[c.key]);
      if (c.type === 'cek') return h('input', { type: 'checkbox', class: 'cek', checked: r[c.key] !== false, disabled: mati, 'aria-label': c.label, onchange: (e) => { r[c.key] = e.target.checked; } });
      if (c.type === 'tingkatan') {
        return h('div', { class: 'baris tingkatan' }, [1, 2, 3, 4, 5].map((t) => h('label', { class: 'kecil-cek' }, h('input', { type: 'checkbox', class: 'cek', checked: (r[c.key] || []).includes(t), disabled: mati, onchange: (e) => { const s = new Set(r[c.key] || []); e.target.checked ? s.add(t) : s.delete(t); r[c.key] = [...s].sort(); } }), `T${t}`)));
      }
      if (c.type === 'select') {
        const sel = h('select', { disabled: mati, 'aria-label': c.label, onchange: (e) => { r[c.key] = c.numeric ? Number(e.target.value) : e.target.value; } }, c.options.map(([v, l]) => h('option', { value: v, selected: String(r[c.key]) === String(v) }, l)));
        return sel;
      }
      const tag = c.type === 'area' ? 'textarea' : 'input';
      const el = h(tag, { type: c.type === 'number' ? 'number' : 'text', 'aria-label': c.label, disabled: mati, maxlength: c.max, rows: c.type === 'area' ? '2' : null, onchange: null });
      el.value = r[c.key] ?? '';
      el.addEventListener('input', () => { r[c.key] = c.type === 'number' && el.value !== '' ? Number(el.value) : el.value; });
      return el;
    };
    wrap.replaceChildren(h('table', { class: 'edit' },
      h('thead', {}, h('tr', {}, columns.map((c) => h('th', { scope: 'col' }, c.label)), onRemove ? h('th', {}, '') : null)),
      h('tbody', {}, rows.map((r, i) => h('tr', {}, columns.map((c) => h('td', {}, cell(r, c))),
        onRemove ? h('td', { class: 'tindakan' }, canRemove(r) && !lock(r) ? h('button', { class: 'garis kecil', type: 'button', onclick: () => { onRemove(r, i); render(); } }, 'Buang') : null) : null)))));
  };
  render();
  wrap.refresh = render;
  return wrap;
}
