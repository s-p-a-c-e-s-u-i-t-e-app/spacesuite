// Vistas del panel Administrador: resumen, salas (en vivo e historial) y cuentas
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const when = (ts) =>
  ts ? new Date(ts).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// En pantalla el correo va tapado (para capturas); se ve completo al abrir la cuenta
export const maskEmail = (e) => String(e || '').replace(/^(.{1,2})[^@]*@/, '$1•••@');

export function planOf(u) {
  const days = u.passUntil > Date.now() ? Math.ceil((u.passUntil - Date.now()) / 86_400_000) : 0;
  const name = !days ? '' : u.passPeers >= 20 ? 'Deluxe' : u.passPeers >= 10 ? 'X' : 'One';
  return { days, name };
}

const badge = (p) =>
  p.days
    ? `<span class="adm-plan is-${p.name.toLowerCase()}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 10-8 10-8-10z" fill="currentColor"/></svg>${p.name} · ${plural(p.days, 'día', 'días')}</span>`
    : '';

const chips = (kind, current, list) =>
  `<div class="adm-subs">${list.map(([v, label]) => `<button type="button" class="adm-sub ${current === v ? 'on' : ''}" data-ctl="${kind}" data-value="${v}">${label}</button>`).join('')}</div>`;

export function summaryHtml(d, c, news, uptime) {
  const t = c?.totals;
  const plans = d.users.filter((u) => planOf(u).days).length;
  const fig = (label, value, go, tone) =>
    `<${go ? `button type="button" data-adm-tab="${go}"` : 'div'} class="kpi-card${tone && value > 0 ? ` is-${tone}` : ''}"><small>${label}</small><b>${value}</b></${go ? 'button' : 'div'}>`;
  return `<div class="kpi-grid">
    ${fig('Salas activas ahora', d.summary.activeRooms, 'rooms', 'ok')}
    ${fig('Personas en línea', d.summary.totalParticipants, 'rooms', 'ok')}
    ${fig('Salas abiertas hoy', t ? t.today : '…', 'rooms')}
    ${fig('Salas en 7 días', t ? t.week : '…', 'rooms')}
    ${fig('Salas en total', t ? t.rooms : '…', 'rooms')}
    ${fig('Asistencias en total', t ? t.people : '…', 'rooms')}
    ${fig('Cuentas con plan', plans, 'users')}
    ${fig('Cuentas', d.summary.registeredUsers, 'users')}
    ${fig('Reportes nuevos', news, 'reports', 'bad')}
    ${fig('Tiempo encendido', uptime)}
  </div>
  <div class="adm-btns"><button type="button" data-ctl="csv" data-value="cuentas">Descargar cuentas</button><button type="button" data-ctl="csv" data-value="salas">Descargar salas</button></div>`;
}

export function roomsHtml(rooms, c, view, dis) {
  const head = chips('view', view, [['live', `${rooms.length ? '<i class="adm-dot"></i>' : ''}En vivo (${rooms.length})`], ['past', 'Historial']]);
  if (view === 'past') {
    const list = c?.history || [];
    if (!list.length) return `${head}<div class="admin-empty">Aún no hay salas anotadas. El historial empieza con esta versión.</div>`;
    return (
      head +
      list
        .map((r) => {
          const mins = r.endedAt ? Math.max(1, Math.round((r.endedAt - r.startedAt) / 60_000)) : 0;
          return `<div class="admin-card adm-user">
            <b>Sala ${esc(r.code)}</b>
            <small>Cuenta: ${r.email ? `${esc(r.account)} · ${esc(maskEmail(r.email))}` : 'no identificada'}</small>
            <small>Anfitrión: ${esc(r.host)}</small>
            <small class="adm-pass">${plural(r.people, 'persona entró', 'personas entraron')} · máximo ${r.peak} a la vez</small>
            <small>${esc(when(r.startedAt))} · ${mins ? `duró ${mins} min` : '<span class="adm-ok">abierta</span>'}</small>
          </div>`;
        })
        .join('')
    );
  }
  if (!rooms.length) return `${head}<div class="admin-empty">Sin salas activas.</div>`;
  const act = (r, name, label, val) =>
    `<button type="button" ${dis} data-room-act="${name}" data-code="${esc(r.code)}" ${val === undefined ? '' : `data-val="${val}"`}>${label}</button>`;
  return (
    head +
    rooms
      .map(
        (r) => `<div class="admin-card adm-user">
          <b>Sala ${esc(r.code)}</b>
          <small>${esc(r.hostName)} · ${r.participants} dentro${r.waiting > 0 ? ` · ${r.waiting} esperando` : ''}</small>
          ${
            (r.people || []).length
              ? `<ul class="adm-people" style="margin:6px 0 0;padding-left:18px;font-size:0.9rem">${r.people
                  .map((p) => `<li>${esc(p.name || 'Sin nombre')}${p.role === 'host' ? ' · anfitrión' : ''}${p.account ? ' · cuenta' : ' · invitado'}</li>`)
                  .join('')}</ul>`
              : ''
          }
          <div class="adm-btns">${act(r, 'lock', r.locked ? 'Quitar candado' : 'Poner candado', !r.locked)}${act(r, 'waitingRoom', r.waitingRoom ? 'Quitar sala de espera' : 'Activar sala de espera', !r.waitingRoom)}</div>
          <div class="adm-btns">${act(r, 'muteAll', 'Silenciar a todos')}${act(r, 'endRoom', 'Terminar la sala')}</div>
        </div>`,
      )
      .join('')
  );
}

