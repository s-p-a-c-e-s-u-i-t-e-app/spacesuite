export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderLinkedTextHtml(text) {
  const raw = String(text ?? '');
  const re = /(https?:\/\/[^\s<>"']+)/gi;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(raw)) !== null) {
    if (m.index > last) out += esc(raw.slice(last, m.index));
    const url = esc(m[0]);
    out += `<a href="${url}" target="_blank" rel="noopener noreferrer" class="chat-link">${url}</a>`;
    last = re.lastIndex;
  }
  if (last < raw.length) out += esc(raw.slice(last));
  return out;
}

const TINTS = [
  ['#2a3f86', '#0e1636'],
  ['#4a3170', '#120c2a'],
  ['#1d4f63', '#08182a'],
  ['#6a4f2e', '#1a1208'],
  ['#2f5a4a', '#0a1c16'],
  ['#5a2f4a', '#1a0a14'],
];

export function getPeerTint(seed) {
  let hash = 0;
  const s = String(seed || '');
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  const [c1, c2] = TINTS[hash % TINTS.length];
  return `radial-gradient(100% 100% at 30% 20%, ${c1}66, ${c2}33)`;
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

import { loadPrefs } from './identity.js';

// Sonidos propios de spaceSUITE: cálidos, graves y de entrada suave (nada de pitidos de juego).
// Cada nota: [frecuencia, cuándo, duración, volumen]
const SOUNDS = {
  // Inicio: acorde que se abre
  intro: [[110, 0, 2.4, 0.16], [220, 0.05, 2.2, 0.1], [329.63, 0.22, 2, 0.08], [415.3, 0.42, 1.8, 0.065], [493.88, 0.66, 1.7, 0.05]],
  // Llegada: dos tonos graves, como timbre de hotel
  join: [[293.66, 0, 1.1, 0.16], [220, 0.19, 1.3, 0.17]],
  leave: [[220, 0, 0.9, 0.12], [164.81, 0.17, 1.1, 0.12]],
  // Alguien pide entrar: dos llamados discretos
  knock: [[220, 0, 0.5, 0.2], [220, 0.26, 0.7, 0.2]],
  msg: [[329.63, 0, 0.45, 0.09]],
};

export function scheduleSound(ctx, kind, volScale = 1) {
  const out = ctx.createBiquadFilter();
  out.type = 'lowpass';
  out.frequency.value = 1800;
  out.connect(ctx.destination);
  // Un eco corto le da espacio de sala
  const echo = ctx.createDelay(1);
  const back = ctx.createGain();
  echo.delayTime.value = 0.17;
  back.gain.value = 0.28;
  out.connect(echo);
  echo.connect(back);
  back.connect(echo);
  back.connect(ctx.destination);
  (SOUNDS[kind] || []).forEach(([freq, delay, dur, vol]) => {
    // Nota base y un armónico suave que se apaga antes
    [[1, 1, dur], [2.01, 0.22, dur * 0.5]].forEach(([mult, level, len]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + delay;
      osc.type = 'sine';
      osc.frequency.value = freq * mult;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(vol * level * volScale, t + (kind === 'intro' ? 0.35 : 0.04));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + len + 0.05);
    });
  });
}

export function playSound(kind) {
  try {
    const prefs = loadPrefs();
    if (!prefs.snd) return;
    const volScale = Math.max(0, Math.min(1, (prefs.volume ?? 80) / 100));
    if (volScale <= 0) return;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    scheduleSound(ctx, kind, volScale);
    setTimeout(() => ctx.close().catch(() => {}), 3600);
  } catch {
    // ignore AudioContext restriction
  }
}

export function iconMic(slashed = false, cls = '') {
  return `<svg viewBox="0 0 24 24" class="ss-svg ${cls}" aria-hidden="true"><path d="M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3Z"/><path d="M6 11.5a6 6 0 0 0 12 0M12 17.5V21"/><path class="sl" d="M4 4l16 16"${slashed ? ' style="stroke-dashoffset:0"' : ''}/></svg>`;
}

export function iconCam(slashed = false) {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><rect x="3" y="7" width="12.5" height="10" rx="3"/><path d="m15.5 11 5-3v8l-5-3"/><path class="sl" d="M4 4l16 16"${slashed ? ' style="stroke-dashoffset:0"' : ''}/></svg>`;
}

export function iconWave() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><circle cx="6.5" cy="12" r="1.7"/><path d="M10.5 8.6a5 5 0 0 1 0 6.8M14.2 6a9 9 0 0 1 0 12M18 3.6a13 13 0 0 1 0 16.8"/></svg>`;
}

export function iconChat() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v6A2.5 2.5 0 0 1 17 15h-5.5L7.5 19v-4H7a2.5 2.5 0 0 1-2.5-2.5Z"/></svg>`;
}

