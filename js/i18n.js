// Idioma ES / EN. Español es el original; en inglés se traducen los textos conocidos al dibujarse.
const KEY = 'spacesuite_lang';
let lang = 'es';
try { lang = localStorage.getItem(KEY) || 'es'; } catch (_) {}

const FLAG_ES = '<svg viewBox="0 0 30 20" aria-hidden="true"><path fill="#006847" d="M0 0h10v20H0z"/><path fill="#fff" d="M10 0h10v20H10z"/><path fill="#ce1126" d="M20 0h10v20H20z"/><circle cx="15" cy="10" r="2.6" fill="#8a6d3b"/></svg>';
const FLAG_EN = `<svg viewBox="0 0 30 20" aria-hidden="true"><path fill="#fff" d="M0 0h30v20H0z"/>${[0, 2, 4, 6, 8, 10, 12].map((i) => `<path fill="#b22234" d="M0 ${(i * 20) / 13}h30v${20 / 13}H0z"/>`).join('')}<path fill="#3c3b6e" d="M0 0h13v${140 / 13}H0z"/>${[2, 5.4, 8.6].map((y) => [2, 5, 8, 11].map((x) => `<circle cx="${x}" cy="${y}" r=".75" fill="#fff"/>`).join('')).join('')}</svg>`;

const EN = {
  'SALAS DE VIDEO PRIVADAS · SOLO +18': 'PRIVATE VIDEO ROOMS · 18+ ONLY',
  'ENTRAR →': 'ENTER →', 'INSTALAR': 'INSTALL', 'INVITAR': 'INVITE', 'CERRAR SESIÓN': 'SIGN OUT', 'CONTINUAR': 'CONTINUE',
  'Solo +18 ·': '18+ only ·', 'Términos y condiciones': 'Terms and conditions', 'Privacidad': 'Privacy', 'Aviso de privacidad': 'Privacy notice',
  'Tengo 18 años o más. Leí y acepto los': 'I am 18 or older. I have read and accept the', 'y el': 'and the',
  'Video privado HD': 'Private HD video', 'Unirse con código': 'Join with a code', 'Instalar App': 'Install app', 'Instalar app': 'Install app', 'Acceso directo': 'Shortcut',
  'Entrar a mi SUITE': 'Enter my SUITE', 'Entra a tu SUITE': 'Sign in to your SUITE', 'Un toque con tu cuenta de Google. Sin contraseñas nuevas.': 'One tap with your Google account. No new passwords.',
  'Continuar con Google': 'Continue with Google', 'Conectando…': 'Connecting…', 'Volver': 'Back', 'Atrás': 'Back',
  'Nueva SUITE': 'New SUITE', 'Unirse': 'Join', 'Tu llave': 'Your key', 'Mi Suite': 'My Suite', 'Comparte la app': 'Share the app',
  'Poner o cambiar mi foto': 'Add or change my photo', 'Pon tu foto, tu gente quiere verte': 'Add your photo, your people want to see you', 'Te ves muy bien · ver mi perfil': 'Looking good · view my profile',
  'Antes de entrar': 'Before you join', 'Tu nombre en la sala': 'Your name in the room', 'Entrar a la sala': 'Join the room', 'Clave de la SUITE (si tiene)': 'SUITE passcode (if any)',
  'Micro': 'Mic', 'Cámara': 'Camera', 'Invitar': 'Invite', 'Chat': 'Chat', 'Ajustes': 'Settings', 'Salir': 'Leave', 'Pantalla': 'Screen', 'Transmitir': 'Broadcast', 'Detener': 'Stop',
  'Cuadrícula': 'Grid', 'Destacado': 'Spotlight', 'Panorama': 'Panorama', 'Reacciones': 'Reactions',
  'Un toque: botones · Dos: barra · Desliza: cambia la vista': 'One tap: buttons · Two: bar · Swipe: change view',
  'Ajustes de la sala': 'Room settings', 'Tu pantalla, tu sala y quién entra.': 'Your screen, your room and who gets in.',
  'Sala': 'Room', 'Anfitrión': 'Host', 'Modo de vista': 'View mode', 'Orientación': 'Orientation', 'Auto': 'Auto', 'Horizontal': 'Landscape', 'Vertical': 'Portrait',
  'Video': 'Video', 'Llenar el cuadro': 'Fill the frame', 'Se ve sin bordes negros': 'No black borders', 'Modo espejo': 'Mirror mode', 'Voltear cámara': 'Flip camera', 'Subtítulos': 'Captions', 'Envía una a toda la sala': 'Send one to the whole room',
  'Participantes': 'Participants', 'WhatsApp, Telegram, X y más': 'WhatsApp, Telegram, X and more', 'Copiar enlace': 'Copy link', 'Quien lo abra entra a esta sala': 'Anyone who opens it joins this room', 'Copiar código': 'Copy code',
  'Pantalla, videos o fotos': 'Screen, videos or photos', 'Sonido y conexión': 'Sound and connection', 'Sonidos y avisos': 'Sounds and alerts', 'En silencio': 'Muted', 'Activos': 'On',
  'Reconectar cámara y micrófono': 'Reconnect camera and mic', 'Si dejaron de verte u oírte': 'If they stopped seeing or hearing you', 'Prueba de sonido': 'Sound test', 'Si no se oyen en la llamada': 'If you cannot hear each other',
  'Nadie esperando': 'No one waiting', 'Aquí aparece quien pida entrar': 'Join requests appear here', 'Puerta': 'Door', 'Sala de espera': 'Waiting room', 'Tú apruebas cada entrada': 'You approve each entry',
  'Cerrar la puerta': 'Lock the door', 'Abierta': 'Open', 'Cerrada': 'Locked', 'Moderar participantes': 'Moderate participants', 'Dar escenario o sacar a alguien': 'Give the stage or remove someone',
  'Compartir app': 'Share app', 'COMPARTIR APP': 'SHARE APP', 'Tú abres la puerta.': 'You open the door.', 'Tu llave al acceso privado': 'Your key to private access',
  'Cerrar': 'Close', 'Admitir': 'Admit', 'Actualizar app': 'Update app',
};
// Textos con una parte que cambia
const RULES = [
  [/^Sala ([A-Z0-9-]+)$/, 'Room $1'], [/^Tu Suite · /, 'Your Suite · '], [/^(\d+) de (\d+)$/, '$1 of $2'],
  [/ \(Tú\)/, ' (You)'], [/ · sin mic$/, ' · mic off'], [/^↻ Actualizar app/, '↻ Update app'], [/^Clave (.+) · toca para copiar$/, 'Passcode $1 · tap to copy'],
];
// Lo que escriben las personas no se traduce
const SKIP = 'script, style, textarea, .msg, .chat-msg, #chat-messages, [data-no-i18n]';

