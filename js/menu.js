// Menú de la portada (arriba a la izquierda, frente a las banderas)
const host = document.getElementById('landing-screen');
const USER_KEY = 'spacesuite_user_v2';

const ITEMS = [
  { icon: '<path d="M3 7h12v10H3zM15 11l6-4v10l-6-4z"/>', go: 'video', label: 'Videollamada' },
  { icon: '<path d="M10 4L8 20M16 4l-2 16M5 9h15M4 15h15"/>', go: 'code', label: 'Unirme con código' },
  { icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>', go: 'login', label: 'Iniciar sesión / Crear cuenta', guest: true },
  { icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>', go: 'home', label: 'Mi cuenta', user: true },
  { icon: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v4"/>', go: 'plans', label: 'Quiero un plan' },
  { sep: true },
  { icon: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-4 3-5.5 6.500-5.500s5.500 1.500 6.500 5.500M16 5a3.500 3.500 0 0 1 0 6.500M18 15c2 1 3 2.500 3.500 5"/>', href: '/men/', label: 'MEN•SUITE' },
  { icon: '<circle cx="10" cy="8" r="4"/><path d="M3 21c1-4 3-6 7-6 2 0 3 .5 4 1.500M18 13v8M14 17h8"/>', href: '/men/#registro', label: 'Registro como modelo' },
  { sep: true },
  { icon: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.600 13.500l6.800 4M15.400 6.500l-6.800 4"/>', press: 'btn-share-app', label: 'Compartir app' },
  { icon: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', press: 'btn-install-app', label: 'Instalar app', install: true },
  { icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', href: 'mailto:hola.spacesuite@protonmail.com?subject=SPACE%20SUITE', label: 'Ayuda y contacto' },
  { icon: '<path d="M10 4H5v16h5M14 8l4 4-4 4M9 12h9"/>', press: 'btn-logout', label: 'Cerrar sesión', user: true },
];

const CSS = `
#landing-screen #btn-share-app, #landing-screen #btn-logout { display: none !important; }
#landing-screen:has(#landing-actions[hidden]) #ss-menu-btn { display: none; }
body #landing-screen > #ss-menu-btn { position: absolute; z-index: 30; top: calc(10px + env(safe-area-inset-top, 0px)); left: 10px; width: 48px; height: 48px; display: flex; align-items: center; justify-content: center; border-radius: 999px; border: 1px solid rgba(90, 118, 238, 0.6); background: rgba(3, 5, 12, 0.82); color: #fff; cursor: pointer; }
body #landing-screen > #ss-menu { position: absolute; inset: 0; z-index: 40; background: rgba(0, 0, 0, 0.62); }
#ss-menu nav { position: absolute; top: 0; bottom: 0; left: 0; width: min(82vw, 320px); overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; box-sizing: border-box; padding: calc(12px + env(safe-area-inset-top, 0px)) 12px calc(16px + env(safe-area-inset-bottom, 0px)); background: #05060b; border-right: 1px solid rgba(90, 118, 238, 0.4); animation: ssMenu 0.22s ease; }
#ss-menu nav > * { flex: none; }
#ss-menu nav a, #ss-menu nav button { display: flex; align-items: center; min-height: 48px; gap: 14px; padding: 0 12px; border: 0; border-radius: 12px; background: transparent; color: #fff !important; font: 500 0.95rem 'Plus Jakarta Sans', sans-serif !important; text-align: left; text-decoration: none; cursor: pointer; }
#ss-menu nav a:active, #ss-menu nav button:active { background: #1f3fd1; }
#ss-menu nav .x { align-self: flex-start; }
#ss-menu nav hr { width: 100%; border: 0; border-top: 1px solid rgba(255, 255, 255, 0.12); margin: 8px 0; }
@keyframes ssMenu { from { transform: translateX(-100%); } }
@media (prefers-reduced-motion: reduce) { #ss-menu nav { animation: none; } }
`;

let menu = null;

function close() {
  if (!menu) return false;
  menu.remove();
  menu = null;
  document.getElementById('ss-menu-btn')?.setAttribute('aria-expanded', 'false');
  return true;
}

function run(item) {
  close();
  if (item.press) return document.getElementById(item.press)?.click();
  // Cierra la portada (con su sonido) y le pide la pantalla a la app
  document.getElementById('btn-enter-suite')?.click();
  window.dispatchEvent(new CustomEvent('spacesuite:menu', { detail: item.go }));
}

function open() {
  let logged = false;
  try { logged = Boolean(localStorage.getItem(USER_KEY)); } catch (_) {}
  menu = document.createElement('div');
  menu.id = 'ss-menu';
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Menú');
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'x';
  x.setAttribute('aria-label', 'Cerrar menú');
  x.textContent = '✕';
  x.addEventListener('click', close);
  nav.append(x);
  for (const item of ITEMS) {
    if (item.sep) { nav.append(document.createElement('hr')); continue; }
    if ((item.user && !logged) || (item.guest && logged)) continue;
    if (item.install && !window.__PWA_PROMPT__) continue;
    const el = document.createElement(item.href ? 'a' : 'button');
    el.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${item.icon}</svg>`;
    const txt = document.createElement('span');
    txt.textContent = item.label;
    el.append(txt);
    if (item.href) {
      el.href = item.href;
      if (item.blank) { el.target = '_blank'; el.rel = 'noopener'; }
      el.addEventListener('click', () => setTimeout(close, 0));
    } else {
      el.type = 'button';
      el.addEventListener('click', (e) => { e.stopPropagation(); run(item); });
    }
    nav.append(el);
  }
  // Deslizar el panel hacia la izquierda también lo cierra
  let start = null;
  menu.addEventListener('touchstart', (e) => { start = e.touches[0]; e.stopPropagation(); }, { passive: true });
  menu.addEventListener('touchend', (e) => {
    e.stopPropagation();
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    start = null;
    if (dx < -60 && Math.abs(dx) > Math.abs(dy)) close();
  });
  menu.append(nav);
  menu.addEventListener('click', (e) => { if (e.target === menu) close(); });
  host.append(menu);
  document.getElementById('ss-menu-btn').setAttribute('aria-expanded', 'true');
}

if (host) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const btn = document.createElement('button');
  btn.id = 'ss-menu-btn';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Menú');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  btn.addEventListener('click', open);
  host.append(btn);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
}

export const closeMenu = close;
