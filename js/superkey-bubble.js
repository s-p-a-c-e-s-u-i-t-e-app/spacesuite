// SUPER KEY flotante: acompaña en toda la videollamada sin cambiar de pantalla.
// Solo usa recursos sin costo: dictado del navegador, almacenamiento del teléfono y el chat de la sala.

const PHRASES_KEY = 'spacesuite_phrases_v1';
const BADGES = ['Alma de la sala', 'Rey de la noche', 'Favorito', 'Leyenda'];
const BADGE_RE = /^✦ INSIGNIA «(.{1,30})» para (.{1,40})$/;
const LANGS = [['es', 'Español'], ['en', 'Inglés'], ['pt', 'Portugués'], ['fr', 'Francés'], ['it', 'Italiano'], ['de', 'Alemán']];

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  key: svg('<circle cx="8" cy="14" r="4"/><path d="m11 11 8-8m-3 3 3 3m-6 0 2 2"/>'),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  list: svg('<path d="M6 3h12v18l-6-4-6 4z"/>'),
  globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
  medal: svg('<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/>'),
  show: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="m10 8 5 2-5 2zM8 20h8"/>'),
  ask: svg('<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l1.9-5.7A8.4 8.4 0 1 1 21 11.5z"/>'),
  out: svg('<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M17 11h5"/>'),
};

function loadPhrases() {
  try {
    const list = JSON.parse(localStorage.getItem(PHRASES_KEY) || 'null');
    if (Array.isArray(list)) return list.filter((x) => typeof x === 'string').slice(0, 20);
  } catch (_) {}
  return ['¡Hola a todos!', 'Ahora regreso', '¿Me escuchan?'];
}

function savePhrases(list) {
  try {
    localStorage.setItem(PHRASES_KEY, JSON.stringify(list.slice(0, 20)));
  } catch (_) {}
}

