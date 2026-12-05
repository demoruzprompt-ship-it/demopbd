import { HttpError, json } from './util.js';
import { createDb, SheetsError } from './db.js';
import { clearCookie, sessionCookie, signSession, verifyGoogleIdToken } from './auth.js';
import { invalidateState, loadState, requireUser, resolveUser } from './access.js';
import { setupSystem } from './setup.js';
import { addUser, listUsers, updateUser } from './api/users.js';
import { getSettings, saveSettings } from './api/settings.js';
import { addStudents, listStudents, updateStudent } from './api/students.js';
import { getExamData } from './api/examdata.js';
import { backup, exportCsv, listLogs, muatSemulaCache } from './api/export.js';
import { commitTahun, previewTahun } from './api/year.js';
import { getHistory } from './api/sejarah.js';
import { createExam, deleteExam, getMarks, imporSejarah, listExams, saveComments, saveMarks, updateExam } from './api/exams.js';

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

// Had kasar per isolate sahaja (best effort). Had sebenar: Cloudflare Rate Limiting rules.
const loginHits = new Map();
function rateLimited(ip, now = Date.now()) {
  const arr = (loginHits.get(ip) || []).filter((t) => now - t < 60_000);
  arr.push(now);
  loginHits.set(ip, arr);
  return arr.length > 10;
}

function checkOrigin(request, url) {
  if (request.headers.get('Origin') !== url.origin) throw new HttpError(403, 'Origin tidak dibenarkan', 'ORIGIN');
}

function sheetsHint(e) {
  if (e.status === 403) return 'Sheet belum dishare kepada email service account sebagai Editor, atau Sheets API belum di-enable.';
  if (e.status === 404) return 'SHEET_ID salah atau Sheet tak boleh diakses.';
  return undefined;
}

