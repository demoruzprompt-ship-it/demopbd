import { h, ikon, toast } from './ui.js';
import { api } from './api.js';
import { loginView } from './views/login.js';
import { setupView } from './views/setup.js';
import { placeholderView } from './views/placeholder.js';
import { penggunaView } from './views/pengguna.js';
import { tetapanView } from './views/tetapan.js';
import { muridView } from './views/murid.js';
import { peperiksaanView } from './views/peperiksaan.js';
import { importView } from './views/import.js';
import { sekolahView } from './views/sekolah.js';
import { subjekView } from './views/subjek.js';
import { analisisMuridView } from './views/analisis-murid.js';
import { lanjutanView } from './views/lanjutan.js';
import { profilView } from './views/profil.js';
import { panitiaView } from './views/panitia.js';
import { tahunView } from './views/tahun.js';
import { trendView } from './views/trend.js';
import { sejarahView } from './views/sejarah.js';

const app = document.getElementById('app');

const ANALISIS = [
  { id: 'sekolah', label: 'Sekolah', kod: 'S-03', view: sekolahView, ikon: 'sekolah' },
  { id: 'subjek', label: 'Subjek', kod: 'S-04', view: subjekView, ikon: 'subjek' },
  { id: 'murid', label: 'Murid', kod: 'S-05', view: analisisMuridView, ikon: 'murid' },
  { id: 'panitia', label: 'Panitia', kod: 'S-07', view: panitiaView, ikon: 'panitia' },
  { id: 'lanjutan', label: 'Lanjutan', kod: 'S-14', view: lanjutanView, ikon: 'lanjutan' },
  { id: 'trend', label: 'Trend', kod: 'S-15', view: trendView, ikon: 'trend' },
];
const URUS = [
  { id: 'urus/peperiksaan', label: 'Peperiksaan', kod: 'S-08', view: peperiksaanView },
  { id: 'urus/import', label: 'Import Markah', kod: 'S-09', view: importView },
  { id: 'urus/murid', label: 'Urus Murid', kod: 'S-10', view: muridView },
  { id: 'urus/sejarah', label: 'Import Tahun Lalu', kod: 'S-16', view: sejarahView },
  { id: 'urus/tahun', label: 'Buka Tahun Baru', kod: 'S-11', view: tahunView },
  { id: 'urus/tetapan', label: 'Tetapan', kod: 'S-12', view: tetapanView },
  { id: 'urus/pengguna', label: 'Pengguna, Log & Backup', kod: 'S-13', view: penggunaView },
  { id: 'urus/setup', label: 'Setup Sistem', kod: 'S-02', view: setupView },
];

let me = null;
let sekolahInfo = {};
let menuBuka = false;

const route = () => (location.hash.replace(/^#\//, '') || 'sekolah');
const go = (id) => { location.hash = `#/${id}`; };

function keLogin() {
  me = null;
  app.replaceChildren(h('div', { id: 'paparan' }));
  loginView(app, { onLogin: boot });
}

async function boot() {
  try {
    me = await api('/api/me');
  } catch {
    return keLogin();
  }
  if (me.setup_selesai) { try { sekolahInfo = (await api('/api/settings')).sekolah || {}; } catch { sekolahInfo = {}; } }
  if (!me.setup_selesai) go('urus/setup'); // S-02 hanya sebelum setup siap (AFD seksyen 3)
  else if (!location.hash || route() === 'urus/setup') go('sekolah');
  bina();
}

function pautan(item, ikonNama, no) {
  const a = h('a', { href: `#/${item.id}`, 'aria-current': route() === item.id ? 'page' : null }, ikonNama ? [ikon(ikonNama), h('span', {}, item.label)] : [no ? h('span', { class: 'no' }, String(no)) : null, item.label]);
  a.addEventListener('click', () => { menuBuka = false; queueMicrotask(() => me && bina()); });
  return a;
}

function bina() {
  const admin = me.role === 'ADMIN';
  const pra = !me.setup_selesai;
  const id = route();
  const profil = /^profil\/M\d+$/.test(id) ? { id, label: 'Profil Murid', kod: 'S-06', view: (b) => profilView(b, { id: id.slice(7), admin }) } : null;
  const item = profil || [...ANALISIS, ...URUS].find((x) => x.id === id);

  // Kawalan akses sebelah klien hanya untuk UI. Server yang menguatkuasakan (BSD seksyen 4).
  if (pra) { if (id !== 'urus/setup') return go('urus/setup'); }
  else if (!item) return go('sekolah');
  else if (id.startsWith('urus/') && !admin) { toast('Halaman ini untuk admin sahaja', 'bad'); return go('sekolah'); }

  const menuBtn = h('button', { class: 'ikon-btn', type: 'button', 'aria-label': 'Menu', 'aria-expanded': String(menuBuka), onclick: () => { menuBuka = !menuBuka; bina(); } }, ikon(menuBuka ? 'tutup' : 'menu'));
  const panel = menuBuka
    ? h(
        'div',
        { class: 'menu-panel' },
        admin ? [h('div', { class: 'kepala' }, 'Urus'), ...URUS.map((u) => pautan(u))] : null,
        h('div', { class: 'kepala' }, me.nama || me.email),
        h('button', { class: 'item', type: 'button', onclick: async () => { await api('/api/logout', { method: 'POST' }).catch(() => {}); keLogin(); } }, 'Log keluar'),
      )
    : null;

  const logo = /^https:\/\/[^\s"'<>]+$/.test(sekolahInfo.logo_url || '') ? h('img', { src: sekolahInfo.logo_url, alt: '' }) : 'S';
  const topbar = h('header', { id: 'topbar' },
    h('div', { class: 'banner-logo' }, logo),
    h('div', { class: 'banner-teks' },
      h('div', { class: 'banner-kicker' }, `Analisis Peperiksaan ${new Date().getFullYear()}`),
      h('div', { class: 'banner-nama' }, sekolahInfo.nama_sekolah || 'SAPS Sekolah'),
      sekolahInfo.motto ? h('div', { class: 'banner-motto' }, h('b', {}, 'Motto: '), sekolahInfo.motto) : null),
    h('span', { class: 'ruang' }),
    h('span', { class: 'pil' }, h('b', {}, me.role === 'ADMIN' ? 'Admin' : 'Guru'), ` · ${me.nama || me.email}`),
    menuBtn, panel);
  const navD = pra ? null : h('nav', { class: 'nav-d', 'aria-label': 'Analisis' }, h('div', { class: 'dalam' }, ANALISIS.map((a, i) => pautan(a, null, i + 1))));
  const tabbar = pra ? null : h('nav', { class: 'tabbar', 'aria-label': 'Analisis' }, ANALISIS.map((a) => pautan(a, a.ikon)));
  const main = h('main', { id: 'paparan' });

  // Pemilih peperiksaan ada dalam setiap skrin analisis (views/analisis-asas.js)
  const body = h('div');
  main.append(body);
  app.replaceChildren(topbar, navD, main, tabbar);

  const cur = item || ANALISIS[0];
  if (cur.view) cur.view(body, { me, onDone: boot });
  else placeholderView(body, { kod: cur.kod, tajuk: cur.label, fasa: cur.fasa, analisis: ANALISIS.includes(cur) });
}

window.addEventListener('hashchange', () => me && bina());
window.addEventListener('sesi-tamat', () => { if (me) { toast('Sesi tamat. Sila login semula.', 'bad'); keLogin(); } });
document.addEventListener('click', (e) => {
  if (menuBuka && !e.target.closest('.menu-panel, .ikon-btn')) { menuBuka = false; if (me) bina(); }
});
boot();
