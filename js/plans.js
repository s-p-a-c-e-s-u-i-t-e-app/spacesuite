// Planes y pago manual: el dueño revisa el pago y activa el pase desde Administración.
const PASSES = [
  { id: 'noche', name: 'Noche', price: 49, time: '24 horas' },
  { id: 'semana', name: 'Semana', price: 99, time: '7 días' },
  { id: 'residente', name: 'Residente', price: 179, time: '30 días + SUPER KEY extra' },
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

export function plansHtml(plans, chosen) {
  const pass = PASSES.find((p) => p.id === chosen);
  const card = (name, price, line, extra = '') => `
    <div class="plan-touch-card" ${extra}>
      <div class="plan-line-1"><span class="plan-name">${name}</span><span class="plan-price">${price}</span></div>
      <div class="plan-line-2">${line}</div>
    </div>`;
  if (!pass) {
    return `<img class="ss-key-img" src="/assets/brand/spacesuite-suite-portada-1600x900.jpg" alt="" />
      <h2>Tu llave abre más</h2>
      <p><b>Tu Suite, tu gente, sin reloj.</b> Paga quien abre; tus invitados entran gratis.</p>
      <div class="plans-container">
        ${card('Suite One', 'Gratis', 'Hasta 4 personas, 20 minutos.')}
        ${card('Suite X', 'Con pase', 'De 5 a 10 personas, sin límite de tiempo.')}
        ${card('Suite Deluxe', 'Con pase', 'De 11 a 20 personas, sin límite de tiempo.')}
        <p>Elige tu pase para Suite X o Deluxe:</p>
        ${PASSES.map((p) => card(p.name, `$${p.price} MXN`, p.time, `role="button" tabindex="0" data-act="pass-${p.id}"`)).join('')}
      </div>`;
  }
  const clip = plans.clip?.[pass.id];
  const ways = [
    clip ? `<a class="tr-b" href="${esc(clip)}" target="_blank" rel="noopener" style="display:block;text-align:center;text-decoration:none">Pagar con tarjeta (Clip)</a>` : '',
    plans.spei ? card('SPEI', '', esc(plans.spei)) : '',
    plans.tienda ? card('Depósito en tienda', '', esc(plans.tienda)) : '',
  ].join('');
  return `<h2>${pass.name} · $${pass.price} MXN</h2>
    <p>${pass.time}. El pase se activa cuando se confirma tu pago; no es inmediato.</p>
    <div class="plans-container">
      ${ways || '<p>El pago todavía no está disponible.</p>'}
      ${ways ? '<button type="button" class="tr-g" data-act="pass-notify">Ya pagué: enviar aviso</button>' : ''}
      <button type="button" class="tr-g" data-act="pass-back">Ver otros pases</button>
    </div>`;
}

export async function notifyPayment(chosen, email, toast) {
  const pass = PASSES.find((p) => p.id === chosen);
  if (!pass) return;
  const text = `Ya pagué el pase ${pass.name} ($${pass.price} MXN) de spaceSUITE. Mi cuenta: ${email}. Adjunto mi comprobante.`;
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      toast('Aviso copiado. Envíalo con tu comprobante.');
    }
  } catch (_) {}
}
