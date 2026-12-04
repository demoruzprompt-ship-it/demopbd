import { h, jadual, badge, kosong, toast, confirmModal } from '../ui.js';
import { api } from '../api.js';

const ROLE_LABEL = { ADMIN: 'Admin', GURU: 'Guru' };

// S-13: Pengguna (Fasa 1). Log dan Backup dibina di Fasa 6.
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
    if (tab !== 'pengguna') {
      kandungan.replaceChildren(h('div', { class: 'kad' }, kosong('Bahagian ini dibina pada Fasa 6.')));
      return;
    }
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