export function iconLeave() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M13.5 4.2A8.5 8.5 0 1 0 13.5 19.8"/><path d="M10 12h10m-3-3 3 3-3 3"/></svg>`;
}

export function iconUsers() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><circle cx="9" cy="9" r="3"/><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="17" cy="10" r="2.3"/><path d="M16.5 14.7c2.2.2 3.6 1.6 4.2 4"/></svg>`;
}

export function iconInvite() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><circle cx="10" cy="9" r="3.2"/><path d="M4 19c.6-3.2 3-5 6-5s5.4 1.8 6 5M18 8v6M15 11h6"/></svg>`;
}

export function iconBell(off = false) {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15Z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>${off ? '<path d="M4 4l16 16"/>' : ''}</svg>`;
}

export function iconShield() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M12 3.5 5 6v5.5c0 4.2 2.8 7.2 7 9 4.2-1.8 7-4.8 7-9V6Z"/><path d="m9.2 12 2 2 3.6-3.8"/></svg>`;
}

export function iconClose() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`;
}

export function iconFlag() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M6 21V4M6 4.8c4-2 8 2 12 0v8.4c-4 2-8-2-12 0"/></svg>`;
}

export function iconSend() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M20 4 4 11l6 2.5L12.5 20Z"/><path d="m10 13.5 5-5"/></svg>`;
}

export function iconWifi() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M5 18v-3M10 18v-6M15 18V9M20 18V5"/></svg>`;
}

export function iconDownload() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M12 4v11m-4-4 4 4 4-4M5 19.5h14"/></svg>`;
}

export function iconBack() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M15 6 9 12l6 6"/></svg>`;
}

export function iconSettings() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.01 1.4 1.09H21a2 2 0 0 1 0 4h-.09c-.63.08-1.14.49-1.51 1Z"/></svg>`;
}

export function iconShareTarget(target) {
  if (target === 'native') {
    return '<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M12 15V3m-4.5 4.5L12 3l4.5 4.5M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
  }
  if (target === 'wa') {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M12 2.5a9.4 9.4 0 0 0-8.1 14.2L2.6 21.5l4.9-1.3A9.4 9.4 0 1 0 12 2.5Z"/><path fill="#0b1440" d="M8.6 7.6c-.3.3-.9 1-.8 2 .2 1.7 1.7 3.9 3.5 5 1.4.9 2.6 1.1 3.4.9.8-.2 1.3-.9 1.4-1.4 0-.2 0-.4-.2-.5l-1.7-.8c-.2-.1-.4 0-.5.1l-.7.8c-1.1-.5-2-1.4-2.4-2.4l.7-.7c.1-.1.2-.3.1-.5l-.8-1.7c-.1-.2-.3-.3-.5-.3-.4 0-.7 0-.8.1Z"/></svg>';
  }
  if (target === 'tg') {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M21.6 3.9 2.9 11.1c-.8.3-.8 1.4 0 1.7l4.7 1.5 1.8 5.6c.2.6 1 .8 1.4.3l2.6-2.5 4.7 3.5c.6.4 1.4.1 1.6-.6l3-15.2c.2-.8-.6-1.5-1.4-1.1Z"/><path fill="none" stroke="#0b1440" stroke-width="1.4" stroke-linecap="round" d="M8 14.4 17.4 8"/></svg>';
  }
  if (target === 'x') {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.3L5.2 21H2l7.2-8.2L1.5 3h6.4l4.4 5.8ZM16.7 19.2h1.7L6.9 4.7H5.1Z"/></svg>';
  }
  if (target === 'gm') {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4.5" width="20" height="15" rx="2.2" fill="#fff"/><path fill="none" stroke="#EA4335" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M3 6.8 12 13.6l9-6.8"/><path stroke="#EA4335" stroke-width="2.4" stroke-linecap="round" d="M3 7v11M21 7v11"/></svg>';
  }
  if (target === 'mail') {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2.2"/><path d="m3.8 7 8.2 6 8.2-6"/></svg>';
  }
  if (target === 'reddit') {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="14.5" rx="8.5" ry="6"/><path d="m12 8.5 1.2-5 4.3 1M8.8 17c2 1.3 4.4 1.3 6.4 0"/><circle cx="19" cy="4.8" r="1.4"/><path d="M8.8 13.4h.01M15.2 13.4h.01" stroke-width="2.4"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#34C759" d="M5 3.5h14A2.5 2.5 0 0 1 21.5 6v9a2.5 2.5 0 0 1-2.5 2.5h-7.2L7 21.2v-3.7H5A2.5 2.5 0 0 1 2.5 15V6A2.5 2.5 0 0 1 5 3.5Z"/><circle cx="8" cy="10.5" r="1.2" fill="#fff"/><circle cx="12" cy="10.5" r="1.2" fill="#fff"/><circle cx="16" cy="10.5" r="1.2" fill="#fff"/></svg>';
}

export function iconCards() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><rect x="6.5" y="4" width="12.5" height="15" rx="2.5"/><path d="M4.5 7.5v10A2.5 2.5 0 0 0 7 20h8.5"/><path d="M12.7 9.2l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8Z"/></svg>`;
}

export function iconPoll() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="3"/><path d="M8 15v-3M12 15V9M16 15v-5"/></svg>`;
}