function tr(s) {
  const t = s.replace(/\s+/g, ' ').trim();
  if (!t) return s;
  let out = Object.hasOwn(EN, t) ? EN[t] : t;
  if (out === t) for (const [re, to] of RULES) out = out.replace(re, to);
  return out === t ? s : s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0];
}

function apply(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.parentElement?.closest(SKIP)) continue;
    const v = tr(n.nodeValue);
    if (v !== n.nodeValue) { if (n.parentElement) n.parentElement.dataset.es = n.nodeValue.trim(); n.nodeValue = v; }
  }
  root.querySelectorAll('[placeholder], [aria-label]').forEach((el) => {
    for (const a of ['placeholder', 'aria-label']) {
      const v = el.getAttribute(a);
      if (v && tr(v) !== v) el.setAttribute(a, tr(v));
    }
  });
}

function addSwitch() {
  const host = document.getElementById('landing-screen');
  if (!host || document.getElementById('ss-lang')) return;
  const box = document.createElement('div');
  box.id = 'ss-lang';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Idioma / Language');
  box.dataset.noI18n = '';
  box.innerHTML = [['es', FLAG_ES, 'ES', 'Español'], ['en', FLAG_EN, 'EN', 'English']]
    .map(([k, flag, short, name]) => `<button type="button" data-lang="${k}" aria-pressed="${lang === k}" aria-label="${name}">${flag}<span>${short}</span></button>`)
    .join('');
  box.addEventListener('click', (e) => {
    const k = e.target.closest('[data-lang]')?.dataset.lang;
    if (!k || k === lang) return;
    try { localStorage.setItem(KEY, k); } catch (_) {}
    location.reload();
  });
  host.appendChild(box);
}

addSwitch();
if (lang === 'en') {
  document.documentElement.lang = 'en';
  apply(document.body);
  new MutationObserver(() => apply(document.body)).observe(document.body, { childList: true, subtree: true, characterData: true });
}
