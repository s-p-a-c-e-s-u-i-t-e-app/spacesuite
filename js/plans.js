// Planes y pago manual: el dueño revisa el pago y activa el pase desde Administración.
const PASSES = [
  { id: 'noche', name: 'Noche', price: 49, time: '24 horas' },
  { id: 'semana', name: 'Semana', price: 99, time: '7 días' },
  { id: 'residente', name: 'Residente', price: 179, time: 'Un mes · SUPER KEY extra' },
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

export const newPlanView = () => ({ pass: 'residente', way: 'clip' });

const passOf = (view) => PASSES.find((p) => p.id === view.pass) || PASSES[2];
const option = (act, on, title, side, line) => `
  <button type="button" class="pl-opt ${on ? 'on' : ''}" data-act="${act}" aria-pressed="${on}">
    <i></i><span><b>${title}</b><small>${line}</small></span><em>${side}</em>
  </button>`;
const SOON = 'Muy pronto. Todavía no se cobra nada';

// plans = null: cobro apagado, las pantallas se ven pero no cobran
export function plansHtml(plans, view, screen, back) {
  const pass = passOf(view);
  if (screen === 'plans') {
    const suite = (name, side, line) => `<div class="pl-suite"><span><b>${name}</b><small>${line}</small></span><em>${side}</em></div>`;
    return {
      body: `<img class="ss-key-img" src="/assets/brand/spacesuite-suite-portada-1600x900.jpg" alt="" />
        <h2>Planes y membresías</h2>
        <p><b>Tu llave abre más.</b> Tu Suite, tu gente, sin reloj.</p>
        ${suite('Suite One', 'Gratis', 'Hasta 4 personas · 20 minutos')}
        ${suite('Suite X', 'Hasta 10', 'Junta a tu grupo y quédense lo que quieran')}
        ${suite('Suite Deluxe', 'Hasta 20', 'La noche grande: todos dentro, sin reloj')}
        ${PASSES.map((p) => option(`pass-${p.id}`, p.id === pass.id, p.name, `$${p.price} MXN`, p.time)).join('')}
        <p>Paga quien abre la sala. Tus invitados entran gratis.</p>
        ${plans ? '' : `<p class="ss-soon">${SOON}.</p>`}`,
      bar: `<button type="button" class="tr-b" data-go="pay">Elegir plan ${pass.name}</button>
        <button type="button" class="tr-g" data-go="${back}">Volver</button>`,
    };
  }
  let data = `${SOON}: no envíes pagos.`;
  if (plans) {
    const clip = view.way === 'clip';
    const value = clip ? plans.clip?.[pass.id] : plans[view.way];
    data = !value ? 'Este método todavía no está disponible.' : clip ? 'Se abre la página segura de Clip.' : esc(value);
  }
  return {
    body: `<h2>Método de pago</h2><p>${pass.name} · $${pass.price} MXN (${pass.time})</p>
      <img class="pl-photo" src="/assets/panel-pago.jpg" alt="" />
      ${WAYS.map((w) => option(`pass-way-${w.id}`, w.id === view.way, w.name, '', w.line)).join('')}
      <p class="pl-data">${data}</p>
      ${plans ? `<p>El pase se activa cuando confirmamos tu pago; no es inmediato.</p>
      <button type="button" class="tr-g" data-act="pass-notify">Ya pagué: enviar aviso</button>` : ''}`,
    bar: `<button type="button" class="tr-b" data-act="pass-pay" ${plans ? '' : 'disabled'}>Procesar pago</button>
      <button type="button" class="tr-g" data-go="plans">Volver</button>`,
  };
}

// Atiende los toques de las pantallas de planes y pago
export function planAction(act, plans, view, email, toast) {
  const pass = passOf(view);
  if (act === 'pass-notify') notifyPayment(pass, email, toast);
  else if (act === 'pass-pay') {
    const link = plans?.clip?.[pass.id];
    if (view.way === 'clip' && link) window.open(link, '_blank', 'noopener');
    else if (view.way !== 'clip' && plans?.[view.way]) toast('Paga con los datos mostrados y envía tu aviso.');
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
