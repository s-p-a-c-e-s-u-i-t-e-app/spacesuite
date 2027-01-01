// Historial de salas realmente abiertas: cuenta dueña, personas distintas y máximo a la vez
import type { PagesEnv } from './cf.ts';
import { readVisits, trackVisits } from './visits.ts';

const TABLE =
  'CREATE TABLE IF NOT EXISTS room_log (id TEXT PRIMARY KEY, code TEXT NOT NULL, user_id TEXT, host_name TEXT NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER NOT NULL DEFAULT 0, people INTEGER NOT NULL, peak INTEGER NOT NULL)';

export interface OpenLog {
  id: string;
  startedAt: number;
  seen: string[];
  peak: number;
  sig: string;
  open?: Record<string, { id: string; away: boolean }>;
}

// Se llama en cada cambio de la sala; escribe solo cuando cambia algo que se anota.
export async function trackRoom(env: any, room: any): Promise<void> {
  const db = env?.DB;
  if (!db) return;
  try {
    const live = !room.ended && room.peers.length > 0;
    let log: OpenLog | null = room.log || null;
    if (!live) {
      if (!log) return;
      await trackVisits(db, { ...room, ended: true }, (log.open ||= {}));
      await db.prepare(TABLE).run();
      await db.prepare('UPDATE room_log SET ended_at = ? WHERE id = ?').bind(Date.now(), log.id).run();
      room.log = null;
      return;
    }
    log ||= { id: crypto.randomUUID(), startedAt: Date.now(), seen: [], peak: 0, sig: '' };
    await trackVisits(db, room, (log.open ||= {}));
    room.log = log;
    for (const p of room.peers) if (!log.seen.includes(p.clientId) && log.seen.length < 500) log.seen.push(p.clientId);
    log.peak = Math.max(log.peak, room.peers.length);
    const host = room.peers.find((p: any) => p.peerId === room.meta.hostId)?.name || room.peers[0].name;
    const sig = `${log.seen.length}:${log.peak}:${room.ownerUserId || ''}`;
    if (sig !== log.sig) {
      await db.prepare(TABLE).run();
      await db
        .prepare(
          'INSERT INTO room_log (id, code, user_id, host_name, started_at, people, peak) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, people = excluded.people, peak = excluded.peak',
        )
        .bind(log.id, room.meta.code, room.ownerUserId || null, host, log.startedAt, log.seen.length, log.peak)
        .run();
      log.sig = sig;
    }
    room.log = log;
  } catch {
    // El historial es secundario: la sala sigue funcionando
  }
}

export async function readHistory(env: PagesEnv, today: number) {
  const db = (env as any).DB;
  if (!db) return { history: [], visits: [], stats: {}, totals: { rooms: 0, today: 0, week: 0, people: 0 } };
  await db.prepare(TABLE).run();
  const week = Date.now() - 7 * 86_400_000;
  const [list, per, totals] = await Promise.all([
    db
      .prepare(
        'SELECT l.*, u.name AS account_name, u.email AS account_email FROM room_log l LEFT JOIN users u ON u.id = l.user_id ORDER BY l.started_at DESC LIMIT 200',
      )
      .all(),
    db.prepare('SELECT user_id, COUNT(*) AS rooms, SUM(people) AS people, MAX(started_at) AS last FROM room_log GROUP BY user_id').all(),
    db
      .prepare(
        'SELECT COUNT(*) AS rooms, COALESCE(SUM(people), 0) AS people, COALESCE(SUM(started_at >= ?), 0) AS today, COALESCE(SUM(started_at >= ?), 0) AS week FROM room_log',
      )
      .bind(today, week)
      .first(),
  ]);
  return {
    visits: await readVisits(db),
    history: list.results.map((r: any) => ({
      code: String(r.code),
      host: String(r.host_name),
      account: r.account_name ? String(r.account_name) : '',
      email: r.account_email ? String(r.account_email) : '',
      startedAt: Number(r.started_at),
      endedAt: Number(r.ended_at),
      people: Number(r.people),
      peak: Number(r.peak),
    })),
    stats: Object.fromEntries(
      per.results.filter((r: any) => r.user_id).map((r: any) => [r.user_id, { rooms: Number(r.rooms), people: Number(r.people), last: Number(r.last) }]),
    ),
    totals: { rooms: Number(totals.rooms), today: Number(totals.today), week: Number(totals.week), people: Number(totals.people) },
  };
}
