// Panel Administrador: quién está dentro, movimientos, mapa por ciudad y estadísticas de uso
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const when = (ts) => new Date(ts).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const mins = (v) => Math.max(1, Math.round(((v.leftAt || Date.now()) - v.joinedAt) / 60_000));
const place = (v) => [v.city, v.country].filter(Boolean).join(', ') || 'Ciudad no disponible';
const row = (label, value) => `<div class="adm-row"><span>${label}</span><b>${value}</b></div>`;
const count = (list, key) => [...list.reduce((m, v) => m.set(key(v), (m.get(key(v)) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
const inside = (visits) => visits.filter((v) => !v.leftAt);

export function peopleHtml(visits, code, users, planOf) {
  return inside(visits)
    .filter((v) => v.code === code)
    .map((v) => {
      const u = users.find((x) => x.email === v.email);
      const p = u ? planOf(u) : null;
      return `<div class="adm-row"><span>${esc(v.name)}${v.away ? ' (ausente)' : ''}</span><b>${p ? esc(p.name || 'Sin plan') : 'Invitado'}</b></div>
        <small>desde ${esc(when(v.joinedAt))} · ${esc(place(v))} · ${esc(v.device)}</small>`;
    })
    .join('');
}

export function movesHtml(visits) {
  if (!visits.length) return '<div class="admin-empty">Aún no hay movimientos. Se anotan desde esta versión.</div>';
  return visits
    .slice(0, 100)
    .map(
      (v) => `<div class="admin-card adm-user" data-find="${esc(`${v.name} ${v.email} ${v.code} ${v.city}`.toLowerCase())}">
        <b>${esc(v.name)} · Sala ${esc(v.code)}</b>
        ${v.email ? `<small class="adm-mail">${esc(v.email)}</small>` : ''}
        <small>Entró ${esc(when(v.joinedAt))} · ${v.leftAt ? `salió ${esc(when(v.leftAt))}` : '<span class="adm-ok">sigue dentro</span>'}</small>
        <small>${mins(v)} min · ${v.reconnects} reconexiones · ${esc(place(v))} · ${esc(v.device)}</small>
      </div>`,
    )
    .join('');
}

const SIZE = 300;
const pixel = (lat, lon, z) => {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  const world = 256 * 2 ** z;
  return [((lon + 180) / 360) * world, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world];
};

export function mapHtml(visits) {
  const now = inside(visits).filter((v) => v.lat !== null);
  if (!now.length) return '<div class="admin-empty">Nadie conectado con ubicación por ahora.</div>';
  let z = 10;
  let pts;
  for (; z > 1; z--) {
    pts = now.map((v) => pixel(v.lat, v.lon, z));
    if ([0, 1].every((i) => Math.max(...pts.map((p) => p[i])) - Math.min(...pts.map((p) => p[i])) < SIZE - 60)) break;
  }
  pts = now.map((v) => pixel(v.lat, v.lon, z));
  const [left, top] = [0, 1].map((i) => (Math.max(...pts.map((p) => p[i])) + Math.min(...pts.map((p) => p[i]))) / 2 - SIZE / 2);
  let tiles = '';
  for (let x = Math.floor(left / 256); x * 256 < left + SIZE; x++)
    for (let y = Math.floor(top / 256); y * 256 < top + SIZE; y++)
      if (y >= 0 && y < 2 ** z)
        tiles += `<img alt="" src="https://tile.openstreetmap.org/${z}/${((x % 2 ** z) + 2 ** z) % 2 ** z}/${y}.png" style="left:${Math.round(x * 256 - left)}px;top:${Math.round(y * 256 - top)}px">`;
  const dots = pts.map((p, i) => `<i title="${esc(now[i].name)}" style="left:${Math.round(p[0] - left)}px;top:${Math.round(p[1] - top)}px"></i>`).join('');
  return `<div class="adm-map">${tiles}${dots}</div><small class="adm-map-credit">Ciudad aproximada · © OpenStreetMap</small>
    <div class="admin-card adm-user">${count(now, place).map(([k, n]) => row(esc(k), n)).join('')}</div>`;
}

export function statsHtml(visits, users, planOf) {
  if (!users) return '';
  const week = visits.filter((v) => v.joinedAt > Date.now() - 7 * 86_400_000);
  const block = (title, rows) => `<div class="admin-card adm-user"><b>${title}</b>${rows || row('Sin datos todavía', '')}</div>`;
  const top = (key, n = 5) => count(week, key).slice(0, n).map(([k, c]) => row(esc(k), c)).join('');
  const total = week.reduce((a, v) => a + mins(v), 0);
  const ending = users
    .map((u) => [u, planOf(u)])
    .filter(([, p]) => p.days > 0 && p.days <= 3)
    .map(([u, p]) => row(esc(u.name), `${p.name} · ${p.days} d`))
    .join('');
  return (
    block(
      'Uso en 7 días',
      week.length
        ? row('Entradas', week.length) + row('Minutos en sala', total) + row('Promedio por entrada', `${Math.round(total / week.length)} min`) + row('Reconexiones', week.reduce((a, v) => a + v.reconnects, 0))
        : '',
    ) +
    block('Horas con más entradas', top((v) => `${String(new Date(v.joinedAt).getHours()).padStart(2, '0')}:00`, 3)) +
    block('Ciudades', top(place)) +
    block('Teléfonos', top((v) => v.device || 'Sin dato')) +
    block('Planes activos', count(users.filter((u) => planOf(u).days), (u) => planOf(u).name).map(([k, c]) => row(k, c)).join('')) +
    block('Vencen en 3 días o menos', ending)
  );
}