export function iconTimer() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.4 1.6M9.5 3.5h5M12 3.5v2"/></svg>`;
}

export function iconUserPlus() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><circle cx="10" cy="8.5" r="3.2"/><path d="M4 19c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><path d="M18.5 7v5M16 9.5h5"/></svg>`;
}

// Reacciones: iconos propios, blancos y rellenos (sin emojis)
const REACTION_ART = {
  // Me gusta
  pulse: '<path d="M2.5 10.5h3.6V21H2.5z"/><path d="M7.6 10.6 12 3c1.7 0 2.7 1.3 2.4 3l-.6 3h5.6c1.3 0 2.3 1.2 2 2.5l-1.7 7.6c-.2 1.100-1.1 1.9-2.2 1.9H7.6z"/>',
  // Aplauso
  spark: '<path d="M6.2 13.2 4.6 10.4a1.2 1.2 0 0 1 2.1-1.2l2.2 3.6-.3-6a1.25 1.25 0 0 1 2.5-.1l.5 4.8.5-5.800a1.25 1.25 0 0 1 2.5.2l-.4 5.900 1.5-4.600a1.2 1.2 0 0 1 2.3.700l-1.3 5.2 1.6-1.800a1.2 1.2 0 0 1 1.800 1.600l-3.6 5.4c-1.2 1.900-3 2.900-5 2.700-2.400-.2-3.600-1.900-5.600-5z"/><path d="M11.300 1h1.400v2.800h-1.4zM6.800 2.400l1.200-.700 1.300 2.300-1.200.700zM16 1.7l1.200.7-1.300 2.3-1.200-.7z"/>',
  // Me encanta
  heart: '<path d="M12 21S3 15.400 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.400-9 12-9 12z"/>',
  // Risa: cara con ojos y boca recortados
  orbit: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM6.6 9.800l1.1 1.1 1.2-1.100 1.2 1.100 1.100-1.100-2.300-2.300zm7.100 0 1.100 1.100 1.200-1.100 1.200 1.100 1.100-1.100-2.300-2.300zM6.500 13.500c.600 3 2.8 4.800 5.500 4.800s4.900-1.800 5.500-4.800z"/>',
  // Salud: dos copas
  toast: '<path d="M3 3.500 10.500 5 9.500 10.500c-.3 1.800-1.600 2.800-3 2.800l-.8 5 2.4.500-.3 1.700-6.400-1.200.3-1.700 2.400.500.800-5C3.500 12.500 2.600 11 3 9.200z"/><path d="M21 3.500 13.500 5l1 5.500c.3 1.800 1.6 2.800 3 2.800l.8 5-2.4.500.3 1.700 6.4-1.200-.3-1.700-2.4.500-.8-5c1.400-.600 2.3-2.100 1.9-3.900z"/>',
};

export function iconReaction(kind) {
  const art = REACTION_ART[kind === 'heartbeat' ? 'heart' : kind] || REACTION_ART.pulse;
  return `<svg viewBox="0 0 24 24" class="ss-rx" fill="#fff" stroke="none" aria-hidden="true">${art}</svg>`;
}

export function iconSuperKey(cls = '') {
  return `<svg viewBox="0 0 24 24" class="ss-svg ${cls}" aria-hidden="true"><ellipse cx="12" cy="12" rx="9.2" ry="4.2" transform="rotate(-30 12 12)" stroke-opacity="0.85"/><circle cx="9" cy="9.8" r="3"/><path d="M11.3 12l6.7 6.7M15.8 16.5l1.6 1.6M14 18.3l1.6 1.6"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/></svg>`;
}

export function playSpatialHeartbeatSound() {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([120, 80, 200]);
    } catch (_) {}
  }
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const t0 = ctx.currentTime;
    const thumps = [
      { delay: 0.0, freq: 56, dur: 0.14, vol: 0.42 },
      { delay: 0.15, freq: 44, dur: 0.18, vol: 0.35 },
    ];
    thumps.forEach(({ delay, freq, dur, vol }) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const t = t0 + delay;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * 0.7), t + dur);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(140, t);

      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
    setTimeout(() => ctx.close().catch(() => {}), 900);
  } catch (_) {}
}

