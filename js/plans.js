// Planes y pago manual: el dueño revisa el pago y activa el pase desde Administración.
const PASSES = [
  { id: 'one', name: 'Suite One', price: 79, regular: 109, dura: '24 horas', hook: 'Quédate más', time: 'Tu círculo íntimo, sin reloj*' },
  { id: 'x', name: 'Suite X', price: 129, regular: 159, dura: '7 días', hook: 'Entran más', time: 'Arma la reunión y que no se acabe**' },
  { id: 'deluxe', name: 'Suite Deluxe', price: 179, regular: 229, dura: '30 días', hook: 'Acceso total', time: 'Tu sala más grande, avisos y SUPER KEY extra***' },
];
// Precio de lanzamiento hasta el 28 de enero de 2027 inclusive (hora del centro de México)
export const LAUNCH_END = Date.UTC(2027, 0, 29, 6);
const launch = () => Date.now() < LAUNCH_END;
const amount = (p) => (launch() ? p.price : p.regular);
export const priceTag = (id) => {
  const p = PASSES.find((x) => x.id === id);
  return launch() ? `<s>$${p.regular}</s> $${p.price}` : `$${p.regular}`;
};
const PERSONAS = { one: 'Hasta 4', x: 'Hasta 10', deluxe: 'Hasta 20' };
const LAUNCH_NOTE = 'Precio de lanzamiento hasta el 28 de enero. Después: One $109, X $159 y Deluxe $229.';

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

export const newPlanView = () => ({ pass: 'deluxe', way: 'clip' });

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
    return {
      body: `<img class="pl-photo" src="/assets/brand/planes.jpg" alt="" />
        <h2>Planes y membresías</h2>
        <p><b>Tu llave abre más.</b> Más gente, más tiempo, más noche.</p>
        <p>Pruébala gratis**** Tus primeros 7 días incluyen los avisos de Suite Deluxe.</p>
        ${PASSES.map((p) => option(`pass-${p.id}`, p.id === pass.id, `${p.name} · ${p.hook}`, priceTag(p.id), p.time)).join('')}
        <table class="pl-cmp">
          <thead><tr><th></th>${PASSES.map((p) => `<th>${p.name.replace('Suite ', '')}</th>`).join('')}</tr></thead>
          <tbody>
            <tr><th>Personas</th>${PASSES.map((p) => `<td>${PERSONAS[p.id]}</td>`).join('')}</tr>
            <tr><th>Duración</th>${PASSES.map((p) => `<td>${p.dura}</td>`).join('')}</tr>
            <tr><th>Precio MXN</th>${PASSES.map((p) => `<td>${priceTag(p.id)}</td>`).join('')}</tr>
          </tbody>
        </table>
        ${launch() ? `<p><b>${LAUNCH_NOTE}</b></p>` : ''}
        <p>Paga quien abre la sala. Tus invitados entran gratis.</p>
        <p class="pl-nota">* Hasta 4 personas, 24 horas. ** Hasta 10 personas, 7 días. *** Hasta 20 personas, 30 días. **** Hasta 4 personas, 20 minutos. Precios en MXN, un solo pago; el pase se activa al confirmarlo.</p>
        ${plans ? '' : `<p class="ss-soon">${SOON}.</p>`}`,
      bar: `<button type="button" class="tr-b" data-go="pay">Quiero ${pass.name}</button>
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
    body: `<h2>Método de pago</h2><p>${pass.name} · $${amount(pass)} MXN (${pass.dura})</p>
      <img class="pl-photo" src="/assets/panel-pago.jpg" alt="" />
      ${WAYS.map((w) => option(`pass-way-${w.id}`, w.id === view.way, w.name, '', w.line)).join('')}
      <p class="pl-data">${data}</p>
      <p class="pl-nota">Al pagar aceptas los <a href="/terminos.html" target="_blank" rel="noopener">Términos y reembolsos</a> y el <a href="/privacidad.html" target="_blank" rel="noopener">Aviso de privacidad</a>.</p>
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
  const text = `Ya pagué el pase ${pass.name} ($${amount(pass)} MXN) de spaceSUITE. Mi cuenta: ${email}. Adjunto mi comprobante.`;
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      toast('Aviso copiado. Envíalo con tu comprobante.');
    }
  } catch (_) {}
}
