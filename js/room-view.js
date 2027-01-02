// Vistas de la sala: acomodo sin recortes, pantalla limpia en horizontal y mensajes flotantes
export const VIEW_MODES = { grid: 'Cuadrícula', focus: 'Destacado', solo: 'Completa', talk: 'Orador', cinema: 'Filas', carousel: 'Carrusel' };
export const VIEW_ORDER = Object.keys(VIEW_MODES);

// Elige columnas y filas para que cada cámara ENTERA salga lo más grande posible
export function bestGrid(count, width, height, ratio) {
  let best = { cols: 1, rows: Math.max(1, count), area: -1 };
  for (let cols = 1; cols <= count; cols += 1) {
    const rows = Math.ceil(count / cols);
    const w = Math.min(width / cols, (height / rows) * ratio);
    const area = (w * w) / ratio;
    if (area > best.area) best = { cols, rows, area };
  }
  return best;
}

// Forma típica de las cámaras que ya están llegando (ancho / alto)
export function videoRatio(videos, fallback) {
  const list = videos.filter((v) => v.videoWidth && v.videoHeight).map((v) => v.videoWidth / v.videoHeight).sort((a, b) => a - b);
  return list.length ? list[Math.floor(list.length / 2)] : fallback;
}

// Con el teléfono acostado los botones se esconden solos; un toque los regresa
export function watchImmersive(isBusy) {
  const flat = window.matchMedia('(orientation: landscape) and (max-height: 500px)');
  let timer = 0;
  const arm = () => {
    window.clearTimeout(timer);
    document.body.classList.remove('ss-full');
    if (!flat.matches) return;
    timer = window.setTimeout(() => {
      if (isBusy()) arm();
      else document.body.classList.add('ss-full');
    }, 4000);
  };
  window.addEventListener('pointerdown', arm, true);
  flat.addEventListener?.('change', arm);
  arm();
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener('pointerdown', arm, true);
    flat.removeEventListener?.('change', arm);
    document.body.classList.remove('ss-full');
  };
}

// Mensajes sobre el video: se leen sin abrir el chat
export function peekMessage(m, { onOpen, onReply }) {
  let box = document.getElementById('ss-peekchat');
  if (!box) {
    box = document.createElement('div');
    box.id = 'ss-peekchat';
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  box.querySelectorAll('.ss-pm-acts').forEach((n) => n.remove());
  const item = document.createElement('div');
  item.className = 'ss-pm';
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'ss-pm-text';
  const who = document.createElement('b');
  who.textContent = m.toPeerId ? `${m.fromName || 'Mensaje'} (privado)` : m.fromName || 'Mensaje';
  const text = document.createElement('span');
  text.textContent = m.text || 'Foto o video';
  open.append(who, text);
  open.onclick = (e) => { e.stopPropagation(); onOpen(); };
  const acts = document.createElement('div');
  acts.className = 'ss-pm-acts';
  for (const label of ['Va', 'Un momento', 'Responder']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = (e) => {
      e.stopPropagation();
      if (label === 'Responder') return onOpen();
      onReply(label);
      item.remove();
    };
    acts.append(b);
  }
  item.append(open, acts);
  box.append(item);
  while (box.children.length > 3) box.firstElementChild.remove();
  window.setTimeout(() => item.remove(), 9000);
}

export const clearPeek = () => document.getElementById('ss-peekchat')?.remove();
