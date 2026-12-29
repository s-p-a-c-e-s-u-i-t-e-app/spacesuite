// Edición de fotos: mover, pellizcar, girar, filtro, brillo y sombra.
// Los ajustes se hacen sobre los pixeles porque iPhone no soporta ctx.filter.
export const newEdit = () => ({ zoom: 1, x: 0, y: 0, rot: 0, flip: false, filter: 'none', light: 0, shadow: 0 });

const FILTERS = [
  ['none', 'Original', { sat: 1, con: 1, r: 0, b: 0 }],
  ['cine', 'Cine', { sat: 1.18, con: 1.14, r: -4, b: 8 }],
  ['noir', 'Obsidiana', { sat: 0, con: 1.22, r: 0, b: 0 }],
  ['warm', 'Ámbar', { sat: 1.08, con: 1.05, r: 18, b: -16 }],
  ['blue', 'Zafiro', { sat: 0.82, con: 1.1, r: -16, b: 24 }],
];

export function drawPhoto(canvas, img, edit, fit = false) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (img) {
    const turned = edit.rot % 180 !== 0;
    const iw = turned ? img.height : img.width;
    const ih = turned ? img.width : img.height;
    const scale = (fit ? Math.min : Math.max)(W / iw, H / ih) * edit.zoom;
    // No deja arrastrar más allá del borde de la foto
    const mx = Math.max(0, (iw * scale - W) / 2) / W;
    const my = Math.max(0, (ih * scale - H) / 2) / H;
    edit.x = Math.max(-mx, Math.min(mx, edit.x));
    edit.y = Math.max(-my, Math.min(my, edit.y));
    ctx.save();
    ctx.translate(W / 2 + edit.x * W, H / 2 + edit.y * H);
    ctx.scale(edit.flip ? -1 : 1, 1);
    ctx.rotate((edit.rot * Math.PI) / 180);
    ctx.drawImage(img, (-img.width * scale) / 2, (-img.height * scale) / 2, img.width * scale, img.height * scale);
    ctx.restore();
    adjust(ctx, W, H, edit);
  }
  if (edit.shadow > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.hypot(W, H) / 2);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${edit.shadow / 100})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

function adjust(ctx, W, H, edit) {
  const f = FILTERS.find(([id]) => id === edit.filter)?.[2] || FILTERS[0][2];
  if (edit.filter === 'none' && !edit.light) return;
  const data = ctx.getImageData(0, 0, W, H);
  const p = data.data;
  const add = edit.light * 1.6;
  for (let i = 0; i < p.length; i += 4) {
    const gray = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114;
    for (let c = 0; c < 3; c++) {
      const v = gray + (p[i + c] - gray) * f.sat;
      p[i + c] = (v - 128) * f.con + 128 + add + (c === 0 ? f.r : c === 2 ? f.b : 0);
    }
  }
  ctx.putImageData(data, 0, 0);
}

export function bindGestures(el, getEdit, onChange) {
  const fingers = new Map();
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const zoomBy = (k) => {
    const edit = getEdit();
    edit.zoom = Math.max(1, Math.min(4, edit.zoom * k));
    onChange();
  };
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    el.setPointerCapture?.(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    const last = fingers.get(e.pointerId);
    if (!last) return;
    const before = fingers.size === 2 ? spread() : 0;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (before) return zoomBy(spread() / before);
    const edit = getEdit();
    edit.x += (e.clientX - last.x) / el.clientWidth;
    edit.y += (e.clientY - last.y) / el.clientHeight;
    onChange();
  });
  const up = (e) => fingers.delete(e.pointerId);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 1.08 : 0.93);
  }, { passive: false });
}

// Barra de herramientas; getEdit permite cambiar de foto sin volver a armarla
export function photoTools(getEdit, onChange) {
  const el = Object.assign(document.createElement('div'), { className: 'pt' });
  let tab = 'crop';
  const slider = (key, min, label) =>
    `<label class="pt-range"><span>${label}</span><input type="range" min="${min}" max="${key === 'light' ? 50 : 80}" value="${getEdit()[key]}" data-pt-range="${key}" /></label>`;
  el.refresh = () => {
    const edit = getEdit();
    const panel = {
      crop: '<button type="button" data-pt="rot">Girar</button><button type="button" data-pt="flip">Espejo</button><button type="button" data-pt="reset">Restablecer</button><small>Arrastra para mover · pellizca para acercar</small>',
      filter: FILTERS.map(([id, label]) => `<button type="button" data-pt-filter="${id}" class="${edit.filter === id ? 'on' : ''}">${label}</button>`).join(''),
      light: slider('light', -50, 'Brillo'),
      shadow: slider('shadow', 0, 'Sombra'),
    }[tab];
    el.innerHTML = `<div class="pt-tabs">${[['crop', 'Recortar'], ['filter', 'Filtro'], ['light', 'Brillo'], ['shadow', 'Sombra']]
      .map(([id, label]) => `<button type="button" data-pt-tab="${id}" class="${tab === id ? 'on' : ''}">${label}</button>`)
      .join('')}</div><div class="pt-panel">${panel}</div>`;
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.stopPropagation();
    const edit = getEdit();
    if (b.dataset.ptTab) tab = b.dataset.ptTab;
    else if (b.dataset.ptFilter) edit.filter = b.dataset.ptFilter;
    else if (b.dataset.pt === 'rot') edit.rot = (edit.rot + 90) % 360;
    else if (b.dataset.pt === 'flip') edit.flip = !edit.flip;
    else if (b.dataset.pt === 'reset') Object.assign(edit, newEdit());
    el.refresh();
    if (!b.dataset.ptTab) onChange();
  });
  el.addEventListener('input', (e) => {
    const key = e.target.dataset.ptRange;
    if (!key) return;
    e.stopPropagation();
    getEdit()[key] = Number(e.target.value);
    onChange();
  });
  el.refresh();
  return el;
}
