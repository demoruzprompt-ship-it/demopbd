export async function api(path, { method = 'GET', body } = {}) {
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
    // Sesi tamat atau akaun dinyahaktif: kembali ke S-01 (AFD seksyen 6)
    if (res.status === 401 || data?.kod === 'DITOLAK') window.dispatchEvent(new CustomEvent('sesi-tamat'));
    throw e;
  }
  return data;
}
