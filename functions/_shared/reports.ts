// Reportes y vetos: quien está en una sala reporta; solo Administración decide
import type { D1Database, PagesEnv } from './cf.ts';

export const REPORT_REASONS: Record<string, string> = {
  menor: 'Parece menor de 18',
  acoso: 'Acoso o insultos',
  captura: 'Graba o captura sin permiso',
  estafa: 'Estafa o publicidad',
  otro: 'Otro motivo',
};

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const ready = new WeakSet<object>();

async function getDb(env: PagesEnv): Promise<D1Database | null> {
  const db = env?.DB || env?.D1;
  if (!db) return null;
  if (!ready.has(db as unknown as object)) {
    await db
      .prepare(
        'CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, room TEXT NOT NULL, reporter_name TEXT NOT NULL, reporter_key TEXT NOT NULL, target_name TEXT NOT NULL, target_key TEXT NOT NULL, target_user TEXT, reason TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL)',
      )
      .run();
    await db.prepare('CREATE TABLE IF NOT EXISTS bans (key TEXT PRIMARY KEY, report_id TEXT NOT NULL, created_at INTEGER NOT NULL)').run();
    ready.add(db as unknown as object);
  }
  return db;
}

export async function isBanned(env: PagesEnv, clientId: string, userId?: string | null): Promise<boolean> {
  try {
    const db = await getDb(env);
    if (!db) return false;
    const row = await db
      .prepare('SELECT key FROM bans WHERE key = ? OR key = ? LIMIT 1')
      .bind(`c:${clientId}`, userId ? `u:${userId}` : `c:${clientId}`)
      .first<{ key: string }>();
    return Boolean(row);
  } catch {
    return false;
  }
}

export async function fileReport(
  env: PagesEnv,
  r: { room: string; reporterName: string; reporterKey: string; targetName: string; targetKey: string; targetUser: string | null; reason: string },
): Promise<'ok' | 'limit' | 'fail'> {
  try {
    const db = await getDb(env);
    if (!db) return 'fail';
    // Repetir el mismo reporte no crea otro
    const same = await db
      .prepare("SELECT id FROM reports WHERE reporter_key = ? AND target_key = ? AND reason = ? AND status = 'new' LIMIT 1")
      .bind(r.reporterKey, r.targetKey, r.reason)
      .first<{ id: string }>();
    if (same) return 'ok';
    const recent = await db
      .prepare('SELECT COUNT(*) AS n FROM reports WHERE reporter_key = ? AND created_at > ?')
      .bind(r.reporterKey, Date.now() - WINDOW_MS)
      .first<{ n: number }>();
    if (Number(recent?.n || 0) >= MAX_PER_WINDOW) return 'limit';
    await db
      .prepare("INSERT INTO reports (id, room, reporter_name, reporter_key, target_name, target_key, target_user, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)")
      .bind(crypto.randomUUID(), r.room, r.reporterName, r.reporterKey, r.targetName, r.targetKey, r.targetUser, r.reason, Date.now())
      .run();
    return 'ok';
  } catch {
    return 'fail';
  }
}

// Lo que ve Administración: nunca salen las llaves de los teléfonos
export async function listReports(env: PagesEnv) {
  const db = await getDb(env);
  if (!db) return [];
  const res = await db
    .prepare("SELECT * FROM reports ORDER BY CASE status WHEN 'new' THEN 0 WHEN 'banned' THEN 1 ELSE 2 END, created_at DESC LIMIT 60")
    .all<Record<string, unknown>>();
  return res.results.map((r) => ({
    id: String(r.id),
    room: String(r.room),
    reporter: String(r.reporter_name),
    target: String(r.target_name),
    account: Boolean(r.target_user),
    reason: REPORT_REASONS[String(r.reason)] || 'Otro motivo',
    status: String(r.status),
    timestamp: Number(r.created_at),
  }));
}

export async function resolveReport(
  env: PagesEnv,
  id: string,
  action: 'ban' | 'dismiss' | 'unban',
): Promise<{ error: string } | { name: string; clientId: string; userId: string | null }> {
  const db = await getDb(env);
  if (!db) return { error: 'No hay base de datos.' };
  const r = await db.prepare('SELECT * FROM reports WHERE id = ? LIMIT 1').bind(id).first<Record<string, unknown>>();
  if (!r) return { error: 'El reporte ya no existe.' };
  const clientId = String(r.target_key);
  const userId = r.target_user ? String(r.target_user) : null;
  if (action === 'dismiss') {
    await db.prepare("UPDATE reports SET status = 'dismissed' WHERE id = ? AND status = 'new'").bind(id).run();
  } else if (action === 'ban') {
    if (userId) {
      const u = await db.prepare('SELECT role FROM users WHERE id = ? LIMIT 1').bind(userId).first<{ role?: string }>();
      if (u?.role === 'admin') return { error: 'No se puede vetar a un administrador.' };
    }
    const keys = [`c:${clientId}`, ...(userId ? [`u:${userId}`] : [])];
    for (const key of keys) {
      await db.prepare('INSERT OR REPLACE INTO bans (key, report_id, created_at) VALUES (?, ?, ?)').bind(key, id, Date.now()).run();
    }
    await db.prepare("UPDATE reports SET status = 'banned' WHERE id = ?").bind(id).run();
    // Los demás reportes pendientes de la misma persona quedan resueltos
    await db.prepare("UPDATE reports SET status = 'dismissed' WHERE target_key = ? AND status = 'new'").bind(clientId).run();
  } else {
    await db.prepare('DELETE FROM bans WHERE key = ? OR key = ?').bind(`c:${clientId}`, userId ? `u:${userId}` : `c:${clientId}`).run();
    await db.prepare("UPDATE reports SET status = 'dismissed' WHERE target_key = ? AND status = 'banned'").bind(clientId).run();
  }
  return { name: String(r.target_name), clientId, userId };
}
