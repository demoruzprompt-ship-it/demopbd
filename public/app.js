const $ = (id) => document.getElementById(id);

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok) {
    const e = new Error(data?.mesej || `Ralat ${res.status}`);
    e.status = res.status;
    e.data = data;
    throw e;
  }
  return data;
}

function msg(el, teks, jenis) {
  el.textContent = teks;
  el.className = `status ${jenis}`;
  el.hidden = !teks;
}

function senarai(tajuk, items) {
  if (!items.length) return null;
  const frag = document.createDocumentFragment();
  const h = document.createElement('strong');
  h.textContent = tajuk;
  const ul = document.createElement('ul');
  ul.className = 'senarai';
  for (const t of items) {
    const li = document.createElement('li');
    li.textContent = t;
    ul.appendChild(li);
  }
  frag.append(h, ul);
  return frag;
}

function papar(report) {
  const box = $('setup-laporan');
  box.replaceChildren();
  const seed = Object.entries(report.seed_ditambah).map(([k, n]) => `${k}: ${n} baris`);
  for (const f of [
    senarai('Tab dicipta', report.tab_dibuat),
    senarai('Tab sedia ada', report.tab_sedia_ada),
    senarai('Data asas ditambah', seed),
    senarai('Amaran', report.amaran),
  ]) if (f) box.appendChild(f);
  box.hidden = false;
}

async function tunjukSetup() {
  $('s01').hidden = true;
  $('s02').hidden = false;
  const me = await api('/api/me');
  $('emel').textContent = me.email;
  if (me.setup_selesai) {
    msg($('setup-msg'), 'Setup sudah siap. Anda boleh jalankan semula dengan selamat jika perlu.', 'ok');
    $('btn-setup').textContent = 'Jalankan semula Setup';
  }
}

async function onCredential(resp) {
  msg($('s01-msg'), '', 'bad');
  try {
    await api('/api/login', { method: 'POST', body: { credential: resp.credential } });
    await tunjukSetup();
  } catch (e) {
    msg($('s01-msg'), e.message, 'bad');
  }
}

$('btn-setup').addEventListener('click', async () => {
  const b = $('btn-setup');
  b.disabled = true;
  msg($('setup-msg'), 'Sedang setup, sila tunggu...', 'warn');
  try {
    const r = await api('/api/setup', { method: 'POST' });
    papar(r.report);
    msg($('setup-msg'), r.report.setup_selesai ? 'Setup siap.' : 'Setup tak lengkap, lihat amaran di bawah.', r.report.setup_selesai ? 'ok' : 'warn');
  } catch (e) {
    const petunjuk = e.data?.petunjuk ? ` ${e.data.petunjuk}` : '';
    msg($('setup-msg'), `${e.message}.${petunjuk}${e.data?.butiran ? ` (${e.data.butiran})` : ''}`, 'bad');
  } finally {
    b.disabled = false;
  }
});

$('btn-keluar').addEventListener('click', async () => {
  await api('/api/logout', { method: 'POST' }).catch(() => {});
  location.reload();
});

async function init() {
  const { client_id } = await api('/api/config');
  if (!client_id) return msg($('s01-msg'), 'GOOGLE_CLIENT_ID belum ditetapkan.', 'bad');
  try {
    await tunjukSetup(); // sesi masih sah
    return;
  } catch {}
  const mula = () => {
    google.accounts.id.initialize({ client_id, callback: onCredential });
    google.accounts.id.renderButton($('gbtn'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'ms' });
  };
  if (window.google?.accounts) mula();
  else window.addEventListener('load', mula);
}
init();
