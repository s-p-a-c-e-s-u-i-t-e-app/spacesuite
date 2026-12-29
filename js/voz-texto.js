// Dictado y traducción, compartidos por el chat y SUPER KEY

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
  const before = field.value.trim() ? `${field.value.trim()} ` : '';
  let heard = false;
  let failed = false;
  // La llamada y el dictado no pueden usar el micrófono a la vez: se presta mientras dictas
  window.__ssMic?.hold();
  const rec = new Speech();
  rec.lang = uiLang() === 'en' ? 'en-US' : 'es-MX';
  rec.interimResults = true;
  rec.continuous = true;
  let quiet = window.setTimeout(() => rec.stop(), 8000);
  rec.onresult = (e) => {
    heard = true;
    field.value = (before + Array.from(e.results, (r) => r[0].transcript).join('')).slice(0, 500);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    window.clearTimeout(quiet);
    quiet = window.setTimeout(() => rec.stop(), 4000);
  };
  rec.onerror = (e) => {
    if (e.error === 'aborted') return;
    failed = true;
    onHelp(ERRORS[e.error] || `No pude escucharte. ${KEYBOARD}`);
  };
  const done = () => {
    window.clearTimeout(quiet);
    window.__ssMic?.release();
    onState(false);
  };
  rec.onend = () => {
    if (!heard && !failed) onHelp(`No llegó ninguna palabra. ${KEYBOARD}`);
    done();
  };
  try {
    rec.start();
  } catch {
    onHelp(`No se pudo iniciar el dictado. ${KEYBOARD}`);
    done();
    return null;
  }
  onState(true);
  return () => {
    heard = true;
    rec.stop();
  };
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
