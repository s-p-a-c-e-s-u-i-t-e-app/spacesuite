import { iconShareTarget } from './icons.js';
import { askZone } from './zone-ask.js';
import { loadSocials, openSocialsForm } from './socials.js';
import { loadPlans, newPlanView, planAction, plansHtml, priceTag } from './plans.js';
import { APP_VERSION, updateApp } from './update.js';
import { alertsOn, toggleAlerts } from './push.js';
import {
  esc,
  iconBack,
  iconBell,
  iconCam,
  iconShield,
  iconClose,
  iconDownload,
  iconInvite,
  iconLeave,
  S_MARK,
  playSpatialHeartbeatSound,
  playSound,
} from './icons.js';
import {
  autoCopy,
  tagShareLink,
  buildRoomInviteUrl,
  clearSuiteUser,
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
  bindShareSheetEvents,
  renderShareSheetHtml,
} from './sheets.js';
import { preloadGoogle, signInWithProviderPopup, signOutFirebase } from './firebase-client.js';
import { loadMethods, extraLoginHtml, postAuth, telegramReturn } from './login-extra.js';
import { confirmLogout } from './confirm-logout.js';

import { planButton, openPlan, closePlan, announcePlan } from './mi-plan.js';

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
      joinCode: '',
      joinPass: '',
      joinName: user?.name || getStoredName(''),
    };
    this.prefs = loadPrefs();

    this.isIOS =
      typeof navigator !== 'undefined' &&
      (/iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

    this._renderLayout();
    this._bindGlobalEvents();
    this._validateSession();
    this.methods = {};
    this.mailSent = false;
    loadMethods().then((methods) => {
      this.methods = methods;
      if (!this._destroyed && this.screen === 'login') this._renderTour();
    });
    telegramReturn().then((result) => {
      if (this._destroyed || !result) return;
      if (result.user) this._enter(result.user);
      else this.showToast(result.error);
    });

    this._onMenu = (e) => this._openFromMenu(e.detail);
    window.addEventListener('spacesuite:menu', this._onMenu);

    this._onPwaChange = () => this._refreshInstallButton();
    window.addEventListener('spacesuite:pwa', this._onPwaChange);
  }

  setDeferredPrompt() {
    this._refreshInstallButton();
  }

  _refreshInstallButton() {
    if (this.screen === 'welcome' || this.screen === 'home') this._renderTour();
  }

  _validateSession() {
    if (!this.user?.token) return;
    const token = this.user.token;
    loadPlans(token).then((plans) => {
      if (this._destroyed || !plans) return;
      this.plans = plans;
      if (this.screen === 'home') this._renderTour();
    });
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
            // Solo sobre el inicio; si ya salió, se muestra la próxima vez
            if (!this._destroyed && this.screen === 'home') {
              announcePlan(refreshed);
              askZone(refreshed).then(() => loadSocials(refreshed, true));
            }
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
    const promptObj = window.__PWA_PROMPT__;
    if (!promptObj) return;
    window.__PWA_PROMPT__ = null;
    try {
      await promptObj.prompt();
      const choice = await promptObj.userChoice;
      if (choice?.outcome === 'accepted') {
        this.showToast('¡spaceSUITE instalada en tu dispositivo!');
        playSpatialHeartbeatSound();
      }
    } catch (_) {}
    window.dispatchEvent(new CustomEvent('spacesuite:pwa'));
  }

  _handleEnterSuite() {
    if (this.user?.suiteCode) {
      autoCopy(tagShareLink(buildRoomInviteUrl(this.user.suiteCode, this.user.suitePass), 'sala', 'copy'));
      this.onEnterRoom({
        roomCode: this.user.suiteCode,
        pass: this.user.suitePass,
        name: this.user.name,
        wantHost: true,
      });
      return;
    }
    this._setScreen('login');
  }

  // Accesos del menú de la portada
  _openFromMenu(go) {
    this._setSheet(null);
    const guest = this.user ? 'home' : 'welcome';
    if (go === 'video') this._handleEnterSuite();
    else if (go === 'login') this._setScreen(this.user ? 'home' : 'login');
    else if (go === 'code' || go === 'plans') this._setScreen(go);
    else this._setScreen(guest);
  }

  _setScreen(next) {
    if (next === 'home' && !this.plans && this.user?.token) {
      loadPlans(this.user.token).then((plans) => {
        if (this._destroyed || !plans) return;
        this.plans = plans;
        if (this.screen === 'home') this._renderTour();
      });
    }
    this.screen = next;
    this._renderTour();
  }

  handleBack() {
    if (document.getElementById('ss-miplan')) {
      closePlan();
      return true;
    }
    const confirm = document.querySelector('.ss-confirm [data-no]');
    if (confirm) {
      confirm.click();
      return true;
    }
    if (this.sheet) {
      const toAccount = this.user && ['avatar', 'prefs', 'shareapp'].includes(this.sheet);
      this._setSheet(toAccount ? 'acct' : null);
      return true;
    }
    if (this.screen === 'pay') this._setScreen('plans');
    else if (this.screen !== 'home' && this.screen !== 'welcome') this._setScreen(this.user ? 'home' : 'welcome');
    else {
      const landing = document.getElementById('landing-screen');
      if (!landing || !landing.classList.contains('hidden')) return false;
      landing.classList.remove('hidden');
      document.getElementById('landing-actions').hidden = false;
    }
    return true;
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

    const isStandalone = Boolean(
      window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true,
    );
    const pwaBtnHtml =
      !isStandalone && window.__PWA_PROMPT__
        ? `<button type="button" class="inst" data-act="install" style="margin:0 auto 14px">
          ${iconDownload()}
          <span>Instalar App</span>
          <small>Acceso directo</small>
        </button>`
        : '';

    let body = '';
    const avatar = getStoredAvatar('');
    if (sc === 'welcome') {
      body = `
        <div class="tr-body" style="padding-top:1.25rem">
          <div style="text-align:center;margin-bottom:1rem">
            <img src="/assets/icon-512.png?v=7" alt="spaceSUITE" width="84" height="84" style="border-radius:22px;object-fit:cover;border:1.5px solid rgba(79, 107, 224,0.4);box-shadow:0 12px 36px rgba(0,0,0,0.75);margin:0 auto 10px" />
            <h2 style="font-size:1.45rem;font-weight:800;color:#ffffff;margin:0 0 2px">spaceSUITE</h2>
            <p style="font-size:0.82rem;color:#94a3b8;margin:0">Video privado HD</p>
          </div>

          <div class="lb-tiles" style="grid-template-columns:1fr;gap:10px;margin-bottom:14px">
            <button type="button" class="lb-t" data-go="code">${iconInvite()}<span>Unirse con código</span><small class="lb-hint">Escribe el código que te compartieron</small></button>
          </div>

          <div style="display:flex;justify-content:center;margin-bottom:12px">
            <button type="button" class="btn-superkey" data-act="open-superkey">
              ${S_MARK}
              <span>KI</span>
            </button>
          </div>

          ${pwaBtnHtml}
          <button type="button" class="ss-ver" data-act="app-update">↻ Actualizar app · v${APP_VERSION}</button>
        </div>
        <div class="tr-bar">
          <button type="button" class="tr-b" data-act="enter-suite" style="font-size:1rem;padding:15px;font-weight:700">Entrar a mi sala</button>
        </div>
      `;
    } else if (sc === 'login') {
      body = `
        <div style="display:flex;flex-direction:column;height:100%">
          <div class="tr-body">
            <div class="ss-crest-wrap">
              <img class="ss-crest-img" src="/assets/icon-512.png?v=7" alt="SPACE SUITE" width="52" height="52" />
            </div>
            <h2>Entra a tu sala</h2>
            <p>Elige cómo entrar. Sin contraseñas nuevas.</p>
            ${extraLoginHtml(this.methods, this.form, this.mailSent, this.submitting, esc)}
          </div>
          <div class="tr-bar">
            <button type="button" class="tr-b" data-act="google-signin" ${this.submitting ? 'disabled' : ''}>${this.submitting ? 'Conectando…' : 'Continuar con Google'}</button>
            <button type="button" class="tr-g" data-go="welcome">Volver</button>
          </div>
        </div>
      `;
    } else if (sc === 'home' && u) {
      body = `
        <div class="tr-body">
          <p class="ss-marca"><svg viewBox="128 82 260 346" fill="#fff" aria-hidden="true"><path d="M240 87 L225 89 L220 91 L214 91 L193 98 L172 110 L154 127 L148 135 L140 151 L140 155 L138 158 L135 171 L134 194 L137 212 L142 227 L149 239 L160 251 L172 260 L190 269 L196 270 L211 276 L216 276 L235 282 L245 283 L257 287 L273 290 L294 300 L302 308 L306 316 L307 330 L305 338 L297 350 L283 359 L268 362 L246 362 L232 359 L223 355 L211 344 L206 335 L202 314 L199 310 L134 310 L130 316 L130 327 L134 349 L141 367 L151 382 L164 395 L172 401 L190 411 L215 419 L247 423 L268 423 L297 419 L317 413 L344 398 L359 384 L368 371 L373 361 L378 344 L380 332 L380 309 L376 288 L372 278 L359 259 L337 242 L323 235 L303 228 L299 228 L256 216 L247 215 L227 208 L216 200 L209 189 L208 175 L210 168 L215 160 L227 151 L246 146 L261 146 L280 151 L293 161 L299 172 L302 189 L305 193 L308 194 L368 194 L373 190 L374 180 L370 156 L363 139 L355 127 L336 109 L319 99 L296 91 L269 87Z"/></svg>SPACE SUITE</p>
          <button type="button" class="ss-campana${alertsOn() ? ' on' : ''}" data-act="bell" aria-pressed="${alertsOn()}" aria-label="${alertsOn() ? 'Avisos activados' : 'Activar avisos'}">
            ${iconBell(!alertsOn())}
          </button>
          <div class="ss-perfil">
            <button type="button" class="ss-perfil-foto" data-sheet="${avatar ? 'acct' : 'avatar'}" aria-label="${avatar ? 'Mi cuenta' : 'Poner mi foto'}">
              ${avatar ? `<img src="${esc(avatar)}" alt="" />` : '<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><circle cx="12" cy="8" r="4.5"/><path d="M3.5 21c.6-4.6 4.2-7 8.5-7s7.9 2.4 8.5 7z"/></svg>'}
              <i><svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path fill-rule="evenodd" d="M9 4h6l1.6 2.5H20a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2h3.4zm3 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/></svg></i>
            </button>
            <button type="button" class="ss-perfil-nombre" data-sheet="acct" aria-label="Mi cuenta"><b>${esc(u.name)}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
            <small>${esc(u.plan)}</small>
          </div>

          ${planButton(u)}
          <button type="button" class="tr-b ss-entrar" data-act="enter-suite">Entrar a mi sala</button>
          <p class="lb-hint lb-hint-c">Tu sala de siempre, con tu código</p>
          ${this._avisoReunionHtml()}

          <div class="lb-tiles">
            <button type="button" class="lb-t g" data-act="new-suite">${iconCam()}<span>Nueva sala</span><small class="lb-hint">Crea una sala nueva y comparte el enlace</small></button>
            <button type="button" class="lb-t" data-go="code">${iconInvite()}<span>Unirse</span><small class="lb-hint">Entra con el código de alguien</small></button>
            <button type="button" class="lb-t" data-go="schedule"><svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg><span>Programar</span><small class="lb-hint">Deja lista una sala para otro día</small></button>
            ${u.role === 'admin' ? `<button type="button" class="lb-t" data-sheet="admin">${iconShield()}<span>Admin</span></button>` : ''}
          </div>

          <button type="button" class="ss-codigo" data-act="copy-own" aria-label="Copiar los datos de mi sala">
            <span>Mi sala</span><b>${esc(u.suiteCode)}</b><small>Toca para copiar el código</small>
          </button>
          <div class="ss-duo">
          <button type="button" class="ss-panel" data-go="plans">
            <b>Tu llave abre la noche</b><small>Tú abres la sala y tus invitados entran gratis. Un solo pago, sin cobros automáticos.</small>
            <span class="ss-plan"><img src="/assets/brand/llave-tres.jpg" alt="" /><span><b>Suite One</b><small>Tu círculo íntimo: hasta 4, 24 horas</small></span><em>${priceTag('one')}</em></span>
            <span class="ss-plan"><img src="/assets/brand/planes.jpg" alt="" /><span><b>Suite X</b><small>Que entren más: hasta 10, 7 días</small></span><em>${priceTag('x')}</em></span>
            <span class="ss-plan"><img src="/assets/brand/planes-3.jpg" alt="" /><span><b>Suite Deluxe</b><small>La noche completa: hasta 20, 30 días y KI extra</small></span><em>${priceTag('deluxe')}</em></span>
            <span class="ss-cta">Elegir mi llave</span>
          </button>
          <div class="ss-panel ss-men">
            <b>MEN•SUITE</b><small>Este espacio es para ti: tu foto, tu nombre y tu contacto. Solo mayores de 18. Perfiles de ejemplo.</small>
            <span class="ss-profiles">
              <a class="ss-prof" href="/men/#m1" style="--t:9s;--d:-3s"><img src="/assets/men/m1.jpg" alt="Diego" loading="lazy" /><span>Diego</span></a>
              <a class="ss-prof" href="/men/#m2" style="--t:11s;--d:-6s"><img src="/assets/men/m2.jpg" alt="Mateo" loading="lazy" /><span>Mateo</span></a>
              <a class="ss-prof" href="/men/#m3" style="--t:13s;--d:-9s"><img src="/assets/men/m3.jpg" alt="Adrián" loading="lazy" /><span>Adrián</span></a>
              <a class="ss-prof" href="/men/#m4" style="--t:7s;--d:-1s"><img src="/assets/men/m4.jpg" alt="Bruno" loading="lazy" /><span>Bruno</span></a>
              <a class="ss-prof" href="/men/#m5" style="--t:9s;--d:-4s"><img src="/assets/men/m5.jpg" alt="Elías" loading="lazy" /><span>Elías</span></a>
              <a class="ss-prof" href="/men/#m6" style="--t:11s;--d:-7s"><img src="/assets/men/m6.jpg" alt="Iván" loading="lazy" /><span>Iván</span></a>
              <a class="ss-prof" href="/men/#m7" style="--t:13s;--d:-10s"><img src="/assets/men/m7.jpg" alt="Leo" loading="lazy" /><span>Leo</span></a>
              <a class="ss-prof" href="/men/#m8" style="--t:7s;--d:-2s"><img src="/assets/men/m8.jpg" alt="Andrés" loading="lazy" /><span>Andrés</span></a>
              <a class="ss-prof" href="/men/#m9" style="--t:9s;--d:-5s"><img src="/assets/men/m9.jpg" alt="Gael" loading="lazy" /><span>Gael</span></a>
            </span>
            <a class="ss-cta" href="/men/">Entrar a MEN</a>
          </div>
          </div>

          <div class="ss-pie">
            <button type="button" data-pwa="share"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.800 4M15.400 6.5l-6.800 4"/></svg><span>Compartir</span></button>
            <button type="button" class="ss-pwa-i" data-pwa="install">${iconDownload()}<span>Instalar</span></button>
            <button type="button" data-act="app-update"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.400-5.700M20 4v4h-4"/></svg><span>v${APP_VERSION}</span></button>
            <button type="button" data-act="logout">${iconLeave()}<span>Salir</span></button>
          </div>
        </div>
      `;
    } else if (sc === 'schedule' && u) {
      body = this._scheduleHtml();
    } else if (sc === 'code') {
      body = `
        <form id="lobby-code-form" style="display:flex;flex-direction:column;height:100%">
          <div class="tr-body">
            <h2>Unirse a una sala</h2>
            <p>Escribe el código de 6 letras o números que te compartieron. Si te envían el enlace completo, pégalo tal cual.</p>
            <input type="text" maxlength="24" placeholder="Tu nombre" data-field="joinName" value="${esc(f.joinName)}" />
            <label class="lb-code-label">Código de la sala
              <input type="text" class="lb-code-input" maxlength="24" placeholder="Ej. K7M2QX" data-field="joinCode" value="${esc(f.joinCode)}" autocapitalize="characters" autocomplete="off" spellcheck="false" inputmode="text" />
            </label>
            <details class="lb-pass">
              <summary>Tengo clave</summary>
              <input type="text" maxlength="8" placeholder="Clave de la sala" data-field="joinPass" value="${esc(f.joinPass)}" autocapitalize="characters" autocomplete="off" />
            </details>
          </div>
          <div class="tr-bar">
            <button type="submit" class="tr-b">Entrar</button>
            <button type="button" class="tr-g" data-go="${u ? 'home' : 'welcome'}">Volver</button>
          </div>
        </form>
      `;
    } else if (sc === 'plans' || sc === 'pay') {
      this.planView ||= newPlanView();
      const view = plansHtml(u ? this.plans : null, this.planView, sc, u ? 'home' : 'welcome');
      body = `<div class="tr-body ss-plans pl">${view.body}</div><div class="tr-bar">${view.bar}</div>`;
    }

    if (!u) preloadGoogle();
    const appLinks = sc === 'home' ? '' : '<button type="button" class="ss-pwa ss-pwa-i" data-pwa="install">Instalar app</button><button type="button" class="ss-pwa" data-pwa="share">Compartir app</button><br>';
    this.tourEl.innerHTML = `${backBtn}${body}<p class="ss-legal">${appLinks}<a href="/terminos.html" target="_blank" rel="noopener">Términos y condiciones</a> · <a href="/privacidad.html" target="_blank" rel="noopener">Privacidad</a> · <a href="mailto:hola.spacesuite@protonmail.com?subject=SPACE%20SUITE">Escríbenos</a></p>`;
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

    if (sh === 'admin' && u && u.role === 'admin') {
      this.adminCtrl = new AdminPanelController(this.sheetSlot, {
        user: u,
        onClose: () => this._setSheet(null),
        onToast: (m) => this.showToast(m),
      });
      return;
    }

    if (sh === 'invite' && u) {
      this.sheetSlot.innerHTML = renderShareSheetHtml({
        mode: 'invite',
        code: u.suiteCode,
        pass: u.suitePass,
        link: buildRoomInviteUrl(u.suiteCode, u.suitePass),
      });
      bindShareSheetEvents(this.sheetSlot, {
        mode: 'invite',
        code: u.suiteCode,
        pass: u.suitePass,
        link: buildRoomInviteUrl(u.suiteCode, u.suitePass),
        onClose: () => this._setSheet(null),
        onToast: (m) => this.showToast(m),
      });
      return;
    }

    if (sh === 'shareapp') {
      const link = typeof window !== 'undefined' ? window.location.origin + '/' : '';
      this.sheetSlot.innerHTML = renderShareSheetHtml({
        mode: 'shareapp',
        link,
      });
      bindShareSheetEvents(this.sheetSlot, {
        mode: 'shareapp',
        link,
        onClose: () => this._setSheet(null),
        onToast: (m) => this.showToast(m),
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
                ? `<img src="${esc(avatar)}" alt="${esc(u.name)}" width="52" height="52" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:1.5px solid rgba(79, 107, 224,0.45)" />`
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
              <button type="button" class="orb sm" data-lsh="edit-avatar" aria-label="Foto de perfil"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.2"/></svg></button>
            </div>
            <div class="row">
              <span><b>Nombre</b><small>${this.editingName ? 'Mínimo 2 letras' : esc(u.name)}</small></span>
              <button type="button" class="orb sm" data-lsh="${this.editingName ? 'cancel-name' : 'edit-name'}" aria-label="${
                this.editingName ? 'Cancelar' : 'Editar nombre'
              }">${this.editingName ? iconClose() : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/></svg>'}</button>
            </div>
            ${
              this.editingName
                ? `<form id="lobby-name-form" style="display:flex;gap:8px;margin-top:4px;margin-bottom:8px">
                    <input id="lobby-draft-name" type="text" maxlength="24" value="${esc(this.draftName)}" placeholder="Tu nombre" style="flex:1;min-width:0;padding:10px 12px;border-radius:12px;border:1px solid var(--ln);background:var(--s2);color:var(--moon);font:500 0.92rem var(--sys);outline:none" />
                    <button type="submit" style="padding:0 14px;border-radius:12px;border:0;background:var(--green);color:var(--ink);font:600 0.88rem var(--sys);cursor:pointer">Guardar</button>
                  </form>`
                : ''
            }
            <form id="lobby-zone-form" style="display:grid;gap:8px;margin:8px 0">
              <b>Mi ciudad</b>
              <small>Tu estado y ciudad. Solo se muestran en el mapa si lo activas. No guardamos tu ubicación exacta.</small>
              <input id="lobby-zone-estado" type="text" maxlength="40" placeholder="Estado" value="${esc(this.zoneDraft?.estado || '')}" style="padding:10px 12px;border-radius:12px;border:1px solid var(--ln);background:var(--s2);color:var(--moon);font:500 0.92rem var(--sys)" />
              <input id="lobby-zone-municipio" type="text" maxlength="40" placeholder="Ciudad" value="${esc(this.zoneDraft?.municipio || '')}" style="padding:10px 12px;border-radius:12px;border:1px solid var(--ln);background:var(--s2);color:var(--moon);font:500 0.92rem var(--sys)" />
              <label style="display:flex;gap:8px;align-items:center"><input id="lobby-zone-visible" type="checkbox" ${this.zoneDraft?.visible ? 'checked' : ''} /> Mostrarme en el mapa por zona</label>
              <div style="display:flex;gap:8px">
                <button type="submit" style="flex:1;padding:10px;border-radius:12px;border:0;background:var(--green);color:var(--ink);font:600 0.88rem var(--sys);cursor:pointer">Guardar zona</button>
                <button type="button" data-zone-clear style="padding:10px 14px;border-radius:12px;border:1px solid var(--ln);background:none;color:var(--moon);font:500 0.88rem var(--sys);cursor:pointer">Borrar</button>
              </div>
            </form>
            <div class="row"><span><b>Mis redes</b><small>X, Telegram y WhatsApp</small></span><button type="button" class="orb sm" data-lsh="socials" aria-label="Editar mis redes">${iconShareTarget('x')}</button></div>
            <div class="row"><span><b>Sonidos y avisos</b><small>Alertas, volumen y pantalla</small></span><button type="button" class="orb sm" data-lsh="prefs">${iconBell()}</button></div>
          </div>
        </section>
      `;
      if (this.editingName) {
        this.sheetSlot.querySelector('#lobby-draft-name')?.focus();
      }
      if (this.user?.token && this.zoneDraft === undefined) this._loadZone();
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
      if (field === 'joinCode' || field === 'joinPass') {
        val = val.toUpperCase();
        e.target.value = val;
      }
      this.form[field] = val;
    });

    for (const [type, on] of [['pointerdown', true], ['touchstart', true], ['pointerup', false], ['touchend', false], ['touchcancel', false]]) {
      this.tourEl.addEventListener(type, (e) => {
        const men = e.target.closest('.ss-men');
        if (!men) return;
        clearTimeout(this._menStop);
        if (on) men.classList.add('live');
        else this._menStop = setTimeout(() => men.classList.remove('live'), 1500);
      }, { passive: true });
    }
    this.tourEl.addEventListener('click', (e) => {
      const goBtn = e.target.closest('[data-go]');
      if (goBtn) {
        this._setScreen(goBtn.getAttribute('data-go'));
        return;
      }

      const navBtn = e.target.closest('[data-nav]');
      if (navBtn) {
        const next = this.user ? 'home' : 'welcome';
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
      if (act === 'mi-plan') openPlan(this.user);
      else if (act === 'app-update') updateApp();
      else if (act === 'refresh') this._handleLobbyRefresh();
      else if (act === 'install') this._handleInstall();
      else if (act === 'enter-suite') this._handleEnterSuite();
      else if (act === 'bell') toggleAlerts().then((m) => {
        if (this._destroyed) return;
        this.showToast(m);
        this._renderTour();
      });
      else if (act === 'open-superkey') this._setSheet('superkey');
      else if (act.startsWith('pass-')) {
        planAction(act, this.plans, (this.planView ||= newPlanView()), this.user?.email, (m) => this.showToast(m));
        this._renderTour();
      }
      else if (act === 'test-sound') {
        playSound('msg');
        this.showToast('Prueba de sonido reproducida');
      }
      else if (act === 'prog-enter') {
        const item = this._programadas().find((x) => x.code === actBtn.getAttribute('data-code'));
        if (item) this.onEnterRoom({ roomCode: item.code, pass: item.pass || undefined, name: this.user?.name || 'Anfitrión', wantHost: true });
      } else if (act === 'prog-copy') {
        const item = this._programadas().find((x) => x.code === actBtn.getAttribute('data-code'));
        if (item) {
          const url = tagShareLink(buildRoomInviteUrl(item.code, item.pass), 'sala', 'copy');
          const text = `${item.name}: ${this._fechaTexto(item.at)}. Entra aquí: ${url}`;
          navigator.clipboard?.writeText(text).then(() => this.showToast('Copiado para mandar'), () => this.showToast('No se pudo copiar'));
        }
      } else if (act === 'prog-del') {
        this._saveProgramadas(this._programadas().filter((x) => x.code !== actBtn.getAttribute('data-code')));
        this._renderTour();
      } else if (act === 'new-suite' && this.user) {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let suffix = '';
        let pass = '';
        for (let i = 0; i < 6; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
        for (let i = 0; i < 4; i++) pass += chars[Math.floor(Math.random() * chars.length)];
        autoCopy(tagShareLink(buildRoomInviteUrl(`SS-SALA-${suffix}`, pass), 'sala', 'copy'));
        this.onEnterRoom({
          roomCode: `SS-SALA-${suffix}`,
          pass,
          name: this.user.name,
          wantHost: true,
        });
      } else if (act === 'copy-own' && this.user) {
        navigator.clipboard
          ?.writeText(this.user.suiteCode)
          .then(() => this.showToast('Código copiado'))
          .catch(() => this.showToast('No se pudo copiar'));
      } else if (act === 'google-signin') {
        this._signIn(() => signInWithProviderPopup('google'));
      } else if (act === 'facebook-signin') {
        this._signIn(() => signInWithProviderPopup('facebook'));
      } else if (act === 'microsoft-signin') {
        this._signIn(() => signInWithProviderPopup('microsoft'));
      } else if (act === 'telegram-signin') {
        location.assign('/api/auth/telegram');
      } else if (act === 'mail-reset') {
        this.mailSent = false;
        this.form.code = '';
        this._renderTour();
      } else if (act === 'logout') {
        this._logout();
      }
    });

    this.tourEl.addEventListener('submit', (e) => {
      e.preventDefault();
      if (e.target.id === 'lobby-code-form') this._handleJoinByCode();
      if (e.target.id === 'lobby-schedule-form') this._handleSchedule(e.target);
      if (e.target.id === 'lobby-mail-form') this._handleMail();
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
        else if (lsh === 'prefs') this._setSheet('prefs');
        else if (lsh === 'socials') openSocialsForm(this.user);
        else if (lsh === 'shareapp') this._setSheet('shareapp');
        else if (lsh === 'edit-avatar') this._setSheet('avatar');
        else if (lsh === 'edit-name') {
          this.draftName = this.user?.name || '';
          this.editingName = true;
          this._renderSheet();
        } else if (lsh === 'cancel-name') {
          this.editingName = false;
          this._renderSheet();
        } else if (lsh === 'logout') {
          this._logout();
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

    this.sheetSlot.addEventListener('click', async (e) => {
      if (!e.target.matches('[data-zone-clear]') || !this.user?.token) return;
      try {
        await fetch('/api/auth/zone', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.user.token}` }, body: JSON.stringify({ clear: true }) });
      } catch {
        // se reintenta al guardar
      }
      this.zoneDraft = { estado: '', municipio: '', visible: false };
      this._renderSheet();
      this.showToast('Zona borrada');
    });

    this.sheetSlot.addEventListener('submit', async (e) => {
      if (e.target.id === 'lobby-zone-form' && this.user?.token) {
        e.preventDefault();
        const estado = this.sheetSlot.querySelector('#lobby-zone-estado')?.value.trim() || '';
        const municipio = this.sheetSlot.querySelector('#lobby-zone-municipio')?.value.trim() || '';
        const visible = Boolean(this.sheetSlot.querySelector('#lobby-zone-visible')?.checked);
        if (estado.length < 2) {
          this.showToast('Escribe tu estado');
          return;
        }
        try {
          const res = await fetch('/api/auth/zone', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.user.token}` },
            body: JSON.stringify({ estado, municipio, visible }),
          });
          if (!res.ok) throw new Error('no guardó');
          this.zoneDraft = { estado, municipio, visible };
          this.showToast('Zona guardada');
        } catch {
          this.showToast('No se pudo guardar la zona');
        }
        return;
      }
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

  async _loadZone() {
    this.zoneDraft = null;
    try {
      const res = await fetch('/api/auth/zone', { headers: { Authorization: `Bearer ${this.user.token}` } });
      if (res.ok) {
        const json = await res.json();
        this.zoneDraft = json.zone || null;
        this._renderSheet();
      }
    } catch {
      // queda vacío; se puede escribir igual
    }
  }

  async _logout() {
    if (!(await confirmLogout())) return;
    await signOutFirebase();
    clearSuiteUser();
    this.user = null;
    this.onUserChange(null);
    this._setSheet(null);
    this._setScreen('welcome');
    this.showToast('Sesión cerrada');
  }

  _enter(user) {
    saveSuiteUser(user);
    // Trae el plan recién al entrar
    queueMicrotask(() => this._validateSession());
    this.user = user;
    this.form.joinName = user.name;
    this.form.code = '';
    this.mailSent = false;
    this.onUserChange(user);
    this.submitting = false;
    this._setScreen('home');
    this.showToast('Bienvenido a spaceSUITE');
    askZone(user).then(() => loadSocials(user, true));
  }

  async _signIn(getUser) {
    if (this.submitting) return;
    this.submitting = true;
    this._renderTour();
    try {
      this._enter(await getUser());
    } catch (err) {
      this.showToast(err?.message || 'No se pudo iniciar sesión.');
    } finally {
      if (this.submitting) {
        this.submitting = false;
        this._renderTour();
      }
    }
  }

  _programadas() {
    try {
      const list = JSON.parse(localStorage.getItem('spacesuite_programadas_v1') || '[]');
      return Array.isArray(list) ? list.filter((x) => x && x.code && x.at > Date.now() - 3 * 3600000) : [];
    } catch (_) {
      return [];
    }
  }

  _saveProgramadas(list) {
    try { localStorage.setItem('spacesuite_programadas_v1', JSON.stringify(list.slice(0, 20))); } catch (_) {}
  }

  _avisoReunionHtml() {
    const ahora = Date.now();
    const next = this._programadas()
      .filter((x) => x.at >= ahora - 15 * 60000 && x.at <= ahora + 24 * 3600000)
      .sort((a, b) => a.at - b.at)[0];
    if (!next) return '';
    const hora = new Date(next.at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    return `
      <div class="lb-aviso">
        <div><b>Próxima reunión: ${esc(next.name)}</b><small>A las ${hora}</small></div>
        <button type="button" class="tr-b p" data-act="prog-enter" data-code="${esc(next.code)}">Entrar</button>
      </div>`;
  }

  _fechaTexto(at) {
    return new Date(at).toLocaleString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  }

  _scheduleHtml() {
    const list = this._programadas();
    const items = list.length
      ? list.map((x) => `
          <div class="lb-prog">
            <div><b>${esc(x.name)}</b><small>${esc(this._fechaTexto(x.at))}</small></div>
            <div class="lb-prog-b">
              <button type="button" class="tr-b p" data-act="prog-enter" data-code="${esc(x.code)}">Entrar</button>
              <button type="button" class="tr-g" data-act="prog-copy" data-code="${esc(x.code)}">Copiar para mandar</button>
              <button type="button" class="tr-g" data-act="prog-del" data-code="${esc(x.code)}">Quitar</button>
            </div>
          </div>`).join('')
      : '<p class="lb-hint">Aún no tienes reuniones programadas.</p>';
    const hoy = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    return `
      <form id="lobby-schedule-form" style="display:flex;flex-direction:column;height:100%">
        <div class="tr-body">
          <h2>Programar una sala</h2>
          <p>Se guarda en este teléfono. Hasta que alguien entre, no gasta nada.</p>
          <input type="text" maxlength="40" placeholder="Nombre de la reunión" data-field="progName" required />
          <div style="display:flex;gap:8px;margin:8px 0">
            <input type="date" min="${hoy}" data-field="progDate" required style="flex:1" />
            <input type="time" data-field="progTime" required style="flex:1" />
          </div>
          <button type="submit" class="tr-b" style="width:100%">Guardar reunión</button>
          <div style="margin-top:14px">${items}</div>
        </div>
        <div class="tr-bar">
          <button type="button" class="tr-g" data-go="home">Volver</button>
        </div>
      </form>`;
  }

  _handleSchedule(form) {
    const name = String(form.querySelector('[data-field="progName"]')?.value || '').trim();
    const date = form.querySelector('[data-field="progDate"]')?.value || '';
    const time = form.querySelector('[data-field="progTime"]')?.value || '';
    if (!name || !date || !time) return this.showToast('Pon nombre, fecha y hora');
    const at = new Date(`${date}T${time}`).getTime();
    if (!(at > Date.now())) return this.showToast('Elige una fecha y hora futuras');
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    let pass = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    for (let i = 0; i < 4; i++) pass += chars[Math.floor(Math.random() * chars.length)];
    this._saveProgramadas([{ code: `SS-SALA-${code}`, pass, name, at }, ...this._programadas()]);
    this.showToast('Reunión guardada');
    this._renderTour();
  }

  async _handleMail() {
    if (this.submitting) return;
    const email = String(this.form.mail || '').trim();
    if (this.mailSent) {
      return this._signIn(async () => (await postAuth('/api/auth/email-code', { email, code: this.form.code })).user);
    }
    this.submitting = true;
    this._renderTour();
    try {
      await postAuth('/api/auth/email-code', { email });
      this.mailSent = true;
      this.showToast('Te mandamos un código. Revisa también spam.');
    } catch (err) {
      this.showToast(err.message);
    }
    this.submitting = false;
    this._renderTour();
  }

  _handleJoinByCode() {
    const cleanCode = this.form.joinCode.trim().toUpperCase().replace(/\s+/g, '');
    if (cleanCode.length < 4) return this.showToast('Escribe el código de sala');
    const normalizedCode = cleanCode.startsWith('SS-SALA-')
      ? cleanCode
      : cleanCode.length === 10 && /^[A-Z0-9]+$/.test(cleanCode)
        ? `SS-SALA-${cleanCode}`
        : cleanCode;
    const finalName = this.form.joinName.trim() || this.user?.name || 'Invitado';
    autoCopy(tagShareLink(buildRoomInviteUrl(normalizedCode, this.form.joinPass.trim().toUpperCase() || undefined), 'sala', 'copy'));
    this.onEnterRoom({
      roomCode: normalizedCode,
      pass: this.form.joinPass.trim().toUpperCase() || undefined,
      name: finalName,
      wantHost: false,
    });
  }

  destroy() {
    closePlan();
    this._destroyed = true;
    window.removeEventListener('spacesuite:menu', this._onMenu);
    window.removeEventListener('spacesuite:pwa', this._onPwaChange);
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    if (this.adminCtrl) this.adminCtrl.destroy();
    this.mountEl.innerHTML = '';
  }
}
