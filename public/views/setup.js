import { h } from '../ui.js';
import { api } from '../api.js';

// S-02
export function setupView(root, { me, onDone }) {
  const msg = h('div', { class: 'status', hidden: true });
  const laporan = h('div', { hidden: true });
  const set = (t, j) => {
    msg.textContent = t;
    msg.className = `status ${j}`;
    msg.hidden = !t;
  };
  const list = (tajuk, items) => (items.length ? [h('strong', {}, tajuk), h('ul', {}, items.map((t) => h('li', {}, t)))] : []);
  const btn = h('button', { type: 'button' }, me.setup_selesai ? 'Jalankan semula Setup' : 'Run Setup Sistem');
  if (me.setup_selesai) set('Setup sudah siap. Anda boleh jalankan semula dengan selamat jika perlu.', 'ok');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    set('Sedang setup, sila tunggu...', 'warn');
    try {
      const r = (await api('/api/setup', { method: 'POST' })).report;
      laporan.replaceChildren(
        ...list('Tab dicipta', r.tab_dibuat),
        ...list('Data asas ditambah', Object.entries(r.seed_ditambah).map(([k, n]) => `${k}: ${n} baris`)),
        ...list('Amaran', r.amaran),
      );
      laporan.hidden = false;
      set(r.setup_selesai ? 'Setup siap.' : 'Setup tak lengkap, lihat amaran.', r.setup_selesai ? 'ok' : 'warn');
      if (r.setup_selesai) laporan.append(h('div', { class: 'baris' }, h('button', { type: 'button', onclick: onDone }, 'Teruskan ke sistem')));
    } catch (e) {
      set(`${e.message}. ${e.data?.petunjuk || ''} ${e.data?.butiran ? `(${e.data.butiran})` : ''}`.trim(), 'bad');
    } finally {
      btn.disabled = false;
    }
  });
  root.replaceChildren(
    h('h1', {}, 'Setup Sistem'),
    h('div', { class: 'kad' }, h('p', {}, 'Cipta semua tab dan data asas dalam Google Sheet. Selamat dijalankan lebih sekali: data sedia ada tidak dipadam atau digandakan.'), h('div', { class: 'baris' }, btn), msg, laporan),
  );
}
