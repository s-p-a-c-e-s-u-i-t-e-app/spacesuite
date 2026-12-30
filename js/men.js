// MEN: lista, perfiles, registro del modelo y revisión del dueño
import { menGoogleToken, preloadMenGoogle } from './firebase-client.js';
const $ = (s) => document.querySelector(s);
const EJEMPLOS = [
  ['Diego', 'Tranquilo, de buena plática.'], ['Mateo', 'Relajado y directo.'], ['Adrián', 'Me gusta la charla de noche.'],
  ['Bruno', 'Deportista y bromista.'], ['Elías', 'Sereno; escucho antes de hablar.'], ['Iván', 'Con experiencia y sin prisas.'],
  ['Leo', 'Curioso, me gusta conocer gente.'], ['Andrés', 'Elegante y reservado.'], ['Gael', 'Alegre, siempre con música.'],
];
let adulto = false;
try { adulto = sessionStorage.getItem('men18') === '1'; } catch {}
let reales = [];
let actual = null;
// El código de invitación se guarda: entrar con Google saca de esta página
let invitacion = new URLSearchParams(location.search).get('ref') || '';
try {
  if (invitacion) localStorage.setItem('men_ref', invitacion);
  else invitacion = localStorage.getItem('men_ref') || '';
} catch {}

// Dos sesiones distintas: la de MEN (modelos) y la de SpaceSuite (solo el panel del dueño)
function leer(clave) {
  try { return JSON.parse(localStorage.getItem(clave)) || null; } catch { return null; }
}
let cuenta = leer('men_cuenta');
function guardarCuenta(c) {
  cuenta = c;
  try { c ? localStorage.setItem('men_cuenta', JSON.stringify(c)) : localStorage.removeItem('men_cuenta'); } catch {}
}
let favoritos = new Set(leer('men_fav') || []);
let soloFavoritos = false;

async function api(path = '', body) {
  const headers = {};
  const token = path.startsWith('/admin') ? leer('spacesuite_user_v2')?.token : cuenta?.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`/api/men${path}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) });
  } catch {
    throw new Error('Sin conexión. Inténtalo de nuevo.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'No se pudo. Inténtalo de nuevo.'), { status: res.status });
  return data;
}

// Todo texto de usuarios entra como texto, nunca como HTML
function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter(Boolean));
  return node;
}
const boton = (texto, alTocar, clase = 'b') =>
  el('button', { type: 'button', className: clase, textContent: texto, onclick: async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try { await alTocar(); } finally { b.disabled = false; }
  } });

// Se vuelve a dibujar en el teléfono: pesa poco y pierde la ubicación escondida en la foto
async function comprimir(file, lado = 1280) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [max, q] of [[lado, 0.82], [1080, 0.75], [800, 0.7]]) {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = el('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL('image/jpeg', q);
      if (out.length < 590_000) return out;
    }
    throw new Error('Una foto pesa demasiado.');
  } catch (err) {
    throw new Error(err.message.includes('pesa') ? err.message : 'No se pudo leer una foto. Usa JPG o PNG.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------- Lista y perfil ----------
const clave = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function pintarLista() {
  const busca = clave($('#buscar').value.trim());
  const todos = [
    ...reales.map((p) => ({ id: p.id, href: `#p-${p.id}`, src: `/api/men/photo/${p.photos[0]}`, nombre: p.name, bio: p.bio, ejemplo: false })),
    ...EJEMPLOS.map(([nombre, bio], i) => ({ id: `m${i + 1}`, href: `#m${i + 1}`, src: `/assets/men/m${i + 1}.jpg`, nombre, bio, ejemplo: true })),
  ];
  const vistos = todos.filter((p) => (!soloFavoritos || favoritos.has(p.id)) && clave(`${p.nombre} ${p.bio}`).includes(busca));
  $('#lista .rejilla').replaceChildren(
    ...vistos.map((p) => el('a', { href: p.href }, el('img', { src: p.src, alt: '', loading: 'lazy' }),
      p.ejemplo && el('span', { className: 'tag', textContent: 'Ejemplo' }),
      favoritos.has(p.id) && el('span', { className: 'fav', textContent: '♥' }),
      el('span', { textContent: p.nombre }))),
    ...(busca || soloFavoritos ? [] : [el('a', { href: '#registro', className: 'tu' }, el('b', { textContent: 'Tu foto aquí' }), el('small', { textContent: 'Este espacio es para ti' }))]),
  );
  $('#vacio').textContent = vistos.length ? '' : soloFavoritos ? 'Aún no tienes favoritos.' : 'No encontramos a nadie con esa búsqueda.';
}

