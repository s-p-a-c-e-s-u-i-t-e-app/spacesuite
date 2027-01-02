import { VIEW_MODES, VIEW_ORDER, bestGrid, videoRatio, watchImmersive, peekMessage, clearPeek } from './room-view.js';
import { updateApp } from './update.js';
import { loadSocials, resetWhatsApp, socialLinksHtml, socialTogglesHtml } from './socials.js';
import { alertsOn, currentAlertSub, toggleAlerts } from './push.js';
import {
  esc,
  formatDuration,
  getPeerTint,
  iconBack,
  iconBroadcastPro,
  iconCam,
  iconCards,
  iconChat,
  iconClose,
  iconInvite,
  iconLeave,
  iconMic,
  iconNext,
  iconPause,
  iconPlay,
  iconPoll,
  iconPrev,
  iconReaction,
  iconScreenShare,
  iconTimer,
  iconWifi,
  playSound,
  playSpatialHeartbeatSound,
  S_MARK,
} from './icons.js';
import {
  autoCopy,
  tagShareLink,
  buildRoomInviteUrl,
  getStoredAvatar,
  setStoredAvatar,
  getStoredName,
  loadChatSettings,
  loadPrefs,
  saveChatSettings,
  savePrefs,
  setStoredName,
  clearSuiteUser,
} from './identity.js';
import { LocalMediaBroadcaster, clearPlaylistItems } from './media-playlist.js';
import { signOutFirebase } from './firebase-client.js';
import { confirmLogout } from './confirm-logout.js';
import { RoomEngine, VIEWER_CAM_CONSTRAINTS } from './rtc.js';
import {
  AdminPanelController,
  AvatarEditorController,
  ChatHudController,
  SuperKeyController,
  bindShareSheetEvents,
  renderQuickPeekHtml,
  renderRoomSheetHtml,
  renderShareSheetHtml,
} from './sheets.js';

import { SuperKeyBubble } from './superkey-bubble.js';

const VIDEO_FILTERS = [
  { id: 'natural', label: 'Original' },
  { id: 'emerald', label: 'Cine' },
  { id: 'noir', label: 'Obsidiana' },
  { id: 'amber', label: 'Ámbar' },
  { id: 'soft', label: 'Retrato' },
];

const AMBIENT_MOODS = [
  { id: 'cosmos', label: 'Cosmos' },
  { id: 'emerald', label: 'Esmeralda' },
  { id: 'amber', label: 'Ámbar' },
  { id: 'indigo', label: 'Índigo' },
];

const REACTIONS = [
  { id: 'pulse', label: 'Me gusta' },
  { id: 'spark', label: 'Aplauso' },
  { id: 'heart', label: 'Me encanta' },
  { id: 'orbit', label: 'Risa' },
  { id: 'toast', label: 'Salud' },
];

const SPACE_CARDS = [
  { category: 'Carta Cósmica', prompt: '¿Cuál fue el mejor aprendizaje o logro que tuviste esta semana?' },
  { category: 'Rompehielos', prompt: 'Si pudiéramos teletransportar esta reunión a cualquier lugar, ¿a dónde iríamos?' },
  { category: 'Visión', prompt: '¿Qué proyecto o idea te emociona más impulsar en los próximos 30 días?' },
  { category: 'Pulso', prompt: 'Describe cómo llega tu energía hoy usando una sola palabra y el porqué.' },
  { category: 'Enfoque', prompt: '¿Qué obstáculo podríamos resolver hoy juntos en menos de 10 minutos?' },
  { category: 'Creatividad', prompt: 'Si lanzaras una función nueva mañana sin límites técnicos, ¿cuál sería?' },
  { category: 'Conexión', prompt: '¿A quién del grupo te gustaría agradecer o reconocer algo hoy?' },
  { category: 'Reto', prompt: 'Comparte un hábito reciente que haya mejorado tu concentración.' },
  { category: 'Carta Cósmica', prompt: '¿Qué canción o sonido definiría el ritmo de tu semana?' },
  { category: 'Decisiones', prompt: '¿Qué es lo más importante que debemos cerrar antes de terminar esta llamada?' },
];