export function iconBroadcastPro(isLive = false) {
  return `<svg viewBox="0 0 28 28" class="ss-svg ss-bp-svg ${isLive ? 'is-live' : ''}" aria-hidden="true">
    <circle cx="14" cy="14" r="12.2" class="ss-bp-ring" stroke-opacity="0.34" />
    <path class="ss-bp-w2" d="M5.4 9.2a10 10 0 0 0 0 9.6M22.6 9.2a10 10 0 0 1 0 9.6" />
    <path class="ss-bp-w1" d="M8.1 10.9a6.6 6.6 0 0 0 0 6.2M19.9 10.9a6.6 6.6 0 0 1 0 6.2" />
    <polygon points="11.6,10.2 18.4,14 11.6,17.8" fill="currentColor" stroke="none" />
    <circle cx="23.2" cy="4.8" r="2.2" class="ss-bp-led" stroke="none" />
  </svg>`;
}

export function iconPlay() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><polygon points="7,5 19,12 7,19" fill="currentColor" stroke="none"/></svg>`;
}

export function iconPause() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/></svg>`;
}

export function iconNext() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><polygon points="5,6 15,12 5,18" fill="currentColor" stroke="none"/><path d="M18 6v12"/></svg>`;
}

export function iconPrev() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><polygon points="19,6 9,12 19,18" fill="currentColor" stroke="none"/><path d="M6 6v12"/></svg>`;
}

export function iconLoop() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M17 4l3 3-3 3"/><path d="M4 11V9a2 2 0 0 1 2-2h14"/><path d="M7 20l-3-3 3-3"/><path d="M20 13v2a2 2 0 0 1-2 2H4"/></svg>`;
}

export function iconVolume() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10H4Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/></svg>`;
}

export function iconScreenShare() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><line x1="8" y1="21" x2="16" y2="21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><line x1="12" y1="17" x2="12" y2="21" stroke="currentColor" stroke-width="1.8"/><polygon points="10,8 15,10 10,12" fill="currentColor"/></svg>`;
}

export function iconMediaPlaylist() {
  return `<svg viewBox="0 0 24 24" class="ss-svg" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" stroke-width="1.8" fill="none"/><line x1="7" y1="3" x2="7" y2="21" stroke="currentColor" stroke-width="1.5"/><line x1="17" y1="3" x2="17" y2="21" stroke="currentColor" stroke-width="1.5"/><polygon points="10,9 15,12 10,15" fill="currentColor"/></svg>`;
}

// La S de spaceSUITE: reemplaza la inicial cuando la persona no tiene foto
export const S_MARK = '<svg class="ss-smark" viewBox="0 0 512 512" aria-hidden="true"><path fill="currentColor" d="M240 87 L225 89 L220 91 L214 91 L193 98 L172 110 L154 127 L148 135 L140 151 L140 155 L138 158 L135 171 L134 194 L137 212 L142 227 L149 239 L160 251 L172 260 L190 269 L196 270 L211 276 L216 276 L235 282 L245 283 L257 287 L273 290 L294 300 L302 308 L306 316 L307 330 L305 338 L297 350 L283 359 L268 362 L246 362 L232 359 L223 355 L211 344 L206 335 L202 314 L199 310 L134 310 L130 316 L130 327 L134 349 L141 367 L151 382 L164 395 L172 401 L190 411 L215 419 L247 423 L268 423 L297 419 L317 413 L344 398 L359 384 L368 371 L373 361 L378 344 L380 332 L380 309 L376 288 L372 278 L359 259 L337 242 L323 235 L303 228 L299 228 L256 216 L247 215 L227 208 L216 200 L209 189 L208 175 L210 168 L215 160 L227 151 L246 146 L261 146 L280 151 L293 161 L299 172 L302 189 L305 193 L308 194 L368 194 L373 190 L374 180 L370 156 L363 139 L355 127 L336 109 L319 99 L296 91 L269 87Z"/></svg>';

export function iconChevronDown() {
  return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
}

export function iconExpel() {
  return '<svg viewBox="0 0 24 24" fill="#fff" stroke="none" aria-hidden="true"><circle cx="9.5" cy="8" r="4.2"/><path d="M1.8 21c.5-4.6 3.6-7 7.7-7s7.2 2.4 7.7 7z"/><rect x="15.5" y="9.3" width="7.5" height="2.6" rx="1.3"/></svg>';
}
