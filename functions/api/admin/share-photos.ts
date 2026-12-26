import { requireAuth } from '../../_shared/auth.ts';
import { jsonResponse, parseJsonBody, type PagesContext } from '../../_shared/cf.ts';
import { addSharePhoto, deleteSharePhoto, listSharePhotos, useSharePhoto } from '../../_shared/share-photos.ts';
import { addAuditEvent } from '../../_shared/store.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  if (auth.user.role !== 'admin') return jsonResponse({ error: 'Acceso restringido a cuentas principales.' }, 403);
  return jsonResponse({ ok: true, photos: await listSharePhotos(context.env) });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  if (auth.user.role !== 'admin') return jsonResponse({ error: 'Acceso restringido a cuentas principales.' }, 403);

  const body = await parseJsonBody<{ action?: string; id?: string; image?: string }>(context.request);
  let verb = '';
  if (body.action === 'add') {
    const result = await addSharePhoto(context.env, body.image);
    if ('error' in result) return jsonResponse({ error: result.error }, 400);
    verb = 'Subió una foto para redes';
  } else if (body.action === 'use') {
    await useSharePhoto(context.env, String(body.id || ''));
    verb = 'Cambió la foto para redes';
  } else if (body.action === 'delete' && body.id) {
    await deleteSharePhoto(context.env, String(body.id));
    verb = 'Borró una foto para redes';
  } else {
    return jsonResponse({ error: 'Acción no válida.' }, 400);
  }
  await addAuditEvent(context.env, 'admin', auth.user.email, verb);
  return jsonResponse({ ok: true, photos: await listSharePhotos(context.env) });
}
