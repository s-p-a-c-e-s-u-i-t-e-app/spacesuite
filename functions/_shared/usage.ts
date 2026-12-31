// Consumo por cuenta: cuánto tiempo estuvo cada cuenta en salas y cuánto video estimado le llegó.
// Solo guarda cuenta, tiempos y cuántas personas había; nunca ubicación ni contenido.
import type { PagesEnv } from './cf.ts';

const TABLE =
  'CREATE TABLE IF NOT EXISTS usage_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, room_code TEXT NOT NULL, peer_id TEXT NOT NULL, joined_at INTEGER NOT NULL, left_at INTEGER NOT NULL DEFAULT 0, peers_at_join INTEGER NOT NULL DEFAULT 1)';

// Estimación: cada persona que se ve recibe unos 300 kbps de video. Cloudflare cobra el real; esto es una guía.
const BITS_PER_SECOND_PER_STREAM = 300_000;
// Una sesión que quedó abierta (la pestaña se cerró sin avisar) cuenta como máximo 4 horas
const MAX_SESSION_MS = 4 * 3_600_000;
const FREE_GB = 1000;

export async function openUsage(env: any, userId: string, roomCode: string, peerId: string, peersAtJoin: number): Promise<void> {
  const db = env?.DB;
  if (!db || !userId) return;
  try {
    await db.prepare(TABLE).run();
    await db
      .prepare('INSERT INTO usage_sessions (id, user_id, room_code, peer_id, joined_at, peers_at_join) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), userId, roomCode, peerId, Date.now(), Math.max(1, peersAtJoin))
      .run();
  } catch {
    // El consumo es secundario: la sala sigue funcionando
  }
}

export async function closeUsage(env: any, roomCode: string, peerId: string): Promise<void> {
  const db = env?.DB;
  if (!db) return;
  try {
    await db.prepare(TABLE).run();
    await db
      .prepare('UPDATE usage_sessions SET left_at = ? WHERE room_code = ? AND peer_id = ? AND left_at = 0')
      .bind(Date.now(), roomCode, peerId)
      .run();
  } catch {
    // ver arriba
  }
}

function gbFor(ms: number, peers: number): number {
  const seconds = Math.max(0, ms) / 1000;
  return (seconds * Math.max(1, peers) * BITS_PER_SECOND_PER_STREAM) / 8 / 1e9;
}

export async function usageReport(env: PagesEnv) {
  const db = (env as any).DB;
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).getTime();
  const empty = { month: { gb: 0, freeGb: FREE_GB, percent: 0 }, users: [], plans: [] as any[] };
  if (!db) return empty;
  await db.prepare(TABLE).run();
  const now = Date.now();
  const rows = await db
    .prepare(
      `SELECT s.user_id, s.joined_at, s.left_at, s.peers_at_join, u.name, u.email, u.plan
       FROM usage_sessions s LEFT JOIN users u ON u.id = s.user_id
       WHERE s.joined_at >= ? OR s.left_at >= ? OR s.left_at = 0`,
    )
    .bind(monthStart, monthStart)
    .all();

  const byUser = new Map<string, any>();
  let monthGb = 0;
  for (const r of rows.results as any[]) {
    // Sesión cerrada: cuenta completa. Sesión que nunca se cerró: máximo 4 horas
    const end = Number(r.left_at) || Math.min(now, Number(r.joined_at) + MAX_SESSION_MS);
    const inMonth = Math.max(0, Math.min(end, now) - Math.max(Number(r.joined_at), monthStart));
    const gb = gbFor(inMonth, Number(r.peers_at_join));
    monthGb += gb;
    const key = String(r.user_id);
    const item = byUser.get(key) || {
      name: String(r.name || ''),
      email: String(r.email || ''),
      plan: String(r.plan || ''),
      sessions: 0,
      minutesMonth: 0,
      gbMonth: 0,
      lastJoin: 0,
    };
    if (Number(r.joined_at) >= monthStart) item.sessions += 1;
    item.minutesMonth += inMonth / 60000;
    item.gbMonth += gb;
    item.lastJoin = Math.max(item.lastJoin, Number(r.joined_at));
    byUser.set(key, item);
  }

  const users = [...byUser.values()]
    .map((u) => ({ ...u, minutesMonth: Math.round(u.minutesMonth), gbMonth: Number(u.gbMonth.toFixed(3)) }))
    .sort((a, b) => b.gbMonth - a.gbMonth);

  const plans = new Map<string, { plan: string; accounts: number; gb: number }>();
  for (const u of users) {
    const p = plans.get(u.plan) || { plan: u.plan || 'Sin plan', accounts: 0, gb: 0 };
    p.accounts += 1;
    p.gb += u.gbMonth;
    plans.set(u.plan, p);
  }

  return {
    month: { gb: Number(monthGb.toFixed(3)), freeGb: FREE_GB, percent: Math.round((monthGb / FREE_GB) * 1000) / 10 },
    users,
    plans: [...plans.values()].map((p) => ({ ...p, gb: Number(p.gb.toFixed(3)) })).sort((a, b) => b.gb - a.gb),
  };
}
