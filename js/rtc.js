export const ROOM_CAPACITY = 8;

export const VIEWER_CAM_CONSTRAINTS = {
  width: { ideal: 640 },
  height: { ideal: 480 },
  frameRate: { ideal: 24, max: 30 },
};

export const SCREEN_CONSTRAINTS = {
  width: { ideal: 1280, max: 1280 },
  height: { ideal: 720, max: 720 },
  frameRate: { ideal: 30, max: 30 },
};

const DEFAULT_ICE_SERVERS = [
  { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
];

// Orden fijo de canales en cada conexión: nunca hay que renegociar al encender o apagar algo.
const SLOT_MIC = 0;
const SLOT_CAM = 1;
const SLOT_SCREEN = 2;
const SLOT_SCREEN_AUDIO = 3;
const SLOT_KINDS = ['audio', 'video', 'video', 'audio'];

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
    this.onChange = typeof onChange === 'function' ? onChange : () => {};

    this.state = {
      status: 'idle',
      sfuMode: 'p2p',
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

    // WebSocket + fallback polling
    this.ws = null;
    this.wsHeartbeat = null;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.pollTimer = null;
    this.pollActive = false;
    this.pollInFlight = false;
    this.lastEventId = 0;
    this._pendingEmitterClaim = null;

    // Conexiones directas (una por participante)
    this.p2pConnections = new Map();
    this.iceServers = DEFAULT_ICE_SERVERS;
    this.forceRelay = false;
    this._audioEls = new Map();
    this._unlockAudio = null;
    this._lastPollSignature = '';

    this._destroyed = false;
    this._typingPruneInterval = window.setInterval(() => this._pruneTyping(), 600);

    this._onPageHide = () => {
      const code = this.roomCode;
      if (!code || this.manualLeave) return;
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ type: 'room:leave', peerId: this.peerId, clientId: this.clientId }));
        } catch {
          // ignore
        }
      }
      fetch(`/api/room/${encodeURIComponent(code)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'room:leave', peerId: this.peerId, clientId: this.clientId }),
        keepalive: true,
      }).catch(() => {});
    };
    window.addEventListener('pagehide', this._onPageHide);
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
    const links = Array.from(this.p2pConnections.entries())
      .map(([id, l]) => `${id.slice(0, 6)}:${l.pc.connectionState}`)
      .join(', ');
    return [
      `sala=${this.roomCode || '-'} | estado=${this.state.status} | ws=${this.state.wsConnected}`,
      `turn=${this.state.turnReady ? 'sí' : 'no'} | peers=${this.state.peers.length}/${this.state.roomCapacity}`,
      `enlaces: ${links || 'ninguno'}`,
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
    const dup = prev.some(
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

  // ───────── Conexiones directas entre participantes ─────────

  async _loadIceServers() {
    try {
      const res = await fetch('/api/turn');
      const json = await res.json();
      if (res.ok && Array.isArray(json.iceServers) && json.iceServers.length > 0) {
        this.iceServers = json.iceServers;
        this.forceRelay = Boolean(json.turn);
        this._emit({ turnReady: Boolean(json.turn) });
      }
    } catch {
      // se usa STUN público
    }
  }

  _localTrackForSlot(slot) {
    const local = this.state.localStream;
    const shared = this.state.broadcastStream;
    const live = (list) => list?.find((t) => t.readyState === 'live') || null;
    if (slot === SLOT_MIC) {
      const t = live(local?.getAudioTracks());
      return t && t.enabled ? t : null;
    }
    if (slot === SLOT_CAM) {
      if (this.state.meta?.emitterPeerId === this.peerId) return null;
      const t = live(local?.getVideoTracks());
      return t && t.enabled ? t : null;
    }
    if (slot === SLOT_SCREEN) return live(shared?.getVideoTracks());
    return live(shared?.getAudioTracks());
  }

  async _tuneSender(sender, slot) {
    if (!sender?.track || typeof sender.getParameters !== 'function') return;
    if (slot !== SLOT_CAM && slot !== SLOT_SCREEN) return;
    try {
      const params = sender.getParameters();
      if (!params.encodings?.length) return;
      const others = Math.max(1, this.p2pConnections.size);
      const enc = params.encodings[0];
      if (slot === SLOT_SCREEN) {
        enc.maxBitrate = others <= 2 ? 1_800_000 : others <= 6 ? 1_200_000 : others <= 15 ? 800_000 : 500_000;
        enc.scaleResolutionDownBy = 1;
        enc.maxFramerate = 30;
      } else {
        if (others <= 1) {
          enc.maxBitrate = 900_000;
          enc.scaleResolutionDownBy = 1;
          enc.maxFramerate = 30;
        } else if (others <= 3) {
          enc.maxBitrate = 450_000;
          enc.scaleResolutionDownBy = 1.25;
          enc.maxFramerate = 25;
        } else if (others <= 8) {
          enc.maxBitrate = 220_000;
          enc.scaleResolutionDownBy = 1.5;
          enc.maxFramerate = 20;
        } else if (others <= 16) {
          enc.maxBitrate = 140_000;
          enc.scaleResolutionDownBy = 2;
          enc.maxFramerate = 15;
        } else {
          enc.maxBitrate = 90_000;
          enc.scaleResolutionDownBy = 2.5;
          enc.maxFramerate = 15;
        }
      }
      await sender.setParameters(params);
    } catch {
      // el navegador no permite ajustar el codificador
    }
  }

  async _syncLinkSenders(link) {
    if (!link || link.pc.signalingState === 'closed') return;
    const transceivers = link.pc.getTransceivers();
    for (let slot = 0; slot < transceivers.length && slot < SLOT_KINDS.length; slot += 1) {
      const sender = transceivers[slot].sender;
      const want = this._localTrackForSlot(slot);
      try {
        if (sender.track !== want) await sender.replaceTrack(want);
        await this._tuneSender(sender, slot);
      } catch {
        // la conexión se está cerrando
      }
    }
  }

  _syncLocalTracks() {
    for (const link of this.p2pConnections.values()) this._syncLinkSenders(link);
  }

  _sendRtc(targetPeerId, data) {
    return this._sendSignal({ type: 'webrtc:signal', targetPeerId, data });
  }

  _queueCandidate(link, candidate) {
    link.outCandidates.push(candidate);
    if (link.candidateTimer) return;
    link.candidateTimer = window.setTimeout(() => {
      link.candidateTimer = null;
      const candidates = link.outCandidates.splice(0);
      if (candidates.length) this._sendRtc(link.peerId, { sid: link.sid, candidates });
    }, 350);
  }

  _createLink(remotePeerId, sid, initiator) {
    this._closeLink(remotePeerId);
    const pc = new RTCPeerConnection({
      iceServers: this.iceServers,
      bundlePolicy: 'max-bundle',
      // Con el relevo TURN activo, forzamos pasar siempre por él: entre WiFi y datos
      // (o dos redes distintas) la conexión directa falla o se corta; el relevo es estable.
      iceTransportPolicy: this.forceRelay ? 'relay' : 'all',
    });
    const link = {
      peerId: remotePeerId,
      sid,
      initiator,
      pc,
      tracks: [null, null, null, null],
      outCandidates: [],
      inCandidates: [],
      candidateTimer: null,
      retryTimer: null,
      chain: Promise.resolve(),
      createdAt: Date.now(),
    };
    this.p2pConnections.set(remotePeerId, link);

    pc.onicecandidate = (e) => {
      if (e.candidate) this._queueCandidate(link, e.candidate.toJSON());
    };
    pc.ontrack = (e) => {
      const slot = pc.getTransceivers().indexOf(e.transceiver);
      if (slot < 0) return;
      link.tracks[slot] = e.track;
      e.track.onunmute = () => this._publishRemoteMedia();
      e.track.onended = () => this._publishRemoteMedia();
      this._publishRemoteMedia();
    };
    pc.onconnectionstatechange = () => {
      if (this.p2pConnections.get(remotePeerId) !== link) return;
      const state = pc.connectionState;
      window.clearTimeout(link.retryTimer);
      if (state === 'failed') {
        link.retryTimer = window.setTimeout(() => this._recoverLink(link), 1500);
      } else if (state === 'disconnected') {
        link.retryTimer = window.setTimeout(() => this._recoverLink(link), 6000);
      } else if (state === 'connected') {
        this._syncLinkSenders(link);
      }
      this._updateWeakFlag();
    };

    if (initiator) {
      for (const kind of SLOT_KINDS) pc.addTransceiver(kind, { direction: 'sendrecv' });
      this._syncLinkSenders(link).then(() => this._makeOffer(link));
      link.retryTimer = window.setTimeout(() => this._recoverLink(link), 25000);
    }
    return link;
  }

  async _makeOffer(link, iceRestart = false) {
    if (this.p2pConnections.get(link.peerId) !== link) return;
    try {
      const offer = await link.pc.createOffer({ iceRestart });
      await link.pc.setLocalDescription(offer);
      this._sendRtc(link.peerId, { sid: link.sid, sdp: { type: 'offer', sdp: link.pc.localDescription.sdp } });
    } catch (err) {
      console.warn('No se pudo crear la oferta', err);
    }
  }

  _recoverLink(link) {
    if (this._destroyed || this.p2pConnections.get(link.peerId) !== link) return;
    if (link.pc.connectionState === 'connected') return;
    if (!link.initiator) {
      this._sendRtc(link.peerId, { sid: link.sid, restart: true });
      return;
    }
    this._createLink(link.peerId, crypto.randomUUID(), true);
  }

  _handlePeerSignal(fromPeerId, data) {
    if (!data || !fromPeerId || !this.roomCode) return;
    let link = this.p2pConnections.get(fromPeerId);

    if (data.restart) {
      if (link?.initiator && Date.now() - link.createdAt > 5000) {
        this._createLink(fromPeerId, crypto.randomUUID(), true);
      }
      return;
    }

    if (data.sdp?.type === 'offer' && (!link || link.sid !== data.sid)) {
      if (
        link &&
        link.pc.connectionState === 'connected' &&
        Date.now() - link.createdAt < 4000
      ) {
        return;
      }
      const early = this._earlyCandidates?.get(data.sid) || [];
      link = this._createLink(fromPeerId, data.sid, false);
      link.inCandidates.push(...early);
      this._earlyCandidates?.delete(data.sid);
    }

    if (!link || link.sid !== data.sid) {
      if (Array.isArray(data.candidates)) {
        this._earlyCandidates = this._earlyCandidates || new Map();
        const list = this._earlyCandidates.get(data.sid) || [];
        list.push(...data.candidates);
        this._earlyCandidates.set(data.sid, list);
        if (this._earlyCandidates.size > 40) this._earlyCandidates.clear();
      }
      return;
    }

    const current = link;
    current.chain = current.chain
      .then(async () => {
        const pc = current.pc;
        if (pc.signalingState === 'closed') return;
        if (data.sdp?.type === 'offer') {
          await pc.setRemoteDescription(data.sdp);
          pc.getTransceivers().forEach((t) => {
            t.direction = 'sendrecv';
          });
          await this._syncLinkSenders(current);
          await pc.setLocalDescription(await pc.createAnswer());
          this._sendRtc(fromPeerId, { sid: current.sid, sdp: { type: 'answer', sdp: pc.localDescription.sdp } });
          await this._flushCandidates(current);
        } else if (data.sdp?.type === 'answer') {
          if (pc.signalingState !== 'have-local-offer') return;
          await pc.setRemoteDescription(data.sdp);
          await this._flushCandidates(current);
          await this._syncLinkSenders(current);
        } else if (Array.isArray(data.candidates)) {
          current.inCandidates.push(...data.candidates);
          await this._flushCandidates(current);
        }
      })
      .catch((err) => console.warn('Señal descartada', err));
  }

  async _flushCandidates(link) {
    if (!link.pc.remoteDescription) return;
    for (const c of link.inCandidates.splice(0)) {
      await link.pc.addIceCandidate(c).catch(() => {});
    }
  }

  _closeLink(remotePeerId) {
    const link = this.p2pConnections.get(remotePeerId);
    if (!link) return;
    this.p2pConnections.delete(remotePeerId);
    window.clearTimeout(link.retryTimer);
    window.clearTimeout(link.candidateTimer);
    link.pc.onicecandidate = null;
    link.pc.ontrack = null;
    link.pc.onconnectionstatechange = null;
    try {
      link.pc.close();
    } catch {
      // ya cerrada
    }
  }

  _closeAllP2P() {
    for (const id of Array.from(this.p2pConnections.keys())) this._closeLink(id);
    this._earlyCandidates?.clear();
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
    this._emit({ remoteStreams: {}, remoteBroadcastStream: null, weakConnection: false });
  }

  _syncP2PWithRoomPeers() {
    if (this.state.status !== 'connected') return;
    const ids = new Set(this.state.peers.map((p) => p.peerId));
    ids.delete(this.peerId);
    for (const id of Array.from(this.p2pConnections.keys())) {
      if (!ids.has(id)) this._closeLink(id);
    }
    for (const id of ids) {
      if (!this.p2pConnections.has(id) && this.peerId < id) {
        this._createLink(id, crypto.randomUUID(), true);
      }
    }
    this._syncLocalTracks();
    this._publishRemoteMedia();
  }

  _publishRemoteMedia() {
    if (this._destroyed) return;
    const emitterId = this.state.meta?.emitterPeerId || null;
    const prev = this.state.remoteStreams;
    const next = {};
    let screenTrack = null;
    const wantedAudio = new Map();

    for (const [id, link] of this.p2pConnections.entries()) {
      const cam = link.tracks[SLOT_CAM];
      if (cam && cam.readyState === 'live') {
        const prevStream = prev[id];
        const prevTrack = prevStream?.getVideoTracks?.()[0] || null;
        next[id] = prevTrack === cam && prevStream.active ? prevStream : new MediaStream([cam]);
      }
      if (id === emitterId && link.tracks[SLOT_SCREEN]?.readyState === 'live') {
        screenTrack = link.tracks[SLOT_SCREEN];
      }
      for (const slot of [SLOT_MIC, SLOT_SCREEN_AUDIO]) {
        const t = link.tracks[slot];
        if (t && t.readyState === 'live') wantedAudio.set(`${id}:${slot}`, t);
      }
    }
    this._syncAudioElements(wantedAudio);

    if (!screenTrack) {
      this._remoteScreen = null;
    } else if (this._remoteScreen?.getVideoTracks?.()[0] !== screenTrack) {
      this._remoteScreen = new MediaStream([screenTrack]);
    }

    const prevKeys = Object.keys(prev);
    const nextKeys = Object.keys(next);
    const sameStreams =
      prevKeys.length === nextKeys.length &&
      nextKeys.every((id) => prev[id] === next[id]);
    const screen = this._remoteScreen || null;
    if (!sameStreams || screen !== this.state.remoteBroadcastStream) {
      this._emit({ remoteStreams: next, remoteBroadcastStream: screen });
    }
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
      document.body.appendChild(el);
      this._audioEls.set(key, el);
      el.play().catch(() => this._armAudioUnlock());
    }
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
    const weak = Array.from(this.p2pConnections.values()).some((l) =>
      ['failed', 'disconnected'].includes(l.pc.connectionState),
    );
    if (weak !== this.state.weakConnection) this._emit({ weakConnection: weak });
  }

  /** Se conserva por compatibilidad con la vista: en conexión directa llegan todas las cámaras. */
  setVisibleViewerPeerIds() {}

  async _acquireLocalMedia(wantCam, wantMic = false) {
    const isUnlocked = this.isMicUnlocked();
    const isDuo = this.roomMode === 'duo' || this.state.meta?.mode === 'duo';
    const allowMic = isUnlocked && wantMic;
    if (!wantCam && !allowMic) {
      return { stream: null, mic: false, cam: false };
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      this._emit({ mediaNotice: 'Cámara o micrófono no disponible en este navegador.' });
      return { stream: null, mic: false, cam: false };
    }
    const videoCfg = wantCam
      ? isDuo
        ? {
            width: { ideal: 1280, max: 1280 },
            height: { ideal: 720, max: 720 },
            frameRate: { ideal: 30, max: 30 },
            facingMode: this.state.facingMode || 'user',
          }
        : {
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

  _stopPolling() {
    this.pollActive = false;
    if (this.pollTimer) {
      window.clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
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

    return fetch(`/api/room/${encodeURIComponent(code)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: msg.type === 'room:leave',
    })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok || this._destroyed || !json) return json;
        if (json.type === 'chat:message' && json.message) {
          this._appendMessageUnique(json.message);
        }
        const patch = {};
        if (json.meta) patch.meta = json.meta;
        if (json.self) patch.self = json.self;
        if (Array.isArray(json.peers)) patch.peers = json.peers;
        if (Array.isArray(json.waiting)) patch.waiting = json.waiting;
        if (Object.keys(patch).length > 0) this._applyRoomStatePatch(patch);
        return json;
      })
      .catch(() => null);
  }

  _applyRoomStatePatch(patch) {
    const prevEmitter = this.state.meta?.emitterPeerId || null;
    this._emit(patch);
    const nextEmitter = this.state.meta?.emitterPeerId || null;

    if (nextEmitter === this.peerId && prevEmitter !== this.peerId) {
      this._disableLocalCamForEmitter();
    }
    if (this.state.status === 'connected') {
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

    if (msg.type === 'room:rejected') {
      this.manualLeave = true;
      this._stopSocket();
      this._stopPolling();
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
          rejectionMessage: String(msg.message || 'La suite ha finalizado.'),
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

    if (msg.type === 'room:waiting') {
      this._emit({ status: 'waiting' });
      return;
    }

    if (msg.type === 'room:joined' && msg.self) {
      this.reconnectAttempts = 0;
      this._closeAllP2P();
      const incomingPeers = Array.isArray(msg.peers) ? msg.peers : [msg.self];
      if (msg.meta?.mode) this.roomMode = msg.meta.mode;
      this._applyRoomStatePatch({
        self: msg.self,
        peers: incomingPeers,
        waiting: Array.isArray(msg.waiting) ? msg.waiting : [],
        messages: Array.isArray(msg.messages) ? msg.messages : [],
        meta: msg.meta || null,
        status: 'connected',
      });
      return;
    }

    if (msg.type === 'room:state') {
      const incomingPeers = Array.isArray(msg.peers) ? msg.peers : this.state.peers;
      const updatedSelf = incomingPeers.find((p) => p.peerId === this.peerId) || this.state.self;
      const incomingIds = new Set(incomingPeers.map((p) => p.peerId));
      const nextTyping = this.state.typingPeers.filter((tp) => incomingIds.has(tp.peerId));
      if (msg.meta?.mode) this.roomMode = msg.meta.mode;
      this._applyRoomStatePatch({
        peers: incomingPeers,
        self: updatedSelf,
        meta: msg.meta || this.state.meta,
        typingPeers: nextTyping,
      });
      return;
    }

    if (msg.type === 'room:waiting_list') {
      this._emit({ waiting: Array.isArray(msg.waiting) ? msg.waiting : [] });
      return;
    }

    if (msg.type === 'chat:message' && msg.message) {
      this._appendMessageUnique(msg.message);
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

    if (msg.type === 'webrtc:signal' && msg.fromPeerId) {
      this._handlePeerSignal(msg.fromPeerId, msg.data);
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
    this._stopSocket();
    this._stopPolling();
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
          }),
        );

        this.wsHeartbeat = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // ignore
            }
          }
        }, 15000);
      };

      ws.onmessage = (evt) => {
        if (this._destroyed) return;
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
        if (!opened) {
          this._fallbackJoinViaRest(joinPayload);
          return;
        }
        const attempt = Math.min(5, this.reconnectAttempts + 1);
        this.reconnectAttempts = attempt;
        const delay = Math.min(7000, 500 * 2 ** (attempt - 1));
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.manualLeave && !this._destroyed && this.joinConfig) {
            this._connectWebSocket({
              ...this.joinConfig,
              camOn: this.state.self?.camOn ?? this.joinConfig.camOn,
            });
          }
        }, delay);
      };

      ws.onerror = () => {
        // onclose handles fallback/reconnect cleanly
      };
    } catch {
      this._fallbackJoinViaRest(joinPayload);
    }
  }

  async _fallbackJoinViaRest(joinPayload) {
    try {
      const res = await fetch(`/api/room/${encodeURIComponent(joinPayload.roomCode)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'room:join',
          roomCode: joinPayload.roomCode,
          mode: joinPayload.mode || this.roomMode || 'broadcast',
          pass: joinPayload.pass,
          peerId: this.peerId,
          clientId: this.clientId,
          name: joinPayload.name,
          micOn: Boolean(joinPayload.micOn),
          camOn: Boolean(joinPayload.camOn),
          wantHost: Boolean(joinPayload.wantHost),
        }),
      });
      const msg = await res.json();
      if (typeof msg.lastEventId === 'number') this.lastEventId = msg.lastEventId;
      this._handleWsPayload(msg);
      if (!this.manualLeave && (msg.type === 'room:joined' || msg.type === 'room:waiting')) {
        this.pollActive = true;
        this._scheduleFallbackPoll(joinPayload.roomCode);
      }
    } catch {
      if (!this.manualLeave && !this._destroyed && this.roomCode === joinPayload.roomCode) {
        this.reconnectTimer = window.setTimeout(() => this._fallbackJoinViaRest(joinPayload), 3000);
      }
    }
  }

  _scheduleFallbackPoll(code) {
    if (!this.pollActive || this.manualLeave || this._destroyed) return;
    if (this.pollTimer) window.clearTimeout(this.pollTimer);
    this.pollTimer = window.setTimeout(async () => {
      if (this.pollActive && !this.pollInFlight && !this.manualLeave) {
        this.pollInFlight = true;
        try {
          const res = await fetch(
            `/api/room/${encodeURIComponent(code)}?poll=1&peerId=${encodeURIComponent(this.peerId)}&cid=${encodeURIComponent(this.clientId)}&afterEventId=${this.lastEventId}`,
          );
          if (res.ok) {
            const data = await res.json();
            if (typeof data.lastEventId === 'number' && data.lastEventId > this.lastEventId) {
              this.lastEventId = data.lastEventId;
            }
            if (data.ended || data.rejected) {
              this._handleWsPayload({
                type: 'room:rejected',
                reason: data.ended ? 'ended' : data.rejection?.reason || 'rejected',
                message: data.rejection?.message || 'La sala fue cerrada.',
              });
              return;
            }
            if (Array.isArray(data.events)) {
              for (const ev of data.events) {
                this._handleWsPayload({ type: ev.eventType, ...ev.payload });
              }
            }
            if (data.inRoom === false && this.joinConfig && this.state.status === 'connected') {
              this.pollInFlight = false;
              this._stopPolling();
              this._fallbackJoinViaRest({ ...this.joinConfig, camOn: this.state.self?.camOn ?? false, micOn: this.state.self?.micOn ?? false });
              return;
            }
            const signature = data.inRoom ? JSON.stringify([data.status, data.self, data.meta, data.waiting, data.peers]) : '';
            if (data.inRoom && Array.isArray(data.messages)) {
              for (const m of data.messages) this._appendMessageUnique(m);
            }
            if (data.inRoom && signature !== this._lastPollSignature) {
              this._lastPollSignature = signature;
              this._applyRoomStatePatch({
                status: data.status || 'connected',
                self: data.self || this.state.self,
                meta: data.meta || this.state.meta,
                waiting: Array.isArray(data.waiting) ? data.waiting : [],
                peers: Array.isArray(data.peers) ? data.peers : this.state.peers,
              });
            }
          }
        } catch {
          // ignore
        } finally {
          this.pollInFlight = false;
        }
      }
      this._scheduleFallbackPoll(code);
    }, this._pollDelay());
  }

  _pollDelay() {
    const links = Array.from(this.p2pConnections.values());
    const negotiating = links.some((l) => l.pc.connectionState !== 'connected');
    if (document.visibilityState !== 'visible') return 4000;
    return negotiating ? 800 : 2000;
  }

  async joinRoom(opts) {
    this.roomMode = opts.mode === 'duo' ? 'duo' : opts.mode === 'normal' ? 'normal' : 'broadcast';
    this.manualLeave = false;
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
      if (isUnlocked && opts.micOn && pre.getAudioTracks().length > 0) {
        tracks.push(pre.getAudioTracks()[0]);
      }
      media = { stream: new MediaStream(tracks), mic: Boolean(isUnlocked && opts.micOn), cam: true };
    } else {
      if (pre) pre.getTracks().forEach((t) => t.stop());
      media = await this._acquireLocalMedia(Boolean(opts.camOn), Boolean(opts.micOn));
    }

    await this._loadIceServers();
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
    this._stopPolling();
    this.roomCode = '';
    this._closeAllP2P();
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

    let aTrack = this.state.localStream?.getAudioTracks().find((t) => t.readyState === 'live') || null;
    if (nextMic) {
      if (!aTrack) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          const newTrack = micStream.getAudioTracks()[0];
          if (newTrack) {
            newTrack.enabled = true;
            this.state.localStream = new MediaStream([...(this.state.localStream?.getTracks() || []), newTrack]);
            aTrack = newTrack;
          }
        } catch {
          this._emit({ mediaNotice: 'No se pudo activar el micrófono.' });
          return;
        }
      } else {
        aTrack.enabled = true;
      }
    } else {
      if (aTrack) {
        aTrack.enabled = false;
      }
    }

    this._syncLocalTracks();

    this._emit({
      self: { ...current, micOn: nextMic },
      peers: this.state.peers.map((p) => (p.peerId === this.peerId ? { ...p, micOn: nextMic } : p)),
    });
    this._sendSignal({ type: 'peer:state', patch: { micOn: nextMic } });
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
    this._sendSignal({ type: 'peer:state', patch: { camOn: nextCam } });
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

  sendChat(text, toPeerId = null) {
    const cleanText = String(text || '').trim().slice(0, 500);
    if (!cleanText) return;
    this._sendSignal({ type: 'chat:send', text: cleanText, toPeerId });
    this._sendSignal({ type: 'chat:typing', isTyping: false, toPeerId });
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
        });
      }
    } else {
      try {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      } catch {
        // ignore
      }
    }
    for (const link of Array.from(this.p2pConnections.values())) {
      if (link.pc.connectionState === 'failed') this._recoverLink(link);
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
    this._stopPolling();
    this._closeAllP2P();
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