$('#buscar').oninput = pintarLista;
for (const [id, valor] of [['#todos', false], ['#favs', true]]) {
  $(id).onclick = () => {
    soloFavoritos = valor;
    $('#todos').classList.toggle('on', !valor);
    $('#favs').classList.toggle('on', valor);
    pintarLista();
  };
}

let enVista = '';
function pintarCorazon() {
  const si = favoritos.has(enVista);
  $('#guardar').classList.toggle('on', si);
  $('#guardar span').textContent = si ? 'Guardado' : 'Guardar';
}
$('#guardar').onclick = () => {
  favoritos.has(enVista) ? favoritos.delete(enVista) : favoritos.add(enVista);
  try { localStorage.setItem('men_fav', JSON.stringify([...favoritos])); } catch {}
  pintarCorazon();
  pintarLista();
};

async function compartir(url, aviso) {
  try {
    if (navigator.share) await navigator.share({ title: 'MEN•SUITE +18', url });
    else { await navigator.clipboard.writeText(url); aviso.textContent = 'Enlace copiado.'; }
  } catch (err) { if (err.name !== 'AbortError') aviso.textContent = `Copia este enlace: ${url}`; }
}
$('#enlace').onclick = () => compartir(`${location.origin}/men/${location.hash}`, $('#msgPerfil'));

function pintarPerfil(n, id) {
  const real = id ? reales.find((p) => p.id === id) : null;
  if (id && !real) { location.replace('#'); return; }
  actual = real;
  enVista = real ? real.id : `m${n}`;
  if (real) api('/view', { id: real.id }).catch(() => {});
  pintarCorazon();
  const fotos = real ? real.photos.map((f) => `/api/men/photo/${f}`) : [`/assets/men/m${n}.jpg`];
  const galeria = $('#fotos');
  galeria.replaceChildren(...fotos.map((src) => el('img', { src, alt: 'Foto del perfil', onclick: () => ampliar(src) })));
  galeria.scrollLeft = 0;
  $('#puntos').replaceChildren(...(fotos.length > 1 ? fotos.map((_, i) => el('i', { className: i ? '' : 'on' })) : []));
  $('#perfil h1').textContent = real ? real.name : EJEMPLOS[n - 1][0];
  $('#sobre').textContent = real ? real.bio : EJEMPLOS[n - 1][1];
  $('#ejemplo').hidden = $('#demo').hidden = Boolean(real);
  $('#wa').hidden = $('#rep').hidden = !real;
  $('#msgPerfil').textContent = '';
}

// La foto grande se cierra tocándola o con el gesto de regresar
function ampliar(src) {
  $('#visor img').src = src;
  $('#visor').hidden = false;
  history.pushState({ visor: true }, '');
}
$('#visor').onclick = () => history.back();
addEventListener('popstate', () => { $('#visor').hidden = true; });
$('#fotos').onscroll = (e) => {
  const i = Math.round(e.target.scrollLeft / e.target.clientWidth);
  [...$('#puntos').children].forEach((p, k) => p.classList.toggle('on', k === i));
};

$('#wa').onclick = () => $('#aviso18').showModal();
$('#rep').onclick = () => $('#motivos').showModal();
$('#abrir').onclick = async () => {
  try {
    const { url } = await api('/contact', { id: actual.id, adult: true });
    location.href = url;
  } catch (err) { $('#msgPerfil').textContent = err.message; }
  $('#aviso18').close();
};
$('#enviarRep').onclick = async () => {
  try {
    await api('/report', { id: actual.id, reason: $('#motivo').value });
    $('#msgPerfil').textContent = 'Reporte enviado. Lo vamos a revisar.';
  } catch (err) { $('#msgPerfil').textContent = err.message; }
  $('#motivos').close();
};

