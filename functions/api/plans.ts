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
  // Al terminar el lanzamiento (29 ene 2027) los links viejos cobrarían de menos:
  // se usan los nuevos (CLIP_*_REG) y, si faltan, la tarjeta queda sin link.
  const launch = Date.now() < Date.UTC(2027, 0, 29, 6);
  return jsonResponse({
    ok: true,
    on: true,
    clip: launch
      ? {
          one: link(env.CLIP_ONE) || 'https://pago.clip.mx/v3/ca0e3252-7a85-4fd2-a2b8-4909d0685288',
          x: link(env.CLIP_X) || 'https://pago.clip.mx/v3/7390174b-826c-4b91-86af-921e2d9b8853',
          deluxe: link(env.CLIP_DELUXE) || 'https://pago.clip.mx/v3/3f4e9f75-a345-4c48-b4ed-0e5e429efca5',
        }
      : { one: link(env.CLIP_ONE_REG), x: link(env.CLIP_X_REG), deluxe: link(env.CLIP_DELUXE_REG) },
    spei: text(env.PAGO_SPEI),
    tienda: text(env.PAGO_TIENDA),
  });
}
