import { qrSvg } from './qr.js';
import { APP_VERSION } from './update.js';
import {
  iconInvite,
  esc,
  formatDuration,
  getPeerTint,
  iconBell,
  iconBroadcastPro,
  iconCam,
  iconChart,
  iconChat,
  iconCheck,
  iconClose,
  iconFlag,
  iconDownload,
  iconExpand,
  iconFit,
  iconGrid,
  iconHeartbeat,
  iconLeave,
  iconLock,
  iconLoop,
  iconMediaPlaylist,
  iconMic,
  iconMuteAll,
  iconNext,
  iconPause,
  iconPip,
  iconPlay,
  iconPrev,
  iconReaction,
  iconScreenShare,
  iconSend,
  iconSettings,
  iconShare,
  iconShareTarget,
  iconShield,
  iconSpatialAudio,
  iconSubtitles,
  iconSuperKey,
  iconSwap,
  iconUserPlus,
  iconUsers,
  iconVolume,
  iconWave,
  playSpatialHeartbeatSound,
  renderLinkedTextHtml,
  S_MARK,
  iconChevronDown,
} from './icons.js';
import { loadSuiteUser,
  ACCENT_TOKENS,
  DIGITAL_PERKS,
  addLatidos,
  deductLatidos,
  getLatidosBalance,
  getPurchasedPerks,
  getStoredAvatar,
  setStoredAvatar,
  unlockPerk,
} from './identity.js';

const SHARE_TARGETS = [
  { key: 'native', label: 'Compartir' },
  { key: 'wa', label: 'WhatsApp' },
  { key: 'tg', label: 'Telegram' },
  { key: 'x', label: 'X' },
  { key: 'mail', label: 'Correo' },
  { key: 'reddit', label: 'Reddit' },
  { key: 'qr', label: 'QR' },
];

const QR_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 20h2"/></svg>';

export function renderShareSheetHtml(opts) {
  const isApp = opts.mode === 'shareapp';
  const hostDisplay = typeof window !== 'undefined' ? window.location.host : opts.link;
  const sub = isApp
      ? 'Comparte spaceSUITE.'
      : 'Acceso sujeto a tu aprobación.';

  return `
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
      <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">
        ${iconClose()}
      </button>
      <h2 id="sh">${isApp ? 'Compartir app' : 'Invitar'}</h2>
      <p id="sp">${sub}</p>
      <div id="sf">
        ${
          isApp
            ? `<div class="kv"><span>Enlace</span><b>${esc(hostDisplay)}</b></div>`
            : `<div class="kv"><span>Código</span><b>${esc(opts.code)}</b></div>
               <div class="kv"><span>Clave</span><b>${esc(opts.pass || 'Libre')}</b></div>`
        }
        <div class="shr">
          ${SHARE_TARGETS.map(
            (t) => `
            <button type="button" data-sh="${t.key}" aria-label="${esc(t.label)}">
              ${t.key === 'qr' ? QR_ICON : iconShareTarget(t.key)}
              <span>${esc(t.label)}</span>
            </button>`,
          ).join('')}
        </div>
        <div class="qr-box" data-qr hidden>${qrSvg(opts.link)}</div>
        <div class="row2">
          <button type="button" data-act="copy-link">Copiar enlace</button>
          ${!isApp ? `<button type="button" data-act="copy-cred">Copiar clave</button>` : ''}
        </div>
      </div>
    </section>
  `;
}

export function bindShareSheetEvents(container, opts) {
  const isApp = opts.mode === 'shareapp';
  const buildMsg = () =>
    isApp
      ? `Instala spaceSUITE: videollamadas privadas\n${opts.link}`
      : `Te invito a mi SUITE en spaceSUITE\nCódigo: ${opts.code}\nClave: ${opts.pass || '—'}\nEntra directo: ${opts.link}`;

  // Texto sin enlace ni clave, para las redes que reciben el enlace aparte
  const shortMsg = isApp ? 'spaceSUITE: videollamadas privadas' : 'Te invito a mi SUITE en spaceSUITE';

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      opts.onToast('Copiado');
      return true;
    } catch {
      opts.onToast('No se pudo copiar');
      return false;
    }
  };

  const openExternal = (url) => {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  container.addEventListener('click', async (e) => {
    const targetBtn = e.target.closest('[data-sh]');
    if (targetBtn) {
      const key = targetBtn.getAttribute('data-sh');
      const msg = buildMsg();
      const E = encodeURIComponent;
      if (key === 'native') {
        if (navigator.share) {
          try {
            await navigator.share({ title: 'spaceSUITE', text: msg, url: opts.link });
            opts.onShareCompleted?.('native');
            return;
          } catch (err) {
            if (err?.name === 'AbortError') return;
          }
        }
        const ok = await copyText(msg);
        if (ok) opts.onShareCompleted?.('copy');
      } else if (key === 'wa') {
        openExternal('https://wa.me/?text=' + E(msg));
        opts.onShareCompleted?.('wa');
      } else if (key === 'tg') {
        openExternal(`https://t.me/share/url?url=${E(opts.link)}&text=${E(shortMsg)}`);
        opts.onShareCompleted?.('tg');
      } else if (key === 'x') {
        openExternal(`https://x.com/intent/post?text=${E(shortMsg)}&url=${E(opts.link)}`);
        opts.onShareCompleted?.('x');
      } else if (key === 'reddit') {
        openExternal(`https://www.reddit.com/submit?url=${E(opts.link)}&title=${E(shortMsg)}`);
        opts.onShareCompleted?.('reddit');
      } else if (key === 'mail') {
        window.location.href = `mailto:?subject=${E(shortMsg)}&body=${E(msg)}`;
        opts.onShareCompleted?.('mail');
      } else if (key === 'qr') {
        const box = container.querySelector('[data-qr]');
        if (box) box.hidden = !box.hidden;
      }
      return;
    }

    const actBtn = e.target.closest('[data-act]');
    if (!actBtn) return;
    const act = actBtn.getAttribute('data-act');
    if (act === 'close') opts.onClose();
    else if (act === 'copy-link') {
      const ok = await copyText(opts.link);
      if (ok) opts.onShareCompleted?.('copy-link');
    } else if (act === 'copy-cred') {
      const ok = await copyText(`Código: ${opts.code}\nClave: ${opts.pass || '—'}`);
      if (ok) opts.onShareCompleted?.('copy-cred');
    }
  });
}

