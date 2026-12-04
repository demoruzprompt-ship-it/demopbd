// Kawalan akses: baca PENGGUNA (cache KV maks 60 saat) dan requireUser (BSD seksyen 4, TRD seksyen 5).
import { COOKIE, readCookie, verifySession } from './auth.js';
import { HttpError } from './util.js';
import { a1 } from './db.js';

export const CACHE_TTL_MS = 60_000;
export const ROLES = ['ADMIN', 'GURU'];
const norm = (v) => String(v ?? '').trim();

export function parseUsers(rows) {
  return rows
    .map((r, i) => ({ r, row: i + 1 }))
    .slice(1)
    .filter(({ r }) => norm(r[0]))
    .map(({ r, row }) => ({
      email: norm(r[0]).toLowerCase(),
      nama: norm(r[1]),
      role: norm(r[2]),
      status: norm(r[3]),
      dicipta_pada: norm(r[4]),
      row, // nombor baris dalam Sheet
    }));
}

/**
 * Keadaan sistem: { setup, users }. Dicache dalam KV maks 60 saat.
 * `fresh: true` melangkau cache (untuk login dan tulisan).
 */
export async function loadState(env, db, { fresh = false, now = Date.now() } = {}) {
  if (!fresh && env.CACHE) {
    const c = await env.CACHE.get('state', 'json');
    if (c && now - c.t < CACHE_TTL_MS) return c;
  }
  let metaRows = [];
  let userRows = [];
  try {
    [metaRows, userRows] = await db.batchGet([a1('META', 'A1:B'), a1('PENGGUNA', 'A1:E')]);
  } catch (e) {
    if (e.status !== 400) throw e; // tab belum wujud = belum setup
  }
  const setup = metaRows.some((r) => norm(r[0]) === 'setup_selesai' && norm(r[1]) === 'YA');
  const state = { t: now, setup, users: parseUsers(userRows) };
  if (env.CACHE) await env.CACHE.put('state', JSON.stringify(state), { expirationTtl: 60 });
  return state;
}

export async function invalidateState(env) {
  if (env.CACHE) await env.CACHE.delete('state');
}

const isAdminEmail = (env, email) => email === String(env.ADMIN_EMAIL || '').toLowerCase();

/** Padankan email kepada pengguna yang dibenarkan masuk. Pulang {email,nama,role} atau null. */
export function resolveUser(env, state, email) {
  email = String(email).toLowerCase();
  if (!state.setup) return isAdminEmail(env, email) ? { email, nama: 'Admin', role: 'ADMIN' } : null; // TRD 5.7
  const u = state.users.find((x) => x.email === email);
  return u && u.status === 'AKTIF' && ROLES.includes(u.role) ? { email, nama: u.nama, role: u.role } : null;
}

/**
 * Setiap handler data mesti panggil ini dahulu. Role dan status dibaca semula dari PENGGUNA
 * (cache maks 60 saat), tak pernah dari browser.
 * Sebelum setup selesai: hanya ADMIN_EMAIL dan hanya untuk laluan yang set `allowPreSetup`.
 */
export async function requireUser(request, env, db, roles, { allowPreSetup = false, now = Date.now() } = {}) {
  const s = await verifySession(readCookie(request, COOKIE), env, now);
  if (!s) throw new HttpError(401, 'Sila login semula', 'TIADA_SESI');
  const state = await loadState(env, db, { now });
  if (!state.setup && !allowPreSetup) throw new HttpError(403, 'Setup sistem belum selesai', 'SETUP_BELUM_SELESAI');
  const user = resolveUser(env, state, s.email);
  if (!user) throw new HttpError(403, 'Akaun ini tidak dibenarkan', 'DITOLAK');
  if (!roles.includes(user.role)) throw new HttpError(403, 'Tiada kebenaran', 'DITOLAK');
  return { ...user, setup_selesai: state.setup };
}
