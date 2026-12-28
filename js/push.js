// Campana: avisos con sonido y vibración aun con la app cerrada
const KEY = 'ss_push';

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export function alertsOn() {
  try {
    return supported() && Notification.permission === 'granted' && localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

const toBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// Enciende o apaga la campana. Devuelve el mensaje para mostrar.
export async function toggleAlerts() {
  if (alertsOn()) {
    try {
      localStorage.removeItem(KEY);
      const reg = await navigator.serviceWorker.ready;
      await (await reg.pushManager.getSubscription())?.unsubscribe();
    } catch (_) {}
    return 'Avisos apagados';
  }
  if (!supported()) {
    return /iPhone|iPad|iPod/.test(navigator.userAgent)
      ? 'En iPhone: primero instala la app en tu pantalla de inicio'
      : 'Este navegador no permite avisos';
  }
  try {
    // El permiso se pide primero: el teléfono solo lo acepta justo al tocar
    if ((await Notification.requestPermission()) !== 'granted') return 'Permite las notificaciones en tu teléfono';
    const data = await (await fetch('/api/push/key')).json();
    if (!data.key) throw new Error('sin llave');
    const reg = await navigator.serviceWorker.ready;
    const old = await reg.pushManager.getSubscription();
    if (!old) await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(data.key) });
    localStorage.setItem(KEY, '1');
    return 'Avisos activados';
  } catch {
    return 'No se pudieron activar los avisos';
  }
}

export async function currentAlertSub() {
  if (!alertsOn()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return null;
    return { ...sub.toJSON(), lang: localStorage.getItem('spacesuite_lang') === 'en' ? 'en' : 'es' };
  } catch {
    return null;
  }
}
