// Redes que cada persona elige mostrar. NEXO se agrega aquí y en js/socials.js cuando tenga enlace de perfil.
const RULES: Record<string, RegExp> = {
  x: /^[A-Za-z0-9_]{1,15}$/,
  telegram: /^[A-Za-z0-9_]{4,32}$/,
  whatsapp: /^[0-9]{10,15}$/,
};

export function cleanSocials(input: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input || typeof input !== 'object') return out;
  for (const [key, rule] of Object.entries(RULES)) {
    const value = (input as Record<string, unknown>)[key];
    if (typeof value === 'string' && rule.test(value)) out[key] = value;
  }
  return out;
}

const TABLE = "CREATE TABLE IF NOT EXISTS user_socials (user_id TEXT PRIMARY KEY, data TEXT NOT NULL DEFAULT '{}', updated_at INTEGER NOT NULL DEFAULT 0)";

export async function getSocials(env: any, userId: string): Promise<Record<string, string>> {
  const db = env?.DB;
  if (!db) return {};
  await db.prepare(TABLE).run();
  const row = await db.prepare('SELECT data FROM user_socials WHERE user_id = ?').bind(userId).first();
  try {
    return cleanSocials(JSON.parse(String(row?.data || '{}')));
  } catch {
    return {};
  }
}

export async function setSocials(env: any, userId: string, data: Record<string, string>): Promise<void> {
  const db = env?.DB;
  if (!db) throw new Error('sin base de datos');
  await db.prepare(TABLE).run();
  await db
    .prepare('INSERT INTO user_socials (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
    .bind(userId, JSON.stringify(data), Date.now())
    .run();
}
