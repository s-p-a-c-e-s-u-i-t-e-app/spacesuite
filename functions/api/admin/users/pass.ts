import { requireAuth } from '../../../_shared/auth.ts';
import { jsonResponse, parseJsonBody, type PagesContext } from '../../../_shared/cf.ts';
import { addAuditEvent, findUserByEmail } from '../../../_shared/store.ts';
import { givePass } from '../../../_shared/suites.ts';

// Administración da o quita un pase: { email, days } (Noche 1, Semana 7, Residente 30; 0 quita)
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  if (auth.user.role !== 'admin') {
    return jsonResponse({ error: 'Acceso restringido a cuentas principales.' }, 403);
  }
  const body = await parseJsonBody<{ email?: string; days?: number }>(context.request);
  const days = Number(body.days);
  if (!Number.isInteger(days) || days < 0 || days > 366) {
    return jsonResponse({ error: 'Días no válidos.' }, 400);
  }
  const target = await findUserByEmail(context.env, typeof body.email === 'string' ? body.email : '');
  if (!target) return jsonResponse({ error: 'Usuario no encontrado.' }, 404);
  const until = await givePass(context.env, target.id, days);
  await addAuditEvent(context.env, 'admin', auth.user.email, `Pase de ${days} días para ${target.email}`);
  return jsonResponse({ ok: true, until });
}
