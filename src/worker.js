import { HttpError, json } from './util.js';
import { createDb, SheetsError } from './db.js';
import { clearCookie, requireUser, sessionCookie, signSession, verifyGoogleIdToken } from './auth.js';
import { isSetupDone, setupSystem } from './setup.js';

const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' https://accounts.google.com/gsi/client",
    "connect-src 'self' https://accounts.google.com/gsi/",
    "frame-src https://accounts.google.com/gsi/",
    "style-src 'self' https://accounts.google.com/gsi/style",
    "img-src 'self' data: https:",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};

// Had kasar per isolate sahaja (best effort). Had sebenar: pertimbang Cloudflare Rate Limiting rules.
const loginHits = new Map();
function rateLimited(ip, now = Date.now()) {
  const arr = (loginHits.get(ip) || []).filter((t) => now - t < 60_000);
  arr.push(now);
  loginHits.set(ip, arr);
  return arr.length > 10;
}

function checkOrigin(request, url) {
  const o = request.headers.get('Origin');
  if (o !== url.origin) throw new HttpError(403, 'Origin tidak dibenarkan', 'ORIGIN');
}

async function route(request, env, url) {
  const { pathname: p } = url;
  const m = request.method;
  if (m !== 'GET' && m !== 'HEAD') checkOrigin(request, url);

  if (p === '/api/config' && m === 'GET') return json({ client_id: env.GOOGLE_CLIENT_ID || '' });

  if (p === '/api/login' && m === 'POST') {
    if (rateLimited(request.headers.get('CF-Connecting-IP') || 'x')) throw new HttpError(429, 'Terlalu banyak percubaan, cuba sebentar lagi');
    const body = await request.json().catch(() => ({}));
    const payload = await verifyGoogleIdToken(body.credential, env);
    const email = String(payload.email).toLowerCase();
    if (email !== String(env.ADMIN_EMAIL || '').toLowerCase()) {
      throw new HttpError(403, 'Email ini tidak dibenarkan. Login pengguna lain dibuka di Fasa 1.', 'DITOLAK');
    }
    const token = await signSession(email, env);
    return json({ email, role: 'ADMIN' }, 200, { 'Set-Cookie': sessionCookie(token) });
  }

  if (p === '/api/logout' && m === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': clearCookie() });

  if (p === '/api/me' && m === 'GET') {
    const user = await requireUser(request, env, ['ADMIN']);
    const setup_selesai = await isSetupDone(createDb(env));
    return json({ ...user, setup_selesai });
  }

  if (p === '/api/setup' && m === 'POST') {
    const user = await requireUser(request, env, ['ADMIN']); // ADMIN_EMAIL sahaja
    const report = await setupSystem(createDb(env), env);
    return json({ ok: true, report, oleh: user.email });
  }

  throw new HttpError(404, 'Tidak dijumpai');
}

function sheetsHint(e) {
  if (e.status === 403) return 'Sheet belum dishare kepada email service account sebagai Editor, atau Sheets API belum di-enable.';
  if (e.status === 404) return 'SHEET_ID salah atau Sheet tak boleh diakses.';
  return undefined;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let res;
    if (url.pathname.startsWith('/api/')) {
      try {
        res = await route(request, env, url);
      } catch (e) {
        if (e instanceof HttpError) res = json({ mesej: e.message, kod: e.kod }, e.status);
        else if (e instanceof SheetsError) res = json({ mesej: 'Ralat akses Google Sheets', butiran: e.message, petunjuk: sheetsHint(e) }, 502);
        else {
          console.error('ralat tak dijangka', e?.message);
          res = json({ mesej: 'Ralat dalaman' }, 500);
        }
      }
    } else {
      res = await env.ASSETS.fetch(request);
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
    return out;
  },
};
