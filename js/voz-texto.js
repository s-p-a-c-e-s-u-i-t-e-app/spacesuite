// Dictado y traducción, compartidos por el chat y KI

const KEYBOARD = 'Si no escribe, usa el micrófono de tu teclado.';
const ERRORS = {
  'not-allowed': 'Permite el micrófono en tu teléfono para dictar.',
  'service-not-allowed': `Este teléfono no permite dictar aquí. ${KEYBOARD}`,
  'audio-capture': `El micrófono está ocupado. ${KEYBOARD}`,
  network: 'Para dictar se necesita internet.',
  'no-speech': 'No te oí. Toca Dictar y habla otra vez.',
};

export const uiLang = () => {
  try {
    return localStorage.getItem('spacesuite_lang') === 'en' ? 'en' : 'es';
  } catch {
    return 'es';
  }
};

// Escribe en "field" lo que se habla. Devuelve la función para detener (o null si no se puede).
export function dictate(field, { onState, onHelp }) {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    onHelp(`Este teléfono no permite dictar aquí. ${KEYBOARD}`);
    return null;
  }
  // La llamada y el dictado no pueden usar el micrófono a la vez: se presta mientras dictas
  window.__ssMic?.hold();
  // En Android el modo continuo repite palabras: se escucha por frases y se vuelve a abrir
  const android = /Android/i.test(navigator.userAgent);
  const hint = field.placeholder;
  let text = field.value.trim();
  let rec = null;
  let heard = false;
  let stopped = false;
  let busyTries = 0;
  let quiet = 0;
  let closed = false;
  const join = (more) => [text, more.trim()].filter(Boolean).join(' ').slice(0, 500);
  const stop = () => {
    stopped = true;
    if (rec) rec.stop();
    else done();
  };
  const wait = (ms) => {
    window.clearTimeout(quiet);
    quiet = window.setTimeout(stop, ms);
  };
  const done = () => {
    if (closed) return;
    closed = true;
    window.clearTimeout(quiet);
    field.placeholder = hint;
    window.__ssMic?.release();
    onState(false);
  };
  const listen = () => {
    if (stopped) return done();
    let phrase = '';
    let retry = false;
    rec = new Speech();
    rec.lang = uiLang() === 'en' ? 'en-US' : 'es-MX';
    rec.interimResults = true;
    rec.continuous = !android;
    rec.onresult = (e) => {
      heard = true;
      phrase = Array.from(e.results, (r) => r[0].transcript).join(android ? ' ' : '');
      field.value = join(phrase);
      field.dispatchEvent(new Event('input', { bubbles: true }));
      wait(6000);
    };
    rec.onerror = (e) => {
      if (e.error === 'aborted' || e.error === 'no-speech') return;
      // El micrófono de la llamada tarda un instante en soltarse: se reintenta
      if (e.error === 'audio-capture' && busyTries < 2) {
        busyTries += 1;
        retry = true;
        return;
      }
      stopped = true;
      onHelp(ERRORS[e.error] || `No pude escucharte. ${KEYBOARD}`);
    };
    rec.onend = () => {
      text = join(phrase);
      if (!stopped) return void window.setTimeout(listen, retry ? 400 : 60);
      if (!heard) onHelp(`No llegó ninguna palabra. ${KEYBOARD}`);
      done();
    };
    try {
      rec.start();
    } catch {
      stopped = true;
      onHelp(`No se pudo iniciar el dictado. ${KEYBOARD}`);
      done();
    }
  };
  listen();
  if (closed) return null;
  field.placeholder = 'Escuchando… habla';
  wait(8000);
  onState(true);
  return stop;
}

// Servicio externo gratuito (MyMemory). Devuelve el texto traducido o lanza el motivo.
export async function translate(text, to) {
  let data;
  try {
    const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 480))}&langpair=Autodetect|${encodeURIComponent(to)}`);
    data = await res.json();
  } catch {
    throw new Error('No se pudo traducir ahora. Intenta más tarde.');
  }
  const result = data?.responseData?.translatedText;
  if (/DISTINCT LANGUAGES/i.test(String(data?.responseDetails || result || ''))) throw new Error('El texto ya está en ese idioma.');
  if (Number(data?.responseStatus) !== 200 || !result) throw new Error('No se pudo traducir ahora. Intenta más tarde.');
  return result;
}
