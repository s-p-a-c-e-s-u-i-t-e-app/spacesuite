// Límites de las Suites, validados en el servidor.
// APAGADO salvo que en Cloudflare exista la variable SUITES con valor 1.
export const FREE_PEERS = 4; // Suite One
export const X_PEERS = 10; // Suite X
export const PASS_PEERS = 20; // Suite Deluxe
export const OWNER_PEERS = 1000; // salas del administrador: en la práctica sin tope
export const FREE_MS = 20 * 60_000;
export const FREE_WARN_MS = 17 * 60_000;

export const suitesOn = (env: any): boolean => String(env?.SUITES || '') === '1';

const TABLE = 'CREATE TABLE IF NOT EXISTS suite_passes (user_id TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)';

// Cada pago da su Suite: 1 día = One, 7 = X, un mes = Deluxe
const peersFor = (days: number): number => (days >= 30 ? PASS_PEERS : days >= 7 ? X_PEERS : FREE_PEERS);

async function readPass(env: any, userId: string): Promise<any> {
  await env.DB.prepare(TABLE).run();
  try {
    await env.DB.prepare(`ALTER TABLE suite_passes ADD COLUMN peers INTEGER NOT NULL DEFAULT ${PASS_PEERS}`).run();
  } catch {
    // La columna ya existe
  }
  return env.DB.prepare('SELECT expires_at, peers FROM suite_passes WHERE user_id = ?').bind(userId).first();
}

// Personas que permite el pase de la cuenta dueña de la sala (0 = sin pase vigente)
// Si la base falla devuelve null: no se corta ni se limita una reunión por un error nuestro.
export async function passPeers(env: any, userId: string | null | undefined): Promise<number | null> {
  if (!userId) return 0;
  try {
    const user = await env.DB.prepare('SELECT role FROM users WHERE id = ?').bind(userId).first();
    if (user?.role === 'admin') return PASS_PEERS;
    const pass = await readPass(env, userId);
    return Number(pass?.expires_at || 0) > Date.now() ? Number(pass.peers) : 0;
  } catch {
    return null;
  }
}

export async function isAdminUser(env: any, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  try {
    const user = await env.DB.prepare('SELECT role FROM users WHERE id = ?').bind(userId).first();
    return user?.role === 'admin';
  } catch {
    return false;
  }
}

const GRANTS = 'CREATE TABLE IF NOT EXISTS suite_grants (user_id TEXT PRIMARY KEY, at INTEGER NOT NULL)';
export const REPEAT_MS = 10 * 60_000;

// Anota la activación y dice si ya hubo otra hace muy poco. Es una sola escritura:
// dos toques seguidos no pasan los dos. "again" = el admin confirmó que sí quiere sumar.
export async function claimGrant(env: any, userId: string, again = false): Promise<boolean> {
  await env.DB.prepare(GRANTS).run();
  const now = Date.now();
  const res = await env.DB.prepare(
    'INSERT INTO suite_grants (user_id, at) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET at = excluded.at WHERE suite_grants.at < ?',
  )
    .bind(userId, now, again ? now + 1 : now - REPEAT_MS)
    .run();
  return Number(res?.meta?.changes ?? 0) > 0;
}

export async function releaseGrant(env: any, userId: string): Promise<void> {
  await env.DB.prepare(GRANTS).run();
  await env.DB.prepare('DELETE FROM suite_grants WHERE user_id = ?').bind(userId).run();
}

// Pase vigente de una cuenta, para "Mi plan". Si la base falla no se muestra nada.
export async function myPass(env: any, userId: string): Promise<{ until: number; peers: number } | null> {
  try {
    const p = await readPass(env, userId);
    return Number(p?.expires_at || 0) > Date.now() ? { until: Number(p.expires_at), peers: Number(p.peers) } : null;
  } catch {
    return null;
  }
}

// Da días de pase (se suman al vigente y se conserva la Suite mayor); 0 días lo quita
export async function givePass(env: any, userId: string, days: number): Promise<number> {
  const pass = await readPass(env, userId);
  const active = Number(pass?.expires_at || 0) > Date.now();
  const until = days > 0 ? Math.max(Date.now(), Number(pass?.expires_at || 0)) + days * 86_400_000 : 0;
  const peers = Math.max(peersFor(days), active ? Number(pass.peers) : 0);
  await env.DB.prepare('INSERT OR REPLACE INTO suite_passes (user_id, expires_at, peers) VALUES (?, ?, ?)')
    .bind(userId, until, peers)
    .run();
  return until;
}

// Pases vigentes, para mostrarlos en el panel de administración
export async function activePasses(env: any): Promise<Map<string, { until: number; peers: number }>> {
  try {
    await env.DB.prepare(TABLE).run();
    const { results } = await env.DB.prepare('SELECT * FROM suite_passes WHERE expires_at > ?').bind(Date.now()).all();
    return new Map((results || []).map((r: any) => [r.user_id, { until: Number(r.expires_at), peers: Number(r.peers ?? PASS_PEERS) }]));
  } catch {
    return new Map();
  }
}
