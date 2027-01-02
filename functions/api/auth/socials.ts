import { requireAuth } from '../../_shared/auth.ts';
import { jsonResponse, parseJsonBody, type PagesContext } from '../../_shared/cf.ts';
import { cleanSocials, getSocials, setSocials } from '../../_shared/socials.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  return jsonResponse({ ok: true, socials: await getSocials(context.env, auth.user.id) });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  const socials = cleanSocials(await parseJsonBody(context.request));
  await setSocials(context.env, auth.user.id, socials);
  return jsonResponse({ ok: true, socials });
}
