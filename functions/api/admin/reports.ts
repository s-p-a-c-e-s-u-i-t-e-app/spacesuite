import { requireAuth } from '../../_shared/auth.ts';
import { jsonResponse, parseJsonBody, type PagesContext } from '../../_shared/cf.ts';
import { listReports, resolveReport } from '../../_shared/reports.ts';
import { addAuditEvent } from '../../_shared/store.ts';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  if (auth.user.role !== 'admin') return jsonResponse({ error: 'Acceso restringido a cuentas principales.' }, 403);
  return jsonResponse({ ok: true, reports: await listReports(context.env) });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  if (auth.user.role !== 'admin') return jsonResponse({ error: 'Acceso restringido a cuentas principales.' }, 403);

  const body = await parseJsonBody<{ id?: string; action?: string }>(context.request);
  const action = body.action;
  if (!body.id || (action !== 'ban' && action !== 'dismiss' && action !== 'unban')) {
    return jsonResponse({ error: 'Acción no válida.' }, 400);
  }
  const result = await resolveReport(context.env, String(body.id), action);
  if ('error' in result) return jsonResponse({ error: result.error }, 400);

  // Al vetar, se le saca también de la sala en vivo donde esté
  if (action === 'ban') await removeFromRooms(context.env as any, result.clientId, result.userId);

  const verb = action === 'ban' ? 'Vetó a' : action === 'unban' ? 'Quitó el veto a' : 'Descartó el reporte de';
  await addAuditEvent(context.env, 'admin', auth.user.email, `${verb} ${result.name}`);
  return jsonResponse({ ok: true });
}

export async function removeFromRooms(env: any, clientId: string, userId: string | null): Promise<void> {
  const db = env.DB || env.D1;
  if (!env.ROOM_DO || !db) return;
  let codes: string[] = [];
  try {
    const res = await db.prepare('SELECT code FROM live_rooms').all();
    codes = res.results.map((r: any) => String(r.code));
  } catch {
    return; // todavía no hay salas en vivo
  }
  await Promise.all(
    codes.map(async (code) => {
      try {
        const stub = env.ROOM_DO.get(env.ROOM_DO.idFromName(code));
        await stub.fetch(`https://room-do/admin?room=${encodeURIComponent(code)}`, {
          method: 'POST',
          body: JSON.stringify({ action: 'ban', clientId, userId }),
        });
      } catch {
        // si una sala no responde, el veto igual le impide volver a entrar
      }
    }),
  );
}
