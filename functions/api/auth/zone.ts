import { requireAuth } from '../../_shared/auth.ts';
import { jsonResponse, parseJsonBody, type PagesContext } from '../../_shared/cf.ts';
import { getZone, setZone } from '../../_shared/usage.ts';

// Zona opcional de la propia cuenta: estado y municipio que la persona escribe y decide si se ve en el mapa
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  return jsonResponse({ ok: true, zone: await getZone(context.env, auth.user.id) });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  const body = await parseJsonBody<{ estado?: string; municipio?: string; visible?: boolean; clear?: boolean; pais?: string; origen?: string }>(context.request);
  if (body.clear) {
    await setZone(context.env, auth.user.id, '', '', false);
    return jsonResponse({ ok: true, zone: { estado: '', municipio: '', visible: false } });
  }
  const estado = (typeof body.estado === 'string' ? body.estado : '').trim().slice(0, 40);
  const municipio = (typeof body.municipio === 'string' ? body.municipio : '').trim().slice(0, 40);
  if (estado.length < 2) return jsonResponse({ error: 'Escribe tu estado.' }, 400);
  const visible = Boolean(body.visible);
  const pais = (typeof body.pais === 'string' ? body.pais : '').trim().slice(0, 40);
  const origen = body.origen === 'telefono' ? 'telefono' : 'escrita';
  await setZone(context.env, auth.user.id, estado, municipio, visible, pais, origen);
  return jsonResponse({ ok: true, zone: { estado, municipio, visible } });
}
