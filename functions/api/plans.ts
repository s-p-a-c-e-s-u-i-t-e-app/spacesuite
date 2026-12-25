import { requireAuth } from '../_shared/auth.ts';
import { jsonResponse, type PagesContext } from '../_shared/cf.ts';
import { suitesOn } from '../_shared/suites.ts';

// Planes y datos de cobro. Los datos viven en Cloudflare (variables), nunca en el repositorio,
// y solo se entregan a quien ya entró con su cuenta.
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const env: any = context.env;
  if (!suitesOn(env)) return jsonResponse({ ok: true, on: false });
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  const text = (v: unknown) => String(v || '').trim();
  const link = (v: unknown) => (/^https:\/\//i.test(text(v)) ? text(v) : '');
  return jsonResponse({
    ok: true,
    on: true,
    clip: { noche: link(env.CLIP_NOCHE), semana: link(env.CLIP_SEMANA), residente: link(env.CLIP_RESIDENTE) },
    spei: text(env.PAGO_SPEI),
    tienda: text(env.PAGO_TIENDA),
  });
}
