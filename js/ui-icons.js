// Iconos blancos y rellenos para los botones que solo tenían texto (sin emojis).
// Se ponen solos cada vez que la pantalla se vuelve a dibujar.
const S = (d) => `<svg class="ssi" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const P = (d) => S(`<path fill-rule="evenodd" d="${d}"/>`);

const enter = P('M11 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-8v-2h8V5h-8zM10 7l5 5-5 5v-4H3v-2h7z');
const exit = P('M3 5a2 2 0 0 1 2-2h8v2H5v14h8v2H5a2 2 0 0 1-2-2zm13 2 5 5-5 5v-4H9v-2h7z');
const copy = P('M8 2h11a2 2 0 0 1 2 2v13H8zM3 6h3v13h10v3H5a2 2 0 0 1-2-2z');
const invite = P('M9 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM1.5 21c.5-5 3.6-8 7.500-8s7 3 7.500 8zM17 7h2v3h3v2h-3v3h-2v-3h-3v-2h3z');
const key = P('M8 6a6 6 0 1 0 5.660 8H15v2.500h2.500V14H20v3h2.500v-6h-8.840A6 6 0 0 0 8 6zm0 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4z');
const refresh = P('M12 4a8 8 0 0 1 6 2.700V3h2v8h-8V9h5A6 6 0 1 0 18 13h2a8 8 0 1 1-8-9z');
const back = P('M11 4 3 12l8 8 1.500-1.500L7 13h14v-2H7l5.500-5.500z');
const grid = S('<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>');
const focus = S('<rect x="3" y="3" width="18" height="12" rx="2"/><rect x="3" y="17" width="5" height="4" rx="1"/><rect x="9.5" y="17" width="5" height="4" rx="1"/><rect x="16" y="17" width="5" height="4" rx="1"/>');
const wide = S('<rect x="2" y="7" width="20" height="10" rx="2"/><rect x="2" y="3" width="20" height="2" rx="1"/><rect x="2" y="19" width="20" height="2" rx="1"/>');
const auto = P('M12 3a9 9 0 0 1 8 5V5h2v7h-7v-2h3.500A7 7 0 0 0 12 5zM2 12h7v2H5.500A7 7 0 0 0 12 19v2a9 9 0 0 1-8-5v3H2z');
const land = P('M3 6h18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm2 2v8h14V8z');
const port = P('M8 1h8a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2zm0 4v14h8V5z');
const image = P('M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm1 15h14l-4.500-6-3.500 4.500-2.500-3zM8 6.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4z');
const camera = P('M8 4h8l2 3h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2zm4 5a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z');
const check = P('M9 16.500 4.500 12 2.500 14 9 20.500 21.500 8l-2-2z');
const trash = P('M9 2h6l1 2h5v2H3V4h5zM5 8h14l-1 14H6z');
const sun = S('<circle cx="12" cy="12" r="5"/><path d="M11 1h2v4h-2zm0 18h2v4h-2zM1 11h4v2H1zm18 0h4v2h-4zM4.2 5.6l1.4-1.4 2.8 2.8L7 8.4zM15.6 17l1.4-1.4 2.8 2.8-1.4 1.4zM4.2 18.4 7 15.6 8.4 17l-2.8 2.8zM15.600 7l2.8-2.8 1.400 1.400L17 8.4z"/>');
const clap = P('M2 9h20v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zm0-4 18-4 1 4-18 4z');
const moon = P('M14 2a10 10 0 1 0 8 14A8.500 8.500 0 0 1 14 2z');
const drop = P('M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z');
const screen = P('M3 4h18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 20h10v2H7z');
const people = P('M9 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm8 1a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM1 21c.5-5 4-7 8-7s7.500 2 8 7zm17 0c-.2-3-1.2-5-2.8-6.500C19 13.500 23 16 23 21z');
const bell = P('M12 2a7 7 0 0 1 7 7v5l2 3v1H3v-1l2-3V9a7 7 0 0 1 7-7zM9.500 20h5a2.500 2.500 0 0 1-5 0z');
const link = P('M9 7H7a5 5 0 0 0 0 10h4v-2.500H7a2.500 2.500 0 0 1 0-5h2zm4 0h4a5 5 0 0 1 0 10h-2v-2.500h2a2.500 2.500 0 0 0 0-5h-4zM8 11h8v2H8z');
const chat = P('M3 3h18a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H9l-6 4V4a1 1 0 0 1 0-1z');
const mirror = P('M11 2h2v20h-2zM9 5v14H2zm6 0 7 14h-7z');
const flip = P('M7 3 2 8l5 5V9h11V7H7zm10 8v4H6v2h11v4l5-5z');
const smile = P('M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM8 8a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zm8 0a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM7 14c1 2.500 2.800 3.800 5 3.800s4-1.300 5-3.800z');
const caption = P('M3 4h18a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm2 9v2h8v-2zm10 0v2h4v-2zM5 9v2h4V9zm6 0v2h8V9z');
const lock = P('M12 2a5 5 0 0 1 5 5v3h2v12H5V10h2V7a5 5 0 0 1 5-5zm0 2.500A2.500 2.500 0 0 0 9.500 7v3h5V7A2.500 2.500 0 0 0 12 4.500z');
const door = P('M5 2h14v20H5zm9 9a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z');
const phone = P('M7 1h10a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2zm0 3v15h10V4z');
const info = P('M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1 8v8h2v-8zm0-4v2.500h2V6z');
const user = P('M12 3a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zM3.500 21c.6-4.600 4.200-7 8.500-7s7.900 2.400 8.500 7z');

// El texto del botón decide su icono
const BY_TEXT = [
  [/^entrar/i, enter], [/^copiar/i, copy], [/^invitar/i, invite], [/^tu llave|^quiero mi llave/i, key],
  [/actualizar/i, refresh], [/^cerrar sesi/i, exit], [/^volver/i, back],
  [/^cuadr/i, grid], [/^destacado/i, focus], [/^panorama/i, wide], [/^auto$/i, auto], [/^horizontal/i, land], [/^vertical/i, port],
  [/^original/i, sun], [/^cine/i, clap], [/^obsidiana/i, moon], [/^[áa]mbar/i, drop],
  [/^elegir imagen/i, image], [/^(tomar|capturar) foto/i, camera], [/^guardar/i, check], [/^quitar/i, trash],
  [/^pantalla/i, screen], [/^sala de espera/i, people], [/^sala$/i, door], [/^anfitri/i, user], [/^app$/i, phone], [/^chat$/i, chat], [/^cuenta/i, user],
  [/^llenar/i, screen], [/^modo espejo/i, mirror], [/^voltear/i, flip], [/^subt/i, caption], [/^reacciones/i, smile],
  [/^participantes|^moderar/i, people], [/^copiar enlace/i, link], [/^transmitir/i, screen], [/^sonidos/i, bell],
  [/^prueba de sonido/i, bell], [/^reportar/i, info], [/^vetar/i, lock],
  [/^reconectar/i, refresh], [/^cerrar la puerta/i, lock], [/^cerrar la suite/i, exit], [/^liberar/i, screen],
  [/^compartir/i, invite], [/^foto/i, camera], [/^nombre|^perfil/i, user], [/^mensajes|^avisos/i, bell],
  [/t[ée]rminos|privacidad/i, info], [/^instalar/i, phone],
];

const TARGETS = '.cs-seg button, .suite-tabs button, .ss-opt, .row2 button, .tr-b, .tr-g, .ss-ver, .lb-card-actions button';

function decorate(el) {
  if (el.querySelector('svg.ssi') || el.matches('[data-act="google-signin"], .orb')) return;
  const t = el.querySelector('b') || el;
  const label = (t.dataset.es || t.querySelector('[data-es]')?.dataset.es || t.textContent).replace('↻', '').trim();
  // "Copiar enlace" antes que "Copiar"
  const hit = /^copiar enlace/i.test(label) ? [0, link] : BY_TEXT.find(([re]) => re.test(label));
  if (!hit) return;
  if (el.matches('[data-act="app-update"]') && el.firstChild?.nodeType === 3) el.firstChild.textContent = el.firstChild.textContent.replace('↻ ', '');
  el.insertAdjacentHTML('afterbegin', hit[1]);
}

const run = () => document.querySelectorAll(TARGETS).forEach(decorate);
let queued = false;
new MutationObserver(() => {
  if (queued) return;
  queued = true;
  queueMicrotask(() => { queued = false; run(); });
}).observe(document.body, { childList: true, subtree: true });
run();
