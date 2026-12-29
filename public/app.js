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
  { id: 'sekolah', label: 'Dashboard', kod: 'S-03', view: sekolahView, ikon: 'dashboard' },
  { id: 'subjek', label: 'Subjek', kod: 'S-04', view: subjekView, ikon: 'subjek' },
  { id: 'murid', label: 'Murid', kod: 'S-05', view: analisisMuridView, ikon: 'murid' },
  { id: 'panitia', label: 'Panitia', kod: 'S-07', view: panitiaView, ikon: 'panitia' },
  { id: 'lanjutan', label: 'Lanjutan', kod: 'S-14', view: lanjutanView, ikon: 'lanjutan' },
  { id: 'trend', label: 'Trend', kod: 'S-15', view: trendView, ikon: 'trend' },
];
const URUS = [
  { id: 'urus/peperiksaan', label: 'Peperiksaan', kod: 'S-08', view: peperiksaanView, ikon: 'peperiksaan' },
  { id: 'urus/import', label: 'Import Markah', kod: 'S-09', view: importView, ikon: 'import' },
  { id: 'urus/murid', label: 'Urus Murid', kod: 'S-10', view: muridView, ikon: 'urusMurid' },
  { id: 'urus/sejarah', label: 'Import Tahun Lalu', kod: 'S-16', view: sejarahView, ikon: 'sejarah' },
  { id: 'urus/tahun', label: 'Buka Tahun Baru', kod: 'S-11', view: tahunView, ikon: 'tahun' },
  { id: 'urus/tetapan', label: 'Tetapan', kod: 'S-12', view: tetapanView, ikon: 'tetapan' },
  { id: 'urus/pengguna', label: 'Pengguna, Log & Backup', kod: 'S-13', view: penggunaView, ikon: 'pengguna' },
  { id: 'urus/setup', label: 'Setup Sistem', kod: 'S-02', view: setupView, ikon: 'setup' },
];

let me = null;
let sekolahInfo = {};
const KUNCI_LIPAT = 'saps-sidebar-lipat';
let lipat = false; // desktop: sidebar ikon sahaja. Diingat pada peranti ini.
try { lipat = localStorage.getItem(KUNCI_LIPAT) === '1'; } catch { /* storan disekat */ }

const route = () => (location.hash.replace(/^#\//, '') || 'sekolah');
const go = (id) => { location.hash = `#/${id}`; };

function keLogin() {
  me = null;
  app.replaceChildren(h('div', { id: 'paparan' }));
  loginView(app, { onLogin: boot });
}

function tiadaInternet() {
  app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'kad' }, h('h1', {}, 'Tiada sambungan internet'),
    h('p', {}, 'Data murid tidak disimpan pada peranti ini. Sambung ke internet untuk teruskan.'),
    h('button', { type: 'button', onclick: boot }, 'Cuba Lagi'))));
}

async function boot() {
  try {
    me = await api('/api/me');
  } catch (e) {
    if (!e.status) return tiadaInternet(); // tiada respons langsung daripada server
    return keLogin();
  }
  if (me.setup_selesai) { try { sekolahInfo = (await api('/api/settings')).sekolah || {}; } catch { sekolahInfo = {}; } }
  if (!me.setup_selesai) go('urus/setup'); // S-02 hanya sebelum setup siap (AFD seksyen 3)
  else if (!location.hash || route() === 'urus/setup') go('sekolah');
  bina();
}

function pautan(item) {
  return h('a', { href: `#/${item.id}`, title: item.label, 'aria-current': route() === item.id ? 'page' : null, onclick: () => laci(false) }, ikon(item.ikon), h('span', { class: 'teks' }, item.label));
}

/** Laci sidebar pada skrin kecil. Hanya tukar kelas: skrin semasa (cth. markah yang sedang dipaste) tak dilukis semula. */
function laci(buka) {
  const r = document.querySelector('.rangka');
  if (!r || r.classList.contains('laci-buka') === buka) return;
  r.classList.toggle('laci-buka', buka);
  const btn = r.querySelector('.btn-laci');
  btn.setAttribute('aria-expanded', String(buka));
  (buka ? r.querySelector('.sisi a') : btn)?.focus();
}

