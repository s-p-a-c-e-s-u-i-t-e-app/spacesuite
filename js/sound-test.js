// Prueba de sonido (Ajustes): dice en qué paso se corta la voz. Solo lee datos de la llamada.
const Native = window.RTCPeerConnection;
const conns = new Set();
if (Native) {
  window.RTCPeerConnection = class extends Native {
    constructor(...args) {
      super(...args);
      conns.add(this);
    }
  };
}

// Si el celular pausó el sonido de alguien, cualquier toque lo reanuda
const remotes = () => [...document.querySelectorAll('audio[data-remote-audio]')];
document.addEventListener('pointerdown', () => remotes().forEach((a) => a.paused && a.play().catch(() => {})), true);

let box = null;
let timer = null;
let prev = new Map();

async function read() {
  const now = new Map();
  const seen = { mic: false, sent: false, got: false };
  const grew = (key, value) => {
    now.set(key, value);
    return prev.has(key) && value > prev.get(key);
  };
  let n = 0;
  for (const pc of conns) {
    n++;
    if (pc.connectionState === 'closed') { conns.delete(pc); continue; }
    const report = await pc.getStats().catch(() => null);
    report?.forEach((s) => {
      if ((s.kind || s.mediaType) !== 'audio') return;
      const key = `${n}:${s.id}`;
      if (s.type === 'media-source' && grew(key, s.totalAudioEnergy || 0) && s.audioLevel > 0.005) seen.mic = true;
      if (s.type === 'outbound-rtp' && grew(key, s.bytesSent || 0)) seen.sent = true;
      if (s.type === 'inbound-rtp' && grew(key, s.totalAudioEnergy || 0) && s.audioLevel > 0.005) seen.got = true;
    });
  }
  prev = now;
  return seen;
}

function close() {
  window.clearInterval(timer);
  box?.remove();
  box = null;
  prev = new Map();
}

function open() {
  close();
  box = document.createElement('div');
  box.id = 'sound-test';
  box.setAttribute('role', 'status');
  document.body.appendChild(box);
  const hold = {};
  const paint = async () => {
    const seen = await read();
    if (!box) return;
    if (!document.querySelector('#room-root #dock')) return close();
    // Cada "sí" se sostiene unos segundos: entre palabra y palabra hay silencios
    const t = Date.now();
    for (const k of Object.keys(seen)) if (seen[k]) hold[k] = t;
    const ok = (k) => t - (hold[k] || 0) < 4000;
    const audios = remotes();
    const line = (label, yes) => `<p>${label}<b class="${yes ? 'ok' : 'no'}">${yes ? 'Sí' : 'No'}</b></p>`;
    box.innerHTML =
      line('Tu micrófono capta voz', ok('mic')) +
      line('Tu voz se envía', ok('sent')) +
      line('Te llega voz', ok('got')) +
      line('Tu bocina está activa', audios.some((a) => !a.paused && !a.muted)) +
      '<small>Hablen los dos y toma captura. Toca aquí para cerrar.</small>';
  };
  box.addEventListener('click', close);
  paint();
  timer = window.setInterval(paint, 700);
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-act="sound-test"]')) open();
}, true);
