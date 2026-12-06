#!/usr/bin/env node
// Smoke test for a live SAPS Sekolah deployment. No credentials needed; it only makes unauthenticated requests.
// Usage: node semak-deploy.mjs https://saps-xyz.account.workers.dev
const base = (process.argv[2] || '').replace(/\/+$/, '');
if (!/^https?:\/\//.test(base)) { console.error('Usage: node semak-deploy.mjs <https://worker-url>'); process.exit(2); }

const hasil = [];
const semak = async (nama, fn, { amaran = false } = {}) => {
  try { const ok = await fn(); hasil.push({ nama, status: ok === true ? 'LULUS' : amaran ? 'AMARAN' : 'GAGAL', info: ok === true ? '' : String(ok) }); }
  catch (e) { hasil.push({ nama, status: amaran ? 'AMARAN' : 'GAGAL', info: e.message }); }
};
const get = (p, opt = {}) => fetch(base + p, { redirect: 'manual', ...opt });

await semak('Halaman utama dipaparkan (200, HTML)', async () => { const r = await get('/'); return r.status === 200 && (r.headers.get('content-type') || '').includes('text/html') ? true : `status ${r.status}`; });
await semak('Header keselamatan (CSP frame-ancestors none, nosniff)', async () => {
  const r = await get('/'); const csp = r.headers.get('content-security-policy') || '';
  return /frame-ancestors 'none'/.test(csp) && r.headers.get('x-content-type-options') === 'nosniff' ? true : `CSP="${csp.slice(0, 80)}"`;
});
await semak('/api/config memulangkan GOOGLE_CLIENT_ID', async () => { const r = await get('/api/config'); const j = await r.json(); return j.client_id && j.client_id.endsWith('.apps.googleusercontent.com') ? true : 'client_id kosong atau bukan format Google'; });
for (const p of ['/api/me', '/api/settings', '/api/exams', '/api/users']) {
  await semak(`${p} tanpa sesi ditolak (401/403/405)`, async () => { const r = await get(p); return [401, 403, 405].includes(r.status) ? true : `status ${r.status}: data terdedah?`; });
}
for (const p of ['/api/exams', '/api/backup']) {
  await semak(`POST ${p} tanpa Origin/sesi ditolak`, async () => { const r = await get(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); return [401, 403].includes(r.status) ? true : `status ${r.status}`; });
}
await semak('Fail font dihos sendiri', async () => { const r = await get('/fonts/jakarta-latin.woff2'); return r.status === 200 ? true : `status ${r.status}`; });
await semak('Halaman diagnostik /test-signin.html telah dibuang', async () => { const r = await get('/test-signin.html'); return r.status === 404 ? true : `masih ada (status ${r.status}); buang sebelum go-live`; }, { amaran: true });
await semak('Kandungan tidak mendedahkan kunci (cari BEGIN PRIVATE KEY)', async () => { const t = await (await get('/')).text(); return /BEGIN PRIVATE KEY/.test(t) ? 'KUNCI TERDEDAH' : true; });

const lebar = Math.max(...hasil.map((h) => h.nama.length));
for (const h of hasil) console.log(`${h.status.padEnd(7)} ${h.nama.padEnd(lebar)}  ${h.info}`);
const gagal = hasil.filter((h) => h.status === 'GAGAL').length;
console.log(`\n${hasil.length - gagal}/${hasil.length} lulus${hasil.some((h) => h.status === 'AMARAN') ? ', ada amaran' : ''}.`);
process.exit(gagal ? 1 : 0);