const MAILS = {
  Bienvenida: (u) => `Hola, ${u.name}: te damos la bienvenida a SpaceSuite. Entra con Google usando este correo.`,
  'Pago recibido': (u) => `Hola, ${u.name}: recibimos tu pago. Gracias.`,
  'Plan activo': (u, p) =>
    `Hola, ${u.name}: tu plan ${p.name} está activo por ${plural(p.days, 'día', 'días')}.\n\n1. Abre ${location.origin}\n2. Toca "Actualizar app". Si no ves cambios, cierra la app por completo y ábrela otra vez.\n3. Entra con Google usando este correo: ${u.email}\n4. Toca tu plan en el inicio para ver cuánto te queda.`,
};

export function usersHtml(users, c, { me, filter, open, dis }) {
  const blocked = new Set(c?.blocked || []);
  const tests = {
    all: () => true,
    plan: (u) => planOf(u).days > 0,
    free: (u) => !planOf(u).days,
    admin: (u) => u.role === 'admin',
    blocked: (u) => blocked.has(u.id),
  };
  const names = { all: 'Todas', plan: 'Con plan', free: 'Sin plan', admin: 'Admin', blocked: 'Bloqueadas' };
  const head =
    '<input type="search" class="adm-search" data-adm-search placeholder="Buscar nombre, correo o código" />' +
    chips('filter', filter, Object.keys(tests).map((k) => [k, `${names[k]} (${users.filter(tests[k]).length})`]));
  const list = users.filter(tests[filter] || tests.all);
  if (!list.length) return `${head}<div class="admin-empty">Ninguna cuenta.</div>`;
  return (
    head +
    list
      .map((u) => {
        const p = planOf(u);
        const s = c?.stats?.[u.id];
        const self = u.email.toLowerCase() === (me || '').toLowerCase();
        const data = `data-email="${esc(u.email)}"`;
        const give = (days, label) => `<button type="button" data-pass="${days}" ${data} ${dis}>${label}</button>`;
        const acc = (value, label, cls = '') => `<button type="button" class="${cls}" data-ctl="account" data-value="${value}" ${data}>${label}</button>`;
        const isOpen = open === u.email;
        const manage = !isOpen
          ? ''
          : `<div class="adm-h">1 · Dar plan<small>Se suma a lo que ya tiene</small></div>
            <div class="adm-btns">${give(1, 'One<br>1 día')}${give(7, 'X<br>7 días')}${give(30, 'Deluxe<br>30 días')}</div>
            ${p.days ? `<div class="adm-btns">${give(0, 'Quitar plan').replace('<button', '<button class="adm-danger"')}</div>` : ''}
            ${u.email.endsWith('@sin-correo.invalid') ? '<small>Entra sin correo (Telegram, Facebook o Microsoft).</small>' : `<div class="adm-h">2 · Enviar mensaje<small>Abre tu correo con el texto listo</small></div>
            <div class="adm-btns"><button type="button" data-ctl="copy" ${data}>Copiar correo</button></div>
            <div class="adm-btns">${Object.keys(MAILS)
              .filter((k) => k !== 'Plan activo' || p.days)
              .map((k) => `<a href="mailto:${esc(u.email)}?subject=${encodeURIComponent(`SpaceSuite · ${k}`)}&body=${encodeURIComponent(MAILS[k](u, p))}">${k}</a>`)
              .join('')}</div>`}
            <div class="adm-h">3 · Cuenta<small>Los botones rojos quitan acceso o borran</small></div>
            <div class="adm-btns">
              ${!u.verified ? `<button type="button" ${dis} data-user-verify="${esc(u.email)}">Verificar</button>` : ''}
              ${!self ? `<button type="button" ${dis} data-user-role="${esc(u.email)}" data-next-role="${u.role === 'admin' ? 'user' : 'admin'}">${u.role === 'admin' ? 'Quitar permiso de admin' : 'Hacer administrador'}</button>` : ''}
            </div>
            ${
              !self && u.role !== 'admin'
                ? `<div class="adm-btns">${blocked.has(u.id) ? acc('unblock', 'Desbloquear') : acc('block', 'Bloquear cuenta', 'adm-danger')}${acc('delete', 'Eliminar cuenta', 'adm-danger')}</div>`
                : ''
            }`;
        const row = (label, value) => `<div class="adm-row"><span>${label}</span><b>${value}</b></div>`;
        return `<div class="admin-card adm-user ${isOpen ? 'is-open' : ''}" data-find="${esc(`${u.name} ${u.email} ${u.suiteCode}`.toLowerCase())}">
          <div class="adm-who"><b>${esc(u.name)}</b>${badge(p) || '<span class="adm-plan">Sin plan</span>'}</div>
          <small class="adm-mail">${esc(isOpen ? u.email : maskEmail(u.email))}</small>
          ${u.role === 'admin' || blocked.has(u.id) ? `<div class="adm-tags">${u.role === 'admin' ? '<span class="admin-badge ok">Admin</span>' : ''}${blocked.has(u.id) ? '<span class="admin-badge warn">Bloqueada</span>' : ''}</div>` : ''}
          ${row('Ubicación', u.zone ? `${esc(u.zone.lugar)}${u.zone.origen === 'telefono' ? '' : ' (escrita)'}` : '—')}
          ${row('Salas abiertas', s ? s.rooms : 0)}
          ${
            isOpen
              ? row('Asistencias', s ? s.people : 0) + row('Última sala', s ? esc(when(s.last)) : '—') + row('Código', esc(u.suiteCode)) + row('Alta', esc(when(u.createdAt))) + row('Último acceso', esc(when(u.lastLoginAt)))
              : ''
          }
          <div class="adm-btns"><button type="button" class="${isOpen ? '' : 'adm-main'}" data-ctl="open" ${data}>${isOpen ? 'Cerrar opciones ▲' : 'Administrar ▼'}</button></div>
          ${manage}
        </div>`;
      })
      .join('')
  );
}