/** deps dipakai untuk ujian: fetchFn, sleep, now(), verifyIdToken */
export function makeHandler(deps = {}) {
  const nowMs = () => (deps.now ? deps.now() : Date.now());
  const verifyIdToken = deps.verifyIdToken || ((tok, env) => verifyGoogleIdToken(tok, env));

  async function route(request, env, url) {
    const { pathname: p } = url;
    const m = request.method;
    if (m !== 'GET' && m !== 'HEAD') checkOrigin(request, url);
    const now = nowMs();
    const dbOpts = { fetchFn: deps.fetchFn, sleep: deps.sleep, now: deps.now };
    const db = () => createDb(env, dbOpts);
    const need = (roles, opt = {}) => requireUser(request, env, db(), roles, { now, ...opt });
    const body = () => request.json().catch(() => ({}));

    if (p === '/api/config' && m === 'GET') return json({ client_id: env.GOOGLE_CLIENT_ID || '' });

    if (p === '/api/login' && m === 'POST') {
      if (rateLimited(request.headers.get('CF-Connecting-IP') || 'x')) throw new HttpError(429, 'Terlalu banyak percubaan, cuba sebentar lagi');
      const payload = await verifyIdToken((await body()).credential, env);
      const email = String(payload.email).toLowerCase();
      const state = await loadState(env, db(), { fresh: true, now });
      const user = resolveUser(env, state, email);
      if (!user) throw new HttpError(403, 'Email ini tidak dibenarkan. Hubungi admin sekolah.', 'DITOLAK');
      const token = await signSession(email, env, now);
      return json({ email, nama: user.nama, role: user.role, setup_selesai: state.setup }, 200, { 'Set-Cookie': sessionCookie(token) });
    }

    if (p === '/api/logout' && m === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': clearCookie() });

    if (p === '/api/me' && m === 'GET') {
      const u = await need(['ADMIN', 'GURU'], { allowPreSetup: true });
      return json({ email: u.email, nama: u.nama, role: u.role, setup_selesai: u.setup_selesai });
    }

    if (p === '/api/setup' && m === 'POST') {
      const u = await need(['ADMIN'], { allowPreSetup: true });
      if (u.email !== String(env.ADMIN_EMAIL || '').toLowerCase()) throw new HttpError(403, 'Hanya ADMIN_EMAIL boleh run setup', 'DITOLAK');
      const report = await setupSystem(db(), env, { now: new Date(now) });
      await invalidateState(env);
      return json({ ok: true, report, oleh: u.email });
    }

    if (p === '/api/users') {
      const u = await need(['ADMIN']);
      if (m === 'GET') return json({ users: await listUsers(db()) });
      if (m === 'POST' || m === 'PUT') {
        const nowIso = new Date(now).toISOString();
        const out = m === 'POST' ? await addUser(db(), u.email, await body(), nowIso) : await updateUser(db(), u.email, await body(), nowIso);
        await invalidateState(env);
        return json({ user: out }, m === 'POST' ? 201 : 200);
      }
    }

    if (p === '/api/settings' && m === 'GET') {
      const u = await need(['ADMIN', 'GURU']);
      return json(await getSettings(env, db(), { now, fresh: u.role === 'ADMIN' }));
    }

    const sm = p.match(/^\/api\/settings\/([a-z]+)$/);
    if (sm && m === 'PUT') {
      const u = await need(['ADMIN']);
      await saveSettings(env, db(), sm[1], await body(), u.email, new Date(now).toISOString());
      return json({ ok: true, ...(await getSettings(env, db(), { now, fresh: true })) });
    }

    if (p === '/api/students') {
      const u = await need(['ADMIN']);
      const nowIso = new Date(now).toISOString();
      if (m === 'GET') return json(await listStudents(db(), url.searchParams.get('tahun')));
      if (m === 'POST' || m === 'PUT') {
        const out = m === 'POST' ? await addStudents(env, db(), u.email, await body(), nowIso) : await updateStudent(env, db(), u.email, await body(), nowIso);
        return json({ ok: true, ...out }, m === 'POST' ? 201 : 200);
      }
    }

    if (p === '/api/exams') {
      const u = await need(['ADMIN', 'GURU']);
      const admin = u.role === 'ADMIN';
      if (m === 'GET') return json(await listExams(env, db(), { admin, now }));
      if (!admin) throw new HttpError(403, 'Tiada kebenaran', 'DITOLAK');
      const nowIso = new Date(now).toISOString();
      const b = await body();
      if (m === 'POST') return json({ ok: true, ...(await createExam(env, db(), u.email, b, nowIso)) }, 201);
      if (m === 'PUT') return json({ ok: true, ...(await updateExam(env, db(), u.email, b, nowIso)) });
      if (m === 'DELETE') return json({ ok: true, ...(await deleteExam(env, db(), u.email, b, nowIso)) });
    }

    if (p === '/api/import-sejarah' && m === 'POST') { const u = await need(['ADMIN']); return json({ ok: true, ...(await imporSejarah(env, db(), u.email, await body(), new Date(now).toISOString())) }, 201); }

    const dt = p.match(/^\/api\/exams\/([A-Za-z0-9_]+)\/data$/);
    if (dt && m === 'GET') {
      const u = await need(['ADMIN', 'GURU']);
      return json(await getExamData(env, db(), dt[1], { admin: u.role === 'ADMIN', now }));
    }

    const cm = p.match(/^\/api\/exams\/([A-Za-z0-9_]+)\/comments$/);
    if (cm && m === 'PUT') {
      const u = await need(['ADMIN']);
      return json({ ok: true, ...(await saveComments(env, db(), u.email, cm[1], await body(), new Date(now).toISOString())) });
    }

    const hs = p.match(/^\/api\/students\/([A-Za-z0-9]+)\/history$/);
    if (hs && m === 'GET') {
      const u = await need(['ADMIN', 'GURU']);
      return json(await getHistory(env, db(), hs[1], { admin: u.role === 'ADMIN', now }));
    }

    if (p === '/api/year/preview' && m === 'POST') { await need(['ADMIN']); return json(await previewTahun(db())); }
    if (p === '/api/year/commit' && m === 'POST') { const u = await need(['ADMIN']); return json({ ok: true, ...(await commitTahun(env, db(), u.email, await body(), new Date(now).toISOString())) }); }
    const ex = p.match(/^\/api\/export\/([A-Za-z0-9_-]+)$/);
    if (ex && m === 'GET') { await need(['ADMIN']); return exportCsv(env, db(), ex[1], { now }); }
    if (p === '/api/backup' && m === 'POST') { const u = await need(['ADMIN']); return backup(env, db(), u.email, new Date(now).toISOString()); }
    if (p === '/api/logs' && m === 'GET') { await need(['ADMIN']); const q = url.searchParams; return json(await listLogs(db(), { q: q.get('q') || '', tindakan: q.get('tindakan') || '', offset: q.get('offset'), limit: q.get('limit') })); }
    if (p === '/api/cache/refresh' && m === 'POST') { const u = await need(['ADMIN']); return json({ ok: true, ...(await muatSemulaCache(env, db(), u.email, await body(), new Date(now).toISOString())) }); }

    const mk = p.match(/^\/api\/exams\/([A-Za-z0-9_]+)\/marks$/);
    if (mk) {
      const u = await need(['ADMIN']);
      if (m === 'GET') return json(await getMarks(db(), mk[1]));
      if (m === 'PUT') return json({ ok: true, ...(await saveMarks(env, db(), u.email, mk[1], await body(), new Date(now).toISOString())) });
    }

    throw new HttpError(404, 'Tidak dijumpai');
  }

  return async function fetch(request, env) {
    const url = new URL(request.url);
    let res;
    if (url.pathname.startsWith('/api/')) {
      try {
        res = await route(request, env, url);
      } catch (e) {
        if (e instanceof HttpError) res = json({ mesej: e.message, kod: e.kod, ...(e.ralat ? { ralat: e.ralat } : {}), ...(e.bil_ganti ? { bil_ganti: e.bil_ganti } : {}) }, e.status);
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
  };
}

export default { fetch: makeHandler() };
