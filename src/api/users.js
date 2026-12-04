// F-15: urus pengguna. Semua tulisan baca baris terkini dari Sheet (bukan cache).
import { HttpError } from '../util.js';
import { a1 } from '../db.js';
import { ROLES, parseUsers } from '../access.js';

const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
const STATUSES = ['AKTIF', 'TIDAK_AKTIF'];
const bad = (m) => new HttpError(400, m, 'VALIDASI');

function cleanEmail(v) {
  const e = String(v ?? '').trim().toLowerCase();
  if (!e || e.length > 254 || !EMAIL_RE.test(e)) throw bad('Email tidak sah');
  return e;
}
function cleanNama(v) {
  const n = String(v ?? '').trim().replace(/\s+/g, ' ');
  if (!n) throw bad('Nama diperlukan');
  if (n.length > 120) throw bad('Nama terlalu panjang (maks 120)');
  if (/[\u0000-\u001f]/.test(n)) throw bad('Nama mengandungi aksara tak sah');
  return n;
}
const cleanEnum = (v, list, label) => {
  if (!list.includes(v)) throw bad(`${label} tidak sah`);
  return v;
};

const readAll = async (db) => parseUsers(await db.getValues(a1('PENGGUNA', 'A1:E')));
const publicUser = ({ row, ...u }) => u;
const activeAdmins = (users) => users.filter((u) => u.role === 'ADMIN' && u.status === 'AKTIF').length;
const log = (db, actor, tindakan, rujukan, ringkasan, nowIso) => db.append('LOG', [[nowIso, actor, tindakan, rujukan, ringkasan]]);

export async function listUsers(db) {
  return (await readAll(db)).map(publicUser);
}

export async function addUser(db, actor, body, nowIso = new Date().toISOString()) {
  const email = cleanEmail(body.email);
  const nama = cleanNama(body.nama);
  const role = cleanEnum(body.role, ROLES, 'Role');
  const users = await readAll(db);
  if (users.some((u) => u.email === email)) throw new HttpError(409, 'Email ini sudah didaftarkan. Gunakan Tukar role / Aktifkan.', 'DUPLIKAT');
  await db.append('PENGGUNA', [[email, nama, role, 'AKTIF', nowIso]]);
  await log(db, actor, 'PENGGUNA_TAMBAH', email, `role ${role}`, nowIso);
  return { email, nama, role, status: 'AKTIF', dicipta_pada: nowIso };
}

export async function updateUser(db, actor, body, nowIso = new Date().toISOString()) {
  const email = cleanEmail(body.email);
  const users = await readAll(db);
  const cur = users.find((u) => u.email === email);
  if (!cur) throw new HttpError(404, 'Pengguna tak dijumpai', 'TIADA');
  const next = { ...cur };
  if (body.nama !== undefined) next.nama = cleanNama(body.nama);
  if (body.role !== undefined) next.role = cleanEnum(body.role, ROLES, 'Role');
  if (body.status !== undefined) next.status = cleanEnum(body.status, STATUSES, 'Status');
  const after = users.map((u) => (u.email === email ? next : u));
  if (activeAdmins(after) < 1) throw new HttpError(409, 'Mesti ada sekurang-kurangnya seorang ADMIN aktif.', 'ADMIN_TERAKHIR');
  const changes = [];
  if (next.nama !== cur.nama) changes.push('nama');
  if (next.role !== cur.role) changes.push(`role ${cur.role}>${next.role}`);
  if (next.status !== cur.status) changes.push(`status ${cur.status}>${next.status}`);
  if (changes.length) {
    await db.batchUpdateValues([{ range: a1('PENGGUNA', `A${cur.row}:D${cur.row}`), values: [[next.email, next.nama, next.role, next.status]] }]);
    await log(db, actor, 'PENGGUNA_UBAH', email, changes.join(', '), nowIso);
  }
  return publicUser(next);
}
