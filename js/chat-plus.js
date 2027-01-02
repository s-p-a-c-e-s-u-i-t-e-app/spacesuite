// Chat interactivo: deslizar para responder, doble toque para reaccionar, dictado y ubicación
import { iconReaction } from './icons.js';
import { dictate, translate, uiLang } from './voz-texto.js';
import { openCamera } from './chat-camera.js';

const LANGS = [['es', 'Español'], ['en', 'Inglés'], ['pt', 'Portugués'], ['fr', 'Francés'], ['it', 'Italiano'], ['de', 'Alemán']];
const PLACE = /^Mi ubicación: https:\/\/maps\.google\.com\/\?q=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)$/;
const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  ki: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#0b0f1c" stroke="#1f3fd1" stroke-width="1"/><text x="12" y="15.6" text-anchor="middle" font-family="sans-serif" font-size="8.5" font-weight="300" fill="#fff">ki</text></svg>',
  mic: icon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  globe: icon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
  cam: icon('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  photo: icon('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5-5 4 4 3-3 4 4"/>'),
  pin: icon('<path d="M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  list: icon('<path d="M6 3h12v18l-6-4-6 4z"/>'),
};

// La ubicación se muestra como tarjeta con los dos mapas, no como una dirección larga
export function placeHtml(text) {
  const m = PLACE.exec(text || '');
  if (!m) return null;
  const at = `${m[1]},${m[2]}`;
  return `<b class="msg-place">${ICONS.pin}<span>Ubicación compartida</span></b><span class="msg-maps"><button type="button" data-map="${at}">Ver mapa</button><a href="https://maps.google.com/?q=${at}" target="_blank" rel="noopener noreferrer">Google Maps</a></span>`;
}

function phrases() {
  try {
    const list = JSON.parse(localStorage.getItem('spacesuite_phrases_v1') || 'null');
    if (Array.isArray(list)) return list.filter((x) => typeof x === 'string').slice(0, 20);
  } catch {}
  return ['¡Hola a todos!', 'Ahora regreso', '¿Me escuchan?'];
}

const KINDS = ['heart', 'spark', 'pulse', 'orbit', 'toast'];

function statusHtml(m, selfId) {
  if (m.fromPeerId !== selfId) return '';
  const n = m.seenBy?.length || 0;
  const text = !n ? '✓ Enviado' : m.toPeerId || n === 1 ? '✓✓ Visto' : `✓✓ Visto por ${n}`;
  return `<i class="msg-status">${text}</i>`;
}

export function messageExtrasHtml(m, selfId, translation) {
  const safe = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const quote = m.replyTo ? `<em class="msg-quote">${safe(m.replyTo.name)}: ${safe(m.replyTo.text)}</em>` : '';
  const chips = Object.entries(m.reactions || {})
    .filter(([k]) => KINDS.includes(k))
    .map(([k, who]) => `<button type="button" class="rx-chip ${who.includes(selfId) ? 'on' : ''}" data-rk="${k}">${iconReaction(k)}${who.length}</button>`)
    .join('');
  const done = translation && !m.deleted ? `<em class="msg-tr">${safe(translation)}</em>` : '';
  return `${done}${quote}${chips ? `<div class="rx-row">${chips}</div>` : ''}${statusHtml(m, selfId)}`;
}

export function initChatPlus(hud) {
  const { msgsEl: list, formEl: form, inputEl: input } = hud;
  const make = (tag, cls, html = '') => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });

  const bar = make('div', 'reply-bar', '<span></span><button type="button" aria-label="Cancelar respuesta">✕</button>');
  bar.hidden = true;
  const tools = make('div', 'chat-tools');
  const tray = make('div', 'chat-tray');
  const help = make('p', 'chat-help');
  tray.hidden = help.hidden = true;
  form.before(bar, help, tray, tools);
  hud.translations = {};
  let helpTimer = 0;
  const say = (text) => {
    help.textContent = text;
    help.hidden = false;
    window.clearTimeout(helpTimer);
    helpTimer = window.setTimeout(() => { help.hidden = true; }, 7000);
  };

  hud.clearReply = () => { hud.replyId = null; bar.hidden = true; };
  bar.querySelector('button').onclick = hud.clearReply;
  // Visto: solo con el chat abierto, la app al frente y al final de la conversación
  let sent = '';
  hud.markSeen = () => {
    if (!hud.open || document.hidden || !hud.isNearBottom || !list.clientHeight) return;
    const m = [...(hud.visibleMessages || [])].reverse().find((x) => x.fromPeerId !== hud.selfPeerId);
    if (!m || m.id === sent || m.seenBy?.includes(hud.selfPeerId)) return;
    sent = m.id;
    hud.onSeen?.(m.id);
  };
  list.addEventListener('scroll', () => requestAnimationFrame(hud.markSeen));
  document.addEventListener('visibilitychange', hud.markSeen);

  const reply = (id) => {
    const m = hud.messages.find((x) => x.id === id);
    if (!m || m.deleted) return;
    hud.replyId = id;
    bar.firstChild.textContent = `Respondiendo a ${m.fromName}: ${m.text.slice(0, 60)}`;
    bar.hidden = false;
    input.focus();
  };

  let picker = null;
  const closePicker = () => { picker?.remove(); picker = null; };
  const openPicker = (el) => {
    closePicker();
    const m = hud.messages.find((x) => x.id === el.dataset.mid);
    if (!m || m.deleted) return;
    picker = make('div', 'rx-pick', KINDS.map((k) => `<button type="button" data-rk="${k}" aria-label="${k}">${iconReaction(k)}</button>`).join(''));
    const action = (label, fn) => {
      const b = make('button', 'rx-act', label);
      b.type = 'button';
      b.onclick = (e) => { e.stopPropagation(); fn(b); };
      picker.append(b);
    };
    action('Responder', () => { closePicker(); reply(m.id); });
    if (!m.media && !PLACE.test(m.text)) {
      action('Copiar', async () => {
        try { await navigator.clipboard.writeText(m.text); say('Mensaje copiado.'); } catch { say('No se pudo copiar.'); }
        closePicker();
      });
      action('Traducir', async () => {
        closePicker();
        say('Traduciendo…');
        try {
          hud.translations[m.id] = await translate(m.text, uiLang());
          help.hidden = true;
          hud.redraw();
        } catch (err) { say(err.message); }
      });
    }
    if (m.fromPeerId === hud.selfPeerId) {
      action('Eliminar para todos', (b) => {
        if (!b.dataset.ok) { b.dataset.ok = '1'; b.textContent = 'Toca otra vez para eliminar'; return; }
        hud.onDelete?.(m.id);
        closePicker();
      });
    }
    el.append(picker);
    picker.scrollIntoView({ block: 'nearest' });
  };

  let drag = null;
  list.addEventListener('click', (e) => {
    const el = e.target.closest('[data-mid]');
    const rk = e.target.closest('[data-rk]');
    if (rk && el) { hud.onReact?.(el.dataset.mid, rk.dataset.rk); closePicker(); return; }
    if (e.target.closest('.msg-media button, .msg-media video')) return;
    if (!el || e.target.closest('a, .rx-pick') || picker?.parentElement === el) return closePicker();
    openPicker(el);
  });
  list.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-mid]');
    if (el && !e.target.closest('video')) drag = { el, x: e.clientX, y: e.clientY, dx: 0 };
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    drag.dx = Math.abs(dx) > Math.abs(e.clientY - drag.y) ? Math.max(0, Math.min(dx, 80)) : 0;
    drag.el.style.transform = drag.dx ? `translateX(${drag.dx}px)` : '';
  });
  const end = (ok) => {
    if (!drag) return;
    drag.el.style.transform = '';
    if (ok && drag.dx > 50) { navigator.vibrate?.(15); reply(drag.el.dataset.mid); }
    drag = null;
  };
  list.addEventListener('pointerup', () => end(true));
  list.addEventListener('pointercancel', () => end(false));

  tools.hidden = true;
  const more = make('button', 'chat-more', icon('<path d="M12 5v14M5 12h14"/>'));
  more.type = 'button';
  more.setAttribute('aria-label', 'Más opciones');
  more.onclick = () => {
    tools.hidden = !tools.hidden;
    if (tools.hidden) closeTray();
    more.classList.toggle('on', !tools.hidden);
  };
  form.prepend(more);
  // Cámara y galería, a los lados del cuadro de texto
  const sendMedia = (to, replyId) => async (blob, meta, onProgress) => {
    await hud.onSendMedia(blob, meta, to, replyId, onProgress);
    hud.justSent = true;
    hud.clearReply();
  };
  const picked = make('input', 'chat-file');
  picked.type = 'file';
  picked.accept = 'image/*,video/*';
  picked.hidden = true;
  const side = (svg, label, fn) => {
    const b = make('button', 'chat-side', svg);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.onclick = () => { stop?.(); input.blur(); fn(); };
    return b;
  };
  let target = [null, null];
  form.append(picked);
  input.after(side(ICONS.cam, 'Abrir cámara', () => openCamera({ onSend: sendMedia(hud.chatTarget, hud.replyId), toast: hud.onToast })));
  picked.onchange = () => {
    const file = picked.files?.[0];
    picked.value = '';
    if (file) openCamera({ file, onSend: sendMedia(...target), toast: hud.onToast });
  };

  const tool = (svg, label, fn) => {
    const b = make('button', 'chat-tool', `${svg}<span>${label}</span>`);
    b.type = 'button';
    b.onclick = () => fn(b.lastChild);
    tools.append(b);
  };
  const closeTray = () => { tray.hidden = true; tray.innerHTML = ''; delete tray.dataset.kind; };
  const openTray = (kind, items) => {
    if (tray.dataset.kind === kind) return closeTray();
    tray.innerHTML = '';
    tray.dataset.kind = kind;
    for (const [label, fn] of items) {
      const b = make('button', 'chat-chip');
      b.type = 'button';
      b.textContent = label;
      b.onclick = () => { closeTray(); fn(); };
      tray.append(b);
    }
    tray.hidden = false;
  };
  const write = (text) => { input.value = text.slice(0, 500); input.dispatchEvent(new Event('input', { bubbles: true })); };

  // KI: primer botón del chat; al tocarlo se pulsa, se ilumina el cuadro y abre el panel de KI
  tool(ICONS.ki, 'KI', (label) => {
    const btn = label.parentElement;
    btn.classList.remove('ki-pulse'); void btn.offsetWidth; btn.classList.add('ki-pulse');
    form.classList.add('ki-on');
    window.setTimeout(() => form.classList.remove('ki-on'), 1400);
    closeTray();
    document.dispatchEvent(new CustomEvent('ss:open-ki'));
  });
  tool(ICONS.photo, 'Galería', () => { closeTray(); target = [hud.chatTarget, hud.replyId]; picked.click(); });
  let stop = null;
  tool(ICONS.mic, 'Dictar', (label) => {
    if (stop) return stop();
    closeTray();
    stop = dictate(input, {
      onState: (on) => { label.textContent = on ? 'Detener' : 'Dictar'; label.parentElement.classList.toggle('is-rec', on); if (!on) stop = null; },
      onHelp: say,
    });
  });
  form.addEventListener('submit', () => stop?.());

  tool(ICONS.globe, 'Traducir', () => {
    const text = input.value.trim();
    if (!text) return say('Escribe tu mensaje y elige el idioma. Para traducir uno recibido, tócalo.');
    openTray('lang', LANGS.map(([code, name]) => [name, async () => {
      say('Traduciendo…');
      try { write(await translate(text, code)); help.hidden = true; } catch (err) { say(err.message); }
    }]));
  });

  tool(ICONS.list, 'Frases', () => openTray('phrases', phrases().map((t) => [t, () => { write(t); input.focus(); }])));

  // Se pregunta antes para no mandar la ubicación por accidente
  let locating = false;
  const locate = (to) => {
    if (!navigator.geolocation) return say('Este teléfono no permite compartir ubicación.');
    if (locating) return;
    locating = true;
    say('Buscando tu ubicación…');
    let best = null;
    let watch = null;
    let limit = 0;
    const end = (message) => {
      navigator.geolocation.clearWatch(watch);
      window.clearTimeout(limit);
      locating = false;
      if (!best) return say(message);
      help.hidden = true;
      hud.onSend(`Mi ubicación: https://maps.google.com/?q=${best.latitude.toFixed(5)},${best.longitude.toFixed(5)}`, to);
    };
    watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (!best || coords.accuracy < best.accuracy) best = coords;
        if (best.accuracy <= 100) end();
      },
      (err) => { if (err.code === 1) { best = null; end('Permite la ubicación en tu teléfono.'); } },
      { enableHighAccuracy: true, maximumAge: 60000 },
    );
    // A los 5 segundos se manda la mejor que haya
    limit = window.setTimeout(() => end('No se encontró tu ubicación. Revisa que esté encendida.'), 5000);
  };
  tool(ICONS.pin, 'Ubicación', () => {
    const to = hud.chatTarget;
    openTray('place', [['Enviar mi ubicación', () => locate(to)]]);
  });
}
