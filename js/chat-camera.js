// Cámara del chat: foto, video y Cápsula, con filtros que quedan grabados en el archivo
const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const X = icon('<path d="M6 6l12 12M18 6L6 18"/>');
const FLIP = icon('<path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"/>');
const MAX_BYTES = 16 * 1024 * 1024;
const LIMIT = { video: 60, note: 30 };

export const FILTERS = [
  ['natural', 'Natural'], ['seda', 'Seda'], ['cine', 'Cine'], ['oro', 'Hora dorada'],
  ['estudio', 'Estudio'], ['cobalto', 'Cobalto'], ['aurora', 'Aurora'], ['tinta', 'Tinta'],
];

const small = document.createElement('canvas');

function wash(ctx, w, h, mode, fill, alpha = 1) {
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

function linear(ctx, w, h, stops) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function radial(ctx, x, y, r, inner, outer) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  return g;
}

// Se usan mezclas de color (no ctx.filter) porque así funciona igual en iPhone y Android
function applyFilter(ctx, id) {
  const { width: w, height: h } = ctx.canvas;
  const edge = Math.hypot(w, h) / 2;
  const vignette = (a) => wash(ctx, w, h, 'multiply', radial(ctx, w / 2, h / 2, edge, '#fff', `rgb(${a},${a},${a})`));
  if (id === 'seda') {
    small.width = Math.max(1, w >> 3);
    small.height = Math.max(1, h >> 3);
    small.getContext('2d').drawImage(ctx.canvas, 0, 0, small.width, small.height);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.28;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    wash(ctx, w, h, 'soft-light', '#ffc9b0', 0.45);
  } else if (id === 'cine') {
    wash(ctx, w, h, 'soft-light', linear(ctx, w, h, ['#006d8f', '#777', '#ff8a2a']), 0.85);
    vignette(120);
  } else if (id === 'oro') {
    wash(ctx, w, h, 'soft-light', '#ffa53d', 0.75);
    wash(ctx, w, h, 'screen', radial(ctx, w, 0, edge * 1.5, 'rgba(255,170,80,.55)', 'rgba(0,0,0,0)'));
  } else if (id === 'estudio') {
    wash(ctx, w, h, 'soft-light', radial(ctx, w / 2, h * 0.4, edge, '#fff', '#222'), 0.8);
    vignette(70);
  } else if (id === 'cobalto') {
    wash(ctx, w, h, 'saturation', '#808080');
    wash(ctx, w, h, 'multiply', '#7f9cff');
    wash(ctx, w, h, 'screen', '#06113a');
  } else if (id === 'aurora') {
    wash(ctx, w, h, 'soft-light', linear(ctx, w, h, ['#7b3ff2', '#2563eb', '#00d589']), 0.9);
    wash(ctx, w, h, 'screen', linear(ctx, w, h, ['rgba(90,40,190,.28)', 'rgba(0,0,0,0)']));
  } else if (id === 'tinta') {
    wash(ctx, w, h, 'saturation', '#808080');
    ctx.globalCompositeOperation = 'soft-light';
    ctx.drawImage(ctx.canvas, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    vignette(150);
  }
}

function paint(canvas, source, { filter, mirror, square, max }) {
  const sw = source.videoWidth || source.width;
  const sh = source.videoHeight || source.height;
  if (!sw || !sh) return false;
  const side = Math.min(sw, sh);
  const cw = square ? side : sw;
  const ch = square ? side : sh;
  const k = Math.min(1, max / Math.max(cw, ch));
  const w = Math.round((cw * k) / 2) * 2;
  const h = Math.round((ch * k) / 2) * 2;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d');
  ctx.save();
  if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(source, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, h);
  ctx.restore();
  applyFilter(ctx, filter);
  return true;
}

const toBlob = (canvas) => new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.82));
const recorderType = () => ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported(t));

let current = null;
export const closeCamera = () => current?.();

