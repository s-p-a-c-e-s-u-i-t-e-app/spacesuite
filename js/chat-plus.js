// Chat interactivo: deslizar para responder, doble toque para reaccionar, dictado y ubicación
import { iconReaction } from './icons.js';

const KINDS = ['heart', 'spark', 'pulse', 'orbit', 'toast'];

function statusHtml(m, selfId) {
  if (m.fromPeerId !== selfId) return '';
  const n = m.seenBy?.length || 0;
  const text = !n ? '✓ Enviado' : m.toPeerId || n === 1 ? '✓✓ Visto' : `✓✓ Visto por ${n}`;
  return `<i class="msg-status">${text}</i>`;
}

export function messageExtrasHtml(m, selfId) {
  const safe = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const quote = m.replyTo ? `<em class="msg-quote">${safe(m.replyTo.name)}: ${safe(m.replyTo.text)}</em>` : '';
  const chips = Object.entries(m.reactions || {})
    .filter(([k]) => KINDS.includes(k))
    .map(([k, who]) => `<button type="button" class="rx-chip ${who.includes(selfId) ? 'on' : ''}" data-rk="${k}">${iconReaction(k)}${who.length}</button>`)
    .join('');
  return `${quote}${chips ? `<div class="rx-row">${chips}</div>` : ''}${statusHtml(m, selfId)}`;
}

export function initChatPlus(hud) {
  const { msgsEl: list, formEl: form, inputEl: input } = hud;
  const make = (tag, cls, html = '') => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });

  const bar = make('div', 'reply-bar', '<span></span><button type="button" aria-label="Cancelar respuesta">✕</button>');
  bar.hidden = true;
  const tools = make('div', 'chat-tools');
  form.before(bar, tools);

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
    picker = make('div', 'rx-pick', KINDS.map((k) => `<button type="button" data-rk="${k}" aria-label="${k}">${iconReaction(k)}</button>`).join(''));
    const m = hud.messages.find((x) => x.id === el.dataset.mid);
    if (!m || m.deleted) return closePicker();
    if (m.fromPeerId === hud.selfPeerId) {
      const del = make('button', 'rx-del', 'Eliminar para todos');
      del.type = 'button';
      del.onclick = (e) => {
        e.stopPropagation();
        if (!del.dataset.ok) { del.dataset.ok = '1'; del.textContent = 'Toca otra vez para eliminar'; return; }
        hud.onDelete?.(m.id);
        closePicker();
      };
      picker.append(del);
    }
    el.append(picker);
    picker.scrollIntoView({ block: 'nearest' });
  };

  let last = { el: null, at: 0 };
  let drag = null;
  list.addEventListener('click', (e) => {
    const el = e.target.closest('[data-mid]');
    const rk = e.target.closest('[data-rk]');
    if (rk && el) { hud.onReact?.(el.dataset.mid, rk.dataset.rk); closePicker(); return; }
    if (!el || e.target.closest('a')) return closePicker();
    if (last.el === el && Date.now() - last.at < 350) openPicker(el);
    last = { el, at: Date.now() };
  });
  list.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-mid]');
    if (el) drag = { el, x: e.clientX, y: e.clientY, dx: 0 };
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

  const tool = (label, fn) => {
    const b = make('button', 'chat-tool', label);
    b.type = 'button';
    b.onclick = () => fn(b);
    tools.append(b);
  };

  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Speech) {
    let rec = null;
    tool('Dictar', (b) => {
      if (rec) return rec.stop();
      const base = input.value ? `${input.value.trim()} ` : '';
      rec = new Speech();
      rec.lang = 'es-MX';
      rec.interimResults = true;
      rec.onresult = (e) => { input.value = (base + [...e.results].map((r) => r[0].transcript).join('')).slice(0, 500); };
      rec.onend = () => { rec = null; b.textContent = 'Dictar'; };
      try { rec.start(); b.textContent = 'Escuchando…'; } catch { rec = null; }
    });
    form.addEventListener('submit', () => rec?.abort());
  }

  // Dos toques para no mandar la ubicación por accidente
  let armed = 0;
  let reset = null;
  tool('Ubicación', (b) => {
    if (Date.now() - armed > 4000) {
      armed = Date.now();
      b.textContent = 'Toca otra vez para enviar';
      reset = setTimeout(() => { b.textContent = 'Ubicación'; }, 4000);
      return;
    }
    armed = 0;
    clearTimeout(reset);
    const to = hud.chatTarget;
    b.textContent = 'Buscando…';
    if (!navigator.geolocation) return void (b.textContent = 'No disponible');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        hud.onSend(`Mi ubicación: https://maps.google.com/?q=${coords.latitude.toFixed(5)},${coords.longitude.toFixed(5)}`, to);
        b.textContent = 'Ubicación';
      },
      () => {
        b.textContent = 'Sin permiso de ubicación';
        reset = setTimeout(() => { b.textContent = 'Ubicación'; }, 4000);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  });
}
