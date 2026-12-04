import { test } from 'node:test';
import assert from 'node:assert/strict';
import { b64urlEncode, utf8 } from '../src/util.js';
import { _resetJwksCache, requireUser, signSession, verifyGoogleIdToken, verifySession, COOKIE } from '../src/auth.js';

const env = { GOOGLE_CLIENT_ID: 'cid', SESSION_SECRET: 's'.repeat(40), ADMIN_EMAIL: 'Admin@x.my' };

async function idToken(over = {}, kid = 'k1') {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid, alg: 'RS256' };
  const h = b64urlEncode(JSON.stringify({ alg: 'RS256', kid }));
  const p = b64urlEncode(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'cid', exp: Math.floor(Date.now() / 1000) + 600, email: 'admin@x.my', email_verified: true, ...over }));
  const sig = b64urlEncode(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, utf8(`${h}.${p}`)));
  const fetchFn = async () => new Response(JSON.stringify({ keys: [jwk] }));
  return { token: `${h}.${p}.${sig}`, fetchFn };
}

test('ID token sah diterima', async () => {
  _resetJwksCache();
  const { token, fetchFn } = await idToken();
  const p = await verifyGoogleIdToken(token, env, { fetchFn });
  assert.equal(p.email, 'admin@x.my');
});

for (const [nama, over] of [['aud salah', { aud: 'lain' }], ['iss salah', { iss: 'https://evil.com' }], ['luput', { exp: 1 }], ['email belum disahkan', { email_verified: false }]]) {
  test(`ID token ditolak: ${nama}`, async () => {
    _resetJwksCache();
    const { token, fetchFn } = await idToken(over);
    await assert.rejects(verifyGoogleIdToken(token, env, { fetchFn }), { status: 401 });
  });
}

test('ID token ditolak: tandatangan dirosakkan', async () => {
  _resetJwksCache();
  const { token, fetchFn } = await idToken();
  const rosak = token.slice(0, -4) + 'AAAA';
  await assert.rejects(verifyGoogleIdToken(rosak, env, { fetchFn }), { status: 401 });
});

test('sesi: sah, diubah suai ditolak, luput ditolak', async () => {
  const t = await signSession('Admin@x.my', env);
  assert.equal((await verifySession(t, env)).email, 'admin@x.my');
  const [b, s] = t.split('.');
  const palsu = b64urlEncode(JSON.stringify({ email: 'penyamar@x.my', exp: Date.now() + 1e6 }));
  assert.equal(await verifySession(`${palsu}.${s}`, env), null);
  assert.equal(await verifySession(t, env, Date.now() + 9 * 3600_000), null);
  assert.equal(await verifySession(t, { ...env, SESSION_SECRET: 'lain'.repeat(10) }), null);
});

test('requireUser: tiada sesi 401; ADMIN_EMAIL lulus; email lain 403', async () => {
  const req = (tok) => new Request('https://x/api', { headers: tok ? { Cookie: `${COOKIE}=${tok}` } : {} });
  await assert.rejects(requireUser(req(null), env), { status: 401 });
  const ok = await requireUser(req(await signSession('admin@x.my', env)), env);
  assert.deepEqual(ok, { email: 'admin@x.my', role: 'ADMIN' });
  await assert.rejects(requireUser(req(await signSession('lain@x.my', env)), env), { status: 403 });
});