// La búsqueda oculta tarjetas sin redibujar, para no quitar el teclado
export function applySearch(root, query) {
  const input = root.querySelector('[data-adm-search]');
  if (!input) return;
  if (input.value !== query) input.value = query;
  const q = query.trim().toLowerCase();
  for (const card of root.querySelectorAll('[data-find]')) card.hidden = Boolean(q) && !card.dataset.find.includes(q);
}

// Comillas y apóstrofo evitan que un nombre se ejecute como fórmula en la hoja de cálculo
export const csvCell = (v) => {
  const s = String(v ?? '');
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export function downloadCsv(kind, d, c) {
  if (!d) return;
  const rows =
    kind === 'salas'
      ? [
          ['Sala', 'Cuenta', 'Correo', 'Anfitrión', 'Inicio', 'Fin', 'Personas', 'Máximo a la vez'],
          ...(c?.history || []).map((r) => [r.code, r.account, r.email, r.host, when(r.startedAt), when(r.endedAt), r.people, r.peak]),
        ]
      : [
          ['Nombre', 'Correo', 'Código', 'Plan', 'Días', 'Alta', 'Último acceso', 'Salas', 'Asistencias'],
          ...d.users.map((u) => {
            const p = planOf(u);
            const s = c?.stats?.[u.id];
            return [u.name, u.email, u.suiteCode, p.name || 'Sin plan', p.days, when(u.createdAt), when(u.lastLoginAt), s?.rooms || 0, s?.people || 0];
          }),
        ];
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: `spacesuite-${kind}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
