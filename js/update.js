// Versión de la app y aviso de actualización.
// En cada publicación: subir APP_VERSION y "v" en version.json (mismo número).
export const APP_VERSION = '10.57';

let banner = null;

export async function updateApp() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
    const keys = (await window.caches?.keys()) || [];
    await Promise.all(keys.filter((k) => k.startsWith('spacesuite-')).map((k) => caches.delete(k)));
    // Refresca los archivos guardados por el navegador antes de recargar
    const own = performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .filter((u) => u.startsWith(location.origin) && /\.(js|css)(\?|$)/.test(u));
    await Promise.all(['/', ...own].map((u) => fetch(u, { cache: 'reload' }).catch(() => {})));
  } catch {
    // aunque falle la limpieza, se recarga
  }
  window.location.reload();
}

function showBanner() {
  if (banner) return;
  banner = document.createElement('button');
  banner.type = 'button';
  banner.className = 'ss-update-banner';
  banner.textContent = 'Hay una versión nueva · Toca para actualizar';
  banner.addEventListener('click', () => {
    banner.disabled = true;
    banner.textContent = 'Actualizando…';
    updateApp();
  });
  document.body.appendChild(banner);
}

async function checkVersion() {
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    const data = await res.json();
    if (data.v && data.v !== APP_VERSION) showBanner();
  } catch {
    // sin red: se revisa después
  }
}

export function startUpdateWatch() {
  checkVersion();
  window.setInterval(checkVersion, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkVersion();
  });
}
