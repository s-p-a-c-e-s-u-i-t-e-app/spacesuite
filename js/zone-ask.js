// Pregunta una sola vez el estado y la ciudad que la persona elige. No usa GPS ni la conexión.
const ESTADOS = ['Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas', 'Chihuahua', 'Ciudad de México', 'Coahuila', 'Colima', 'Durango', 'Estado de México', 'Guanajuato', 'Guerrero', 'Hidalgo', 'Jalisco', 'Michoacán', 'Morelos', 'Nayarit', 'Nuevo León', 'Oaxaca', 'Puebla', 'Querétaro', 'Quintana Roo', 'San Luis Potosí', 'Sinaloa', 'Sonora', 'Tabasco', 'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas', 'Fuera de México'];
const CAMPO = 'padding:12px;border-radius:12px;border:1px solid #2a3350;background:#0b101d;color:#fff;font:400 1rem system-ui;width:100%;box-sizing:border-box';

export async function askZone(user) {
  if (!user?.token || document.getElementById('zone-ask')) return;
  const key = `ss_zone_asked_${user.id || user.email || ''}`;
  try {
    if (localStorage.getItem(key)) return;
  } catch {
    // sin almacenamiento: se pregunta según lo guardado en la cuenta
  }
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` };
  try {
    const res = await fetch('/api/auth/zone', { headers });
    if (!res.ok || (await res.json()).zone?.estado) return;
  } catch {
    return;
  }
  if (document.getElementById('zone-ask')) return;
  const el = document.createElement('div');
  const done = () => {
    try {
      localStorage.setItem(key, '1');
    } catch {
      // nada que guardar
    }
    el.remove();
  };
  el.id = 'zone-ask';
  el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.82)';
  el.innerHTML = `<form role="dialog" aria-modal="true" aria-label="Tu ciudad" style="display:grid;gap:12px;width:min(100%,380px);padding:22px;border-radius:22px;background:#04050a;border:1px solid #1f3fd1;color:#fff;font:400 .9rem system-ui">
    <b style="font-size:1.15rem">¿Desde qué ciudad entras?</b>
    <span style="color:#aab4d0">Solo se usa para contar cuántas personas hay por ciudad. No usamos la ubicación de tu teléfono.</span>
    <select name="estado" required style="${CAMPO}"><option value="">Estado</option>${ESTADOS.map((e) => `<option>${e}</option>`).join('')}</select>
    <input name="ciudad" required minlength="2" maxlength="40" placeholder="Ciudad" style="${CAMPO}" />
    <small role="status" style="color:#fca5a5"></small>
    <button type="submit" style="padding:13px;border:0;border-radius:12px;background:#1f3fd1;color:#fff;font:600 1rem system-ui">Guardar</button>
    <button type="button" data-later style="padding:8px;border:0;background:none;color:#aab4d0;font:400 .9rem system-ui">Ahora no</button>
  </form>`;
  el.querySelector('[data-later]').addEventListener('click', done);
  el.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const data = new FormData(ev.target);
    const body = { estado: data.get('estado'), municipio: String(data.get('ciudad')).trim(), visible: true };
    try {
      const res = await fetch('/api/auth/zone', { method: 'POST', headers, body: JSON.stringify(body) });
      if (!res.ok) throw new Error('no guardó');
      done();
    } catch {
      el.querySelector('[role="status"]').textContent = 'No se pudo guardar. Intenta de nuevo.';
    }
  });
  document.body.appendChild(el);
}
