// Fotos y videos del chat: viven solo en memoria del teléfono; el servidor los pasa y no los guarda
const urls = new Map();
const sizes = new Map();
const parts = new Map();
const nodes = new Map();
const KEEP = 120 * 1024 * 1024;

export const MEDIA_LABEL = { photo: 'Foto', video: 'Video', note: 'Videomensaje' };

export function storeMedia(id, blob) {
  dropMedia(id);
  urls.set(id, URL.createObjectURL(blob));
  sizes.set(id, blob.size);
  let total = [...sizes.values()].reduce((a, b) => a + b, 0);
  for (const old of sizes.keys()) {
    if (total <= KEEP || old === id) break;
    total -= sizes.get(old);
    dropMedia(old);
  }
}

export function dropMedia(id) {
  if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
  urls.delete(id);
  sizes.delete(id);
  parts.delete(id);
  nodes.delete(id);
}

export function clearMedia() {
  for (const id of [...urls.keys()]) dropMedia(id);
  parts.clear();
  closeViewer();
}

// Cierra la foto, el video o el mapa en grande. Devuelve true si había algo abierto.
export function closeViewer() {
  const view = document.querySelector('.ss-lightbox');
  view?.remove();
  return Boolean(view);
}

function viewer(label, content) {
  closeViewer();
  const view = document.createElement('div');
  view.className = 'ss-lightbox';
  view.setAttribute('role', 'dialog');
  view.setAttribute('aria-label', label);
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'ss-lightbox-x';
  x.textContent = 'Cerrar';
  view.append(x, content);
  view.onclick = (e) => { if (e.target === view || e.target === x) view.remove(); };
  document.body.append(view);
}

// El mapa se carga solo al tocar "Ver mapa"
function viewMap(lat, lon) {
  const box = document.createElement('div');
  box.className = 'ss-mapbox';
  const frame = document.createElement('iframe');
  frame.title = 'Mapa';
  frame.referrerPolicy = 'no-referrer';
  frame.src = `https://www.openstreetmap.org/export/embed.html?bbox=${lon - 0.006},${lat - 0.004},${lon + 0.006},${lat + 0.004}&layer=mapnik&marker=${lat},${lon}`;
  const go = document.createElement('a');
  go.href = `https://maps.google.com/?q=${lat},${lon}`;
  go.target = '_blank';
  go.rel = 'noopener noreferrer';
  go.textContent = 'Cómo llegar';
  const title = document.createElement('b');
  title.textContent = 'Ubicación compartida';
  box.append(title, frame, go);
  viewer('Mapa', box);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-map]');
  if (!b) return;
  e.stopPropagation();
  viewMap(...b.dataset.map.split(',').map(Number));
}, true);

export function receiveChunk({ id, seq, total, data }) {
  if (seq === 0) parts.set(id, []);
  const list = parts.get(id);
  if (!list || list.length !== seq) return void parts.delete(id);
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  list.push(bytes);
  if (list.length === total) parts.set(id, list);
}

// El mensaje llega después del último trozo y trae el tipo de archivo
export function finishMedia(message) {
  const list = parts.get(message.id);
  if (!list || !message.media) return;
  parts.delete(message.id);
  storeMedia(message.id, new Blob(list, { type: message.media.mime }));
}

export const mediaSlot = (m) => `<span class="msg-media" data-slot="${m.id}"></span>`;

function viewPhoto(src) {
  const img = new Image();
  img.src = src;
  img.alt = 'Foto';
  viewer('Foto', img);
}

function viewVideo(src) {
  const video = document.createElement('video');
  video.src = src;
  video.controls = true;
  video.playsInline = true;
  video.autoplay = true;
  viewer('Video', video);
}

function build(m, url) {
  const { kind, dur } = m.media;
  if (kind === 'photo') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'msg-photo';
    b.innerHTML = '<img alt="Foto">';
    b.firstChild.src = url;
    b.onclick = (e) => { e.stopPropagation(); viewPhoto(url); };
    return b;
  }
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = `${url}#t=0.05`;
  if (kind === 'video') {
    video.controls = true;
    video.className = 'msg-video';
    const box = document.createElement('span');
    box.className = 'msg-video-box';
    const big = document.createElement('button');
    big.type = 'button';
    big.className = 'msg-big';
    big.textContent = 'Ver en grande';
    big.onclick = (e) => { e.stopPropagation(); video.pause(); viewVideo(url); };
    box.append(video, big);
    return box;
  }
  // Cápsula: forma del isotipo con el avance en azul alrededor
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'capsula';
  b.setAttribute('aria-label', 'Reproducir videomensaje');
  b.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="1.5" y="1.5" width="97" height="97" rx="34" pathLength="100"/></svg><em></em>';
  b.prepend(video);
  const ring = b.querySelector('rect');
  const time = b.querySelector('em');
  time.textContent = `0:${String(Math.round(dur || 0)).padStart(2, '0')}`;
  video.ontimeupdate = () => { ring.style.strokeDashoffset = 100 - Math.min(100, (video.currentTime / (dur || video.duration || 1)) * 100); };
  video.onplay = () => b.classList.add('on');
  video.onpause = () => b.classList.remove('on');
  video.onended = () => { video.currentTime = 0; };
  b.onclick = (e) => {
    e.stopPropagation();
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  };
  return b;
}

// Se reutiliza el mismo elemento para que un video no se corte al redibujar el chat
export function mountMedia(list, messages) {
  for (const slot of list.querySelectorAll('[data-slot]')) {
    const m = messages.find((x) => x.id === slot.dataset.slot);
    const url = urls.get(m?.id);
    if (!m?.media) continue;
    if (!url) {
      slot.textContent = `${MEDIA_LABEL[m.media.kind]}: ya no está disponible`;
      slot.classList.add('gone');
      continue;
    }
    if (!nodes.has(m.id)) nodes.set(m.id, build(m, url));
    slot.replaceChildren(nodes.get(m.id));
  }
}

export const hasMedia = (id) => urls.has(id);
