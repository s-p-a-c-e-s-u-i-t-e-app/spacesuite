/* ============================================================================
   mesh-engine.js  ·  Video DIRECTO entre teléfonos (salas de hasta 4)
   Misma forma de uso que sfu-engine.js, para que la sala pueda usar uno u otro.
   Cada persona se "anuncia" como { sid: 'direct', ticket: <identificador> } y
   las ofertas viajan por el servidor de la sala (mensaje 'webrtc:signal').
   Si dos teléfonos no logran conectarse, avisa (onDirectFailed) y la sala pasa
   al motor grande.
   ============================================================================ */
(function () {
  const TICK_MS = 2000;
  const RETRY_AFTER_MS = 6000; // sin conectar: se vuelve a ofrecer
  const GIVE_UP_NEW_MS = 16000; // nunca conectó: se rinde
  const GIVE_UP_LOST_MS = 30000; // se cayó y no volvió
  const MAX_BITRATE = [1500000, 1500000, 900000, 600000];

  const newId = () => Math.random().toString(36).slice(2, 10);

  function create(cfg) {
    const me = newId();
    const peers = new Map(); // uid -> entrada
    let status = 'idle';
    let iceServers = [];
    let starting = null;
    let timer = 0;
    let closed = false;
    let videoTrack = null;
    let audioTrack = null;

    const setStatus = (next) => {
      if (closed || status === next) return;
      status = next;
      cfg.onStatus?.(next);
    };

    const offers = (uid) => String(cfg.selfUid) < String(uid);

    const send = (uid, entry, data) =>
      cfg.signal(uid, { k: 'direct', from: me, to: entry.ticket, c: entry.c, ...data });

    function closePc(entry) {
      const pc = entry.pc;
      entry.pc = null;
      entry.ice = [];
      if (!pc) return;
      pc.onicecandidate = pc.ontrack = pc.onconnectionstatechange = null;
      try {
        pc.close();
      } catch {
        // ya estaba cerrada
      }
    }

    function tune() {
      const rate = MAX_BITRATE[Math.min(peers.size, 3)];
      for (const entry of peers.values()) {
        for (const sender of entry.pc?.getSenders() || []) {
          if (sender.track?.kind !== 'video') continue;
          const params = sender.getParameters();
          if (!params.encodings?.length) continue;
          params.encodings[0].maxBitrate = rate;
          sender.setParameters(params).catch(() => {});
        }
      }
    }

    function makePc(uid, entry) {
      closePc(entry);
      const pc = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle' });
      const remote = new MediaStream();
      entry.pc = pc;
      pc.onicecandidate = (e) => {
        if (e.candidate && entry.pc === pc) send(uid, entry, { t: 'ice', cand: e.candidate.toJSON() });
      };
      pc.ontrack = (e) => {
        if (entry.pc !== pc) return;
        remote.addTrack(e.track);
        cfg.onStream?.(uid, new MediaStream(remote.getTracks()));
      };
      pc.onconnectionstatechange = () => {
        if (entry.pc !== pc) return;
        if (pc.connectionState === 'connected') {
          entry.connected = true;
          entry.downMs = 0;
          entry.gaveUp = false;
          tune();
        }
        report();
      };
      const stream = new MediaStream([videoTrack, audioTrack].filter(Boolean));
      for (const track of stream.getTracks()) pc.addTrack(track, stream);
      return pc;
    }

    async function offer(uid, entry, restart) {
      const pc = restart ? entry.pc : makePc(uid, entry);
      if (!pc) return;
      await pc.setLocalDescription(await pc.createOffer(restart ? { iceRestart: true } : undefined));
      if (entry.pc === pc) send(uid, entry, { t: 'offer', sdp: pc.localDescription.sdp });
    }

    // Todo lo de una persona se atiende en fila, en el orden en que llega
    const queue = (entry, job) => {
      entry.chain = entry.chain.then(job).catch(() => {});
    };

    function connect(uid, entry) {
      if (status !== 'live' || !offers(uid)) return;
      entry.c = newId();
      queue(entry, () => offer(uid, entry, false));
    }

    function addEntry(uid, ticket) {
      drop(uid);
      const entry = { ticket, c: null, pc: null, ice: [], chain: Promise.resolve(), connected: false, downMs: 0, retried: false, gaveUp: false };
      peers.set(uid, entry);
      return entry;
    }

    function drop(uid) {
      const entry = peers.get(uid);
      if (!entry) return;
      closePc(entry);
      peers.delete(uid);
    }

    function counts() {
      let live = 0;
      let lost = 0;
      for (const e of peers.values()) {
        if (e.pc?.connectionState === 'connected') live++;
        else if (e.connected) lost++;
      }
      return { people: peers.size, live, waiting: peers.size - live - lost, lost, silent: 0 };
    }

    function report() {
      if (closed || status === 'idle') return;
      cfg.onPeers?.(counts());
    }

    function tick() {
      if (closed || document.hidden || navigator.onLine === false) return;
      for (const [uid, entry] of peers) {
        if (entry.gaveUp || entry.pc?.connectionState === 'connected' || cfg.isAway?.(uid)) {
          entry.downMs = 0;
          continue;
        }
        entry.downMs += TICK_MS;
        if (entry.downMs >= (entry.connected ? GIVE_UP_LOST_MS : GIVE_UP_NEW_MS)) {
          entry.gaveUp = true;
          cfg.onDirectFailed?.(uid);
        } else if (entry.connected) {
          if (entry.downMs % 8000 === 4000) {
            if (offers(uid)) queue(entry, () => offer(uid, entry, true));
            else send(uid, entry, { t: 'restart' });
          }
        } else if (entry.downMs >= RETRY_AFTER_MS && !entry.retried) {
          entry.retried = true;
          connect(uid, entry);
        }
      }
    }

    function onSignal(uid, data) {
      if (closed || status !== 'live' || data.to !== me) return;
      let entry = peers.get(uid);
      if (data.t === 'offer') {
        if (offers(uid)) return;
        if (!entry || entry.ticket !== data.from) entry = addEntry(uid, data.from);
        queue(entry, async () => {
          if (!entry.pc || entry.c !== data.c) {
            entry.c = data.c;
            makePc(uid, entry);
          }
          const pc = entry.pc;
          await pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
          await pc.setLocalDescription(await pc.createAnswer());
          send(uid, entry, { t: 'answer', sdp: pc.localDescription.sdp });
          for (const cand of entry.ice.splice(0)) await pc.addIceCandidate(cand).catch(() => {});
        });
        return;
      }
      if (!entry || entry.ticket !== data.from) return;
      queue(entry, async () => {
        if (entry.c !== data.c) return;
        const pc = entry.pc;
        if (data.t === 'restart') {
          if (offers(uid) && pc) await offer(uid, entry, true);
        } else if (data.t === 'answer') {
          if (pc?.signalingState !== 'have-local-offer') return;
          await pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
          for (const cand of entry.ice.splice(0)) await pc.addIceCandidate(cand).catch(() => {});
        } else if (data.t === 'ice') {
          if (pc?.remoteDescription) await pc.addIceCandidate(data.cand).catch(() => {});
          else entry.ice.push(data.cand);
        }
      });
    }

    async function replace(kind, track) {
      if (kind === 'video') videoTrack = track;
      else audioTrack = track;
      for (const entry of peers.values()) {
        for (const tr of entry.pc?.getTransceivers() || []) {
          if (tr.receiver.track.kind === kind) await tr.sender.replaceTrack(track).catch(() => {});
        }
      }
      if (kind === 'video') tune();
    }

    return {
      kind: 'direct',
      get status() {
        return status;
      },
      get sid() {
        return 'direct';
      },
      get ticket() {
        return me;
      },
      start() {
        if (starting) return starting;
        setStatus('connecting');
        starting = (async () => {
          const ice = await cfg.getIce?.();
          if (closed) return;
          iceServers = ice?.iceServers || [];
          const tracks = cfg.getTracks?.() || [];
          videoTrack = videoTrack || tracks.find((t) => t.kind === 'video') || null;
          audioTrack = audioTrack || tracks.find((t) => t.kind === 'audio') || null;
          setStatus('live');
          timer = window.setInterval(tick, TICK_MS);
          cfg.onPublished?.({ sid: 'direct', ticket: me }, false);
          for (const [uid, entry] of peers) connect(uid, entry);
        })();
        return starting;
      },
      stop() {
        closed = true;
        status = 'closed';
        window.clearInterval(timer);
        for (const uid of Array.from(peers.keys())) drop(uid);
      },
      setPeer({ uid, ticket }) {
        if (closed || peers.get(uid)?.ticket === ticket) return;
        connect(uid, addEntry(uid, ticket));
      },
      removePeer(uid) {
        drop(uid);
        tune();
        report();
      },
      setVisible() {},
      onSignal,
      replaceVideo: (track) => replace('video', track),
      replaceAudio: (track) => replace('audio', track),
      retryAll() {
        for (const [uid, entry] of peers) {
          if (entry.pc?.connectionState === 'connected') continue;
          entry.gaveUp = false;
          entry.downMs = 0;
          if (offers(uid) && entry.connected) queue(entry, () => offer(uid, entry, true));
          else connect(uid, entry);
        }
      },
      timings: () => ({ pubMs: 0, pullMs: 0 }),
      counts,
    };
  }

  window.MeshEngine = { create };
})();
