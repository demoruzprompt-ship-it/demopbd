import { h, kosong } from '../ui.js';

// Skrin yang dibina pada fasa kemudian. `analisis` = skrin yang papar keadaan kosong rasmi (AFD seksyen 6).
export function placeholderView(root, { kod, tajuk, fasa, analisis }) {
  root.replaceChildren(
    h('h1', {}, tajuk),
    h('div', { class: 'kad' }, kosong(analisis ? 'Belum ada markah untuk peperiksaan ini' : 'Skrin ini belum tersedia'), h('p', { class: 'muted' }, `${kod} dibina pada ${fasa}.`)),
  );
}
