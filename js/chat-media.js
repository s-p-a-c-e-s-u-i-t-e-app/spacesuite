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
  document.querySelector('.ss-lightbox')?.remove();
}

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
  const view = document.createElement('button');
  view.type = 'button';
  view.className = 'ss-lightbox';
  view.setAttribute('aria-label', 'Cerrar foto');
  const img = new Image();
  img.src = src;
  img.alt = 'Foto';
  view.append(img);
  view.onclick = () => view.remove();
  document.body.append(view);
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
    return video;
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