export class SuperKeyBubble {
  constructor(root, { send, show, ask, moderate, toast }) {
    this.api = { send, show, ask, moderate, toast };
    this.state = null;
    this.view = null;
    this.lastMsgId = null;
    this.draft = '';

    this.el = document.createElement('div');
    this.el.id = 'skb';
    this.el.hidden = true;
    this.el.innerHTML = `
      <button type="button" class="skb-orb" aria-label="Abrir SUPER KEY" aria-expanded="false">${ICONS.key}</button>
      <div class="skb-panel" hidden></div>
      <div class="skb-badge" hidden aria-live="polite"></div>`;
    root.appendChild(this.el);
    this.orb = this.el.querySelector('.skb-orb');
    this.panel = this.el.querySelector('.skb-panel');
    this.badge = this.el.querySelector('.skb-badge');
    this._bindDrag();
    this.panel.addEventListener('click', (e) => this._onClick(e));
    this.panel.addEventListener('submit', (e) => this._onSubmit(e));
    this.el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') this.close();
    });
  }

  // Se llama con cada cambio de la sala
  update(state, { hidden = false } = {}) {
    this.state = state;
    const selfId = state.self?.peerId;
    const inside = (state.peers || []).some((p) => p.peerId === selfId);
    this.el.hidden = hidden || !inside;
    if (this.el.hidden) this.close();

    const msgs = state.messages || [];
    const last = msgs[msgs.length - 1];
    const lastId = last?.id ?? '';
    if (this.lastMsgId !== null && lastId && lastId !== this.lastMsgId) {
      const m = BADGE_RE.exec(last.text || '');
      if (m && !last.toPeerId) this._celebrate(m[1], m[2], last.fromName);
    }
    this.lastMsgId = lastId;
  }

  _celebrate(title, name, from) {
    this.badge.innerHTML = `${ICONS.medal}<b>${esc(name)}</b><span>${esc(title)}</span><small>de ${esc(from || 'la sala')}</small>`;
    this.badge.hidden = false;
    window.clearTimeout(this._badgeTimer);
    this._badgeTimer = window.setTimeout(() => (this.badge.hidden = true), 4200);
  }

  _bindDrag() {
    let start = null;
    let moved = false;
    this.orb.addEventListener('pointerdown', (e) => {
      const r = this.orb.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
      moved = false;
      this.orb.setPointerCapture?.(e.pointerId);
    });
    this.orb.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 24) return;
      moved = true;
      const maxY = window.innerHeight - 150;
      this.orb.style.left = `${Math.min(window.innerWidth - 52, Math.max(4, start.left + dx))}px`;
      this.orb.style.top = `${Math.min(maxY, Math.max(62, start.top + dy))}px`;
      this.orb.style.right = 'auto';
    });
    const toggle = () => {
      if (this.view) this.close();
      else this.open('home');
    };
    this.orb.addEventListener('pointerup', () => {
      if (!start) return;
      if (moved) {
        // Se pega a la orilla más cercana para no tapar rostros
        const r = this.orb.getBoundingClientRect();
        const leftSide = r.left + r.width / 2 < window.innerWidth / 2;
        this.orb.style.left = leftSide ? '6px' : 'auto';
        this.orb.style.right = leftSide ? 'auto' : '6px';
      } else toggle();
      start = null;
    });
    this.orb.addEventListener('pointercancel', () => {
      start = null;
    });
    // El toque ya se atendió arriba; aquí solo entra el teclado
    this.orb.addEventListener('click', (e) => {
      if (e.detail === 0) toggle();
    });
  }

  open(view) {
    this._stopDictation();
    this.view = view;
    this.panel.hidden = false;
    this.orb.setAttribute('aria-expanded', 'true');
    this._render();
  }

  close() {
    this._stopDictation();
    this.view = null;
    if (this.panel) {
      this.panel.hidden = true;
      this.panel.innerHTML = '';
      this.orb.setAttribute('aria-expanded', 'false');
    }
  }

  destroy() {
    this.close();
    window.clearTimeout(this._badgeTimer);
    this.el.remove();
  }

  _head(title) {
    return `<header><button type="button" data-v="home" aria-label="Volver">‹</button><b>${title}</b><button type="button" data-v="close" aria-label="Cerrar">×</button></header>`;
  }

  _render() {
    const isHost = this.state?.self?.role === 'host';
    const tile = (v, icon, label) => `<button type="button" class="skb-tile" data-v="${v}">${icon}<span>${label}</span></button>`;
    if (this.view === 'home') {
      this.panel.innerHTML = `
        <header><i></i><b>SUPER KEY</b><button type="button" data-v="close" aria-label="Cerrar">×</button></header>
        <div class="skb-grid">
          ${tile('dictate', ICONS.mic, 'Dictar')}
          ${tile('phrases', ICONS.list, 'Frases')}
          ${tile('translate', ICONS.globe, 'Traducir')}
          ${tile('badges', ICONS.medal, 'Insignia')}
          ${tile('show', ICONS.show, 'Mostrar')}
          ${tile('ask', ICONS.ask, 'Preguntar')}
          ${isHost ? tile('moderate', ICONS.out, 'Expulsar') : ''}
        </div>`;
    } else if (this.view === 'dictate') {
      this.panel.innerHTML = `${this._head('Dictar')}
        <form data-f="send"><textarea name="text" rows="3" maxlength="500" placeholder="Habla y aquí aparece tu mensaje"></textarea>
        <div class="skb-row"><button type="button" data-a="listen">Hablar</button><button type="submit" class="skb-go">Enviar</button></div></form>`;
      this._startDictation();
    } else if (this.view === 'phrases') {
      const list = loadPhrases();
      this.panel.innerHTML = `${this._head('Frases guardadas')}
        <ul>${list
          .map((t, i) => `<li><button type="button" data-a="say" data-i="${i}">${esc(t)}</button><button type="button" data-a="del" data-i="${i}" aria-label="Borrar frase">×</button></li>`)
          .join('')}</ul>
        <form data-f="add" class="skb-row"><input name="text" maxlength="120" placeholder="Nueva frase" autocomplete="off" /><button type="submit" class="skb-go">Guardar</button></form>`;
    } else if (this.view === 'translate') {
      const selfId = this.state?.self?.peerId;
      const last = [...(this.state?.messages || [])].reverse().find((m) => m.fromPeerId !== selfId && !BADGE_RE.test(m.text || ''));
      this.panel.innerHTML = `${this._head('Traducir')}
        <form data-f="translate"><textarea name="text" rows="2" maxlength="400" placeholder="Escribe o pega un texto">${esc(last?.text || '')}</textarea>
        <div class="skb-row"><select name="to" aria-label="Idioma">${LANGS.map(([c, n]) => `<option value="${c}">${n}</option>`).join('')}</select><button type="submit" class="skb-go">Traducir</button></div></form>
        <p class="skb-out" hidden></p><div class="skb-row" data-r hidden><button type="button" data-a="send-out">Enviar traducción</button></div>
        <small>El texto se traduce con un servicio externo gratuito (MyMemory).</small>`;
    } else if (this.view === 'badges') {
      const selfId = this.state?.self?.peerId;
      const others = (this.state?.peers || []).filter((p) => p.peerId !== selfId);
      this.panel.innerHTML = `${this._head('Dar insignia')}
        ${
          others.length
            ? `<form data-f="badge"><select name="who" aria-label="Para quién">${others.map((p) => `<option>${esc(p.name)}</option>`).join('')}</select>
               <div class="skb-badges">${BADGES.map((b) => `<button type="submit" name="title" value="${b}">${b}</button>`).join('')}</div></form>`
            : '<p>Cuando entre alguien más podrás darle una insignia.</p>'
        }`;
    }
  }

  _onClick(e) {
    const v = e.target.closest('[data-v]')?.dataset.v;
    if (v) {
      if (v === 'close') return this.close();
      if (v === 'show' || v === 'ask' || v === 'moderate') {
        this.close();
        return this.api[v]();
      }
      return this.open(v);
    }
    const btn = e.target.closest('[data-a]');
    if (!btn) return;
    const list = loadPhrases();
    const i = Number(btn.dataset.i);
    if (btn.dataset.a === 'listen') this._startDictation();
    else if (btn.dataset.a === 'say' && list[i]) this._send(list[i]);
    else if (btn.dataset.a === 'del') {
      list.splice(i, 1);
      savePhrases(list);
      this._render();
    } else if (btn.dataset.a === 'send-out') {
      this._send(this.panel.querySelector('.skb-out').textContent);
    }
  }

  _onSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const kind = form.dataset.f;
    const text = (form.elements.text?.value || '').trim();
    if (kind === 'send' && text) this._send(text);
    else if (kind === 'add' && text) {
      savePhrases([text, ...loadPhrases()]);
      this._render();
    } else if (kind === 'translate' && text) this._translate(text, form.elements.to.value);
    else if (kind === 'badge' && e.submitter) {
      this._send(`✦ INSIGNIA «${e.submitter.value}» para ${form.elements.who.value.slice(0, 40)}`);
    }
  }

  _send(text) {
    this.api.send(text);
    this.api.toast('Enviado al chat');
    this.close();
  }

  async _translate(text, to) {
    const out = this.panel.querySelector('.skb-out');
    const row = this.panel.querySelector('[data-r]');
    out.hidden = false;
    row.hidden = true;
    out.textContent = 'Traduciendo…';
    try {
      const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=Autodetect|${encodeURIComponent(to)}`);
      const data = await res.json();
      const result = data?.responseData?.translatedText;
      if (/DISTINCT LANGUAGES/i.test(String(data?.responseDetails || result || ''))) {
        out.textContent = 'El texto ya está en ese idioma. Elige otro y vuelve a tocar Traducir.';
        return;
      }
      if (!res.ok || Number(data?.responseStatus) !== 200 || !result) throw new Error('sin traducción');
      out.textContent = result;
      row.hidden = false;
    } catch (_) {
      out.textContent = 'No se pudo traducir ahora. Intenta más tarde.';
    }
  }

  _startDictation() {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const area = this.panel.querySelector('textarea');
    if (!area) return;
    if (!Rec) {
      area.placeholder = 'Este teléfono no permite dictar aquí. Usa el micrófono de tu teclado.';
      return;
    }
    this._stopDictation();
    const rec = new Rec();
    const before = area.value ? `${area.value.trim()} ` : '';
    rec.lang = 'es-MX';
    rec.interimResults = true;
    rec.onresult = (ev) => {
      area.value = before + Array.from(ev.results, (r) => r[0].transcript).join('');
    };
    rec.onerror = () => {
      area.placeholder = 'No pude escucharte. Toca Hablar o usa el micrófono de tu teclado.';
    };
    try {
      rec.start();
      this._rec = rec;
    } catch (_) {}
  }

  _stopDictation() {
    if (!this._rec) return;
    try {
      this._rec.onresult = null;
      this._rec.abort();
    } catch (_) {}
    this._rec = null;
  }
}