// Los celulares casi nunca pueden compartir pantalla: esos botones solo aparecen donde sí funcionan
const canShareScreen = () => Boolean(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
const canBroadcast = () =>
  canShareScreen() ||
  (typeof HTMLMediaElement !== 'undefined' &&
    (typeof HTMLMediaElement.prototype.captureStream === 'function' ||
      typeof HTMLMediaElement.prototype.mozCaptureStream === 'function'));

export class RoomController {
  constructor(mountEl, { initialRoomCode, initialPass, initialName, wantHost, user, broadcastHub, onExitHome, onNewRoom, onUpdateUserName, onLogout }) {
    this.mountEl = mountEl;
    this.initialRoomCode = initialRoomCode;
    this.initialPass = initialPass || '';
    this.wantHost = Boolean(wantHost);
    this.user = user;
    this.broadcastHub = broadcastHub || null;
    this.onExitHome = onExitHome;
    this.onLogout = onLogout;
    this.onNewRoom = onNewRoom;
    this.onUpdateUserName = onUpdateUserName;

    this.nameInput = initialName || user?.name || getStoredName('');
    this.passInput = initialPass || '';
    this.preCamOn = true;
    this.notifyOpen = true; // aviso a quienes ya estuvieron: encendido cada vez
    this.previewStream = null;
    this.permState = 'checking';
    this.permError = null;
    this.handedOffPreview = false;
    this._hudTimer = null;
    this._knownPeerIds = null;
    this._onUserActivity = null;

    this.fitContain = true;
    this.viewMode = 'grid';
    this.appTab = 'app';
    this.fan = null;
    this.spotlightPeerId = null;
    this.carouselPage = 0;
    this.carouselTiles = new Map();
    this._stageAudioNeedsUnlock = false;

    this.prefs = loadPrefs();
    this.silentMode = !this.prefs.snd;
    this.sheet = null;
    this.peekPeer = null;

    this.chatOpen = false;
    this._lastReadMsgCount = 0;
    this.chatTarget = null;
    this.chatSettings = loadChatSettings();

    this.leaveArmed = false;
    this.leaveTimer = null;
    this.endRoomArmed = false;
    this.endRoomTimer = null;
    this.kickArmedId = null;
    this.kickTimer = null;

    this.toastText = null;
    this.toastTimer = null;
    this.waveGlow = false;
    this.elapsedSec = 0;
    this.finalDurationSec = 0;
    this.endTitle = 'Sala finalizada';
    this._endPhase = 'closing';
    this._endTimer = null;
    this.editingName = false;
    this.draftName = '';
    this.backVisible = false;
    this.backTimer = null;
    this.logoRefreshing = false;
    this.viewport = { w: window.innerWidth, h: window.innerHeight };

    this.lastHandledWaveId = null;
    this.lastHandledReactionId = null;
    this.lastHandledSubtitleId = null;
    this.localFilter = 'natural';
    this.studioOpen = false;
    this.studioTab = 'reactions';
    this.hideInteractiveLocally = false;
    this._lastInteractiveKey = '';
    this._lastInteractiveHtml = '';
    this._lastStudioSig = '';
    this.pollDraftQuestion = '';
    this.pollDraftOptA = '';
    this.pollDraftOptB = '';

    this.lastRefreshAt = 0;
    this.touchStart = null;
    this.didSwipeRefresh = false;

    this.subtitlesActive = false;
    this.speechRecognizer = null;
    this.subtitleClearTimer = null;

    this.wakeLock = null;
    this._elapsedStart = null;
    this._elapsedIv = null;
    this._prevWaitingCount = 0;
    this._prevStatus = 'idle';
    this._destroyed = false;
    this._lastMediaNotice = null;
    this._lastJoinSeen = null;
    this._debugEl = null;
    this._debugIv = null;
    this.adminCtrl = null;
    this._lastSheetSig = '';
    this._lastPeekSig = '';
    this._lastUiSig = '';
    this._lastStageHudSig = '';
    this._lastEmitterBarSig = '';
    this._lastCarouselSig = '';
    this._carouselScrollRaf = null;

    if (this.broadcastHub) {
      this.mediaBroadcaster = this.broadcastHub.broadcaster;
      this._unsubBroadcastHub = this.broadcastHub.subscribe(() => this._onMediaBroadcasterChange());
      this.broadcastHub.hydratePlaylist().catch(() => {});
    } else {
      this.mediaBroadcaster = new LocalMediaBroadcaster(() => this._onMediaBroadcasterChange());
      this._unsubBroadcastHub = null;
      this.mediaBroadcaster.loadStoredPlaylist().catch(() => {});
    }

    this._buildScaffold();
    this.engine = new RoomEngine(() => this._onEngineChange());
    this._setupDebugPanel();
    this._bindEvents();
    this._requestPreJoinPermissions();
    this._renderAll();
  }

  _buildScaffold() {
    this.mountEl.innerHTML = `
      <div id="room-root">
        <div class="stage-mood" id="stage-mood" aria-hidden="true"></div>
        <div id="room-prejoin-slot"></div>
        <div id="room-wait-slot"></div>

        <div id="ss-workspace" class="ss-workspace" hidden>
          <section id="ss-stage-pane" class="ss-stage-pane" aria-label="Escenario Principal">
            <video id="ss-stage-vid" autoplay playsinline></video>
            <div id="ss-stage-standby" class="ss-stage-standby" hidden>
              <span class="ss-led is-wait"></span>
              <b id="ss-stage-standby-title">Preparando transmisión privada…</b>
              <small id="ss-stage-standby-sub">La señal permanece en negro hasta recibir el primer cuadro.</small>
            </div>
            <div id="ss-stage-idle" class="ss-stage-idle">
              <div class="ss-stage-idle-badge"><i class="ss-led"></i><span>Escenario en espera</span></div>
              <b id="ss-stage-idle-title">Sin transmisión activa</b>
              <small id="ss-stage-idle-sub">Una persona comparte pantalla a la vez</small>
              ${
                canBroadcast()
                  ? `<button type="button" class="ss-stage-cta" id="ss-stage-open-bc">
                ${iconBroadcastPro(false)}
                <span>Abrir Centro de Transmisión</span>
              </button>`
                  : ''
              }
            </div>
            <div id="ss-stage-hud" class="ss-stage-hud" hidden>
              <span class="ss-live-badge"><i class="ss-led is-live"></i><b id="ss-stage-badge-txt">EN VIVO</b></span>
              <span class="ss-stage-meta" id="ss-stage-meta"></span>
            </div>
            <button type="button" class="ss-audio-unlock" id="ss-audio-unlock" hidden>Tocar para activar audio</button>
            <div id="ss-stage-emitter-bar" class="ss-stage-emitter-bar" hidden></div>
          </section>

          <section id="ss-carousel-pane" class="ss-carousel-pane" aria-label="Cámaras de espectadores">
            <div id="ss-carousel-empty" class="ss-carousel-empty" hidden></div>
            <div id="ss-carousel-track" class="ss-carousel-track"></div>
            <div id="ss-carousel-dots" class="ss-carousel-dots" hidden></div>
          </section>
        </div>

        <div id="room-chat-slot"></div>
        <div id="interactive-stage" aria-live="polite" hidden></div>
        <div class="pill" id="pill">${iconWifi()}<span>Conexión inestable</span></div>
        <div id="live-subtitles" class="live-subtitles-bar" aria-live="polite"></div>
        <div id="heartbeat-vignette-slot"></div>
        <div id="note" role="status" aria-live="polite"></div>
        <div class="ui" id="ui" hidden></div>
        <div id="modal">
          <div class="veil" id="veil"></div>
          <div id="room-sheet-slot"></div>
          <section class="pk" id="pk" role="dialog" aria-modal="true" aria-label="Vista rápida"></section>
        </div>
        <div id="room-studio-slot"></div>
        <div id="room-reactions" aria-hidden="true"></div>
        <div class="glow" id="glow" aria-hidden="true"></div>
        <div id="room-ripples"></div>
        <div class="toast" id="toast" role="status" aria-live="polite"></div>
        <div id="back-shield" aria-hidden="true" hidden></div>
        <button type="button" class="back-pill" id="back-pill" aria-label="Atrás" hidden>${iconBack()}Atrás</button>
        <div class="end" id="end" hidden>
          <div id="end-closing" class="ss-close-anim">
            <p class="ss-closing-sub">Cerrando sesión…</p>
            <div class="ss-closing-letters" aria-hidden="true">
              <span style="--i:0">S</span><span style="--i:1">P</span><span style="--i:2">A</span><span style="--i:3">C</span><span style="--i:4">E</span><span class="ss-closing-dot" style="--i:5">·</span><span style="--i:6">S</span><span style="--i:7">U</span><span style="--i:8">I</span><span style="--i:9">T</span><span style="--i:10">E</span>
            </div>
            <div class="ss-closing-iso-wrap">
              <img class="ss-closing-iso" src="/assets/icon-512.png?v=7" alt="SPACE SUITE" width="92" height="92" />
            </div>
          </div>

          <div id="end-promo" class="ss-promo-stage" hidden>
            <div class="ss-fin-marca">
              <img src="/assets/icon-512.png?v=9" alt="" width="84" height="84" />
              <b>SPACE SUITE</b>
            </div>
            <h2 id="end-title">Sala finalizada</h2>
            <p class="ss-fin-en" id="end-en">ROOM ENDED</p>
            <small id="dur">Duración · 00:00</small>
            <div class="bs">
              <button class="tr-b p" id="end-again" type="button">Volver a entrar a esta sala</button>
              <button class="tr-b" id="end-share" type="button">Compartir esta sala</button>
              <button class="tr-b" id="mine" type="button" hidden>Nueva sala</button>
              <button class="tr-g" id="home" type="button">Ir al inicio</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.rootEl = this.mountEl.querySelector('#room-root');
    this.prejoinSlot = this.mountEl.querySelector('#room-prejoin-slot');
    this.waitSlot = this.mountEl.querySelector('#room-wait-slot');
    this.workspaceEl = this.mountEl.querySelector('#ss-workspace');
    this.stagePaneEl = this.mountEl.querySelector('#ss-stage-pane');
    this.stageVidEl = this.mountEl.querySelector('#ss-stage-vid');
    this.stageStandbyEl = this.mountEl.querySelector('#ss-stage-standby');
    this.stageStandbyTitleEl = this.mountEl.querySelector('#ss-stage-standby-title');
    this.stageStandbySubEl = this.mountEl.querySelector('#ss-stage-standby-sub');
    this.stageIdleEl = this.mountEl.querySelector('#ss-stage-idle');
    this.stageHudEl = this.mountEl.querySelector('#ss-stage-hud');
    this.stageBadgeTxtEl = this.mountEl.querySelector('#ss-stage-badge-txt');
    this.stageMetaEl = this.mountEl.querySelector('#ss-stage-meta');
    this.stageAudioUnlockBtn = this.mountEl.querySelector('#ss-audio-unlock');
    this.stageEmitterBarEl = this.mountEl.querySelector('#ss-stage-emitter-bar');

    this.carouselPaneEl = this.mountEl.querySelector('#ss-carousel-pane');
    this.carouselEmptyEl = this.mountEl.querySelector('#ss-carousel-empty');
    this.carouselTrackEl = this.mountEl.querySelector('#ss-carousel-track');
    this.carouselDotsEl = this.mountEl.querySelector('#ss-carousel-dots');

    this.interactiveStageEl = this.mountEl.querySelector('#interactive-stage');
    this.noteEl = this.mountEl.querySelector('#note');
    this.uiEl = this.mountEl.querySelector('#ui');
    this.sheetSlot = this.mountEl.querySelector('#room-sheet-slot');
    this.pkEl = this.mountEl.querySelector('#pk');
    this.studioSlot = this.mountEl.querySelector('#room-studio-slot');
    this.reactionsEl = this.mountEl.querySelector('#room-reactions');
    this.glowEl = this.mountEl.querySelector('#glow');
    this.ripplesEl = this.mountEl.querySelector('#room-ripples');
    this.toastEl = this.mountEl.querySelector('#toast');
    this.backShieldEl = this.mountEl.querySelector('#back-shield');
    this.backPillEl = this.mountEl.querySelector('#back-pill');
    this.endEl = this.mountEl.querySelector('#end');

    this._stopImmersive?.();
    this._stopImmersive = watchImmersive(() => this.chatOpen || Boolean(this.sheet) || this.studioOpen || Boolean(this.fan));

    window.__ssMic = {
      hold: () => this.engine.holdMicForDictation(),
      release: () => this.engine.releaseMicAfterDictation(),
    };

    window.__ssRecord = () => this.engine.borrowForRecording();

    this._pendingChat = new URLSearchParams(window.location.search).get('open') === 'chat';
    this._onSwMessage = (e) => { if (e.data?.open === 'chat' && this.engine.state.status === 'connected') this._openChat(); };
    navigator.serviceWorker?.addEventListener('message', this._onSwMessage);

    this.skBubble = new SuperKeyBubble(this.mountEl.querySelector('#room-root') || this.mountEl, {
      send: (text) => this.engine.sendChat(text, null),
      show: () => this._setSheet('broadcast'),
      ask: () => this._setSheet('superkey'),
      moderate: () => this._setSheet('people'),
      toast: (text) => this.showToast(text),
      opened: () => {
        if (!this.urgOpen) return;
        this.urgOpen = false;
        this._renderAll();
      },
    });

    this.chatHud = new ChatHudController(this.mountEl.querySelector('#room-chat-slot'), {
      embedded: false,
      onSend: (text, to, replyTo) => this.engine.sendChat(text, to, replyTo),
      onSendMedia: (...args) => this.engine.sendMedia(...args),
      onToast: (text) => this.showToast(text),
      onBell: () => this._chatBell(),
      onDelete: (id) => this.engine.deleteChat(id),
      onSeen: (id) => this.engine.seenChat(id),
      onReact: (id, kind) => this.engine.reactChat(id, kind),
      onTyping: (t, to) => this.engine.notifyTyping(t, to),
      onClose: () => {
        this.chatOpen = false;
        this._renderChat();
        this._renderUiAndDock();
      },
      onToggleMinimize: () => {
        this.chatOpen = false;
        this._renderChat();
        this._renderUiAndDock();
      },
      onChangeTarget: (id) => {
        this.chatTarget = id;
        this._renderChat();
      },
      onUpdateSettings: (next) => {
        this.chatSettings = next;
        saveChatSettings(next);
        this._renderChat();
      },
      onPeerDepartedFallback: () => this.showToast('El participante salió · volviendo al chat de sala'),
    });
  }

  _showToast(msg) {
    this.toastText = msg;
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('v');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastText = null;
      this.toastEl.classList.remove('v');
    }, 2600);
  }
  // Clave para compartir: la temporal si existe. Si no, el anfitrión usa su clave de cuenta;
  // un invitado comparte solo la clave con la que entró (nunca la de su propia cuenta).
  _invitePass(st = this.engine.state) {
    const key = st.guestKey;
    if (st.self?.role === 'host' && key?.pass && Date.now() < key.expiresAt) return key.pass;
    if (st.self?.role === 'host') return st.meta?.pass || this.user?.suitePass || this.initialPass || undefined;
    return this.initialPass || undefined;
  }

  // Ventana flotante: muestra el video principal de la sala encima de otras apps
  // Pantalla transmitida; si no hay, quien habla; si no, otra cámara encendida; al final la propia
  _pipTarget() {
    return [
      this.stageVidEl,
      ...['.ss-ctile.is-speaking:not(.is-self)', '.ss-ctile.is-live:not(.is-self)', '.ss-ctile.is-live'].map((s) => this.mountEl.querySelector(`${s} video`)),
    ].find((el) => el && !el.hidden && el.srcObject && el.videoWidth > 0) || this.stageVidEl;
  }

  async _togglePip() {
    const v = this._pipTarget();
    if (!document.pictureInPictureEnabled || !v?.requestPictureInPicture) return this.showToast('Tu navegador no muestra ventana flotante');
    try {
      if (document.pictureInPictureElement) return await document.exitPictureInPicture();
      if (!v.srcObject || !v.videoWidth) return this.showToast('Aún no hay video para mostrar');
      await v.requestPictureInPicture();
    } catch {
      this.showToast('No se pudo abrir la ventana flotante');
    }
  }

  showToast(msg) {
    this._showToast(msg);
  }

  // Las barras de arriba y abajo quedan fijas. Solo los modos de vista se ocultan solos
  _resetHudTimer() {
    window.clearTimeout(this._hudTimer);
    this._hudTimer = window.setTimeout(() => document.body.classList.add('views-off'), 4000);
  }

  // Petición de cámara: el invitado la enciende o sale de la sala
  _syncCamRequest(st) {
    const needed = st.status === 'connected' && st.self?.camAsked && !st.self?.camOn && st.meta?.emitterPeerId !== this.engine.peerId;
    if (!needed) {
      this.camAskEl?.remove();
      this.camAskEl = null;
      return;
    }
    if (this.camAskEl?.isConnected) return;
    const el = document.createElement('div');
    el.className = 'ss-camask';
    el.setAttribute('role', 'alertdialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div><b>El anfitrión te pide encender la cámara</b>
      <small>Para seguir en la sala, enciéndela. Si no enciende, permite la cámara en tu navegador.</small>
      <button type="button" class="on">Encender cámara</button><button type="button" class="out">Salir de la sala</button></div>`;
    el.querySelector('.on').addEventListener('click', () => this.engine.toggleCam());
    el.querySelector('.out').addEventListener('click', () => {
      this.endTitle = 'Sesión finalizada';
      this.sheet = null;
      this.mediaBroadcaster.stopPlayback();
      this.engine.leaveRoom();
    });
    document.body.appendChild(el);
    this.camAskEl = el;
  }

  // Pausa: tapa la sala de todos con el anuncio; el anfitrión la reanuda
  _syncPause(st) {
    const on = st.status === 'connected' && Boolean(st.meta?.pause);
    const role = st.self?.role;
    if (this.pauseEl && (!on || this.pauseEl.dataset.role !== role)) {
      this.pauseEl.remove();
      this.pauseEl = null;
    }
    if (!on || this.pauseEl?.isConnected) return;
    const host = role === 'host';
    const el = document.createElement('div');
    el.className = 'ss-pause';
    el.dataset.role = role;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div><b>En pausa</b><img src="/assets/brand/llave-tres.jpg" alt="" />
      <strong>Tu llave</strong><small>Que nadie se quede fuera: más gente, más tiempo, más noche</small>
      <button type="button" class="${host ? 'on' : ''}">${host ? 'Reanudar' : 'Salir de la sala'}</button></div>`;
    el.querySelector('button').addEventListener('click', () => {
      if (host) return this.engine.hostAction('pause', { value: false });
      this.endTitle = 'Sesión finalizada';
      this.sheet = null;
      this.mediaBroadcaster.stopPlayback();
      this.engine.leaveRoom();
    });
    document.body.appendChild(el);
    this.pauseEl = el;
  }

  // Hasta 4 personas fijadas; al quinta se suelta la más antigua
  _togglePin(peerId) {
    const list = this.pinnedPeerIds || [];
    if (list.includes(peerId)) {
      this.pinnedPeerIds = list.filter((id) => id !== peerId);
      if (!this.pinnedPeerIds.length) this.viewMode = this._beforePin || 'grid';
    } else {
      if (!list.length) this._beforePin = this.viewMode;
      this.pinnedPeerIds = [...list, peerId].slice(-4);
      this.spotlightPeerId = peerId;
      this.viewMode = 'solo';
    }
    this._renderAll();
  }

  // El botón KI del chat abre el panel de KI
  _bindKI() {
    document.addEventListener('ss:open-ki', () => { if (!this.sheet) this._setSheet('superkey'); });
    document.addEventListener('ss:ki-action', (e) => this._doKIAction(e.detail?.id));
  }

  _doKIAction(id) {
    if (id?.startsWith('vista:')) {
      const mode = id.slice(6);
      if (!VIEW_MODES[mode]) return;
      this.viewMode = mode;
      this.pinnedPeerIds = [];
      this.showToast(`Vista: ${VIEW_MODES[mode]}`);
      return this._renderAll();
    }
    if (id === 'copiar_enlace') {
      navigator.clipboard?.writeText(window.location.href)
        .then(() => this.showToast('Enlace copiado'))
        .catch(() => {});
    }
  }

  _stepCarousel(step) {
    const order = this._carouselOrder || [];
    if (order.length < 2) return;
    const at = Math.max(0, order.indexOf(this.spotlightPeerId));
    this.spotlightPeerId = order[(at + step + order.length) % order.length];
    this._spotAt = Date.now();
    this._renderCarouselWorkspace();
  }

  _renderCarouselDots(ordered) {
    let dots = this.workspaceEl.querySelector('.ss-carousel-dots');
    if (!dots) {
      dots = document.createElement('div');
      dots.className = 'ss-carousel-dots';
      this.workspaceEl.append(dots);
    }
    dots.hidden = this.viewMode !== 'carousel' || ordered.length < 2;
    if (dots.hidden) return;
    dots.innerHTML = ordered.map((p) => `<i class="${p.peerId === this.spotlightPeerId ? 'on' : ''}"></i>`).join('');
  }

  _cycleView(step) {
    const modes = VIEW_ORDER;
    const next = modes[(modes.indexOf(this.viewMode) + step + modes.length) % modes.length];
    this.viewMode = next;
    this.showToast(`Vista: ${VIEW_MODES[next]}`);
    this._renderAll();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.carouselTrackEl.animate(
        [{ transform: `translateX(${step * 28}%) scale(0.9)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 360, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.08)' },
      );
    }
  }

  _showHint() {
    const hint = document.createElement('p');
    hint.className = 'ss-hint';
    hint.textContent = 'Toca: modos de vista · Desliza: cambia la vista';
    this.rootEl.appendChild(hint);
    window.setTimeout(() => hint.remove(), 7000);
  }

  // Un toque muestra u oculta solo los modos de vista
  _toggleHud(forceVisible = null) {
    document.body.classList.toggle('views-off', forceVisible === null ? undefined : !forceVisible);
    if (forceVisible !== false && !document.body.classList.contains('views-off')) this._revealedAt = performance.now();
    this._resetHudTimer();
  }

  _setVideoStream(videoEl, stream, { muted = false, mirror = false, filterId = '', onBlockedAudio = null } = {}) {
    if (!videoEl) return;
    if (videoEl.muted !== muted) videoEl.muted = muted;
    videoEl.style.transform = mirror ? 'scaleX(-1)' : 'none';
    for (const f of VIDEO_FILTERS) {
      videoEl.classList.toggle(`vf-${f.id}`, Boolean(filterId && filterId === f.id));
    }
    const trackId = stream?.getVideoTracks?.()[0]?.id || '';
    const needsBind = videoEl.srcObject !== (stream || null) || (trackId && videoEl._boundTrackId !== trackId);
    if (needsBind) {
      videoEl._boundTrackId = trackId;
      videoEl.srcObject = stream || null;
      if (stream) {
        videoEl.play().catch((err) => {
          if (!muted && err?.name === 'NotAllowedError') {
            videoEl.muted = true;
            videoEl.play().catch(() => {});
            onBlockedAudio?.();
          }
        });
      }
    } else if (stream && videoEl.paused) {
      videoEl.play().catch(() => {});
    }
  }

  _detachVideoEl(videoEl) {
    if (!videoEl) return;
    videoEl._boundTrackId = '';
    if (videoEl.srcObject) {
      try {
        videoEl.pause();
      } catch {
        // ignore
      }
      videoEl.srcObject = null;
    }
  }

  async _acquireWakeLock() {
    if (this._destroyed || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    if (this.wakeLock || document.visibilityState !== 'visible') return;
    try {
      this.wakeLock = await navigator.wakeLock.request('screen');
      this.wakeLock.addEventListener?.('release', () => {
        this.wakeLock = null;
      });
    } catch {
      this.wakeLock = null;
    }
  }

  _releaseWakeLock() {
    if (!this.wakeLock) return;
    try {
      this.wakeLock.release().catch(() => {});
    } catch {
      // ignore
    }
    this.wakeLock = null;
  }

  _stopPreviewStream() {
    if (this.previewStream) {
      this.previewStream.getTracks().forEach((t) => t.stop());
      this.previewStream = null;
    }
  }

  async _requestPreJoinPermissions() {
    this.permState = 'checking';
    this.permError = null;
    this._updatePreJoinDynamic();
    if (!navigator.mediaDevices?.getUserMedia) {
      this.previewStream = null;
      this.preCamOn = false;
      this.permState = 'ready';
      this.permError = 'Sin acceso a cámara ni micrófono · podrás participar en el chat en vivo.';
      this._updatePreJoinDynamic();
      return;
    }
    try {
      if (this.previewStream && !this.handedOffPreview) {
        this.previewStream.getTracks().forEach((t) => t.stop());
      }
      this.handedOffPreview = false;
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: {
            ...VIEWER_CAM_CONSTRAINTS,
            facingMode: 'user',
          },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            ...VIEWER_CAM_CONSTRAINTS,
            facingMode: 'user',
          },
        });
      }
      stream.getVideoTracks().forEach((t) => {
        t.enabled = this.preCamOn;
      });
      stream.getAudioTracks().forEach((t) => {
        t.enabled = false; // siempre se entra con el micrófono apagado
      });
      this.previewStream = stream;
      this.permState = 'ready';
      this.permError = null;
    } catch {
      this.previewStream = null;
      this.preCamOn = false;
      this.permState = 'ready';
      this.permError = 'Sin cámara ni micrófono disponible · podrás ver la llamada y usar el chat.';
    }
    this._updatePreJoinDynamic();
  }

  _isCamActiveForJoin() {
    return (
      this.permState === 'ready' &&
      this.preCamOn &&
      Boolean(this.previewStream?.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled))
    );
  }

  _onMediaBroadcasterChange() {
    if (this._destroyed) return;
    const snap = this.mediaBroadcaster.getSnapshot();
    const st = this.engine.state;
    const isSelfEmitter = st.meta?.emitterPeerId === st.self?.peerId;

    if (isSelfEmitter && st.meta?.broadcast?.sourceType === 'media' && snap.activeItem?.name) {
      if (st.meta?.broadcast?.mediaTitle !== snap.activeItem.name) {
        this.engine.updateBroadcastTitle(snap.activeItem.name);
      }
    }

    if (this.sheet === 'broadcast') {
      const nextStructSig = [
        snap.items.map((it) => it.id).join(','),
        snap.activeIndex,
        snap.playing,
        snap.loop,
        st.meta?.emitterPeerId || '',
        st.meta?.broadcast?.status || 'idle',
        st.meta?.broadcast?.sourceType || 'none',
        Boolean(st.broadcastStream),
      ].join('|');

      if (nextStructSig === this._lastBroadcastSheetStructSig) {
        const timeEl = this.sheetSlot.querySelector('.ss-tx-time');
        if (timeEl) {
          timeEl.textContent = `${formatDuration(snap.currentTime)} / ${formatDuration(snap.duration)}`;
        }
        const seekEl = this.sheetSlot.querySelector('#bc-seek');
        if (seekEl && document.activeElement !== seekEl) {
          seekEl.max = String(Math.max(1, Math.floor(snap.duration || 1)));
          seekEl.value = String(Math.floor(snap.currentTime || 0));
        }
      } else {
        this._renderSheetAndPeek();
      }
    }

    if (st.status === 'connected') {
      this._renderUiAndDock();
      if (isSelfEmitter) {
        this._renderStageWorkspace();
      }
    }
  }

  // Panel de diagnóstico: solo aparece si la dirección termina en ?debug=1
  _setupDebugPanel() {
    let on = false;
    try {
      on = new URLSearchParams(window.location.search).get('debug') === '1';
    } catch {
      on = false;
    }
    if (!on) return;
    const el = document.createElement('pre');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText =
      'position:fixed;left:6px;right:6px;bottom:6px;z-index:99999;margin:0;padding:6px 8px;' +
      'font:10px/1.35 ui-monospace,Menlo,monospace;color:#4f6be0;background:rgba(2,3,10,.88);' +
      'border:1px solid rgba(16,185,129,.35);border-radius:8px;white-space:pre-wrap;pointer-events:none;';
    document.body.appendChild(el);
    this._debugEl = el;
    this._debugIv = window.setInterval(() => {
      el.textContent = this.engine.getDiagnostics();
    }, 1000);
  }

  _onEngineChange() {
    if (this._destroyed) return;
    const st = this.engine.state;

    // Detect new participants entering the room
    if (st.status === 'connected' && st.self) {
      const currentPeerIds = new Set(st.peers.map((p) => p.peerId));
      if (this._knownPeerIds === null) {
        this._knownPeerIds = currentPeerIds;
      } else {
        for (const peer of st.peers) {
          if (!this._knownPeerIds.has(peer.peerId) && peer.peerId !== st.self.peerId) {
            this.showToast(`${peer.name || 'Invitado'} entró a la sala`);
            if (!this.silentMode) playSound('join');
          }
        }
        const prevNames = this._knownPeerNames || new Map();
        for (const oldId of this._knownPeerIds) {
          if (!currentPeerIds.has(oldId) && oldId !== st.self.peerId) {
            this.showToast(`${prevNames.get(oldId) || 'Invitado'} salió de la sala`);
          }
        }
        this._knownPeerIds = currentPeerIds;
      }
      this._knownPeerNames = new Map(st.peers.map((p) => [p.peerId, p.name]));
    } else {
      this._knownPeerIds = null;
    }

    if (st.lastJoin && st.lastJoin.id !== this._lastJoinSeen) {
      this._lastJoinSeen = st.lastJoin.id;
      const names = Array.isArray(st.lastJoin.names) ? st.lastJoin.names : [];
      this.showToast(
        names.length === 1
          ? `${names[0]} entró a la sala`
          : `${names.length} personas entraron a la sala`,
      );
      if (!this.silentMode) playSound('join');
    }

    if (st.mediaNotice && st.mediaNotice !== this._lastMediaNotice) {
      this._lastMediaNotice = st.mediaNotice;
      this.showToast(st.mediaNotice);
    }
    if (st.hostMuteNotice) {
      this.showToast(st.hostMuteNotice);
      this.engine.clearHostMuteNotice();
    }

    // Stop local playlist playback if emitter role was revoked or released
    if (st.meta?.emitterPeerId !== st.self?.peerId && this.mediaBroadcaster.playing) {
      this.mediaBroadcaster.stopPlayback();
    }

    if (st.lastWave && st.lastWave.id !== this.lastHandledWaveId) {
      this.lastHandledWaveId = st.lastWave.id;
      this._triggerWaveVisual(false);
      if (!this.silentMode) playSound('join');
      this.showToast(`${st.lastWave.fromName} envió una onda`);
      window.setTimeout(() => this.engine.clearWave(), 1180);
    }

    if (st.lastReaction && st.lastReaction.id !== this.lastHandledReactionId) {
      this.lastHandledReactionId = st.lastReaction.id;
      if (st.lastReaction.kind === 'heartbeat') {
        playSpatialHeartbeatSound();
        if ('vibrate' in navigator) {
          try { navigator.vibrate([120, 80, 200]); } catch (_) {}
        }
        this._triggerHeartbeatVignette();
        this.showToast(`${st.lastReaction.name} te mandó un corazón`);
      } else {
        this._spawnReactionFloat(st.lastReaction);
        if (!this.silentMode) playSound('msg');
      }
      this.engine.clearReaction();
    }

    if (st.lastSubtitle && st.lastSubtitle.id !== this.lastHandledSubtitleId) {
      this.lastHandledSubtitleId = st.lastSubtitle.id;
      this._displaySubtitle(st.lastSubtitle.name, st.lastSubtitle.text);
    }

    if (st.waiting.length > this._prevWaitingCount && st.self?.role === 'host') {
      if (!this.silentMode) playSound('knock');
      if (this.prefs.vib && 'vibrate' in navigator) {
        try { navigator.vibrate([90, 50, 90]); } catch (_) {}
      }
      const newest = st.waiting[st.waiting.length - 1];
      if (!alertsOn()) this._notifySystem(
        'Solicitud en sala de espera',
        `${newest?.name || 'Alguien'} quiere entrar a tu sala`,
      );
    }
    this._prevWaitingCount = st.waiting.length;

    if (st.hostCall && st.hostCall.id !== this.lastHostCall) {
      this.lastHostCall = st.hostCall.id;
      if (!this.silentMode) playSound('knock');
      if (this.prefs.vib && 'vibrate' in navigator) navigator.vibrate([90, 50, 90]);
      this.showToast(st.hostCall.text);
      this._notifySystem('spaceSUITE', st.hostCall.text);
    }

    this._syncCamRequest(st);
    this._syncPause(st);

    this.skBubble?.update(st, { hidden: this.chatOpen });
    if (this.chatOpen) this.chatHud?.setBell(alertsOn() && !this._chatMuted());

    const latestMsg = st.messages?.[st.messages.length - 1];
    if (!latestMsg && st.status === 'connected' && this._lastMsgNotifiedId === null) this._lastMsgNotifiedId = '';
    if (latestMsg && latestMsg.id !== this._lastMsgNotifiedId) {
      const hadPrev = this._lastMsgNotifiedId !== null;
      this._lastMsgNotifiedId = latestMsg.id;
      if (hadPrev && latestMsg.fromPeerId !== st.self?.peerId) {
        if (!this.silentMode && !this._chatMuted()) {
          playSound('msg');
        }
        if (!this.chatOpen && this.prefs.vib && 'vibrate' in navigator) {
          try { navigator.vibrate([120, 60, 120]); } catch (_) {}
        }
        if (!this.chatOpen) this._msgBanner(latestMsg);
        if (document.hidden && !alertsOn()) {
          this._notifySystem(latestMsg.fromName || 'Nuevo mensaje', latestMsg.text || '');
        }
      }
    }

    this._alertNewPeers(st);

    // Se llegó tocando el aviso de un mensaje: abre el chat
    if (st.status === 'connected' && this._pendingChat) {
      this._pendingChat = false;
      queueMicrotask(() => this._openChat());
    }

    if (st.status === 'connected' && this._prevStatus !== 'connected') {
      this._registerAlerts();
      document.body.classList.remove('bar-off');
      this._showHint();
      this._acquireWakeLock();
      this._applyOrientationPref();
      this._resetHudTimer();
      this._elapsedStart = Date.now();
      this.elapsedSec = 0;
      if (this._elapsedIv) window.clearInterval(this._elapsedIv);
      this._elapsedIv = window.setInterval(() => {
        if (this._destroyed || this.engine.state.status !== 'connected') return;
        const s = Math.floor((Date.now() - this._elapsedStart) / 1000);
        this.elapsedSec = s;
        this.finalDurationSec = s;
        const clockEl = this.uiEl.querySelector('#clock');
        if (clockEl) clockEl.textContent = formatDuration(s);

        const activeTimer = this.engine.state.meta?.interactive?.timer;
        if (activeTimer?.endsAt) {
          const remMs = activeTimer.endsAt - Date.now();
          const cdEl = this.interactiveStageEl.querySelector('#ist-timer-countdown');
          if (remMs <= 0) {
            if (!this.silentMode) playSound('knock');
            this._renderInteractiveStage();
          } else if (cdEl) {
            cdEl.textContent = formatDuration(Math.ceil(remMs / 1000));
          }
        }
      }, 1000);
    } else if (st.status !== 'connected' && this._prevStatus === 'connected') {
      this._releaseWakeLock();
      try {
        window.screen?.orientation?.unlock?.();
      } catch (_) {}
      this.mediaBroadcaster.stopPlayback();
      if (this._elapsedIv) {
        window.clearInterval(this._elapsedIv);
        this._elapsedIv = null;
      }
      if (this._hudTimer) {
        window.clearTimeout(this._hudTimer);
        this._hudTimer = null;
      }
      document.body.classList.remove('hud-off', 'bar-off', 'views-off', 'chat-open');
      if (st.status === 'waiting') {
        this.sheet = null;
        this.chatOpen = false;
      }
      this.studioOpen = false;
    }
    this._prevStatus = st.status;

    this._queueRender();
  }

  // En salas llenas llegan muchos avisos juntos: se pinta una sola vez por tanda
  _queueRender() {
    if (this._renderTimer) return;
    this._renderTimer = window.setTimeout(() => {
      this._renderTimer = null;
      this._renderAll();
    }, 60);
  }

  _openChat() {
    clearPeek();
    this._onlyOne();
    this.sheet = null;
    this.chatOpen = true;
    this._lastReadMsgCount = (this.engine.state.messages || []).length;
    this._renderAll();
  }

  _chatMuted() {
    try { return localStorage.getItem('ss_chat_mute') === '1'; } catch { return false; }
  }

  // Mensaje sobre el video; se contesta sin abrir el chat
  _msgBanner(m) {
    peekMessage(m, {
      onOpen: () => { clearPeek(); this._openChat(); },
      onReply: (text) => this.engine.sendChat(text, m.toPeerId ? m.fromPeerId : null),
    });
  }

  // Campana del chat: encendida avisa con sonido y notificación
  async _chatBell() {
    const turnOff = alertsOn() && !this._chatMuted();
    try { localStorage.setItem('ss_chat_mute', turnOff ? '1' : '0'); } catch {}
    if (turnOff || !alertsOn()) await this._toggleBell();
    else {
      this.showToast('Avisos activados');
      this._renderAll();
    }
    this.chatHud.setBell(alertsOn() && !this._chatMuted());
  }

  async _registerAlerts() {
    const sub = await currentAlertSub();
    if (sub && !this._destroyed) this.engine.pushSubscribe(sub);
  }

  async _toggleBell() {
    const wasOn = alertsOn();
    const message = await toggleAlerts();
    if (this._destroyed) return;
    this.showToast(message);
    if (alertsOn()) await this._registerAlerts();
    else if (wasOn) this.engine.pushSubscribe(null);
    this._renderAll();
  }

  // Sonido y vibración para el anfitrión cuando alguien entra
  _alertNewPeers(st) {
    if (st.status !== 'connected') {
      this._seenPeers = null;
      return;
    }
    const ids = st.peers.map((p) => p.peerId);
    const fresh = this._seenPeers ? st.peers.filter((p) => !this._seenPeers.has(p.peerId) && p.peerId !== st.self?.peerId) : [];
    this._seenPeers = new Set([...(this._seenPeers || []), ...ids]);
    if (!fresh.length || st.self?.role !== 'host') return;
    if (!this.silentMode) playSound('knock');
    if (this.prefs.vib && 'vibrate' in navigator) {
      try { navigator.vibrate([90, 50, 90]); } catch (_) {}
    }
    this.showToast(`${fresh[0].name} entró`);
    if (!alertsOn()) this._notifySystem('spaceSUITE', `${fresh[0].name} entró a tu sala`);
  }

  // Deja el enlace de la sala en el portapapeles
  async _copyRoomLink(notice) {
    const st = this.engine.state;
    const code = st.meta?.code || this.initialRoomCode;
    if (!code) return;
    const pass = this._invitePass(st);
    const ok = await autoCopy(tagShareLink(buildRoomInviteUrl(code, pass), 'sala', 'copy'));
    if (ok && !this._destroyed) this.showToast(notice);
    return ok;
  }

  _notifySystem(title, body) {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted' || !document.hidden) return;
    const opts = {
      body: String(body || '').slice(0, 120),
      icon: '/assets/icon-180.png',
      badge: '/assets/icon-180.png',
    };
    const plain = () => {
      try {
        new Notification(title, opts);
      } catch (_) {}
    };
    // Android solo muestra avisos a través del service worker
    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, opts)).catch(plain);
    } else plain();
  }

  _applyOrientationPref() {
    const mode = this.prefs?.orientation || 'auto';
    if (!window.screen?.orientation) return;
    try {
      if (mode === 'auto') {
        window.screen.orientation.unlock?.();
      } else {
        window.screen.orientation.lock?.(mode).catch(() => {});
      }
    } catch (_) {}
  }

  _triggerWaveVisual(sendSignal = false, targetPeerId = null) {
    const rip = document.createElement('div');
    rip.className = 'sw';
    rip.style.left = '50%';
    rip.style.top = '50%';
    rip.setAttribute('aria-hidden', 'true');
    this.ripplesEl.appendChild(rip);
    this.waveGlow = true;
    this.glowEl.classList.add('on');
    window.setTimeout(() => {
      this.waveGlow = false;
      this.glowEl.classList.remove('on');
    }, 1180);
    window.setTimeout(() => rip.remove(), 1220);

    if (sendSignal) {
      this.engine.sendWave(targetPeerId);
      this.showToast(targetPeerId ? 'Onda enviada' : 'Onda enviada a la sala');
    }
  }

  _spawnReactionFloat(reaction) {
    if (!this.reactionsEl || !reaction) return;
    const isMe = reaction.peerId === this.engine.state.self?.peerId;
    const el = document.createElement('div');
    el.className = 'sr-float';
    const leftPct = 18 + Math.round(Math.random() * 64);
    el.style.left = `${leftPct}%`;
    el.innerHTML = `${iconReaction(reaction.kind)}<span>${esc(isMe ? 'Tú' : reaction.name || 'Alguien')}</span>`;
    this.reactionsEl.appendChild(el);
    window.setTimeout(() => el.remove(), 2650);
  }

  _getCarouselPageSize() {
    return this.viewport.w >= 640 ? 6 : 4;
  }

  _getOrderedPeers() {
    const st = this.engine.state;
    return [...st.peers].sort((a, b) => {
      if (Boolean(a.isEmitter) !== Boolean(b.isEmitter)) return a.isEmitter ? -1 : 1;
      if (Boolean(a.camOn) !== Boolean(b.camOn)) return a.camOn ? -1 : 1;
      return (a.joinedAt || 0) - (b.joinedAt || 0);
    });
  }

  _streamForPeer(p) {
    if (!p) return null;
    const st = this.engine.state;
    return p.peerId === st.self?.peerId ? st.localStream : st.remoteStreams[p.peerId] || null;
  }

  _hasAttachableVideo(p, stream) {
    if (!p?.camOn || p.away || !stream) return false;
    if (this.engine.state.frozenPeers?.[p.peerId]) return false;
    return stream.getVideoTracks().some((t) => t.readyState === 'live');
  }

  _hasLiveVideo(p, stream) {
    if (!this._hasAttachableVideo(p, stream)) return false;
    const track = stream.getVideoTracks().find((t) => t.readyState === 'live');
    if (!track) return false;
    const isSelf = p.peerId === this.engine.state.self?.peerId;
    if (isSelf) return track.enabled;
    return !track.muted;
  }

  _renderAll() {
    if (this._destroyed) return;
    const st = this.engine.state;
    const mood = st.meta?.interactive?.mood || 'cosmos';

    document.body.classList.toggle('fit', this.fitContain);
    document.body.classList.toggle('weak', st.weakConnection);
    document.body.classList.toggle('open', this.sheet !== null);
    document.body.classList.toggle('peeking', this.peekPeer !== null);
    // Con mucha gente se quita el desenfoque sobre el video: pesa demasiado en el celular
    document.body.classList.toggle('many', st.status === 'connected' && st.peers.length >= 8);
    for (const m of AMBIENT_MOODS) {
      document.body.classList.toggle(`mood-${m.id}`, mood === m.id);
    }

    this._renderPreJoin();
    this._renderWaitOrRejected();

    const connected = st.status === 'connected' && Boolean(st.self);
    this.workspaceEl.hidden = !connected;

    if (connected) {
      this._renderStageWorkspace();
      this._renderCarouselWorkspace();
      this._renderChat();
    } else {
      this._detachVideoEl(this.stageVidEl);
      for (const entry of this.carouselTiles.values()) {
        this._detachVideoEl(entry.vid);
      }
      this.engine.setVisibleViewerPeerIds([]);
    }

    this._renderInteractiveStage();
    this._renderNoteBar();
    this._renderUiAndDock();
    this._renderSheetAndPeek();
    this._renderStudioHud();
    this._renderBackPill();
    this._renderEndScreen();
  }

  _renderPreJoin() {
    if (!this._socialsLoaded) {
      this._socialsLoaded = true;
      loadSocials(this.user);
    }
    const show = this.engine.state.status === 'idle' || this.engine.state.status === 'joining';
    if (!show) {
      if (this._preJoinMounted) {
        this.prejoinSlot.innerHTML = '';
        this._preJoinMounted = false;
      }
      return;
    }
    if (!this._preJoinMounted) {
      this._preJoinMounted = true;
      resetWhatsApp();
      const isOwner = this.wantHost || Boolean(this.user?.suiteCode && this.user.suiteCode === this.initialRoomCode);
      this.prejoinSlot.innerHTML = `
        <div id="tour" class="prejoin-full" role="dialog" aria-modal="true" aria-label="Antes de entrar">
          <div class="pre-bg">
            <video id="pre-vid" autoplay muted playsinline></video>
            <div class="pre-bg-fallback" id="pre-fallback">
              <div class="pre-avatar" id="pre-avatar"></div>
            </div>
            <div class="pre-scrim"></div>
          </div>
          <button type="button" class="tr-back-float" id="pre-back">${iconBack()}Atrás</button>
          <form id="pre-form" class="pre-overlay-form">
            <div class="pre-top-status">
              <div class="perm-row">
                <span class="perm-pill" id="pre-cam-pill"></span>
              </div>
            </div>
            <div class="pre-bottom-card">
              <div class="pre-cam-bar">
                <button type="button" class="orb sm" id="pre-cam-btn"></button>
                ${socialTogglesHtml()}
              </div>
              <p class="perm-err" id="pre-err" hidden></p>
              <h2>Antes de entrar</h2>
              <p class="pre-sub">Sala ${esc(this.initialRoomCode)}</p>
              <input id="pre-name" type="text" maxlength="24" placeholder="Tu nombre en la sala" value="${esc(this.nameInput)}" />
              ${
                !this.initialPass && !this.wantHost
                  ? `<input id="pre-pass" type="text" maxlength="8" placeholder="Clave de la sala (si tiene)" value="${esc(this.passInput)}" autocapitalize="characters" autocomplete="off" />`
                  : ''
              }
              ${
                isOwner
                  ? `<label class="pre-notify"><span>Avisar a quienes ya estuvieron</span><input id="pre-notify" type="checkbox" role="switch" ${this.notifyOpen ? 'checked' : ''} /></label>`
                  : ''
              }
              <div class="pre-actions">
                <button type="button" class="tr-b" id="pre-perm-btn" hidden></button>
                <button type="submit" class="tr-b" id="pre-join-btn" hidden></button>
              </div>
            </div>
          </form>
        </div>
      `;
    }
    this._updatePreJoinDynamic();
  }

  _updatePreJoinDynamic() {
    if (!this._preJoinMounted) return;
    const isCamActive = this._isCamActiveForJoin();
    const vid = this.prejoinSlot.querySelector('#pre-vid');
    const fb = this.prejoinSlot.querySelector('#pre-fallback');
    const av = this.prejoinSlot.querySelector('#pre-avatar');
    const camPill = this.prejoinSlot.querySelector('#pre-cam-pill');
    const camBtn = this.prejoinSlot.querySelector('#pre-cam-btn');
    const errEl = this.prejoinSlot.querySelector('#pre-err');
    const permBtn = this.prejoinSlot.querySelector('#pre-perm-btn');
    const joinBtn = this.prejoinSlot.querySelector('#pre-join-btn');

    const showVid = isCamActive && Boolean(this.previewStream) && this.permState === 'ready';
    this._setVideoStream(vid, this.previewStream, {
      muted: true,
      mirror: this.prefs.mirror !== false,
      filterId: this.localFilter,
    });
    if (vid) vid.style.opacity = showVid ? '1' : '0';
    if (fb) fb.style.display = showVid ? 'none' : 'flex';
    if (av) {
      const avatar = getStoredAvatar('');
      if (avatar) {
        av.innerHTML = `<img src="${esc(avatar)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%" />`;
      } else {
        av.innerHTML = S_MARK;
      }
    }

    if (camPill) {
      camPill.className = `perm-pill ${isCamActive ? 'ok' : this.permError ? 'err' : ''}`;
      camPill.textContent = `Cámara: ${isCamActive ? 'Activa' : this.permState === 'checking' ? 'Verificando…' : 'Apagada'}`;
    }

    if (camBtn) {
      camBtn.className = `orb sm ${isCamActive ? 'active-mint' : 'rm'}`;
      camBtn.setAttribute('aria-label', isCamActive ? 'Apagar cámara' : 'Encender cámara');
      camBtn.innerHTML = iconCam(!isCamActive);
    }

    if (errEl) {
      if (this.permError && this.permState !== 'checking') {
        errEl.hidden = false;
        errEl.textContent = this.permError;
      } else {
        errEl.hidden = true;
      }
    }

    if (this.permState === 'checking') {
      if (permBtn) {
        permBtn.hidden = false;
        permBtn.disabled = true;
        permBtn.textContent = 'Validando cámara…';
      }
      if (joinBtn) joinBtn.hidden = true;
    } else {
      if (permBtn) {
        const showRetry = !this.previewStream;
        permBtn.hidden = !showRetry;
        permBtn.disabled = false;
        permBtn.textContent = 'Reintentar cámara';
      }
      if (joinBtn) {
        joinBtn.hidden = false;
        joinBtn.disabled = this.engine.state.status === 'joining';
        joinBtn.textContent = this.engine.state.status === 'joining' ? 'Conectando…' : 'Entrar a la sala';
      }
    }
  }

  _renderWaitOrRejected() {
    const st = this.engine.state;
    const sig =
      st.status === 'waiting'
        ? 'wait'
        : st.status === 'rejected'
          ? `rej:${st.rejectionMessage}`
          : '';
    if (sig === this._lastWaitSig) return;
    this._lastWaitSig = sig;
    if (st.status === 'waiting') {
      this.waitSlot.innerHTML = `
        <div id="wait" role="alertdialog" aria-live="polite">
          <button type="button" class="tr-back-float" data-exit-home>${iconBack()}Atrás</button>
          <div class="sp"></div>
          <p>Esperando a que el anfitrión te deje entrar…</p>
          <div class="bs"><button type="button" data-exit-home>Salir</button></div>
        </div>
      `;
    } else if (st.status === 'rejected') {
      this.waitSlot.innerHTML = `
        <div id="wait" role="alertdialog" aria-live="polite">
          <img src="/assets/icon-512.png?v=7" alt="SPACE SUITE" width="76" height="76" style="border-radius:20px;object-fit:cover;border:1.5px solid rgba(147,197,253,0.32);box-shadow:0 12px 32px rgba(0,0,0,0.65)" />
          <p>${esc(st.rejectionMessage || 'No pudiste entrar a la sala.')}</p>
          <div class="bs"><button type="button" class="p" data-exit-home>Ir al inicio</button></div>
        </div>
      `;
    } else {
      this.waitSlot.innerHTML = '';
    }
  }

  _renderStageWorkspace() {
    const st = this.engine.state;
    const b = st.meta?.broadcast || { status: 'idle', sourceType: 'none' };
    const emitterId = st.meta?.emitterPeerId || b.emitterPeerId || null;
    const isSelfEmitter = Boolean(emitterId && emitterId === st.self?.peerId);
    const bStatus = b.status || 'idle';
    const bSource = b.sourceType || 'none';
    const stream = isSelfEmitter ? st.broadcastStream : st.remoteBroadcastStream;
    const hasStream = Boolean(stream && stream.getTracks().length > 0);
    const isScreenActive = (bStatus === 'live' || bStatus === 'preparing') && (hasStream || Boolean(emitterId));

    this.workspaceEl.classList.toggle('has-screen', isScreenActive);

    if (!isScreenActive) {
      this._detachVideoEl(this.stageVidEl);
      this.stageVidEl.hidden = true;
      this.stageStandbyEl.hidden = true;
      this.stageIdleEl.hidden = true;
      this.stageHudEl.hidden = true;
      this.stageEmitterBarEl.hidden = true;
      this._stageAudioNeedsUnlock = false;
      this.stageAudioUnlockBtn.hidden = true;
      return;
    }

    if (bStatus === 'preparing' || (bStatus === 'live' && !hasStream)) {
      this._detachVideoEl(this.stageVidEl);
      this.stageVidEl.hidden = true;
      this.stageIdleEl.hidden = true;
      this.stageStandbyEl.hidden = false;
      this.stageStandbyTitleEl.textContent = isSelfEmitter
        ? 'Preparando pantalla compartida…'
        : `${b.emitterName || 'Participante'} está preparando su pantalla…`;
      this.stageStandbySubEl.textContent = 'Recibiendo señal de video en alta definición…';
      this.stageAudioUnlockBtn.hidden = true;
    } else if (bStatus === 'live' && hasStream) {
      this.stageIdleEl.hidden = true;
      this.stageStandbyEl.hidden = true;
      this.stageVidEl.hidden = false;
      this._setVideoStream(this.stageVidEl, stream, {
        muted: isSelfEmitter || Boolean(st.meta?.pause || st.meta?.audioOff),
        mirror: false,
        filterId: '',
        onBlockedAudio: () => {
          this._stageAudioNeedsUnlock = true;
          this.stageAudioUnlockBtn.hidden = false;
        },
      });
      this.stageAudioUnlockBtn.hidden = !this._stageAudioNeedsUnlock || isSelfEmitter;
    } else {
      this._detachVideoEl(this.stageVidEl);
      this.stageVidEl.hidden = true;
      this.stageStandbyEl.hidden = true;
      this.stageIdleEl.hidden = true;
      this._stageAudioNeedsUnlock = false;
      this.stageAudioUnlockBtn.hidden = true;
    }

    const showHud = bStatus === 'live' || bStatus === 'preparing';
    this.stageHudEl.hidden = !showHud;
    if (showHud) {
      const badgeTxt = bStatus === 'preparing' ? 'EN ESPERA' : 'PANTALLA EN VIVO';
      const metaTxt = `${isSelfEmitter ? 'Tú' : b.emitterName || 'Participante'} · ${
        bSource === 'media' ? b.mediaTitle || 'Multimedia 720p' : 'Pantalla compartida'
      }`;
      const hudSig = `${badgeTxt}|${metaTxt}`;
      if (hudSig !== this._lastStageHudSig) {
        this._lastStageHudSig = hudSig;
        this.stageBadgeTxtEl.textContent = badgeTxt;
        this.stageMetaEl.textContent = metaTxt;
      }
    }

    this.stageEmitterBarEl.hidden = !(isSelfEmitter && showHud);
    if (isSelfEmitter && showHud) {
      const snap = this.mediaBroadcaster.getSnapshot();
      const barSig = `${bSource}|${snap.playing}|${snap.items.length}|${snap.activeItem?.name || ''}`;
      if (barSig !== this._lastEmitterBarSig) {
        this._lastEmitterBarSig = barSig;
        if (bSource === 'media') {
          this.stageEmitterBarEl.innerHTML = `
            <button type="button" class="orb sm" data-stage-act="prev" aria-label="Anterior">${iconPrev()}</button>
            <button type="button" class="orb sm active-mint" data-stage-act="toggle" aria-label="${snap.playing ? 'Pausar' : 'Reproducir'}">${snap.playing ? iconPause() : iconPlay()}</button>
            <button type="button" class="orb sm" data-stage-act="next" aria-label="Siguiente">${iconNext()}</button>
            <button type="button" class="ss-stage-stop-btn" data-stage-act="stop">Detener</button>
          `;
        } else {
          this.stageEmitterBarEl.innerHTML = `
            <span class="ss-stage-bar-lbl">Compartiendo tu pantalla</span>
            <button type="button" class="ss-stage-stop-btn" data-stage-act="stop">Detener</button>
          `;
        }
      }
    } else {
      this._lastEmitterBarSig = '';
    }
  }

  _syncTileVisualState(entry) {
    if (!entry || this._destroyed) return;
    const st = this.engine.state;
    const peer = entry.peer;
    const isSelf = peer.peerId === st.self?.peerId;
    const stream = this._streamForPeer(peer);
    const shouldAttach = this._hasAttachableVideo(peer, stream);
    const hasLive = this._hasLiveVideo(peer, stream, entry.vid);
    const isSpeaking = Boolean(st.speakingIds?.[peer.peerId]);
    const isSpot = ['focus', 'solo', 'talk', 'carousel'].includes(this.viewMode) && (peer.peerId === this.spotlightPeerId || (this.viewMode === 'solo' && (this.pinnedPeerIds || []).includes(peer.peerId)));
    const stateCls = hasLive ? 'is-live' : shouldAttach ? 'is-waiting' : 'is-off';
    entry.btn.className = `ss-ctile ${peer.peerId === this.pipPeerId ? 'is-pip' : ''} ${isSelf ? 'is-self' : ''} ${peer.away ? 'is-away' : ''} ${stateCls} ${isSpeaking ? 'is-speaking' : ''} ${isSpot ? 'is-spotlight' : ''}`;
  }

  _getOrCreateCarouselTile(peer) {
    let entry = this.carouselTiles.get(peer.peerId);
    if (!entry) {
      const tile = document.createElement('div');
      tile.className = 'ss-ctile';
      tile.innerHTML = `<video autoplay playsinline muted></video><b class="ss-ctile-av"></b><span class="ss-ctile-name"></span><span class="ss-ctile-soc"></span>`;
      const vid = tile.querySelector('video');
      const av = tile.querySelector('.ss-ctile-av');
      const name = tile.querySelector('.ss-ctile-name');
      entry = { btn: tile, vid, av, name, peer };
      const refreshState = () => this._syncTileVisualState(entry);
      vid.addEventListener('loadeddata', refreshState);
      vid.addEventListener('playing', refreshState);
      vid.addEventListener('resize', () => { refreshState(); this._queueRender(); });
      vid.addEventListener('emptied', refreshState);
      tile.addEventListener('click', (e) => {
        if (e.target.closest('.ss-ctile-soc')) return e.stopPropagation();
        if (e.target.closest('.ss-ctile-name')) return;
        // Doble toque en otra persona la fija en grande (tú en una esquinita); otro doble toque la suelta
        const tapPeer = entry.peer.peerId;
        const dbl = this._lastTile?.peer === tapPeer && Date.now() - this._lastTile.at < 350;
        this._lastTile = { peer: tapPeer, at: Date.now() };
        if (dbl && tapPeer !== this.engine.state.self?.peerId) {
          e.stopPropagation();
          this._lastTile = null;
          return this._togglePin(tapPeer);
        }
        const pip = this.viewMode === 'solo' && entry.peer.peerId === this.pipPeerId;
        if (pip || this.viewMode === 'focus' || this.viewMode === 'talk') {
          e.stopPropagation();
          this.spotlightPeerId = entry.peer.peerId;
          this._spotAt = Date.now();
          this._renderCarouselWorkspace();
          this._toggleHud(true);
        }
      });
      name.addEventListener('click', (e) => {
        e.stopPropagation();
        this.peekPeer = entry.peer;
        this._renderSheetAndPeek();
      });
      this.carouselTiles.set(peer.peerId, entry);
    }
    entry.peer = peer;
    return entry;
  }

  _renderCarouselWorkspace() {
    const st = this.engine.state;
    const selfId = st.self?.peerId;
    const b = st.meta?.broadcast || { status: 'idle', sourceType: 'none' };
    const emitterId = st.meta?.emitterPeerId || b.emitterPeerId || null;
    const isSelfEmitter = Boolean(emitterId && emitterId === selfId);
    const stream = isSelfEmitter ? st.broadcastStream : st.remoteBroadcastStream;
    const hasStream = Boolean(stream && stream.getTracks().length > 0);
    const isScreenActive = (b.status === 'live' || b.status === 'preparing') && (hasStream || Boolean(emitterId));

    const ordered = isScreenActive
      ? this._getOrderedPeers().filter((p) => p.peerId !== emitterId).slice(0, 20)
      : this._getOrderedPeers().slice(0, 20);

    // Quien habla y quedó fuera de los 20 cuadros entra en lugar del último callado
    for (const p of this._getOrderedPeers()) {
      if (!st.speakingIds?.[p.peerId] || p.peerId === emitterId || ordered.includes(p)) continue;
      for (let i = ordered.length - 1; i >= 0; i -= 1) {
        if (!st.speakingIds[ordered[i].peerId] && ordered[i].peerId !== selfId) {
          ordered[i] = p;
          break;
        }
      }
    }

    // Clean up tiles for peers who disconnected
    const activePeerIds = new Set(st.peers.map((p) => p.peerId));
    for (const [pid, entry] of this.carouselTiles.entries()) {
      if (!activePeerIds.has(pid)) {
        this._detachVideoEl(entry.vid);
        entry.btn.remove();
        this.carouselTiles.delete(pid);
      }
    }

    if (ordered.length === 0) {
      this.carouselEmptyEl.hidden = false;
      this.carouselEmptyEl.textContent = isScreenActive
        ? 'Sin cámaras de participantes activas.'
        : 'Esperando participantes en la sala…';
      this.carouselTrackEl.hidden = true;
      this.carouselDotsEl.hidden = true;
      this.engine.setVisibleViewerPeerIds([]);
      return;
    }

    this.carouselEmptyEl.hidden = true;
    this.carouselTrackEl.hidden = false;
    this.carouselDotsEl.hidden = true;

    // Single page container for auto-adjusting CSS Grid (when no screen shared) or horizontal strip (when screen shared)
    while (this.carouselTrackEl.children.length > 1) {
      this.carouselTrackEl.lastElementChild.remove();
    }
    let pageEl = this.carouselTrackEl.firstElementChild;
    if (!pageEl) {
      pageEl = document.createElement('div');
      pageEl.className = 'ss-carousel-page';
      this.carouselTrackEl.appendChild(pageEl);
    }

    this.workspaceEl.classList.toggle('mode-grid', this.viewMode === 'grid');
    const big = ['focus', 'solo', 'talk', 'carousel'].includes(this.viewMode);
    this.workspaceEl.classList.toggle('mode-focus', this.viewMode === 'focus' || this.viewMode === 'talk');
    this.workspaceEl.classList.toggle('mode-solo', this.viewMode === 'solo');
    this.workspaceEl.classList.toggle('mode-carousel', this.viewMode === 'carousel');
    if (this.viewMode !== 'carousel') this._renderCarouselDots([]);
    this.workspaceEl.classList.toggle('mode-cinema', this.viewMode === 'cinema');

    this.pipPeerId = null;
    if (this.viewMode !== 'solo') this.pinnedPeerIds = [];
    const pins = this.viewMode === 'solo' ? (this.pinnedPeerIds || []).filter((id) => ordered.some((p) => p.peerId === id)) : [];
    this.pinnedPeerIds = pins;
    this.workspaceEl.classList.toggle('mode-multi', pins.length > 1);
    const base = [...ordered];
    if (big && ordered.length > 0) {
      // Orador: pasa al que habla, sin brincar a cada ruidito
      if (this.viewMode === 'talk' && !st.speakingIds?.[this.spotlightPeerId] && Date.now() - (this._spotAt || 0) > 2500) {
        const talker = ordered.find((p) => p.peerId !== selfId && st.speakingIds?.[p.peerId]);
        if (talker) {
          this.spotlightPeerId = talker.peerId;
          this._spotAt = Date.now();
        }
      }
      const stillPresent = ordered.some((p) => p.peerId === this.spotlightPeerId);
      if (!stillPresent) {
        const remoteCam = ordered.find((p) => p.peerId !== selfId && p.camOn);
        const firstRemote = ordered.find((p) => p.peerId !== selfId);
        this.spotlightPeerId = (remoteCam || firstRemote || ordered[0]).peerId;
      }
      this._carouselOrder = ordered.map((p) => p.peerId);
      this._renderCarouselDots(ordered);
      if (pins.length) {
        // Fijadas: las personas en grande y tú en la esquinita
        this.spotlightPeerId = pins[0];
        if (selfId && ordered.some((p) => p.peerId === selfId)) this.pipPeerId = selfId;
      } else if (this.viewMode === 'solo' && base.length > 1) {
        const at = base.findIndex((p) => p.peerId === this.spotlightPeerId);
        this.pipPeerId = base[(at + 1) % base.length].peerId;
      }
      ordered.sort((a, b) => {
        if (a.peerId === this.spotlightPeerId) return -1;
        if (b.peerId === this.spotlightPeerId) return 1;
        return 0;
      });
    }

    if (isScreenActive) {
      pageEl.style.display = 'flex';
      pageEl.style.flexDirection = 'row';
      pageEl.style.gridTemplateColumns = '';
      pageEl.style.gridTemplateRows = '';
    } else if (big && pins.length > 1) {
      // Varias fijadas: cuadrícula de dos columnas con solo esas personas
      const rows = Math.ceil(pins.length / 2);
      pageEl.style.display = 'grid';
      pageEl.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
      pageEl.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
    } else if (big) {
      pageEl.style.display = 'flex';
      pageEl.style.flexDirection = 'column';
      pageEl.style.gridTemplateColumns = '';
      pageEl.style.gridTemplateRows = '';
    } else {
      const box = window.getComputedStyle(pageEl);
      const width = this.carouselTrackEl.clientWidth || this.viewport.w;
      const height = (this.carouselTrackEl.clientHeight || this.viewport.h) - (parseFloat(box.paddingTop) || 0) - (parseFloat(box.paddingBottom) || 0);
      const vids = ordered.map((p) => this.carouselTiles.get(p.peerId)?.vid).filter(Boolean);
      let { cols, rows } = bestGrid(ordered.length, width, Math.max(120, height), videoRatio(vids, width > height ? 4 / 3 : 3 / 4));
      if (this.viewMode === 'cinema') {
        // Panorama en vertical: franjas anchas, una debajo de otra
        cols = width > height ? Math.min(ordered.length, 4) : ordered.length <= 4 ? 1 : ordered.length <= 12 ? 2 : 3;
        rows = Math.ceil(ordered.length / cols);
      }
      pageEl.style.display = 'grid';
      pageEl.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
      pageEl.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
    }

    const entries = ordered.map((peer) => this._getOrCreateCarouselTile(peer));
    const desiredBtns = entries.map((e) => e.btn);
    Array.from(pageEl.children).forEach((child) => {
      if (!desiredBtns.includes(child)) child.remove();
    });
    desiredBtns.forEach((btn, idx) => {
      if (pageEl.children[idx] !== btn) {
        pageEl.insertBefore(btn, pageEl.children[idx] || null);
      }
    });
    // Los nombres de la fila de abajo suben para no quedar bajo los botones
    window.requestAnimationFrame(() => {
      desiredBtns.forEach((b) => b.classList.toggle('is-low', b.getBoundingClientRect().bottom > window.innerHeight - 90));
    });

    const visibleRemoteIds = [];
    const selfAvatar = getStoredAvatar('');
    entries.forEach((entry, idx) => {
      const peer = ordered[idx];
      const isSelf = peer.peerId === selfId;
      const stream = this._streamForPeer(peer);
      const shouldAttach = this._hasAttachableVideo(peer, stream);

      // Solo se toca lo que cambió: reescribir 20 cuadros en cada aviso traba el video
      const avatarKey = isSelf && selfAvatar ? selfAvatar : 's';
      if (entry.avatarKey !== avatarKey) {
        entry.avatarKey = avatarKey;
        entry.btn.style.background = getPeerTint(peer.peerId);
        entry.av.innerHTML =
          avatarKey === 's' ? S_MARK : `<img src="${esc(selfAvatar)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%" />`;
      }
      entry.btn.setAttribute('aria-label', isSelf ? 'Tú' : peer.name);
      const micStatus = peer.micOn ? '' : ' · sin mic';
      const handStatus = peer.handRaised ? ' · mano arriba' : '';
      const label = isSelf ? `${peer.name || 'Tú'} (Tú)${micStatus}${handStatus}` : `${peer.name || 'Invitado'}${micStatus}${handStatus}`;
      const full = entry.peer.status ? `${label} · ${entry.peer.status}` : label;
      if (entry.name.textContent !== full) entry.name.textContent = full;
      const socSig = JSON.stringify(peer.socials || {});
      if (entry.socSig !== socSig) {
        entry.socSig = socSig;
        entry.btn.querySelector('.ss-ctile-soc').innerHTML = socialLinksHtml(peer.socials);
      }

      if (!shouldAttach) {
        this._detachVideoEl(entry.vid);
      } else {
        this._setVideoStream(entry.vid, stream, {
          muted: true,
          mirror: isSelf && st.facingMode !== 'environment' && this.prefs.mirror !== false,
          filterId: isSelf ? this.localFilter : '',
        });
      }
      this._syncTileVisualState(entry);

      const shown = this.viewMode !== 'solo' || isScreenActive || peer.peerId === this.spotlightPeerId || peer.peerId === this.pipPeerId;
      if (!isSelf && peer.camOn && shown) {
        visibleRemoteIds.push(peer.peerId);
      }
    });

    // Solo hay 12 videos a la vez: quien habló en los últimos 8 s va primero
    const spoke = this.engine.lastSpoke || {};
    const recent = (id) => Date.now() - (spoke[id] || 0) < 8000;
    visibleRemoteIds.sort((a, b) => Number(recent(b)) - Number(recent(a)));
    this.engine.setVisibleViewerPeerIds(visibleRemoteIds);
  }

  _updateCarouselDots(total) {
    this.carouselDotsEl.hidden = total <= 1;
    this.workspaceEl.classList.toggle('has-pages', total > 1);
    if (total <= 1) return;
    const html = Array.from({ length: total }, (_, idx) => {
      return `<button type="button" class="ss-cdot ${this.carouselPage === idx ? 'on' : ''}" data-cdot="${idx}" aria-label="Bloque ${idx + 1}"></button>`;
    }).join('');
    if (this.carouselDotsEl._lastHtml !== html) {
      this.carouselDotsEl._lastHtml = html;
      this.carouselDotsEl.innerHTML = html;
    }
  }

  _renderInteractiveStage() {
    const st = this.engine.state;
    const inter = st.meta?.interactive || {};
    const card = inter.card || null;
    const poll = inter.poll || null;
    const timer = inter.timer && inter.timer.endsAt > Date.now() ? inter.timer : null;
    const key = `${card?.id || ''}|${poll?.id || ''}|${timer?.endsAt || ''}`;
    if (key !== this._lastInteractiveKey) {
      this._lastInteractiveKey = key;
      this.hideInteractiveLocally = false;
    }

    const show =
      st.status === 'connected' &&
      Boolean(card || poll || timer) &&
      !this.hideInteractiveLocally &&
      !this.studioOpen &&
      this.sheet === null;

    this.interactiveStageEl.hidden = !show;
    if (!show) return;

    const myId = st.self?.peerId || '';
    const blocks = [];

    if (timer) {
      const remSec = Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000));
      blocks.push(`
        <div class="ist-card">
          <div class="ist-head">
            <span class="ist-tag">${iconTimer()}<span>${esc(timer.label || 'Focus Timer')}</span></span>
            <button type="button" class="ist-close" data-ist="timer:stop" aria-label="Detener temporizador">${iconClose()}</button>
          </div>
          <div class="ist-timer-row">
            <span class="ist-timer-val" id="ist-timer-countdown">${formatDuration(remSec)}</span>
            <span class="ist-sub">Iniciado por ${esc(timer.byName || 'Alguien')}</span>
          </div>
        </div>
      `);
    }

    if (card) {
      blocks.push(`
        <div class="ist-card">
          <div class="ist-head">
            <span class="ist-tag">${iconCards()}<span>${esc(card.category || 'Carta Cósmica')}</span></span>
            <button type="button" class="ist-close" data-ist="card:clear" aria-label="Quitar carta">${iconClose()}</button>
          </div>
          <p class="ist-title">${esc(card.prompt)}</p>
          <div class="ist-sub">Sacada por ${esc(card.byName || 'Alguien')}</div>
        </div>
      `);
    }

    if (poll) {
      const totalVotes = (poll.options || []).reduce((acc, o) => acc + (o.votes?.length || 0), 0);
      blocks.push(`
        <div class="ist-card">
          <div class="ist-head">
            <span class="ist-tag">${iconPoll()}<span>Encuesta rápida · ${totalVotes} voto${totalVotes === 1 ? '' : 's'}</span></span>
            <button type="button" class="ist-close" data-ist="poll:close" aria-label="Cerrar encuesta">${iconClose()}</button>
          </div>
          <p class="ist-title">${esc(poll.question)}</p>
          <div class="ist-poll-opts">
            ${(poll.options || [])
              .map((opt) => {
                const count = opt.votes?.length || 0;
                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                const voted = Boolean(myId && opt.votes?.includes(myId));
                return `
                  <button type="button" class="ist-poll-opt ${voted ? 'voted' : ''}" data-poll-vote="${esc(opt.id)}">
                    <span class="ist-poll-fill" style="width:${pct}%"></span>
                    <span>${esc(opt.label)}</span>
                    <small>${count} (${pct}%)</small>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `);
    }

    const html = blocks.join('');
    if (html !== this._lastInteractiveHtml) {
      this._lastInteractiveHtml = html;
      this.interactiveStageEl.innerHTML = html;
    }
  }

  _renderNoteBar() {
    const st = this.engine.state;
    const active = st.self?.role === 'host' && this.sheet !== 'mod' && st.waiting.length > 0 ? st.waiting[0] : null;
    this.noteEl.classList.toggle('on', Boolean(active));
    if (!active) {
      if (this.noteEl._lastId) {
        this.noteEl.innerHTML = '';
        this.noteEl._lastId = null;
      }
      return;
    }
    const sig = `${active.peerId}:${st.waiting.length}`;
    if (this.noteEl._lastId === sig) return;
    this.noteEl._lastId = sig;
    this.noteEl.innerHTML = `
      <span><b>${esc(active.name)}</b> solicita entrar a la sala${st.waiting.length > 1 ? ` · +${st.waiting.length - 1}` : ''}</span>
      <button type="button" class="p" data-admit="${esc(active.peerId)}">Admitir</button>
      <button type="button" data-reject="${esc(active.peerId)}">Rechazar</button>
    `;
  }

  _renderUiAndDock() {
    if (this.skBubble) this.skBubble.update(this.engine.state, { hidden: this.chatOpen });
    const st = this.engine.state;
    const show = st.status === 'connected' && Boolean(st.self);
    this.uiEl.hidden = !show;
    if (!show || !st.self) return;

    const isRoomFull = st.peers.length >= (st.roomCapacity || 8);
    const isHost = st.self.role === 'host';
    const emitterId = st.meta?.emitterPeerId || null;
    const isSelfEmitter = Boolean(emitterId && emitterId === st.self.peerId);
    const bStatus = st.meta?.broadcast?.status || 'idle';
    const isBroadcastLive = (bStatus === 'live' || bStatus === 'preparing') && Boolean(emitterId);
    const unreadCount = this.chatOpen ? 0 : Math.max(0, (st.messages || []).length - (this._lastReadMsgCount || 0));

    const sig = [
      alertsOn(),
      st.self.role,
      st.self.camOn,
      st.self.micOn,
      st.self.micHeld,
      this.engine.isMicUnlocked(),
      st.peers.length,
      st.roomCapacity,
      st.waiting.length,
      emitterId || '',
      bStatus,
      this.leaveArmed,
      this.sheet,
      this.viewMode,
      this.fan,
      this.chatOpen,
      this.studioOpen,
      Boolean(this.peekPeer),
      st.meta?.pause,
      st.meta?.audioOff,
      st.waiting.length,
      this.waitArmed,
      this.urgOpen,
      unreadCount,
      Boolean(getStoredAvatar('')),
    ].join('|');

    if (sig === this._lastUiSig) return;
    this._lastUiSig = sig;

    const thin = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    const item = (attrs, icon, label, on) => `<button type="button" class="ss-fan-item ${on ? 'on' : ''}" ${attrs}>${icon}<span>${label}</span></button>`;

    let fanItems = '';
    if (this.fan === 'share') {
      fanItems = [
        canBroadcast() || isSelfEmitter
          ? item('data-dock="broadcast"', iconScreenShare(), isSelfEmitter ? 'Detener' : canShareScreen() ? 'Pantalla' : 'Transmitir', isBroadcastLive)
          : '',
        item('data-fan="invite"', iconInvite(), 'Invitar'),
      ].join('');
    }

    const fill = (inner) => `<svg viewBox="0 0 24 24" fill="#fff" stroke="none" aria-hidden="true">${inner}</svg>`;
    const viewBtn = (mode, label, icon) => `<button type="button" class="ss-view ${this.viewMode === mode ? 'on' : ''}" data-view-mode="${mode}" aria-pressed="${this.viewMode === mode}">${icon}<span>${label}</span></button>`;
    const views = fanItems || this.chatOpen || this.studioOpen || this.sheet || this.peekPeer ? '' : `<div class="ss-views">
        <div class="ss-seg">
        ${viewBtn('grid', 'Cuadrícula', fill('<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>'))}
        ${viewBtn('focus', 'Destacado', fill('<rect x="3" y="3" width="18" height="12" rx="2"/><rect x="3" y="17" width="5" height="4" rx="1"/><rect x="9.5" y="17" width="5" height="4" rx="1"/><rect x="16" y="17" width="5" height="4" rx="1"/>'))}
        ${viewBtn('solo', 'Completa', fill('<rect x="3" y="3" width="18" height="18" rx="3"/><rect x="13" y="5" width="6" height="7" rx="1.5" fill="#000"/>'))}
        ${viewBtn('talk', 'Orador', fill('<circle cx="12" cy="8" r="4"/><path d="M4 21c.5-4.5 4-7 8-7s7.500 2.500 8 7z"/>'))}
        ${viewBtn('cinema', 'Filas', fill('<rect x="3" y="3" width="18" height="5" rx="1.5"/><rect x="3" y="9.5" width="18" height="5" rx="1.5"/><rect x="3" y="16" width="18" height="5" rx="1.5"/>'))}
        ${viewBtn('carousel', 'Carrusel', fill('<rect x="6" y="3" width="12" height="14" rx="2.5"/><circle cx="8" cy="20" r="1.3"/><circle cx="12" cy="20" r="1.3"/><circle cx="16" cy="20" r="1.3"/>'))}
        ${canBroadcast() || isSelfEmitter ? `<button type="button" class="ss-view ${isBroadcastLive ? 'is-live' : ''}" data-dock="broadcast" aria-label="${isSelfEmitter ? 'Detener' : 'Transmitir'}">${iconScreenShare()}<span>${isSelfEmitter ? 'Detener' : canShareScreen() ? 'Pantalla' : 'Transmitir'}</span></button>` : ''}
        </div>
        <button type="button" class="ss-view ss-rx" data-dock="studio">${iconReaction('heart')}<span>Reacciones</span></button>
      </div>`;
    const avatar = getStoredAvatar('');
    const iconProfile = avatar
      ? `<img class="ss-me" src="${esc(avatar)}" alt="" />`
      : fill('<circle cx="12" cy="8" r="4.5"/><path d="M3.5 21c.6-4.6 4.2-7 8.5-7s7.9 2.4 8.5 7z"/>');

    let urgent = '';
    if (st.self.role === 'host' && !this.chatOpen && !this.studioOpen && !this.sheet && !this.peekPeer && !fanItems) {
      const admit = st.waiting.length > 0;
      const ub = (key, label, note, on, icon, off) => `<button type="button" class="ss-urg-b ${on ? 'on' : ''}" data-urg="${key}" aria-pressed="${Boolean(on)}" ${off ? 'disabled' : ''}>${icon}<span><b>${label}</b><small>${note}</small></span></button>`;
      const active = [st.meta?.pause ? 'En pausa' : '', st.meta?.audioOff ? 'En silencio' : ''].filter(Boolean).join(' · ');
      const crown = thin('<path d="M4 18h16M4 15 3 7l5 4 4-6 4 6 5-4-1 8z"/>');
      // Un solo botón chico; las tres órdenes salen al tocarlo
      urgent = `<div class="ss-urg">
        <button type="button" class="ss-urg-key ${this.urgOpen || active ? 'on' : ''}" data-urg="menu" aria-label="Controles de anfitrión" aria-expanded="${Boolean(this.urgOpen)}">${crown}${active ? `<span>${active}</span>` : ''}</button>
        ${admit ? `<button type="button" class="ss-urg-key on" data-urg="admit"><span>Admitir (${st.waiting.length})</span></button>` : ''}
        ${this.urgOpen ? `
        ${ub('wait', this.waitArmed ? 'Toca otra vez' : 'Sala de espera', 'Saca a todos a esperar', this.waitArmed, fill('<path d="M6 2h12v3l-4.5 7L18 19v3H6v-3l4.5-7L6 5z"/>'), st.peers.length < 2)}
        ${ub('pause', st.meta?.pause ? 'Reanudar' : 'Pausar sala', 'Tapa la sala a todos', st.meta?.pause, fill('<rect x="6" y="4" width="4.5" height="16" rx="1.5"/><rect x="13.5" y="4" width="4.5" height="16" rx="1.5"/>'))}
        ${ub('audio', st.meta?.audioOff ? 'Activar sonido' : 'Silenciar sala', 'Nadie oye, tú tampoco', st.meta?.audioOff, fill('<path d="M3 9h4l5-5v16l-5-5H3z"/><path d="M15 9l6 6m0-6-6 6" stroke="currentColor" stroke-width="2.4"/>'))}` : ''}
      </div>`;
    }

    this.uiEl.innerHTML = `
      <div class="ss-hud-top">
        <button type="button" class="ss-s" id="room-logo-refresh" aria-label="Actualizar la sala" title="Actualizar la sala">
          <img src="/assets/icon-512.png?v=7" alt="" width="44" height="44" />
        </button>
        <button type="button" class="ss-hud-counter" id="tPe" aria-label="Ver participantes" title="Ver participantes">
          <b class="ss-hud-brand">SPACE SUITE</b>
          <span class="ss-hud-dot"></span>
          <span id="ss-hud-count">${st.peers.length}${st.self.role === 'host' && st.roomCapacity < 100 ? `/${st.roomCapacity}` : ''}</span>
          <span class="ss-hud-sep">·</span>
          <span id="clock">${formatDuration(this.elapsedSec)}</span>
        </button>
        <div class="ss-hud-actions">
          <button type="button" class="orb sm" id="tProfile" aria-label="Mi perfil" title="Mi perfil">${iconProfile}${isHost && st.waiting.length > 0 ? `<i class="bdg">${st.waiting.length}</i>` : ''}</button>
        </div>
      </div>

      ${urgent}
      ${views}
      ${fanItems ? `<div class="ss-fan">${fanItems}</div>` : ''}

      <div class="ctl ss-hud-dock" id="dock">
        <button type="button" class="orb tg" data-dock="mic" aria-pressed="${Boolean(st.self.micOn)}" aria-label="${st.self.micHeld ? 'Micrófono bloqueado por el anfitrión' : st.self.micOn ? 'Silenciar micrófono' : 'Activar micrófono'}" ${st.self.micHeld ? 'disabled' : ''}>
          ${iconMic(!st.self.micOn)}<span class="lb">${st.self.micHeld ? 'Bloqueado' : 'Micro'}</span>
        </button>
        <button type="button" class="orb tg" data-dock="cam" aria-pressed="${Boolean(st.self.camOn)}" aria-label="${st.self.camOn ? 'Detener cámara' : 'Iniciar cámara'}">
          ${iconCam(!st.self.camOn)}<span class="lb">Cámara</span>
        </button>
        ${canBroadcast() || isSelfEmitter ? `<button type="button" class="orb ss-broadcast-btn ${isBroadcastLive ? 'is-live' : ''}" data-dock="broadcast" aria-label="${isSelfEmitter ? 'Detener' : 'Transmitir'}">
          ${iconScreenShare()}<span class="lb">${isSelfEmitter ? 'Detener' : 'Transmitir'}</span>
        </button>` : ''}
        <button type="button" class="orb ${this.fan === 'share' ? 'active-mint' : ''}" id="tIn" aria-label="Compartir e invitar" aria-expanded="${this.fan === 'share'}">
          ${thin('<path d="M12 15V3m-4.5 4.5L12 3l4.5 4.5M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>')}<span class="lb">Invitar</span>
        </button>
        <button type="button" class="orb ${this.chatOpen ? 'active-mint' : ''}" id="tChat" aria-label="Chat">
          ${iconChat()}${unreadCount > 0 && !this.chatOpen ? `<i class="bdg">${unreadCount}</i>` : ''}<span class="lb">Chat</span>
        </button>
        <button type="button" class="orb" id="tSK" aria-label="Abrir KI" aria-expanded="${this.skBubble?.view ? 'true' : 'false'}">
          ${S_MARK}<span class="lb">KI</span>
        </button>
        <button type="button" class="orb leave" data-dock="leave" aria-label="Salir">
          ${iconLeave()}<span class="lb">Salir</span>
        </button>
      </div>
    `;
  }

  // Espera pide dos toques porque saca a todos de golpe
  _urgent(key) {
    const st = this.engine.state;
    if (key === 'admit') return this.engine.hostAction('admitAll');
    if (key === 'menu') {
      this.urgOpen = !this.urgOpen;
      // Un panel a la vez: al abrir anfitrión se cierra KI
      if (this.urgOpen && this.skBubble?.view) this.skBubble.close();
    }
    else if (key === 'pause' || key === 'audio') {
      this.urgOpen = false;
      const action = key === 'pause' ? 'pause' : 'audioOff';
      this.engine.hostAction(action, { value: !st.meta?.[action] });
    } else {
      window.clearTimeout(this._waitTimer);
      this.waitArmed = !this.waitArmed;
      if (this.waitArmed) {
        this._waitTimer = window.setTimeout(() => {
          this.waitArmed = false;
          this._renderAll();
        }, 3000);
      } else {
        this.urgOpen = false;
        this.engine.hostAction('toWaiting');
      }
    }
    return this._renderAll();
  }

  async _fanAction(action) {
    this.fan = null;
    if (action === 'invite') return this._openInviteSafe();
    if (action === 'view-more') return this._setSheet('view');
  }

  _renderSheetAndPeek() {
    const st = this.engine.state;
    const orderedPeers = this._getOrderedPeers();
    const currentCode = st.meta?.code || this.initialRoomCode;
    const currentPass = this._invitePass(st) || '';
    const inviteLink = buildRoomInviteUrl(currentCode, currentPass || undefined);
    const isRoomFull = st.peers.length >= st.roomCapacity;
    const broadcastSnapshot = this.mediaBroadcaster.getSnapshot();

    let sheetSig = String(this.sheet || '');
    if (this.sheet === 'broadcast') {
      const bcSig = [
        broadcastSnapshot.items.map((it) => it.id).join(','),
        broadcastSnapshot.activeIndex,
        broadcastSnapshot.playing,
        broadcastSnapshot.loop,
        st.meta?.emitterPeerId || '',
        st.meta?.broadcast?.status || 'idle',
        st.meta?.broadcast?.sourceType || 'none',
        Boolean(st.broadcastStream),
      ].join('|');
      this._lastBroadcastSheetStructSig = bcSig;
      sheetSig += `|${bcSig}`;
    } else if (this.sheet === 'people') {
      sheetSig += `|${st.peers.map((p) => `${p.peerId}:${p.camOn}:${p.isEmitter}:${p.handRaised}`).join(',')}|${st.meta?.emitterPeerId || ''}|${this.kickArmedId}|${isRoomFull}`;
    } else if (this.sheet === 'view') {
      sheetSig += `|${this.fitContain}|${this.viewMode}|${this.prefs.orientation}|${st.facingMode}|${st.self?.isEmitter}`;
    } else if (this.sheet === 'mod') {
      sheetSig += `|${st.waiting.map((w) => w.peerId).join(',')}|${st.meta?.locked}|${st.meta?.waitingRoom}|${st.meta?.pause}|${st.meta?.audioOff}|${st.meta?.emitterPeerId || ''}|${this.endRoomArmed}`;
    } else if (this.sheet === 'app') {
      sheetSig += `|${this.appTab}|${this.chatSettings.fontSize}|${this.chatSettings.accent}|${this.silentMode}|${alertsOn()}|${st.waiting.length}|${this.user?.role}|${this.user?.email}`;
    } else if (this.sheet === 'acct') {
      sheetSig += `|${st.self?.status}|${st.waiting.length}|${st.self?.handRaised}|${this.prefs.mirror}|${st.self?.camOn}|${st.self?.micOn}|${st.self?.micHeld}|${this.editingName}|${st.self?.name}|${this.nameInput}|${Boolean(getStoredAvatar(''))}`;
    } else if (this.sheet === 'suite') {
      sheetSig += `|${st.peers.map((p) => `${p.peerId}${p.micOn}${p.camOn}${p.status}${p.micHeld}${p.camAsked}`).join()}`;
      sheetSig += `|${this.viewMode}|${this.fitContain}|${this.prefs.orientation}|${st.facingMode}|${st.meta?.locked}|${st.meta?.waitingRoom}|${st.meta?.pause}|${st.meta?.audioOff}|${st.meta?.emitterPeerId}|${st.peers.length}|${st.waiting.map((w) => w.peerId).join(',')}|${this.suiteTab}|${this.prefs.mirror}|${this.chatSettings.fontSize}|${this.chatSettings.accent}|${this.silentMode}|${this.subtitlesActive}|${st.waiting.length}|${isRoomFull}|${st.self?.role}|${this.user?.role}|${st.guestKey?.pass || ''}`;
    } else if (this.sheet === 'invite') {
      sheetSig += `|${currentCode}|${currentPass}`;
    } else if (this.sheet === 'leave-confirm') {
      sheetSig += `|${st.self?.role}`;
    }

    if (sheetSig !== this._lastSheetSig) {
      this._lastSheetSig = sheetSig;
      if (this.adminCtrl) {
        this.adminCtrl.destroy();
        this.adminCtrl = null;
      }
      this.sheetSlot.innerHTML = '';

      if (this.sheet === 'avatar') {
        this.adminCtrl = new AvatarEditorController(this.sheetSlot, {
          onClose: () => this._setSheet('acct'),
          onSaved: () => {
            this._lastSheetSig = '';
            this._setSheet('acct');
            this._renderAll();
          },
          onToast: (m) => this.showToast(m),
        });
      } else if (this.sheet === 'superkey') {
        this.adminCtrl = new SuperKeyController(this.sheetSlot, {
          onClose: () => this._setSheet(null),
          onToast: (m) => this.showToast(m),
        });
      } else if (this.sheet === 'admin' && this.user && this.user.role === 'admin') {
        this.adminCtrl = new AdminPanelController(this.sheetSlot, {
          user: this.user,
          tab: this.adminTab,
          onClose: () => this._setSheet(null),
          onToast: (m) => this.showToast(m),
        });
      } else if (this.sheet === 'invite') {
        this.sheetSlot.innerHTML = renderShareSheetHtml({
          mode: 'invite',
          code: currentCode,
          pass: currentPass || undefined,
          link: inviteLink,
        });
        bindShareSheetEvents(this.sheetSlot, {
          mode: 'invite',
          code: currentCode,
          pass: currentPass || undefined,
          link: inviteLink,
          onClose: () => this._setSheet(null),
          onToast: (m) => this.showToast(m),
        });
      } else if (this.sheet) {
        this.sheetSlot.innerHTML = renderRoomSheetHtml(this.sheet, {
          alerts: alertsOn(),
          peers: st.peers,
          self: st.self,
          roomCapacity: st.roomCapacity,
          isRoomFull,
          orderedPeers,
          kickArmedId: this.kickArmedId,
          reportTarget: this.reportTarget,
          fitContain: this.fitContain,
          viewMode: this.viewMode,
          orientation: this.prefs.orientation,
          facingMode: st.facingMode || 'user',
          avatar: getStoredAvatar(''),
          screenSharing: Boolean(st.meta?.emitterPeerId === st.self?.peerId),
          meta: st.meta,
          guestKey: st.guestKey,
          endRoomArmed: this.endRoomArmed,
          user: this.user,
          nameInput: this.nameInput,
          editingName: this.editingName,
          draftName: this.draftName,
          silentMode: this.silentMode,
          chatSettings: this.chatSettings,
          suiteTab: this.suiteTab,
          appTab: this.appTab,
          code: currentCode,
          peers: st.peers,
          roomCapacity: st.roomCapacity,
          waiting: st.waiting,
          inviteLink: buildRoomInviteUrl(st.meta?.code || this.initialRoomCode, this._invitePass(st)),
          mirror: this.prefs.mirror !== false,
          subtitlesActive: this.subtitlesActive,
          waitingCount: st.waiting.length,
          broadcastSnapshot,
          streamActive: Boolean(st.broadcastStream),
        });
        if (this.sheet === 'acct' && this.editingName) {
          this.sheetSlot.querySelector('#room-draft-name')?.focus();
        }
      }
    }

    // Quick Peek
    const isHost = st.self?.role === 'host';
    const isEmitting = Boolean(this.peekPeer && st.meta?.emitterPeerId === this.peekPeer.peerId);
    const peekSig = this.peekPeer ? `${this.peekPeer.peerId}:${isHost}:${isEmitting}` : '';
    if (peekSig !== this._lastPeekSig) {
      this._lastPeekSig = peekSig;
      this.pkEl.innerHTML = this.peekPeer
        ? renderQuickPeekHtml(this.peekPeer, st.self?.peerId, isHost, isEmitting)
        : '';
      this._peekVideoEl = null;
      this._peekSpanEl = null;
      if (this.peekPeer) {
        const pv = this.pkEl.querySelector('#pv');
        const v = document.createElement('video');
        v.autoplay = true;
        v.playsInline = true;
        v.muted = true;
        v.style.position = 'absolute';
        v.style.inset = '0';
        const sp = document.createElement('span');
        sp.innerHTML = S_MARK;
        pv.appendChild(v);
        pv.appendChild(sp);
        this._peekVideoEl = v;
        this._peekSpanEl = sp;
        const syncPeekVis = () => {
          if (!this.peekPeer || this._peekVideoEl !== v) return;
          const p = this.engine.state.peers.find((x) => x.peerId === this.peekPeer.peerId) || this.peekPeer;
          const s = this._streamForPeer(p);
          const live = this._hasLiveVideo(p, s, v);
          v.style.opacity = live ? '1' : '0';
          sp.style.display = live ? 'none' : '';
        };
        v.addEventListener('loadeddata', syncPeekVis);
        v.addEventListener('playing', syncPeekVis);
        v.addEventListener('resize', syncPeekVis);
      }
    }
    if (this.peekPeer && this._peekVideoEl) {
      const p = st.peers.find((x) => x.peerId === this.peekPeer.peerId) || this.peekPeer;
      const stream = this._streamForPeer(p);
      const shouldAttach = this._hasAttachableVideo(p, stream);
      if (!shouldAttach) {
        this._detachVideoEl(this._peekVideoEl);
      } else {
        this._setVideoStream(this._peekVideoEl, stream, {
          muted: true,
          mirror: p.peerId === st.self?.peerId && st.facingMode !== 'environment' && this.prefs.mirror !== false,
          filterId: p.peerId === st.self?.peerId ? this.localFilter : '',
        });
      }
      const hasLive = this._hasLiveVideo(p, stream, this._peekVideoEl);
      this._peekVideoEl.style.opacity = hasLive ? '1' : '0';
      this._peekSpanEl.style.display = hasLive ? 'none' : '';
    }
  }

  _renderStudioHud() {
    const st = this.engine.state;
    const show = st.status === 'connected' && Boolean(st.self) && this.studioOpen && this.sheet === null;
    if (!show) {
      if (this._lastStudioSig) {
        this._lastStudioSig = '';
        this.studioSlot.innerHTML = '';
      }
      return;
    }

    const inter = st.meta?.interactive || {};
    const mood = inter.mood || 'cosmos';
    const hasCard = Boolean(inter.card);
    const hasPoll = Boolean(inter.poll);
    const hasTimer = Boolean(inter.timer && inter.timer.endsAt > Date.now());
    const isSelfEmitter = Boolean(st.meta?.emitterPeerId && st.meta.emitterPeerId === st.self?.peerId);

    const sig = [
      this.studioTab,
      this.localFilter,
      st.facingMode || 'user',
      Boolean(st.self?.handRaised),
      isSelfEmitter,
      mood,
      hasCard,
      hasPoll,
      hasTimer,
    ].join('|');

    if (sig === this._lastStudioSig) return;
    this._lastStudioSig = sig;

    this.studioSlot.innerHTML = `
      <section id="studio-hud" role="dialog" aria-label="Reacciones">
        <div class="studio-head">
          <div class="studio-sec-title">Reacciones</div>
          <button type="button" class="orb sm chat-icon-btn" id="studio-close-btn" aria-label="Cerrar">${iconClose()}</button>
        </div>
        <div class="studio-body">
          <div class="studio-rx-grid">
            ${REACTIONS.map(
              (r) =>
                `<button type="button" class="studio-rx-btn" data-rx="${r.id}">${iconReaction(r.id)}<span>${r.label}</span></button>`,
            ).join('')}
            <button type="button" class="studio-rx-btn" data-st-act="hand"><svg viewBox="0 0 24 24" class="ss-rx" fill="#fff" stroke="none" aria-hidden="true"><path d="M7 12V6.2a1.2 1.2 0 0 1 2.4 0V11h.6V3.700a1.2 1.2 0 0 1 2.4 0V11h.6V4.400a1.2 1.2 0 0 1 2.4 0V11.500h.6V7a1.2 1.2 0 0 1 2.4 0v8c0 4-2.600 7-6.200 7-2.600 0-4.2-1.2-5.600-3.400L3.400 13.400a1.25 1.25 0 0 1 2.100-1.3z"/></svg><span>${st.self?.handRaised ? 'Bajar mano' : 'Levantar mano'}</span></button>
          </div>
          <div>
            <div class="studio-sec-title">Temporizador</div>
            <div class="studio-chips">
              ${[5, 15, 25].map((m) => `<button type="button" class="studio-chip" data-timer="${m}">${iconTimer()}<span>${m} min</span></button>`).join('')}
              ${hasTimer ? `<button type="button" class="studio-chip on" data-st-act="stop-timer">${iconClose()}<span>Detener</span></button>` : ''}
            </div>
          </div>
        </div>
      </section>
    `;
  }

  _setChatSettings(patch) {
    this.chatSettings = { ...this.chatSettings, ...patch };
    saveChatSettings(this.chatSettings);
    this._renderAll();
  }

  _renderChat() {
    const st = this.engine.state;
    if (this.chatOpen) {
      this._lastReadMsgCount = (st.messages || []).length;
    }
    document.body.classList.toggle('chat-open', Boolean(this.chatOpen));
    this.chatHud.update({
      open: Boolean(this.chatOpen),
      selfPeerId: st.self?.peerId || null,
      peers: st.peers,
      messages: st.messages,
      typingPeers: st.typingPeers,
      chatTarget: this.chatTarget,
      settings: this.chatSettings,
    });
  }

  _renderBackPill() {
    const show = this.engine.state.status === 'connected' && this.backVisible;
    this.backShieldEl.hidden = !show;
    this.backPillEl.hidden = !show;
  }

  _showEndPromo() {
    if (this._destroyed || this.engine.state.status !== 'ended') return;
    this._endPhase = 'promo';
    const closingEl = this.endEl.querySelector('#end-closing');
    const promoEl = this.endEl.querySelector('#end-promo');
    if (closingEl) closingEl.hidden = true;
    if (promoEl) promoEl.hidden = false;
  }

  _renderEndScreen() {
    const show = this.engine.state.status === 'ended';
    const wasHidden = this.endEl.hidden;
    this.endEl.hidden = !show;
    if (!show) {
      if (this._endTimer) {
        window.clearTimeout(this._endTimer);
        this._endTimer = null;
      }
      return;
    }
    const left = this.endTitle === 'Sesión finalizada' || this.endTitle === 'Hasta pronto';
    this.endEl.querySelector('#end-title').textContent = left ? 'Saliste de la sala' : 'Sala terminada';
    this.endEl.querySelector('#end-en').textContent = left ? 'YOU LEFT THE ROOM' : 'ROOM ENDED';
    this.endEl.querySelector('#dur').textContent = `Duración · ${formatDuration(this.finalDurationSec)}`;
    this.endEl.querySelector('#mine').hidden = !this.user;
    if (wasHidden) {
      this._endPhase = 'closing';
      const closingEl = this.endEl.querySelector('#end-closing');
      const promoEl = this.endEl.querySelector('#end-promo');
      if (closingEl) closingEl.hidden = false;
      if (promoEl) promoEl.hidden = true;
      if (this._endTimer) window.clearTimeout(this._endTimer);
      this._endTimer = window.setTimeout(() => this._showEndPromo(), 2500);
    }
  }

  // Devuelve true si atendió el "atrás" (cerró algo o pidió confirmar la salida)
  handleBack() {
    const confirm = document.querySelector('.ss-confirm [data-no]');
    if (confirm) {
      confirm.click();
      return true;
    }
    const status = this.engine.state.status;
    if (status !== 'connected') {
      this._stopPreviewStream();
      if (status !== 'ended') this.engine.leaveRoom();
      this.onExitHome();
      return true;
    }
    if (this.skBubble?.view) this.skBubble.close();
    else if (this.peekPeer) this.peekPeer = null;
    else if (this.sheet) this.sheet = null;
    else if (this.fan) this.fan = null;
    else if (this.chatOpen) this.chatOpen = false;
    else if (this.studioOpen) this.studioOpen = false;
    else this.sheet = 'leave-confirm';
    this._renderAll();
    return true;
  }

  // Un panel a la vez: abrir uno cierra los demás
  _onlyOne() {
    this.chatOpen = false;
    this.studioOpen = false;
    this.fan = null;
    this.peekPeer = null;
    this.urgOpen = false;
    if (this.skBubble?.view) this.skBubble.close();
  }

  _setSheet(next) {
    if (next) {
      this._onlyOne();
      this._renderChat();
    }
    this.sheet = next;
    this._renderAll();
  }

  _hideBackOnly() {
    if (this.backTimer) {
      window.clearTimeout(this.backTimer);
      this.backTimer = null;
    }
    this.backVisible = false;
    this._renderBackPill();
  }

  // Cierra solo la cuenta: no saca de la sala ni la cierra para nadie
  async _logout() {
    if (!(await confirmLogout())) return;
    await signOutFirebase();
    clearSuiteUser();
    this.user = null;
    this.onLogout();
    this.showToast('Sesión cerrada');
    this._lastSheetSig = '';
    this._renderAll();
  }

  _handleBackAction() {
    this._hideBackOnly();
    if (this.peekPeer) {
      this.peekPeer = null;
      return this._renderAll();
    }
    if (this.sheet) {
      this.sheet = null;
      return this._renderAll();
    }
    if (this.studioOpen) {
      this.studioOpen = false;
      return this._renderAll();
    }
    this.endTitle = 'Hasta pronto';
    this.mediaBroadcaster.stopPlayback();
    this.engine.leaveRoom();
    this.onExitHome();
  }

  _handleSafeRefresh() {
    const now = Date.now();
    if (now - this.lastRefreshAt < 700) return;
    this.lastRefreshAt = now;
    this.logoRefreshing = true;
    const tlg = this.uiEl.querySelector('.tlg');
    if (tlg) tlg.classList.add('refreshing');
    window.setTimeout(() => {
      this.logoRefreshing = false;
      if (tlg) tlg.classList.remove('refreshing');
    }, 480);

    // Reconecta video y audio sin recargar: la cámara sigue encendida
    this.engine.onAppForeground();
    if (this.stageVidEl?.srcObject && this.stageVidEl.paused) {
      this.stageVidEl.play().catch(() => {});
    }
    this.showToast('Actualizado');
  }

  _openInviteSafe() {
    const st = this.engine.state;
    if (st.peers.length >= st.roomCapacity) {
      this.showToast(`Sala llena (${st.roomCapacity} / ${st.roomCapacity})`);
      return;
    }
    this._copyRoomLink('Enlace copiado');
    this._setSheet('invite');
  }

  _resumeStageAudio() {
    if (!this.stageVidEl || !this.stageVidEl.srcObject) return;
    const isSelfEmitter = this.engine.state.meta?.emitterPeerId === this.engine.state.self?.peerId;
    const meta = this.engine.state.meta;
    if (!isSelfEmitter && !meta?.pause && !meta?.audioOff) {
      this.stageVidEl.muted = false;
      this.stageVidEl.volume = 1;
      this.stageVidEl.play().then(() => {
        this._stageAudioNeedsUnlock = false;
        this.stageAudioUnlockBtn.hidden = true;
      }).catch(() => {});
    }
  }

  _bindEvents() {
    this._onResize = () => {
      this.viewport = { w: window.innerWidth, h: window.innerHeight };
      if (this.engine.state.status === 'connected') {
        this._renderCarouselWorkspace();
      }
    };
    window.addEventListener('resize', this._onResize);

    this._onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && this.engine.state.status === 'connected') {
        this._acquireWakeLock();
        this.engine.onAppForeground();
        for (const entry of this.carouselTiles.values()) {
          if (entry.vid?.srcObject && entry.vid.paused) {
            entry.vid.play().catch(() => {});
          }
        }
        if (this.stageVidEl?.srcObject && this.stageVidEl.paused) {
          this.stageVidEl.play().catch(() => {});
        }
      } else if (document.visibilityState === 'hidden' && this.engine.state.status === 'connected' && !document.pictureInPictureElement) {
        // Al salir de la app, la sala sigue en una ventana flotante si el navegador lo permite
        const v = this._pipTarget();
        if (document.pictureInPictureEnabled && v?.srcObject && v.videoWidth > 0) v.requestPictureInPicture().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);

    this._onPerkUnlocked = (e) => {
        if (e?.detail?.perkId === 'filter-portrait') {
        this.localFilter = 'soft';
      }
      this._renderAll();
    };
    window.addEventListener('spacesuite:perk_unlocked', this._onPerkUnlocked);

    this._onUserGestureAudio = () => {
      this._resumeStageAudio();
    };
    this.rootEl.addEventListener('pointerdown', this._onUserGestureAudio, { passive: true });
    this._bindKI();
    this.rootEl.addEventListener('keydown', this._onUserGestureAudio);

    // Single tap on workspace toggles HUD visibility
    this.workspaceEl.addEventListener('pointerup', (e) => {
      if (this.chatOpen && !e.target.closest('#chatp, #dock, .orb, button, input, textarea, a')) {
        this.chatOpen = false;
        this._renderAll();
        return;
      }
      if (this.fan && !e.target.closest('.ss-fan, #dock')) {
        this.fan = null;
        this._renderUiAndDock();
      }
      if (e.target.closest('.orb, .ss-hud-invite-btn, #dock, button, input, textarea, a, .ss-ctile-name, #chatp, #skb')) {
        this._resetHudTimer();
        return;
      }
      const from = this._touchFrom;
      this._touchFrom = null;
      if (from) {
        const dx = e.clientX - from.x;
        const dy = e.clientY - from.y;
        if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) {
          // Con varias páginas de cámaras, deslizar pasa de página
          // Con el dedo lo atienden los eventos touch; aquí solo el ratón
          if (e.pointerType !== 'mouse' || from.pages || this.sheet || this.studioOpen || this.fan) return;
          return this._cycleView(dx < 0 ? 1 : -1);
        }
        if (Math.hypot(dx, dy) > 12) return;
      }
      this._toggleHud();
    });
    this.workspaceEl.addEventListener('pointerdown', (e) => {
      const track = this.carouselTrackEl;
      this._touchFrom = { x: e.clientX, y: e.clientY, pages: Boolean(track && track.scrollWidth > track.clientWidth + 4) };
    });

    // Deslizar con el dedo cambia la vista. Se usan eventos touch porque el
    // navegador cancela los pointer cuando toma el gesto como desplazamiento.
    let swipe = null;
    this.workspaceEl.addEventListener('touchstart', (e) => {
      swipe = null;
      if (e.touches.length !== 1 || e.target.closest('.orb, button:not(.ss-ctile), input, textarea, a, #chatp, #skb, #dock')) return;
      const t = this.carouselTrackEl;
      swipe = {
        x: e.touches[0].clientX, y: e.touches[0].clientY,
        // con varias páginas, solo cambia de vista al seguir deslizando desde una orilla
        first: t.scrollLeft <= 4, last: t.scrollLeft + t.clientWidth >= t.scrollWidth - 4,
      };
    }, { passive: true });
    this.workspaceEl.addEventListener('touchcancel', () => { swipe = null; }, { passive: true });
    this.workspaceEl.addEventListener('touchend', (e) => {
      const from = swipe;
      swipe = null;
      if (!from || e.touches.length || this.chatOpen || this.sheet || this.studioOpen || this.fan) return;
      if (this.workspaceEl.classList.contains('has-screen')) return;
      const dx = e.changedTouches[0].clientX - from.x;
      const dy = e.changedTouches[0].clientY - from.y;
      if (Math.abs(dx) < 60 || Math.abs(dx) < 1.6 * Math.abs(dy)) return;
      // En Carrusel, deslizar pasa a la siguiente cámara
      if (this.viewMode === 'carousel') return this._stepCarousel(dx < 0 ? 1 : -1);
      if (dx < 0 ? from.last : from.first) this._cycleView(dx < 0 ? 1 : -1);
    }, { passive: true });

    this._onUserActivity = (e) => {
      // En computadora, mover el mouse o usar el teclado regresa los modos de vista
      if (e.type === 'keydown' || e.pointerType === 'mouse') document.body.classList.remove('views-off');
      if (!document.body.classList.contains('hud-off')) {
        this._resetHudTimer();
      }
    };
    window.addEventListener('pointermove', this._onUserActivity, { passive: true });
    window.addEventListener('keydown', this._onUserActivity, { passive: true });

    // Stage buttons & audio unlock
    this.stagePaneEl.addEventListener('click', (e) => {
      if (e.target.closest('#ss-stage-open-bc')) {
        this._setSheet('broadcast');
        return;
      }
      if (e.target.closest('#ss-audio-unlock')) {
        this._resumeStageAudio();
        return;
      }
      const act = e.target.closest('[data-stage-act]')?.getAttribute('data-stage-act');
      if (act) {
        if (act === 'stop') {
          this.mediaBroadcaster.stopPlayback();
          this.engine.stopBroadcast();
        } else if (act === 'toggle') {
          this.mediaBroadcaster.togglePlay();
        } else if (act === 'prev') {
          const snap = this.mediaBroadcaster.getSnapshot();
          if (snap.items.length > 0) {
            const idx = (snap.activeIndex - 1 + snap.items.length) % snap.items.length;
            this.mediaBroadcaster.selectItem(idx, true);
          }
        } else if (act === 'next') {
          const snap = this.mediaBroadcaster.getSnapshot();
          if (snap.items.length > 0) {
            const idx = (snap.activeIndex + 1) % snap.items.length;
            this.mediaBroadcaster.selectItem(idx, true);
          }
        }
      }
    });

    // Carousel swipe pagination with decoder pause/unbinding on page change
    this.carouselTrackEl.addEventListener('scroll', () => {
      if (this._carouselScrollRaf) return;
      this._carouselScrollRaf = window.requestAnimationFrame(() => {
        this._carouselScrollRaf = null;
        const w = Math.max(1, this.carouselTrackEl.clientWidth);
        const nextPage = Math.round(this.carouselTrackEl.scrollLeft / w);
        if (nextPage !== this.carouselPage) {
          this.carouselPage = nextPage;
          this._renderCarouselWorkspace();
        }
      });
    }, { passive: true });

    this.carouselDotsEl.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-cdot]');
      if (!dot) return;
      const idx = Number(dot.getAttribute('data-cdot'));
      this.carouselPage = idx;
      this.carouselTrackEl.scrollTo({
        left: idx * this.carouselTrackEl.clientWidth,
        behavior: 'smooth',
      });
      this._renderCarouselWorkspace();
    });

    // Pre-join input/clicks
    this.prejoinSlot.addEventListener('input', (e) => {
      if (e.target.id === 'pre-name') {
        this.nameInput = e.target.value;
      } else if (e.target.id === 'pre-pass') {
        this.passInput = e.target.value.toUpperCase();
        e.target.value = this.passInput;
      } else if (e.target.id === 'pre-notify') {
        this.notifyOpen = e.target.checked;
      }
    });
    this.prejoinSlot.addEventListener('click', async (e) => {
      if (e.target.closest('#pre-back')) {
        this._stopPreviewStream();
        this.onExitHome();
      } else if (e.target.closest('#pre-cam-btn')) {
        if (!this.previewStream || this.previewStream.getVideoTracks().length === 0) {
          this.preCamOn = true;
          await this._requestPreJoinPermissions();
          return;
        }
        this.preCamOn = !this.preCamOn;
        this.previewStream.getVideoTracks().forEach((t) => {
          t.enabled = this.preCamOn;
        });
        this._updatePreJoinDynamic();
      } else if (e.target.closest('#pre-perm-btn')) {
        this.preCamOn = true;
        await this._requestPreJoinPermissions();
      }
    });
    this.prejoinSlot.addEventListener('submit', async (e) => {
      if (e.target.id !== 'pre-form') return;
      e.preventDefault();
      if (this.permState === 'checking') return;
      const cleanName = this.nameInput.trim() || this.user?.name || 'Invitado';
      if (cleanName.length < 2) {
        this.showToast('Escribe tu nombre (mínimo 2 letras)');
        return;
      }
      setStoredName(cleanName);
      this.handedOffPreview = Boolean(this.previewStream);
      const ok = await this.engine.joinRoom({
        roomCode: this.initialRoomCode,
        pass: this.passInput.trim().toUpperCase() || undefined,
        name: cleanName,
        mode: 'normal',
        micOn: false,
        camOn: this._isCamActiveForJoin(),
        wantHost: this.wantHost,
        notifyOpen: this.notifyOpen,
        precheckedStream: this.previewStream,
        requireMedia: false,
      });
      if (!ok) {
        this.handedOffPreview = false;
        await this._requestPreJoinPermissions();
      } else {
        this.previewStream = null;
      }
    });

    this.waitSlot.addEventListener('click', (e) => {
      if (e.target.closest('[data-exit-home]')) this.onExitHome();
    });

    this.noteEl.addEventListener('click', (e) => {
      const admit = e.target.closest('[data-admit]')?.getAttribute('data-admit');
      if (admit) return this.engine.hostAction('admit', { targetPeerId: admit });
      const reject = e.target.closest('[data-reject]')?.getAttribute('data-reject');
      if (reject) return this.engine.hostAction('reject', { targetPeerId: reject });
    });

    // El toque que solo muestra los botones no debe apretar el que queda debajo del dedo
    this.uiEl.addEventListener(
      'click',
      (e) => {
        if (performance.now() - (this._revealedAt || -1000) < 400) {
          e.stopImmediatePropagation();
          e.preventDefault();
        }
      },
      true,
    );

    // Lupa: el botón bajo el cursor o el dedo crece y se acerca al centro
    const clearMag = () => this.uiEl.querySelectorAll('.mag, .mag-near').forEach((b) => b.classList.remove('mag', 'mag-near'));
    const magnify = (e) => {
      if (e.type === 'pointermove' && e.pointerType !== 'mouse' && !e.buttons && !e.pressure) return;
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('#dock > button, .ss-fan-item');
      if (el?.classList.contains('mag')) return;
      clearMag();
      if (!el) return;
      const r = el.getBoundingClientRect();
      const mid = window.innerWidth / 2 - (r.left + r.width / 2);
      el.style.setProperty('--mag-x', `${Math.max(-8, Math.min(8, mid * 0.08))}px`);
      el.classList.add('mag');
      el.previousElementSibling?.classList.add('mag-near');
      el.nextElementSibling?.classList.add('mag-near');
    };
    this.uiEl.addEventListener('pointerdown', magnify);
    this.uiEl.addEventListener('pointermove', magnify);
    this.uiEl.addEventListener('pointerleave', clearMag);
    this.uiEl.addEventListener('pointercancel', clearMag);
    this.uiEl.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') window.setTimeout(clearMag, 180);
    });

    // El primer toque dentro de la sala deja el enlace copiado
    this._firstTap = () => {
      if (this.engine.state.status !== 'connected') return;
      document.removeEventListener('click', this._firstTap, true);
      this._copyRoomLink('Enlace de la sala copiado');
    };
    document.addEventListener('click', this._firstTap, true);

    // Top bar + dock
    this.uiEl.addEventListener('click', (e) => {
      if (e.target.closest('#room-logo-refresh')) return this._handleSafeRefresh();
      if (e.target.closest('#tPe')) return this._setSheet('people');
      const urg = e.target.closest('[data-urg]')?.dataset.urg;
      if (urg) return this._urgent(urg);
      if (this.urgOpen) {
        this.urgOpen = false;
        this._renderAll();
      }
      if (e.target.closest('#tProfile')) {
        this.fan = null;
        return this._setSheet('acct');
      }
      if (e.target.closest('#tIn')) return this._openInviteSafe();
      const fanToggle = null;
      if (fanToggle) {
        this.fan = this.fan === fanToggle ? null : fanToggle;
        this.sheet = null;
        this.chatOpen = false;
        this._resetHudTimer();
        return this._renderAll();
      }
      const fanAct = e.target.closest('[data-fan]')?.getAttribute('data-fan');
      if (fanAct) return this._fanAction(fanAct);
      const vm = e.target.closest('[data-view-mode]')?.getAttribute('data-view-mode');
      if (vm) {
        this.viewMode = vm;
        this.fan = null;
        this.showToast(`Vista: ${VIEW_MODES[vm]}`);
        return this._renderAll();
      }
      if (e.target.closest('[data-dock], #tChat, #tPe')) this.fan = null;
      if (e.target.closest('#tSK')) {
        this.skBubble?.toggle();
        return this._renderUiAndDock();
      }
      if (e.target.closest('#tChat')) {
        this.chatOpen = !this.chatOpen;
        if (this.chatOpen) {
          this.sheet = null;
          this.peekPeer = null;
          this.studioOpen = false;
          this._lastReadMsgCount = (this.engine.state.messages || []).length;
        }
        this._renderChat();
        this._renderUiAndDock();
        return;
      }

      const dockBtn = e.target.closest('[data-dock]');
      if (!dockBtn) return;
      const d = dockBtn.getAttribute('data-dock');
      const st = this.engine.state;
      if (d === 'broadcast') {
        const emitterId = st.meta?.emitterPeerId || null;
        const isSelfEmitter = Boolean(emitterId && emitterId === st.self?.peerId);
        if (isSelfEmitter) {
          this.mediaBroadcaster.stopPlayback();
          this.engine.stopBroadcast();
          this.showToast('Pantalla compartida detenida');
        } else if (emitterId) {
          this.showToast('Alguien más ya está transmitiendo');
        } else if (!canShareScreen()) {
          // En celular no se comparte pantalla: se abre la transmisión de videos
          this._setSheet('broadcast');
        } else {
          this.engine.startScreenBroadcast().then((ok) => {
            if (ok) this.showToast('Compartiendo pantalla en alta definición');
          }).catch(() => {
            this.showToast('No se pudo compartir pantalla');
          });
        }
      } else if (d === 'mic') {
        this.engine.toggleMic();
      } else if (d === 'cam') {
        this.engine.toggleCam();
      } else if (d === 'superkey') {
        this._setSheet('superkey');
      } else if (d === 'studio') {
        this.studioOpen = !this.studioOpen;
        if (this.studioOpen) {
          this.peekPeer = null;
          this.chatOpen = false;
        }
        this._renderAll();
      } else if (d === 'view') {
        this._setSheet('view');
      } else if (d === 'leave') {
        this._setSheet('leave-confirm');
      }
      this._renderUiAndDock();
      this._resetHudTimer();
    });

    this.interactiveStageEl.addEventListener('click', (e) => {
      const voteBtn = e.target.closest('[data-poll-vote]');
      if (voteBtn) {
        this.engine.sendInteractive('poll:vote', { optionId: voteBtn.getAttribute('data-poll-vote') });
        return;
      }
      const istAct = e.target.closest('[data-ist]')?.getAttribute('data-ist');
      if (istAct) {
        this.hideInteractiveLocally = true;
        this.engine.sendInteractive(istAct);
        this._renderInteractiveStage();
      }
    });

    this.studioSlot.addEventListener('input', (e) => {
      if (e.target.id === 'st-poll-q') this.pollDraftQuestion = e.target.value;
      else if (e.target.id === 'st-poll-a') this.pollDraftOptA = e.target.value;
      else if (e.target.id === 'st-poll-b') this.pollDraftOptB = e.target.value;
    });

    this.studioSlot.addEventListener('submit', (e) => {
      if (e.target.id !== 'studio-poll-form') return;
      e.preventDefault();
      const q = this.pollDraftQuestion.trim();
      const a = this.pollDraftOptA.trim();
      const b = this.pollDraftOptB.trim();
      if (!q || !a || !b) {
        return this.showToast('Escribe la pregunta y al menos 2 opciones');
      }
      this.engine.sendInteractive('poll:start', { question: q, options: [a, b] });
      this.pollDraftQuestion = '';
      this.pollDraftOptA = '';
      this.pollDraftOptB = '';
      this.studioOpen = false;
      this.showToast('Encuesta enviada a la sala');
      this._renderAll();
    });

    this.studioSlot.addEventListener('click', (e) => {
      if (e.target.closest('#studio-close-btn')) {
        this.studioOpen = false;
        return this._renderAll();
      }
      const tabBtn = e.target.closest('[data-st-tab]');
      if (tabBtn) {
        this.studioTab = tabBtn.getAttribute('data-st-tab') || 'reactions';
        return this._renderStudioHud();
      }
      const rxBtn = e.target.closest('[data-rx]');
      if (rxBtn) {
        const kind = rxBtn.getAttribute('data-rx');
        const senderName = this.engine.state.self?.name || 'Tú';
        this.engine.sendReaction(kind);
        this._spawnReactionFloat({
          id: crypto.randomUUID(),
          peerId: this.engine.state.self?.peerId,
          name: senderName,
          kind,
        });
        if (!this.silentMode) playSound('msg');
        return;
      }
      const filterBtn = e.target.closest('[data-filter]');
      if (filterBtn) {
        this.localFilter = filterBtn.getAttribute('data-filter') || 'natural';
        this.showToast(`Filtro: ${filterBtn.textContent.trim()}`);
        return this._renderAll();
      }
      const moodBtn = e.target.closest('[data-mood]');
      if (moodBtn) {
        const moodId = moodBtn.getAttribute('data-mood') || 'cosmos';
        this.engine.sendInteractive('mood:set', { mood: moodId });
        this.showToast(`Clima: ${moodBtn.textContent.trim()}`);
        return;
      }
      const timerBtn = e.target.closest('[data-timer]');
      if (timerBtn) {
        const minutes = Number(timerBtn.getAttribute('data-timer') || 5);
        this.engine.sendInteractive('timer:start', { minutes, label: `Focus ${minutes} min` });
        this.studioOpen = false;
        this.showToast(`Temporizador de ${minutes} min iniciado`);
        return this._renderAll();
      }
      const presetBtn = e.target.closest('[data-preset-poll]');
      if (presetBtn) {
        this.engine.sendInteractive('poll:start', {
          question: '¿Listos para pasar al siguiente punto?',
          options: ['Listos', 'Necesito 2 min'],
        });
        this.studioOpen = false;
        this.showToast('Encuesta rápida en vivo');
        return this._renderAll();
      }
      const stAct = e.target.closest('[data-st-act]')?.getAttribute('data-st-act');
      if (stAct === 'wave') {
        this._triggerWaveVisual(true, null);
        this.studioOpen = false;
        this._renderAll();
      } else if (stAct === 'hand') {
        this.engine.toggleHand();
      } else if (stAct === 'flip') {
        this.engine.flipCamera();
      } else if (stAct === 'subtitles') {
        this._toggleSubtitles();
      } else if (stAct === 'broadcast') {
        this.studioOpen = false;
        this._setSheet('broadcast');
      } else if (stAct === 'deal-card') {
        const pick = SPACE_CARDS[Math.floor(Math.random() * SPACE_CARDS.length)];
        this.engine.sendInteractive('card:deal', {
          id: crypto.randomUUID(),
          category: pick.category,
          prompt: pick.prompt,
        });
        this.studioOpen = false;
        this._renderAll();
      } else if (stAct === 'clear-card') {
        this.engine.sendInteractive('card:clear');
      } else if (stAct === 'stop-timer') {
        this.engine.sendInteractive('timer:stop');
      } else if (stAct === 'close-poll') {
        this.engine.sendInteractive('poll:close');
      }
    });

    this.mountEl.querySelector('#veil').addEventListener('click', () => {
      this.sheet = null;
      this.peekPeer = null;
      this._renderAll();
    });

    this.sheetSlot.addEventListener('change', async (e) => {
      if (e.target.matches('#suite-chat [data-cs-sound]')) return this._setChatSettings({ soundEnabled: e.target.checked });
      if (e.target.matches('#suite-chat [data-cs-toast]')) return this._setChatSettings({ toastEnabled: e.target.checked });
      if (e.target.id === 'bc-file-input' && e.target.files?.length) {
        const files = e.target.files;
        const result = this.broadcastHub
          ? await this.broadcastHub.pickMediaFiles(files)
          : await this.mediaBroadcaster.addFiles(files);
        e.target.value = '';
        if (result?.error) {
          this.showToast(result.error);
        } else if (result?.added?.length > 0) {
          this.showToast(`${result.added.length} archivo(s) guardados en tu playlist`);
        } else {
          this.showToast('Selecciona videos o fotos compatibles');
        }
      }
    });

    this.sheetSlot.addEventListener('input', (e) => {
      if (e.target.matches('#suite-chat [data-cs-opacity]')) {
        e.target.parentElement.querySelector('.cs-label span').textContent = `${e.target.value}%`;
        return this._setChatSettings({ opacity: Number(e.target.value) });
      }
      if (e.target.id === 'room-draft-name') {
        this.draftName = e.target.value;
      } else if (e.target.id === 'bc-seek') {
        this.mediaBroadcaster.seek(Number(e.target.value));
      } else if (e.target.id === 'bc-vol') {
        this.mediaBroadcaster.setVolume(Number(e.target.value));
      }
    });

    this.sheetSlot.addEventListener('click', async (e) => {
      const act = e.target.closest('[data-act]')?.getAttribute('data-act');
      const csBtn = e.target.closest('#suite-chat [data-cs-fs], #suite-chat [data-cs-acc]');
      if (csBtn) {
        const fs = csBtn.getAttribute('data-cs-fs');
        return this._setChatSettings(fs ? { fontSize: fs } : { accent: csBtn.getAttribute('data-cs-acc') });
      }
      const stab = e.target.closest('[data-stab]')?.getAttribute('data-stab');
      if (stab) {
        this.suiteTab = stab;
        return this._renderAll();
      }
      const atab = e.target.closest('[data-atab]')?.getAttribute('data-atab');
      if (atab) {
        this.appTab = atab;
        return this._renderAll();
      }
      if (act === 'open-people') return this._setSheet('people');
      if (act === 'open-reactions') {
        this.sheet = null;
        this.studioOpen = true;
        this.chatOpen = false;
        return this._renderAll();
      }
      if (act === 'copy-code' || act === 'copy-link') {
        const st = this.engine.state;
        const code = st.meta?.code || this.initialRoomCode;
        const text = act === 'copy-code' ? code : tagShareLink(buildRoomInviteUrl(code, this._invitePass(st)), 'sala', 'copy');
        try {
          await navigator.clipboard.writeText(text);
          this.showToast(act === 'copy-code' ? 'Código copiado' : 'Enlace copiado');
        } catch (_) {
          this.showToast(`No se pudo copiar. Código: ${code}`);
        }
        return;
      }
      if (act === 'toggle-hand') {
        this.engine.toggleHand();
        return this._renderAll();
      }
      if (act === 'toggle-mic') return this.engine.toggleMic();
      if (act === 'toggle-cam') return this.engine.toggleCam();
      if (act === 'remove-avatar') {
        setStoredAvatar('');
        this.showToast('Foto quitada');
        return this._renderAll();
      }
      if (act === 'flip-cam') return this.engine.flipCamera();
      if (act === 'toggle-mirror') {
        this.prefs = { ...this.prefs, mirror: this.prefs.mirror === false };
        savePrefs(this.prefs);
        return this._renderAll();
      }
      if (act === 'close') return this._setSheet(null);
      if (act === 'confirm-leave-all') {
        this.endTitle = 'Sala cerrada';
        this.sheet = null;
        this.engine.hostAction('endRoom');
        this._renderAll();
        window.setTimeout(() => {
          if (this._destroyed) return;
          this.mediaBroadcaster.stopPlayback();
          this.engine.leaveRoom();
        }, 220);
        return;
      }
      if (act === 'confirm-leave') {
        this.endTitle = 'Sesión finalizada';
        this.sheet = null;
        this.mediaBroadcaster.stopPlayback();
        this.engine.leaveRoom();
        return;
      }
      if (act === 'app-update') return updateApp();
      if (act === 'logout') return this._logout();
      if (act === 'open-invite') return this._openInviteSafe();
      if (act === 'open-view') return this._setSheet('view');
      if (act === 'open-broadcast') return this._setSheet('broadcast');
      if (act === 'open-superkey') return this._setSheet('superkey');
      if (act === 'toggle-subtitles') {
        this._toggleSubtitles();
        return this._renderAll();
      }
      if (act === 'toggle-silent') {
        this.silentMode = !this.silentMode;
        this.prefs = { ...this.prefs, snd: !this.silentMode };
        savePrefs(this.prefs);
        this.showToast(this.silentMode ? 'Modo silencio' : 'Sonidos y avisos activados');
        return this._renderAll();
      }
      const zBtn = e.target.closest('[data-zone]');
      if (zBtn) {
        const zone = zBtn.getAttribute('data-zone');
        if (zone === 'suite') this.suiteTab = zBtn.getAttribute('data-ztab');
        if (zone === 'app') this.appTab = zBtn.getAttribute('data-ztab');
        this._setSheet(zone);
        return this._renderAll();
      }
      if (act === 'toggle-bell') return this._toggleBell();
      if (act === 'open-acct') return this._setSheet('acct');
      if (act === 'edit-avatar') return this._setSheet('avatar');
      if (act === 'open-mod') return this._setSheet('mod');
      if (act === 'open-admin') {
        this.adminTab = e.target.closest('[data-adm-go]')?.getAttribute('data-adm-go') || 'summary';
        return this._setSheet('admin');
      }
      if (act === 'retry-media') {
        this.engine.retryMedia();
        return this._setSheet(null);
      }
      if (act === 'pip') {
        this._setSheet(null);
        return this._togglePip();
      }
      if (act === 'edit-name') {
        this.draftName = this.engine.state.self?.name || this.nameInput || '';
        this.editingName = true;
        return this._renderSheetAndPeek();
      }
      if (act === 'cancel-name') {
        this.editingName = false;
        return this._renderSheetAndPeek();
      }

      // Broadcast Center controls
      const bcAct = e.target.closest('[data-bc]')?.getAttribute('data-bc');
      if (bcAct) {
        if (bcAct === 'screen') {
          this.mediaBroadcaster.stopPlayback();
          this._setSheet(null);
          await this.engine.startScreenBroadcast();
        } else if (bcAct === 'pick-files') {
          const inputEl = this.sheetSlot.querySelector('#bc-file-input');
          if (this.broadcastHub) {
            this.broadcastHub.openMediaPicker(inputEl);
          } else {
            inputEl?.click();
          }
        } else if (bcAct === 'clear-files') {
          if (this.broadcastHub) {
            await this.broadcastHub.clearPlaylist();
          } else {
            this.mediaBroadcaster.stopPlayback();
            await clearPlaylistItems();
            await this.mediaBroadcaster.loadStoredPlaylist();
          }
          this.showToast('Playlist local vaciada');
        } else if (bcAct === 'prev') {
          const snap = this.mediaBroadcaster.getSnapshot();
          if (snap.items.length > 0) {
            const idx = (snap.activeIndex - 1 + snap.items.length) % snap.items.length;
            await this.mediaBroadcaster.selectItem(idx, true);
          }
        } else if (bcAct === 'next') {
          const snap = this.mediaBroadcaster.getSnapshot();
          if (snap.items.length > 0) {
            const idx = (snap.activeIndex + 1) % snap.items.length;
            await this.mediaBroadcaster.selectItem(idx, true);
          }
        } else if (bcAct === 'toggle-play') {
          await this.mediaBroadcaster.togglePlay();
        } else if (bcAct === 'toggle-loop') {
          this.mediaBroadcaster.toggleLoop();
        } else if (bcAct === 'start-media') {
          const stream = await this.mediaBroadcaster.prepareStream();
          const title = this.mediaBroadcaster.getSnapshot().activeItem?.name || 'Multimedia local';
          const ok = await this.engine.startMediaBroadcast(stream, title);
          if (ok) {
            this._setSheet(null);
          } else {
            this.mediaBroadcaster.stopPlayback();
          }
        } else if (bcAct === 'stop') {
          this.mediaBroadcaster.stopPlayback();
          await this.engine.stopBroadcast();
        } else if (bcAct === 'release') {
          this.engine.hostAction('releaseEmitter');
          this.showToast('Escenario liberado');
        }
        return;
      }

      const bcItemBtn = e.target.closest('[data-bc-item]');
      if (bcItemBtn) {
        const idx = Number(bcItemBtn.getAttribute('data-bc-item'));
        const isLiveMedia =
          this.engine.state.meta?.emitterPeerId === this.engine.state.self?.peerId &&
          this.engine.state.meta?.broadcast?.sourceType === 'media';
        await this.mediaBroadcaster.selectItem(idx, isLiveMedia || this.mediaBroadcaster.playing);
        return;
      }

      const bcDelBtn = e.target.closest('[data-bc-del]');
      if (bcDelBtn) {
        const id = bcDelBtn.getAttribute('data-bc-del');
        await this.mediaBroadcaster.removeItem(id);
        return;
      }

      const grantBtn = e.target.closest('[data-grant-emitter]');
      if (grantBtn) {
        const targetId = grantBtn.getAttribute('data-grant-emitter') || null;
        this.engine.hostAction('grantEmitter', { targetPeerId: targetId });
        this.showToast(targetId ? 'Escenario cedido' : 'Escenario liberado');
        return;
      }

      const dm = e.target.closest('[data-dm]')?.getAttribute('data-dm');
      if (dm) {
        this.chatTarget = dm;
        this.chatOpen = true;
        this.sheet = null;
        return this._renderAll();
      }

      const reportBtn = e.target.closest('[data-report]');
      if (reportBtn) {
        this.reportTarget = { id: reportBtn.getAttribute('data-report'), name: reportBtn.getAttribute('data-report-name') };
        return this._setSheet('report');
      }

      const reasonBtn = e.target.closest('[data-report-reason]');
      if (reasonBtn) {
        if (this.reportTarget) this.engine.reportPeer(this.reportTarget.id, reasonBtn.getAttribute('data-report-reason'));
        this.reportTarget = null;
        return this._setSheet(null);
      }

      const statusBtn = e.target.closest('[data-status]');
      if (statusBtn) return this.engine.setStatus(statusBtn.dataset.status);
      const hostBtn = e.target.closest('[data-host]');
      if (hostBtn) {
        this.engine.hostAction(hostBtn.dataset.host, { targetPeerId: hostBtn.dataset.peer });
        return this.showToast({ askCam: 'Petición enviada', muteMic: 'Micrófono bloqueado', allowMic: 'Micrófono permitido', toWaiting: 'A sala de espera', admitAll: 'Admitiendo' }[hostBtn.dataset.host]);
      }
      const kickBtn = e.target.closest('[data-kick]');
      if (kickBtn) {
        const kid = kickBtn.getAttribute('data-kick');
        const kname = kickBtn.getAttribute('data-kick-name');
        if (this.kickArmedId !== kid) {
          this.kickArmedId = kid;
          this.showToast(`Toca de nuevo para quitar a ${kname}`);
          if (this.kickTimer) window.clearTimeout(this.kickTimer);
          this.kickTimer = window.setTimeout(() => {
            this.kickArmedId = null;
            this._renderSheetAndPeek();
          }, 3000);
          this._renderSheetAndPeek();
        } else {
          this.engine.hostAction('kick', { targetPeerId: kid });
          this.kickArmedId = null;
          this._renderSheetAndPeek();
        }
        return;
      }

      const modeBtn = e.target.closest('[data-view-mode]');
      if (modeBtn) {
        this.viewMode = modeBtn.getAttribute('data-view-mode') || 'grid';
        this.showToast(`Vista: ${VIEW_MODES[this.viewMode] || 'Cuadrícula'}`);
        return this._renderAll();
      }

      const orientBtn = e.target.closest('[data-view-orient]');
      if (orientBtn) {
        const orientation = orientBtn.getAttribute('data-view-orient') || 'auto';
        this.prefs = { ...this.prefs, orientation };
        savePrefs(this.prefs);
        this._applyOrientationPref();
        this.showToast(
          orientation === 'landscape'
            ? 'Orientación horizontal'
            : orientation === 'portrait'
              ? 'Orientación vertical'
              : 'Orientación automática',
        );
        return this._renderSheetAndPeek();
      }

      const viewAct = e.target.closest('[data-view]')?.getAttribute('data-view');
      if (viewAct) {
        if (viewAct === 'flip') {
          await this.engine.flipCamera();
          return this._renderSheetAndPeek();
        }
        this.sheet = null;
        if (viewAct === 'full') {
          this.fitContain = !this.fitContain;
          this._renderAll();
        } else if (viewAct === 'wave') {
          this._renderAll();
          this._triggerWaveVisual(true, null);
        }
        return;
      }

      const modAct = e.target.closest('[data-mod]')?.getAttribute('data-mod');
      if (modAct) {
        const meta = this.engine.state.meta;
        if (modAct === 'releaseEmitter') {
          this.engine.hostAction('releaseEmitter');
          this.showToast('Escenario liberado');
        } else if (modAct === 'lock') {
          const next = !meta?.locked;
          this.engine.hostAction('lock', { value: next });
          this.showToast(next ? 'Sala bloqueada' : 'Sala abierta');
        } else if (modAct === 'waitingRoom') {
          const next = !meta?.waitingRoom;
          this.engine.hostAction('waitingRoom', { value: next });
          this.showToast(next ? 'Sala de espera activa' : 'Entrada directa activa');
        } else if (modAct === 'pause') {
          this.engine.hostAction('pause', { value: !meta?.pause });
        } else if (modAct === 'audioOff') {
          this.engine.hostAction('audioOff', { value: !meta?.audioOff });
        } else if (modAct === 'newKey') {
          this.engine.hostAction('newGuestPass');
        } else if (modAct === 'endRoom') {
          this._setSheet('leave-confirm');
        }
      }
    });

    this.sheetSlot.addEventListener('click', (e) => {
      const admit = e.target.closest('[data-admit]')?.getAttribute('data-admit');
      if (admit) return this.engine.hostAction('admit', { targetPeerId: admit });
      const reject = e.target.closest('[data-reject]')?.getAttribute('data-reject');
      if (reject) return this.engine.hostAction('reject', { targetPeerId: reject });
    });

    this.sheetSlot.addEventListener('submit', (e) => {
      if (e.target.id !== 'room-name-form') return;
      e.preventDefault();
      const trimmed = this.draftName.trim().slice(0, 24);
      if (trimmed.length < 2) return this.showToast('Escribe al menos 2 letras');
      this.nameInput = trimmed;
      this.onUpdateUserName?.(trimmed);
      setStoredName(trimmed);
      this.editingName = false;
      this._renderSheetAndPeek();
      this.showToast('Nombre actualizado para próximas salas');
    });

    this.pkEl.addEventListener('click', (e) => {
      const pk = e.target.closest('[data-pk]')?.getAttribute('data-pk');
      if (!pk || !this.peekPeer) return;
      if (pk === 'wave') {
        this._triggerWaveVisual(true, this.peekPeer.peerId);
      } else if (pk === 'grant') {
        const isCurrent = this.engine.state.meta?.emitterPeerId === this.peekPeer.peerId;
        this.engine.hostAction('grantEmitter', { targetPeerId: isCurrent ? null : this.peekPeer.peerId });
        this.showToast(isCurrent ? 'Escenario liberado' : `Escenario cedido a ${this.peekPeer.name}`);
      }
      this.peekPeer = null;
      this._renderAll();
    });

    this.backShieldEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._hideBackOnly();
    });
    this.backPillEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this._handleBackAction();
    });

    this.endEl.querySelector('#end-closing')?.addEventListener('click', () => this._showEndPromo());
    // Volver a la misma sala: mismo código y clave, con un toque
    this.endEl.querySelector('#end-again')?.addEventListener('click', () => {
      const code = this.engine.state.meta?.code || this.initialRoomCode;
      const pass = this._invitePass(this.engine.state);
      if (code) window.location.assign(buildRoomInviteUrl(code, pass));
    });
    // Compartir la sala (no la app): el enlace abre esta misma sala
    this.endEl.querySelector('#end-share')?.addEventListener('click', async () => {
      const code = this.engine.state.meta?.code || this.initialRoomCode;
      const pass = this._invitePass(this.engine.state);
      const url = code ? tagShareLink(buildRoomInviteUrl(code, pass), 'sala', 'native') : tagShareLink(window.location.origin + '/', 'app', 'native');
      autoCopy(url).then((ok) => ok && this.showToast('Enlace de la sala copiado'));
      if (navigator.share) {
        try {
          await navigator.share({ title: 'SPACE SUITE', text: 'Entra a mi sala en spaceSUITE', url });
          return;
        } catch (err) {
          if (err?.name === 'AbortError') return;
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        this.showToast('Enlace copiado');
      } catch {
        this.showToast(url);
      }
    });
    this.endEl.querySelector('#mine').addEventListener('click', () => {
      if (this.user) this.onNewRoom(this.user.suiteCode, this.user.suitePass);
    });
    this.endEl.querySelector('#home').addEventListener('click', () => this.onExitHome());
  }

  _triggerHeartbeatVignette() {
    const slot = this.mountEl.querySelector('#heartbeat-vignette-slot');
    if (!slot) return;
    const vig = document.createElement('div');
    vig.className = 'heartbeat-vignette';
    slot.appendChild(vig);
    window.setTimeout(() => vig.remove(), 750);
  }

  _displaySubtitle(speaker, text) {
    const el = this.mountEl.querySelector('#live-subtitles');
    if (!el) return;
    if (!this.subtitlesActive || !text) {
      el.textContent = '';
      return;
    }
    el.innerHTML = `<b>${esc(speaker)}:</b> ${esc(text)}`;
    if (this.subtitleClearTimer) window.clearTimeout(this.subtitleClearTimer);
    this.subtitleClearTimer = window.setTimeout(() => {
      if (el) el.textContent = '';
    }, 4500);
  }

  _toggleSubtitles() {
    if (this.subtitlesActive) {
      this.subtitlesActive = false;
      if (this.speechRecognizer) {
        try {
          this.speechRecognizer.onend = null;
          this.speechRecognizer.stop();
        } catch {
          // ignore
        }
        this.speechRecognizer = null;
      }
      const el = this.mountEl.querySelector('#live-subtitles');
      if (el) el.textContent = '';
      this.showToast('Subtítulos desactivados');
      this._renderAll();
      return;
    }

    this.subtitlesActive = true;
    const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
    if (SR) {
      try {
        const rec = new SR();
        rec.lang = 'es-MX';
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (evt) => {
          if (!this.subtitlesActive || this._destroyed) return;
          const res = evt.results[evt.results.length - 1];
          const text = res?.[0]?.transcript?.trim();
          if (!text) return;
          this._displaySubtitle('Tú', text);
          if (res.isFinal) {
            this.engine.broadcastSubtitle(text);
          }
        };
        rec.onend = () => {
          if (this.subtitlesActive && !this._destroyed && this.engine.state.status === 'connected') {
            try {
              rec.start();
            } catch {
              // ignore restart limit
            }
          }
        };
        rec.start();
        this.speechRecognizer = rec;
      } catch {
        this.speechRecognizer = null;
      }
    }
    this.showToast('Subtítulos en vivo activados');
    this._renderAll();
  }

  destroy() {
    this._destroyed = true;
    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    document.removeEventListener('click', this._firstTap, true);
    this.camAskEl?.remove();
    this.pauseEl?.remove();
    window.clearTimeout(this._renderTimer);
    this.skBubble?.destroy();
    if (this.speechRecognizer) {
      try {
        this.speechRecognizer.onend = null;
        this.speechRecognizer.stop();
      } catch {
        // ignore
      }
      this.speechRecognizer = null;
    }
    this._releaseWakeLock();
    if (this._hudTimer) window.clearTimeout(this._hudTimer);
    if (this._onUserActivity) {
      window.removeEventListener('pointermove', this._onUserActivity);
      window.removeEventListener('keydown', this._onUserActivity);
    }
    if (this._unsubBroadcastHub) {
      this._unsubBroadcastHub();
      this._unsubBroadcastHub = null;
    }
    if (this.broadcastHub) {
      this.mediaBroadcaster.stopPlayback();
    } else {
      this.mediaBroadcaster.destroy();
    }
    if (this._carouselScrollRaf) window.cancelAnimationFrame(this._carouselScrollRaf);
    if (this.subtitleClearTimer) window.clearTimeout(this.subtitleClearTimer);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    if (this._onPerkUnlocked) window.removeEventListener('spacesuite:perk_unlocked', this._onPerkUnlocked);
    if (this._elapsedIv) window.clearInterval(this._elapsedIv);
    if (this._endTimer) window.clearTimeout(this._endTimer);
    if (this.backTimer) window.clearTimeout(this.backTimer);
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    if (this.leaveTimer) window.clearTimeout(this.leaveTimer);
    if (this.endRoomTimer) window.clearTimeout(this.endRoomTimer);
    if (this.kickTimer) window.clearTimeout(this.kickTimer);
    try {
      window.screen?.orientation?.unlock?.();
    } catch (_) {}
    if (this.adminCtrl) this.adminCtrl.destroy();
    this.chatHud.destroy();
    if (!this.handedOffPreview) this._stopPreviewStream();
    if (this._debugIv) window.clearInterval(this._debugIv);
    if (this._debugEl) this._debugEl.remove();
    this.engine.destroy();
    document.body.classList.remove(
      'fit',
      'weak',
      'open',
      'peeking',
      'hud-off',
      'ss-full',
      'bar-off',
      'views-off',
      'chat-open',
      'mood-cosmos',
      'mood-emerald',
      'mood-amber',
      'mood-indigo',
    );
    this.mountEl.innerHTML = '';
  }
}
