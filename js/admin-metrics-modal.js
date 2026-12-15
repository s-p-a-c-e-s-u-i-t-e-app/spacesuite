export function openAdminMetricsModal() {
  // Si el modal ya existe, solo lo muestra y actualiza los datos
  let modal = document.getElementById('admin-metrics-modal');
  if (!modal) {
    const html = `
      <div id="admin-metrics-modal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
        <div class="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950/95 shadow-2xl overflow-hidden text-zinc-100">
          <!-- Encabezado -->
          <div class="flex items-center justify-between border-b border-zinc-800/80 px-6 py-4 bg-zinc-900/40">
            <div>
              <h2 class="text-base font-bold tracking-wider uppercase text-white">
                Métricas del Sistema — spaceSUITE
              </h2>
              <p class="text-[11px] text-zinc-400 font-mono mt-0.5">
                ENDPOINT: /api/admin/metrics
              </p>
            </div>
            <button id="close-admin-metrics-btn" class="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold tracking-wider uppercase text-zinc-300 hover:bg-zinc-800 hover:text-white transition">
              Cerrar
            </button>
          </div>

          <!-- Cuerpo / Tabla -->
          <div id="admin-metrics-content" class="p-6">
            <div class="py-10 text-center text-xs text-zinc-400 font-mono animate-pulse">
              SINCRONIZANDO TELEMETRÍA EN TIEMPO REAL...
            </div>
          </div>

          <!-- Pie -->
          <div class="flex items-center justify-between border-t border-zinc-800/80 bg-zinc-900/30 px-6 py-3.5">
            <span class="text-[10px] font-mono text-zinc-500">
              CLOUDFLARE SFU / METERED
            </span>
            <button id="refresh-admin-metrics-btn" class="rounded-lg bg-white px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-zinc-200 transition">
              Actualizar
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', html);
    modal = document.getElementById('admin-metrics-modal');

    document.getElementById('close-admin-metrics-btn').addEventListener('click', () => {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    });

    document.getElementById('refresh-admin-metrics-btn').addEventListener('click', () => {
      fetchAndRenderMetrics();
    });
  } else {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  fetchAndRenderMetrics();
}

async function fetchAndRenderMetrics() {
  const container = document.getElementById('admin-metrics-content');
  const refreshBtn = document.getElementById('refresh-admin-metrics-btn');

  refreshBtn.disabled = true;
  refreshBtn.textContent = 'Cargando...';

  try {
    // Busca el token de sesión guardado en el navegador
    const token =
      localStorage.getItem('spacesuite_token') ||
      localStorage.getItem('auth_token') ||
      localStorage.getItem('token') ||
      '';

    const response = await fetch('/api/admin/metrics', {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    if (!response.ok) {
      throw new Error(`Acceso denegado o error del servidor (${response.status})`);
    }

    const data = await response.json();
    // Soporta tanto { ok: true, snapshot: {...} } como { activeUsers, activeRooms } directo
    const m = data.snapshot || data.metrics || data;

    const rows = [
      {
        metrica: 'Usuarios Activos Totales',
        valor: m.activeUsers ?? m.totalUsers ?? m.usersCount ?? 0,
        detalle: 'Conectados en plataforma',
        estado: 'En línea',
      },
      {
        metrica: 'Salas Activas (SS-SALA)',
        valor: m.activeRooms ?? m.roomsCount ?? m.totalRooms ?? 0,
        detalle: 'Capacidad mín. 20 usuarios',
        estado: 'Operativo',
      },
      {
        metrica: 'Emisores Transmitiendo',
        valor: m.activeBroadcasters ?? m.broadcasters ?? 0,
        detalle: 'Pantalla + Audio / Cam apagada',
        estado: 'Activo',
      },
      {
        metrica: 'Espectadores en Sala',
        valor: m.activeViewers ?? m.viewers ?? 0,
        detalle: 'Cam encendida / Mic silenciado',
        estado: 'Activo',
      },
    ];

    container.innerHTML = `
      <div class="overflow-x-auto rounded-xl border border-zinc-800">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-zinc-800 bg-zinc-900/70 text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
              <th class="py-3 px-4">Indicador</th>
              <th class="py-3 px-4 text-right">Total</th>
              <th class="py-3 px-4 hidden sm:table-cell">Configuración</th>
              <th class="py-3 px-4 text-right">Estado</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-zinc-800/70 text-sm">
            ${rows
              .map(
                (r) => `
                  <tr class="hover:bg-zinc-900/40 transition-colors">
                    <td class="py-3 px-4 font-medium text-zinc-200">${r.metrica}</td>
                    <td class="py-3 px-4 text-right font-mono text-base font-bold text-white">${r.valor}</td>
                    <td class="py-3 px-4 text-xs text-zinc-400 hidden sm:table-cell">${r.detalle}</td>
                    <td class="py-3 px-4 text-right">
                      <span class="inline-block rounded border border-zinc-700 bg-zinc-800/80 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-zinc-300">
                        ${r.estado}
                      </span>
                    </td>
                  </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `
      <div class="rounded-xl border border-red-900/60 bg-red-950/30 p-4 text-sm text-red-300">
        <p class="font-semibold uppercase tracking-wide">No se pudieron cargar las métricas</p>
        <p class="mt-1 text-xs font-mono">${err.message}</p>
      </div>
    `;
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = 'Actualizar';
  }
}