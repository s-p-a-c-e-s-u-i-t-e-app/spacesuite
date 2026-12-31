import { requireAuth } from '../../../_shared/auth.ts';
import { jsonResponse, parseJsonBody, type PagesContext } from '../../../_shared/cf.ts';
import { addAuditEvent, findUserByEmail } from '../../../_shared/store.ts';
import { claimGrant, givePass, releaseGrant } from '../../../_shared/suites.ts';

// Administración da o quita un pase: { email, days } (One 1, X 7, Deluxe 30; 0 quita)
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  if (auth.user.role !== 'admin') {
    return jsonResponse({ error: 'Acceso restringido a cuentas principales.' }, 403);
  }
  const body = await parseJsonBody<{ email?: string; days?: number; again?: boolean }>(context.request);
  const days = Number(body.days);
  if (!Number.isInteger(days) || days < 0 || days > 366) {
    return jsonResponse({ error: 'Días no válidos.' }, 400);
  }
  const target = await findUserByEmail(context.env, typeof body.email === 'string' ? body.email : '');
  if (!target) return jsonResponse({ error: 'Usuario no encontrado.' }, 404);
  if (days > 0 && !(await claimGrant(context.env, target.id, body.again === true))) {
    return jsonResponse({ error: 'Esta cuenta recibió un plan hace menos de 10 minutos.', duplicate: true }, 409);
  }
  let until: number;
  try {
    until = await givePass(context.env, target.id, days);
  } catch (err) {
    await releaseGrant(context.env, target.id);
    throw err;
  }
  // Al quitar el plan se libera el candado, para poder dar el correcto enseguida
  if (days === 0) await releaseGrant(context.env, target.id);
  await addAuditEvent(context.env, 'admin', auth.user.email, `Pase de ${days} días para ${target.email}`);
  return jsonResponse({ ok: true, until });
}
