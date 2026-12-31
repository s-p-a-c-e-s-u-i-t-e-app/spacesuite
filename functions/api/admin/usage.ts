import { requireAuth } from '../../_shared/auth.ts';
import { jsonResponse, type PagesContext } from '../../_shared/cf.ts';
import { usageReport } from '../../_shared/usage.ts';

// Consumo del mes por cuenta y por plan, contra los 1,000 GB gratis (solo cuentas principales)
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  if (auth.user.role !== 'admin') return jsonResponse({ error: 'Acceso restringido a cuentas principales.' }, 403);
  return jsonResponse({ ok: true, ...(await usageReport(context.env)) });
}
