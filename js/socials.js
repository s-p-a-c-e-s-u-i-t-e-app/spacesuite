// Mis redes: lo que cada quien escribe y decide mostrar en su video.
import { iconShareTarget } from './icons.js';
import { loadSuiteUser } from './identity.js';

// Para sumar NEXO: agregarlo aquí y en functions/_shared/socials.ts cuando tenga enlace de perfil
const NETS = [
  { key: 'x', name: 'X', icon: 'x', hint: 'Usuario de X', rule: /^[A-Za-z0-9_]{1,15}$/, url: (v) => `https://x.com/${v}` },
  { key: 'telegram', name: 'Telegram', icon: 'tg', hint: 'Usuario de Telegram', rule: /^[A-Za-z0-9_]{4,32}$/, url: (v) => `https://t.me/${v}` },
  { key: 'whatsapp', name: 'WhatsApp', icon: 'wa', hint: 'WhatsApp con lada (52…)', rule: /^[0-9]{10,15}$/, url: (v) => `https://wa.me/${v}` },
];
const STORE = 'ss_socials';

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(STORE) || '{}') || {};
  } catch {
    return {};
  }
};
let saved = read(); // { values, owner }
let values = saved.values || {};
// Lo guardado es de quien lo escribió: al cerrar sesión o cambiar de cuenta no se usa
const mine = () => ((loadSuiteUser()?.id || '') === (saved.owner || '') ? values : {});
// WhatsApp empieza apagado cada vez: enseña el número a todos los presentes
const shown = { x: true, telegram: true, whatsapp: false };
const listeners = new Set();

const persist = (owner) => {
  saved = { values, owner };
  try {
    localStorage.setItem(STORE, JSON.stringify(saved));
  } catch {
    // queda solo mientras la app está abierta
  }
};

export const onSocialsChange = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function socialsToShare() {
  const out = {};
  for (const n of NETS) if (shown[n.key] && mine()[n.key]) out[n.key] = mine()[n.key];
  return out;
}

const changed = () => {
  document.querySelectorAll('[data-social]').forEach((b) => {
    const on = Boolean(shown[b.dataset.social] && mine()[b.dataset.social]);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  listeners.forEach((fn) => fn());
};

export function socialTogglesHtml() {
  return `<div class="ss-soc-row" role="group" aria-label="Mis redes">${NETS.map((n) => {
    const on = Boolean(shown[n.key] && mine()[n.key]);
    return `<button type="button" class="ss-soc ${on ? 'on' : ''}" data-social="${n.key}" aria-pressed="${on}" aria-label="Mostrar ${n.name}">${iconShareTarget(n.icon)}</button>`;
  }).join('')}</div>`;
}

// Iconos sobre el video de cada persona; se revisa cada valor antes de armar el enlace
export function socialLinksHtml(socials) {
  return NETS.filter((n) => n.rule.test(socials?.[n.key] || ''))
    .map((n) => `<a href="${n.url(socials[n.key])}" target="_blank" rel="noopener noreferrer" aria-label="${n.name}">${iconShareTarget(n.icon)}</a>`)
    .join('');
}

const clean = (key, raw) => {
  let v = String(raw || '').trim();
  if (key === 'whatsapp') {
    v = v.replace(/\D/g, '');
    return v.length === 10 ? `52${v}` : v;
  }
  return v.replace(/^(https?:\/\/)?(www\.)?(x\.com|twitter\.com|t\.me)\//i, '').replace(/^@/, '').replace(/[/?].*$/, '');
};

const auth = (user) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` });

export function openSocialsForm(user) {
  if (document.getElementById('soc-ask')) return;
  const el = document.createElement('div');
  el.id = 'soc-ask';
  const campo = 'flex:1;min-width:0;width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #2a3350;background:#0b101d;color:#fff;font:400 1rem system-ui';
  el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.82)';
  el.innerHTML = `<form role="dialog" aria-modal="true" aria-label="Mis redes" novalidate style="display:grid;gap:12px;width:min(100%,380px);padding:22px;border-radius:22px;background:#04050a;border:1px solid #1f3fd1;color:#fff;font:400 .9rem system-ui">
    <b style="font-size:1.15rem">¿Dónde te encuentran?</b>
    ${NETS.map((n) => `<label style="display:flex;gap:10px;align-items:center"><span style="width:26px;display:flex">${iconShareTarget(n.icon)}</span><input name="${n.key}" maxlength="60" placeholder="${n.hint}" autocapitalize="off" autocomplete="off" inputmode="${n.key === 'whatsapp' ? 'tel' : 'text'}" style="${campo}" /></label>`).join('')}
    <small role="status" style="color:#fca5a5"></small>
    <button type="submit" style="padding:13px;border:0;border-radius:12px;background:#1f3fd1;color:#fff;font:600 1rem system-ui">Listo</button>
    <button type="button" data-later style="padding:8px;border:0;background:none;color:#aab4d0;font:400 .9rem system-ui">Después</button>
  </form>`;
  const form = el.querySelector('form');
  for (const n of NETS) form.elements[n.key].value = mine()[n.key] || '';
  el.querySelector('[data-later]').addEventListener('click', () => el.remove());
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const next = {};
    for (const n of NETS) {
      const v = clean(n.key, form.elements[n.key].value);
      if (!v) continue;
      if (!n.rule.test(v)) {
        el.querySelector('[role="status"]').textContent = `Revisa tu ${n.name}.`;
        return;
      }
      next[n.key] = v;
    }
    if (user?.token) {
      try {
        const res = await fetch('/api/auth/socials', { method: 'POST', headers: auth(user), body: JSON.stringify(next) });
        if (!res.ok) throw new Error('no guardó');
      } catch {
        el.querySelector('[role="status"]').textContent = 'No se pudo guardar. Intenta de nuevo.';
        return;
      }
    }
    values = next;
    persist(user?.id || '');
    el.remove();
    changed();
  });
  document.body.appendChild(el);
}

// Al entrar: trae las redes de la cuenta y, si no hay ninguna, pregunta una sola vez
export async function loadSocials(user, ask = false) {
  if (!user?.token) return;
  try {
    const res = await fetch('/api/auth/socials', { headers: auth(user) });
    if (!res.ok) return;
    values = (await res.json()).socials || {};
    persist(user.id || '');
    changed();
  } catch {
    return;
  }
  if (!ask || Object.keys(values).length) return;
  const key = `ss_social_asked_${user.id || ''}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
  } catch {
    // sin almacenamiento se vuelve a preguntar
  }
  openSocialsForm(user);
}

export function resetWhatsApp() {
  shown.whatsapp = false;
}

// Un solo escucha para los interruptores, estén donde estén
document.addEventListener(
  'click',
  (e) => {
    const b = e.target.closest?.('[data-social], [data-social-edit]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const key = b.dataset.social;
    if (!key || !mine()[key]) return openSocialsForm(loadSuiteUser());
    shown[key] = !shown[key];
    changed();
  },
  true,
);