// ---------- Registro ----------
async function pedirCodigo() {
  $('#selfie').value = '';
  try {
    const { task } = await api('/task', {});
    $('#task').textContent = task;
  } catch (err) { $('#task').textContent = err.message; }
}

function pintarEstado(p) {
  const caja = $('#miEstado');
  caja.replaceChildren();
  const msg = $('#msg');
  msg.textContent = '';
  const puedeRegistrar = !p || p.status === 'rechazado';
  $('#form').hidden = !puedeRegistrar;
  if (p?.status === 'rechazado') caja.append(el('div', { className: 'ficha', textContent: `No se aprobó. ${p.note || 'Puedes intentarlo otra vez.'}` }));
  if (puedeRegistrar) { pedirCodigo(); return; }

  const ficha = el('div', { className: 'ficha' }, el('b', { textContent: p.name }));
  const texto = (t) => ficha.append(el('p', { textContent: t }));
  const accion = (ruta, body) => async () => {
    try { pintarEstado((await api(ruta, body())).profile); } catch (err) { msg.textContent = err.message; }
  };
  const plazo = p.days ? `${p.days} días` : 'prueba de 1 semana';
  const tiempo = () => {
    const planes = [...(p.trialFree ? [[0, 1]] : []), [7, 259], [14, 399], [28, 599]];
    const s = el('select', {}, ...planes.map(([d, $$]) => el('option', { value: d, textContent: d ? `${d} días, $${$$}` : 'Prueba: 1 semana, $1' })));
    s.value = planes.some(([d]) => d === p.days) ? p.days : 7;
    return s;
  };

  if (p.status === 'revision') {
    texto('En revisión.');
    if (p.waOk) texto('WhatsApp comprobado. Falta que revisemos tu identificación.');
    else {
      texto('Te mandaremos un código de 6 números a tu WhatsApp. Escríbelo aquí.');
      const inp = el('input', { inputMode: 'numeric', maxLength: 6, ariaLabel: 'Código de WhatsApp' });
      ficha.append(inp, boton('Comprobar código', accion('/code', () => ({ code: inp.value }))));
    }
    ficha.append(boton('Actualizar', async () => pintarEstado((await api('/me')).profile)));
  } else if (p.status === 'aprobado') {
    texto(`Aprobado. Paga tu ${p.days ? `tiempo de ${p.days} días` : 'prueba de $1'} con tarjeta y manda tu comprobante; tu perfil sale cuando confirmemos el pago.`);
    if (p.auto) texto('Renovación automática: Clip cobrará $259 cada semana a tu tarjeta hasta que canceles.');
    else {
      const s = tiempo();
      s.onchange = accion('/renew', () => ({ days: Number(s.value) }));
      ficha.append(s);
    }
    if (p.payUrl) ficha.append(el('a', { className: 'b p', href: p.payUrl, target: '_blank', rel: 'noopener', textContent: 'Pagar con tarjeta' }));
    else texto('El enlace de pago aún no está listo. Escríbenos.');
    ficha.append(el('a', { className: 'b', href: `mailto:hola.spacesuite@protonmail.com?subject=${encodeURIComponent(`Comprobante MEN: ${p.name}, ${plazo}`)}`, textContent: 'Mandar comprobante' }));
  } else if (p.status === 'activo') {
    if (p.stats) texto(`Te vieron ${p.stats.views} veces y tocaron tu WhatsApp ${p.stats.taps}.`);
    texto(`Publicado hasta el ${new Date(p.expiresAt).toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' })}.`);
  } else if (p.status === 'vencido') {
    texto('Tu tiempo terminó y tu perfil ya no se ve.');
    const s = tiempo();
    ficha.append(s, boton('Renovar', accion('/renew', () => ({ days: Number(s.value) })), 'b p'));
    if (p.autoOffer) {
      const si = el('input', { type: 'checkbox' });
      ficha.append(
        el('label', { className: 'si' }, si, el('span', { textContent: 'Acepto que Clip cobre $259 cada semana a mi tarjeta hasta que yo cancele.' })),
        boton('Renovar solo cada semana', accion('/auto', () => ({ accept: si.checked }))),
      );
    }
  } else {
    texto(p.status === 'pausado' ? 'Pausado por un reporte mientras lo revisamos.' : 'Tu perfil fue retirado. Escríbenos.');
  }

  if (p.auto) ficha.append(boton('Cancelar renovación automática', accion('/auto', () => ({ off: true }))));
  if (p.autoStopping) texto('Renovación cancelada. Vamos a detener el cobro en Clip; si ves un cargo nuevo, escríbenos.');

  if (p.invite) {
    const link = `${location.origin}/men/?ref=${p.invite.code}#registro`;
    texto('Invita a otro modelo: cuando pague 7 días o más, ganas 7 días y él 3. Hasta 4 premios cada 30 días.');
    if (p.invite.bonus) texto(`Tienes ${p.invite.bonus} días gratis para tu siguiente pago.`);
    ficha.append(boton('Invitar', () => compartir(link, msg)));
  }

  // La baja pide un segundo toque
  let seguro = false;
  const baja = el('button', { type: 'button', className: 'b', textContent: 'Darme de baja' });
  baja.onclick = async () => {
    if (!seguro) { seguro = true; baja.textContent = '¿Seguro? Toca otra vez para borrar'; return; }
    baja.disabled = true;
    await accion('/leave', () => ({}))();
  };
  ficha.append(baja);
  caja.append(ficha);
}

