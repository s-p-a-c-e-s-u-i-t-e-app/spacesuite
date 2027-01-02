import { zonesByUser } from '../../_shared/usage.ts';
import { requireAuth } from '../../_shared/auth.ts';
import { jsonResponse, type PagesContext } from '../../_shared/cf.ts';
import { getAdminSnapshot } from '../../_shared/store.ts';
import { activePasses } from '../../_shared/suites.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  if (auth.user.role !== 'admin') {
    return jsonResponse({ error: 'Acceso restringido a cuentas principales.' }, 403);
  }

  const snapshot = await getAdminSnapshot(context.env);
  const passes = await activePasses(context.env);
  const zones = await zonesByUser(context.env);
  const users = snapshot.users.map((u) => ({ ...u, zone: zones.get(u.id) || null, passUntil: passes.get(u.id)?.until || 0, passPeers: passes.get(u.id)?.peers || 0 }));
  return jsonResponse({ ok: true, ...snapshot, users });
}
