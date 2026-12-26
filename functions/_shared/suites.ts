// Límites de las Suites, validados en el servidor.
// APAGADO salvo que en Cloudflare exista la variable SUITES con valor 1.
export const FREE_PEERS = 4; // Suite One
export const PASS_PEERS = 20; // Suite X (5-10) y Suite Deluxe (11-20)
export const OWNER_PEERS = 1000; // salas del administrador: en la práctica sin tope
export const FREE_MS = 20 * 60_000;
export const FREE_WARN_MS = 17 * 60_000;

export const suitesOn = (env: any): boolean => String(env?.SUITES || '') === '1';

const TABLE = 'CREATE TABLE IF NOT EXISTS suite_passes (user_id TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)';

// ¿La cuenta dueña de la sala puede usarla sin límites? (administrador o pase vigente)
// Si la base falla devuelve null: no se corta ni se limita una reunión por un error nuestro.
export async function hasPass(env: any, userId: string | null | undefined): Promise<boolean | null> {
  if (!userId) return false;
  try {
    const user = await env.DB.prepare('SELECT role FROM users WHERE id = ?').bind(userId).first();
    if (user?.role === 'admin') return true;
    await env.DB.prepare(TABLE).run();
    const pass = await env.DB.prepare('SELECT expires_at FROM suite_passes WHERE user_id = ?').bind(userId).first();
    return Number(pass?.expires_at || 0) > Date.now();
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

// Da días de pase a una cuenta (se suman al pase vigente); 0 días lo quita
export async function givePass(env: any, userId: string, days: number): Promise<number> {
  await env.DB.prepare(TABLE).run();
  const pass = await env.DB.prepare('SELECT expires_at FROM suite_passes WHERE user_id = ?').bind(userId).first();
  const until = days > 0 ? Math.max(Date.now(), Number(pass?.expires_at || 0)) + days * 86_400_000 : 0;
  await env.DB.prepare('INSERT OR REPLACE INTO suite_passes (user_id, expires_at) VALUES (?, ?)').bind(userId, until).run();
  return until;
}
