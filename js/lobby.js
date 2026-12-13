import {
  dob18,
  esc,
  iconBack,
  iconBell,
  iconCam,
  iconChart,
  iconCheck,
  iconClose,
  iconDownload,
  iconEye,
  iconHeartbeat,
  iconInvite,
  iconLeave,
  iconReaction,
  iconSendPlane,
  iconShare,
  iconShield,
  iconSuperKey,
  iconUsers,
  playSpatialHeartbeatSound,
  playSound,
} from './icons.js';
import {
  activateShareTrial,
  addLatidos,
  buildRoomInviteUrl,
  clearSuiteUser,
  getLatidosBalance,
  getShareTrialState,
  getStoredAvatar,
  getStoredName,
  loadPrefs,
  savePrefs,
  saveSuiteUser,
} from './identity.js';
import {
  AdminPanelController,
  AvatarEditorController,
  SuperKeyController,
  bindMiniTiendaEvents,
  bindShareSheetEvents,
  renderMiniTiendaHtml,
  renderShareSheetHtml,
} from './sheets.js';
import { signInWithGooglePopup, signOutFirebase } from './firebase-client.js';

export class LobbyController {
  constructor(mountEl, { user, deferredPrompt, onUserChange, onEnterRoom }) {
    this.mountEl = mountEl;
    this.user = user;
    this.deferredPrompt = deferredPrompt;
    this.onUserChange = onUserChange;
    this.onEnterRoom = onEnterRoom;

    this.screen = user ? 'home' : 'welcome';
    this.sheet = null;
    this.toast = null;
    this.toastTimer = null;
    this.editingName = false;
    this.draftName = '';
    this.logoRefreshing = false;
    this.submitting = false;
    this.adminCtrl = null;
    this.touchStart = null;

    this.form = {
      regName: '',
      regEmail: '',
      regPass: '',
      regPass2: '',
      showRegPass: false,
      showRegPass2: false,
      regDob: '',
      regTerms: false,
      regWantAdmin: false,
      regAdminKey: '',
      verifyEmail: '',
      verifyCode: '',
      devCodeHint: null,
      deliveredVia: 'dev',
      logEmail: '',
      logPass: '',
      showLogPass: false,
      joinCode: '',
      joinPass: '',
      joinName: user?.name || getStoredName(''),
    };
    this.serverStatus = { loaded: false, hasAdmin: false, requiresAdminKey: false };
    this._adminTouched = false;
    this.prefs = loadPrefs();

    this.isIOS =
      typeof navigator !== 'undefined' &&
      (/iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

    this._renderLayout();
    this._bindGlobalEvents();
    this._validateSession();
    this._fetchServerStatus();

    this._onOpenInstall = () => {
      this._setSheet('install');
    };
    window.addEventListener('spacesuite:open_install', this._onOpenInstall);
  }

  _fetchServerStatus() {
    fetch('/api/auth/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (this._destroyed || !json?.ok) return;
        this.serverStatus = {
          loaded: true,
          hasAdmin: Boolean(json.hasAdmin),
          requiresAdminKey: Boolean(json.requiresAdminKey),
        };
        if (!this._adminTouched && !json.hasAdmin) {
          this.form.regWantAdmin = true;
        }
        if (this.screen === 'reg') this._renderTour();
      })
      .catch(() => {});
  }

  setDeferredPrompt(p) {
    this.deferredPrompt = p;
  }