/** onSend(blob, { kind, dur }, onProgress) · file = foto o video elegido de la galería */
export function openCamera({ onSend, toast, file = null }) {
  closeCamera();
  const root = document.createElement('div');
  root.className = 'ss-shot';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Cámara del chat');
  root.innerHTML = `<header><button type="button" data-c="close" aria-label="Cerrar">${X}</button><b></b><button type="button" data-c="flip" aria-label="Voltear cámara">${FLIP}</button></header>
    <div class="ss-shot-stage"><canvas></canvas><video class="ss-shot-play" playsinline controls hidden></video><svg class="ss-shot-ring" viewBox="0 0 100 100" aria-hidden="true"><rect x="1" y="1" width="98" height="98" rx="34" pathLength="100"/></svg></div>
    <p class="ss-shot-note" aria-live="polite"></p>
    <div class="ss-shot-filters">${FILTERS.map(([id, name]) => `<button type="button" data-f="${id}" aria-pressed="${id === 'natural'}"><canvas class="f-thumb f-${id}" data-fid="${id}" width="96" height="96" aria-hidden="true"></canvas><span>${name}</span></button>`).join('')}</div>
    <nav class="ss-shot-modes"><button type="button" data-m="photo">Foto</button><button type="button" data-m="video">Video</button><button type="button" data-m="note">Cápsula</button></nav>
    <div class="ss-shot-shoot"><button type="button" data-c="shoot" aria-label="Capturar"><i></i></button></div>
    <div class="ss-shot-send" hidden><button type="button" data-c="again">Repetir</button><button type="button" data-c="send">Enviar</button></div>`;
  document.body.append(root);
  const $ = (s) => root.querySelector(s);
  const canvas = $('canvas');
  const play = $('.ss-shot-play');
  const note = (t) => { $('.ss-shot-note').textContent = t; };
  const source = document.createElement('video');
  source.playsInline = source.muted = true;

  let mode = 'photo';
  let filter = 'natural';
  let facing = 'user';
  let own = [];
  let borrowed = null;
  let still = null;
  let result = null;
  let recorder = null;
  let recTimer = 0;
  let frame = 0;
  let thumbTick = 0;
  let playUrl = '';
  let closed = false;
  let sending = false;

  const stopTracks = () => { own.forEach((t) => t.stop()); own = []; };
  const releaseMic = () => { borrowed?.done(); borrowed?.audio?.stop(); if (borrowed) borrowed.audio = null; };

  const draw = () => {
    if (closed) return;
    if (!result) {
      const opts = { filter, mirror: !file && facing === 'user', square: mode === 'note', max: mode === 'photo' || still ? 1280 : mode === 'note' ? 480 : 854 };
      if (still) paint(canvas, still, opts);
      else paint(canvas, source, opts);
      // Miniaturas con la vista real; se repintan cada 10 cuadros para no cargar el celular
      if (!still && !file && ++thumbTick % 10 === 0) {
        root.querySelectorAll('.f-thumb').forEach((c) => paint(c, source, { filter: c.dataset.fid, mirror: facing === 'user', square: true, max: 96 }));
      }
    }
    frame = requestAnimationFrame(draw);
  };

  const startCamera = async () => {
    stopTracks();
    let track = borrowed?.video?.readyState === 'live' ? borrowed.video : null;
    // Con la cámara de la llamada encendida se usa esa: abrir otra puede cortar el video de la sala
    $('[data-c="flip"]').hidden = Boolean(track);
    try {
      if (!track) {
        const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (closed) return media.getTracks().forEach((t) => t.stop());
        track = media.getVideoTracks()[0];
        own.push(track);
      }
      source.srcObject = new MediaStream([track]);
      await source.play().catch(() => {});
      note('');
    } catch {
      note('Permite la cámara en tu teléfono, o envía desde la galería.');
    }
  };

  const review = (blob, meta) => {
    result = { blob, meta };
    const isVideo = meta.kind !== 'photo';
    canvas.hidden = isVideo;
    play.hidden = !isVideo;
    if (isVideo) {
      playUrl = URL.createObjectURL(blob);
      play.src = playUrl;
    }
    $('.ss-shot-send').hidden = false;
    $('.ss-shot-shoot').hidden = $('.ss-shot-modes').hidden = $('.ss-shot-filters').hidden = true;
  };

  const live = () => {
    result = null;
    if (playUrl) URL.revokeObjectURL(playUrl);
    playUrl = '';
    play.removeAttribute('src');
    play.hidden = true;
    canvas.hidden = false;
    root.style.removeProperty('--rec');
    $('.ss-shot-send').hidden = true;
    $('.ss-shot-shoot').hidden = $('.ss-shot-modes').hidden = $('.ss-shot-filters').hidden = false;
  };

  const setMode = (next) => {
    mode = next;
    root.dataset.mode = next;
    for (const b of root.querySelectorAll('[data-m]')) b.setAttribute('aria-pressed', String(b.dataset.m === next));
    $('header b').textContent = next === 'note' ? 'Cápsula' : next === 'video' ? 'Video' : 'Foto';
  };

  const stopRecording = () => {
    if (recorder?.state === 'recording') recorder.stop();
  };

  const record = async () => {
    const type = recorderType();
    if (!type || !canvas.captureStream) return note('Este teléfono no permite grabar aquí. Envíalo desde la galería.');
    let audio = borrowed?.audio?.readyState === 'live' ? borrowed.audio : null;
    if (!audio) {
      try {
        const media = await navigator.mediaDevices.getUserMedia({ audio: true });
        audio = media.getAudioTracks()[0];
        own.push(audio);
      } catch { note('Sin micrófono: se graba sin sonido.'); }
    }
    if (closed) return;
    borrowed?.quiet();
    const stream = canvas.captureStream(30);
    if (audio) stream.addTrack(audio);
    const chunks = [];
    const kind = mode;
    recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: kind === 'note' ? 700000 : 1200000, audioBitsPerSecond: 64000 });
    const started = Date.now();
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      window.clearInterval(recTimer);
      root.classList.remove('rec');
      borrowed?.done();
      if (closed || !chunks.length) return;
      note('');
      review(new Blob(chunks, { type: type.split(';')[0] }), { kind, dur: Math.min(LIMIT[kind], (Date.now() - started) / 1000) });
    };
    recorder.start(1000);
    root.classList.add('rec');
    recTimer = window.setInterval(() => {
      const sec = (Date.now() - started) / 1000;
      root.style.setProperty('--rec', Math.min(100, (sec / LIMIT[kind]) * 100));
      note(`Grabando 0:${String(Math.floor(sec)).padStart(2, '0')} · toca para terminar`);
      if (sec >= LIMIT[kind]) stopRecording();
    }, 200);
  };

  const close = () => {
    if (closed) return;
    closed = true;
    current = null;
    cancelAnimationFrame(frame);
    window.clearInterval(recTimer);
    stopRecording();
    stopTracks();
    releaseMic();
    borrowed?.video?.stop();
    if (playUrl) URL.revokeObjectURL(playUrl);
    root.remove();
  };
  current = close;

  root.addEventListener('click', async (e) => {
    const f = e.target.closest('[data-f]');
    if (f) {
      filter = f.dataset.f;
      for (const b of root.querySelectorAll('[data-f]')) b.setAttribute('aria-pressed', String(b === f));
      if (still && result) { paint(canvas, still, { filter, max: 1280 }); result.blob = await toBlob(canvas); }
      return;
    }
    const m = e.target.closest('[data-m]');
    if (m && !root.classList.contains('rec')) return setMode(m.dataset.m);
    const act = e.target.closest('[data-c]')?.dataset.c;
    if (act === 'close') close();
    else if (act === 'flip' && !root.classList.contains('rec')) { facing = facing === 'user' ? 'environment' : 'user'; startCamera(); }
    else if (act === 'again') { if (file) close(); else { live(); note(''); } }
    else if (act === 'shoot') {
      if (mode !== 'photo') return root.classList.contains('rec') ? stopRecording() : record();
      if (!source.videoWidth) return;
      paint(canvas, source, { filter, mirror: facing === 'user', max: 1280 });
      review(await toBlob(canvas), { kind: 'photo' });
    } else if (act === 'send' && result && !sending) {
      if (result.blob.size > MAX_BYTES) return note('Pesa demasiado. El máximo son 16 MB (cerca de un video corto).');
      sending = true;
      note('Enviando…');
      try {
        await onSend(result.blob, result.meta, (p) => note(`Enviando ${Math.round(p * 100)}%`));
        close();
      } catch (err) {
        sending = false;
        note(err.message);
      }
    }
  });

  setMode('photo');
  if (!file) {
    borrowed = window.__ssRecord?.() || null;
    startCamera();
    draw();
    return;
  }

  // Desde la galería
  root.classList.add('from-file');
  $('[data-c="flip"]').hidden = true;
  $('.ss-shot-modes').hidden = $('.ss-shot-shoot').hidden = true;
  if (file.type.startsWith('image/')) {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = async () => {
      URL.revokeObjectURL(url);
      if (closed) return;
      still = img;
      $('header b').textContent = 'Foto';
      // Al redibujar se quitan los datos ocultos de la foto, como el lugar donde se tomó
      paint(canvas, img, { filter, max: 1280 });
      review(await toBlob(canvas), { kind: 'photo' });
      $('.ss-shot-filters').hidden = false;
    };
    img.onerror = () => { close(); toast('No se pudo abrir esa foto.'); };
    img.src = url;
    return;
  }
  const mime = /^video\/(mp4|webm|quicktime)$/.exec(file.type)?.[0];
  if (!mime) { close(); return toast('Ese formato no se puede enviar.'); }
  $('header b').textContent = 'Video';
  review(file, { kind: 'video', dur: 0 });
  if (file.size > MAX_BYTES) note('Pesa demasiado. El máximo son 16 MB (cerca de un video corto).');
}
