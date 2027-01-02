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
// Un mapa por zona nunca muestra una zona con menos de este número de cuentas
const MIN_ZONE_ACCOUNTS = 3;
const ZONE_TABLE =
  'CREATE TABLE IF NOT EXISTS user_zones (user_id TEXT PRIMARY KEY, estado TEXT NOT NULL DEFAULT \'\', municipio TEXT NOT NULL DEFAULT \'\', visible INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0)';

// Columnas agregadas después; si ya existen, la base responde con error y se ignora
async function prepareZones(db: any): Promise<void> {
  await db.prepare(ZONE_TABLE).run();
  for (const col of ['pais', 'origen']) {
    try {
      await db.prepare(`ALTER TABLE user_zones ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`).run();
    } catch {
      // ya existe
    }
  }
}

// Ciudad, estado y país de cada cuenta, para el panel de Administrador
export async function zonesByUser(env: any): Promise<Map<string, { lugar: string; origen: string }>> {
  const out = new Map<string, { lugar: string; origen: string }>();
  const db = env?.DB;
  if (!db) return out;
  await prepareZones(db);
  const { results } = await db.prepare("SELECT user_id, estado, municipio, pais, origen FROM user_zones WHERE estado <> ''").all();
  for (const r of results || []) {
    const parts = [r.municipio, r.estado, r.pais].map((x) => String(x || '')).filter(Boolean);
    out.set(String(r.user_id), { lugar: [...new Set(parts)].join(', '), origen: String(r.origen || 'escrita') });
  }
  return out;
}

export async function getZone(env: any, userId: string) {
  const db = env?.DB;
  if (!db) return { estado: '', municipio: '', visible: false };
  await db.prepare(ZONE_TABLE).run();
  const row = await db.prepare('SELECT estado, municipio, visible FROM user_zones WHERE user_id = ?').bind(userId).first();
  return row ? { estado: String(row.estado), municipio: String(row.municipio), visible: Boolean(row.visible) } : { estado: '', municipio: '', visible: false };
}

// Solo lo que la persona eligió; un campo vacío o "visible" apagado no se muestra en ningún mapa
export async function setZone(env: any, userId: string, estado: string, municipio: string, visible: boolean, pais = '', origen = 'escrita'): Promise<void> {
  const db = env?.DB;
  if (!db) throw new Error('sin base de datos');
  await prepareZones(db);
  await db
    .prepare(
      'INSERT INTO user_zones (user_id, estado, municipio, visible, updated_at, pais, origen) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET estado = excluded.estado, municipio = excluded.municipio, visible = excluded.visible, updated_at = excluded.updated_at, pais = excluded.pais, origen = excluded.origen',
    )
    .bind(userId, estado, municipio, visible ? 1 : 0, Date.now(), pais, origen)
    .run();
}

// Personas que están en una sala ahora mismo (sesión abierta y no más vieja que el límite)
export async function livePresence(env: any) {
  const db = env?.DB;
  if (!db) return [];
  await db.prepare(TABLE).run();
  const since = Date.now() - MAX_SESSION_MS;
  const rows = await db
    .prepare(
      `SELECT u.name, u.plan, s.room_code, s.joined_at FROM usage_sessions s LEFT JOIN users u ON u.id = s.user_id
       WHERE s.left_at = 0 AND s.joined_at >= ? ORDER BY s.joined_at DESC LIMIT 200`,
    )
    .bind(since)
    .all();
  return (rows.results as any[]).map((r) => ({
    name: String(r.name || ''),
    plan: String(r.plan || ''),
    roomCode: String(r.room_code),
    joinedAt: Number(r.joined_at),
  }));
}

// Cuentas por zona elegida por la persona. Zonas con pocas cuentas se juntan y no se muestran por nombre.
export async function zoneCounts(env: any) {
  const db = env?.DB;
  if (!db) return { zones: [], hidden: 0 };
  await db.prepare(ZONE_TABLE).run();
  const rows = await db
    .prepare("SELECT estado, municipio FROM user_zones WHERE visible = 1 AND estado <> ''")
    .all();
  const counts = new Map<string, number>();
  for (const r of rows.results as any[]) {
    const key = `${String(r.estado)}|${String(r.municipio || '')}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const zones: Array<{ estado: string; municipio: string; accounts: number }> = [];
  let hidden = 0;
  for (const [key, accounts] of counts) {
    const [estado, municipio] = key.split('|');
    if (accounts >= MIN_ZONE_ACCOUNTS) zones.push({ estado, municipio, accounts });
    else hidden += accounts;
  }
  zones.sort((a, b) => b.accounts - a.accounts);
  return { zones, hidden };
}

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
  const empty = { month: { gb: 0, freeGb: FREE_GB, percent: 0 }, users: [], plans: [] as any[], presence: [] as any[], zones: { zones: [] as any[], hidden: 0 } };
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
    presence: await livePresence(env),
    zones: await zoneCounts(env),
  };
}
