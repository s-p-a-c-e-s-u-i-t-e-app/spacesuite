import { receiveChunk, finishMedia, storeMedia, dropMedia, clearMedia } from './chat-media.js';
import { clearSuiteUser, loadSuiteUser } from './identity.js';
// Carga el motor de video (deja window.SfuEngine listo)
import '../sfu-engine.js';
import { onSocialsChange, socialsToShare } from './socials.js';
// Personas que caben en una sala (el servidor usa el mismo número)
export const ROOM_CAPACITY = 50;

// Videos que un celular baja a la vez; los demás se ven como foto hasta que se acercan
const MAX_LIVE_VIDEOS = 12;
// Personas que se escuchan a la vez (sala de 20 = 19 además de ti)
const MAX_LIVE_AUDIOS = 19;
const SPEAK_LEVEL = 0.02; // volumen mínimo para contar como "hablando"
const SPEAK_HOLD_MS = 1200; // el marco no parpadea en las pausas cortas

export const VIEWER_CAM_CONSTRAINTS = {
  width: { ideal: 960 },
  height: { ideal: 720 },
  frameRate: { ideal: 30, max: 30 },
};

const DEFAULT_ICE_SERVERS = [
  { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
];

function getPersistentClientId() {
  const key = 'spacesuite_client_id';
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    localStorage.setItem(key, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

export class RoomEngine {
  constructor(onChange) {
    onSocialsChange(() => {
      if (this.state?.self) this.sendSocials();
    });
    this.onChange = typeof onChange === 'function' ? onChange : () => {};

    this.state = {
      status: 'idle',
      sfuMode: 'sfu',
      turnReady: false,
      videoQuality: 'adaptable',
      roomCapacity: ROOM_CAPACITY,
      rejectionMessage: '',
      self: null,
      peers: [],
      waiting: [],
      messages: [],
      typingPeers: [],
      meta: null,
      localStream: null,
      broadcastStream: null,
      remoteBroadcastStream: null,
      screenStream: null,
      remoteStreams: {},
      speakingIds: {},
      localAudioLevel: 0,
      weakConnection: false,
      frozenPeers: {},
      mediaNotice: null,
      lastWave: null,
      lastReaction: null,
      lastSubtitle: null,
      facingMode: 'user',
      hostMuteNotice: null,
      wsConnected: false,
    };

    this.roomCode = '';
    this.roomMode = 'broadcast';
    this.peerId = crypto.randomUUID();
    this.clientId = getPersistentClientId();
    this.joinConfig = null;
    this.manualLeave = false;
    this.screenBusy = false;
    this.lastTypingSentAt = 0;

    this.ws = null;
    this.wsHeartbeat = null;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this._pendingEmitterClaim = null;
    this._pendingSfuReplies = new Map();

    this.sfu = null;
    this.lastSpoke = {}; // peerId -> última vez que se le oyó
    this._speakTimer = null;
    this.iceServers = DEFAULT_ICE_SERVERS;
    this._audioEls = new Map();
    this._unlockAudio = null;
    this._remoteScreen = null;

    this._destroyed = false;
    this._typingPruneInterval = window.setInterval(() => this._pruneTyping(), 600);

    // Al esconder la app o cerrarla NO se sale de la sala: solo se avisa "ausente".
    // El cuadro se queda (con tu foto) y si regresas a tiempo todo sigue igual.
    this._onPageHide = () => {
      if (!this.roomCode || this.manualLeave) return;
      this._sendAway(true);
    };
    window.addEventListener('pagehide', this._onPageHide);
    this._onVisible = () => {
      if (this.manualLeave || this._destroyed) return;
      if (document.visibilityState === 'visible') this._returnToApp();
      else this._sendAway(true);
    };
    document.addEventListener('visibilitychange', this._onVisible);
  }

  _sendAway(away) {
    if (this.state.status !== 'connected' || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify({ type: 'peer:state', peerId: this.peerId, clientId: this.clientId, patch: { away } }));
    } catch {
      // ignore
    }
  }

  // Manda un ping y espera respuesta: sirve para saber si la conexión sigue viva de verdad
  _probeWs(ms) {
    return new Promise((resolve) => {
      const ws = this.ws;
      if (!ws || ws.readyState !== WebSocket.OPEN) return resolve(false);
      const t0 = Date.now();
      try {
        ws.send(JSON.stringify({ type: 'ping' }));
      } catch {
        return resolve(false);
      }
      const timer = window.setInterval(() => {
        if (this.ws !== ws) {
          window.clearInterval(timer);
          return resolve(false);
        }
        if ((this._lastWsMsg || 0) >= t0) {
          window.clearInterval(timer);
          return resolve(true);
        }
        if (Date.now() - t0 > ms) {
          window.clearInterval(timer);
          resolve(false);
        }
      }, 120);
    });
  }

  // Al regresar a la app: comprobar conexión, volver a entrar si hace falta y recuperar cámara/micro
  async _returnToApp() {
    const status = this.state.status;
    if (status !== 'connected' && status !== 'waiting') return;
    if (this._returning) return;
    this._returning = true;
    try {
      const alive = await this._probeWs(2500);
      if (this._destroyed || this.manualLeave) return;
      if (!alive && this.joinConfig) {
        // Conexión muerta: se vuelve a entrar ya (también si estabas en espera del anfitrión)
        this._connectWebSocket({
          ...this.joinConfig,
          micOn: this.state.self?.micOn ?? false,
          camOn: this.state.self?.camOn ?? this.joinConfig.camOn,
        });
      } else if (status === 'connected') {
        this._sendAway(false);
      }
      if (status === 'connected') {
        if (this.sfu && typeof this.sfu.retryAll === 'function') this.sfu.retryAll();
        await this._recoverLocalMedia();
        this._sendAway(false);
      }
    } finally {
      this._returning = false;
    }
  }

  // El celular suele apagar la cámara o el micro al esconder la app: se vuelven a pedir si quedaron muertos
  async _recoverLocalMedia() {
    if (this._recovering || this._destroyed || this.manualLeave || !this.state.self) return;
    this._recovering = true;
    try {
      await new Promise((r) => window.setTimeout(r, 700)); // muchas veces vuelven solos
      if (this._destroyed || this.manualLeave) return;
      const self = this.state.self;
      const v = this.state.localStream?.getVideoTracks()[0];
      if (self?.camOn && v && (v.readyState === 'ended' || v.muted)) {
        const media = await this._acquireLocalMedia(true);
        const t = media.stream?.getVideoTracks()[0];
        if (t) this._replaceLocalVideo(t);
      }
      const a = this.state.localStream?.getAudioTracks()[0];
      if (a && (a.readyState === 'ended' || a.muted) && this.isMicUnlocked()) {
        const media = await this._acquireLocalMedia(false, true);
        const t = media.stream?.getAudioTracks()[0];
        if (t) {
          t.enabled = Boolean(this.state.self?.micOn);
          const keep = (this.state.localStream?.getTracks() || []).filter((x) => x.kind !== 'audio');
          this._emit({ localStream: new MediaStream([...keep, t]) });
          this._syncLocalTracks();
        }
      }
    } catch {
      // se reintenta la próxima vez que regreses
    } finally {
      this._recovering = false;
    }
  }

  isMicUnlocked() {
    return (
      this.roomMode === 'normal' ||
      this.roomMode === 'duo' ||
      this.state.meta?.mode === 'normal' ||
      this.state.meta?.mode === 'duo'
    );
  }

  getDiagnostics() {
    const c = this.sfu?.counts ? this.sfu.counts() : null;
    return [
      `sala=${this.roomCode || '-'} | estado=${this.state.status} | ws=${this.state.wsConnected}`,
      `turn=${this.state.turnReady ? 'sí' : 'no'} | peers=${this.state.peers.length}/${this.state.roomCapacity}`,
      `sfu=${this.sfu?.status || 'inactivo'} | en vivo=${c ? `${c.live}/${MAX_LIVE_AUDIOS}` : '0'}`,
      `subida=${this.sfu?.timings ? this.sfu.timings().pubMs : 0}ms | bajada=${this.sfu?.timings ? this.sfu.timings().pullMs : 0}ms`,
    ].join('\n');
  }

  _emit(patch) {
    if (this._destroyed) return;
    if (patch) Object.assign(this.state, patch);
    this.onChange(this.state);
  }

  _pruneTyping() {
    if (this.state.typingPeers.length === 0) return;
    const now = Date.now();
    const next = this.state.typingPeers.filter((tp) => tp.expiresAt > now);
    if (next.length !== this.state.typingPeers.length) {
      this._emit({ typingPeers: next });
    }
  }

  _appendMessageUnique(incoming) {
    if (!incoming || !incoming.id) return;
    const prev = this.state.messages;
    if (prev.some((m) => m.id === incoming.id)) return;
    const dup = !incoming.media && prev.some(
      (m) =>
        m.fromPeerId === incoming.fromPeerId &&
        m.text === incoming.text &&
        (m.toPeerId || null) === (incoming.toPeerId || null) &&
        Math.abs(m.timestamp - incoming.timestamp) < 2500,
    );
    if (dup) return;
    this._emit({ messages: [...prev, incoming] });
  }

  _registerTypingPeer(peerId, name, isTyping, toPeerId) {
    if (!peerId || peerId === this.peerId) return;
    const filtered = this.state.typingPeers.filter((tp) => tp.peerId !== peerId);
    const next = isTyping
      ? [
          ...filtered,
          {
            peerId,
            name,
            toPeerId: toPeerId || null,
            expiresAt: Date.now() + 3200,
          },
        ]
      : filtered;
    this._emit({ typingPeers: next });
  }

  async _loadIceServers() {
    try {
      const res = await fetch('/api/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomCode: this.roomCode, peerId: this.peerId, clientId: this.clientId }),
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.iceServers) && json.iceServers.length > 0) {
        this.iceServers = json.iceServers;
        this._emit({ turnReady: Boolean(json.turn) });
      }
    } catch {
      // se usa STUN público
    }
  }

  _activePublishTracks() {
    const shared = this.state.broadcastStream;
    const local = this.state.localStream;
    const live = (list) => list?.filter((t) => t && t.readyState === 'live') || [];

    const screenVideo = live(shared?.getVideoTracks())[0] || null;
    const camVideo =
      this.state.meta?.emitterPeerId === this.peerId
        ? null
        : live(local?.getVideoTracks()).find((t) => t.enabled) || null;
    const screenAudio = live(shared?.getAudioTracks())[0] || null;
    const micAudio = live(local?.getAudioTracks())[0] || null;

    // Siempre se envían las dos pistas (con relleno negro/silencio si no hay cámara o micro).
    // Así encender o apagar algo solo cambia la pista: no se reconecta y no hay retraso.
    return [
      screenVideo || camVideo || this._placeholderTrack('video'),
      screenAudio || micAudio || this._placeholderTrack('audio'),
    ].filter(Boolean);
  }

  _placeholderTrack(kind) {
    this._ph = this._ph || {};
    const cur = this._ph[kind];
    if (cur && cur.readyState === 'live') return cur;
    let track = null;
    try {
      if (kind === 'video') {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 48;
        const g = c.getContext('2d');
        g.fillStyle = '#000';
        g.fillRect(0, 0, 64, 48);
        track = c.captureStream(1).getVideoTracks()[0] || null;
        window.clearInterval(this._phTimer);
        this._phTimer = window.setInterval(() => {
          try {
            g.fillRect(0, 0, 64, 48);
          } catch {
            // ignore
          }
        }, 1000);
      } else {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          this._phCtx = this._phCtx || new AC();
          track = this._phCtx.createMediaStreamDestination().stream.getAudioTracks()[0] || null;
        }
      }
    } catch {
      track = null;
    }
    this._ph[kind] = track;
    return track;
  }

  _stopPlaceholders() {
    window.clearInterval(this._phTimer);
    this._phTimer = null;
    for (const t of Object.values(this._ph || {})) {
      try {
        t?.stop();
      } catch {
        // ignore
      }
    }
    this._ph = {};
    try {
      this._phCtx?.close();
    } catch {
      // ignore
    }
    this._phCtx = null;
  }

  _sendRpcToRoom(type, payload = {}) {
    const reqId = `${this.peerId}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this._pendingSfuReplies.delete(reqId);
        reject(new Error(`Tiempo agotado en ${type}`));
      }, 10000);
      this._pendingSfuReplies.set(reqId, {
        resolve: (val) => {
          window.clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          window.clearTimeout(timer);
          reject(err);
        },
      });
      this._sendSignal({ type, reqId, ...payload });
    });
  }

  _resolveRpcReply(msg) {
    if (!msg?.reqId || !this._pendingSfuReplies.has(msg.reqId)) return;
    const entry = this._pendingSfuReplies.get(msg.reqId);
    this._pendingSfuReplies.delete(msg.reqId);
    if (msg.ok === false) {
      entry.reject(new Error(msg.error || 'Error en el motor de video'));
    } else {
      entry.resolve(msg);
    }
  }

  _ensureSfuEngine() {
    if (this.sfu || this._destroyed) return this.sfu;
    const EngineApi = typeof window !== 'undefined' ? window.SfuEngine : null;
    if (!EngineApi || typeof EngineApi.create !== 'function') {
      this._emit({ mediaNotice: 'No se encontró el motor de video en la página.' });
      return null;
    }

    const call = async (op, data) => {
      const res = await fetch('/api/calls/sfu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op, roomCode: this.roomCode, peerId: this.peerId, clientId: this.clientId, ...data }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        const text = json.error || 'El video no respondió';
        // Una bajada fallida (p. ej. pista ya cambiada por el otro) la reintenta sola el motor:
        // no se muestra como aviso rojo.
        if (op !== 'pull') this._emit({ mediaNotice: text });
        throw new Error(text);
      }
      return json;
    };
    const transport = {
      join: (d) => call('join', d),
      pull: (d) => call('pull', d),
      answer: (d) => call('answer', d),
    };

    this.sfu = EngineApi.create({
      selfUid: this.peerId,
      maxLive: MAX_LIVE_VIDEOS,
      maxAudio: MAX_LIVE_AUDIOS,
      transport,
      isAway: (uid) => Boolean(this.state.peers.find((p) => p.peerId === uid)?.away),
      getIce: async () => {
        await this._loadIceServers();
        return { iceServers: this.iceServers };
      },
      getTracks: () => this._activePublishTracks(),
      onPublished: (info) => {
        this._sendSignal({
          type: 'peer:state',
          patch: { callsSessionId: info?.sid || null, camTrackName: info?.ticket || null },
        });
      },
      onStream: (uid, stream) => {
        this._attachRemoteStream(uid, stream);
      },
      onStreamEnd: (uid) => {
        this._detachRemoteStream(uid);
      },
      onVideoFrozen: (uid, frozen) => {
        this._emit({ frozenPeers: { ...this.state.frozenPeers, [uid]: frozen } });
      },
      onStatus: (sfuStatus) => {
        this._emit({
          weakConnection: sfuStatus === 'reconnecting' || sfuStatus === 'failed',
        });
      },
      onPeers: () => {
        this._updateWeakFlag();
      },
      onPeerLost: (uid) => {
        this._detachRemoteStream(uid);
      },
    });

    this._syncSfuWithRoomPeers();
    clearInterval(this._speakTimer);
    this._speakTimer = setInterval(() => this._checkSpeakers(), 250);
    return this.sfu;
  }

  _checkSpeakers() {
    const levels = !this._roomQuiet() && this.sfu?.audioLevels ? this.sfu.audioLevels() : {};
    const now = Date.now();
    const speaking = {};
    for (const p of this.state.peers) {
      if (!p.micOn || p.peerId === this.peerId) continue;
      if ((levels[p.peerId] || 0) >= SPEAK_LEVEL) this.lastSpoke[p.peerId] = now;
      if (now - (this.lastSpoke[p.peerId] || 0) < SPEAK_HOLD_MS) speaking[p.peerId] = true;
    }
    // Solo se avisa cuando cambia, para no redibujar la sala sin necesidad
    if (Object.keys(speaking).sort().join() !== Object.keys(this.state.speakingIds).sort().join()) {
      this._emit({ speakingIds: speaking });
    }
  }

  async _startOrRefreshSfuPublish() {
    if (this._destroyed || this.manualLeave || this.state.status !== 'connected') return;
    const engine = this._ensureSfuEngine();
    if (!engine) return;
    const tracks = this._activePublishTracks();
    if (!tracks.length) return;
    try {
      await engine.start();
      const primaryVideo = tracks.find((t) => t.kind === 'video');
      if (primaryVideo && typeof engine.replaceVideo === 'function') {
        await engine.replaceVideo(primaryVideo);
      }
    } catch {
      // el motor reintentará automáticamente si sigue activo
    }
  }

  _attachRemoteStream(uid, stream) {
    if (!uid || !stream || this._destroyed) return;
    const prev = this.state.remoteStreams;
    const next = { ...prev, [uid]: stream };
    const audioTracks = stream.getAudioTracks().filter((t) => t.readyState !== 'ended');
    if (audioTracks.length > 0) {
      const wantedAudio = new Map();
      for (const [k, el] of this._audioEls.entries()) {
        if (!k.startsWith(`${uid}:`) && el.srcObject?.getTracks()[0]) {
          wantedAudio.set(k, el.srcObject.getTracks()[0]);
        }
      }
      audioTracks.forEach((t, idx) => wantedAudio.set(`${uid}:${idx}`, t));
      this._syncAudioElements(wantedAudio);
    }
    const emitterId = this.state.meta?.emitterPeerId || this.state.meta?.broadcast?.emitterPeerId || null;
    const patch = { remoteStreams: next };
    if (emitterId && uid === emitterId && uid !== this.peerId) {
      patch.remoteBroadcastStream = stream;
    }
    this._emit(patch);
  }

  _detachRemoteStream(uid) {
    if (!uid || this._destroyed) return;
    const next = { ...this.state.remoteStreams };
    delete next[uid];
    for (const key of Array.from(this._audioEls.keys())) {
      if (key.startsWith(`${uid}:`)) {
        const el = this._audioEls.get(key);
        if (el) {
          el.srcObject = null;
          el.remove();
        }
        this._audioEls.delete(key);
      }
    }
    const emitterId = this.state.meta?.emitterPeerId || this.state.meta?.broadcast?.emitterPeerId || null;
    const patch = { remoteStreams: next };
    if (emitterId && uid === emitterId) {
      patch.remoteBroadcastStream = null;
    }
    this._emit(patch);
  }

  _syncLocalTracks() {
    if (!this.sfu || this._destroyed) return;
    const tracks = this._activePublishTracks();
    const videoTrack = tracks.find((t) => t.kind === 'video') || null;
    // Si el micrófono o la cámara llegan tarde, se vuelve a enviar todo
    if (this._sentKinds && tracks.some((t) => !this._sentKinds.includes(t.kind))) {
      this._sentKinds = null;
      this.sfu.stop();
      this.sfu = null;
      this._startOrRefreshSfuPublish();
      return;
    }
    if (videoTrack && typeof this.sfu.replaceVideo === 'function') {
      this.sfu.replaceVideo(videoTrack).catch(() => {});
    }
    const audioTrack = tracks.find((t) => t.kind === 'audio') || null;
    if (audioTrack && typeof this.sfu.replaceAudio === 'function') {
      this.sfu.replaceAudio(audioTrack).catch(() => {});
    }
    if (tracks.length > 0 && this.sfu.status === 'idle' && this.state.status === 'connected') {
      this._startOrRefreshSfuPublish();
    }
  }

  _closeAllP2P() {
    if (this.sfu) {
      try {
        this.sfu.stop();
      } catch {
        // ignore
      }
      this.sfu = null;
    }
    clearInterval(this._speakTimer);
    this.lastSpoke = {};
    this.state.speakingIds = {};
    this._sfuKnown = new Set();
    for (const [id, entry] of this._pendingSfuReplies.entries()) {
      entry.reject(new Error('Conexión cerrada'));
      this._pendingSfuReplies.delete(id);
    }
    for (const el of this._audioEls.values()) {
      el.srcObject = null;
      el.remove();
    }
    this._audioEls.clear();
    if (this._unlockAudio) {
      document.removeEventListener('pointerdown', this._unlockAudio, true);
      this._unlockAudio = null;
    }
    this._remoteScreen = null;
    this._emit({ remoteStreams: {}, remoteBroadcastStream: null, weakConnection: false, frozenPeers: {} });
  }

  _syncP2PWithRoomPeers() {
    this._syncSfuWithRoomPeers();
  }

  _syncSfuWithRoomPeers() {
    if (this.state.status !== 'connected' || !this.sfu) return;
    const withVideo = new Set();

    for (const peer of this.state.peers) {
      if (!peer?.peerId || peer.peerId === this.peerId) continue;
      if (peer.callsSessionId && peer.camTrackName) {
        withVideo.add(peer.peerId);
        this.sfu.setPeer({
          uid: peer.peerId,
          sid: peer.callsSessionId,
          ticket: peer.camTrackName,
        });
      }
    }

    // Quien salió, o ya no tiene video vigente, se suelta para no seguir bajando una sesión muerta
    const known = this._sfuKnown || (this._sfuKnown = new Set());
    for (const id of Array.from(known)) {
      if (!withVideo.has(id)) {
        this.sfu.removePeer(id);
        this._detachRemoteStream(id);
        known.delete(id);
      }
    }
    withVideo.forEach((id) => known.add(id));
  }

  _syncAudioElements(wanted) {
    for (const [key, el] of this._audioEls.entries()) {
      if (el.srcObject?.getTracks()[0] !== wanted.get(key)) {
        el.srcObject = null;
        el.remove();
        this._audioEls.delete(key);
      }
    }
    for (const [key, track] of wanted.entries()) {
      if (this._audioEls.has(key)) continue;
      const el = document.createElement('audio');
      el.autoplay = true;
      el.setAttribute('playsinline', '');
      el.dataset.remoteAudio = key;
      el.srcObject = new MediaStream([track]);
      el.muted = this._roomQuiet();
      document.body.appendChild(el);
      this._audioEls.set(key, el);
      el.play().catch(() => this._armAudioUnlock());
    }
  }

  _roomQuiet() {
    return Boolean(this.state.meta?.pause || this.state.meta?.audioOff);
  }

  // Aplica la pausa y el audio apagado: nadie oye, y en pausa tampoco sale tu micro
  _applyRoomQuiet(meta, self) {
    const quiet = Boolean(meta?.pause || meta?.audioOff);
    for (const el of this._audioEls.values()) el.muted = quiet;
    this.state.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = Boolean(self?.micOn && !self?.micHeld && !meta?.pause);
    });
  }

  _armAudioUnlock() {
    if (this._unlockAudio) return;
    this._emit({ mediaNotice: 'Toca la pantalla para activar el sonido.' });
    this._unlockAudio = () => {
      document.removeEventListener('pointerdown', this._unlockAudio, true);
      this._unlockAudio = null;
      for (const el of this._audioEls.values()) el.play().catch(() => {});
    };
    document.addEventListener('pointerdown', this._unlockAudio, true);
  }

  _updateWeakFlag() {
    const c = this.sfu?.counts ? this.sfu.counts() : null;
    const weak =
      this.sfu?.status === 'reconnecting' ||
      this.sfu?.status === 'failed' ||
      Boolean(c && c.lost > 0);
    if (weak !== this.state.weakConnection) this._emit({ weakConnection: weak });
  }

  setVisibleViewerPeerIds(uids) {
    if (this.sfu && typeof this.sfu.setVisible === 'function') {
      // Quien transmite no tiene cámara encendida, pero su pantalla siempre lleva video
      const emitter = this.state.meta?.emitterPeerId;
      const list = Array.isArray(uids) ? uids.filter((u) => u !== emitter) : [];
      if (emitter && emitter !== this.peerId) list.unshift(emitter);
      this.sfu.setVisible(list.slice(0, MAX_LIVE_VIDEOS));
    }
  }

  async _acquireLocalMedia(wantCam, wantMic = false) {
    const isUnlocked = this.isMicUnlocked();
    const allowMic = isUnlocked && wantMic;
    if (!wantCam && !allowMic) {
      return { stream: null, mic: false, cam: false };
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      this._emit({ mediaNotice: 'Cámara o micrófono no disponible en este navegador.' });
      return { stream: null, mic: false, cam: false };
    }
    const videoCfg = wantCam
      ? {
          ...VIEWER_CAM_CONSTRAINTS,
          facingMode: this.state.facingMode || 'user',
        }
      : false;
    const audioCfg = allowMic
      ? {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      : false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioCfg, video: videoCfg });
      stream.getTracks().forEach((t) => {
        t.enabled = true;
      });
      this._emit({ mediaNotice: null });
      return {
        stream,
        mic: Boolean(allowMic && stream.getAudioTracks().length > 0),
        cam: Boolean(wantCam && stream.getVideoTracks().length > 0),
      };
    } catch {
      if (wantCam && allowMic) {
        return this._acquireLocalMedia(wantCam, false);
      }
      this._emit({ mediaNotice: 'Permiso denegado para cámara o micrófono; conectado como espectador.' });
      return { stream: null, mic: false, cam: false };
    }
  }

  _stopSocket() {
    if (this.wsHeartbeat) {
      window.clearInterval(this.wsHeartbeat);
      this.wsHeartbeat = null;
    }
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this._emit({ wsConnected: false });
  }

  // Registra (o quita) este teléfono para los avisos de la sala
  pushSubscribe(sub) {
    return this._sendSignal({ type: 'push:sub', sub });
  }

  _sendSignal(msg) {
    const code = this.roomCode;
    if (!code) return Promise.resolve(null);
    const payload = {
      ...msg,
      peerId: this.peerId,
      clientId: this.clientId,
    };

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
        return Promise.resolve({ ok: true, via: 'ws' });
      } catch {
        // fall through to REST fallback
      }
    }

    // Sin conexión no se manda a otro lado: se avisa y la reconexión automática lo resuelve
    if (msg.type === 'chat:send' || msg.type === 'chat:delete') {
      (this.outbox ||= []).push({ code, msg });
      this.outbox.splice(0, this.outbox.length - 20);
      this._emit({ mediaNotice: 'Sin señal: se envía al reconectar.' });
    }
    return Promise.resolve(null);
  }

  _applyRoomStatePatch(patch) {
    const prevEmitter = this.state.meta?.emitterPeerId || null;
    const wasConnected = this.state.status === 'connected';
    const nextStatePatch = { ...patch };
    const candidateMeta = patch.meta !== undefined ? patch.meta : this.state.meta;
    const nextEmitter = candidateMeta?.emitterPeerId || null;

    if (nextEmitter !== prevEmitter) {
      if (!nextEmitter || nextEmitter === this.peerId) {
        nextStatePatch.remoteBroadcastStream = null;
      } else if (this.state.remoteStreams[nextEmitter]) {
        nextStatePatch.remoteBroadcastStream = this.state.remoteStreams[nextEmitter];
      }
    }

    this._emit(nextStatePatch);

    if (nextEmitter === this.peerId && prevEmitter !== this.peerId) {
      this._disableLocalCamForEmitter();
    }
    if (this.state.status === 'connected') {
      if (!wasConnected || !this.sfu) {
        this._startOrRefreshSfuPublish();
      }
      this._syncP2PWithRoomPeers();
    }
  }

  _dropLocalVideo() {
    const local = this.state.localStream;
    if (!local) return;
    local.getVideoTracks().forEach((t) => t.stop());
    const audio = local.getAudioTracks();
    this._emit({ localStream: audio.length ? new MediaStream(audio) : null });
  }

  _replaceLocalVideo(track) {
    const local = this.state.localStream;
    local?.getVideoTracks().forEach((t) => t.stop());
    const audio = local?.getAudioTracks() || [];
    this._emit({ localStream: new MediaStream([track, ...audio]) });
    this._syncLocalTracks();
  }

  _disableLocalCamForEmitter() {
    this._dropLocalVideo();
    if (this.state.self?.camOn) {
      this._emit({
        self: { ...this.state.self, camOn: false, isEmitter: true, screenSharing: true },
        peers: this.state.peers.map((p) =>
          p.peerId === this.peerId ? { ...p, camOn: false, isEmitter: true, screenSharing: true } : p,
        ),
      });
      this._sendSignal({ type: 'peer:state', patch: { camOn: false } });
    }
    this._syncLocalTracks();
  }

  _handleWsPayload(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'pong') return;
    if (msg.reqId) {
      this._resolveRpcReply(msg);
      return;
    }

    if (msg.type === 'room:rejected') {
      if (msg.reason === 'login') clearSuiteUser();
      this.manualLeave = true;
      this._stopSocket();
      this.roomCode = '';
      this._closeAllP2P();
      this.state.localStream?.getTracks().forEach((t) => t.stop());
      this.state.broadcastStream?.getTracks().forEach((t) => t.stop());
      this.state.screenStream?.getTracks().forEach((t) => t.stop());
      if (msg.reason === 'ended') {
        this._emit({
          localStream: null,
          broadcastStream: null,
          remoteBroadcastStream: null,
          screenStream: null,
          peers: [],
          waiting: [],
          typingPeers: [],
          self: null,
          rejectionMessage: String(msg.message || 'La sala ha finalizado.'),
          status: 'ended',
        });
      } else {
        this._emit({
          localStream: null,
          broadcastStream: null,
          remoteBroadcastStream: null,
          screenStream: null,
          rejectionMessage: String(msg.message || 'No pudiste entrar a la sala.'),
          status: 'rejected',
        });
      }
      return;
    }

    if (msg.type === 'suite:aviso') {
      this._emit({ mediaNotice: String(msg.message || '') });
      return;
    }

    if (msg.type === 'room:waiting') {
      // Si el anfitrión te manda a esperar desde dentro, se corta video y audio
      if (this.state.status === 'connected') {
        this._closeAllP2P();
        this.state.localStream?.getAudioTracks().forEach((t) => (t.enabled = false));
        this.state.broadcastStream?.getTracks().forEach((t) => t.stop());
        this.state.screenStream?.getTracks().forEach((t) => t.stop());
        // Un solo cambio con el estado, para que no parezca que todos se salieron
        this._emit({
          status: 'waiting',
          peers: [],
          typingPeers: [],
          broadcastStream: null,
          remoteBroadcastStream: null,
          screenStream: null,
          self: this.state.self ? { ...this.state.self, micOn: false, isEmitter: false, screenSharing: false } : null,
        });
      }
      this._emit({ status: 'waiting' });
      return;
    }

    if (msg.type === 'room:key') {
      this._emit({ guestKey: { pass: String(msg.pass || ''), expiresAt: Number(msg.expiresAt) || 0 } });
      return;
    }

    if (msg.type === 'room:joined' && msg.self) {
      this.reconnectAttempts = 0;
      const pending = this.outbox || [];
      this.outbox = [];
      // Solo lo de esta misma sala; se espera a que la entrada quede aplicada
      const room = msg.meta?.code;
      setTimeout(() => pending.filter((p) => !room || p.code === room).forEach((p) => this._sendSignal(p.msg)), 300);
      // Si el video sigue conectado y el servidor conservó mi sesión, no se reinicia nada
      const keepVideo = Boolean(
        this.sfu && this.sfu.status === 'live' && msg.self?.callsSessionId && msg.self.callsSessionId === this.sfu.sid &&
          msg.self.camTrackName === this.sfu.ticket
      );
      if (!keepVideo) this._closeAllP2P();
      const incomingPeers = Array.isArray(msg.peers) ? msg.peers : [msg.self];
      if (msg.meta?.mode) this.roomMode = msg.meta.mode;
      this._applyRoomStatePatch({
        self: msg.self,
        peers: incomingPeers,
        waiting: Array.isArray(msg.waiting) ? msg.waiting : [],
        messages: Array.isArray(msg.messages) ? msg.messages : [],
        meta: msg.meta || null,
        roomCapacity: this.roomMode === 'duo' ? 2 : msg.meta?.cap || this.state.roomCapacity,
        status: 'connected',
      });
      // Al reconectar el motor de video se cerró: hay que encenderlo otra vez
      this._applyRoomQuiet(msg.meta, msg.self);
      this._startOrRefreshSfuPublish();
      return;
    }

    if (msg.type === 'room:state') {
      const incomingPeers = Array.isArray(msg.peers) ? msg.peers : this.state.peers;
      const updatedSelf = incomingPeers.find((p) => p.peerId === this.peerId) || this.state.self;
      const incomingIds = new Set(incomingPeers.map((p) => p.peerId));
      const nextTyping = this.state.typingPeers.filter((tp) => incomingIds.has(tp.peerId));
      if (msg.meta?.mode) this.roomMode = msg.meta.mode;
      this._applyRoomQuiet(msg.meta || this.state.meta, updatedSelf);
      this._applyRoomStatePatch({
        peers: incomingPeers,
        self: updatedSelf,
        meta: msg.meta || this.state.meta,
        roomCapacity: this.roomMode === 'duo' ? 2 : msg.meta?.cap || this.state.roomCapacity,
        typingPeers: nextTyping,
      });
      return;
    }

    if (msg.type === 'room:waiting_list') {
      this._emit({ waiting: Array.isArray(msg.waiting) ? msg.waiting : [] });
      return;
    }

    if (msg.type === 'chat:message' && msg.message) {
      if (msg.message.media) finishMedia(msg.message);
      this._appendMessageUnique(msg.message);
      return;
    }

    if (msg.type === 'chat:chunk') {
      receiveChunk(msg);
      return;
    }

    if (msg.type === 'chat:media_error') {
      dropMedia(msg.id);
      this._emit({ mediaNotice: msg.message });
      return;
    }

    if (msg.type === 'chat:update' && msg.message) {
      if (msg.message.deleted) dropMedia(msg.message.id);
      this._emit({ messages: this.state.messages.map((m) => (m.id === msg.message.id ? msg.message : m)) });
      return;
    }

    if (msg.type === 'chat:seen' && Array.isArray(msg.ids)) {
      const ids = new Set(msg.ids);
      this._emit({
        messages: this.state.messages.map((m) =>
          ids.has(m.id) ? { ...m, seenBy: [...new Set([...(m.seenBy || []), msg.peerId])] } : m),
      });
      return;
    }

    // El silencio del anfitrión se aplica callado: sin aviso, sonido ni vibración al invitado
    if (msg.type === 'host:mute') {
      if (this.state.self?.micOn) this.toggleMic();
      return;
    }

    if (msg.type === 'host:askcam') {
      this._emit({ hostCall: { id: Date.now(), text: 'El anfitrión te pide encender la cámara' } });
      return;
    }

    if (msg.type === 'chat:typing') {
      this._registerTypingPeer(
        String(msg.peerId || ''),
        String(msg.name || 'Participante'),
        Boolean(msg.isTyping),
        msg.toPeerId || null,
      );
      return;
    }

    if (msg.type === 'report:done') {
      this._emit({ mediaNotice: String(msg.message || '') });
      return;
    }

    if (msg.type === 'wave:received' && msg.wave) {
      this._emit({ lastWave: msg.wave });
      return;
    }

    if (msg.type === 'reaction:received' && msg.reaction) {
      this._emit({ lastReaction: msg.reaction });
      return;
    }

    if (msg.type === 'subtitle:received' && msg.subtitle) {
      this._emit({ lastSubtitle: msg.subtitle });
      return;
    }

    if (msg.type === 'emitter:granted') {
      if (msg.meta) this._applyRoomStatePatch({ meta: msg.meta });
      if (this._pendingEmitterClaim) {
        const resolve = this._pendingEmitterClaim.resolve;
        window.clearTimeout(this._pendingEmitterClaim.timer);
        this._pendingEmitterClaim = null;
        resolve({ ok: true, meta: msg.meta });
      }
      return;
    }

    if (msg.type === 'emitter:denied') {
      if (this._pendingEmitterClaim) {
        const resolve = this._pendingEmitterClaim.resolve;
        window.clearTimeout(this._pendingEmitterClaim.timer);
        this._pendingEmitterClaim = null;
        resolve({ ok: false, error: msg.message || 'Otro participante está emitiendo.' });
      } else {
        this._emit({ mediaNotice: msg.message || 'Otro participante está emitiendo.' });
      }
      return;
    }

    if (msg.type === 'emitter:assigned') {
      this._emit({
        mediaNotice: `${String(msg.byName || 'El anfitrión')} te cedió el escenario de emisión.`,
      });
    }
  }

  _connectWebSocket(joinPayload) {
    // KI usa estos datos para comprobar que estás dentro de la sala
    window.__ssRoomAuth = () => ({
      'X-Room-Code': this.roomCode || '',
      'X-Peer-Id': this.peerId,
      'X-Client-Id': this.clientId,
    });
    this._stopSocket();
    const code = joinPayload.roomCode;
    this.roomCode = code;

    const proto = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = typeof window !== 'undefined' ? window.location.host : '127.0.0.1:3000';
    const wsUrl = `${proto}//${host}/api/room/${encodeURIComponent(code)}/ws`;

    let opened = false;
    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this._destroyed || this.manualLeave || this.ws !== ws) return;
        opened = true;
        this._lastWsMsg = Date.now();
        this.reconnectAttempts = 0;
        this._emit({ wsConnected: true });

        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode: code,
            mode: joinPayload.mode || this.roomMode || 'broadcast',
            pass: joinPayload.pass,
            peerId: this.peerId,
            clientId: this.clientId,
            name: joinPayload.name,
            micOn: Boolean(joinPayload.micOn),
            camOn: Boolean(joinPayload.camOn),
            wantHost: Boolean(joinPayload.wantHost),
            notifyOpen: joinPayload.notifyOpen !== false,
            authToken: loadSuiteUser()?.token,
            socials: socialsToShare(),
            // Si mi video sigue vivo, se avisa para conservarlo al reentrar
            callsSessionId: this.sfu && this.sfu.status === 'live' ? this.sfu.sid || undefined : undefined,
            camTrackName: this.sfu && this.sfu.status === 'live' ? this.sfu.ticket || undefined : undefined,
          }),
        );

        this.wsHeartbeat = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            // Si el servidor no contesta en 25 s, la conexión está muerta: se cierra y se reconecta sola
            if (Date.now() - (this._lastWsMsg || 0) > 25000) {
              try {
                ws.close();
              } catch {
                // ignore
              }
              return;
            }
            try {
              ws.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // ignore
            }
          }
        }, 8000);
      };

      ws.onmessage = (evt) => {
        if (this._destroyed) return;
        this._lastWsMsg = Date.now();
        try {
          const parsed = JSON.parse(String(evt.data || ''));
          this._handleWsPayload(parsed);
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (this.ws !== ws) return;
        this._stopSocket();
        if (this.manualLeave || this._destroyed) return;
        if (!opened && this.reconnectAttempts >= 2) {
          this._emit({ mediaNotice: 'No se pudo conectar. Sigo intentando…' });
        }
        const attempt = Math.min(5, this.reconnectAttempts + 1);
        this.reconnectAttempts = attempt;
        const delay = Math.min(7000, 500 * 2 ** (attempt - 1));
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.manualLeave && !this._destroyed && this.joinConfig) {
            this._connectWebSocket({
              ...this.joinConfig,
              camOn: this.state.self?.camOn ?? this.joinConfig.camOn,
              micOn: this.state.self?.micOn ?? this.joinConfig.micOn,
            });
          }
        }, delay);
      };

      ws.onerror = () => {
        // onclose handles fallback/reconnect cleanly
      };
    } catch {
      this.reconnectTimer = window.setTimeout(() => this._connectWebSocket(joinPayload), 5000);
    }
  }

  async joinRoom(opts) {
    this.roomMode = opts.mode === 'duo' ? 'duo' : opts.mode === 'normal' ? 'normal' : 'broadcast';
    this.manualLeave = false;
    opts = { ...opts, micOn: false }; // siempre se entra con el micrófono apagado
    this._emit({ rejectionMessage: '', mediaNotice: null, status: 'joining' });

    let media;
    const pre = opts.precheckedStream;
    const hasLiveCam = Boolean(pre && pre.getVideoTracks().some((t) => t.readyState === 'live'));
    const isUnlocked = this.isMicUnlocked();
    if (hasLiveCam && opts.camOn) {
      if (!isUnlocked) {
        pre.getAudioTracks().forEach((t) => t.stop());
      }
      const vTrack = pre.getVideoTracks()[0];
      vTrack.enabled = true;
      const tracks = [vTrack];
      let aTrack = isUnlocked ? pre.getAudioTracks()[0] || null : null;
      opts = { ...opts, micOn: false };
      if (isUnlocked && !aTrack) {
        try {
          const ms = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          aTrack = ms.getAudioTracks()[0] || null;
        } catch {
          aTrack = null;
        }
      }
      if (aTrack) {
        aTrack.enabled = Boolean(opts.micOn);
        tracks.push(aTrack);
      }
      media = { stream: new MediaStream(tracks), mic: Boolean(isUnlocked && opts.micOn), cam: true };
    } else {
      if (pre) pre.getTracks().forEach((t) => t.stop());
      media = await this._acquireLocalMedia(Boolean(opts.camOn), isUnlocked);
      media.stream?.getAudioTracks().forEach((t) => {
        t.enabled = Boolean(opts.micOn);
      });
    }

    if (this._destroyed) {
      media.stream?.getTracks().forEach((t) => t.stop());
      return false;
    }
    this._emit({ roomCapacity: this.roomMode === 'duo' ? 2 : ROOM_CAPACITY });
    this._emit({ localStream: media.stream });

    this.joinConfig = {
      roomCode: opts.roomCode,
      mode: this.roomMode,
      pass: opts.pass,
      name: opts.name,
      micOn: Boolean(isUnlocked && opts.micOn),
      camOn: media.cam,
      wantHost: Boolean(opts.wantHost),
      notifyOpen: opts.notifyOpen !== false,
    };
    this._connectWebSocket(this.joinConfig);
    return true;
  }

  leaveRoom() {
    this.manualLeave = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.state.meta?.emitterPeerId === this.peerId) {
      this._sendSignal({ type: 'emitter:release' });
    }
    this._sendSignal({ type: 'room:leave' });
    this._stopSocket();
    clearMedia();
    this.roomCode = '';
    this._closeAllP2P();
    this._stopPlaceholders();
    if (this.state.localStream) {
      this.state.localStream.getTracks().forEach((t) => t.stop());
    }
    if (this.state.broadcastStream) {
      this.state.broadcastStream.getTracks().forEach((t) => t.stop());
    }
    if (this.state.screenStream) {
      this.state.screenStream.getTracks().forEach((t) => t.stop());
    }
    this._emit({
      localStream: null,
      broadcastStream: null,
      remoteBroadcastStream: null,
      screenStream: null,
      peers: [],
      waiting: [],
      typingPeers: [],
      self: null,
      status: 'ended',
    });
  }

  _sfuAnnouncePatch() {
    if (this.sfu && this.sfu.sid && this.sfu.ticket) {
      return { callsSessionId: this.sfu.sid, camTrackName: this.sfu.ticket };
    }
    return {};
  }

  // Dictado: se suelta el micrófono de la llamada (nadie oye lo dictado) y luego se recupera
  holdMicForDictation() {
    this._dictating = true;
    const local = this.state.localStream;
    if (!local?.getAudioTracks().length) return;
    local.getAudioTracks().forEach((t) => t.stop());
    const video = local.getVideoTracks();
    this._emit({ localStream: video.length ? new MediaStream(video) : null });
    this._syncLocalTracks();
  }

  async releaseMicAfterDictation() {
    this._dictating = false;
    if (!this.state.self?.micOn || this.state.self?.micHeld || !this.isMicUnlocked()) return;
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const track = media.getAudioTracks()[0];
      if (!track) return;
      track.enabled = Boolean(this.state.self?.micOn && !this.state.meta?.pause);
      this._setLocalAudio(track);
      this._syncLocalTracks();
    } catch {
      this._emit({ mediaNotice: 'Toca el botón de micrófono o cámara para volver a encender.' });
    }
  }

  async toggleMic() {
    if (!this.isMicUnlocked()) {
      this._emit({
        mediaNotice: 'Micrófonos bloqueados en Sala de Emisión Pro · Solo se escucha al emisor principal.',
      });
      return;
    }
    const current = this.state.self;
    if (!current) return;
    const nextMic = !current.micOn;
    if (nextMic && current.micHeld) return;

    let aTrack = this.state.localStream?.getAudioTracks().find((t) => t.readyState === 'live' && !t.muted) || null;
    if (nextMic) {
      if (!aTrack) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          const newTrack = micStream.getAudioTracks()[0];
          if (newTrack) {
            newTrack.enabled = true;
            this._setLocalAudio(newTrack);
            aTrack = newTrack;
          }
        } catch {
          this._emit({ mediaNotice: 'No se pudo activar el micrófono.' });
          return;
        }
      } else {
        aTrack.enabled = true;
      }
    } else if (aTrack) {
      aTrack.enabled = false;
    }

    this._syncLocalTracks();

    this._emit({
      self: { ...current, micOn: nextMic },
      peers: this.state.peers.map((p) => (p.peerId === this.peerId ? { ...p, micOn: nextMic } : p)),
    });
    this._sendSignal({ type: 'peer:state', patch: { micOn: nextMic, ...this._sfuAnnouncePatch() } });
  }

  async toggleCam() {
    const current = this.state.self;
    if (!current) return;
    if (this.state.meta?.emitterPeerId === this.peerId) {
      this._emit({
        mediaNotice: 'Tu cámara permanece apagada mientras emites para priorizar el ancho de banda.',
      });
      return;
    }

    const nextCam = !current.camOn;
    if (nextCam) {
      const media = await this._acquireLocalMedia(true);
      const track = media.stream?.getVideoTracks()[0];
      if (!track) return;
      this._replaceLocalVideo(track);
    } else {
      this._dropLocalVideo();
      this._syncLocalTracks();
    }
    const self = this.state.self || current;
    this._emit({
      self: { ...self, camOn: nextCam },
      peers: this.state.peers.map((p) => (p.peerId === this.peerId ? { ...p, camOn: nextCam } : p)),
    });
    this._sendSignal({ type: 'peer:state', patch: { camOn: nextCam, ...this._sfuAnnouncePatch() } });
  }

  claimEmitter(sourceType = 'screen', mediaTitle = null) {
    const currentEmitter = this.state.meta?.emitterPeerId;
    if (currentEmitter && currentEmitter !== this.peerId) {
      return Promise.resolve({
        ok: false,
        error: 'Otro participante ya está emitiendo en la sala.',
      });
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return new Promise((resolve) => {
        if (this._pendingEmitterClaim) {
          window.clearTimeout(this._pendingEmitterClaim.timer);
          this._pendingEmitterClaim.resolve({ ok: false, error: 'Solicitud reemplazada.' });
        }
        const timer = window.setTimeout(() => {
          this._pendingEmitterClaim = null;
          resolve({ ok: true });
        }, 1200);
        this._pendingEmitterClaim = { resolve, timer };
        this.ws.send(
          JSON.stringify({
            type: 'emitter:claim',
            peerId: this.peerId,
            clientId: this.clientId,
            sourceType,
            status: 'preparing',
            mediaTitle,
          }),
        );
      });
    }

    return this._sendSignal({
      type: 'emitter:claim',
      sourceType,
      status: 'preparing',
      mediaTitle,
    }).then((res) => (res && res.ok === false ? { ok: false, error: res.error } : { ok: true }));
  }

  async _waitFirstVideoFrame(stream) {
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    await new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      const tmp = document.createElement('video');
      tmp.muted = true;
      tmp.playsInline = true;
      tmp.srcObject = new MediaStream([track]);
      tmp.onloadeddata = finish;
      tmp.play().catch(() => {});
      window.setTimeout(finish, 900);
    });
  }

  async startScreenBroadcast() {
    if (this.screenBusy) return false;
    this.screenBusy = true;
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        this._emit({ mediaNotice: 'Este navegador o dispositivo no soporta compartir pantalla.' });
        return false;
      }

      let displayStream = null;
      try {
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            width: { ideal: 1280, max: 1920 },
            height: { ideal: 720, max: 1080 },
            frameRate: { ideal: 30, max: 30 },
          },
          audio: true,
        });
      } catch (err) {
        if (err?.name === 'NotAllowedError') {
          return false;
        }
        try {
          displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false,
          });
        } catch {
          displayStream = null;
        }
      }

      if (!displayStream) return false;

      const claim = await this.claimEmitter('screen', 'Pantalla compartida');
      if (!claim.ok) {
        displayStream.getTracks().forEach((t) => t.stop());
        this._emit({ mediaNotice: claim.error || 'El escenario de emisión está ocupado.' });
        return false;
      }

      const vTrack = displayStream.getVideoTracks()[0];
      if (!vTrack) {
        displayStream.getTracks().forEach((t) => t.stop());
        await this.stopBroadcast();
        return false;
      }
      if ('contentHint' in vTrack) vTrack.contentHint = 'motion';
      vTrack.onended = () => {
        this.stopBroadcast().catch(() => {});
      };

      await this._waitFirstVideoFrame(displayStream);
      if (this.state.meta) {
        this.state.meta.emitterPeerId = this.peerId;
      }

      this._emit({
        screenStream: displayStream,
        broadcastStream: displayStream,
      });

      this._disableLocalCamForEmitter();

      this._sendSignal({
        type: 'broadcast:state',
        status: 'live',
        sourceType: 'screen',
        mediaTitle: 'Pantalla compartida',
      });
      return true;
    } finally {
      this.screenBusy = false;
    }
  }

  async startMediaBroadcast(stream, title = 'Multimedia local') {
    if (!stream) return false;
    const claim = await this.claimEmitter('media', title);
    if (!claim.ok) {
      this._emit({ mediaNotice: claim.error || 'El escenario de emisión está ocupado.' });
      return false;
    }

    if (this.state.screenStream && this.state.screenStream !== stream) {
      this.state.screenStream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
    }

    if (this.state.meta) {
      this.state.meta.emitterPeerId = this.peerId;
    }

    this._emit({
      screenStream: null,
      broadcastStream: stream,
    });

    this._disableLocalCamForEmitter();
    this._sendSignal({
      type: 'broadcast:state',
      status: 'live',
      sourceType: 'media',
      mediaTitle: title,
    });
    return true;
  }

  updateBroadcastTitle(title) {
    if (this.state.meta?.emitterPeerId !== this.peerId) return;
    this._sendSignal({
      type: 'broadcast:state',
      status: this.state.meta?.broadcast?.status || 'live',
      sourceType: 'media',
      mediaTitle: title,
    });
  }

  async stopBroadcast() {
    if (this.state.screenStream) {
      this.state.screenStream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
    }
    if (this.state.meta && this.state.meta.emitterPeerId === this.peerId) {
      this.state.meta = {
        ...this.state.meta,
        emitterPeerId: null,
        broadcast: { status: 'idle', sourceType: 'none' },
      };
    }
    this._emit({
      screenStream: null,
      broadcastStream: null,
    });
    this._syncLocalTracks();
    this._sendSignal({ type: 'emitter:release' });
  }

  toggleHand() {
    const current = this.state.self;
    if (!current) return;
    const nextHand = !current.handRaised;
    this._emit({
      self: { ...current, handRaised: nextHand },
      peers: this.state.peers.map((p) => (p.peerId === this.peerId ? { ...p, handRaised: nextHand } : p)),
    });
    this._sendSignal({ type: 'peer:state', patch: { handRaised: nextHand } });
  }

  // Redes que se ven en mi video
  sendSocials() {
    this._sendSignal({ type: 'peer:state', patch: { socials: socialsToShare() } });
  }

  async setStatus(status) {
    if (status && this.state.self?.camOn) await this.toggleCam();
    this._sendSignal({ type: 'peer:state', patch: { status } });
  }

  seenChat(id) {
    this._sendSignal({ type: 'chat:seen', id });
  }

  deleteChat(id) {
    this._sendSignal({ type: 'chat:delete', id });
  }

  reactChat(id, kind) {
    this._sendSignal({ type: 'chat:react', id, kind });
  }

  sendChat(text, toPeerId = null, replyTo = null) {
    const cleanText = String(text || '').trim().slice(0, 500);
    if (!cleanText) return;
    this._sendSignal({ type: 'chat:send', text: cleanText, toPeerId, replyTo });
    this._sendSignal({ type: 'chat:typing', isTyping: false, toPeerId });
  }

  // Manda una foto o video en trozos chicos para no frenar la llamada
  async sendMedia(blob, { kind, dur = 0 }, toPeerId = null, replyTo = null, onProgress) {
    const ws = this.ws;
    const lost = () => new Error('Sin señal. Intenta otra vez.');
    if (!ws || ws.readyState !== WebSocket.OPEN) throw lost();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const size = 48000;
    const total = Math.ceil(bytes.length / size);
    const id = crypto.randomUUID();
    const mime = blob.type.split(';')[0];
    storeMedia(id, blob);
    for (let seq = 0; seq < total; seq++) {
      while (ws.bufferedAmount > 256000 && ws.readyState === WebSocket.OPEN) await new Promise((ok) => setTimeout(ok, 40));
      if (ws !== this.ws || ws.readyState !== WebSocket.OPEN) { dropMedia(id); throw lost(); }
      const part = bytes.subarray(seq * size, (seq + 1) * size);
      let bin = '';
      for (let i = 0; i < part.length; i += 8192) bin += String.fromCharCode(...part.subarray(i, i + 8192));
      const head = seq ? {} : { kind, mime, dur, toPeerId, replyTo };
      ws.send(JSON.stringify({ ...head, type: 'chat:chunk', roomCode: this.roomCode, peerId: this.peerId, clientId: this.clientId, id, seq, total, data: btoa(bin) }));
      onProgress?.((seq + 1) / total);
    }
  }

  // Para grabar en el chat: copia del micrófono y cámara de la llamada, y la sala no oye la grabación
  borrowForRecording() {
    const local = this.state.localStream;
    const mic = local?.getAudioTracks().find((t) => t.readyState === 'live');
    const cam = this.state.self?.camOn ? local?.getVideoTracks().find((t) => t.readyState === 'live' && t.enabled) : null;
    const audio = mic ? mic.clone() : null;
    if (audio) audio.enabled = true;
    return {
      audio,
      video: cam ? cam.clone() : null,
      quiet: () => { if (mic) mic.enabled = false; },
      done: () => { if (mic) mic.enabled = Boolean(this.state.self?.micOn && !this.state.meta?.pause); },
    };
  }

  notifyTyping(isTyping, toPeerId = null) {
    const now = Date.now();
    if (isTyping && now - this.lastTypingSentAt < 1400) return;
    if (isTyping) this.lastTypingSentAt = now;
    this._sendSignal({ type: 'chat:typing', isTyping, toPeerId });
  }

  sendWave(toPeerId = null) {
    this._sendSignal({ type: 'wave:send', toPeerId });
  }

  sendReaction(kind) {
    this._sendSignal({ type: 'reaction:send', kind });
  }

  broadcastSubtitle(text) {
    this._sendSignal({ type: 'subtitle:broadcast', text });
  }

  sendInteractive(action, payload = {}) {
    this._sendSignal({ type: 'room:interactive', action, payload });
  }

  async flipCamera() {
    if (this.state.meta?.emitterPeerId === this.peerId) {
      this._emit({ mediaNotice: 'Cámara desactivada durante emisión.' });
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia) return false;
    const prevFacing = this.state.facingMode === 'environment' ? 'environment' : 'user';
    const nextFacing = prevFacing === 'user' ? 'environment' : 'user';
    let nextCamStream;
    try {
      nextCamStream = await navigator.mediaDevices.getUserMedia({
        video: { ...VIEWER_CAM_CONSTRAINTS, facingMode: { exact: nextFacing } },
        audio: false,
      });
    } catch {
      try {
        nextCamStream = await navigator.mediaDevices.getUserMedia({
          video: { ...VIEWER_CAM_CONSTRAINTS, facingMode: { ideal: nextFacing } },
          audio: false,
        });
      } catch {
        this._emit({ mediaNotice: 'Solo se detectó una cámara activa en este dispositivo.' });
        return false;
      }
    }
    const newTrack = nextCamStream.getVideoTracks()[0];
    if (!newTrack) return false;
    const wantCam = Boolean(this.state.self?.camOn ?? true);
    newTrack.enabled = wantCam;
    this._emit({ facingMode: nextFacing, mediaNotice: null });
    this._replaceLocalVideo(newTrack);
    return true;
  }

  reportPeer(targetPeerId, reason) {
    this._sendSignal({ type: 'peer:report', targetPeerId, reason }).then((sent) => {
      if (!sent) this._emit({ mediaNotice: 'Sin conexión: el reporte no se envió.' });
    });
  }

  hostAction(action, opts = {}) {
    this._sendSignal({
      type: 'host:action',
      action,
      targetPeerId: opts.targetPeerId,
      value: opts.value,
      block: opts.block,
    });
  }

  async retryMedia() {
    if (this.state.meta?.emitterPeerId === this.peerId) return;
    const media = await this._acquireLocalMedia(true);
    if (!media.stream) return;
    this._emit({ facingMode: 'user' });
    this._replaceLocalVideo(media.stream.getVideoTracks()[0]);
    this._emit({
      self: this.state.self ? { ...this.state.self, camOn: media.cam } : null,
    });
    this._sendSignal({ type: 'peer:state', patch: { camOn: media.cam } });
  }

  softRefresh() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      if (this.joinConfig && this.state.status === 'connected') {
        this._connectWebSocket({
          ...this.joinConfig,
          camOn: this.state.self?.camOn ?? this.joinConfig.camOn,
          micOn: this.state.self?.micOn ?? this.joinConfig.micOn,
        });
      }
    } else {
      try {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      } catch {
        // ignore
      }
    }
    if (this.sfu && typeof this.sfu.retryAll === 'function') {
      this.sfu.retryAll();
    }
  }

  onAppForeground() {
    if (this._destroyed || this.manualLeave || this.state.status !== 'connected') return;
    this.softRefresh();
    for (const el of this._audioEls.values()) {
      el.play().catch(() => this._armAudioUnlock());
    }
    this._syncLocalTracks();
    this._reviveLocalMedia();
  }

  _setLocalAudio(track) {
    const local = this.state.localStream;
    local?.getAudioTracks().forEach((t) => t.stop());
    this._emit({ localStream: new MediaStream([...(local?.getVideoTracks() || []), track]) });
  }

  // El celular puede cortar cámara o micrófono al apagar la pantalla
  async _reviveLocalMedia() {
    if (this._reviving) return;
    this._reviving = true;
    const dead = (t) => !t || t.readyState !== 'live' || t.muted;
    try {
      const self = this.state.self;
      const emitting = this.state.meta?.emitterPeerId === this.peerId;
      if (self?.camOn && !emitting && dead(this.state.localStream?.getVideoTracks()[0])) {
        const media = await this._acquireLocalMedia(true);
        const track = media.stream?.getVideoTracks()[0];
        if (track) this._replaceLocalVideo(track);
      }
      if (!this._dictating && this.isMicUnlocked() && this.state.self?.micOn && dead(this.state.localStream?.getAudioTracks()[0])) {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        const track = media.getAudioTracks()[0];
        if (track) {
          this._setLocalAudio(track);
          this._syncLocalTracks();
        }
      }
    } catch {
      this._emit({ mediaNotice: 'Toca el botón de micrófono o cámara para volver a encender.' });
    } finally {
      this._reviving = false;
    }
  }

  clearWave() {
    if (this.state.lastWave) this._emit({ lastWave: null });
  }

  clearReaction() {
    if (this.state.lastReaction) this._emit({ lastReaction: null });
  }

  clearHostMuteNotice() {
    if (this.state.hostMuteNotice) this._emit({ hostMuteNotice: null });
  }

  destroy() {
    this._destroyed = true;
    window.removeEventListener('pagehide', this._onPageHide);
    document.removeEventListener('visibilitychange', this._onVisible);
    window.clearInterval(this._typingPruneInterval);
    this.manualLeave = true;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    if (this._pendingEmitterClaim) {
      window.clearTimeout(this._pendingEmitterClaim.timer);
      this._pendingEmitterClaim = null;
    }
    if (this.roomCode) {
      this._sendSignal({ type: 'room:leave' });
      this.roomCode = '';
    }
    this._stopSocket();
    this._closeAllP2P();
    this._stopPlaceholders();
    if (this.state.localStream) {
      this.state.localStream.getTracks().forEach((t) => t.stop());
    }
    if (this.state.broadcastStream) {
      this.state.broadcastStream.getTracks().forEach((t) => t.stop());
    }
    if (this.state.screenStream) {
      this.state.screenStream.getTracks().forEach((t) => t.stop());
    }
  }
}