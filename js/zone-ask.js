// Pide una sola vez desde dónde entra. Con permiso, el teléfono da la ubicación solo para saber ciudad, estado y país;
// las coordenadas no se mandan a nuestro servidor ni se guardan. Sin permiso, la persona escribe ciudad o código postal.
const ESTADOS = ['Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas', 'Chihuahua', 'Ciudad de México', 'Coahuila', 'Colima', 'Durango', 'Estado de México', 'Guanajuato', 'Guerrero', 'Hidalgo', 'Jalisco', 'Michoacán', 'Morelos', 'Nayarit', 'Nuevo León', 'Oaxaca', 'Puebla', 'Querétaro', 'Quintana Roo', 'San Luis Potosí', 'Sinaloa', 'Sonora', 'Tabasco', 'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas', 'Fuera de México'];
const BOTON = 'padding:13px;border:0;border-radius:12px;background:#1f3fd1;color:#fff;font:600 1rem system-ui';
const CAMPO = 'padding:12px;border-radius:12px;border:1px solid #2a3350;background:#0b101d;color:#fff;font:400 1rem system-ui;width:100%;box-sizing:border-box';

// Termina cuando la pantalla se cierra (o si no hace falta mostrarla)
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
  let close;
  const closed = new Promise((resolve) => (close = resolve));
  const done = () => {
    try {
      localStorage.setItem(key, '1');
    } catch {
      // nada que guardar
    }
    el.remove();
    close();
  };
  el.id = 'zone-ask';
  el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.82)';
  el.innerHTML = `<form role="dialog" aria-modal="true" aria-label="Tu ciudad" style="display:grid;gap:12px;width:min(100%,380px);padding:22px;border-radius:22px;background:#04050a;border:1px solid #1f3fd1;color:#fff;font:400 .9rem system-ui">
    <b style="font-size:1.15rem">¿Desde dónde entras?</b>
    <button type="button" data-gps style="${BOTON}">Usar mi ubicación</button>
    <div data-manual hidden style="display:grid;gap:12px">
      <select name="estado" style="${CAMPO}"><option value="">Estado</option>${ESTADOS.map((e) => `<option>${e}</option>`).join('')}</select>
      <input name="ciudad" maxlength="40" placeholder="Ciudad o código postal" style="${CAMPO}" />
      <button type="submit" style="${BOTON}">Guardar</button>
    </div>
    <small role="status" style="color:#aab4d0"></small>
  </form>`;
  const status = el.querySelector('[role="status"]');
  const gps = el.querySelector('[data-gps]');
  const manual = () => {
    gps.hidden = true;
    el.querySelector('[data-manual]').style.display = 'grid';
    status.textContent = '';
  };
  el.querySelector('[data-manual]').style.display = 'none';
  el.querySelector('[data-manual]').hidden = false;
  const save = async (body) => {
    const res = await fetch('/api/auth/zone', { method: 'POST', headers, body: JSON.stringify({ ...body, visible: true }) });
    if (!res.ok) throw new Error('no guardó');
    done();
  };
  gps.addEventListener('click', () => {
    if (!navigator.geolocation) return manual();
    gps.disabled = true;
    status.textContent = 'Buscando…';
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${coords.latitude}&longitude=${coords.longitude}&localityLanguage=es`;
          const r = await fetch(url);
          if (!r.ok) throw new Error('sin respuesta');
          const g = await r.json();
          const estado = g.principalSubdivision || g.countryName;
          if (!estado) throw new Error('sin ciudad');
          await save({ estado, municipio: g.city || g.locality || '', pais: g.countryName || '', origen: 'telefono' });
        } catch {
          manual();
        }
      },
      manual,
      { timeout: 10000, maximumAge: 600000 },
    );
  });
  el.querySelector('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const data = new FormData(ev.target);
    const estado = String(data.get('estado'));
    const municipio = String(data.get('ciudad')).trim();
    if (!estado || municipio.length < 2) {
      status.textContent = 'Elige tu estado y escribe tu ciudad o código postal.';
      return;
    }
    try {
      await save({ estado, municipio, pais: estado === 'Fuera de México' ? '' : 'México', origen: 'escrita' });
    } catch {
      status.textContent = 'No se pudo guardar. Intenta de nuevo.';
    }
  });
  document.body.appendChild(el);
  return closed;
}