let cargandoRegistro = false;
function sinCuenta() {
  $('#form').hidden = true;
  $('#miEstado').replaceChildren();
  $('#acceso').hidden = false;
  $('#sesion').hidden = true;
  preloadMenGoogle().catch(() => {});
}

async function pintarRegistro() {
  if (cargandoRegistro) return;
  cargandoRegistro = true;
  try {
    if (!cuenta) { sinCuenta(); return; }
    $('#acceso').hidden = true;
    $('#sesion').hidden = false;
    $('#correo').textContent = cuenta.email;
    if ($('#form').hidden) pintarEstado((await api('/me')).profile);
  } catch (err) {
    if (err.status === 401) { guardarCuenta(null); sinCuenta(); }
    else $('#msg').textContent = err.message;
  } finally { cargandoRegistro = false; }
}

$('#entrar').onclick = async () => {
  const msg = $('#msg');
  msg.textContent = '';
  try {
    const google = await menGoogleToken();
    const res = await fetch('/api/men/login', { method: 'POST', headers: { Authorization: `Bearer ${google}` } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) throw new Error(data.error || 'No se pudo entrar.');
    guardarCuenta({ token: data.token, email: data.email });
    await pintarRegistro();
  } catch (err) { msg.textContent = err.message; }
};
$('#salir').onclick = () => {
  guardarCuenta(null);
  $('#form').reset();
  $('#msg').textContent = '';
  sinCuenta();
};

$('#otro').onclick = pedirCodigo;
$('#f').onchange = () => $('#vista').replaceChildren(...[...$('#f').files].slice(0, 3).map((f) => el('img', { src: URL.createObjectURL(f), alt: 'Vista previa' })));
$('#form').onsubmit = async (e) => {
  e.preventDefault();
  const msg = $('#msg');
  const fotos = [...$('#f').files];
  const falta =
    ($('#nombre').value.trim().length < 2 && 'Escribe tu nombre artístico.') ||
    ($('#bio').value.trim().length < 10 && 'Escribe una descripción de al menos 10 letras.') ||
    ($('#tel').value.replace(/\D/g, '').length < 10 && 'Escribe tu WhatsApp a 10 dígitos.') ||
    (!$('#nac').value && 'Escribe tu fecha de nacimiento.') ||
    ((!fotos.length || fotos.length > 3) && 'Elige de 1 a 3 fotos.') ||
    (!$('#ine').files[0] && 'Falta tu identificación.') ||
    (!$('#selfie').files[0] && 'Falta tu selfie.') ||
    (![1, 2, 3, 4].every((i) => $(`#c${i}`).checked) && 'Marca las cuatro casillas.');
  if (falta) { msg.textContent = falta; return; }
  const b = $('#mandar');
  b.disabled = true;
  msg.textContent = 'Enviando…';
  try {
    const photos = [];
    for (const f of fotos) photos.push(await comprimir(f));
    const { profile } = await api('/apply', {
      name: $('#nombre').value, birth: $('#nac').value, bio: $('#bio').value, phone: $('#tel').value, days: Number($('#dias').value), photos,
      idDoc: await comprimir($('#ine').files[0], 1600), selfie: await comprimir($('#selfie').files[0]),
      adult: true, ownPhotos: true, showPhone: true, privacy: true, ref: invitacion,
    });
    $('#form').reset();
    $('#vista').replaceChildren();
    pintarEstado(profile);
    scrollTo(0, 0);
  } catch (err) {
    msg.textContent = err.message;
  } finally { b.disabled = false; }
};

// ---------- Dueño ----------
const ESTADOS = { revision: 'Por revisar', aprobado: 'Espera pago', activo: 'Publicado', vencido: 'Vencido', pausado: 'PAUSADO por reporte' };

function ficha(p) {
  const msg = $('#msgDueno');
  const hacer = (action, extra = {}) => async () => {
    try { pintarCola((await api('/admin', { id: p.id, action, ...extra() }))); msg.textContent = 'Listo.'; }
    catch (err) { msg.textContent = err.message; }
  };
  const sin = () => ({});
  const caja = el('div', { className: 'ficha' },
    el('b', { textContent: `${p.name} · ${ESTADOS[p.status] || p.status}` }),
    el('p', {}, el('i', { className: p.flags.length ? 'luz r' : 'luz' }), p.flags.length ? p.flags.join('. ') : 'Revisión automática sin alertas'),
    el('p', { textContent: p.age ? `Declara ${p.age} años (${p.birth}). Compáralo con su identificación.` : 'Sin fecha de nacimiento.' }),
    el('p', { textContent: `Vistas ${p.stats.views} · Toques a WhatsApp ${p.stats.taps}` }),
    el('p', { textContent: p.bio }),
    el('p', { textContent: `${p.email} · WhatsApp ${p.phone} · ${p.days ? `${p.days} días` : 'Prueba $1'}` }),
    el('div', { className: 'tira' }, ...p.photos.map((src) => el('img', { src, alt: 'Foto del perfil' }))),
    p.auto ? el('p', { textContent: 'Renovación automática semanal ($259).' }) : null,
    p.invited ? el('p', { textContent: 'Viene invitado: recibe 3 días extra.' }) : null,
    p.reports.length ? el('p', { textContent: `Reportes: ${p.reports.join(', ')}` }) : null);

  if (p.status === 'revision') {
    const texto = `SpaceSuite MEN: tu código es ${p.waCode}. Escríbelo en la app. Si no pediste esto, ignora el mensaje.`;
    if (!p.waOk) caja.append(el('a', { className: 'b p', target: '_blank', rel: 'noopener', textContent: 'Mandar código por WhatsApp', href: `https://wa.me/52${p.phone}?text=${encodeURIComponent(texto)}` }));
    const docs = el('div', { className: 'tira' });
    caja.append(
      el('p', { textContent: p.waOk ? 'WhatsApp comprobado.' : 'WhatsApp sin comprobar.' }),
      el('p', { textContent: `En la selfie debe verse: ${p.task}` }),
      boton('Ver identificación y selfie', async () => {
        try {
          const imgs = await Promise.all(['id', 'selfie'].map((k) => api(`/admin/doc/${p.id}/${k}`)));
          // Tocar una imagen la agranda
          docs.replaceChildren(...imgs.map((d) => el('img', { src: d.image, alt: 'Documento', onclick: (e) => {
            const i = e.currentTarget;
            i.style.gridColumn = i.style.gridColumn ? '' : '1 / -1';
          } })));
        } catch (err) { msg.textContent = err.message; }
      }),
      docs,
    );
    const ok = el('input', { type: 'checkbox' });
    const nota = el('input', { placeholder: 'Motivo del rechazo (lo verá el modelo)', maxLength: 200 });
    caja.append(
      el('label', { className: 'si' }, ok, el('span', { textContent: 'Vi que es mayor de 18, que la cara y el gesto coinciden y que las fotos son de la misma persona, sin desnudos.' })),
      boton('Aprobar', hacer('approve', () => ({ checked: ok.checked })), 'b p'),
      nota,
      boton('Rechazar y borrar', hacer('reject', () => ({ note: nota.value }))),
    );
  }
  if (p.status === 'aprobado') caja.append(boton('Ya pagó: publicar', hacer('paid', sin), 'b p'));
  if (p.auto && (p.status === 'activo' || p.status === 'vencido')) {
    let listo = false;
    const cobro = el('button', { type: 'button', className: 'b p', textContent: 'Llegó cobro semanal: +7 días' });
    cobro.onclick = () => {
      if (!listo) { listo = true; cobro.textContent = '¿Viste el cobro en Clip? Toca otra vez'; return; }
      cobro.disabled = true;
      hacer('charge', () => ({ expiresAt: p.expiresAt }))();
    };
    caja.append(cobro);
  }
  if (p.status === 'pausado') caja.append(boton('Restaurar', hacer('restore', sin), 'b p'));
  if (p.status !== 'revision') {
    let seguro = false;
    const quitar = el('button', { type: 'button', className: 'b', textContent: 'Quitar perfil' });
    quitar.onclick = () => {
      if (!seguro) { seguro = true; quitar.textContent = '¿Seguro? Toca otra vez'; return; }
      hacer('remove', sin)();
    };
    caja.append(quitar);
  }
  return caja;
}

let datos = null;
let pestana = 'resumen';

function resumen({ profiles, stats }) {
  const de = (e) => profiles.filter((p) => p.status === e).length;
  const semana = [...Array(7)].map((_, i) => {
    const day = new Date(Date.now() - (6 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day, views: 0, taps: 0, ...stats.week.find((w) => w.day === day) };
  });
  const tope = Math.max(1, ...semana.map((d) => d.views));
  const suma = (k) => semana.reduce((t, d) => t + Number(d[k]), 0);
  return [
    el('div', { className: 'cifras' }, ...[['Por revisar', de('revision')], ['Publicados', de('activo')], ['Esperan pago', de('aprobado')], ['Cobrado', `$${stats.money}`], ['Vistas, 7 días', suma('views')], ['WhatsApp, 7 días', suma('taps')]]
      .map(([n, v]) => el('div', { className: 'cifra' }, el('b', { textContent: v }), n))),
    el('h2', { textContent: 'Vistas por día' }),
    el('div', { className: 'barras' }, ...semana.map((d) => {
      const barra = el('i');
      barra.style.height = `${(d.views / tope) * 80}%`;
      return el('div', {}, el('span', { textContent: d.views }), barra, el('span', { textContent: d.day.slice(8) }));
    })),
    el('h2', { textContent: 'Últimos pagos' }),
    ...(stats.payments.length ? stats.payments.map((y) => el('p', { className: 'dato', textContent: `${y.name || 'Perfil borrado'} · $${y.amount} · ${new Date(y.at).toLocaleDateString('es-MX')}` })) : [el('p', { textContent: 'Todavía no hay pagos.' })]),
  ];
}

function ajustes({ links }) {
  const campos = [[0, 'Prueba $1'], [7, '7 días $259'], [14, '14 días $399'], [28, '28 días $599']].map(([d, n]) => {
    const input = el('input', { type: 'url', value: links[d] || '', placeholder: 'https://', ariaLabel: n });
    return { d, input, fila: el('div', {}, el('label', {}, el('i', { className: links[d] ? 'luz' : 'luz r' }), `${n}: ${links[d] ? 'listo' : 'falta enlace'}`), input) };
  });
  return [
    el('h2', { textContent: 'Enlaces de pago' }),
    ...campos.map((c) => c.fila),
    boton('Guardar enlaces', async () => {
      try {
        pintarCola(await api('/admin/links', { links: Object.fromEntries(campos.map((c) => [c.d, c.input.value])) }));
        $('#msgDueno').textContent = 'Guardado.';
      } catch (err) { $('#msgDueno').textContent = err.message; }
    }, 'b p'),
    boton('Compartir la página', () => compartir(`${location.origin}/men/`, $('#msgDueno'))),
  ];
}

function pintarPestana() {
  for (const b of document.querySelectorAll('.tabs button')) b.classList.toggle('on', b.dataset.t === pestana);
  if (!datos) return;
  const orden = ['pausado', 'revision', 'aprobado', 'activo', 'vencido'];
  const lista = [...datos.profiles].sort((a, b) => orden.indexOf(a.status) - orden.indexOf(b.status));
  let cosas;
  if (pestana === 'resumen') cosas = resumen(datos);
  else if (pestana === 'ajustes') cosas = ajustes(datos);
  else {
    const filtro = { revisar: (p) => p.status === 'revision' || p.status === 'aprobado', perfiles: () => true, reportes: (p) => p.reports.length }[pestana];
    const vistos = lista.filter(filtro);
    cosas = vistos.length ? vistos.map(ficha) : [el('p', { textContent: 'Nada por aquí.' })];
  }
  // Cobros semanales que hay que detener en Clip: siempre a la vista
  const porCancelar = (datos.toCancel || []).map((c) => el('div', { className: 'ficha' },
    el('b', { textContent: `Cancela en Clip: ${c.name}` }),
    el('p', { textContent: `${c.email} pidió detener su cobro semanal.` }),
    boton('Ya lo cancelé', async () => {
      try { pintarCola(await api('/admin', { id: c.user_id, action: 'cancelled' })); }
      catch (err) { $('#msgDueno').textContent = err.message; }
    })));
  $('#cola').replaceChildren(...porCancelar, ...cosas);
}

function pintarCola(respuesta) {
  datos = respuesta;
  pintarPestana();
}

for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => { pestana = b.dataset.t; pintarPestana(); };

async function pintarDueno() {
  $('#msgDueno').textContent = 'Cargando…';
  $('#entrarDueno').hidden = true;
  try {
    pintarCola(await api('/admin'));
    $('#msgDueno').textContent = '';
  } catch (err) {
    datos = null;
    $('#cola').replaceChildren();
    $('#entrarDueno').hidden = err.status !== 401;
    $('#msgDueno').textContent = err.status === 401 ? 'Entra con tu cuenta de dueño y regresa aquí.' : err.message;
  }
}

// ---------- Navegación: cada vista tiene su dirección y el gesto de regresar funciona ----------
function ver() {
  $('#visor').hidden = true;
  $('#aviso18').close();
  $('#motivos').close();
  const h = location.hash;
  const n = Number((h.match(/^#m([1-9])$/) || [])[1]);
  const id = (h.match(/^#p-([0-9a-f-]{36})$/) || [])[1];
  const vista = h === '#dueno' ? 'dueno' : !adulto ? 'puerta' : h === '#registro' ? 'registro' : h === '#ayuda' ? 'ayuda' : n || id ? 'perfil' : 'lista';
  for (const s of ['puerta', 'lista', 'perfil', 'registro', 'ayuda', 'dueno']) $(`#${s}`).hidden = s !== vista;
  $('#menu').hidden = !['lista', 'registro', 'ayuda'].includes(vista);
  for (const a of document.querySelectorAll('#menu nav a')) a.classList.toggle('on', a.dataset.v === vista);
  if (vista === 'perfil') pintarPerfil(n, id);
  if (vista === 'registro') pintarRegistro();
  if (vista === 'dueno') pintarDueno();
}

async function cargar() {
  try { reales = (await api()).profiles || []; } catch {}
  pintarLista();
  ver();
}

$('#si').onclick = () => {
  adulto = true;
  try { sessionStorage.setItem('men18', '1'); } catch {}
  ver();
};
addEventListener('hashchange', () => { ver(); scrollTo(0, 0); });
// Al volver a la app se refresca: los perfiles vencidos o quitados desaparecen
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !location.hash) cargar();
});
pintarLista();
// Un enlace directo a un perfil real espera a que llegue la lista
if (!location.hash.startsWith('#p-')) ver();
cargar();
