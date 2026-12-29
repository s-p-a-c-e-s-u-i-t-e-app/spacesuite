// Portadas al compartir: una imagen y un título por botón (solo el dueño)
import { HEADLINES, brandBackground, brandOverlay } from './brand-cover.js';
import { bindGestures, drawPhoto, newEdit, photoTools } from './photo-tools.js';

const SLOTS = [
  ['app', 'Compartir app', 'Motivo'],
  ['sala', 'Invitar a la sala', 'Motivo'],
  ['native', 'Compartir', 'Botón'],
  ['wa', 'WhatsApp', 'Botón'],
  ['tg', 'Telegram', 'Botón'],
  ['x', 'X', 'Botón'],
  ['mail', 'Correo', 'Botón'],
  ['reddit', 'Reddit', 'Botón'],
  ['copy', 'Copiar enlace', 'Botón'],
  ['qr', 'QR', 'Botón'],
];

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Se reduce una sola vez para que editar sea fluido en el teléfono
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const small = Object.assign(document.createElement('canvas'), { width: img.naturalWidth * k, height: img.naturalHeight * k });
    small.getContext('2d').drawImage(img, 0, 0, small.width, small.height);
    return small;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toJpeg(canvas) {
  let out = '';
  for (const q of [0.88, 0.76, 0.62, 0.45]) {
    out = canvas.toDataURL('image/jpeg', q);
    if (out.length < 500_000) break;
  }
  return out;
}

export function openShareCovers(token, toast) {
  document.querySelector('.sc')?.remove();
  const root = Object.assign(document.createElement('div'), { className: 'sc' });
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  document.body.append(root);

  let saved = [];
  let slot = 'app';
  let photo = null;
  let dirty = false; // solo se sube imagen si hay algo nuevo
  let brand = true;
  let edit = newEdit();
  let fit = false;
  let title = '';
  let busy = false;
  const current = () => saved.find((s) => s.slot === slot);

  const call = async (body) => {
    const res = await fetch('/api/admin/share-photos', {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'No se pudo');
    saved = json.slots || [];
  };

  const select = (key) => {
    slot = key;
    photo = null;
    edit = newEdit();
    fit = false;
    dirty = !current()?.image;
    title = current()?.title || '';
    tools.refresh();
    render();
  };

  const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 630, className: 'sc-canvas' });
  const paint = () => {
    if (photo) drawPhoto(canvas, photo, edit, fit);
    else brandBackground(canvas.getContext('2d'));
    if (brand) brandOverlay(canvas.getContext('2d'), title || HEADLINES[slot], Boolean(photo));
  };
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      paint();
    });
  };
  const change = () => {
    dirty = true;
    schedule();
  };
  const tools = photoTools(() => edit, change);
  bindGestures(canvas, () => edit, () => photo && change());

  const render = () => {
    const [, name, kind] = SLOTS.find((s) => s[0] === slot);
    const own = current();
    const saving = dirty || !own?.image;
    const strip = root.querySelector('.sc-strip')?.scrollLeft || 0;
    root.innerHTML = `
      <header><h2>Portadas al compartir</h2><button type="button" data-sc="close">Cerrar</button></header>
      <nav class="sc-strip">${SLOTS.map(([key, label]) => {
        const s = saved.find((x) => x.slot === key);
        return `<button type="button" data-slot="${key}" class="${key === slot ? 'on' : ''}">
          <span class="sc-thumb">${s?.image ? `<img src="/api/share/slot/${key}.jpg?v=${s.v}" alt="" />` : ''}</span>${label}</button>`;
      }).join('')}</nav>
      <section>
        <p class="sc-kind">${kind}: <b>${name}</b></p>
        <figure class="sc-card">
          <div class="sc-img">${saving ? '' : `<img src="/api/share/slot/${slot}.jpg?v=${own.v}" alt="Imagen guardada" />`}</div>
          <figcaption><b>${esc(title || 'SPACE SUITE – Salas de video privadas y grupales')}</b><small>${esc(location.host)}</small></figcaption>
        </figure>
        <label class="sc-file">${photo || own?.image ? 'Cambiar foto' : 'Poner mi foto'}<input type="file" accept="image/*" /></label>
        <div class="sc-tools"></div>
        ${photo ? `<div class="sc-seg"><button type="button" data-fit="" class="${fit ? '' : 'on'}">Llenar</button><button type="button" data-fit="1" class="${fit ? 'on' : ''}">Completa</button></div>` : ''}
        <div class="sc-seg"><button type="button" data-brand="1" class="${saving && brand ? 'on' : ''}">Diseño spaceSUITE</button>${photo ? `<button type="button" data-brand="" class="${brand ? '' : 'on'}">Solo mi foto</button>` : ''}</div>
        <input class="sc-title" type="text" maxlength="90" placeholder="${esc(HEADLINES[slot])}" value="${esc(title)}" />
        <button type="button" class="sc-save" data-sc="save" ${busy ? 'disabled' : ''}>${busy ? 'Guardando…' : 'Guardar'}</button>
        ${own ? '<button type="button" class="sc-clear" data-sc="clear">Quitar lo de este botón</button>' : ''}
        <p class="sc-help">Si un botón no tiene imagen, usa la del motivo; si tampoco, la general. El QR la muestra arriba del código. Copiar clave no lleva enlace, por eso no tiene portada. Solo adultos.</p>
      </section>`;
    root.querySelector('.sc-strip').scrollLeft = strip;
    if (saving) {
      paint();
      root.querySelector('.sc-img').append(canvas);
    }
    if (photo) root.querySelector('.sc-tools').append(tools);
  };

  root.addEventListener('input', (e) => {
    if (!e.target.classList.contains('sc-title')) return;
    title = e.target.value;
    root.querySelector('figcaption b').textContent = title || 'SPACE SUITE – Salas de video privadas y grupales';
    if (canvas.isConnected) change();
  });
  root.addEventListener('change', async (e) => {
    if (e.target.type !== 'file' || !e.target.files[0]) return;
    try {
      photo = await loadImage(e.target.files[0]);
      edit = newEdit();
      dirty = true;
      tools.refresh();
    } catch {
      toast('No se pudo leer la foto');
    }
    render();
  });
  root.addEventListener('click', async (e) => {
    e.stopPropagation();
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.sc === 'close') return root.remove();
    if (btn.dataset.slot) return select(btn.dataset.slot);
    if (btn.dataset.fit !== undefined) {
      fit = Boolean(btn.dataset.fit);
      dirty = true;
      return render();
    }
    if (btn.dataset.brand !== undefined) {
      brand = Boolean(btn.dataset.brand);
      dirty = true;
      return render();
    }
    if (btn.dataset.sc !== 'save' && btn.dataset.sc !== 'clear') return;
    if (btn.dataset.sc === 'clear' && !window.confirm('Quitar la imagen y el título de este botón?')) return;
    const clearing = btn.dataset.sc === 'clear';
    let image = '';
    if (!clearing && (dirty || !current()?.image)) {
      paint();
      image = toJpeg(canvas);
    }
    busy = true;
    render();
    try {
      await call(clearing ? { action: 'slot-clear', slot } : { action: 'slot-save', slot, image, title });
      photo = null;
      dirty = clearing;
      if (clearing) title = '';
      toast('Listo');
    } catch (err) {
      toast(err.message);
    }
    busy = false;
    render();
  });

  render();
  call().then(() => select(slot), (err) => toast(err.message));
}
