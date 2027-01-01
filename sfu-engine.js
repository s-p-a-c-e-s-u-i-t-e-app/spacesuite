/* ============================================================================
   sfu-engine.js  ·  Motor de video para salas grandes (SIN diseño)
   Sirve igual para NEXO y para SPACE SUITE. No toca la pantalla: solo maneja
   las conexiones y te AVISA (con "callbacks") qué mostrar en cada cuadro.

   QUÉ ARREGLA
   1) Un solo envío por cámara: tu teléfono sube su video UNA vez al SFU.
   2) Cuadro fijo por ID: cada persona es un uid; si reconecta, su cuadro se
      queda donde está (nunca se duplica ni pisa a otra).
   3) El teléfono no se calienta: solo se bajan hasta "maxLive" personas a la
      vez (las que estás viendo primero) y las conexiones se abren de 2 en 2.
   4) WiFi <-> datos: si el envío o una bajada se cae, se rehace solo, con
      TURN de respaldo (credenciales frescas) y sin contadores rotos.

   USO (resumen)
     const motor = SfuEngine.create({
       selfUid: miId,
       transport: SfuEngine.nexoGrupoTransport(nxrApi, idDeSala),
       getIce: async () => configuracionIce,          // STUN + TURN
       getTracks: () => [pistaDeVideoActual, pistaDeAudio],
       onStream:    (uid, stream) => { ...poner el stream en el cuadro de uid },
       onStreamEnd: (uid) => { ...mostrar foto/logo en el cuadro de uid },
       onPublished: (info, reconecte) => { ...avisar a la sala {uid, sid, ticket} },
       onStatus:    (estado) => { ...'connecting' | 'live' | 'reconnecting' | 'offline' | 'failed' | 'closed' },
       onPeers:     (c) => { ...c.people, c.live, c.waiting, c.lost, c.silent },
       onPeerLost:  (uid) => { ...esa persona no se pudo conectar }
     });
     await motor.start();
     motor.setPeer({ uid, sid, ticket });   // alguien entró (o reconectó)
     motor.removePeer(uid);                 // alguien salió
     motor.setVisible([uids en pantalla]);  // cuáles se ven ahora
     motor.replaceVideo(pista);             // voltear cámara / compartir pantalla
     motor.stop();                          // salir de la sala
============================================================================ */
(function (root) {
  'use strict';

  const DEFAULTS = {
    maxLive: 12,              // personas con video a la vez en este teléfono
    maxAudio: 19,             // personas que se escuchan a la vez (nunca menos que maxLive)
    pullConcurrency: 3,       // conexiones de bajada que se abren a la vez
    maxTries: 6,              // reintentos por persona antes de marcarla "perdida"
    retryBaseMs: 700,         // espera antes del 1er reintento (se duplica cada vez)
    retryMaxMs: 8000,         // espera máxima entre reintentos
    connectTimeoutMs: 7000,   // si no conecta en este tiempo, se reintenta
    disconnectGraceMs: 3500,  // "disconnected" dura más que esto = se rehace
    iceTtlMs: 8 * 60 * 1000,  // cuánto se reusa el STUN/TURN antes de pedirlo otra vez
    iceGatherMs: 3000,        // máximo esperando candidatos ICE (solo cuando se obliga a usar TURN)
    publishReadyMs: 6000,     // espera máxima a que mi subida conecte antes de avisar a la sala
    iceQuickMs: 350,          // espera corta normal: el servidor de video acepta la conexión sin esperar más
    watchdogMs: 4000,         // cada cuánto se revisa que de verdad corran datos
    stallChecks: 3,           // revisiones seguidas sin datos = conexión muerta
    netSettleMs: 1200,        // espera tras un cambio de red antes de revisar
    offlinePollMs: 1500,      // sin internet: cada cuánto se vuelve a mirar
    debug: false
  };

  function create(userCfg) {
    const cfg = Object.assign({}, DEFAULTS, userCfg || {});
    const T = cfg.transport;
    if (!T || typeof T.join !== 'function' || typeof T.pull !== 'function' || typeof T.answer !== 'function') {
      throw new Error('SfuEngine: falta transport con join, pull y answer');
    }
    if (typeof cfg.getIce !== 'function') throw new Error('SfuEngine: falta getIce');
    if (typeof cfg.getTracks !== 'function') throw new Error('SfuEngine: falta getTracks');

    const G = typeof window !== 'undefined' ? window : null;
    const NAV = typeof navigator !== 'undefined' ? navigator : null;
    const DOC = typeof document !== 'undefined' ? document : null;
    const log = (...a) => { if (cfg.debug) { try { console.log('[sfu]', ...a); } catch (_) {} } };
    const emit = (name, ...a) => {
      const f = cfg[name];
      if (typeof f !== 'function') return;
      try { f(...a); } catch (e) { log('error en ' + name, e); }
    };
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    let stopped = false;
    let started = false;
    let status = 'idle';
    function setStatus(s, why) {
      if (s === status) return;
      status = s; log('estado', s, why || '');
      emit('onStatus', s, why);
    }

    /* ---------- STUN / TURN (se reusa unos minutos; se renueva solo) ---------- */
    let iceCache = null, iceAt = 0, icePromise = null;
    const hasTurn = (conf) => (conf.iceServers || []).some((s) =>
      [].concat(s.urls || s.url || []).some((u) => /^turns?:/i.test(String(u))));
    async function iceConfig(forceRelay) {
      if (!iceCache || Date.now() - iceAt > cfg.iceTtlMs) {
        if (!icePromise) {
          icePromise = Promise.resolve().then(() => cfg.getIce())
            .then((c) => { iceCache = c; iceAt = Date.now(); return c; })
            .finally(() => { icePromise = null; });
        }
        try { await icePromise; } catch (e) { if (!iceCache) throw e; }
      }
      const conf = Object.assign({}, iceCache);
      // Último recurso: obligar a pasar por TURN (redes de datos que bloquean UDP directo)
      if (forceRelay && hasTurn(conf)) conf.iceTransportPolicy = 'relay';
      return conf;
    }

    function waitIce(pc, maxMs) {
      return new Promise((resolve) => {
        if (pc.iceGatheringState === 'complete') return resolve();
        let done = false, t = null;
        const on = () => { if (pc.iceGatheringState === 'complete') finish(); };
        const finish = () => {
          if (done) return; done = true; clearTimeout(t);
          pc.removeEventListener('icegatheringstatechange', on); resolve();
        };
        t = setTimeout(finish, maxMs || cfg.iceGatherMs);
        pc.addEventListener('icegatheringstatechange', on);
      });
    }

    // Espera a que la conexión esté realmente lista (o se acabe el tiempo)
    function waitConnected(pc, maxMs) {
      return new Promise((resolve) => {
        if (pc.connectionState === 'connected') return resolve(true);
        let t = null;
        const on = () => {
          if (pc.connectionState === 'connected') finish(true);
          else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') finish(false);
        };
        const finish = (ok) => { clearTimeout(t); pc.removeEventListener('connectionstatechange', on); resolve(ok); };
        t = setTimeout(() => finish(false), maxMs);
        pc.addEventListener('connectionstatechange', on);
      });
    }

    // Tiempos de la última conexión (para el texto de diagnóstico)
    const timings = { pubMs: 0, pullMs: 0 };

    async function bytesOf(pc, type) {
      try {
        const rep = await pc.getStats();
        let sum = 0, found = false;
        rep.forEach((s) => {
          if (s.type !== type) return;
          const n = type === 'outbound-rtp' ? s.bytesSent : s.bytesReceived;
          if (typeof n === 'number') { sum += n; found = true; }
        });
        return found ? sum : null;
      } catch (_) { return null; }
    }

    /* ======================= MI ENVÍO (una sola subida) ======================= */
    let pub = null, pubSid = null, pubTicket = null;
    let pubGen = 0, pubBusy = false, pubTries = 0, pubDiscTimer = null, pubWaiting = false;

    function closePub() {
      clearTimeout(pubDiscTimer);
      const pc = pub; pub = null;
      if (pc) { pc.onconnectionstatechange = null; try { pc.close(); } catch (_) {} }
    }

    async function publishOnce(forceRelay) {
      const gen = ++pubGen;
      const t0 = Date.now();
      closePub();
      const pc = new RTCPeerConnection(await iceConfig(forceRelay));
      if (stopped || gen !== pubGen) { try { pc.close(); } catch (_) {} return null; }
      pub = pc;
      const tracks = (cfg.getTracks() || []).filter((t) => t && t.readyState !== 'ended');
      if (!tracks.length) throw new Error('no hay cámara ni micrófono para enviar');
      const stream = new MediaStream(tracks);
      tracks.forEach((t) => pc.addTrack(t, stream));
      pc.onconnectionstatechange = () => onPubState(pc);
      await pc.setLocalDescription(await pc.createOffer());
      await waitIce(pc, forceRelay ? cfg.iceGatherMs : cfg.iceQuickMs);
      const find = (kind) => pc.getTransceivers().find((x) => x.sender && x.sender.track && x.sender.track.kind === kind);
      const v = find('video'), a = find('audio');
      const j = await T.join({ sdp: pc.localDescription.sdp, mids: { video: v ? v.mid : undefined, audio: a ? a.mid : undefined } });
      if (stopped || gen !== pubGen) { try { pc.close(); } catch (_) {} return null; }
      await pc.setRemoteDescription({ type: 'answer', sdp: j.sdp });
      pubSid = j.sessionId; pubTicket = j.ticket;
      // Se avisa a la sala hasta que mi video ya puede fluir: así nadie baja una sesión vacía
      pubWaiting = true;
      let ready = false;
      try { ready = await waitConnected(pc, cfg.publishReadyMs); } finally { pubWaiting = false; }
      if (stopped || gen !== pubGen) { try { pc.close(); } catch (_) {} return null; }
      if (!ready && pc.connectionState === 'failed') throw new Error('mi video no conectó');
      timings.pubMs = Date.now() - t0;
      return { sid: pubSid, ticket: pubTicket };
    }

    function onPubState(pc) {
      if (pc !== pub || stopped) return;
      const s = pc.connectionState;
      clearTimeout(pubDiscTimer);
      if (s === 'connected') { pubTries = 0; setStatus('live'); return; }
      if (pubWaiting) return;   // todavía conectando por primera vez: lo decide publishOnce
      if (s === 'disconnected') {
        setStatus('reconnecting', 'disconnected');
        pubDiscTimer = setTimeout(() => { if (pc === pub && pc.connectionState !== 'connected') repairPub('disconnected'); }, cfg.disconnectGraceMs);
        return;
      }
      if (s === 'failed') repairPub('failed');
    }

    /* Si el envío se cae (cambio de red, bloqueo del celular…), se vuelve a subir:
       sesión nueva, y onPublished te da el sid/ticket nuevos para avisar a la sala. */
    function repairPub(why) {
      if (stopped || pubBusy) return;
      pubBusy = true;
      setStatus('reconnecting', why);
      (async () => {
        try {
          while (!stopped) {
            if (pubTries > cfg.maxTries + 1) { setStatus('failed', 'sin conexión'); return; }
            if (NAV && NAV.onLine === false) { setStatus('offline'); await sleep(cfg.offlinePollMs); continue; }
            await sleep(Math.min(cfg.retryMaxMs, cfg.retryBaseMs * Math.pow(2, pubTries)));
            if (stopped) return;
            try {
              const r = await publishOnce(pubTries >= 2);
              if (!r) return;
              pubTries = 0; pubStall = 0; lastPubBytes = -1;
              emit('onPublished', r, true);
              tuneSoon();
              return;
            } catch (e) { pubTries++; log('republicar falló', e && e.message); }
          }
        } finally { pubBusy = false; }
      })();
    }

    async function start() {
      if (stopped) throw new Error('SfuEngine: el motor ya se cerró');
      if (started) return { sid: pubSid, ticket: pubTicket };
      started = true;
      setStatus('connecting');
      let lastErr = null;
      for (let i = 0; i < 3 && !stopped; i++) {
        try {
          const r = await publishOnce(i >= 2);
          if (!r) throw new Error('cancelado');
          bindNetwork(); startWatchdog();
          emit('onPublished', r, false);
          tuneSoon();
          return r;
        } catch (e) { lastErr = e; log('publicar falló', e && e.message); closePub(); await sleep(600 * (i + 1)); }
      }
      started = false;
      setStatus('failed', 'no se pudo publicar');
      throw lastErr || new Error('no se pudo publicar');
    }

    /* Calidad según cuánta gente hay: menos peso por persona cuando la sala crece */
    let tuneTimer = null;
    function tuneSoon() { clearTimeout(tuneTimer); tuneTimer = setTimeout(tune, 800); }
    function tune() {
      if (!pub || stopped) return;
      const n = peers.size + 1;
      const kbps = n <= 4 ? 2000 : n <= 6 ? 1500 : n <= 9 ? 900 : n <= 12 ? 280 : n <= 20 ? 200 : 160;
      const down = n <= 6 ? 1 : n <= 9 ? 1.5 : n <= 12 ? 3 : 4;
      pub.getSenders().forEach((s) => {
        if (!s.track || s.track.kind !== 'video') return;
        let pr; try { pr = s.getParameters(); } catch (_) { return; }
        if (!pr.encodings || !pr.encodings.length) pr.encodings = [{}];
        const st = s.track.getSettings ? s.track.getSettings() : {};
        const screen = s.track.contentHint === 'detail' || !!st.displaySurface;
        pr.encodings[0].maxBitrate = (screen ? Math.max(kbps, 800) : kbps) * 1000;
        pr.encodings[0].maxFramerate = screen ? 15 : (n <= 9 ? 30 : 15);
        if (!screen) pr.encodings[0].scaleResolutionDownBy = down;
        try { const r = s.setParameters(pr); if (r && r.catch) r.catch(() => {}); } catch (_) {}
      });
    }

    async function replaceVideo(track) {
      if (!pub || !track) return false;
      const tr = pub.getTransceivers().find((x) => x.receiver && x.receiver.track && x.receiver.track.kind === 'video');
      if (!tr || !tr.sender) return false;
      if (tr.sender.track !== track) {
        try { await tr.sender.replaceTrack(track); } catch (_) { return false; }
      }
      tuneSoon();
      return true;
    }

    async function replaceAudio(track) {
      if (!pub || !track) return false;
      const tr = pub.getTransceivers().find((x) => x.receiver && x.receiver.track && x.receiver.track.kind === 'audio');
      if (!tr || !tr.sender) return false;
      if (tr.sender.track === track) return true;
      try { await tr.sender.replaceTrack(track); } catch (_) { return false; }
      return true;
    }

    /* =========================== PERSONAS (bajadas) =========================== */
    const peers = new Map();   // uid -> persona (una sola entrada por ID = cuadro fijo)
    const queue = [];
    let running = 0;
    let visible = [];

    function mkPeer(info) {
      return { uid: info.uid, sid: info.sid, ticket: info.ticket, pc: null, state: 'idle',
        tries: 0, gen: 0, wanted: false, av: false, old: null, timer: null, dtimer: null,
        stall: 0, stallFails: 0, lastBytes: -1, hasStream: false };
    }
    function counts() {
      let live = 0, waiting = 0, lost = 0, silent = 0;
      peers.forEach((p) => {
        if (!p.wanted) silent++;
        else if (p.state === 'live') live++;
        else if (p.state === 'lost') lost++;
        else waiting++;
      });
      return { people: peers.size + 1, live, waiting, lost, silent };
    }
    function dropPc(p) {
      const pc = p.pc; if (!pc) return;
      p.pc = null; pc.onconnectionstatechange = null; pc.ontrack = null;
      try { pc.close(); } catch (_) {}
    }
    // Conexión anterior que sigue sonando mientras entra la nueva (cambio entre "solo audio" y "con video")
    function dropOld(p) {
      const pc = p.old; if (!pc) return;
      p.old = null;
      try { pc.close(); } catch (_) {}
    }
    function setVideoWanted(p, av) {
      if (p.av === av) return;
      p.av = av;
      if (p.state !== 'live' && p.state !== 'pulling' && p.state !== 'connecting') return;
      clearTimeout(p.timer); clearTimeout(p.dtimer);
      p.gen++;
      if (p.state === 'live' && p.pc) {
        dropOld(p);
        p.old = p.pc; p.pc = null;
        p.old.onconnectionstatechange = null; p.old.ontrack = null;
      } else dropPc(p);
      setFrozen(p, false); p.lastFrames = null;
      p.state = 'idle'; p.tries = 0; p.stall = 0; p.lastBytes = -1;
    }
    async function framesOf(pc) {
      try {
        const rep = await pc.getStats();
        let n = null;
        rep.forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'video') n = (n || 0) + (r.framesDecoded || 0); });
        return n;
      } catch (_) { return null; }
    }
    function setFrozen(p, frozen) {
      if (Boolean(p.frozen) === frozen) return;
      p.frozen = frozen;
      emit('onVideoFrozen', p.uid, frozen);
    }
    function endStream(p) { dropOld(p); p.lastFrames = null; setFrozen(p, false); if (p.hasStream) { p.hasStream = false; emit('onStreamEnd', p.uid); } }
    function resetPeer(p) {
      p.gen++; clearTimeout(p.timer); clearTimeout(p.dtimer);
      dropPc(p); endStream(p);
      p.state = 'idle'; p.tries = 0; p.stall = 0; p.lastBytes = -1;
    }

    function setPeer(info) {
      if (stopped || !info || !info.uid || !info.sid) return;
      if (info.uid === cfg.selfUid) return;
      let p = peers.get(info.uid);
      if (!p) { p = mkPeer(info); peers.set(info.uid, p); plan(); tuneSoon(); return; }
      if (p.sid === info.sid && p.ticket === info.ticket) {
        if (p.state === 'lost') { p.tries = 0; p.state = 'idle'; plan(); }   // volvió a avisar: revive
        return;
      }
      // Misma persona con sesión nueva (reconectó): mismo cuadro, conexión nueva
      p.sid = info.sid; p.ticket = info.ticket; p.stallFails = 0;
      resetPeer(p);
      plan();
    }

    function removePeer(uid) {
      const p = peers.get(uid); if (!p) return;
      p.gen++; clearTimeout(p.timer); clearTimeout(p.dtimer);
      dropPc(p); endStream(p);
      peers.delete(uid);
      plan(); tuneSoon();
    }

    function setVisible(uids) {
      visible = Array.isArray(uids) ? uids.slice(0, 64) : [];
      plan();
    }

    /* Decide qué se baja: se escucha hasta a maxAudio personas; video solo a maxLive.
       El video va primero a quien se ve y luego a quien ya lo tenía (menos cambios). */
    function plan() {
      if (stopped) return;
      const seen = new Set(), order = [], vis = new Set(visible);
      const add = (u) => { if (peers.has(u) && !seen.has(u)) { seen.add(u); order.push(u); } };
      visible.forEach(add);
      peers.forEach((p, u) => { if (p.wanted && p.av) add(u); });
      peers.forEach((p, u) => add(u));
      const video = new Set(order.slice(0, cfg.maxLive));
      const want = new Set(order.slice(0, Math.max(cfg.maxAudio, cfg.maxLive)));
      peers.forEach((p, u) => {                 // 1) soltar lo que sobra (libera el teléfono)
        if (want.has(u)) return;
        p.wanted = false; p.av = false;
        if (p.state !== 'idle' || p.pc || p.old || p.hasStream) resetPeer(p);
      });
      order.forEach((u) => {                    // 2) subir lo que falta (lo visible primero)
        if (!want.has(u)) return;
        const p = peers.get(u);
        p.wanted = true;
        setVideoWanted(p, video.has(u));
        if (p.state === 'idle') enqueue(p, false);
        else if (p.state === 'queued' && vis.has(u)) { const k = queue.indexOf(u); if (k > 0) { queue.splice(k, 1); queue.unshift(u); } }
      });
      emit('onPeers', counts());
    }

    function enqueue(p, front) {
      p.state = 'queued';
      if (front) queue.unshift(p.uid); else queue.push(p.uid);
      pump();
    }
    function pump() {
      while (!stopped && running < cfg.pullConcurrency && queue.length) {
        const uid = queue.shift(), p = peers.get(uid);
        if (!p || p.state !== 'queued' || !p.wanted) continue;
        running++;
        connectPeer(p).catch((e) => log('connectPeer', e)).then(() => { running--; pump(); });
      }
    }

    async function connectPeer(p) {
      const gen = ++p.gen;
      p.t0 = Date.now();
      p.state = 'pulling';
      const alive = () => !stopped && peers.get(p.uid) === p && p.gen === gen && p.wanted;
      let pc = null;
      try {
        dropPc(p);
        pc = new RTCPeerConnection(await iceConfig(p.tries >= 1));
        if (!alive()) { try { pc.close(); } catch (_) {} return; }
        p.pc = pc;
        const stream = new MediaStream();
        pc.ontrack = (ev) => {
          if (p.pc !== pc) return;
          if (!stream.getTracks().includes(ev.track)) stream.addTrack(ev.track);
          // Se avisa por CADA pista que llega (video y audio), para que el audio no se pierda.
          // Si la conexión anterior sigue sonando, se cambia hasta que la nueva esté lista.
          if (p.old) return;
          p.hasStream = true; emit('onStream', p.uid, stream);
        };
        pc.onconnectionstatechange = () => onPeerState(p, pc, gen);
        p.stream = stream;
        const r = await T.pull({ remoteSid: p.sid, ticket: p.ticket, audioOnly: !p.av });
        if (!alive()) { try { pc.close(); } catch (_) {} return; }
        await pc.setRemoteDescription({ type: 'offer', sdp: r.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await waitIce(pc, p.tries >= 1 ? cfg.iceGatherMs : cfg.iceQuickMs);
        if (!alive()) { try { pc.close(); } catch (_) {} return; }
        await T.answer({ sessionId: r.sessionId, sdp: pc.localDescription.sdp });
        if (!alive()) { try { pc.close(); } catch (_) {} return; }
        p.state = 'connecting';
        clearTimeout(p.timer);
        p.timer = setTimeout(() => { if (p.pc === pc && p.gen === gen && p.state !== 'live') failPeer(p, gen); }, cfg.connectTimeoutMs);
        onPeerState(p, pc, gen);
      } catch (e) {
        log('bajada falló', p.uid, e && e.message);
        if (alive()) failPeer(p, gen);
        else if (pc && p.pc !== pc) { try { pc.close(); } catch (_) {} }
      }
    }

    function onPeerState(p, pc, gen) {
      if (stopped || p.pc !== pc || p.gen !== gen) return;
      const s = pc.connectionState;
      clearTimeout(p.dtimer);
      if (s === 'connected') {
        clearTimeout(p.timer);
        p.state = 'live'; p.tries = 0; p.stall = 0;
        if (p.old) {
          if (p.stream && p.stream.getTracks().length) { p.hasStream = true; emit('onStream', p.uid, p.stream); }
          dropOld(p);
        }
        if (p.t0) { timings.pullMs = Date.now() - p.t0; p.t0 = 0; }
        emit('onPeers', counts());
        return;
      }
      if (s === 'disconnected') {
        p.dtimer = setTimeout(() => { if (p.pc === pc && p.gen === gen && pc.connectionState !== 'connected') failPeer(p, gen); }, cfg.disconnectGraceMs + 500);
        return;
      }
      if (s === 'failed') failPeer(p, gen);
    }

    /* Una bajada falló: se cierra, se avisa "sin video" y se reintenta con espera creciente.
       El cuadro de la persona NO se borra; si no hay forma, queda marcada como "perdida". */
    function failPeer(p, gen) {
      if (stopped || p.gen !== gen) return;
      p.gen++;
      clearTimeout(p.timer); clearTimeout(p.dtimer);
      dropPc(p); endStream(p);
      p.tries++;
      if (!p.wanted) { p.state = 'idle'; return; }
      if (p.tries > cfg.maxTries) { markLost(p); return; }
      p.state = 'retry';
      p.timer = setTimeout(() => {
        if (peers.get(p.uid) === p && p.state === 'retry' && p.wanted) enqueue(p, false);
      }, Math.min(cfg.retryMaxMs, cfg.retryBaseMs * Math.pow(2, p.tries - 1)));
      emit('onPeers', counts());
    }
    function markLost(p) {
      p.gen++; clearTimeout(p.timer); clearTimeout(p.dtimer);
      dropPc(p); endStream(p);
      p.state = 'lost';
      emit('onPeerLost', p.uid);
      emit('onPeers', counts());
    }

    /* ========== Vigilante: detecta conexiones "vivas" pero sin datos ========== */
    let wdTimer = null, lastPubBytes = -1, pubStall = 0, wdBusy = false;
    function startWatchdog() { stopWatchdog(); wdTimer = setInterval(watchdog, cfg.watchdogMs); }
    function stopWatchdog() { clearInterval(wdTimer); wdTimer = null; }
    async function watchdog() {
      if (stopped || wdBusy) return;
      if (DOC && DOC.hidden) return;
      wdBusy = true;
      try {
        if (pub && pub.connectionState === 'connected' && !pubBusy) {
          const pc = pub, b = await bytesOf(pc, 'outbound-rtp');
          if (!stopped && pc === pub && b !== null) {
            if (b === lastPubBytes) {
              if (++pubStall >= cfg.stallChecks) { pubStall = 0; lastPubBytes = -1; repairPub('sin datos'); }
            } else { pubStall = 0; lastPubBytes = b; }
          }
        } else { pubStall = 0; lastPubBytes = -1; }
        for (const p of Array.from(peers.values())) {
          if (stopped) return;
          // Solo audio: un micrófono callado puede no mandar datos; ahí basta el estado de la conexión
          if (p.state !== 'live' || !p.pc || !p.av) continue;
          const pc = p.pc, gen = p.gen, b = await bytesOf(pc, 'inbound-rtp');
          if (stopped || p.pc !== pc || p.gen !== gen || b === null) continue;
          // Imagen detenida (la otra persona salió a otra app o bloqueó): se avisa para mostrar su inicial
          const frames = await framesOf(pc);
          if (stopped || p.pc !== pc || p.gen !== gen) continue;
          if (frames !== null) {
            setFrozen(p, frames === p.lastFrames);
            p.lastFrames = frames;
          }
          if (b === p.lastBytes) {
            if (++p.stall >= cfg.stallChecks) {
              p.stall = 0; p.lastBytes = -1;
              // Si una persona se queda sin datos una y otra vez (su celular se durmió),
              // se marca perdida en vez de reconectar sin fin; revive cuando avise de nuevo.
              if (++p.stallFails > 2) markLost(p); else failPeer(p, gen);
            }
          } else { p.stall = 0; p.lastBytes = b; }
        }
      } finally { wdBusy = false; }
    }

    /* ============================ Cambios de red ============================ */
    let bound = false, kickTimer = null;
    const onOnline = () => netKick('online');
    const onOffline = () => { if (!stopped) setStatus('offline'); };
    const onVis = () => { if (DOC && !DOC.hidden) netKick('visible'); };
    const onConn = () => netKick('cambio de red');
    function bindNetwork() {
      if (bound) return; bound = true;
      if (G) { G.addEventListener('online', onOnline); G.addEventListener('offline', onOffline); }
      if (DOC) DOC.addEventListener('visibilitychange', onVis);
      if (NAV && NAV.connection && NAV.connection.addEventListener) NAV.connection.addEventListener('change', onConn);
    }
    function unbindNetwork() {
      if (!bound) return; bound = false;
      if (G) { G.removeEventListener('online', onOnline); G.removeEventListener('offline', onOffline); }
      if (DOC) DOC.removeEventListener('visibilitychange', onVis);
      if (NAV && NAV.connection && NAV.connection.removeEventListener) NAV.connection.removeEventListener('change', onConn);
    }
    /* Tras un cambio de red: si mi envío no está conectado se rehace, y las bajadas
       perdidas o en espera se intentan de nuevo ya (sin esperar el reintento). */
    function netKick(why) {
      clearTimeout(kickTimer);
      kickTimer = setTimeout(() => {
        if (stopped || !started) return;
        if (pub && pub.connectionState === 'connected') { if (status === 'offline' || status === 'reconnecting') setStatus('live', why); }
        else repairPub(why);
        peers.forEach((p) => {
          if (p.state === 'lost') { p.tries = 0; p.stallFails = 0; p.state = 'idle'; }
          else if (p.state === 'retry') { clearTimeout(p.timer); p.state = 'idle'; }
        });
        plan();
      }, cfg.netSettleMs);
    }

    function stop() {
      if (stopped) return;
      stopped = true; started = false;
      clearTimeout(kickTimer); clearTimeout(tuneTimer);
      stopWatchdog(); unbindNetwork();
      peers.forEach((p) => { clearTimeout(p.timer); clearTimeout(p.dtimer); p.gen++; dropPc(p); dropOld(p); });
      peers.clear(); queue.length = 0;
      closePub();
      setStatus('closed');
    }

    /* Volumen (0 a 1) de cada persona que se está bajando, para saber quién habla */
    function audioLevels() {
      const out = {};
      peers.forEach((p, u) => {
        const pc = p.pc && p.state === 'live' ? p.pc : p.old;
        if (!pc) return;
        pc.getReceivers().forEach((r) => {
          if (!r.track || r.track.kind !== 'audio' || !r.getSynchronizationSources) return;
          r.getSynchronizationSources().forEach((s) => { out[u] = Math.max(out[u] || 0, s.audioLevel || 0); });
        });
      });
      return out;
    }

    return {
      audioLevels,
      start, stop, setPeer, removePeer, setVisible, replaceVideo, replaceAudio,
      timings: () => ({ pubMs: timings.pubMs, pullMs: timings.pullMs }),
      retryAll: () => netKick('manual'),
      counts,
      get pc() { return pub; },
      get sid() { return pubSid; },
      get ticket() { return pubTicket; },
      get status() { return status; }
    };
  }

  /* Adaptador para NEXO grupo: usa tal cual tu nxrApi (index.html) y los mismos
     caminos que ya existen en nexo-sfu: /grupo/join, /grupo/pull y /grupo/answer. */
  function nexoGrupoTransport(call, room) {
    async function go(path, body) {
      const r = await call(path, body);
      if (!r || !r.ok) throw new Error('sfu ' + path + ' ' + ((r && (r.error || r.status)) || 'sin respuesta'));
      return r;
    }
    return {
      join: ({ sdp, mids }) => go('/join', { room, sdp, mids }),
      pull: ({ remoteSid, ticket }) => go('/pull', { room, remote: remoteSid, ticket }),
      answer: ({ sessionId, sdp }) => go('/answer', { room, session: sessionId, sdp })
    };
  }

  const api = { version: '1.0', create, nexoGrupoTransport };
  root.SfuEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
