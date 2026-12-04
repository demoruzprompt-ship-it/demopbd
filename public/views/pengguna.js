import { h, jadual, badge, kosong, toast, confirmModal } from '../ui.js';
import { api } from '../api.js';

const ROLE_LABEL = { ADMIN: 'Admin', GURU: 'Guru' };

// S-13: Pengguna, Log Aktiviti (F-16), Export & Backup (F-14)
export function penggunaView(root, { me }) {
  let tab = 'pengguna';
  const kandungan = h('div');
  const subtab = h('div', { class: 'subtab', role: 'group', 'aria-label': 'Bahagian' });

  function paparSubtab() {
    subtab.replaceChildren(
      ...[['pengguna', 'Pengguna'], ['log', 'Log Aktiviti'], ['backup', 'Export & Backup']].map(([k, l]) =>
        h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { tab = k; render(); } }, l),
      ),
    );
  }

  async function render() {
    paparSubtab();
    if (tab === 'log') return logView(kandungan);
    if (tab === 'backup') return backupView(kandungan);
    kandungan.replaceChildren(h('div', { class: 'kad' }, kosong('Memuatkan...')));
    let users;
    try {
      users = (await api('/api/users')).users;
    } catch (e) {
      kandungan.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message), h('button', { type: 'button', onclick: render }, 'Cuba Lagi')));
      return;
    }
    kandungan.replaceChildren(borang(), senarai(users));
  }

  async function ubah(body, mesejOk) {
    try {
      await api('/api/users', { method: 'PUT', body });
      toast(mesejOk, 'ok');
    } catch (e) {
      toast(e.message, 'bad');
    }
    render();
  }

  function senarai(users) {
    const lajur = [
      { label: 'Nama', render: (u) => u.nama },
      { label: 'Email', render: (u) => h('span', { class: 'emel' }, u.email) },
      { label: 'Role', render: (u) => badge(ROLE_LABEL[u.role] || u.role, u.role.toLowerCase()) },
      { label: 'Status', render: (u) => badge(u.status === 'AKTIF' ? 'Aktif' : 'Tidak aktif', u.status.toLowerCase()) },
      {
        label: 'Tindakan',
        kelas: 'tindakan',
        render: (u) =>
          h(
            'div',
            { class: 'baris' },
            h('button', { class: 'garis kecil', type: 'button', onclick: () => ubah({ email: u.email, role: u.role === 'ADMIN' ? 'GURU' : 'ADMIN' }, 'Role dikemas kini') }, u.role === 'ADMIN' ? 'Jadikan Guru' : 'Jadikan Admin'),
            u.status === 'AKTIF'
              ? h('button', { class: 'garis kecil', type: 'button', onclick: async () => {
                  const diri = u.email === me.email;
                  if (await confirmModal({ title: 'Nyahaktifkan pengguna?', body: `${u.nama} (${u.email}) tak boleh akses sistem selepas ini${diri ? '. Ini akaun anda sendiri' : ''}.`, confirmText: 'Nyahaktifkan', danger: true })) ubah({ email: u.email, status: 'TIDAK_AKTIF' }, 'Pengguna dinyahaktifkan');
                } }, 'Nyahaktif')
              : h('button', { class: 'garis kecil', type: 'button', onclick: () => ubah({ email: u.email, status: 'AKTIF' }, 'Pengguna diaktifkan') }, 'Aktifkan'),
          ),
      },
    ];
    return h('div', { class: 'kad' }, h('h2', {}, `Senarai Pengguna (${users.length})`), jadual(lajur, users, { kosongTeks: 'Belum ada pengguna' }));
  }

  function borang() {
    const email = h('input', { type: 'email', required: true, autocomplete: 'off', maxlength: '254', placeholder: 'cikgu@moe-dl.edu.my' });
    const nama = h('input', { type: 'text', required: true, maxlength: '120' });
    const role = h('select', {}, h('option', { value: 'GURU' }, 'Guru'), h('option', { value: 'ADMIN' }, 'Admin'));
    const ralat = h('div', { class: 'ralat-medan', role: 'alert', hidden: true });
    const btn = h('button', { type: 'submit' }, 'Tambah');
    const f = h(
      'form',
      { novalidate: true, onsubmit: async (ev) => {
        ev.preventDefault();
        ralat.hidden = true;
        btn.disabled = true;
        try {
          await api('/api/users', { method: 'POST', body: { email: email.value, nama: nama.value, role: role.value } });
          toast('Pengguna ditambah', 'ok');
          render();
        } catch (e) {
          ralat.textContent = e.message;
          ralat.hidden = false;
        } finally {
          btn.disabled = false;
        }
      } },
      h('div', { class: 'borang-grid' }, h('label', { class: 'medan' }, 'Email Google', email), h('label', { class: 'medan' }, 'Nama', nama), h('label', { class: 'medan' }, 'Role', role), h('div', { class: 'medan' }, btn)),
      ralat,
    );
    return h('div', { class: 'kad' }, h('h2', {}, 'Tambah Pengguna'), h('p', { class: 'muted' }, 'Hanya email yang disenaraikan boleh login. Guna email Google yang cikgu akan gunakan untuk log masuk.'), f);
  }

  root.replaceChildren(h('h1', {}, 'Pengguna, Log & Backup'), subtab, kandungan);
  render();
}