function formatUptime(sec) {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${rem}s`;
}

function formatTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

// Recorta al centro a 1200x630 y comprime para que quepa en la vista previa
async function toShareJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 });
    const scale = Math.max(1200 / img.naturalWidth, 630 / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    canvas.getContext('2d').drawImage(img, (1200 - w) / 2, (630 - h) / 2, w, h);
    let out = '';
    for (const q of [0.85, 0.72, 0.6, 0.45]) {
      out = canvas.toDataURL('image/jpeg', q);
      if (out.length < 400_000) break;
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function sharePhotosHtml(photos = [], busy) {
  const none = !photos.some((p) => p.active);
  return `
    <div class="admin-card">
      <b style="display:block;font-size:13px">Fotos para redes</b>
      <small style="display:block;opacity:.7">Sale la marcada al compartir el enlace. Se recorta al centro (horizontal). Solo adultos.</small>
      <button type="button" class="adm-create-toggle" data-adm="photo-add" ${busy ? 'disabled' : ''}>${busy ? 'Subiendo…' : 'Subir foto'}</button>
      ${photos
        .map(
          (p) => `
        <div style="margin-top:10px">
          <img src="/api/share/${esc(p.id)}.jpg" alt="Foto para redes" style="width:100%;aspect-ratio:1200/630;object-fit:cover;border-radius:10px" />
          <div class="adm-report-acts">
            <button type="button" class="${p.active ? 'tr-b' : 'tr-g'}" data-adm="photo-use" data-id="${esc(p.id)}">${p.active ? 'En uso' : 'Usar'}</button>
            <button type="button" class="tr-g" data-adm="photo-del" data-id="${esc(p.id)}">Borrar</button>
          </div>
        </div>`,
        )
        .join('')}
      ${none ? '<small style="display:block;margin-top:8px">Ahora sale la imagen original.</small>' : '<button type="button" class="tr-g" style="margin-top:8px" data-adm="photo-use" data-id="">Usar la original</button>'}
    </div>`;
}

export class AdminPanelController {
  constructor(mountEl, { user, onClose, onToast }) {
    this.mountEl = mountEl;
    this.user = user;
    this.onClose = onClose;
    this.onToast = onToast;
    this.tab = 'rooms';
    this.data = null;
    this.loading = true;
    this.error = null;
    this.busyKey = null;
    this.createOpen = false;
    this.createForm = { name: '', email: '', password: '', role: 'admin' };
    this._mounted = true;

    this._renderShell();
    this._bindEvents();
    this.fetchMetrics();
    this._iv = window.setInterval(() => this.fetchMetrics(), 6000);
  }

  destroy() {
    this._mounted = false;
    if (this._iv) window.clearInterval(this._iv);
  }

  async fetchMetrics() {
    if (!this.user?.token) {
      this.error = 'Sesión sin token de administrador.';
      this.loading = false;
      this._renderContent();
      return;
    }
    try {
      const res = await fetch('/api/admin/metrics', {
        headers: { Authorization: `Bearer ${this.user.token}` },
      });
      const json = await res.json();
      if (res.ok) await this.fetchReports();
      if (!this._mounted) return;
      if (!res.ok) {
        this.error = json.error || 'No se pudieron cargar las métricas.';
      } else {
        this.data = json;
        this.error = null;
      }
    } catch {
      if (!this._mounted) return;
      this.error = 'Error de red al consultar el servidor.';
    } finally {
      if (this._mounted) {
        this.loading = false;
        this._renderContent();
      }
    }
  }

  async fetchReports() {
    try {
      const res = await fetch('/api/admin/reports', { headers: { Authorization: `Bearer ${this.user.token}` } });
      if (res.ok) this.reports = (await res.json()).reports || [];
    } catch {
      // se reintenta en la siguiente actualización
    }
  }

  async photoRequest(body) {
    if (!this.user?.token) return;
    try {
      const res = await fetch('/api/admin/share-photos', {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.user.token}` },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      if (res.ok) this.photos = json.photos;
      if (body) this.onToast(res.ok ? 'Listo' : json.error || 'No se pudo');
    } catch {
      this.onToast('Error de conexión');
    }
    this._renderContent();
  }

  // El selector vive fuera del panel: así el refresco automático no lo pierde
  pickPhoto() {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      this.busyKey = 'photo';
      this._renderContent();
      try {
        await this.photoRequest({ action: 'add', image: await toShareJpeg(file) });
      } catch {
        this.onToast('No se pudo leer la foto');
      } finally {
        this.busyKey = null;
        this._renderContent();
      }
    };
    input.click();
  }

  async handleReport(id, action, name) {
    if (!this.user?.token) return;
    if (action === 'ban' && !window.confirm(`Vetar a ${name}? Sale de la sala y no podrá volver a entrar.`)) return;
    try {
      const res = await fetch('/api/admin/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.user.token}` },
        body: JSON.stringify({ id, action }),
      });
      const json = await res.json();
      this.onToast(
        res.ok ? { ban: 'Persona vetada', unban: 'Veto quitado', dismiss: 'Reporte descartado' }[action] : json.error || 'No se pudo',
      );
      await this.fetchReports();
      this._renderContent();
    } catch {
      this.onToast('Error de conexión');
    }
  }

  async handleRoomAction(code, action, value) {
    if (!this.user?.token) return;
    this.busyKey = `${code}:${action}`;
    this._renderContent();
    try {
      const res = await fetch(`/api/admin/rooms/${encodeURIComponent(code)}/action`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.user.token}`,
        },
        body: JSON.stringify({ action, value }),
      });
      const json = await res.json();
      if (!res.ok) {
        this.onToast(json.error || 'No se pudo ejecutar la acción');
      } else {
        this.onToast('Acción aplicada');
        await this.fetchMetrics();
      }
    } catch {
      this.onToast('Error de conexión');
    } finally {
      this.busyKey = null;
      this._renderContent();
    }
  }

  async handleUserUpdate(email, patch) {
    if (!this.user?.token) return;
    this.busyKey = `user:${email}`;
    this._renderContent();
    try {
      const res = await fetch('/api/admin/users/role', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.user.token}`,
        },
        body: JSON.stringify({ email, ...patch }),
      });
      const json = await res.json();
      if (!res.ok) {
        this.onToast(json.error || 'No se pudo actualizar el usuario');
      } else {
        this.onToast('Usuario actualizado');
        await this.fetchMetrics();
      }
    } catch {
      this.onToast('Error de conexión');
    } finally {
      this.busyKey = null;
      this._renderContent();
    }
  }

  async handlePass(email, days) {
    if (!this.user?.token) return;
    const what = days ? `Dar pase de ${days} día(s) a ${email}?` : `Quitar el pase a ${email}?`;
    if (!window.confirm(what)) return;
    try {
      const res = await fetch('/api/admin/users/pass', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.user.token}` },
        body: JSON.stringify({ email, days }),
      });
      const json = await res.json();
      this.onToast(res.ok ? (days ? 'Pase activado' : 'Pase quitado') : json.error || 'No se pudo');
    } catch {
      this.onToast('Error de conexión');
    }
  }

  async handleCreateUser() {
    if (!this.user?.token) return;
    const { name, email, password, role } = this.createForm;
    if (name.trim().length < 2) return this.onToast('Escribe el nombre (mínimo 2 letras)');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return this.onToast('Escribe un correo válido');
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return this.onToast('La contraseña requiere 8+ caracteres con letras y números');
    }

    this.busyKey = 'create-user';
    this._renderContent();
    try {
      const res = await fetch('/api/admin/users/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.user.token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        this.onToast(json.error || 'No se pudo crear la cuenta');
      } else {
        this.onToast(`Cuenta ${role === 'admin' ? 'Admin' : 'Usuario'} creada`);
        this.createForm = { name: '', email: '', password: '', role: 'admin' };
        this.createOpen = false;
        await this.fetchMetrics();
      }
    } catch {
      this.onToast('Error de conexión');
    } finally {
      this.busyKey = null;
      this._renderContent();
    }
  }

  _renderShell() {
    this.mountEl.innerHTML = `
      <section class="sheet admin-sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
        <button type="button" class="orb sm x" data-adm="close" aria-label="Cerrar">${iconClose()}</button>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
          <img src="/assets/icon-512.png?v=7" alt="spaceSUITE" width="32" height="32" style="border-radius:9px;object-fit:cover;border:1px solid rgba(79, 107, 224,0.3)" />
          <div>
            <h2 id="sh" style="margin:0;font-size:1.15rem">Admin</h2>
            <p id="sp" style="margin:1px 0 0;font-size:0.75rem">Tiempo real</p>
          </div>
        </div>
        <div id="admin-kpis"></div>
        <div class="admin-tabs" role="tablist" id="admin-tabs"></div>
        <div id="sf"></div>
        <div class="row2" style="margin-bottom:0">
          <button type="button" data-adm="refresh">Actualizar</button>
          <button type="button" data-adm="close">Cerrar</button>
        </div>
      </section>
    `;
    this._renderContent();
  }

  _renderContent() {
    if (!this._mounted) return;
    const kpiEl = this.mountEl.querySelector('#admin-kpis');
    const tabsEl = this.mountEl.querySelector('#admin-tabs');
    const bodyEl = this.mountEl.querySelector('#sf');
    if (!kpiEl || !tabsEl || !bodyEl) return;

    const d = this.data;
    kpiEl.innerHTML = d
      ? `<div class="kpi-grid">
          <div class="kpi-card"><small>Salas</small><b>${d.summary.activeRooms}</b></div>
          <div class="kpi-card"><small>En línea</small><b>${d.summary.totalParticipants}</b></div>
          <div class="kpi-card"><small>Cuentas</small><b>${d.summary.verifiedUsers}/${d.summary.registeredUsers}</b></div>
          <div class="kpi-card"><small>Uptime</small><b>${formatUptime(d.summary.uptimeSec)}</b></div>
        </div>`
      : '';

    tabsEl.innerHTML = `
      <button type="button" class="admin-tab ${this.tab === 'rooms' ? 'on' : ''}" data-adm-tab="rooms">Salas (${d?.rooms?.length ?? 0})</button>
      <button type="button" class="admin-tab ${this.tab === 'users' ? 'on' : ''}" data-adm-tab="users">Cuentas (${d?.users?.length ?? 0})</button>
      <button type="button" class="admin-tab ${this.tab === 'reports' ? 'on' : ''}" data-adm-tab="reports">Reportes (${(this.reports || []).filter((r) => r.status === 'new').length})</button>
      <button type="button" class="admin-tab ${this.tab === 'audit' ? 'on' : ''}" data-adm-tab="audit">Registro</button>
      <button type="button" class="admin-tab ${this.tab === 'brand' ? 'on' : ''}" data-adm-tab="brand">Marca</button>
    `;

    const prevScroll = bodyEl.scrollTop;
    const dis = this.busyKey !== null ? 'disabled' : '';

    if (this.tab === 'brand') {
      const brandAssets = [
        {
          title: 'Icono App (512px)',
          spec: 'PNG · iOS y Android',
          src: '/assets/icon-512.png?v=7',
          file: 'spacesuite-app-icono-512x512.png',
        },
        {
          title: 'Icono Adaptable',
          spec: 'PNG · Android',
          src: '/assets/icon-maskable-512.png?v=7',
          file: 'spacesuite-android-maskable-512x512.png',
        },
        {
          title: 'Perfil Redes',
          spec: '1080×1080 JPG',
          src: '/assets/brand/spacesuite-perfil-1080x1080.jpg',
          file: 'spacesuite-perfil-1080x1080.jpg',
        },
        {
          title: 'Enlace y WhatsApp',
          spec: '1200×630 JPG',
          src: '/assets/brand/lema-enlace-1200x630.jpg',
          file: 'spacesuite-enlace-1200x630.jpg',
        },
        {
          title: 'Banner Cabecera',
          spec: '1500×500 JPG',
          src: '/assets/brand/lema-banner-1500x500.jpg',
          file: 'spacesuite-banner-1500x500.jpg',
        },
        {
          title: 'Publicación X',
          spec: '1200×675 JPG',
          src: '/assets/brand/lema-x-1200x675.jpg',
          file: 'spacesuite-x-1200x675.jpg',
        },
      ];
      bodyEl.innerHTML = brandAssets
        .map(
          (a) => `
          <div class="admin-card" style="display:flex;align-items:center;gap:12px">
            <img src="${a.src}" alt="${esc(a.title)}" referrerpolicy="no-referrer" style="width:56px;height:42px;border-radius:10px;object-fit:cover;border:1px solid rgba(147,197,253,0.2);background:#000000;flex:none" />
            <div style="min-width:0;flex:1">
              <b style="display:block;font-size:13px">${esc(a.title)}</b>
              <small style="display:block;opacity:0.7">${esc(a.spec)}</small>
            </div>
            <a href="${a.src}" download="${esc(a.file)}" class="orb sm" title="Descargar" aria-label="Descargar" style="text-decoration:none;flex:none">${iconDownload()}</a>
          </div>`,
        )
        .join('');
      bodyEl.innerHTML = sharePhotosHtml(this.photos, this.busyKey === 'photo') + bodyEl.innerHTML;
    } else if (this.loading) {
      bodyEl.innerHTML = `<p>Cargando…</p>`;
    } else if (this.error) {
      bodyEl.innerHTML = `<p style="color:var(--danger)">${esc(this.error)}</p>`;
    } else if (d && this.tab === 'rooms') {
      bodyEl.innerHTML =
        d.rooms.length === 0
          ? `<div class="admin-empty">Sin salas activas.</div>`
          : d.rooms
              .map(
                (r) => `
              <div class="admin-card">
                <div class="admin-card-head">
                  <div>
                    <b>${esc(r.code)}</b>
                    <small>${esc(r.hostName)} · ${r.participants} activos${r.waiting > 0 ? ` · ${r.waiting} espera` : ''}</small>
                  </div>
                  <span class="admin-badge ${r.locked ? 'warn' : 'ok'}">${r.locked ? 'Cerrada' : 'Activa'}</span>
                </div>
                <div class="admin-actions">
                  <button type="button" class="orb sm adm-toggle ${r.locked ? 'active-mint is-on' : ''}" aria-pressed="${Boolean(r.locked)}" ${dis} data-room-act="lock" data-code="${esc(r.code)}" data-val="${!r.locked}" title="${r.locked ? 'Desbloquear' : 'Bloquear'}">${iconLock(!r.locked)}<span>${r.locked ? 'ON' : 'OFF'}</span></button>
                  <button type="button" class="orb sm adm-toggle ${r.waitingRoom ? 'active-mint is-on' : ''}" aria-pressed="${Boolean(r.waitingRoom)}" ${dis} data-room-act="waitingRoom" data-code="${esc(r.code)}" data-val="${!r.waitingRoom}" title="Sala de espera">${iconShield()}<span>${r.waitingRoom ? 'Espera ON' : 'Espera'}</span></button>
                  <button type="button" class="orb sm" ${dis} data-room-act="muteAll" data-code="${esc(r.code)}" title="Silenciar">${iconMuteAll()}</button>
                  <button type="button" class="orb sm rm" ${dis} data-room-act="endRoom" data-code="${esc(r.code)}" title="Cerrar sala">${iconLeave()}</button>
                </div>
              </div>`,
              )
              .join('');
    } else if (d && this.tab === 'users') {
      const cf = this.createForm;
      const createHtml = this.createOpen
        ? `<form id="adm-create-form" class="adm-create-box">
            <input type="text" maxlength="24" placeholder="Nombre" data-adm-field="name" value="${esc(cf.name)}" />
            <input type="email" maxlength="120" placeholder="Correo" data-adm-field="email" value="${esc(cf.email)}" />
            <input type="text" maxlength="200" placeholder="Contraseña (8+)" data-adm-field="password" value="${esc(cf.password)}" />
            <select data-adm-field="role">
              <option value="admin" ${cf.role === 'admin' ? 'selected' : ''}>Admin</option>
              <option value="user" ${cf.role === 'user' ? 'selected' : ''}>Usuario</option>
            </select>
            <div class="adm-create-acts">
              <button type="submit" class="tr-b" style="min-height:38px" ${dis}>Crear</button>
              <button type="button" class="tr-g" style="min-height:38px" data-adm="cancel-create">Cancelar</button>
            </div>
          </form>`
        : `<button type="button" class="adm-create-toggle" data-adm="open-create">${iconUserPlus()}<span>Nueva cuenta</span></button>`;

      bodyEl.innerHTML =
        createHtml +
        d.users
          .map((u) => {
            const isSelf = u.email.toLowerCase() === (this.user.email || '').toLowerCase();
            return `
              <div class="row">
                <i class="av">${esc((u.name || 'U').charAt(0).toUpperCase())}</i>
                <span>
                  <b>${esc(u.name)} <span class="admin-badge ${u.role === 'admin' ? 'ok' : ''}">${u.role === 'admin' ? 'Admin' : 'User'}</span></b>
                  <small>${esc(u.email)} · ${esc(u.suiteCode)}</small>
                </span>
                <select data-user-pass="${esc(u.email)}" aria-label="Pase" style="max-width:76px">
                  <option value="">Pase</option><option value="1">One</option><option value="7">X</option><option value="30">Deluxe</option><option value="0">Quitar</option>
                </select>
                ${!u.verified ? `<button type="button" class="orb sm" ${dis} data-user-verify="${esc(u.email)}" title="Verificar">${iconCheck()}</button>` : ''}
                ${!isSelf ? `<button type="button" class="orb sm adm-toggle ${u.role === 'admin' ? 'active-mint is-on' : ''}" aria-pressed="${u.role === 'admin'}" ${dis} data-user-role="${esc(u.email)}" data-next-role="${u.role === 'admin' ? 'user' : 'admin'}" title="${u.role === 'admin' ? 'Quitar Admin' : 'Hacer Admin'}">${iconUsers()}<span>${u.role === 'admin' ? 'ON' : ''}</span></button>` : ''}
              </div>`;
          })
          .join('');
    } else if (d && this.tab === 'reports') {
      const list = this.reports || [];
      bodyEl.innerHTML =
        list.length === 0
          ? `<div class="admin-empty">Sin reportes.</div>`
          : list
              .map((r) => {
                const data = `data-id="${esc(r.id)}" data-name="${esc(r.target)}"`;
                return `
              <div class="row adm-report">
                <span>
                  <b>${esc(r.target)} · ${esc(r.reason)}</b>
                  <small>Sala ${esc(r.room)} · reportó ${esc(r.reporter)} · ${esc(formatTime(r.timestamp))} · ${r.account ? 'con cuenta' : 'invitado'}${r.status === 'banned' ? ' · Vetado' : r.status === 'dismissed' ? ' · Descartado' : ''}</small>
                </span>
                <div class="adm-report-acts">
                  ${
                    r.status === 'banned'
                      ? `<button type="button" class="tr-g" data-report-act="unban" ${data}>Quitar veto</button>`
                      : `<button type="button" class="tr-b" data-report-act="ban" ${data}>Vetar</button>${
                          r.status === 'new' ? `<button type="button" class="tr-g" data-report-act="dismiss" ${data}>Descartar</button>` : ''
                        }`
                  }
                </div>
              </div>`;
              })
              .join('');
    } else if (d && this.tab === 'audit') {
      bodyEl.innerHTML =
        d.audit.length === 0
          ? `<div class="admin-empty">Sin eventos.</div>`
          : d.audit
              .map(
                (ev) => `
              <div class="row">
                <span>
                  <b>${esc(ev.detail)}</b>
                  <small>${esc(ev.actor)} · ${esc(formatTime(ev.timestamp))}</small>
                </span>
              </div>`,
              )
              .join('');
    }
    bodyEl.scrollTop = prevScroll;
  }

  _bindEvents() {
    this.mountEl.addEventListener('input', (e) => {
      const field = e.target.getAttribute?.('data-adm-field');
      if (field) this.createForm[field] = e.target.value;
    });
    this.mountEl.addEventListener('change', (e) => {
      const passFor = e.target.getAttribute?.('data-user-pass');
      if (passFor) {
        if (e.target.value !== '') this.handlePass(passFor, Number(e.target.value));
        e.target.value = '';
        return;
      }
      const field = e.target.getAttribute?.('data-adm-field');
      if (field) this.createForm[field] = e.target.value;
    });
    this.mountEl.addEventListener('submit', (e) => {
      if (e.target.id === 'adm-create-form') {
        e.preventDefault();
        this.handleCreateUser();
      }
    });
    this.mountEl.addEventListener('click', (e) => {
      const admBtn = e.target.closest('[data-adm]');
      if (admBtn) {
        const a = admBtn.getAttribute('data-adm');
        if (a === 'close') this.onClose();
        else if (a === 'photo-add') this.pickPhoto();
        else if (a === 'photo-use') this.photoRequest({ action: 'use', id: admBtn.dataset.id });
        else if (a === 'photo-del') {
          if (window.confirm('Borrar esta foto?')) this.photoRequest({ action: 'delete', id: admBtn.dataset.id });
        }
        else if (a === 'refresh') this.fetchMetrics();
        else if (a === 'open-create') {
          this.createOpen = true;
          this._renderContent();
        } else if (a === 'cancel-create') {
          this.createOpen = false;
          this._renderContent();
        }
        return;
      }
      const tabBtn = e.target.closest('[data-adm-tab]');
      if (tabBtn) {
        this.tab = tabBtn.getAttribute('data-adm-tab');
        if (this.tab === 'brand') this.photoRequest();
        this._renderContent();
        return;
      }
      const repBtn = e.target.closest('[data-report-act]');
      if (repBtn) {
        this.handleReport(repBtn.getAttribute('data-id'), repBtn.getAttribute('data-report-act'), repBtn.getAttribute('data-name'));
        return;
      }
      const roomBtn = e.target.closest('[data-room-act]');
      if (roomBtn) {
        const action = roomBtn.getAttribute('data-room-act');
        const code = roomBtn.getAttribute('data-code');
        const rawVal = roomBtn.getAttribute('data-val');
        const val = rawVal === 'true' ? true : rawVal === 'false' ? false : undefined;
        this.handleRoomAction(code, action, val);
        return;
      }
      const verifyBtn = e.target.closest('[data-user-verify]');
      if (verifyBtn) {
        this.handleUserUpdate(verifyBtn.getAttribute('data-user-verify'), { verified: true });
        return;
      }
      const roleBtn = e.target.closest('[data-user-role]');
      if (roleBtn) {
        this.handleUserUpdate(roleBtn.getAttribute('data-user-role'), {
          role: roleBtn.getAttribute('data-next-role'),
        });
      }
    });
  }
}

function formatMessageTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function chatSettingsHtml(settings) {
  const tone = ACCENT_TOKENS[settings.accent] || ACCENT_TOKENS.obsidian;
  const size = { sm: '0.82rem', md: '0.94rem', lg: '1.08rem' }[settings.fontSize];
  return `
      <p class="cs-preview" style="font-size:${size};border-color:${tone.swatch}">Así se ven tus mensajes</p>
      <div class="cs-row">
        <div class="cs-label"><b>Tamaño de texto</b></div>
        <div class="cs-seg">
          ${[
            ['sm', 'Chico'],
            ['md', 'Normal'],
            ['lg', 'Grande'],
          ]
            .map(
              ([k, lbl]) =>
                `<button type="button" class="${settings.fontSize === k ? 'on' : ''}" data-cs-fs="${k}">${lbl}</button>`,
            )
            .join('')}
        </div>
      </div>
      <div class="cs-row">
        <div class="cs-label"><b>Color de tus burbujas</b></div>
        <div class="cs-accents">
          ${Object.keys(ACCENT_TOKENS)
            .map((k) => {
              const tok = ACCENT_TOKENS[k];
              return `<button type="button" class="cs-swatch ${settings.accent === k ? 'on' : ''}" data-cs-acc="${k}"><i style="background:${tok.swatch}"></i><span>${tok.label}</span></button>`;
            })
            .join('')}
        </div>
      </div>
      <div class="cs-switches">
        <label class="cs-switch">
          <span>Vista previa flotante</span>
          <input type="checkbox" ${settings.toastEnabled ? 'checked' : ''} data-cs-toast />
        </label>
      </div>
  `;
}

import { initChatPlus, messageExtrasHtml } from './chat-plus.js';

export class ChatHudController {
  constructor(mountEl, { embedded = false, onSend, onReact, onSeen, onDelete, onTyping, onClose, onChangeTarget, onUpdateSettings, onPeerDepartedFallback, onToggleMinimize }) {
    this.mountEl = mountEl;
    this.embedded = Boolean(embedded);
    this.onSend = onSend;
    this.onReact = onReact;
    this.onSeen = onSeen;
    this.onDelete = onDelete;
    this.replyId = null;
    this.onTyping = onTyping;
    this.onClose = onClose;
    this.onChangeTarget = onChangeTarget;
    this.onUpdateSettings = onUpdateSettings;
    this.onPeerDepartedFallback = onPeerDepartedFallback;
    this.onToggleMinimize = typeof onToggleMinimize === 'function' ? onToggleMinimize : () => {};

    this.open = this.embedded;
    this.selfPeerId = null;
    this.peers = [];
    this.messages = [];
    this.typingPeers = [];
    this.chatTarget = null;
    this.settings = { opacity: 45, fontSize: 'md', soundEnabled: true, toastEnabled: true, accent: 'emerald' };

    this.settingsOpen = false;
    this.tabUnread = {};
    this.showNewBelow = false;
    this.kbInset = 0;
    this.vvHeight = null;
    this.isNearBottom = true;
    this.lastProcessedMsgId = null;
    this.justSent = false;
    this.typingTimeout = null;
    this.renderedMsgIds = [];
    this.lastRenderedTarget = '__init__';

    this._buildDom();
    initChatPlus(this);
    this._syncViewport = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const keyboard = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      this.kbInset = keyboard > 40 ? keyboard : 0;
      this.vvHeight = vv.height;
      this._applyHudStyle();
    };
  }

  _buildDom() {
    this.mountEl.innerHTML = `
      <div id="chatp" class="chat-hud ${this.embedded ? 'is-embedded' : ''}" ${this.embedded ? '' : 'hidden'}>
        <div class="chat-hud-head">
          <h2 class="chat-title">Chat</h2>
          <div id="ctabs"></div>
          <div class="chat-head-acts">
            <button type="button" class="orb sm chat-icon-btn ss-spatial-min-btn" id="chat-min-btn" aria-label="Minimizar chat" title="Minimizar chat">${iconChevronDown()}</button>
            <button type="button" class="orb sm chat-icon-btn" id="chat-cfg-btn" aria-label="Ajustes del chat" title="Ajustes del chat" hidden>${iconSettings()}</button>
            <button type="button" class="orb sm chat-icon-btn" id="chat-cls-btn" aria-label="Cerrar chat" hidden>${iconClose()}</button>
          </div>
        </div>
        <div id="chat-settings-box" class="chat-settings" role="region" aria-label="Ajustes del chat" hidden></div>
        <div id="chat-body-box" style="display:flex;flex-direction:column;min-height:0;flex:1">
          <div class="msgs" id="msgs" aria-live="polite"></div>
          <div class="chat-typing" id="chat-typing" aria-live="polite" hidden>
            <span class="typing-dots"><i></i><i></i><i></i></span>
            <span id="chat-typing-txt"></span>
          </div>
          <button type="button" class="chat-jump" id="chat-jump" hidden>↓ Mensajes nuevos</button>
          <form class="cb" id="cb" autocomplete="off">
            <input id="ci" enterkeyhint="send" maxlength="500" aria-label="Mensaje" placeholder="Mensaje para toda la sala" />
            <button type="submit" class="orb sm" id="cs" aria-label="Enviar">${iconSend()}</button>
          </form>
        </div>
      </div>
    `;

    this.hudEl = this.mountEl.querySelector('#chatp');
    this.tabsEl = this.mountEl.querySelector('#ctabs');
    this.cfgBtn = this.mountEl.querySelector('#chat-cfg-btn');
    this.clsBtn = this.mountEl.querySelector('#chat-cls-btn');
    this.minBtn = this.mountEl.querySelector('#chat-min-btn');
    this.settingsBox = this.mountEl.querySelector('#chat-settings-box');
    this.bodyBox = this.mountEl.querySelector('#chat-body-box');
    this.msgsEl = this.mountEl.querySelector('#msgs');
    this.typingEl = this.mountEl.querySelector('#chat-typing');
    this.typingTxtEl = this.mountEl.querySelector('#chat-typing-txt');
    this.jumpBtn = this.mountEl.querySelector('#chat-jump');
    this.formEl = this.mountEl.querySelector('#cb');
    this.inputEl = this.mountEl.querySelector('#ci');

    // Tocar un botón no debe cerrar el teclado: si se cierra, el panel se mueve y el toque se pierde.
    this.hudEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) e.preventDefault();
    });

    if (this.minBtn) {
      this.minBtn.addEventListener('click', () => this.onToggleMinimize());
    }
    this.clsBtn.addEventListener('click', () => this.onClose());
    this.cfgBtn.addEventListener('click', () => {
      this.settingsOpen = !this.settingsOpen;
      this._renderSettingsBox();
    });

    this.tabsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ctab]');
      if (!btn) return;
      const val = btn.getAttribute('data-ctab');
      this.clearReply();
      this.onChangeTarget(val === '__sala__' ? null : val);
    });

    this.msgsEl.addEventListener('scroll', () => {
      const dist = this.msgsEl.scrollHeight - this.msgsEl.scrollTop - this.msgsEl.clientHeight;
      this.isNearBottom = dist < 72;
      if (this.isNearBottom && this.showNewBelow) {
        this.showNewBelow = false;
        this.jumpBtn.hidden = true;
      }
    });

    this.jumpBtn.addEventListener('click', () => {
      this.isNearBottom = true;
      this.showNewBelow = false;
      this.jumpBtn.hidden = true;
      this.msgsEl.scrollTo({ top: this.msgsEl.scrollHeight, behavior: 'smooth' });
    });

    this.inputEl.addEventListener('input', () => {
      const val = this.inputEl.value;
      if (val.trim().length > 0) {
        this.onTyping(true, this.chatTarget);
        if (this.typingTimeout) window.clearTimeout(this.typingTimeout);
        this.typingTimeout = window.setTimeout(() => {
          this.onTyping(false, this.chatTarget);
        }, 2200);
      } else {
        if (this.typingTimeout) window.clearTimeout(this.typingTimeout);
        this.onTyping(false, this.chatTarget);
      }
    });

    this.inputEl.addEventListener('blur', () => {
      this.onTyping(false, this.chatTarget);
    });

    this.formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      const trimmed = this.inputEl.value.trim();
      if (!trimmed) return;
      if (this.typingTimeout) window.clearTimeout(this.typingTimeout);
      this.justSent = true;
      this.onSend(trimmed, this.chatTarget, this.replyId);
      this.clearReply();
      this.onTyping(false, this.chatTarget);
      this.inputEl.value = '';
    });

    this.settingsBox.addEventListener('input', (e) => {
      if (e.target.matches('[data-cs-opacity]')) {
        this.onUpdateSettings({ ...this.settings, opacity: Number(e.target.value) });
      }
    });

    this.settingsBox.addEventListener('change', (e) => {
      if (e.target.matches('[data-cs-sound]')) {
        this.onUpdateSettings({ ...this.settings, soundEnabled: Boolean(e.target.checked) });
      } else if (e.target.matches('[data-cs-toast]')) {
        this.onUpdateSettings({ ...this.settings, toastEnabled: Boolean(e.target.checked) });
      }
    });

    this.settingsBox.addEventListener('click', (e) => {
      const fsBtn = e.target.closest('[data-cs-fs]');
      if (fsBtn) {
        this.onUpdateSettings({ ...this.settings, fontSize: fsBtn.getAttribute('data-cs-fs') });
        return;
      }
      const acBtn = e.target.closest('[data-cs-acc]');
      if (acBtn) {
        this.onUpdateSettings({ ...this.settings, accent: acBtn.getAttribute('data-cs-acc') });
      }
    });
  }

  _applyHudStyle() {
    const accent = ACCENT_TOKENS[this.settings.accent] || ACCENT_TOKENS.obsidian;
    const alpha = (this.settings.opacity / 100).toFixed(2);
    const fontSizeCss =
      this.settings.fontSize === 'sm' ? '0.82rem' : this.settings.fontSize === 'lg' ? '1.08rem' : '0.94rem';

    this.hudEl.style.background = this.embedded ? '' : `rgba(10, 15, 20, ${alpha})`;
    if (!this.embedded) {
      this.hudEl.style.bottom = this.kbInset > 0 ? `${this.kbInset + 10}px` : '';
      this.hudEl.style.maxHeight = this.vvHeight
        ? `${Math.max(200, Math.min(this.vvHeight * 0.54, 420))}px`
        : '';
    } else {
      this.hudEl.style.bottom = '';
      this.hudEl.style.maxHeight = '';
    }
    this.hudEl.style.setProperty('--chat-alpha', alpha);
    this.hudEl.style.setProperty('--chat-bubble-bg', accent.bg);
    this.hudEl.style.setProperty('--chat-bubble-border', accent.swatch);
    this.hudEl.style.setProperty('--chat-msg-size', fontSizeCss);
  }

  _renderSettingsBox() {
    this.cfgBtn.classList.toggle('active-mint', this.settingsOpen);
    this.settingsBox.hidden = !this.settingsOpen;
    this.bodyBox.style.display = this.settingsOpen ? 'none' : 'flex';
    if (!this.settingsOpen) return;

    this.settingsBox.innerHTML = chatSettingsHtml(this.settings);
  }

  update({ open, selfPeerId, peers, messages, typingPeers, chatTarget, settings }) {
    const effectiveOpen = this.embedded ? true : Boolean(open);
    const prevOpen = this.open;
    this.open = effectiveOpen;
    this.selfPeerId = selfPeerId;
    this.peers = peers || [];
    this.messages = messages || [];
    this.typingPeers = typingPeers || [];
    this.chatTarget = chatTarget || null;
    this.settings = settings;

    if (prevOpen !== effectiveOpen) {
      const vv = window.visualViewport;
      if (effectiveOpen) {
        if (vv && !this.embedded) {
          this._syncViewport();
          vv.addEventListener('resize', this._syncViewport);
          vv.addEventListener('scroll', this._syncViewport);
        }
        this.isNearBottom = true;
        this.showNewBelow = false;
        this.jumpBtn.hidden = true;
      } else {
        if (vv) {
          vv.removeEventListener('resize', this._syncViewport);
          vv.removeEventListener('scroll', this._syncViewport);
        }
        this.kbInset = 0;
        this.vvHeight = null;
        this.settingsOpen = false;
      }
    }

    this.hudEl.hidden = !effectiveOpen;
    this._applyHudStyle();

    const remotePeers = this.peers.filter((p) => p.peerId !== this.selfPeerId);
    if (this.chatTarget && !remotePeers.some((p) => p.peerId === this.chatTarget)) {
      this.onChangeTarget(null);
      this.onPeerDepartedFallback?.();
      return;
    }

    const activeTabKey = this.chatTarget || '__sala__';
    if (this.messages.length > 0) {
      let startIdx = 0;
      if (this.lastProcessedMsgId) {
        const idx = this.messages.findIndex((m) => m.id === this.lastProcessedMsgId);
        startIdx = idx >= 0 ? idx + 1 : 0;
      }
      const newlyArrived = this.messages.slice(startIdx);
      this.lastProcessedMsgId = this.messages[this.messages.length - 1].id;
      for (const m of newlyArrived) {
        if (m.fromPeerId === this.selfPeerId) continue;
        const tabKey = m.toPeerId ? m.fromPeerId : '__sala__';
        if (!open || tabKey !== activeTabKey) {
          this.tabUnread[tabKey] = (this.tabUnread[tabKey] || 0) + 1;
        }
      }
    }
    if (open && this.tabUnread[activeTabKey]) {
      delete this.tabUnread[activeTabKey];
    }

    // Tabs
    const tabsHtml = [
      `<button type="button" class="ct ${this.chatTarget === null ? 'a' : ''}" data-ctab="__sala__">Sala${
        (this.tabUnread.__sala__ || 0) > 0 ? `<i class="ct-bdg">${this.tabUnread.__sala__}</i>` : ''
      }</button>`,
      ...remotePeers.map((p) => {
        const unread = this.tabUnread[p.peerId] || 0;
        return `<button type="button" class="ct ${this.chatTarget === p.peerId ? 'a' : ''}" data-ctab="${esc(p.peerId)}">${esc(p.name)}${
          unread > 0 ? `<i class="ct-bdg">${unread}</i>` : ''
        }</button>`;
      }),
    ].join('');
    if (this.tabsEl._lastHtml !== tabsHtml) {
      this.tabsEl.innerHTML = tabsHtml;
      this.tabsEl._lastHtml = tabsHtml;
    }

    if (this.settingsOpen) {
      this._renderSettingsBox();
    } else {
      this.settingsBox.hidden = true;
      this.bodyBox.style.display = 'flex';
    }

    const visibleMessages = this.messages.filter((m) => {
      if (!this.chatTarget) return !m.toPeerId;
      return (
        (m.fromPeerId === this.selfPeerId && m.toPeerId === this.chatTarget) ||
        (m.fromPeerId === this.chatTarget && m.toPeerId === this.selfPeerId)
      );
    });

    const targetName = this.chatTarget
      ? remotePeers.find((p) => p.peerId === this.chatTarget)?.name || ''
      : '';

    const desiredPlaceholder = this.chatTarget
      ? `Mensaje privado a ${targetName}`
      : 'Mensaje para toda la sala';
    if (this.inputEl.placeholder !== desiredPlaceholder) {
      this.inputEl.placeholder = desiredPlaceholder;
    }

    const msgIds = visibleMessages.map((m) => m.id + JSON.stringify([m.reactions || {}, m.seenBy?.length || 0, m.deleted, m.replyTo?.text]));
    const sameTarget = this.lastRenderedTarget === activeTabKey;
    const sameList =
      sameTarget &&
      msgIds.length === this.renderedMsgIds.length &&
      msgIds.every((id, i) => id === this.renderedMsgIds[i]);

    const grew = !sameTarget || msgIds.length > this.renderedMsgIds.length || !this.renderedMsgIds.at(-1)?.startsWith(visibleMessages.at(-1)?.id);
    if (!sameList) {
      this.lastRenderedTarget = activeTabKey;
      this.renderedMsgIds = msgIds;
      if (visibleMessages.length === 0) {
        this.msgsEl.innerHTML = `<div class="chat-empty-hint">${
          this.chatTarget ? `Chat privado con ${esc(targetName)}.` : 'Aún no hay mensajes.'
        }</div>`;
      } else {
        this.msgsEl.innerHTML = visibleMessages
          .map((m) => {
            const isSelf = m.fromPeerId === this.selfPeerId;
            return `<div class="msg ${isSelf ? 'is-me' : ''}" data-mid="${esc(m.id)}"><small>${
              isSelf ? 'Tú' : esc(m.fromName)
            } · ${esc(formatMessageTime(m.timestamp))}</small><span>${m.deleted ? '<i class="msg-gone">Mensaje eliminado</i>' : renderLinkedTextHtml(m.text)}</span>${messageExtrasHtml(m, this.selfPeerId)}</div>`;
          })
          .join('');
      }
      if (open) {
        if (!prevOpen || this.justSent || this.isNearBottom) {
          this.justSent = false;
          this.showNewBelow = false;
          this.jumpBtn.hidden = true;
          requestAnimationFrame(() => {
            this.msgsEl.scrollTop = this.msgsEl.scrollHeight;
          });
        } else if (grew && visibleMessages.length > 0) {
          this.showNewBelow = true;
          this.jumpBtn.hidden = false;
        }
      }
    } else if (open && !prevOpen) {
      requestAnimationFrame(() => {
        this.msgsEl.scrollTop = this.msgsEl.scrollHeight;
      });
    }

    this.visibleMessages = visibleMessages;
    requestAnimationFrame(() => this.markSeen?.());

    const relevantTyping = this.typingPeers.filter((tp) => {
      if (!this.chatTarget) return !tp.toPeerId;
      return tp.peerId === this.chatTarget && tp.toPeerId === this.selfPeerId;
    });
    let typingText = null;
    if (relevantTyping.length === 1) typingText = `${relevantTyping[0].name} está escribiendo…`;
    else if (relevantTyping.length === 2)
      typingText = `${relevantTyping[0].name} y ${relevantTyping[1].name} están escribiendo…`;
    else if (relevantTyping.length > 2)
      typingText = `${relevantTyping.length} personas están escribiendo…`;

    if (typingText) {
      this.typingEl.hidden = false;
      this.typingTxtEl.textContent = typingText;
    } else {
      this.typingEl.hidden = true;
    }
  }

  destroy() {
    if (this.typingTimeout) window.clearTimeout(this.typingTimeout);
    const vv = window.visualViewport;
    if (vv) {
      vv.removeEventListener('resize', this._syncViewport);
      vv.removeEventListener('scroll', this._syncViewport);
    }
  }
}

export function renderRoomSheetHtml(sheet, ctx) {
  if (sheet === 'leave-confirm') {
    const { self } = ctx;
    const isHost = self?.role === 'host';
    return `
      <section class="sheet ss-leave-sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
        <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
        <div style="text-align:center;padding:8px 0 4px">
          <img src="/assets/icon-512.png?v=7" alt="spaceSUITE" width="60" height="60" style="margin:0 auto 14px;border-radius:18px;border:1px solid rgba(79, 107, 224,0.35);box-shadow:0 0 28px rgba(31, 63, 209,0.28)" />
          <h2 id="sh" style="padding:0;margin:0 0 6px;font-size:1.35rem">¿Seguro que deseas salir de la sala?</h2>
          <p id="sp" style="margin:0 0 18px;font-size:0.84rem">${
            isHost
              ? 'Puedes salir y dejar la sala abierta, o cerrarla para todos.'
              : ctx.user ? 'Tu cuenta sigue con la sesión iniciada.' : 'Puedes volver a entrar con el enlace.'
          }</p>
        </div>
        <div class="ss-leave-acts">
          <button type="button" class="tr-b ss-leave-confirm-btn" data-act="confirm-leave">
            ${isHost ? 'Salir y dejar la sala abierta' : 'Salir de la sala'}
          </button>
          ${isHost ? '<button type="button" class="tr-g ss-leave-all-btn" data-act="confirm-leave-all">Cerrar sala para todos</button>' : ''}
          <button type="button" class="tr-g" data-act="close">Cancelar</button>
        </div>
      </section>
    `;
  }

  if (sheet === 'broadcast') {
    const { self, meta, broadcastSnapshot, streamActive } = ctx;
    const emitterId = meta?.emitterPeerId || null;
    const isSelfEmitter = Boolean(emitterId && emitterId === self?.peerId);
    const occupiedByOther = Boolean(emitterId && !isSelfEmitter);
    const isHost = self?.role === 'host';
    const bStatus = meta?.broadcast?.status || 'idle';
    const bSource = meta?.broadcast?.sourceType || 'none';
    const bc = broadcastSnapshot || {
      items: [],
      activeIndex: -1,
      activeItem: null,
      playing: false,
      loop: true,
      volume: 0.85,
      currentTime: 0,
      duration: 0,
    };
    const items = Array.isArray(bc.items) ? bc.items : [];
    const activeItem = bc.activeItem || null;
    const canDisplay = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);

    return `
      <section class="sheet ss-tx-sheet ss-broadcast-glass-menu" role="dialog" aria-modal="true" aria-labelledby="sh">
        <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
        <div class="ss-tx-title-row">
          <div class="ss-bc-icon-glow">
            ${iconBroadcastPro(isSelfEmitter && bStatus === 'live')}
          </div>
          <div class="ss-bc-head-text">
            <div style="display:flex;align-items:center;gap:8px">
              <h2 id="sh">Emisión</h2>
              ${
                isSelfEmitter && bStatus === 'live'
                  ? `<span class="ss-led-chip live"><i class="ss-bp-led"></i> EN VIVO</span>`
                  : isSelfEmitter && bStatus === 'preparing'
                    ? `<span class="ss-led-chip prep"><i class="ss-bp-led"></i> INICIANDO</span>`
                    : items.length > 0
                      ? `<span class="ss-led-chip ready"><i class="ss-bp-led"></i> ${items.length}</span>`
                      : `<span class="ss-led-chip idle"><i class="ss-bp-led"></i> LISTO</span>`
              }
            </div>
            <p id="sp" style="margin:2px 0 0;font-size:0.76rem;color:var(--dim)">${
              occupiedByOther
                ? `En uso por ${esc(meta?.broadcast?.emitterName || 'otro')}`
                : isSelfEmitter
                  ? 'Transmitiendo en escenario'
                  : 'Pantalla o archivos locales'
            }</p>
          </div>
        </div>

        <div id="sf" class="ss-bc-glass-body">
          ${
            occupiedByOther
              ? `<div class="ss-tx-lock-box">
                  <span>Escenario ocupado.</span>
                  ${isHost ? `<button type="button" class="tr-g" data-bc="release">Retomar</button>` : ''}
                </div>`
              : ''
          }

          <div class="ss-bc-card ${isSelfEmitter && bSource === 'screen' ? 'is-active-source' : ''}">
            <div class="ss-bc-card-header">
              <div class="ss-bc-card-icon">${iconScreenShare()}</div>
              <div class="ss-bc-card-titles">
                <b>Compartir Pantalla</b>
                <small>Ventana, app o pantalla HD</small>
              </div>
            </div>
            <div class="ss-bc-card-action">
              ${
                isSelfEmitter && bSource === 'screen'
                  ? `<button type="button" class="tr-b ss-tx-stop" data-bc="stop">Detener pantalla</button>`
                  : `<button type="button" class="tr-b" data-bc="screen" ${
                      occupiedByOther || !canDisplay ? 'disabled' : ''
                    }>${canDisplay ? 'Compartir ahora' : 'No disponible'}</button>`
              }
            </div>
          </div>

          <div class="ss-bc-card ${isSelfEmitter && bSource === 'media' ? 'is-active-source' : ''}">
            <div class="ss-bc-card-header">
              <div class="ss-bc-card-icon">${iconMediaPlaylist()}</div>
              <div class="ss-bc-card-titles">
                <div style="display:flex;align-items:center;gap:6px">
                  <b>Playlist Multimedia</b>
                  <span class="ss-count-badge">${items.length}</span>
                </div>
                <small>Videos y fotos locales</small>
              </div>
            </div>

            <input type="file" id="bc-file-input" multiple accept="video/*,image/*" hidden />
            <div class="ss-tx-picker-row">
              <button type="button" class="tr-g" data-bc="pick-files" ${occupiedByOther ? 'disabled' : ''}>Agregar archivos</button>
              ${
                items.length > 0
                  ? `<button type="button" class="tr-g" data-bc="clear-files" style="flex:0 0 auto;padding:10px 12px">Vaciar</button>`
                  : ''
              }
            </div>

            ${
              items.length > 0
                ? `<div class="ss-tx-playlist">
                    ${items
                      .map((it, idx) => {
                        const on = idx === bc.activeIndex;
                        return `
                          <div class="ss-tx-item ${on ? 'on' : ''}">
                            <button type="button" class="ss-tx-item-btn" data-bc-item="${idx}">
                              <span>${esc(it.name)}</span>
                              <small>${it.kind === 'image' ? 'Foto' : 'Video'}</small>
                            </button>
                            <button type="button" class="orb sm" data-bc-del="${esc(it.id)}" aria-label="Eliminar">${iconClose()}</button>
                          </div>`;
                      })
                      .join('')}
                  </div>`
                : `<div class="ss-tx-empty">Sin archivos en playlist.</div>`
            }

            ${
              items.length > 0
                ? `<div class="ss-tx-controls">
                    <div class="ss-tx-transport">
                      <button type="button" class="orb sm" data-bc="prev" aria-label="Anterior">${iconPrev()}</button>
                      <button type="button" class="orb sm active-mint" data-bc="toggle-play" aria-label="${bc.playing ? 'Pausar' : 'Reproducir'}">${bc.playing ? iconPause() : iconPlay()}</button>
                      <button type="button" class="orb sm" data-bc="next" aria-label="Siguiente">${iconNext()}</button>
                      <button type="button" class="orb sm ${bc.loop ? 'active-mint' : ''}" data-bc="toggle-loop" aria-label="Bucle">${iconLoop()}</button>
                      <span class="ss-tx-time">${formatDuration(bc.currentTime)} / ${formatDuration(bc.duration)}</span>
                    </div>

                    ${
                      activeItem?.kind !== 'image'
                        ? `<input type="range" id="bc-seek" min="0" max="${Math.max(1, Math.floor(bc.duration || 1))}" value="${Math.floor(bc.currentTime || 0)}" class="cs-slider" aria-label="Progreso" />`
                        : ''
                    }

                    <div class="ss-tx-vol">
                      ${iconVolume()}
                      <input type="range" id="bc-vol" min="0" max="1" step="0.05" value="${bc.volume}" class="cs-slider" aria-label="Volumen" />
                    </div>
                  </div>`
                : ''
            }

            <div class="ss-tx-acts" style="margin-top:8px">
              ${
                isSelfEmitter && bSource === 'media'
                  ? `<button type="button" class="tr-b ss-tx-stop" data-bc="stop">Detener emisión</button>`
                  : `<button type="button" class="tr-b" data-bc="start-media" ${
                      occupiedByOther || items.length === 0 ? 'disabled' : ''
                    }>${streamActive && isSelfEmitter ? 'Cambiar a playlist' : 'Emitir Playlist'}</button>`
              }
            </div>
          </div>
        </div>
      </section>
    `;
  }

  if (sheet === 'people') {
    const { peers, self, roomCapacity, isRoomFull, orderedPeers, kickArmedId, meta } = ctx;
    const isHost = self?.role === 'host';
    const emitterId = meta?.emitterPeerId || null;
    return `
      <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
        <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
        <h2 id="sh">Sala · ${peers.length}${self?.role === 'host' && roomCapacity < 100 ? `/${roomCapacity}` : ''}</h2>
        <div id="sf">
          ${
            isHost
              ? `<div class="row">
                  <span><b>Invitar</b><small>${
                    isRoomFull ? `Sala llena` : 'Enlace o código'
                  }</small></span>
                  <button type="button" class="orb sm active-mint" ${isRoomFull ? 'disabled' : ''} data-act="open-invite" aria-label="Invitar">${iconInvite()}</button>
                </div>`
              : ''
          }
          <small class="px-title">Tu estado</small>
          <div class="px-row">${['Vuelvo enseguida', 'En pausa', 'No disponible'].map((t) => `<button type="button" class="px" data-status="${t}">${t}</button>`).join('')}<button type="button" class="px" data-status="">Disponible</button></div>
          ${isHost ? '<div class="px-row"><button type="button" class="px" data-host="muteMic">Silenciar a todos</button><button type="button" class="px" data-host="allowMic">Permitir micros</button><button type="button" class="px" data-host="toWaiting">Todos a espera</button></div>' : ''}
          ${orderedPeers
            .map((p) => {
              const isMe = p.peerId === self?.peerId;
              const isEmitting = emitterId === p.peerId || p.isEmitter;
              return `
                <div class="row ss-prow">
                  <i class="av" style="background:${getPeerTint(p.peerId)}">${S_MARK}</i>
                  <span>
                    <b class="ss-person">${isMe ? 'Tú' : esc(p.name)}</b>
                    <small>${isEmitting ? 'Emitiendo' : p.role === 'host' ? 'Anfitrión' : 'Invitado'}${p.handRaised ? ' · Mano' : ''} · Cam ${p.camOn ? 'sí' : 'no'} · Mic ${p.micOn ? 'sí' : 'no'}${p.status ? ` · ${esc(p.status)}` : ''}</small>
                    ${isHost && !isMe ? `<span class="px-row"><button type="button" class="px" data-host="${p.micHeld ? 'allowMic' : 'muteMic'}" data-peer="${esc(p.peerId)}">${p.micHeld ? 'Permitir micro' : 'Silenciar'}</button>${!p.camOn ? `<button type="button" class="px" data-host="askCam" data-peer="${esc(p.peerId)}">${p.camAsked ? 'Pedir otra vez' : 'Pedir cámara'}</button>` : ''}<button type="button" class="px" data-host="toWaiting" data-peer="${esc(p.peerId)}">A espera</button></span>` : ''}
                  </span>
                  <div class="ss-acts">
                  ${
                    isHost
                      ? `<button type="button" class="orb sm ${isEmitting ? 'active-mint' : ''}" aria-pressed="${isEmitting}" data-grant-emitter="${isEmitting ? '' : esc(p.peerId)}" title="${isEmitting ? 'Quitar escenario' : 'Dar escenario'}" aria-label="Escenario">${iconBroadcastPro(isEmitting)}</button>`
                      : ''
                  }
                  ${
                    !isMe
                      ? `<button type="button" class="orb sm" data-report="${esc(p.peerId)}" data-report-name="${esc(p.name)}" title="Reportar" aria-label="Reportar a ${esc(p.name)}">${iconFlag()}</button>`
                      : ''
                  }
                  ${
                    isHost && !isMe
                      ? `<button type="button" class="orb sm rm ${kickArmedId === p.peerId ? 'arm' : ''}" data-kick="${esc(p.peerId)}" data-kick-name="${esc(p.name)}" aria-label="Quitar">${iconClose()}</button>`
                      : ''
                  }
                  </div>
                </div>`;
            })
            .join('')}
        </div>
      </section>
    `;
  }

  if (sheet === 'report') {
    const { reportTarget } = ctx;
    return `
      <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
        <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
        <h2 id="sh">Reportar a ${esc(reportTarget?.name || '')}</h2>
        <p>Solo lo ve la administración. La otra persona no recibe aviso.</p>
        <div id="sf">
          ${[
            ['menor', 'Parece menor de 18'],
            ['acoso', 'Acoso o insultos'],
            ['captura', 'Graba o captura sin permiso'],
            ['estafa', 'Estafa o publicidad'],
            ['otro', 'Otro motivo'],
          ]
            .map(([k, label]) => `<button type="button" class="row ss-reason" data-report-reason="${k}">${label}</button>`)
            .join('')}
        </div>
      </section>
    `;
  }

  if (sheet === 'view') {
    const { fitContain, screenSharing, viewMode = 'grid', facingMode = 'user', orientation = 'auto' } = ctx;
    const canDisplay = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);
    return `
      <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
        <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
        <h2 id="sh">Vista y Pantalla</h2>
        <div id="sf">
          <div class="cs-row" style="margin-bottom:10px">
            <div class="cs-label"><b>Modo de sala</b></div>
            <div class="cs-seg">
              ${[
                ['grid', 'Cuadrícula'],
                ['focus', 'Destacado'],
                ['cinema', 'Panorama'],
              ]
                .map(
                  ([k, lbl]) =>
                    `<button type="button" class="${viewMode === k ? 'on' : ''}" data-view-mode="${k}">${lbl}</button>`,
                )
                .join('')}
            </div>
          </div>
          <div class="cs-row" style="margin-bottom:10px">
            <div class="cs-label"><b>Orientación</b></div>
            <div class="cs-seg">
              ${[
                ['auto', 'Auto'],
                ['landscape', 'Horizontal'],
                ['portrait', 'Vertical'],
              ]
                .map(
                  ([k, lbl]) =>
                    `<button type="button" class="${orientation === k ? 'on' : ''}" data-view-orient="${k}">${lbl}</button>`,
                )
                .join('')}
            </div>
          </div>
          <div class="row">
            <span><b>Ajuste de video</b><small>${fitContain ? 'Completo' : 'Llenar'}</small></span>
            <button type="button" class="orb sm ${!fitContain ? 'active-mint' : ''}" aria-pressed="${!fitContain}" data-view="full">${iconFit()}</button>
          </div>
          <div class="row">
            <span><b>Voltear cámara</b><small>${facingMode === 'environment' ? 'Trasera' : 'Frontal'}</small></span>
            <button type="button" class="orb sm ${facingMode === 'environment' ? 'active-mint' : ''}" data-view="flip">${iconSwap()}</button>
          </div>
        </div>
      </section>
    `;
  }

  if (sheet === 'mod') {
    const { meta, endRoomArmed } = ctx;
    const locked = Boolean(meta?.locked);
    const waitingRoom = Boolean(meta?.waitingRoom);
    const hasEmitter = Boolean(meta?.emitterPeerId);
    return `
      <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
        <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
        <h2 id="sh">Administración</h2>
        <div id="sf">
          ${(ctx.waiting || [])
            .map(
              (w) => `<div class="row">
                  <span><b>${esc(w.name)}</b><small>Quiere entrar</small></span>
                  <button type="button" class="wait-btn p" data-admit="${esc(w.peerId)}">Admitir</button>
                  <button type="button" class="wait-btn" data-reject="${esc(w.peerId)}">No</button>
                </div>`,
            )
            .join('')}
          ${
            hasEmitter
              ? `<div class="row">
                  <span><b>Liberar escenario</b></span>
                  <button type="button" class="orb sm active-mint" data-mod="releaseEmitter">${iconBroadcastPro(true)}</button>
                </div>`
              : ''
          }
          <div class="row">
            <span><b>Bloquear sala</b><small>${locked ? 'Activa' : 'Abierta'}</small></span>
            <button type="button" class="orb sm ${locked ? 'active-mint' : ''}" aria-pressed="${locked}" data-mod="lock">${iconLock(!locked)}</button>
          </div>
          <div class="row">
            <span><b>Sala de espera</b><small>${waitingRoom ? 'Aprobación manual' : 'Entrada directa'}</small></span>
            <button type="button" class="orb sm ${waitingRoom ? 'active-mint' : ''}" aria-pressed="${waitingRoom}" data-mod="waitingRoom">${iconShield()}</button>
          </div>
          <div class="row">
            <span><b style="color:var(--danger)">Cerrar SUITE para todos</b></span>
            <button type="button" class="orb sm rm ${endRoomArmed ? 'arm' : ''}" data-mod="endRoom">${iconLeave()}</button>
          </div>
        </div>
      </section>
    `;
  }

  if (sheet === 'acct') {
    const { self, user, nameInput, editingName, draftName, avatar } = ctx;
    const displayName = self?.name || nameInput || 'Invitado';
    return `
      <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
        <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
          ${
            avatar
              ? `<img src="${esc(avatar)}" alt="${esc(displayName)}" width="48" height="48" style="width:48px;height:48px;border-radius:50%;object-fit:cover;border:1.5px solid rgba(79, 107, 224,0.45)" />`
              : `<i class="av" style="width:48px;height:48px;font-size:1.25rem">${esc((displayName || 'S').charAt(0).toUpperCase())}</i>`
          }
          <div>
            <h2 id="sh" style="margin:0;padding:0;font-size:1.15rem">${esc(displayName)}</h2>
            <p id="sp" style="margin:2px 0 0;font-size:0.78rem">${esc(user?.plan || (self?.role === 'host' ? 'Anfitrión' : 'Invitado'))}</p>
          </div>
        </div>
        <div id="sf">
          <div class="row">
            <span><b>Nombre</b><small>${esc(displayName)}</small></span>
            <button type="button" class="orb sm" data-act="${editingName ? 'cancel-name' : 'edit-name'}" aria-label="Editar nombre">${editingName ? iconClose() : iconUsers()}</button>
          </div>
          ${
            editingName
              ? `<form id="room-name-form" style="display:flex;gap:8px;margin-top:4px;margin-bottom:8px">
                  <input id="room-draft-name" type="text" maxlength="24" value="${esc(draftName)}" placeholder="Tu nombre" style="flex:1;min-width:0;padding:10px 12px;border-radius:12px;border:1px solid var(--ln);background:var(--s2);color:var(--moon);font:500 0.92rem var(--sys);outline:none" />
                  <button type="submit" style="padding:0 14px;border-radius:12px;border:0;background:var(--green);color:var(--ink);font:600 0.88rem var(--sys);cursor:pointer">Guardar</button>
                </form>`
              : ''
          }
          ${avatar ? '<button type="button" class="row ss-opt" data-act="remove-avatar"><span><b>Quitar foto</b><small>Vuelves a la S</small></span></button>' : ''}
          <h3 class="ss-group">En esta sala</h3>
          <button type="button" class="row ss-opt" data-act="toggle-mic" aria-pressed="${Boolean(self?.micOn)}"><span><b>Micrófono</b><small>${self?.micHeld ? 'Bloqueado por el anfitrión' : self?.micOn ? 'Te escuchan' : 'En silencio'}</small></span><i class="ss-sw"></i></button>
          <button type="button" class="row ss-opt" data-act="toggle-cam" aria-pressed="${Boolean(self?.camOn)}"><span><b>Cámara</b><small>${self?.camOn ? 'Te ven' : 'Apagada'}</small></span><i class="ss-sw"></i></button>
          <button type="button" class="row ss-opt" data-act="toggle-hand" aria-pressed="${Boolean(self?.handRaised)}"><span><b>Pedir la palabra</b><small>${self?.handRaised ? 'Tu mano está arriba' : 'Levanta la mano'}</small></span><i class="ss-sw"></i></button>
          <div class="row">
            <span><b>Foto de perfil</b><small>${avatar ? 'Personalizada' : 'Sin foto'}</small></span>
            <button type="button" class="orb sm ${avatar ? 'active-mint' : ''}" data-act="edit-avatar" aria-label="Foto de perfil">${iconCam()}</button>
          </div>
        </div>
      </section>
    `;
  }

  if (sheet === 'suite' || sheet === 'app') {
    const { self, user, silentMode, subtitlesActive, chatSettings, meta, viewMode, orientation, fitContain, facingMode, code, peers = [], roomCapacity, waiting = [] } = ctx;
    const isHost = self?.role === 'host';
    const isAdmin = user?.role === 'admin';
    const chev = '<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M9 5l7 7-7 7-1.8-1.8L12.4 12 7.2 6.8z"/></svg>';
    const row = (title, sub, act, extra = '') => `
          <button type="button" class="row ss-opt" data-act="${act}" ${extra}>
            <span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${chev}
          </button>`;
    const toggle = (title, sub, on, attrs) => `
          <button type="button" class="row ss-opt" ${attrs} aria-pressed="${Boolean(on)}">
            <span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><i class="ss-sw"></i>
          </button>`;
    const head = (text) => `<h3 class="ss-group">${text}</h3>`;
    const seg = (title, attr, options, current) => `
          <div class="cs-row"><div class="cs-label"><b>${title}</b></div>
            <div class="cs-seg">${options.map(([k, l]) => `<button type="button" class="${current === k ? 'on' : ''}" ${attr}="${k}">${l}</button>`).join('')}</div>
          </div>`;
    const link = (href, title, sub) => `<a class="row ss-opt" href="${href}" target="_blank" rel="noopener"><span><b>${title}</b><small>${sub}</small></span>${chev}</a>`;
    const sheetHtml = (title, sub, tabs, tabAttr, tab, body) => `
      <section class="sheet suite-sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
        <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
        <h2 id="sh">${title}</h2>
        <p id="sp">${sub}</p>
        <div class="suite-tabs" role="tablist">
          ${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === tab}" ${tabAttr}="${k}">${l}</button>`).join('')}
        </div>
        <div id="sf">${body}
        </div>
      </section>
    `;

    if (sheet === 'suite') {
      const tabs = [['av', 'Pantalla'], ['room', 'Sala']];
      if (isHost) tabs.push(['host', waiting.length ? `Anfitrión (${waiting.length})` : 'Anfitrión']);
      const tab = tabs.some(([k]) => k === ctx.suiteTab) ? ctx.suiteTab : 'av';
      const panels = {
        av: () =>
          seg('Modo de vista', 'data-view-mode', [['grid', 'Cuadrícula'], ['focus', 'Destacado'], ['cinema', 'Panorama']], viewMode) +
          seg('Orientación', 'data-view-orient', [['auto', 'Auto'], ['landscape', 'Horizontal'], ['portrait', 'Vertical']], orientation || 'auto') +
          head('Video') +
          toggle('Llenar el cuadro', fitContain ? 'Se ve completo' : 'Sin franjas', !fitContain, 'data-view="full"') +
          toggle('Modo espejo', 'Solo cambia cómo te ves tú', ctx.mirror, 'data-act="toggle-mirror"') +
          row('Voltear cámara', facingMode === 'environment' ? 'Usando la trasera' : 'Usando la frontal', 'flip-cam') +
          head('Ambiente') +
          toggle('Subtítulos', 'Lo que se dice, en texto', subtitlesActive, 'data-act="toggle-subtitles"') +
          row('Reacciones', 'Envía una a toda la sala', 'open-reactions'),
        room: () =>
          head(`Tu Suite · ${code || ''}`) +
          row('Participantes', self?.role === 'host' && roomCapacity < 100 ? `${peers.length} de ${roomCapacity}` : `${peers.length}`, 'open-people') +
          row('Invitar', 'WhatsApp, Telegram, X y más', 'open-invite') +
          row('Copiar enlace', 'Quien lo abra entra a esta sala', 'copy-link') +
          row('Copiar código', code || '', 'copy-code') +
          row('Transmitir', 'Pantalla, videos o fotos', 'open-broadcast') +
          head('Sonido y conexión') +
          toggle('Sonidos y avisos', silentMode ? 'En silencio' : 'Activos', !silentMode, 'data-act="toggle-silent"') +
          row('Reconectar cámara y micrófono', 'Si dejaron de verte u oírte', 'retry-media') +
          row('Prueba de sonido', '', 'sound-test'),
        host: () =>
          (waiting.length > 1 ? '<div class="px-row"><button type="button" class="px" data-host="admitAll">Admitir a todos</button></div>' : '') +
          (waiting.length
            ? waiting.map((w) => `<div class="row"><span><b>${esc(w.name)}</b><small>Quiere entrar</small></span><button type="button" class="wait-btn p" data-admit="${esc(w.peerId)}">Admitir</button><button type="button" class="wait-btn" data-reject="${esc(w.peerId)}">No</button></div>`).join('')
            : '<div class="row"><span><b>Nadie esperando</b><small>Aquí aparece quien pida entrar</small></span></div>') +
          head('Puerta') +
          toggle('Sala de espera', meta?.waitingRoom ? 'Tú apruebas cada entrada' : 'Entrada directa', meta?.waitingRoom, 'data-mod="waitingRoom"') +
          toggle('Cerrar la puerta', meta?.locked ? 'Nadie más puede entrar' : 'Abierta', meta?.locked, 'data-mod="lock"') +
          head('Sala') +
          toggle('Pausa', meta?.pause ? 'Todos ven el anuncio' : 'Muestra el anuncio a todos', meta?.pause, 'data-mod="pause"') +
          toggle('Silenciar audio de la sala', meta?.audioOff ? 'Nadie oye nada' : 'Se oye normal', meta?.audioOff, 'data-mod="audioOff"') +
          row('Moderar participantes', 'Dar escenario o sacar a alguien', 'open-people') +
          (meta?.emitterPeerId ? `<button type="button" class="row ss-opt" data-mod="releaseEmitter"><span><b>Liberar escenario</b><small>Detiene la transmisión actual</small></span>${chev}</button>` : '') +
          `<button type="button" class="row ss-opt ss-danger" data-mod="endRoom"><span><b>Cerrar la Suite para todos</b><small>Te pide confirmar</small></span>${chev}</button>`,
      };
      return sheetHtml('Ajustes de la sala', 'Tu pantalla, tu sala y quién entra.', tabs, 'data-stab', tab, panels[tab]());
    }

    const tabs = [['app', 'App'], ['chat', 'Chat'], ['cuenta', 'Cuenta']];
    const tab = tabs.some(([k]) => k === ctx.appTab) ? ctx.appTab : 'app';
    const panels = {
      app: () =>
        head('Avisos') +
        toggle('Sonidos y avisos', silentMode ? 'En silencio' : 'Activos', !silentMode, 'data-act="toggle-silent"') +
        head('Aplicación') +
        row('Actualizar app', `Versión ${APP_VERSION}`, 'app-update') +
        (isAdmin ? row('Administración', 'Panel del dueño', 'open-admin') : '') +
        head('Legal') +
        link('/terminos.html', 'Términos', 'Reglas de uso, +18') +
        link('/privacidad.html', 'Aviso de privacidad', 'Qué se guarda y qué no'),
      chat: () => `<div class="chat-settings" id="suite-chat">${chatSettingsHtml(chatSettings)}</div>`,
      cuenta: () =>
        `<div class="row"><span><b>${user ? esc(user.name || self?.name || 'Tu cuenta') : 'Entraste como invitado'}</b><small>${user ? esc(user.email || 'Sesión iniciada') : 'Sin cuenta, solo esta sala'}</small></span></div>` +
        row('Mi perfil', 'Nombre, foto y cómo te ven', 'open-acct') +
        (user ? row('Cerrar sesión', 'Solo tu cuenta, sigues en la sala', 'logout') : ''),
    };
    return sheetHtml('Cuenta y app', 'Lo que se queda contigo en cualquier sala.', tabs, 'data-atab', tab, panels[tab]());
  }

  if (sheet === 'tienda') {
    return renderMiniTiendaHtml();
  }

  return '';
}

export function renderMiniTiendaHtml() {
  const balance = getLatidosBalance();
  const perks = getPurchasedPerks();

  return `
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
      <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
      <h2 id="sh">Mini Tienda de Recompensas</h2>
      <p id="sp">Canjea los Latidos que recibes en tu Suite.</p>
      <div id="sf">
        <div class="tienda-balance-card">
          <div class="tienda-balance-info">
            <b>Tus Latidos Disponibles</b>
          </div>
          <div class="tienda-balance-num">
            ${iconReaction('heartbeat')}
            <span id="tienda-balance-val">${balance}</span>
          </div>
        </div>

        <div class="tienda-grid">
          ${DIGITAL_PERKS.map((perk) => {
            const isUnlocked = perks.includes(perk.id);
            return `
              <div class="perk-card" data-perk-id="${perk.id}">
                <div class="perk-meta">
                  <b>${esc(perk.title)}</b>
                  <small>${esc(perk.desc)}</small>
                </div>
                <button type="button" class="perk-action-btn ${isUnlocked ? 'unlocked' : ''}" data-act-perk="${perk.id}" ${isUnlocked ? 'disabled' : ''}>
                  ${isUnlocked ? 'Activado ✓' : `Canjear (${perk.cost} Latidos)`}
                </button>
              </div>
            `;
          }).join('')}
        </div>

        <div class="row2" style="margin-top:14px">
          <button type="button" class="tr-b" data-act="invite-more" style="background:var(--crimson);color:#fff">Invitar amigos</button>
        </div>
      </div>
    </section>
  `;
}

export function bindMiniTiendaEvents(container, { onClose, onToast, onOpenInvite }) {
  container.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-act="close"]');
    if (closeBtn) {
      onClose();
      return;
    }

    const inviteBtn = e.target.closest('[data-act="invite-more"]');
    if (inviteBtn) {
      if (onOpenInvite) onOpenInvite();
      return;
    }

    const perkBtn = e.target.closest('[data-act-perk]');
    if (perkBtn) {
      const perkId = perkBtn.getAttribute('data-act-perk');
      const res = unlockPerk(perkId);
      if (res.ok) {
        perkBtn.classList.add('unlocked');
        perkBtn.disabled = true;
        perkBtn.textContent = 'Activado ✓';
        const valEl = container.querySelector('#tienda-balance-val');
        if (valEl) valEl.textContent = String(getLatidosBalance());
        playSpatialHeartbeatSound();
        onToast(`¡${res.perk?.title || 'Recompensa'} activada!`);
      } else {
        onToast(res.error || 'No se pudo canjear');
      }
    }
  });
}

export class SuperKeyController {
  constructor(mountEl, { onClose, onToast }) {
    this.mountEl = mountEl;
    this.onClose = onClose;
    this.onToast = onToast;
    this.history = [];
    this.busy = false;

    this._render();
    this._bindEvents();
  }

  _render() {
    this.mountEl.innerHTML = `
      <section class="sk-sheet" role="dialog" aria-modal="true" aria-labelledby="sk-title">
        <header class="sk-header">
          <div class="sk-header-title">
            ${iconSuperKey()}
            <div>
              <h3 id="sk-title">SUPER KEY</h3>
              <span>Compañero Oficial</span>
            </div>
          </div>
          <button type="button" class="orb sm x" id="sk-close-btn" aria-label="Cerrar">${iconClose()}</button>
        </header>
        <div class="sk-body" id="sk-messages">
          <div class="sk-msg assistant">
            Qué onda, qué gusto que estés aquí. Soy SUPER KEY. Escríbeme como te salga, sin prisa y sin preocuparte por decirlo bien. Te acompaño.
          </div>
        </div>
        <form class="sk-footer" id="sk-form">
          <input type="text" class="sk-input" id="sk-input" placeholder="Escribe a SUPER KEY…" maxlength="400" autocomplete="off" />
          <button type="submit" class="sk-send-btn" id="sk-send" aria-label="Enviar mensaje">Enviar</button>
        </form>
      </section>
    `;
  }

  _bindEvents() {
    const closeBtn = this.mountEl.querySelector('#sk-close-btn');
    closeBtn?.addEventListener('click', () => this.onClose?.());

    const form = this.mountEl.querySelector('#sk-form');
    const input = this.mountEl.querySelector('#sk-input');
    const chips = this.mountEl.querySelector('#sk-chips');

    chips?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-sk-prompt]');
      if (!chip || this.busy) return;
      const prompt = chip.getAttribute('data-sk-prompt');
      this._sendMessage(prompt);
    });

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input?.value?.trim();
      if (!text || this.busy) return;
      input.value = '';
      this._sendMessage(text);
    });

    setTimeout(() => input?.focus(), 150);
  }

  async _sendMessage(text) {
    if (this.busy) return;
    this.busy = true;

    const msgsEl = this.mountEl.querySelector('#sk-messages');
    const sendBtn = this.mountEl.querySelector('#sk-send');
    if (sendBtn) sendBtn.disabled = true;

    const userDiv = document.createElement('div');
    userDiv.className = 'sk-msg user';
    userDiv.textContent = text;
    msgsEl.appendChild(userDiv);
    msgsEl.scrollTop = msgsEl.scrollHeight;

    this.history.push({ role: 'user', text });

    const typingDiv = document.createElement('div');
    typingDiv.className = 'sk-msg assistant';
    typingDiv.innerHTML = '<span style="opacity:0.65">Te leo con calma…</span>';
    msgsEl.appendChild(typingDiv);
    msgsEl.scrollTop = msgsEl.scrollHeight;

    try {
      const res = await fetch('/api/gemini/super-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(loadSuiteUser()?.token ? { Authorization: `Bearer ${loadSuiteUser().token}` } : {}),
          ...(window.__ssRoomAuth?.() || {}),
        },
        body: JSON.stringify({ message: text, history: this.history.slice(0, -1) }),
      });
      const data = await res.json().catch(() => null);
      typingDiv.remove();

      let reply = data?.reply || 'Todo listo en tu Suite. Cuentas conmigo para cualquier función dentro de la sala.';
      reply = reply.replace(/\s*\¿[^\?\n]+\?\s*$/i, '').trim() || reply;

      const replyDiv = document.createElement('div');
      replyDiv.className = 'sk-msg assistant';
      replyDiv.textContent = reply;
      msgsEl.appendChild(replyDiv);
      msgsEl.scrollTop = msgsEl.scrollHeight;

      this.history.push({ role: 'model', text: reply });
    } catch {
      typingDiv.remove();
      const errDiv = document.createElement('div');
      errDiv.className = 'sk-msg assistant';
      errDiv.textContent = 'Aquí estoy contigo. Hubo un leve parpadeo de red pero tu Suite sigue protegida.';
      msgsEl.appendChild(errDiv);
    } finally {
      this.busy = false;
      if (sendBtn) sendBtn.disabled = false;
      this.mountEl.querySelector('#sk-input')?.focus();
    }
  }

  destroy() {}
}

export function renderQuickPeekHtml(peer, selfPeerId, isHost = false, isEmitting = false) {
  if (!peer) return '';
  return `
    <div class="pv" id="pv"></div>
    <div class="pm">
      <div>
        <b>${esc(peer.name)}</b>
        <span>${isEmitting ? 'Emitiendo' : peer.role === 'host' ? 'Anfitrión' : 'Espectador'}</span>
      </div>
      <div class="a">
        ${
          isHost
            ? `<button type="button" class="orb ${isEmitting ? 'active-mint' : ''}" data-pk="grant" aria-label="${isEmitting ? 'Retirar escenario' : 'Ceder escenario'}" title="${isEmitting ? 'Retirar escenario' : 'Ceder escenario'}">${iconBroadcastPro(isEmitting)}</button>`
            : ''
        }
        ${
          peer.peerId !== selfPeerId
            ? `<button type="button" class="orb" data-pk="wave" aria-label="Enviar una onda">${iconWave()}</button>`
            : ''
        }
        <button type="button" class="orb" data-pk="close" aria-label="Cerrar">${iconClose()}</button>
      </div>
    </div>
  `;
}

const AVATAR_FILTERS = [
  { id: 'none', label: 'Original', css: 'none' },
  { id: 'cine', label: 'Cine', css: 'contrast(1.12) saturate(1.2)' },
  { id: 'noir', label: 'Obsidiana', css: 'grayscale(1) contrast(1.2)' },
  { id: 'warm', label: 'Ámbar', css: 'sepia(0.3) saturate(1.25) contrast(1.06)' },
];

export class AvatarEditorController {
  constructor(mountEl, { onClose, onSaved, onToast }) {
    this.mountEl = mountEl;
    this.onClose = onClose;
    this.onSaved = onSaved;
    this.onToast = onToast;

    this.existingAvatar = getStoredAvatar('');
    this.img = null;
    this.camStream = null;
    this.capturing = false;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.filterId = 'none';
    this._dragging = false;
    this._dragStart = null;
    this._mounted = true;

    this._render();
    this._bind();

    if (this.existingAvatar) {
      this._loadSrc(this.existingAvatar);
    }
  }

  _loadSrc(src) {
    const img = new Image();
    img.onload = () => {
      if (!this._mounted) return;
      this.img = img;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this._drawPreview();
      this._syncControls();
    };
    img.src = src;
  }

  _stopCamera() {
    if (this.camStream) {
      this.camStream.getTracks().forEach((t) => t.stop());
      this.camStream = null;
    }
    this.capturing = false;
  }

  async _startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.onToast?.('Cámara no disponible en este navegador');
      return;
    }
    try {
      this._stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      if (!this._mounted) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.camStream = stream;
      this.capturing = true;
      this._renderCameraState();
    } catch {
      this.onToast?.('Permiso de cámara denegado');
    }
  }

  _snapFromCamera() {
    const video = this.mountEl.querySelector('#av-cam-vid');
    if (!video || !video.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const ctx = c.getContext('2d');
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0);
    const dataUrl = c.toDataURL('image/jpeg', 0.9);
    this._stopCamera();
    this._renderCameraState();
    this._loadSrc(dataUrl);
  }

  _drawPreview(targetCanvas = null, size = 256) {
    const canvas = targetCanvas || this.mountEl.querySelector('#av-canvas');
    if (!canvas) return;
    if (canvas.width !== size) canvas.width = size;
    if (canvas.height !== size) canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#08080b';
    ctx.fillRect(0, 0, size, size);
    if (!this.img) return;

    const flt = AVATAR_FILTERS.find((f) => f.id === this.filterId)?.css || 'none';
    ctx.save();
    ctx.filter = flt;
    const baseScale = Math.max(size / this.img.width, size / this.img.height);
    const scale = baseScale * this.zoom;
    const w = this.img.width * scale;
    const h = this.img.height * scale;
    const maxOffsetX = Math.max(0, (w - size) / 2);
    const maxOffsetY = Math.max(0, (h - size) / 2);
    const dx = Math.max(-maxOffsetX, Math.min(maxOffsetX, this.panX * (size / 210)));
    const dy = Math.max(-maxOffsetY, Math.min(maxOffsetY, this.panY * (size / 210)));
    ctx.drawImage(this.img, (size - w) / 2 + dx, (size - h) / 2 + dy, w, h);
    ctx.restore();
  }

  _renderCameraState() {
    const vid = this.mountEl.querySelector('#av-cam-vid');
    const canvas = this.mountEl.querySelector('#av-canvas');
    const emptyHint = this.mountEl.querySelector('#av-empty');
    const snapBtn = this.mountEl.querySelector('#av-snap-btn');
    const camBtn = this.mountEl.querySelector('[data-av="camera"]');
    if (!vid || !canvas) return;
    if (this.capturing && this.camStream) {
      vid.srcObject = this.camStream;
      vid.hidden = false;
      vid.play().catch(() => {});
      canvas.hidden = true;
      if (emptyHint) emptyHint.hidden = true;
      if (snapBtn) snapBtn.hidden = false;
      if (camBtn) camBtn.textContent = 'Cancelar cámara';
    } else {
      vid.srcObject = null;
      vid.hidden = true;
      canvas.hidden = false;
      if (emptyHint) emptyHint.hidden = Boolean(this.img);
      if (snapBtn) snapBtn.hidden = true;
      if (camBtn) camBtn.textContent = 'Tomar foto';
    }
  }

  _syncControls() {
    const emptyHint = this.mountEl.querySelector('#av-empty');
    if (emptyHint) emptyHint.hidden = Boolean(this.img) || this.capturing;
    const zoomInput = this.mountEl.querySelector('#av-zoom');
    if (zoomInput) {
      zoomInput.disabled = !this.img;
      zoomInput.value = String(this.zoom);
    }
    const saveBtn = this.mountEl.querySelector('#av-save-btn');
    if (saveBtn) saveBtn.disabled = !this.img;
    const clearBtn = this.mountEl.querySelector('#av-clear-btn');
    if (clearBtn) clearBtn.hidden = !this.img && !this.existingAvatar;
    this.mountEl.querySelectorAll('[data-av-flt]').forEach((b) => {
      b.classList.toggle('on', b.getAttribute('data-av-flt') === this.filterId);
    });
  }

  _render() {
    this.mountEl.innerHTML = `
      <section class="sheet av-editor-sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
        <button type="button" class="orb sm x" data-av="close" aria-label="Cerrar">${iconClose()}</button>
        <h2 id="sh">Foto de perfil</h2>
        <p id="sp">Sube o toma una foto, arrastra para encuadrar y aplica filtro.</p>
        <div id="sf" class="av-ed-body">
          <div class="av-ed-stage" id="av-stage">
            <canvas id="av-canvas" width="256" height="256"></canvas>
            <video id="av-cam-vid" autoplay muted playsinline hidden></video>
            <span id="av-empty" class="av-ed-empty">Elige o toma una foto</span>
          </div>
          <button type="button" class="tr-b" id="av-snap-btn" hidden style="width:100%">Capturar foto</button>
          <input type="file" id="av-file" accept="image/*" hidden />
          <div class="row2" style="margin:6px 0">
            <button type="button" data-av="pick">Elegir imagen</button>
            <button type="button" data-av="camera">Tomar foto</button>
          </div>
          <div class="cs-row" style="margin:6px 0">
            <div class="cs-label"><b>Acercar / Encuadrar</b><span>Arrastra la foto</span></div>
            <input type="range" id="av-zoom" min="1" max="2.6" step="0.05" value="1" class="cs-slider" disabled />
          </div>
          <div class="cs-row" style="margin:6px 0">
            <div class="cs-label"><b>Filtro</b></div>
            <div class="cs-seg">
              ${AVATAR_FILTERS.map(
                (f) => `<button type="button" class="${this.filterId === f.id ? 'on' : ''}" data-av-flt="${f.id}">${f.label}</button>`,
              ).join('')}
            </div>
          </div>
          <div class="row2" style="margin-top:10px;margin-bottom:0">
            <button type="button" id="av-save-btn" style="background:var(--cobalt);border-color:var(--cobalt)" disabled>Guardar foto</button>
            <button type="button" id="av-clear-btn" data-av="clear" hidden style="color:var(--danger)">Quitar</button>
          </div>
        </div>
      </section>
    `;
    this._syncControls();
  }

  _bind() {
    const stage = this.mountEl.querySelector('#av-stage');
    const fileEl = this.mountEl.querySelector('#av-file');
    const zoomEl = this.mountEl.querySelector('#av-zoom');

    stage?.addEventListener('pointerdown', (e) => {
      if (!this.img || this.capturing) return;
      this._dragging = true;
      this._dragStart = { x: e.clientX, y: e.clientY, px: this.panX, py: this.panY };
      stage.setPointerCapture?.(e.pointerId);
    });
    stage?.addEventListener('pointermove', (e) => {
      if (!this._dragging || !this._dragStart) return;
      this.panX = this._dragStart.px + (e.clientX - this._dragStart.x);
      this.panY = this._dragStart.py + (e.clientY - this._dragStart.y);
      this._drawPreview();
    });
    const endDrag = () => {
      this._dragging = false;
      this._dragStart = null;
    };
    stage?.addEventListener('pointerup', endDrag);
    stage?.addEventListener('pointercancel', endDrag);

    fileEl?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          this._stopCamera();
          this._renderCameraState();
          this._loadSrc(reader.result);
        }
      };
      reader.readAsDataURL(f);
    });

    zoomEl?.addEventListener('input', (e) => {
      this.zoom = Number(e.target.value || 1);
      this._drawPreview();
    });

    this.mountEl.addEventListener('click', (e) => {
      if (e.target.id === 'av-snap-btn') {
        this._snapFromCamera();
        return;
      }
      if (e.target.id === 'av-save-btn' && this.img) {
        const out = document.createElement('canvas');
        this._drawPreview(out, 256);
        const dataUrl = out.toDataURL('image/jpeg', 0.85);
        setStoredAvatar(dataUrl);
        this._stopCamera();
        this.onToast?.('Foto guardada');
        this.onSaved?.(dataUrl);
        return;
      }
      const flt = e.target.closest('[data-av-flt]')?.getAttribute('data-av-flt');
      if (flt) {
        this.filterId = flt;
        this._drawPreview();
        this._syncControls();
        return;
      }
      const act = e.target.closest('[data-av]')?.getAttribute('data-av');
      if (!act) return;
      if (act === 'close') {
        this._stopCamera();
        this.onClose?.();
      } else if (act === 'pick') {
        fileEl?.click();
      } else if (act === 'camera') {
        if (this.capturing) {
          this._stopCamera();
          this._renderCameraState();
        } else {
          this._startCamera();
        }
      } else if (act === 'clear') {
        setStoredAvatar('');
        this.img = null;
        this.existingAvatar = '';
        this._drawPreview();
        this._syncControls();
        this.onToast?.('Foto eliminada');
        this.onSaved?.('');
      }
    });
  }

  destroy() {
    this._mounted = false;
    this._stopCamera();
  }
}


