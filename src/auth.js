// Login Google + sesi bertandatangan (TRD seksyen 5).
// Fasa 0: hanya ADMIN_EMAIL diterima. Pengguna lain dibuka di Fasa 1 (PENGGUNA tab).
import { b64urlDecode, b64urlEncode, utf8, HttpError } from './util.js';

const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
export const COOKIE = '__Host-sesi';
export const SESSION_HOURS = 8;

let jwksCache = null; // { keys, exp }

async function getJwks(fetchFn, now) {
  if (jwksCache && jwksCache.exp > now) return jwksCache.keys;
  const res = await fetchFn(JWKS_URL);
  if (!res.ok) throw new HttpError(502, 'Gagal dapatkan kunci awam Google');
  const { keys } = await res.json();
  jwksCache = { keys, exp: now + 3600_000 };
  return keys;
}

export function _resetJwksCache() {
  jwksCache = null;
}

/** Sahkan ID token Google. Pulang payload atau lempar HttpError 401. */
export async function verifyGoogleIdToken(idToken, env, { fetchFn = fetch, now = Date.now() } = {}) {
  const fail = () => new HttpError(401, 'Token Google tidak sah', 'TOKEN_TIDAK_SAH');
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw fail();
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1])));
  } catch {
    throw fail();
  }
  if (header.alg !== 'RS256') throw fail();
  const jwk = (await getJwks(fetchFn, now)).find((k) => k.kid === header.kid);
  if (!jwk) throw fail();
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlDecode(parts[2]), utf8(`${parts[0]}.${parts[1]}`));
  if (!ok) throw fail();
  if (payload.aud !== env.GOOGLE_CLIENT_ID) throw fail();
  if (!ISSUERS.includes(payload.iss)) throw fail();
  if (!(payload.exp * 1000 > now)) throw fail();
  if (payload.email_verified !== true && payload.email_verified !== 'true') throw fail();
  if (!payload.email) throw fail();
  return payload;
}

async function hmacKey(secret, usage) {
  return crypto.subtle.importKey('raw', utf8(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

export async function signSession(email, env, now = Date.now()) {
  const body = b64urlEncode(JSON.stringify({ email: email.toLowerCase(), exp: now + SESSION_HOURS * 3600_000 }));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(env.SESSION_SECRET, 'sign'), utf8(body));
  return `${body}.${b64urlEncode(sig)}`;
}

export async function verifySession(token, env, now = Date.now()) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(env.SESSION_SECRET, 'verify'), b64urlDecode(sig), utf8(body));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(b64urlDecode(body)));
    return data.exp > now ? data : null;
  } catch {
    return null;
  }
}

export function readCookie(request, name) {
  const h = request.headers.get('Cookie') || '';
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export const sessionCookie = (token) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_HOURS * 3600}`;
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

/**
 * Setiap handler data mesti panggil ini dahulu (BSD seksyen 4).
 * Fasa 0: satu-satunya pengguna ialah ADMIN_EMAIL. Role TIDAK pernah datang daripada browser.
 */
export async function requireUser(request, env, roles = ['ADMIN']) {
  const s = await verifySession(readCookie(request, COOKIE), env);
  if (!s) throw new HttpError(401, 'Sila login semula', 'TIADA_SESI');
  const isAdmin = s.email === String(env.ADMIN_EMAIL || '').toLowerCase();
  const role = isAdmin ? 'ADMIN' : null;
  if (!role) throw new HttpError(403, 'Akaun ini tidak dibenarkan', 'DITOLAK');
  if (!roles.includes(role)) throw new HttpError(403, 'Tiada kebenaran', 'DITOLAK');
  return { email: s.email, role };
}
