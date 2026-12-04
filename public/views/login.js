import { h } from '../ui.js';
import { api } from '../api.js';

// S-01
export function loginView(root, { onLogin }) {
  const mesej = h('div', { class: 'status bad', hidden: true, role: 'alert' });
  root.replaceChildren(
    h('div', { class: 'login' }, h('div', { class: 'kad' }, h('h1', {}, 'SAPS Sekolah'), h('p', { class: 'muted' }, 'Log masuk menggunakan akaun Google yang didaftarkan oleh admin sekolah.'), h('div', { id: 'gbtn' }), mesej)),
  );
  const papar = (t) => {
    mesej.textContent = t;
    mesej.hidden = !t;
  };
  async function mula() {
    let cfg;
    try {
      cfg = await api('/api/config');
    } catch (e) {
      return papar(e.message);
    }
    if (!cfg.client_id) return papar('GOOGLE_CLIENT_ID belum ditetapkan.');
    const init = () => {
      google.accounts.id.initialize({
        client_id: cfg.client_id,
        callback: async (resp) => {
          papar('');
          try {
            await api('/api/login', { method: 'POST', body: { credential: resp.credential } });
            onLogin();
          } catch (e) {
            papar(e.message);
          }
        },
      });
      google.accounts.id.renderButton(document.getElementById('gbtn'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'ms' });
    };
    if (window.google?.accounts) init();
    else window.addEventListener('load', init, { once: true });
  }
  mula();
}