function tukarLipat(btn) {
  lipat = !lipat;
  try { localStorage.setItem(KUNCI_LIPAT, lipat ? '1' : '0'); } catch { /* storan disekat */ }
  document.querySelector('.rangka').classList.toggle('lipat', lipat);
  labelLipat(btn);
}
function labelLipat(btn) {
  const t = lipat ? 'Besarkan menu' : 'Kecilkan menu';
  btn.setAttribute('aria-label', t); btn.setAttribute('title', t); btn.setAttribute('aria-expanded', String(!lipat));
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

  const logo = () => h('div', { class: 'sisi-logo' }, /^(https:\/\/|\/)[^\s"'<>]+$/.test(sekolahInfo.logo_url || '') ? h('img', { src: sekolahInfo.logo_url, alt: '' }) : 'S');
  const nama = sekolahInfo.nama_sekolah || 'SAPS Sekolah';
  const btnLipat = h('button', { class: 'ikon-btn btn-lipat', type: 'button', onclick: () => tukarLipat(btnLipat) }, ikon('lipat'));
  labelLipat(btnLipat);
  const sisi = h('aside', { class: 'sisi', id: 'sisi' },
    h('div', { class: 'sisi-kepala' }, logo(),
      h('div', { class: 'teks sisi-nama' }, h('strong', {}, nama), h('small', {}, sekolahInfo.motto || 'Analisis Peperiksaan')),
      h('button', { class: 'ikon-btn btn-tutup', type: 'button', 'aria-label': 'Tutup menu', onclick: () => laci(false) }, ikon('tutup')), btnLipat),
    h('nav', { class: 'sisi-nav', 'aria-label': 'Menu utama' },
      pra ? null : h('div', { class: 'sisi-tajuk' }, h('span', { class: 'teks' }, 'Analisis')),
      ...(pra ? [] : ANALISIS.map(pautan)),
      admin ? h('div', { class: 'sisi-tajuk' }, h('span', { class: 'teks' }, 'Data & Urus')) : null,
      ...(admin ? (pra ? URUS.filter((u) => u.id === 'urus/setup') : URUS).map(pautan) : [])),
    h('div', { class: 'sisi-kaki' },
      h('div', { class: 'teks sisi-pengguna' }, h('b', {}, admin ? 'Admin' : 'Guru'), h('span', {}, me.nama || me.email)),
      h('button', { class: 'sisi-keluar', type: 'button', title: 'Log keluar', onclick: async () => { await api('/api/logout', { method: 'POST' }).catch(() => {}); keLogin(); } }, ikon('keluar'), h('span', { class: 'teks' }, 'Log keluar'))));
  const topbar = h('header', { id: 'topbar' },
    h('button', { class: 'ikon-btn btn-laci', type: 'button', 'aria-label': 'Buka menu', 'aria-expanded': 'false', 'aria-controls': 'sisi', onclick: () => laci(true) }, ikon('menu')),
    logo(), h('strong', { class: 'topbar-nama' }, nama));
  const main = h('main', { id: 'paparan' });

  // Pemilih peperiksaan ada dalam setiap skrin analisis (views/analisis-asas.js)
  const body = h('div');
  main.append(body);
  app.replaceChildren(h('div', { class: `rangka${lipat ? ' lipat' : ''}` }, sisi, h('div', { class: 'tirai', onclick: () => laci(false) }), h('div', { class: 'kandungan' }, topbar, main)));

  const cur = item || ANALISIS[0];
  if (cur.view) cur.view(body, { me, onDone: boot });
  else placeholderView(body, { kod: cur.kod, tajuk: cur.label, fasa: cur.fasa, analisis: ANALISIS.includes(cur) });
}

window.addEventListener('hashchange', () => me && bina());
window.addEventListener('sesi-tamat', () => { if (me) { toast('Sesi tamat. Sila login semula.', 'bad'); keLogin(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') laci(false); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
boot();
