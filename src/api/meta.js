// Versi data (META.data_version) untuk kunci cache dan pengesanan konflik simpan (TRD 9, AFD 6).
import { HttpError } from '../util.js';
import { a1 } from '../db.js';

const norm = (v) => String(v ?? '').trim();
const VER_TTL_MS = 30_000;

export function parseMeta(rows) {
  const m = {};
  rows.slice(1).forEach((r, i) => { if (norm(r[0])) m[norm(r[0])] = { nilai: norm(r[1]), row: i + 2 }; });
  return m;
}

export async function readMeta(db) {
  return parseMeta(await db.getValues(a1('META', 'A1:B')));
}

/** Versi semasa, dibaca melalui cache KV 30 saat. fresh = baca terus dari Sheet. */
export async function getVersion(env, db, { now = Date.now(), fresh = false } = {}) {
  if (!fresh && env.CACHE) {
    const c = await env.CACHE.get('ver', 'json');
    if (c && now - c.t < VER_TTL_MS) return c.v;
  }
  const meta = await readMeta(db);
  const v = Number(meta.data_version?.nilai || 1);
  if (env.CACHE) await env.CACHE.put('ver', JSON.stringify({ t: now, v }), { expirationTtl: 60 });
  return v;
}

/** Tolak jika versi yang dilihat pengguna sudah lapuk. Baca terus dari Sheet. */
export async function assertVersion(db, expected) {
  const meta = await readMeta(db);
  const cur = Number(meta.data_version?.nilai || 1);
  if (Number(expected) !== cur) throw new HttpError(409, 'Data telah berubah sejak skrin dibuka. Sila muat semula.', 'VERSI_BERUBAH');
  return { cur, meta };
}

export async function bumpVersion(env, db, { cur, meta }) {
  const next = cur + 1;
  if (meta.data_version) await db.batchUpdateValues([{ range: a1('META', `B${meta.data_version.row}`), values: [[String(next)]] }]);
  else await db.append('META', [['data_version', String(next)]]);
  if (env.CACHE) await env.CACHE.delete('ver');
  return next;
}
