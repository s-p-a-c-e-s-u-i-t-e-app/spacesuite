const USER_KEY = 'spacesuite_user_v2';
const CHAT_SETTINGS_KEY = 'spacesuite_chat_settings_v1';
const PREFS_KEY = 'ss-pf';

export const DEFAULT_CHAT_SETTINGS = {
  opacity: 85,
  fontSize: 'md',
  soundEnabled: true,
  toastEnabled: true,
  accent: 'cobalto',
};

export const ACCENT_TOKENS = {
  cobalto: { label: 'Cobalto' },
  cristal: { label: 'Cristal' },
  perla: { label: 'Perla' },
  linea: { label: 'Línea' },
};

export function loadSuiteUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.name || !parsed.suiteCode || !parsed.suitePass) return null;
    if (!parsed.token || parsed.verified === false) return null;
    return {
      name: parsed.name,
      email: parsed.email || '',
      suiteCode: parsed.suiteCode,
      suitePass: parsed.suitePass,
      plan: parsed.plan || 'Prueba gratis',
      role: parsed.role === 'admin' ? 'admin' : 'user',
      verified: Boolean(parsed.verified),
      token: parsed.token,
    };
  } catch {
    return null;
  }
}

export function saveSuiteUser(user) {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    localStorage.setItem('spacesuite_name', user.name);
  } catch {
    // ignore storage errors
  }
}

export function clearSuiteUser() {
  try {
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}

export function getStoredName(fallback = '') {
  try {
    return localStorage.getItem('spacesuite_name') || fallback;
  } catch {
    return fallback;
  }
}

export function setStoredName(name) {
  const clean = String(name || '').trim().slice(0, 32);
  if (!clean) return;
  try {
    localStorage.setItem('spacesuite_name', clean);
    const raw = localStorage.getItem(USER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        parsed.name = clean;
        localStorage.setItem(USER_KEY, JSON.stringify(parsed));
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('spacesuite:name_updated', { detail: { name: clean } }));
    }
  } catch {
    // ignore
  }
}


export function normalizeRoomCode(raw) {
  let str = String(raw || '').trim();
  if (!str) return '';
  try {
    if (str.includes('://') || str.includes('?')) {
      const parsed = new URL(str, typeof window !== 'undefined' ? window.location.origin : 'https://spacesuite.pages.dev');
      const qp = parsed.searchParams.get('room');
      if (qp) str = qp;
      else if (parsed.pathname) str = parsed.pathname;
    }
  } catch {
    // ignore URL parse errors
  }
  str = str
    .replace(/^\/?sala\//i, '')
    .replace(/^SS-SALA-/i, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 24);
  return str;
}

// Marca el enlace para que la vista previa use la portada de ese botón
export function tagShareLink(link, reason, via) {
  try {
    const url = new URL(link);
    url.searchParams.set('s', `${reason}.${via}`);
    return url.toString();
  } catch {
    return link;
  }
}

// Copia sin pedir nada. El teléfono solo lo permite justo al tocar un botón.
export function autoCopy(text) {
  try {
    return navigator.clipboard.writeText(text).then(() => true, () => false);
  } catch {
    return Promise.resolve(false);
  }
}

export function buildRoomInviteUrl(code, pass, mode = null) {
  const cleanCode = normalizeRoomCode(code) || String(code || '').trim().toUpperCase();
  const url = new URL(window.location.origin + '/');
  url.searchParams.set('room', cleanCode);
  if (pass) url.searchParams.set('p', String(pass).trim().toUpperCase());
  if (mode) url.searchParams.set('m', mode === 'normal' ? 'normal' : 'broadcast');
  return url.toString();
}

export function getRoomFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const r = params.get('room');
    const p = params.get('p');
    const m = params.get('m');
    const mode = m === 'normal' ? 'normal' : m === 'broadcast' ? 'broadcast' : undefined;
    if (r && r.trim()) {
      const code = normalizeRoomCode(r);
      const pass = p ? p.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : undefined;
      if (code) return { code, pass, mode };
    }
    const pathMatch = /^\/sala\/([A-Za-z0-9-]+)\/?$/i.exec(window.location.pathname);
    if (pathMatch) {
      const code = normalizeRoomCode(pathMatch[1]);
      const pass = p ? p.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : undefined;
      if (code) return { code, pass, mode };
    }
    const hash = window.location.hash.replace(/^#/, '').trim();
    if (hash) {
      const match = /^sala-([A-Za-z0-9-]+)(?:\.([A-Za-z0-9]+))?$/i.exec(hash);
      if (match) {
        const code = normalizeRoomCode(match[1]);
        const pass = match[2] ? match[2].toUpperCase() : undefined;
        if (code) return { code, pass, mode };
      }
    }
  } catch {
    // ignore URL errors
  }
  return null;
}

export function loadChatSettings() {
  try {
    const raw = localStorage.getItem(CHAT_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_CHAT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      opacity:
        typeof parsed.opacity === 'number'
          ? Math.min(85, Math.max(20, Math.round(parsed.opacity)))
          : DEFAULT_CHAT_SETTINGS.opacity,
      fontSize:
        parsed.fontSize === 'sm' || parsed.fontSize === 'md' || parsed.fontSize === 'lg'
          ? parsed.fontSize
          : DEFAULT_CHAT_SETTINGS.fontSize,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_CHAT_SETTINGS.soundEnabled,
      toastEnabled:
        typeof parsed.toastEnabled === 'boolean'
          ? parsed.toastEnabled
          : DEFAULT_CHAT_SETTINGS.toastEnabled,
      accent:
        Object.hasOwn(ACCENT_TOKENS, parsed.accent)
          ? parsed.accent
          : DEFAULT_CHAT_SETTINGS.accent,
    };
  } catch {
    return { ...DEFAULT_CHAT_SETTINGS };
  }
}

export function saveChatSettings(settings) {
  try {
    localStorage.setItem(CHAT_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      snd: typeof parsed.snd === 'boolean' ? parsed.snd : true,
      vib: typeof parsed.vib === 'boolean' ? parsed.vib : true,
      volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(100, parsed.volume)) : 80,
      orientation: ['auto', 'landscape', 'portrait'].includes(parsed.orientation) ? parsed.orientation : 'auto',
    };
  } catch {
    return { snd: true, vib: true, volume: 80, orientation: 'auto' };
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...prefs, ntf: true }));
  } catch {
    // ignore
  }
}

export function getStoredAvatar(fallback = '') {
  try {
    return localStorage.getItem('spacesuite_avatar') || fallback;
  } catch {
    return fallback;
  }
}

export function setStoredAvatar(dataUrl) {
  try {
    if (dataUrl) {
      localStorage.setItem('spacesuite_avatar', dataUrl);
    } else {
      localStorage.removeItem('spacesuite_avatar');
    }
  } catch {
    // ignore
  }
}


