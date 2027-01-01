import { requireAuth } from '../../_shared/auth.ts';
import { jsonResponse, parseJsonBody, type PagesContext } from '../../_shared/cf.ts';
import { isBanned } from '../../_shared/reports.ts';
import { readHistory } from '../../_shared/room-log.ts';
import { addAuditEvent, findUserByEmail } from '../../_shared/store.ts';
import { removeFromRooms } from './reports.ts';

// Control del dueño: historial de salas, bloqueos y bajas de cuentas
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  if (auth.user.role !== 'admin') return jsonResponse({ error: 'Acceso restringido a cuentas principales.' }, 403);
  const today = Number(new URL(context.request.url).searchParams.get('today')) || Date.now() - 86_400_000;
  const data = await readHistory(context.env, today);
  let blocked: string[] = [];
  try {
    const res = await (context.env as any).DB.prepare("SELECT key FROM bans WHERE key LIKE 'u:%'").all();
    blocked = res.results.map((r: any) => String(r.key).slice(2));
  } catch {
    // todavía no hay bloqueos
  }
  return jsonResponse({ ok: true, ...data, blocked });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const auth = await requireAuth(context);
  if ('errorResponse' in auth) return auth.errorResponse;
  if (auth.user.role !== 'admin') return jsonResponse({ error: 'Acceso restringido a cuentas principales.' }, 403);
  const { email, action } = await parseJsonBody<{ email?: string; action?: string }>(context.request);
  if (action !== 'block' && action !== 'unblock' && action !== 'delete') return jsonResponse({ error: 'Acción no válida.' }, 400);
  const target = await findUserByEmail(context.env, typeof email === 'string' ? email : '');
  if (!target) return jsonResponse({ error: 'Usuario no encontrado.' }, 404);
  if (action !== 'unblock' && (target.role === 'admin' || target.id === auth.user.id)) {
    return jsonResponse({ error: 'Primero quítale el permiso de administrador.' }, 400);
  }
  const db = (context.env as any).DB;
  if (!db) return jsonResponse({ error: 'No hay base de datos.' }, 503);
  await isBanned(context.env, '', target.id); // crea la tabla de vetos si falta
  const key = `u:${target.id}`;
  if (action === 'block') {
    await db.prepare('INSERT OR REPLACE INTO bans (key, report_id, created_at) VALUES (?, ?, ?)').bind(key, 'admin', Date.now()).run();
    await removeFromRooms(context.env, '', target.id);
  } else if (action === 'unblock') {
    await db.prepare('DELETE FROM bans WHERE key = ?').bind(key).run();
  } else {
    await db.prepare('DELETE FROM room_visit WHERE user_id = ?').bind(target.id).run().catch(() => {});
    // Una cuenta bloqueada no se borra: al volver a entrar quedaría libre
    if (await isBanned(context.env, '', target.id)) return jsonResponse({ error: 'Está bloqueada. Desbloquéala antes de eliminarla.' }, 400);
    try {
      await db.prepare('DELETE FROM suite_passes WHERE user_id = ?').bind(target.id).run();
    } catch {
      // nunca ha habido planes
    }
    await db.prepare('DELETE FROM users WHERE id = ?').bind(target.id).run();
  }
  const verb = { block: 'Bloqueó', unblock: 'Desbloqueó', delete: 'Eliminó la cuenta' }[action];
  await addAuditEvent(context.env, 'admin', auth.user.email, `${verb} ${target.email}`);
  return jsonResponse({ ok: true });
}