  _validateSession() {
    if (!this.user?.token) return;
    const token = this.user.token;
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (this._destroyed) return;
        if (res.status === 401) {
          clearSuiteUser();
          this.user = null;
          this.onUserChange(null);
          this.screen = 'welcome';
          this._renderTour();
          return;
        }
        if (res.ok) {
          const json = await res.json();
          if (json.ok && json.user) {
            const refreshed = { ...json.user, token };
            saveSuiteUser(refreshed);
            this.user = refreshed;
            this.form.joinName = refreshed.name;
            this.onUserChange(refreshed);
            if (this.screen === 'home') this._renderTour();
          }
        }
      })
      .catch(() => {});
  }

  showToast(msg) {
    this.toast = msg;
    const toastEl = this.mountEl.querySelector('#lobby-toast');
    if (toastEl) {
      toastEl.textContent = msg;
      toastEl.classList.add('v');
    }
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast = null;
      if (toastEl) toastEl.classList.remove('v');
    }, 2600);
  }

  _handleLobbyRefresh() {
    this.logoRefreshing = true;
    const logos = this.mountEl.querySelectorAll('.tr-logo, .lb-logo');
    logos.forEach((el) => el.classList.add('refreshing'));
    window.setTimeout(() => {
      this.logoRefreshing = false;
      logos.forEach((el) => el.classList.remove('refreshing'));
    }, 480);
    this.showToast('Actualizado');
  }

  async _handleInstall() {
    const promptObj = this.deferredPrompt || (typeof window !== 'undefined' ? window.__PWA_PROMPT__ : null);
    if (promptObj) {
      try {
        await promptObj.prompt();
        const choice = await promptObj.userChoice;
        if (choice?.outcome === 'accepted') {
          this.showToast('¡spaceSUITE instalada en tu dispositivo!');
          addLatidos(3);
          playSpatialHeartbeatSound();
        }
        this.deferredPrompt = null;
        if (typeof window !== 'undefined') window.__PWA_PROMPT__ = null;
        this._renderTour();
        return;
      } catch (_) {}
    }
    if (this.isIOS) {
      this._setSheet('install');
    } else {
      this.showToast('Toca el menú del navegador (⋮) e "Instalar app"');
    }
  }

  _handleShareSuiteBonus() {
    if (this.user) {
      this._setSheet('invite');
    } else {
      this._setSheet('shareapp');
    }
  }

  _completeShareBonus(channel) {
    const res = activateShareTrial(channel);
    if (res.granted) {
      if (this.user && this.user.role !== 'admin' && (!this.user.plan || this.user.plan === 'Prueba gratis')) {
        this.user = { ...this.user, plan: 'Suite Privada · 7 días' };
        saveSuiteUser(this.user);
        this.onUserChange(this.user);
      }
      playSpatialHeartbeatSound();
      this.showToast('¡Compartido! 7 días de Suite privada y +3 Latidos activados');
      this._renderTour();
    } else if (res.alreadyClaimed) {
      this.showToast('Invitación lista · tu prueba de 7 días ya está activa');
    }
  }

  _renderShareSuiteBtn(withBottomMargin = false) {
    const trial = getShareTrialState();
    const badgeText = trial.claimed
      ? trial.active
        ? `Activa · ${trial.daysLeft}d`
        : 'Beneficio usado'
      : '7 días + 3 Latidos';
    return `<button type="button" class="inst ss-share-btn ${trial.active ? 'is-active' : ''}" data-act="share-suite-bonus"${withBottomMargin ? ' style="margin:0 auto 14px"' : ''}>
      ${iconShare()}
      <span>Compartir SUITE</span>
      <small>${trial.active ? '<i class="ss-share-dot" aria-hidden="true"></i>' : ''}${badgeText}</small>
    </button>`;
  }

  _handleEnterSuite() {
    if (this.user?.suiteCode) {
      this.onEnterRoom({
        roomCode: this.user.suiteCode,
        pass: this.user.suitePass,
        name: this.user.name,
        wantHost: true,
      });
      return;
    }
    const storedName = getStoredName() || '';
    if (storedName) {
      const code = 'SS-SALA-' + Math.random().toString(36).substring(2, 8).toUpperCase();
      this.onEnterRoom({
        roomCode: code,
        name: storedName,
        wantHost: true,
      });
      return;
    }
    this._setScreen('reg');
  }

  _setScreen(next) {
    this.screen = next;
    if (next === 'reg') this._fetchServerStatus();
    this._renderTour();
  }

  _setSheet(next) {
    if (this.adminCtrl) {
      this.adminCtrl.destroy();
      this.adminCtrl = null;
    }
    this.sheet = next;
    this.wrapperEl.classList.toggle('open', Boolean(next));
    this._renderSheet();
  }

  _renderLayout() {
    this.mountEl.innerHTML = `
      <div id="lobby-wrap" class="${this.sheet ? 'open' : ''}">
        <div id="tour" role="dialog" aria-modal="true" aria-label="spaceSUITE"></div>
        <div class="veil" id="lobby-veil"></div>
        <div id="lobby-sheet-slot"></div>
        <div class="toast" id="lobby-toast" role="status" aria-live="polite"></div>
      </div>
    `;
    this.wrapperEl = this.mountEl.querySelector('#lobby-wrap');
    this.tourEl = this.mountEl.querySelector('#tour');
    this.sheetSlot = this.mountEl.querySelector('#lobby-sheet-slot');
    this._renderTour();
    this._renderSheet();
  }

  _renderTour() {
    const sc = this.screen;
    const u = this.user;
    const f = this.form;
    const backBtn =
      sc !== 'welcome' && sc !== 'home'
        ? `<button type="button" class="tr-back-float" data-nav="back">${iconBack()}Atrás</button>`
        : '';

    const isStandalone =
      typeof window !== 'undefined' &&
      Boolean(
        window.matchMedia?.('(display-mode: standalone)').matches ||
          window.navigator.standalone === true ||
          document.referrer.includes('android-app://')
      );
    const showShareSuite = isStandalone || Boolean(u);

    const pwaBtnHtml = showShareSuite
      ? this._renderShareSuiteBtn(true)
      : `<button type="button" class="inst" data-act="install" style="margin:0 auto 14px">
          ${iconDownload()}
          <span>Instalar App</span>
          <small>Acceso directo</small>
        </button>`;

    let body = '';
    const avatar = getStoredAvatar('');
    if (sc === 'welcome') {
      body = `
        <div class="tr-body" style="padding-top:1.25rem">
          <div style="text-align:center;margin-bottom:1rem">
            <img src="/assets/icon-512.png?v=6" alt="spaceSUITE" width="84" height="84" style="border-radius:22px;object-fit:cover;border:1.5px solid rgba(96,165,250,0.4);box-shadow:0 12px 36px rgba(0,0,0,0.75);margin:0 auto 10px" />
            <h2 style="font-size:1.45rem;font-weight:800;color:#ffffff;margin:0 0 2px">spaceSUITE</h2>
            <p style="font-size:0.82rem;color:#94a3b8;margin:0">Video privado HD</p>
          </div>

          <div class="lb-tiles" style="grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:14px">
            <button type="button" class="lb-t g" data-act="enter-suite" style="padding:15px 12px">
              ${iconCam()}
              <span style="font-size:0.85rem;font-weight:700">Crear SUITE</span>
              <small style="color:rgba(255,255,255,0.72);font-size:0.72rem">Al instante</small>
            </button>
            <button type="button" class="lb-t" data-go="code" style="padding:15px 12px">
              ${iconInvite()}
              <span style="font-size:0.85rem;font-weight:700">Unirse</span>
              <small style="color:var(--dim);font-size:0.72rem">Con código</small>
            </button>
            <button type="button" class="lb-t" data-go="plans" style="padding:15px 12px">
              ${iconShield()}
              <span style="font-size:0.85rem;font-weight:700">Planes</span>
              <small style="color:var(--dim);font-size:0.72rem">Membresías</small>
            </button>
            <button type="button" class="lb-t" data-go="login" style="padding:15px 12px">
              ${iconUsers()}
              <span style="font-size:0.85rem;font-weight:700">Iniciar sesión</span>
              <small style="color:var(--dim);font-size:0.72rem">Tengo cuenta</small>
            </button>
          </div>

          <div style="display:flex;gap:10px;justify-content:center;margin-bottom:12px">
            <button type="button" class="btn-superkey" data-act="open-superkey">
              ${iconSuperKey()}
              <span>SUPER KEY</span>
            </button>
            <button type="button" class="btn-superkey" data-act="open-tienda" style="border-color:rgba(37, 99, 235,0.3);background:rgba(37, 99, 235,0.08);color:#60A5FA">
              ${iconReaction('heartbeat')}
              <span>Tienda</span>
            </button>
          </div>

          ${pwaBtnHtml}
        </div>
        <div class="tr-bar">
          <button type="button" class="tr-b" data-act="enter-suite" style="font-size:1rem;padding:15px;font-weight:700">Entrar a mi SUITE</button>
        </div>
      `;
    } else if (sc === 'reg') {
      body = `
        <form id="lobby-reg-form" style="display:flex;flex-direction:column;height:100%">
          <div class="tr-body">
            <div class="ss-crest-wrap">
              <img class="ss-crest-img" src="/assets/icon-512.png?v=6" alt="SPACE SUITE" width="52" height="52" />
            </div>
            <h2>Crear cuenta</h2>
            <p>Obtén tu SUITE privada con código y clave.</p>
            <input type="text" maxlength="24" placeholder="Nombre o alias" data-field="regName" value="${esc(f.regName)}" autocomplete="nickname" />
            <input type="email" maxlength="120" placeholder="Correo electrónico" data-field="regEmail" value="${esc(f.regEmail)}" autocomplete="email" />
            <div class="pw-wrap">
              <input type="${f.showRegPass ? 'text' : 'password'}" maxlength="200" placeholder="Contraseña (8+ letras y números)" data-field="regPass" value="${esc(f.regPass)}" autocomplete="new-password" />
              <button type="button" class="pw-eye" data-eye="showRegPass" aria-label="${f.showRegPass ? 'Ocultar' : 'Ver'}">${iconEye(f.showRegPass)}</button>
            </div>
            <div class="pw-wrap">
              <input type="${f.showRegPass2 ? 'text' : 'password'}" maxlength="200" placeholder="Repite la contraseña" data-field="regPass2" value="${esc(f.regPass2)}" autocomplete="new-password" />
              <button type="button" class="pw-eye" data-eye="showRegPass2" aria-label="${f.showRegPass2 ? 'Ocultar' : 'Ver'}">${iconEye(f.showRegPass2)}</button>
            </div>
            <label class="tr-d2">
              <span>Nacimiento</span>
              <input type="date" max="${dob18()}" data-field="regDob" value="${esc(f.regDob)}" />
            </label>
            <label class="tr-l">
              <input type="checkbox" data-check="regTerms" ${f.regTerms ? 'checked' : ''} />
              <span>Soy mayor de 18 y acepto los términos</span>
            </label>
          </div>
          <div class="tr-bar">
            <button type="submit" class="tr-b" ${this.submitting ? 'disabled' : ''}>${this.submitting ? 'Creando…' : 'Crear cuenta'}</button>
            <button type="button" class="tr-g" data-act="google-signin" ${this.submitting ? 'disabled' : ''}>Continuar con Google</button>
            <button type="button" class="tr-g" data-go="welcome">Volver</button>
          </div>
        </form>
      `;
    } else if (sc === 'verify') {
      body = `
        <form id="lobby-verify-form" style="display:flex;flex-direction:column;height:100%">
          <div class="tr-body">
            <h2>Activar cuenta</h2>
            <p>Código para <b>${esc(f.verifyEmail)}</b></p>
            ${
              f.deliveredVia === 'dev' && f.devCodeHint
                ? `<div class="verify-banner"><span>Código:</span><b>${esc(f.devCodeHint)}</b></div>`
                : ''
            }
            <input type="text" inputmode="numeric" maxlength="6" placeholder="Código de 6 dígitos" data-field="verifyCode" value="${esc(f.verifyCode)}" autocomplete="one-time-code" />
            <button type="button" class="tr-k" data-act="resend" ${this.submitting ? 'disabled' : ''}>Reenviar código</button>
          </div>
          <div class="tr-bar">
            <button type="submit" class="tr-b" ${this.submitting ? 'disabled' : ''}>${this.submitting ? 'Activando…' : 'Activar'}</button>
            <button type="button" class="tr-g" data-go="reg">Cambiar correo</button>
          </div>
        </form>
      `;
    } else if (sc === 'login') {
      body = `
        <form id="lobby-login-form" style="display:flex;flex-direction:column;height:100%">
          <div class="tr-body">
            <div class="ss-crest-wrap">
              <img class="ss-crest-img" src="/assets/icon-512.png?v=6" alt="SPACE SUITE" width="52" height="52" />
            </div>
            <h2>Iniciar sesión</h2>
            <p>Ingresa con tu correo o Google.</p>
            <input type="email" maxlength="120" placeholder="Correo electrónico" data-field="logEmail" value="${esc(f.logEmail)}" autocomplete="email" />
            <div class="pw-wrap">
              <input type="${f.showLogPass ? 'text' : 'password'}" maxlength="200" placeholder="Contraseña" data-field="logPass" value="${esc(f.logPass)}" autocomplete="current-password" />
              <button type="button" class="pw-eye" data-eye="showLogPass" aria-label="${f.showLogPass ? 'Ocultar' : 'Ver'}">${iconEye(f.showLogPass)}</button>
            </div>
            <button type="button" class="tr-k" data-go="reg">Crear cuenta</button>
          </div>
          <div class="tr-bar">
            <button type="submit" class="tr-b" ${this.submitting ? 'disabled' : ''}>${this.submitting ? 'Validando…' : 'Entrar'}</button>
            <button type="button" class="tr-g" data-act="google-signin" ${this.submitting ? 'disabled' : ''}>Continuar con Google</button>
            <button type="button" class="tr-g" data-go="welcome">Volver</button>
          </div>
        </form>
      `;
    } else if (sc === 'home' && u) {
      body = `
        <div class="tr-body">
          <div class="lb-h">
            <button type="button" class="tlg-btn" data-sheet="acct" aria-label="Mi cuenta y foto">
              <img class="lb-logo ${this.logoRefreshing ? 'refreshing' : ''}" src="${esc(avatar || '/assets/icon-512.png?v=6')}" alt="SPACE SUITE" width="60" height="60" style="object-fit:cover;border:1.5px solid rgba(147,197,253,0.35);border-radius:${avatar ? '50%' : '16px'};box-shadow:0 8px 20px rgba(0,0,0,0.65)" />
            </button>
            <div>
              <b>${esc(u.name)}</b>
              <small>${esc(u.plan)} · ${getLatidosBalance()} Latidos</small>
            </div>
          </div>

          <div style="display:flex;gap:10px;margin-bottom:12px">
            <button type="button" class="tr-b" data-act="enter-suite" style="flex:1;padding:12px;font-size:0.95rem;font-weight:700">Entrar a mi SUITE</button>
            <button type="button" class="btn-superkey" data-act="open-superkey">
              ${iconSuperKey()}
              <span>SUPER KEY</span>
            </button>
          </div>

          <div class="lb-tiles">
            <button type="button" class="lb-t g" data-act="new-suite">${iconCam()}<span>Nueva SUITE</span></button>
            <button type="button" class="lb-t" data-act="open-tienda">${iconReaction('heartbeat')}<span>Tienda</span></button>
            <button type="button" class="lb-t" data-go="code">${iconInvite()}<span>Unirse</span></button>
            <button type="button" class="lb-t" data-sheet="invite">${iconSendPlane()}<span>Invitar</span></button>
            ${
              u.role === 'admin'
                ? `<button type="button" class="lb-t" data-sheet="admin">${iconChart()}<span>Admin</span></button>
                   <button type="button" class="lb-t" data-go="plans">${iconShield()}<span>Planes</span></button>`
                : `<button type="button" class="lb-t" data-go="plans">${iconShield()}<span>Planes</span></button>`
            }
          </div>

          <div class="lb-card">
            <div style="display:flex;align-items:center;gap:12px;width:100%">
              <img src="/assets/aistudio/1796387806774_3f7820e4.jpg" alt="SUITE" width="44" height="44" style="border-radius:12px;object-fit:cover;flex:none;border:1px solid rgba(147,197,253,0.28)" />
              <div style="display:flex;flex-direction:column;gap:2px;min-width:0">
                <span>Mi SUITE</span>
                <b>${esc(u.suiteCode)}</b>
                <small>Clave ${esc(u.suitePass)}</small>
              </div>
            </div>
            <div class="lb-card-actions">
              <button type="button" data-act="copy-own">Copiar</button>
              <button type="button" data-sheet="invite">Compartir</button>
            </div>
          </div>

          ${this._renderShareSuiteBtn(false)}
        </div>
        <div class="tr-bar">
          <div class="tr-row2">
            <button type="button" class="tr-k" data-sheet="acct">Mi cuenta</button>
            <button type="button" class="tr-k dg" data-act="logout">Salir</button>
          </div>
        </div>
      `;
    } else if (sc === 'code') {
      body = `
        <form id="lobby-code-form" style="display:flex;flex-direction:column;height:100%">
          <div class="tr-body">
            <h2>Unirse a SUITE</h2>
            <p>Código y clave de la sala.</p>
            <input type="text" maxlength="24" placeholder="Tu nombre" data-field="joinName" value="${esc(f.joinName)}" />
            <input type="text" maxlength="24" placeholder="SS-SALA-XXXXXXXXXX" data-field="joinCode" value="${esc(f.joinCode)}" autocapitalize="characters" autocomplete="off" />
            <input type="text" maxlength="8" placeholder="Clave (opcional)" data-field="joinPass" value="${esc(f.joinPass)}" autocapitalize="characters" autocomplete="off" />
          </div>
          <div class="tr-bar">
            <button type="submit" class="tr-b">Entrar</button>
            <button type="button" class="tr-g" data-go="${u ? 'home' : 'welcome'}">Volver</button>
          </div>
        </form>
      `;
    } else if (sc === 'plans') {
      body = `
        <div class="tr-body">
          <h2>Planes</h2>
          <p>Elige tu capacidad y beneficios.</p>
          <div class="plans-container">
            <div class="plan-touch-card featured" role="button" tabindex="0" data-act="plan-vip">
              <div class="plan-line-1">
                <span class="plan-name">VIP Ilimitado</span>
                <span class="plan-price">$20.30 USD <small>/ sem</small></span>
              </div>
              <div class="plan-line-2">Hasta 8 personas con video fluido.</div>
              <div class="plan-line-3"><span class="badge-crimson">10 Latidos</span> · Audio espacial total.</div>
            </div>

            <div class="plan-touch-card" role="button" tabindex="0" data-act="plan-connect">
              <div class="plan-line-1">
                <span class="plan-name">Connect 30 Días</span>
                <span class="plan-price">$24.50 USD <small>único</small></span>
              </div>
              <div class="plan-line-2">120 llamadas 1:1 y 150 timbres prioritarios.</div>
              <div class="plan-line-3">SUITE fija y subtítulos en vivo.</div>
            </div>

            <div class="plan-touch-card" role="button" tabindex="0" data-act="plan-shield">
              <div class="plan-line-1">
                <span class="plan-name">Escudo 14 Días</span>
                <span class="plan-price">$14.00 USD <small>único</small></span>
              </div>
              <div class="plan-line-2">Acceso libre sin límite de horario.</div>
              <div class="plan-line-3">50 timbres + asistencia SUPER KEY.</div>
            </div>
          </div>
        </div>
        <div class="tr-bar">
          ${!u ? `<button type="button" class="tr-b" data-go="reg">Crear cuenta</button>` : ''}
          <button type="button" class="tr-g" data-go="${u ? 'home' : 'welcome'}">Volver</button>
        </div>
      `;
    }

    this.tourEl.innerHTML = `${backBtn}${body}`;
  }

  _renderSheet() {
    this.sheetSlot.innerHTML = '';
    const sh = this.sheet;
    const u = this.user;
    if (!sh) return;

    if (sh === 'superkey') {
      this.adminCtrl = new SuperKeyController(this.sheetSlot, {
        onClose: () => this._setSheet(null),
        onToast: (m) => this.showToast(m),
      });
      return;
    }

    if (sh === 'tienda') {
      this.sheetSlot.innerHTML = renderMiniTiendaHtml();
      bindMiniTiendaEvents(this.sheetSlot, {
        onClose: () => this._setSheet(null),
        onToast: (m) => this.showToast(m),
        onOpenInvite: () => this._setSheet('invite'),
      });
      return;
    }

    if (sh === 'admin' && u && u.role === 'admin') {
      this.adminCtrl = new AdminPanelController(this.sheetSlot, {
        user: u,
        onClose: () => this._setSheet(null),
        onToast: (m) => this.showToast(m),
      });
      return;
    }

    if (sh === 'invite' && u) {
      const trial = getShareTrialState();
      this.sheetSlot.innerHTML = renderShareSheetHtml({
        mode: 'invite',
        code: u.suiteCode,
        pass: u.suitePass,
        link: buildRoomInviteUrl(u.suiteCode, u.suitePass),
        trialOffer: !trial.claimed,
        hasSwitchApp: true,
        hasOpenInstall: true,
      });
      bindShareSheetEvents(this.sheetSlot, {
        mode: 'invite',
        code: u.suiteCode,
        pass: u.suitePass,
        link: buildRoomInviteUrl(u.suiteCode, u.suitePass),
        onClose: () => this._setSheet(null),
        onToast: (m) => this.showToast(m),
        onSwitchToAppShare: () => this._setSheet('shareapp'),
        onOpenInstall: () => this._setSheet('install'),
        onShareCompleted: (ch) => this._completeShareBonus(ch),
      });
      return;
    }

    if (sh === 'shareapp') {
      const link = typeof window !== 'undefined' ? window.location.origin + '/' : '';
      const trial = getShareTrialState();
      this.sheetSlot.innerHTML = renderShareSheetHtml({
        mode: 'shareapp',
        link,
        trialOffer: !trial.claimed,
      });
      bindShareSheetEvents(this.sheetSlot, {
        mode: 'shareapp',
        link,
        onClose: () => this._setSheet(null),
        onToast: (m) => this.showToast(m),
        onShareCompleted: (ch) => this._completeShareBonus(ch),
      });
      return;
    }

    if (sh === 'avatar') {
      this.adminCtrl = new AvatarEditorController(this.sheetSlot, {
        onClose: () => this._setSheet(u ? 'acct' : null),
        onSaved: () => {
          this._renderTour();
          this._setSheet(u ? 'acct' : null);
        },
        onToast: (m) => this.showToast(m),
      });
      return;
    }

    if (sh === 'acct' && u) {
      const avatar = getStoredAvatar('');
      this.sheetSlot.innerHTML = `
        <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
          <button type="button" class="orb sm x" data-lsh="close" aria-label="Cerrar">${iconClose()}</button>
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
            ${
              avatar
                ? `<img src="${esc(avatar)}" alt="${esc(u.name)}" width="52" height="52" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:1.5px solid rgba(96,165,250,0.45)" />`
                : `<i class="av" style="width:52px;height:52px;font-size:1.25rem">${esc((u.name || 'S').charAt(0).toUpperCase())}</i>`
            }
            <div>
              <h2 id="sh" style="margin:0;padding:0;font-size:1.18rem">${esc(u.name)}</h2>
              <p id="sp" style="margin:2px 0 0;font-size:0.78rem">${esc(u.plan)}</p>
            </div>
          </div>
          <div id="sf">
            <div class="row">
              <span><b>Foto de perfil</b><small>${avatar ? 'Personalizada' : 'Subir o capturar'}</small></span>
              <button type="button" class="orb sm ${avatar ? 'active-mint' : ''}" data-lsh="edit-avatar">${iconCam()}</button>
            </div>
            ${
              u.role === 'admin'
                ? `<div class="row"><span><b>Admin</b><small>Métricas y salas</small></span><button type="button" class="orb sm active-mint" data-lsh="admin">${iconChart()}</button></div>`
                : ''
            }
            <div class="row"><span><b>Planes</b><small>${esc(u.plan)}</small></span><button type="button" class="orb sm" data-lsh="plans">${iconCheck()}</button></div>
            <div class="row">
              <span><b>Nombre</b><small>${this.editingName ? 'Mínimo 2 letras' : esc(u.name)}</small></span>
              <button type="button" class="orb sm" data-lsh="${this.editingName ? 'cancel-name' : 'edit-name'}" aria-label="${
                this.editingName ? 'Cancelar' : 'Editar nombre'
              }">${this.editingName ? iconClose() : iconUsers()}</button>
            </div>
            ${
              this.editingName
                ? `<form id="lobby-name-form" style="display:flex;gap:8px;margin-top:4px;margin-bottom:8px">
                    <input id="lobby-draft-name" type="text" maxlength="24" value="${esc(this.draftName)}" placeholder="Tu nombre" style="flex:1;min-width:0;padding:10px 12px;border-radius:12px;border:1px solid var(--ln);background:var(--s2);color:var(--moon);font:500 0.92rem var(--sys);outline:none" />
                    <button type="submit" style="padding:0 14px;border-radius:12px;border:0;background:var(--green);color:var(--ink);font:600 0.88rem var(--sys);cursor:pointer">Guardar</button>
                  </form>`
                : ''
            }
            <div class="row"><span><b>Sonidos y avisos</b><small>Alertas, volumen y pantalla</small></span><button type="button" class="orb sm" data-lsh="prefs">${iconBell()}</button></div>
            <div class="row"><span><b>Compartir app</b></span><button type="button" class="orb sm" data-lsh="shareapp">${iconShare()}</button></div>
            <div class="row"><span><b style="color:var(--danger)">Cerrar sesión</b></span><button type="button" class="orb sm rm" data-lsh="logout">${iconLeave()}</button></div>
          </div>
        </section>
      `;
      if (this.editingName) {
        this.sheetSlot.querySelector('#lobby-draft-name')?.focus();
      }
      return;
    }

    if (sh === 'prefs') {
      const notifPerm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
      const notifLabel = notifPerm === 'granted' ? 'Activadas' : notifPerm === 'denied' ? 'Bloqueadas en navegador' : notifPerm === 'unsupported' ? 'No soportadas' : 'Pendientes';
      this.sheetSlot.innerHTML = `
        <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
          <button type="button" class="orb sm x" data-lsh="close" aria-label="Cerrar">${iconClose()}</button>
          <h2 id="sh">Alertas y Pantalla</h2>
          <p id="sp">Sonidos, notificaciones y orientación.</p>
          <div id="sf">
            <div class="row">
              <span><b>Efectos de sonido</b><small>${this.prefs.snd ? 'Activos' : 'Silenciados'}</small></span>
              <button type="button" class="orb sm ${this.prefs.snd ? 'active-mint' : ''}" data-pref="snd">${iconBell(!this.prefs.snd)}</button>
            </div>
            <div class="row" style="flex-direction:column;align-items:stretch;gap:6px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <b>Volumen</b>
                <small id="prefs-vol-val">${this.prefs.volume}%</small>
              </div>
              <div style="display:flex;gap:8px;align-items:center">
                <input type="range" min="0" max="100" step="5" value="${this.prefs.volume}" class="cs-slider" data-pref-vol style="flex:1" />
                <button type="button" class="tr-g" data-act="test-sound" style="padding:6px 12px;min-height:36px;font-size:0.78rem">Probar</button>
              </div>
            </div>
            <div class="row">
              <span><b>Vibración háptica</b><small>${this.prefs.vib ? 'Activa' : 'Apagada'}</small></span>
              <button type="button" class="orb sm ${this.prefs.vib ? 'active-mint' : ''}" data-pref="vib">${iconBell(!this.prefs.vib)}</button>
            </div>
            <div class="row">
              <span><b>Notificaciones reales</b><small>${notifLabel}</small></span>
              <button type="button" class="orb sm ${notifPerm === 'granted' ? 'active-mint' : ''}" data-act="req-notif" ${notifPerm === 'unsupported' ? 'disabled' : ''}>${iconBell(notifPerm === 'denied')}</button>
            </div>
            <div class="row" style="flex-direction:column;align-items:stretch;gap:6px">
              <b>Orientación de sala</b>
              <select data-pref-orientation style="width:100%;padding:10px;border-radius:10px;background:var(--s2);border:1px solid var(--ln);color:#fff">
                <option value="auto" ${this.prefs.orientation === 'auto' ? 'selected' : ''}>Automática</option>
                <option value="landscape" ${this.prefs.orientation === 'landscape' ? 'selected' : ''}>Horizontal</option>
                <option value="portrait" ${this.prefs.orientation === 'portrait' ? 'selected' : ''}>Vertical</option>
              </select>
            </div>
          </div>
        </section>
      `;
      return;
    }

    if (sh === 'install') {
      const canNativePrompt = Boolean(this.deferredPrompt);
      this.sheetSlot.innerHTML = `
        <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
          <button type="button" class="orb sm x" data-lsh="close" aria-label="Cerrar">${iconClose()}</button>
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:4px">
            <img src="/assets/icon-180.png?v=6" alt="spaceSUITE" width="48" height="48" referrerpolicy="no-referrer" style="border-radius:13px;border:1px solid rgba(147,197,253,0.34);box-shadow:0 6px 18px rgba(0,0,0,0.55)" />
            <div>
              <h2 id="sh" style="margin:0">Instalar spaceSUITE</h2>
              <p id="sp" style="margin:2px 0 0">Se instala en tu pantalla de inicio con el icono oficial S.</p>
            </div>
          </div>
          <div id="sf">
            ${
              canNativePrompt
                ? `<button type="button" class="tr-b" data-lsh="prompt-install" style="width:100%;margin-bottom:10px">Instalar app ahora</button>`
                : ''
            }
            ${
              this.isIOS
                ? `<div class="kv st"><span>1</span><b>Toca Compartir (cuadro con flecha)</b></div>
                   <div class="kv st"><span>2</span><b>Añadir a pantalla de inicio</b></div>
                   <div class="kv st"><span>3</span><b>Toca Añadir</b></div>
                   <p>Usa Safari para que aparezca esa opción.</p>`
                : `<div class="kv st"><span>1</span><b>Menú del navegador (⋮)</b></div>
                   <div class="kv st"><span>2</span><b>Instalar app / Añadir a pantalla de inicio</b></div>
                   <div class="kv st"><span>3</span><b>Confirmar</b></div>
                   <p>Si no ves la opción, abre el enlace en Chrome o Brave.</p>`
            }
          </div>
        </section>
      `;
    }
  }

  _bindGlobalEvents() {
    this.mountEl.querySelector('#lobby-veil').addEventListener('click', () => this._setSheet(null));

    this.wrapperEl.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) {
        this.touchStart = null;
        return;
      }
      const target = e.target;
      const scrollable = target?.closest?.('#sf, .tr-body');
      const tag = target?.tagName?.toLowerCase();
      const blocked =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        Boolean(scrollable && scrollable.scrollTop > 4);
      this.touchStart = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        t: Date.now(),
        blocked,
      };
    });
    this.wrapperEl.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 1) this.touchStart = null;
    });
    this.wrapperEl.addEventListener('touchend', (e) => {
      const start = this.touchStart;
      this.touchStart = null;
      if (!start || start.blocked || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      const dt = Date.now() - start.t;
      if (dy >= 72 && Math.abs(dx) < 48 && dt < 900) {
        this._handleLobbyRefresh();
      }
    });

    this.tourEl.addEventListener('input', (e) => {
      const field = e.target.getAttribute?.('data-field');
      if (!field) return;
      let val = e.target.value;
      if (field === 'verifyCode') {
        val = val.replace(/\D/g, '').slice(0, 6);
        e.target.value = val;
      } else if (field === 'joinCode' || field === 'joinPass') {
        val = val.toUpperCase();
        e.target.value = val;
      }
      this.form[field] = val;
    });

    this.tourEl.addEventListener('change', (e) => {
      const chk = e.target.getAttribute?.('data-check');
      if (chk) {
        this.form[chk] = Boolean(e.target.checked);
        if (chk === 'regWantAdmin') {
          this._adminTouched = true;
          this._renderTour();
        }
      }
    });

    this.tourEl.addEventListener('click', (e) => {
      const eyeBtn = e.target.closest('[data-eye]');
      if (eyeBtn) {
        const key = eyeBtn.getAttribute('data-eye');
        this.form[key] = !this.form[key];
        const show = this.form[key];
        const input = eyeBtn.previousElementSibling;
        if (input) input.type = show ? 'text' : 'password';
        eyeBtn.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Ver contraseña');
        eyeBtn.innerHTML = iconEye(show);
        return;
      }

      const goBtn = e.target.closest('[data-go]');
      if (goBtn) {
        this._setScreen(goBtn.getAttribute('data-go'));
        return;
      }

      const navBtn = e.target.closest('[data-nav]');
      if (navBtn) {
        const next = this.user ? 'home' : this.screen === 'verify' ? 'reg' : 'welcome';
        this._setScreen(next);
        return;
      }

      const shBtn = e.target.closest('[data-sheet]');
      if (shBtn) {
        this._setSheet(shBtn.getAttribute('data-sheet'));
        return;
      }

      const actBtn = e.target.closest('[data-act]');
      if (!actBtn) return;
      const act = actBtn.getAttribute('data-act');
      if (act === 'refresh') this._handleLobbyRefresh();
      else if (act === 'install') this._handleInstall();
      else if (act === 'enter-suite') this._handleEnterSuite();
      else if (act === 'open-superkey') this._setSheet('superkey');
      else if (act === 'open-tienda') this._setSheet('tienda');
      else if (act === 'share-suite-bonus') this._handleShareSuiteBonus();
      else if (act === 'plan-vip') this.showToast('Plan VIP seleccionado');
      else if (act === 'plan-connect') this.showToast('Plan Connect 30 días seleccionado');
      else if (act === 'plan-shield') this.showToast('Pase Escudo 14 días seleccionado');
      else if (act === 'resend') this._handleResendCode();
      else if (act === 'test-sound') {
        playSound('msg');
        this.showToast('Prueba de sonido reproducida');
      }
      else if (act === 'new-suite' && this.user) {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let suffix = '';
        let pass = '';
        for (let i = 0; i < 6; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
        for (let i = 0; i < 4; i++) pass += chars[Math.floor(Math.random() * chars.length)];
        this.onEnterRoom({
          roomCode: `SS-SALA-${suffix}`,
          pass,
          name: this.user.name,
          wantHost: true,
        });
      } else if (act === 'copy-own' && this.user) {
        navigator.clipboard
          ?.writeText(`Código: ${this.user.suiteCode}\nClave: ${this.user.suitePass}`)
          .then(() => this.showToast('Copiado'))
          .catch(() => this.showToast('No se pudo copiar'));
      } else if (act === 'google-signin') {
        this._handleGoogleSignIn();
      } else if (act === 'logout') {
        this._logout();
      }
    });

    this.tourEl.addEventListener('submit', (e) => {
      e.preventDefault();
      if (e.target.id === 'lobby-reg-form') this._handleRegister();
      else if (e.target.id === 'lobby-verify-form') this._handleVerifyEmail();
      else if (e.target.id === 'lobby-login-form') this._handleLogin();
      else if (e.target.id === 'lobby-code-form') this._handleJoinByCode();
    });

    this.sheetSlot.addEventListener('click', async (e) => {
      const shAct = e.target.closest('[data-act]')?.getAttribute('data-act');
      if (shAct === 'test-sound') {
        playSound('msg');
        if (this.prefs.vib && 'vibrate' in navigator) {
          try { navigator.vibrate(55); } catch (_) {}
        }
        this.showToast('Sonido reproducido');
        return;
      }
      if (shAct === 'req-notif') {
        if (typeof Notification === 'undefined') return;
        try {
          const res = await Notification.requestPermission();
          this.showToast(res === 'granted' ? 'Notificaciones activadas' : 'Permiso no concedido');
          this._renderSheet();
        } catch {
          this.showToast('No se pudieron activar');
        }
        return;
      }

      const lsh = e.target.closest('[data-lsh]')?.getAttribute('data-lsh');
      if (lsh) {
        if (lsh === 'close') this._setSheet(null);
        else if (lsh === 'admin') this._setSheet('admin');
        else if (lsh === 'prefs') this._setSheet('prefs');
        else if (lsh === 'shareapp') this._setSheet('shareapp');
        else if (lsh === 'edit-avatar') this._setSheet('avatar');
        else if (lsh === 'plans') {
          this._setSheet(null);
          this._setScreen('plans');
        } else if (lsh === 'edit-name') {
          this.draftName = this.user?.name || '';
          this.editingName = true;
          this._renderSheet();
        } else if (lsh === 'cancel-name') {
          this.editingName = false;
          this._renderSheet();
        } else if (lsh === 'logout') {
          this._logout();
        } else if (lsh === 'prompt-install') {
          this._handleInstall();
        }
        return;
      }

      const prefKey = e.target.closest('[data-pref]')?.getAttribute('data-pref');
      if (prefKey) {
        this.prefs = { ...this.prefs, [prefKey]: !this.prefs[prefKey] };
        savePrefs(this.prefs);
        this._renderSheet();
      }
    });

    this.sheetSlot.addEventListener('input', (e) => {
      if (e.target.id === 'lobby-draft-name') {
        this.draftName = e.target.value;
      }
      if (e.target.matches('[data-pref-vol]')) {
        const vol = Number(e.target.value);
        this.prefs = { ...this.prefs, volume: vol };
        savePrefs(this.prefs);
        const lbl = this.sheetSlot.querySelector('#prefs-vol-val');
        if (lbl) lbl.textContent = `${vol}%`;
      }
    });

    this.sheetSlot.addEventListener('change', (e) => {
      if (e.target.matches('[data-pref-orientation]')) {
        const val = e.target.value;
        this.prefs = { ...this.prefs, orientation: val };
        savePrefs(this.prefs);
        this.showToast('Orientación guardada');
      }
    });

    this.sheetSlot.addEventListener('submit', async (e) => {
      if (e.target.id !== 'lobby-name-form' || !this.user) return;
      e.preventDefault();
      const trimmed = this.draftName.trim().slice(0, 24);
      if (trimmed.length < 2) {
        this.showToast('Escribe al menos 2 letras');
        return;
      }
      if (this.user.token) {
        try {
          await fetch('/api/auth/update-name', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${this.user.token}`,
            },
            body: JSON.stringify({ name: trimmed }),
          });
        } catch {
          // fallback
        }
      }
      const updated = { ...this.user, name: trimmed };
      this.user = updated;
      saveSuiteUser(updated);
      this.onUserChange(updated);
      this.editingName = false;
      this._renderSheet();
      this._renderTour();
      this.showToast('Listo: ahora eres ' + updated.name);
    });
  }

  _logout() {
    signOutFirebase();
    clearSuiteUser();
    this.user = null;
    this.onUserChange(null);
    this._setSheet(null);
    this._setScreen('welcome');
    this.showToast('Sesión cerrada');
  }

  async _handleGoogleSignIn() {
    if (this.submitting) return;
    this.submitting = true;
    this._renderTour();
    try {
      const user = await signInWithGooglePopup();
      saveSuiteUser(user);
      this.user = user;
      this.form.joinName = user.name;
      this.onUserChange(user);
      this.submitting = false;
      this._setScreen('home');
      this.showToast('Bienvenido a spaceSUITE');
      return;
    } catch (err) {
      this.showToast(err?.message || 'No se pudo iniciar sesión con Google');
    } finally {
      if (this.submitting) {
        this.submitting = false;
        this._renderTour();
      }
    }
  }

  async _handleRegister() {
    const f = this.form;
    const cleanName = f.regName.trim();
    if (cleanName.length < 2) return this.showToast('Escribe tu nombre o alias');
    if (!/^\S+@\S+\.\S+$/.test(f.regEmail.trim())) return this.showToast('Escribe un correo válido');
    if (f.regPass.length < 8 || !/[A-Za-z]/.test(f.regPass) || !/\d/.test(f.regPass)) {
      return this.showToast('La contraseña necesita 8+ caracteres, letras y números');
    }
    if (f.regPass !== f.regPass2) return this.showToast('Las contraseñas no coinciden');
    if (!f.regDob || f.regDob > dob18()) return this.showToast('Debes ser mayor de 18 años');
    if (!f.regTerms) return this.showToast('Acepta los términos para continuar');

    this.submitting = true;
    this._renderTour();
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName.slice(0, 24),
          email: f.regEmail.trim(),
          password: f.regPass,
          dob: f.regDob,
          wantAdmin: Boolean(f.regWantAdmin),
          adminKey: f.regAdminKey.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        this.showToast(json.error || 'No se pudo iniciar el registro');
        return;
      }
      f.verifyEmail = json.email || f.regEmail.trim().toLowerCase();
      f.verifyCode = '';
      f.deliveredVia = json.deliveredVia || 'dev';
      f.devCodeHint = json.devCode || null;
      this.submitting = false;
      this._setScreen('verify');
      this.showToast('Escribe tu código de activación');
      return;
    } catch {
      this.showToast('Error de conexión con el servidor');
    } finally {
      if (this.submitting) {
        this.submitting = false;
        this._renderTour();
      }
    }
  }

  async _handleVerifyEmail() {
    const cleanCode = this.form.verifyCode.trim();
    if (cleanCode.length < 6) return this.showToast('Escribe el código de 6 dígitos');
    this.submitting = true;
    this._renderTour();
    try {
      const res = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: this.form.verifyEmail, code: cleanCode }),
      });
      const json = await res.json();
      if (!res.ok || !json.user) {
        this.showToast(json.error || 'Código incorrecto');
        return;
      }
      saveSuiteUser(json.user);
      this.user = json.user;
      this.form.joinName = json.user.name;
      this.onUserChange(json.user);
      this.form.devCodeHint = null;
      this.form.verifyCode = '';
      this.submitting = false;
      this._setScreen('home');
      this.showToast('Cuenta activada · bienvenido a spaceSUITE');
      return;
    } catch {
      this.showToast('Error al verificar correo');
    } finally {
      if (this.submitting) {
        this.submitting = false;
        this._renderTour();
      }
    }
  }

  async _handleResendCode() {
    if (!this.form.verifyEmail) return;
    this.submitting = true;
    this._renderTour();
    try {
      const res = await fetch('/api/auth/resend-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: this.form.verifyEmail }),
      });
      const json = await res.json();
      if (!res.ok) {
        this.showToast(json.error || 'No se pudo reenviar');
        return;
      }
      this.form.deliveredVia = json.deliveredVia || 'dev';
      this.form.devCodeHint = json.devCode || null;
      this.showToast('Código nuevo enviado');
    } catch {
      this.showToast('Error de red al reenviar');
    } finally {
      this.submitting = false;
      this._renderTour();
    }
  }

  async _handleLogin() {
    const email = this.form.logEmail.trim();
    if (!/^\S+@\S+\.\S+$/.test(email) || this.form.logPass.length < 4) {
      return this.showToast('Escribe tu correo y contraseña');
    }
    this.submitting = true;
    this._renderTour();
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: this.form.logPass }),
      });
      const json = await res.json();
      if (res.status === 403 && json.requiresVerification) {
        this.form.verifyEmail = json.email || email.toLowerCase();
        this.form.verifyCode = '';
        this.form.deliveredVia = json.deliveredVia || 'dev';
        this.form.devCodeHint = json.devCode || null;
        this.submitting = false;
        this._setScreen('verify');
        this.showToast(json.error || 'Verifica tu correo electrónico');
        return;
      }
      if (!res.ok || !json.user) {
        this.showToast(json.error || 'Correo o contraseña incorrectos');
        return;
      }
      saveSuiteUser(json.user);
      this.user = json.user;
      this.form.joinName = json.user.name;
      this.onUserChange(json.user);
      this.submitting = false;
      this._setScreen('home');
      this.showToast('Bienvenido de nuevo');
      return;
    } catch {
      this.showToast('Error de conexión con el servidor');
    } finally {
      if (this.submitting) {
        this.submitting = false;
        this._renderTour();
      }
    }
  }

  _handleJoinByCode() {
    const cleanCode = this.form.joinCode.trim().toUpperCase().replace(/\s+/g, '');
    if (cleanCode.length < 4) return this.showToast('Escribe el código de SUITE');
    const normalizedCode = cleanCode.startsWith('SS-SALA-')
      ? cleanCode
      : cleanCode.length === 10 && /^[A-Z0-9]+$/.test(cleanCode)
        ? `SS-SALA-${cleanCode}`
        : cleanCode;
    const finalName = this.form.joinName.trim() || this.user?.name || 'Invitado';
    this.onEnterRoom({
      roomCode: normalizedCode,
      pass: this.form.joinPass.trim().toUpperCase() || undefined,
      name: finalName,
      wantHost: false,
    });
  }

  destroy() {
    this._destroyed = true;
    if (this._onOpenInstall) window.removeEventListener('spacesuite:open_install', this._onOpenInstall);
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    if (this.adminCtrl) this.adminCtrl.destroy();
    this.mountEl.innerHTML = '';
  }
}
