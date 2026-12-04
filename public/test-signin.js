const hasil = document.getElementById('hasil');
function tunjuk(teks, jenis) {
  hasil.textContent = teks;
  hasil.className = `status ${jenis}`;
  hasil.hidden = false;
}
function domain(email) {
  return String(email).split('@')[1] || '';
}
async function mula() {
  const { client_id } = await (await fetch('/api/config')).json();
  if (!client_id) return tunjuk('GOOGLE_CLIENT_ID belum ditetapkan.', 'bad');
  google.accounts.id.initialize({
    client_id,
    callback: (resp) => {
      // Hanya baca payload untuk paparan. Pengesahan sebenar dibuat server di /api/login.
      const p = JSON.parse(atob(resp.credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      tunjuk(`LULUS: Google beri token untuk domain "${domain(p.email)}" (email_verified: ${p.email_verified}). Catat keputusan ini.`, 'ok');
    },
  });
  google.accounts.id.renderButton(document.getElementById('gbtn'), { theme: 'outline', size: 'large' });
}
if (window.google?.accounts) mula();
else window.addEventListener('load', mula);
