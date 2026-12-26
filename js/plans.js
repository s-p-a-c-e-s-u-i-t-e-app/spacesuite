// Planes y pago manual: el dueño revisa el pago y activa el pase desde Administración.
const PASSES = [
  { id: 'noche', name: 'Noche', price: 49, time: '24 horas' },
  { id: 'semana', name: 'Semana', price: 99, time: '7 días' },
  { id: 'residente', name: 'Residente', price: 179, time: '30 días · SUPER KEY extra' },
];
const WAYS = [
  { id: 'clip', name: 'Tarjeta de crédito / débito', line: 'Link de pago Clip' },
  { id: 'spei', name: 'Transferencia SPEI', line: 'Desde tu banca móvil' },
  { id: 'tienda', name: 'Depósito en tienda', line: 'Pago en efectivo' },
];

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function loadPlans(token) {
  try {
    const res = await fetch('/api/plans', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    return res.ok && data.on ? data : null;
  } catch {
    return null;
  }
}

export const newPlanView = () => ({ step: 'planes', pass: 'residente', way: 'clip' });

const passOf = (view) => PASSES.find((p) => p.id === view.pass) || PASSES[2];
const photo = (name) => `<img class="pl-photo" src="/assets/panel-${name}.jpg" alt="" />`;
const option = (act, on, title, side, line) => `
  <button type="button" class="pl-opt ${on ? 'on' : ''}" data-act="${act}" aria-pressed="${on}">
    <i></i><span><b>${title}</b><small>${line}</small></span><em>${side}</em>
  </button>`;

export function plansHtml(plans, view) {
  const pass = passOf(view);
  if (view.step === 'planes') {
    const suite = (name, side, line) => `<div class="pl-suite"><span><b>${name}</b><small>${line}</small></span><em>${side}</em></div>`;
    return {
      body: `<h2>Planes y membresías</h2>${photo('planes')}
        ${suite('Suite One', 'Gratis', 'Hasta 4 personas · 20 minutos')}
        ${suite('Suite X', '', 'Hasta 10 personas · Sin límite · Con pase')}
        ${suite('Suite Deluxe', '', 'Hasta 20 personas · Sin límite · Con pase')}
        ${PASSES.map((p) => option(`pass-${p.id}`, p.id === pass.id, p.name, `$${p.price} MXN`, p.time)).join('')}
        <p>Paga quien abre la sala. Los invitados entran gratis.</p>`,
      bar: `<button type="button" class="tr-b" data-act="pass-next">Elegir plan ${pass.name}</button>
        <button type="button" class="tr-g" data-go="home">Volver</button>`,
    };
  }
  const data = view.way === 'clip' ? (plans.clip?.[pass.id] ? 'Se abre la página segura de Clip.' : '') : esc(plans[view.way]);
  return {
    body: `<h2>Método de pago</h2><p>${pass.name} · $${pass.price} MXN (${pass.time})</p>${photo('pago')}
      ${WAYS.map((w) => option(`pass-way-${w.id}`, w.id === view.way, w.name, '', w.line)).join('')}
      <p class="pl-data">${data || 'Este método todavía no está disponible.'}</p>
      <button type="button" class="tr-g" data-act="pass-notify">Ya pagué: enviar aviso</button>
      <p>El pase se activa cuando se confirma tu pago; no es inmediato.</p>`,
    bar: `<button type="button" class="tr-b" data-act="pass-pay">Procesar pago</button>
      <button type="button" class="tr-g" data-act="pass-back">Planes</button>`,
  };
}

// Atiende los toques de la pantalla de planes
export function planAction(act, plans, view, email, toast) {
  const pass = passOf(view);
  if (act === 'pass-next') view.step = 'pago';
  else if (act === 'pass-back') view.step = 'planes';
  else if (act === 'pass-notify') notifyPayment(pass, email, toast);
  else if (act === 'pass-pay') {
    const link = plans.clip?.[pass.id];
    if (view.way === 'clip' && link) window.open(link, '_blank', 'noopener');
    else if (view.way !== 'clip' && plans[view.way]) toast('Paga con los datos mostrados y envía tu aviso.');
    else toast('Este método todavía no está disponible.');
  } else if (act.startsWith('pass-way-')) view.way = act.slice(9);
  else view.pass = act.slice(5);
}

async function notifyPayment(pass, email, toast) {
  const text = `Ya pagué el pase ${pass.name} ($${pass.price} MXN) de spaceSUITE. Mi cuenta: ${email}. Adjunto mi comprobante.`;
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      toast('Aviso copiado. Envíalo con tu comprobante.');
    }
  } catch (_) {}
}
