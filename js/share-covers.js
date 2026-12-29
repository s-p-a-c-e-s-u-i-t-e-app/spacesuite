// Portadas al compartir: una imagen y un título por botón (solo el dueño)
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

async function toJpeg(file, fit) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 1200, 630);
    const scale = (fit ? Math.min : Math.max)(1200 / img.naturalWidth, 630 / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    ctx.drawImage(img, (1200 - w) / 2, (630 - h) / 2, w, h);
    let out = '';
    for (const q of [0.88, 0.76, 0.62, 0.45]) {
      out = canvas.toDataURL('image/jpeg', q);
      if (out.length < 500_000) break;
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function openShareCovers(token, toast) {
  document.querySelector('.sc')?.remove();
  const root = Object.assign(document.createElement('div'), { className: 'sc' });
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  document.body.append(root);

  let saved = [];
  let slot = 'app';
  let file = null;
  let image = '';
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
    file = null;
    image = '';
    title = current()?.title || '';
    render();
  };

  const render = () => {
    const [, name, kind] = SLOTS.find((s) => s[0] === slot);
    const own = current();
    const src = image || (own?.image ? `/api/share/slot/${slot}.jpg?v=${own.v}` : '');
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
          <div class="sc-img">${src ? `<img src="${src}" alt="Vista previa" />` : '<span>Sin imagen propia</span>'}</div>
          <figcaption><b>${esc(title || 'SPACE SUITE – Salas de video privadas y grupales')}</b><small>${esc(location.host)}</small></figcaption>
        </figure>
        <label class="sc-file">${file || own?.image ? 'Cambiar imagen' : 'Elegir imagen'}<input type="file" accept="image/*" /></label>
        ${file ? `<div class="sc-seg"><button type="button" data-fit="" class="${fit ? '' : 'on'}">Llenar</button><button type="button" data-fit="1" class="${fit ? 'on' : ''}">Completa</button></div>` : ''}
        <input class="sc-title" type="text" maxlength="90" placeholder="Título de la vista previa (opcional)" value="${esc(title)}" />
        <button type="button" class="sc-save" data-sc="save" ${busy ? 'disabled' : ''}>${busy ? 'Guardando…' : 'Guardar'}</button>
        ${own ? '<button type="button" class="sc-clear" data-sc="clear">Quitar lo de este botón</button>' : ''}
        <p class="sc-help">Si un botón no tiene imagen, usa la del motivo; si tampoco, la general. El QR la muestra arriba del código. Copiar clave no lleva enlace, por eso no tiene portada. Solo adultos.</p>
      </section>`;
    root.querySelector('.sc-strip').scrollLeft = strip;
  };

  const preview = async () => {
    try {
      image = await toJpeg(file, fit);
    } catch {
      file = null;
      toast('No se pudo leer la foto');
    }
    render();
  };

  root.addEventListener('input', (e) => {
    if (!e.target.classList.contains('sc-title')) return;
    title = e.target.value;
    root.querySelector('figcaption b').textContent = title || 'SPACE SUITE – Salas de video privadas y grupales';
  });
  root.addEventListener('change', (e) => {
    if (e.target.type !== 'file' || !e.target.files[0]) return;
    file = e.target.files[0];
    preview();
  });
  root.addEventListener('click', async (e) => {
    e.stopPropagation();
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.sc === 'close') return root.remove();
    if (btn.dataset.slot) return select(btn.dataset.slot);
    if (btn.dataset.fit !== undefined) {
      fit = Boolean(btn.dataset.fit);
      return preview();
    }
    if (btn.dataset.sc === 'clear' && !window.confirm('Quitar la imagen y el título de este botón?')) return;
    const clearing = btn.dataset.sc === 'clear';
    busy = true;
    render();
    try {
      await call(clearing ? { action: 'slot-clear', slot } : { action: 'slot-save', slot, image, title });
      file = null;
      image = '';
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