const MYT = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); };

async function logView(box) {
  let f = { q: '', tindakan: '', offset: 0 };
  const LIMIT = 100;
  const isi = h('div');
  const bar = h('div', { class: 'toolbar' });
  box.replaceChildren(bar, isi);
  let senaraiTindakan = [];
  async function muat() {
    isi.replaceChildren(h('div', { class: 'kad' }, kosong('Memuatkan...')));
    let r;
    try { r = await api(`/api/logs?${new URLSearchParams({ q: f.q, tindakan: f.tindakan, offset: String(f.offset), limit: String(LIMIT) })}`); } catch (e) {
      isi.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message), h('button', { type: 'button', onclick: muat }, 'Cuba Lagi')));
      return;
    }
    if (!senaraiTindakan.length) senaraiTindakan = r.tindakan;
    const cari = h('input', { type: 'search', placeholder: 'Email, rujukan atau ringkasan', 'aria-label': 'Cari log', value: f.q, onkeydown: (e) => { if (e.key === 'Enter') { f = { ...f, q: e.target.value, offset: 0 }; muat(); } } });
    const pil = h('select', { 'aria-label': 'Tindakan', onchange: (e) => { f = { ...f, tindakan: e.target.value, offset: 0 }; muat(); } }, h('option', { value: '' }, 'Semua tindakan'), senaraiTindakan.map((t) => h('option', { value: t, selected: t === f.tindakan }, t)));
    bar.replaceChildren(h('label', { class: 'medan-kecil' }, 'Cari (tekan Enter)', cari), h('label', { class: 'medan-kecil' }, 'Tindakan', pil));
    isi.replaceChildren(h('p', { class: 'kecil' }, `${r.jumlah} rekod`),
      h('div', { class: 'kad' }, jadual([{ label: 'Masa', render: (l) => MYT(l.masa) }, { label: 'Pengguna', render: (l) => l.email }, { label: 'Tindakan', render: (l) => l.tindakan }, { label: 'Rujukan', render: (l) => l.rujukan }, { label: 'Ringkasan', render: (l) => l.ringkasan }], r.log, { kosongTeks: 'Tiada rekod log' })),
      h('div', { class: 'baris' },
        h('button', { class: 'garis kecil', type: 'button', disabled: f.offset === 0, onclick: () => { f.offset = Math.max(0, f.offset - LIMIT); muat(); } }, 'Sebelum'),
        h('span', {}, `${Math.min(r.jumlah, f.offset + 1)}-${Math.min(r.jumlah, f.offset + LIMIT)}`),
        h('button', { class: 'garis kecil', type: 'button', disabled: f.offset + LIMIT >= r.jumlah, onclick: () => { f.offset += LIMIT; muat(); } }, 'Seterusnya')));
  }
  muat();
}

function muatTurun(blob, nama) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: nama });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function backupView(box) {
  box.replaceChildren(h('div', { class: 'kad' }, kosong('Memuatkan...')));
  let ex;
  try { ex = await api('/api/exams'); } catch (e) {
    box.replaceChildren(h('div', { class: 'kad' }, h('div', { class: 'status bad', role: 'alert' }, e.message)));
    return;
  }
  const btnBackup = h('button', { type: 'button', onclick: async () => {
    btnBackup.disabled = true;
    try {
      const res = await fetch('/api/backup', { method: 'POST' });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).mesej || `Ralat ${res.status}`);
      const nama = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'saps-backup.json';
      muatTurun(await res.blob(), nama);
      toast('Backup dimuat turun. Simpan di tempat selamat.', 'ok');
    } catch (e) { toast(e.message, 'bad'); }
    btnBackup.disabled = false;
  } }, 'Backup sekarang (JSON)');
  const btnCache = h('button', { class: 'garis', type: 'button', onclick: async () => {
    try { await api('/api/cache/refresh', { method: 'POST', body: { versi: ex.versi } }); toast('Cache dimuat semula', 'ok'); const baru = await api('/api/exams'); ex.versi = baru.versi; } catch (e) { toast(e.message, 'bad'); }
  } }, 'Muat Semula Cache');
  box.replaceChildren(
    h('div', { class: 'kad' }, h('h2', {}, 'Backup'), h('p', {}, 'Salinan semua data (semua tab Google Sheet) dalam satu fail JSON. Fail ini mengandungi No. KP penuh dan markah; simpan di tempat selamat.'), btnBackup,
      h('p', { class: 'kecil' }, 'Cadangan: backup selepas setiap peperiksaan dikunci. Pemulihan automatik belum ada; fail ini untuk simpanan dan rujukan.')),
    h('div', { class: 'kad' }, h('h2', {}, 'Export CSV'), h('p', {}, h('a', { href: '/api/export/murid', download: '' }, 'Senarai murid dan kelas semasa')),
      ex.exams.length ? h('ul', {}, ex.exams.map((e) => h('li', {}, h('a', { href: `/api/export/exam-${e.exam_id}`, download: '' }, `${e.nama} ${e.tahun} (${e.status})`)))) : h('p', { class: 'kecil' }, 'Belum ada peperiksaan.')),
    h('div', { class: 'kad' }, h('h2', {}, 'Cache'), h('p', {}, 'Kalau anda edit Google Sheet terus, tekan ini supaya paparan ambil data terkini.'), btnCache));
}
