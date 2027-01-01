import { qrSvg } from './qr.js';
import { summaryHtml, roomsHtml, usersHtml, applySearch, downloadCsv, planOf } from './admin-control.js';
import { openShareCovers } from './share-covers.js';
import { bindGestures, drawPhoto, newEdit, photoTools } from './photo-tools.js';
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
  tagShareLink,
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
  const reason = isApp ? 'app' : 'sala';
  const linkFor = (via) => tagShareLink(opts.link, reason, via);
  const buildMsg = (link) =>
    isApp
      ? `Instala spaceSUITE: videollamadas privadas\n${link}`
      : `Te invito a mi SUITE en spaceSUITE\nCódigo: ${opts.code}\nClave: ${opts.pass || '—'}\nEntra directo: ${link}`;
  // El QR lleva su marca y, si el dueño subió imagen, se muestra sobre el código
  const qrBox = container.querySelector('[data-qr]');
  if (qrBox) {
    qrBox.innerHTML = qrSvg(linkFor('qr'));
    const art = Object.assign(new Image(), { className: 'qr-art', alt: '' });
    art.onload = () => qrBox.prepend(art);
    art.src = '/api/share/slot/qr.jpg';
  }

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
      const link = linkFor(key);
      const msg = buildMsg(link);
      const E = encodeURIComponent;
      // Todo botón de compartir deja también el mensaje en el portapapeles
      navigator.clipboard?.writeText(msg).then(() => opts.onToast('Copiado'), () => {});
      if (key === 'native') {
        if (navigator.share) {
          try {
            await navigator.share({ title: 'spaceSUITE', text: msg, url: link });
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
        openExternal(`https://t.me/share/url?url=${E(link)}&text=${E(shortMsg)}`);
        opts.onShareCompleted?.('tg');
      } else if (key === 'x') {
        openExternal(`https://x.com/intent/post?text=${E(shortMsg)}&url=${E(link)}`);
        opts.onShareCompleted?.('x');
      } else if (key === 'reddit') {
        openExternal(`https://www.reddit.com/submit?url=${E(link)}&title=${E(shortMsg)}`);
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
      const ok = await copyText(linkFor('copy'));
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

// Consumo del mes contra los 1,000 GB gratis, por plan y por cuenta (estimado)
function usageHtml(u) {
  if (!u || !u.month) return '';
  const pct = Math.min(100, u.month.percent);
  const color = u.month.percent < 60 ? 'var(--green)' : u.month.percent < 90 ? '#e0a526' : 'var(--danger)';
  const plans = (u.plans || [])
    .map((p) => `<tr><td>${esc(p.plan)}</td><td>${p.accounts}</td><td>${p.gb.toFixed(2)} GB</td></tr>`)
    .join('');
  const users = (u.users || [])
    .slice(0, 15)
    .map((x) => `<tr><td>${esc(x.name || x.email)}</td><td>${esc(x.plan || 'Sin plan')}</td><td>${x.minutesMonth} min</td><td>${x.gbMonth.toFixed(2)} GB</td></tr>`)
    .join('');
  const presence = (u.presence || [])
    .map((x) => `<tr><td>${esc(x.name || 'Sin nombre')}</td><td>${esc(x.plan || 'Sin plan')}</td><td>${esc(x.roomCode)}</td><td>${Math.max(0, Math.round((Date.now() - x.joinedAt) / 60000))} min</td></tr>`)
    .join('');
  const zones = (u.zones?.zones || [])
    .map((z) => `<tr><td>${esc(z.estado)}</td><td>${esc(z.municipio)}</td><td>${z.accounts}</td></tr>`)
    .join('');
  return `<section class="adm-usage">
    <h3>En línea ahora</h3>
    <table><thead><tr><th>Cuenta</th><th>Plan</th><th>Sala</th><th>Lleva</th></tr></thead><tbody>${presence || '<tr><td colspan="4">Nadie en sala ahora</td></tr>'}</tbody></table>
    <h4>Mapa por zona (cuentas que la eligieron)</h4>
    <table><thead><tr><th>Estado</th><th>Municipio</th><th>Cuentas</th></tr></thead><tbody>${zones || '<tr><td colspan="3">Aún no hay zonas con 3 o más cuentas</td></tr>'}</tbody></table>
    ${u.zones?.hidden ? `<p class="adm-note">${u.zones.hidden} cuenta(s) en zonas con menos de 3 no se muestran.</p>` : ''}
    <h3>Consumo del mes (estimado)</h3>
    <p><b>${u.month.gb.toFixed(1)} GB</b> de ${u.month.freeGb} GB gratis (${u.month.percent}%)</p>
    <div style="height:8px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden"><div style="width:${pct}%;height:100%;background:${color}"></div></div>
    <h4>Por plan</h4>
    <table><thead><tr><th>Plan</th><th>Cuentas</th><th>Consumo</th></tr></thead><tbody>${plans || '<tr><td colspan="3">Sin datos</td></tr>'}</tbody></table>
    <h4>Cuentas con más consumo</h4>
    <table><thead><tr><th>Cuenta</th><th>Plan</th><th>Tiempo</th><th>Consumo</th></tr></thead><tbody>${users || '<tr><td colspan="4">Sin datos</td></tr>'}</tbody></table>
    <p class="adm-note">Estimado con 300 kbps por persona vista. La cifra exacta está en el panel de Cloudflare.</p>
  </section>`;
}

export class AdminPanelController {
  constructor(mountEl, { user, onClose, onToast, tab = 'summary' }) {
    this.mountEl = mountEl;
    this.user = user;
    this.onClose = onClose;
    this.onToast = onToast;
    this.tab = tab;
    this.data = null;
    this.loading = true;
    this.error = null;
    this.busyKey = null;
    this.control = null;
    this.usage = null;
    this.userFilter = 'all';
    this.roomView = 'live';
    this.openUser = null;
    this.query = '';
    this.createOpen = false;
    this.createForm = { name: '', email: '', password: '', role: 'admin' };
    this.launch = { busy: false, sent: 0, total: 0, failed: [], done: false };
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
      if (res.ok) await Promise.all([this.fetchReports(), this.fetchControl(), this.fetchUsage()]);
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

  // Cuentas sin plan vigente, como las muestra la pestaña Cuentas (sin admins, sin bloqueadas, sin mi cuenta)
  launchList(d) {
    const blocked = new Set(this.control?.blocked || []);
    const me = (this.user?.email || '').toLowerCase();
    return (d?.users || []).filter(
      (u) => !planOf(u).days && u.role !== 'admin' && !blocked.has(u.id) && u.email.toLowerCase() !== me,
    );
  }

  launchHtml(d, dis) {
    const list = this.launchList(d);
    const L = this.launch;
    const status = L.busy
      ? `<p class="adm-note">Enviando ${L.sent + L.failed.length} de ${L.total}… No cierres esta pantalla.</p>`
      : L.done
        ? `<p class="adm-note">Resumen: ${L.sent} enviados, ${L.failed.length} con error.${
            L.failed.length ? ` Errores: ${L.failed.map((f) => esc(f.email)).join(', ')}` : ''
          }</p>`
        : '';
    return `<section class="admin-card adm-launch">
      <div class="adm-h">Invitación de lanzamiento<small>Correo a cuentas sin plan</small></div>
      <p class="adm-launch-count"><b>${list.length}</b> cuenta(s) recibirán el correo</p>
      ${status}
      <div class="adm-btns">
        <button type="button" data-launch="test" ${dis || L.busy ? 'disabled' : ''}>Enviarme prueba</button>
        <button type="button" class="adm-danger" data-launch="send" ${dis || L.busy || !list.length ? 'disabled' : ''}>Enviar invitación de lanzamiento a usuarios sin plan</button>
      </div>
    </section>`;
  }

  async handleLaunch(kind) {
    if (!this.user?.token || this.launch.busy) return;
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${this.user.token}` };
    if (kind === 'test') {
      this.launch = { busy: true, sent: 0, total: 1, failed: [], done: false };
      this._renderContent();
      try {
        const res = await fetch('/api/admin/launch-mail', { method: 'POST', headers, body: JSON.stringify({ action: 'test' }) });
        const json = await res.json();
        this.onToast(res.ok ? `Prueba enviada a ${this.user.email}` : json.error || 'No se pudo enviar la prueba');
      } catch {
        this.onToast('Error de conexión');
      } finally {
        this.launch = { ...this.launch, busy: false };
        this._renderContent();
      }
      return;
    }
    if (kind !== 'send') return;

    const emails = this.launchList(this.data).map((u) => u.email);
    if (!emails.length) return this.onToast('No hay cuentas sin plan');
    if (!window.confirm(`¿Enviar la invitación de lanzamiento a ${emails.length} cuenta(s) sin plan? Esta acción no se puede deshacer.`)) return;
    if (!window.confirm('Última confirmación: ¿enviar ahora?')) return;

    this.launch = { busy: true, sent: 0, total: emails.length, failed: [], done: false };
    this._renderContent();
    const LOTE = 20;
    try {
      for (let i = 0; i < emails.length; i += LOTE) {
        const lote = emails.slice(i, i + LOTE);
        try {
          const res = await fetch('/api/admin/launch-mail', { method: 'POST', headers, body: JSON.stringify({ action: 'batch', emails: lote }) });
          const json = await res.json();
          if (!res.ok) {
            this.launch.failed.push(...lote.map((email) => ({ email, error: json.error || 'Error del servidor' })));
          } else {
            this.launch.sent += json.sent;
            this.launch.failed.push(...json.failed);
          }
        } catch {
          this.launch.failed.push(...lote.map((email) => ({ email, error: 'Error de conexión' })));
        }
        this._renderContent();
        if (i + LOTE < emails.length) await new Promise((r) => setTimeout(r, 1000));
      }
    } finally {
      this.launch = { ...this.launch, busy: false, done: true };
      this._renderContent();
      this.onToast(`Invitación: ${this.launch.sent} enviados, ${this.launch.failed.length} con error`);
    }
  }

  async handlePass(email, days, again = false) {
    if (!this.user?.token) return;
    const what = days ? `Dar plan de ${days} día(s) a ${email}? Se suma a lo que ya tenga.` : `Quitar el PLAN a ${email}? La cuenta no se borra.`;
    if (!again && !window.confirm(what)) return;
    try {
      const res = await fetch('/api/admin/users/pass', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.user.token}` },
        body: JSON.stringify({ email, days, again }),
      });
      const json = await res.json();
      if (json.duplicate) {
        if (window.confirm(`${json.error} ¿Sumar OTRO de todos modos?`)) await this.handlePass(email, days, true);
        return;
      }
      this.onToast(res.ok ? (days ? 'Plan activado' : 'Plan quitado') : json.error || 'No se pudo');
      if (res.ok) await this.fetchMetrics();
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
        <h2 id="sh">Administrador</h2>
        <div class="admin-tabs" role="tablist" id="admin-tabs"></div>
        <div id="sf"></div>
        <div class="adm-foot">
          <button type="button" class="adm-pill" data-adm="refresh">Actualizar</button>
          <a class="adm-pill" href="/men/#dueno">Perfiles MEN</a>
          <button type="button" class="adm-pill" data-adm="close">Volver</button>
        </div>
      </section>
    `;
    this._renderContent();
  }

  _renderContent() {
    if (!this._mounted) return;
    const tabsEl = this.mountEl.querySelector('#admin-tabs');
    const bodyEl = this.mountEl.querySelector('#sf');
    if (!tabsEl || !bodyEl) return;
    // Mientras se escribe no se redibuja: el refresco cada 6 s quitaba el campo de las manos
    if (bodyEl.contains(document.activeElement) && document.activeElement.matches('input, select, textarea')) return;
    const out = document.createElement('div');

    const d = this.data;
    const news = (this.reports || []).filter((r) => r.status === 'new').length;
    const inSettings = this.tab === 'audit' || this.tab === 'brand';
    const svg = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
    const tab = (key, label, icon, on, badge = 0) => `<button type="button" aria-pressed="${on}" class="admin-tab ${on ? 'on' : ''}" data-adm-tab="${key}">${svg(icon)}<span>${label}</span>${badge ? `<i class="bdg">${badge}</i>` : ''}</button>`;
    const tabs =
      tab('summary', 'Resumen', '<path d="M4 20V10m6 10V4m6 16v-7m5 7H2"/>', this.tab === 'summary') +
      tab('rooms', 'Salas', '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', this.tab === 'rooms') +
      tab('users', 'Cuentas', '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-7 12-7 12 0m1-15a3 3 0 0 1 0 6m2 3c2 1 3 3 3 6"/>', this.tab === 'users') +
      tab('reports', 'Reportes', '<path d="M12 3 2 21h20zM12 10v4m0 3v.01"/>', this.tab === 'reports', news) +
      tab('audit', 'Ajustes', '<path d="M4 6h10m4 0h2M4 12h4m4 0h8M4 18h12m4 0h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>', inSettings);
    if (tabs !== this._lastTabs) tabsEl.innerHTML = this._lastTabs = tabs;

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
      out.innerHTML = brandAssets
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
      // Solo llega la lista al dueño; los demás administradores no ven esta parte
      if (this.photos) {
        out.innerHTML =
          '<button type="button" class="sc-open" data-adm="covers"><b>Portadas al compartir</b><small>Imagen y título para cada botón</small></button>' +
          sharePhotosHtml(this.photos, this.busyKey === 'photo') +
          out.innerHTML;
      }
    } else if (this.loading) {
      out.innerHTML = `<p>Cargando…</p>`;
    } else if (this.error) {
      out.innerHTML = `<p style="color:var(--danger)">${esc(this.error)}</p>`;
    } else if (d && this.tab === 'summary') {
      out.innerHTML = usageHtml(this.usage) + summaryHtml(d, this.control, news, formatUptime(d.summary.uptimeSec));
    } else if (d && this.tab === 'rooms') {
      out.innerHTML = roomsHtml(d.rooms, this.control, this.roomView, dis);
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

      out.innerHTML = this.launchHtml(d, dis) + createHtml + usersHtml(d.users, this.control, { me: this.user.email, filter: this.userFilter, open: this.openUser, dis });
      if (this.openUser) out.querySelector('.adm-create-toggle')?.remove();
    } else if (d && this.tab === 'reports') {
      const list = this.reports || [];
      out.innerHTML =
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
      out.innerHTML =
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
    if (inSettings) {
      const sub = (key, label) => `<button type="button" class="adm-sub ${this.tab === key ? 'on' : ''}" data-adm-tab="${key}">${label}</button>`;
      out.innerHTML = `<div class="adm-subs">${sub('audit', 'Registro')}${sub('brand', 'Marca')}</div>` + out.innerHTML;
    }
    // Solo se cambia la pantalla si hay algo nuevo, para no comerse los toques
    if (out.innerHTML !== this._lastBody) {
      const prevScroll = bodyEl.scrollTop;
      this._lastBody = out.innerHTML;
      bodyEl.innerHTML = this._lastBody;
      bodyEl.scrollTop = prevScroll;
    }
    applySearch(bodyEl, this.query);
  }

  async fetchUsage() {
    try {
      const res = await fetch('/api/admin/usage', { headers: { Authorization: `Bearer ${this.user.token}` } });
      if (res.ok) this.usage = await res.json();
    } catch {
      // se reintenta en la siguiente actualización
    }
  }

  async fetchControl() {
    try {
      const today = new Date().setHours(0, 0, 0, 0);
      const res = await fetch(`/api/admin/control?today=${today}`, { headers: { Authorization: `Bearer ${this.user.token}` } });
      if (res.ok) this.control = await res.json();
    } catch {
      // se reintenta en la siguiente actualización
    }
  }

  async handleAccount(email, action) {
    const ask = {
      block: `Bloquear a ${email}? No podrá entrar a ninguna sala. Se puede desbloquear.`,
      unblock: `Desbloquear a ${email}?`,
      delete: `ELIMINAR la cuenta ${email}? Se borra la cuenta y su plan. No se puede deshacer.`,
    }[action];
    if (!window.confirm(ask)) return;
    try {
      const res = await fetch('/api/admin/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.user.token}` },
        body: JSON.stringify({ email, action }),
      });
      const json = await res.json();
      this.onToast(res.ok ? { block: 'Cuenta bloqueada', unblock: 'Cuenta desbloqueada', delete: 'Cuenta eliminada' }[action] : json.error || 'No se pudo');
      if (res.ok) await this.fetchMetrics();
    } catch {
      this.onToast('Error de conexión');
    }
  }

  _bindEvents() {
    this.mountEl.addEventListener('input', (e) => {
      if (e.target.hasAttribute?.('data-adm-search')) {
        this.query = e.target.value;
        applySearch(this.mountEl, this.query);
        return;
      }
      const field = e.target.getAttribute?.('data-adm-field');
      if (field) this.createForm[field] = e.target.value;
    });
    this.mountEl.addEventListener('change', (e) => {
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
        else if (a === 'covers') openShareCovers(this.user.token, this.onToast);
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
      const ctl = e.target.closest('[data-ctl]');
      if (ctl) {
        const { ctl: what, value, email } = ctl.dataset;
        if (what === 'filter') this.userFilter = value;
        else if (what === 'view') this.roomView = value;
        else if (what === 'open') this.openUser = this.openUser === email ? null : email;
        else if (what === 'account') return void this.handleAccount(email, value);
        else if (what === 'copy') {
          navigator.clipboard?.writeText(email).then(() => this.onToast('Correo copiado'), () => this.onToast('No se pudo copiar'));
        } else if (what === 'csv') downloadCsv(value, this.data, this.control);
        document.activeElement?.blur?.();
        this._renderContent();
        return;
      }
      const tabBtn = e.target.closest('[data-adm-tab]');
      if (tabBtn) {
        this.tab = tabBtn.getAttribute('data-adm-tab');
        if (this.tab === 'brand') this.photoRequest();
        this._renderContent();
        return;
      }
      const launchBtn = e.target.closest('[data-launch]');
      if (launchBtn) {
        this.handleLaunch(launchBtn.getAttribute('data-launch'));
        return;
      }
      const passBtn = e.target.closest('[data-pass]');
      if (passBtn) {
        this.handlePass(passBtn.dataset.email, Number(passBtn.dataset.pass));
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
        if (action === 'endRoom' && !window.confirm(`Terminar la sala ${code}? Saca a todos.`)) return;
        if (action === 'muteAll' && !window.confirm(`Silenciar a todos en ${code}?`)) return;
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
  const size = { sm: '0.82rem', md: '0.94rem', lg: '1.08rem' }[settings.fontSize];
  return `
      <p class="cs-preview skin-${ACCENT_TOKENS[settings.accent] ? settings.accent : 'cobalto'}" style="font-size:${size}">Así se ven tus mensajes</p>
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
        <div class="cs-label"><b>Estilo del chat</b></div>
        <div class="cs-accents">
          ${Object.keys(ACCENT_TOKENS)
            .map((k) => {
              const tok = ACCENT_TOKENS[k];
              return `<button type="button" class="cs-swatch ${settings.accent === k ? 'on' : ''}" data-cs-acc="${k}"><i class="skin-${k}">Aa</i><span>${tok.label}</span></button>`;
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

import { initChatPlus, messageExtrasHtml, placeHtml } from './chat-plus.js';
import { mediaSlot, mountMedia, hasMedia } from './chat-media.js';

export class ChatHudController {
  constructor(mountEl, { embedded = false, onSend, onSendMedia, onToast, onReact, onSeen, onDelete, onTyping, onClose, onChangeTarget, onUpdateSettings, onPeerDepartedFallback, onToggleMinimize, onBell }) {
    this.onBell = onBell;
    this.mountEl = mountEl;
    this.embedded = Boolean(embedded);
    this.onSend = onSend;
    this.onReact = onReact;
    this.onSendMedia = onSendMedia;
    this.onToast = onToast || (() => {});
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
    this.settings = { opacity: 45, fontSize: 'md', soundEnabled: true, toastEnabled: true, accent: 'cobalto' };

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

  setBell(on) {
    if (!this.bellBtn || this._bellOn === on) return;
    this._bellOn = on;
    this.bellBtn.innerHTML = iconBell(!on);
    this.bellBtn.setAttribute('aria-pressed', String(on));
  }

  _buildDom() {
    this.mountEl.innerHTML = `
      <div id="chatp" class="chat-hud ${this.embedded ? 'is-embedded' : ''}" ${this.embedded ? '' : 'hidden'}>
        <div class="chat-hud-head">
          <h2 class="chat-title">Chat</h2>
          <div id="ctabs"></div>
          <div class="chat-head-acts">
            <button type="button" class="orb sm chat-icon-btn" id="chat-bell-btn" aria-label="Avisos de mensajes" title="Avisos de mensajes">${iconBell(true)}</button>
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
            <input id="ci" enterkeyhint="send" maxlength="500" aria-label="Mensaje" placeholder="Mensaje" />
            <button type="submit" class="orb sm" id="cs" aria-label="Enviar">${iconSend()}</button>
          </form>
        </div>
      </div>
    `;

    this.hudEl = this.mountEl.querySelector('#chatp');
    this.tabsEl = this.mountEl.querySelector('#ctabs');
    this.cfgBtn = this.mountEl.querySelector('#chat-cfg-btn');
    this.clsBtn = this.mountEl.querySelector('#chat-cls-btn');
    this.bellBtn = this.mountEl.querySelector('#chat-bell-btn');
    if (this.onBell) this.bellBtn.onclick = (e) => { e.stopPropagation(); this.onBell(); };
    else this.bellBtn.hidden = true;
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
    this.hudEl.dataset.skin = ACCENT_TOKENS[this.settings.accent] ? this.settings.accent : 'cobalto';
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
      : 'Mensaje';
    if (this.inputEl.placeholder !== desiredPlaceholder) {
      this.inputEl.placeholder = desiredPlaceholder;
    }

    const msgIds = visibleMessages.map((m) => m.id + JSON.stringify([m.reactions || {}, m.seenBy?.length || 0, m.deleted, m.replyTo?.text, this.translations[m.id], Boolean(m.media) && hasMedia(m.id)]));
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
            } · ${esc(formatMessageTime(m.timestamp))}</small><span>${m.deleted ? '<i class="msg-gone">Mensaje eliminado</i>' : (m.media ? mediaSlot(m) : (placeHtml(m.text) || renderLinkedTextHtml(m.text)))}</span>${messageExtrasHtml(m, this.selfPeerId, this.translations[m.id])}</div>`;
          })
          .join('');
        mountMedia(this.msgsEl, visibleMessages);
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
    this.redraw = () => this.update({ open: this.open, selfPeerId: this.selfPeerId, peers: this.peers, messages: this.messages, typingPeers: this.typingPeers, chatTarget: this.chatTarget, settings: this.settings });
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

// Un solo panel en la sala: una fila de pestañas con icono, sin subpestañas
const TI = (d) => `<svg class="ssi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  yo: TI('<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 4-6 8-6s7.200 1.8 8 6"/>'),
  pantalla: TI('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8"/>'),
  sala: TI('<circle cx="9" cy="8" r="3.5"/><path d="M2.500 20c.6-3.800 3.200-5.500 6.500-5.500s5.900 1.700 6.5 5.500M16 4.800a3.500 3.500 0 0 1 0 6.500M18 15c2 .7 3.200 2.3 3.500 5"/>'),
  anfitrion: TI('<path d="M4 18h16M4 15 3 7l5 4 4-6 4 6 5-4-1 8z"/>'),
  admin: TI('<path d="M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/><path d="m8.5 11.5 2.5 2.5 4.5-4.5"/>'),
  chat: TI('<path d="M4 5h16v11H10l-6 4z"/>'),
  app: TI('<rect x="6" y="3" width="12" height="18" rx="3"/><path d="M11 17.500h2"/>'),
  lapiz: TI('<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>'),
  camara: TI('<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.2"/>'),
  libre: TI('<circle cx="12" cy="12" r="8"/><path d="M8.5 12.500l2.500 2.500 4.500-5"/>'),
  vuelvo: TI('<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>'),
  pausa: TI('<circle cx="12" cy="12" r="8"/><path d="M10 9v6M14 9v6"/>'),
  no: TI('<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>'),
  mano: TI('<path d="M7 12V6.500a1.500 1.500 0 0 1 3 0V11V4.500a1.500 1.500 0 0 1 3 0V11V5.500a1.500 1.500 0 0 1 3 0V12V8.500a1.500 1.500 0 0 1 3 0V14c0 4-2.5 7-6.5 7-3 0-4.500-1.500-6-4l-2-3.500c-.8-1.500 1-2.5 2-1.300z"/>'),
  salir: TI('<path d="M10 4H5v16h5M14 8l4 4-4 4M9 12h9"/>'),
  panel: TI('<path d="M5 20V11M12 20V4M19 20v-6"/>'),
  perfiles: TI('<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8 17c1-2 7-2 8 0"/>'),
  persona: TI('<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 4-6 8-6s7.200 1.800 8 6"/>'),
  reconectar: TI('<path d="M20 12a8 8 0 1 1-2.400-5.700M20 4v4h-4"/>'),
  sonido: TI('<path d="M5 9h3l5-4v14l-5-4H5zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>'),
  doc: TI('<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5"/>'),
  candado: TI('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  correo: TI('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
};

function zonesHtml(current, { isHost = false, isAdmin = false, waiting = 0 } = {}) {
  const zonas = [['acct', '', 'Cuenta', I.yo], ['suite', 'av', 'Pantalla', I.pantalla], ['suite', 'room', 'Sala', I.sala]];
  if (isHost) zonas.push(['suite', 'host', 'Anfitrión', I.anfitrion]);
  zonas.push(['app', 'chat', 'Chat', I.chat], ['app', 'app', 'App', I.app]);
  if (isAdmin) zonas.push(['adm', '', 'Admin', I.admin]);
  return `<nav class="ss-zones">${zonas
    .map(([z, t, l, ico]) => `<button type="button" data-zone="${z}"${t ? ` data-ztab="${t}"` : ''} aria-current="${`${z}:${t}` === current}">${ico}<span>${l}</span>${t === 'host' && waiting ? `<i class="bdg">${waiting}</i>` : ''}</button>`)
    .join('')}</nav>`;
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
          ${isHost ? '<div class="px-row"><button type="button" class="px" data-host="muteMic">Silenciar micros</button><button type="button" class="px" data-host="allowMic">Permitir micros</button></div>' : ''}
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

  if (sheet === 'acct') {
    const { self, user, nameInput, editingName, draftName, avatar, waiting = [] } = ctx;
    const displayName = self?.name || nameInput || 'Invitado';
    const estados = [['', 'Libre', I.libre, 'Disponible'], ['Vuelvo enseguida', 'Vuelvo', I.vuelvo], ['En pausa', 'Pausa', I.pausa], ['No disponible', 'Ocupado', I.no]];
    return `
      <section class="sheet suite-sheet" role="dialog" aria-modal="true" aria-label="Mi cuenta">
        <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
        ${zonesHtml('acct:', { isHost: self?.role === 'host', isAdmin: user?.role === 'admin', waiting: waiting.length })}
        <div class="ss-yo">
          <button type="button" class="orb ss-yo-foto" data-act="edit-avatar" aria-label="Foto de perfil">
            ${avatar ? `<img src="${esc(avatar)}" alt="" />` : `<i class="av">${esc((displayName || 'S').charAt(0).toUpperCase())}</i>`}<em>${I.camara}</em>
          </button>
          <div><h2>${esc(displayName)}</h2><p>${esc(user?.plan || (self?.role === 'host' ? 'Anfitrión' : 'Invitado'))}</p></div>
          <button type="button" class="orb sm" data-act="${editingName ? 'cancel-name' : 'edit-name'}" aria-label="Editar nombre">${editingName ? iconClose() : I.lapiz}</button>
        </div>
        <div id="sf">
          ${
            editingName
              ? `<form id="room-name-form" style="display:flex;gap:8px;margin-bottom:8px">
                  <input id="room-draft-name" type="text" maxlength="24" value="${esc(draftName)}" placeholder="Tu nombre" style="flex:1;min-width:0;padding:10px 12px;border-radius:12px;border:1px solid var(--ln);background:var(--s2);color:var(--moon);font:500 0.92rem var(--sys);outline:none" />
                  <button type="submit" style="padding:0 14px;border-radius:12px;border:0;background:var(--green);color:var(--ink);font:600 0.88rem var(--sys);cursor:pointer">Guardar</button>
                </form>`
              : ''
          }
          <div class="ss-tiles">
            ${estados.map(([v, l, ico, full]) => `<button type="button" class="ss-tile ${(self?.status || '') === v ? 'on' : ''}" data-status="${v}" aria-label="${full || v}">${ico}<span>${l}</span></button>`).join('')}
          </div>
          <div class="ss-tiles">
            <button type="button" class="ss-tile ${self?.handRaised ? 'on' : ''}" data-act="toggle-hand" aria-pressed="${Boolean(self?.handRaised)}">${I.mano}<span>${self?.handRaised ? 'Bajar mano' : 'Pedir palabra'}</span></button>
            ${avatar ? `<button type="button" class="ss-tile" data-act="remove-avatar">${I.camara}<span>Quitar foto</span></button>` : ''}
            ${user ? `<button type="button" class="ss-tile" data-act="logout">${I.salir}<span>Cerrar sesión</span></button>` : ''}
          </div>
        </div>
      </section>
    `;
  }

  if (sheet === 'adm' && ctx.user?.role === 'admin') {
    const go = [['rooms', 'Salas', I.sala], ['users', 'Cuentas', I.persona], ['reports', 'Reportes', I.no], ['audit', 'Registro', I.doc], ['brand', 'Marca', I.camara]];
    return `
      <section class="sheet suite-sheet" role="dialog" aria-modal="true" aria-label="Administración">
        <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
        ${zonesHtml('adm:', { isHost: ctx.self?.role === 'host', isAdmin: true, waiting: (ctx.waiting || []).length })}
        <div id="sf"><div class="ss-tiles">
          ${go.map(([k, l, ico]) => `<button type="button" class="ss-tile" data-act="open-admin" data-adm-go="${k}">${ico}<span>${l}</span></button>`).join('')}
          <a class="ss-tile" href="/men/#dueno">${I.perfiles}<span>Perfiles MEN</span></a>
        </div></div>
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
    const tile = (label, ico, act, extra = '') => `<button type="button" class="ss-tile" data-act="${act}" ${extra}>${ico}<span>${label}</span></button>`;
    const enlace = (href, label, ico) => `<a class="ss-tile" href="${href}" target="_blank" rel="noopener">${ico}<span>${label}</span></a>`;
    const sheetHtml = (current, label, content) => `
      <section class="sheet suite-sheet" role="dialog" aria-modal="true" aria-label="${label}">
        <button type="button" class="orb sm x" data-act="close" aria-label="Cerrar">${iconClose()}</button>
        ${zonesHtml(current, { isHost, isAdmin, waiting: waiting.length })}
        <div id="sf">${content}
        </div>
      </section>
    `;

    if (sheet === 'suite') {
      const tab = ctx.suiteTab === 'room' || (ctx.suiteTab === 'host' && isHost) ? ctx.suiteTab : 'av';
      const panels = {
        av: () =>
          seg('Orientación', 'data-view-orient', [['auto', 'Auto'], ['landscape', 'Horizontal'], ['portrait', 'Vertical']], orientation || 'auto') +
          head('Video') +
          toggle('Llenar el cuadro', fitContain ? 'Se ve completo' : 'Sin franjas', !fitContain, 'data-view="full"') +
          toggle('Modo espejo', 'Solo cambia cómo te ves tú', ctx.mirror, 'data-act="toggle-mirror"') +
          row('Voltear cámara', facingMode === 'environment' ? 'Usando la trasera' : 'Usando la frontal', 'flip-cam') +
          head('Ambiente') +
          toggle('Subtítulos', 'Lo que se dice, en texto', subtitlesActive, 'data-act="toggle-subtitles"'),
        room: () =>
          head(`Tu Suite · ${code || ''}`) +
          '<div class="ss-tiles">' +
          tile(`${peers.length}${isHost && roomCapacity < 100 ? ` de ${roomCapacity}` : ''} · Personas`, I.persona, 'open-people') +
          tile('Reconectar', I.reconectar, 'retry-media', 'aria-label="Reconectar cámara y micrófono"') +
          tile('Probar sonido', I.sonido, 'sound-test') +
          '</div>',
        host: () =>
          (waiting.length > 1 ? '<div class="px-row"><button type="button" class="px" data-host="admitAll">Admitir a todos</button></div>' : '') +
          (waiting.length
            ? waiting.map((w) => `<div class="row"><span><b>${esc(w.name)}</b><small>Quiere entrar</small></span><button type="button" class="wait-btn p" data-admit="${esc(w.peerId)}">Admitir</button><button type="button" class="wait-btn" data-reject="${esc(w.peerId)}">No</button></div>`).join('')
            : '<div class="row"><span><b>Nadie esperando</b><small>Aquí aparece quien pida entrar</small></span></div>') +
          head('Puerta') +
          toggle('Sala de espera', meta?.waitingRoom ? 'Tú apruebas cada entrada' : 'Entrada directa', meta?.waitingRoom, 'data-mod="waitingRoom"') +
          toggle('Cerrar la puerta', meta?.locked ? 'Nadie más puede entrar' : 'Abierta', meta?.locked, 'data-mod="lock"') +
          head('Sala') +
          (meta?.emitterPeerId ? `<button type="button" class="row ss-opt" data-mod="releaseEmitter"><span><b>Liberar escenario</b><small>Detiene la transmisión actual</small></span>${chev}</button>` : '') +
          `<button type="button" class="row ss-opt ss-danger" data-mod="endRoom"><span><b>Cerrar la Suite para todos</b><small>Te pide confirmar</small></span>${chev}</button>`,
      };
      return sheetHtml(`suite:${tab}`, 'Ajustes de la sala', panels[tab]());
    }

    const tab = ctx.appTab === 'chat' ? 'chat' : 'app';
    const panels = {
      app: () =>
        toggle('Sonidos', silentMode ? 'En silencio' : 'Activos', !silentMode, 'data-act="toggle-silent"') +
        toggle('Avisos con la app cerrada', ctx.alerts ? 'Activados' : 'Apagados', ctx.alerts, 'data-act="toggle-bell"') +
        '<div class="ss-tiles">' +
        tile(`Actualizar v${APP_VERSION}`, I.reconectar, 'app-update') +
        enlace('/terminos.html', 'Términos', I.doc) +
        enlace('/privacidad.html', 'Privacidad', I.candado) +
        enlace('mailto:hola.spacesuite@protonmail.com?subject=SPACE%20SUITE', 'Escríbenos', I.correo) +
        '</div>',
      chat: () => `<div class="chat-settings" id="suite-chat">${chatSettingsHtml(chatSettings)}</div>`,
    };
    return sheetHtml(`app:${tab}`, 'Ajustes de la app', panels[tab]());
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
        signal: AbortSignal.timeout?.(25000),
        headers: {
          'Content-Type': 'application/json',
          ...(loadSuiteUser()?.token ? { Authorization: `Bearer ${loadSuiteUser().token}` } : {}),
          ...(window.__ssRoomAuth?.() || {}),
        },
        body: JSON.stringify({ message: text, history: this.history.slice(0, -1) }),
      });
      const data = await res.json().catch(() => null);
      typingDiv.remove();

      let reply = data?.reply || data?.error || 'No pude responder ahora. Intenta otra vez en un momento.';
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
    this.edit = newEdit();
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
      Object.assign(this.edit, newEdit());
      this.tools?.refresh();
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

  // Se dibuja al doble para que se vea nítida; se guarda a 256
  _drawPreview() {
    const canvas = this.mountEl.querySelector('#av-canvas');
    if (canvas) drawPhoto(canvas, this.img, this.edit);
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
    if (this.tools) this.tools.hidden = !this.img || this.capturing;
    const saveBtn = this.mountEl.querySelector('#av-save-btn');
    if (saveBtn) saveBtn.disabled = !this.img;
    const clearBtn = this.mountEl.querySelector('#av-clear-btn');
    if (clearBtn) clearBtn.hidden = !this.img && !this.existingAvatar;
  }

  _render() {
    this.mountEl.innerHTML = `
      <section class="sheet av-editor-sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
        <button type="button" class="orb sm x" data-av="close" aria-label="Cerrar">${iconClose()}</button>
        <h2 id="sh">Foto de perfil</h2>
        <p id="sp">Sube o toma una foto y déjala a tu gusto.</p>
        <div id="sf" class="av-ed-body">
          <div class="av-ed-stage" id="av-stage">
            <canvas id="av-canvas" width="512" height="512"></canvas>
            <video id="av-cam-vid" autoplay muted playsinline hidden></video>
            <span id="av-empty" class="av-ed-empty">Elige o toma una foto</span>
          </div>
          <button type="button" class="tr-b" id="av-snap-btn" hidden style="width:100%">Capturar foto</button>
          <input type="file" id="av-file" accept="image/*" hidden />
          <div class="row2" style="margin:6px 0">
            <button type="button" data-av="pick">Elegir imagen</button>
            <button type="button" data-av="camera">Tomar foto</button>
          </div>
          <div id="av-tools"></div>
          <div class="row2" style="margin-top:10px;margin-bottom:0">
            <button type="button" id="av-save-btn" style="background:var(--cobalt);border-color:var(--cobalt)" disabled>Guardar foto</button>
            <button type="button" id="av-clear-btn" data-av="clear" hidden style="color:var(--danger)">Quitar</button>
          </div>
        </div>
      </section>
    `;
    this.tools = photoTools(() => this.edit, () => this._drawPreview());
    this.mountEl.querySelector('#av-tools')?.append(this.tools);
    this._syncControls();
  }

  _bind() {
    const stage = this.mountEl.querySelector('#av-stage');
    const fileEl = this.mountEl.querySelector('#av-file');

    if (stage) {
      bindGestures(stage, () => this.edit, () => {
        if (this.img && !this.capturing) this._drawPreview();
      });
    }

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

    this.mountEl.addEventListener('click', (e) => {
      if (e.target.id === 'av-snap-btn') {
        this._snapFromCamera();
        return;
      }
      if (e.target.id === 'av-save-btn' && this.img) {
        const out = document.createElement('canvas');
        out.width = out.height = 256;
        out.getContext('2d').drawImage(this.mountEl.querySelector('#av-canvas'), 0, 0, 256, 256);
        const dataUrl = out.toDataURL('image/jpeg', 0.85);
        setStoredAvatar(dataUrl);
        this._stopCamera();
        this.onToast?.('Foto guardada');
        this.onSaved?.(dataUrl);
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


