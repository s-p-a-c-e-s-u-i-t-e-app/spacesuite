// Fotos que salen al compartir el enlace en redes (las sube Administración)
import type { PagesEnv } from './cf.ts';

export const MAX_SHARE_PHOTOS = 6;
const MAX_B64 = 600_000; // cabe en una fila de D1 y WhatsApp la acepta

async function table(env: PagesEnv) {
  const db = env.DB || env.D1;
  if (!db) return null;
  await db
    .prepare('CREATE TABLE IF NOT EXISTS share_photos (id TEXT PRIMARY KEY, data TEXT NOT NULL, active INTEGER NOT NULL, created_at INTEGER NOT NULL)')
    .run();
  return db;
}

export async function listSharePhotos(env: PagesEnv) {
  const db = await table(env);
  if (!db) return [];
  const res = await db.prepare('SELECT id, active FROM share_photos ORDER BY created_at DESC').all<{ id: string; active: number }>();
  return res.results.map((r) => ({ id: String(r.id), active: Boolean(r.active) }));
}

export async function activeShareId(env: PagesEnv): Promise<string | null> {
  return (await listSharePhotos(env)).find((p) => p.active)?.id || null;
}

export function cleanJpeg(image: unknown): { error: string } | { data: string } {
  const data = typeof image === 'string' && image.startsWith('data:image/jpeg;base64,') ? image.slice(23) : '';
  // /9j/ es el inicio de todo JPEG
  if (!data.startsWith('/9j/') || !/^[A-Za-z0-9+/]+=*$/.test(data)) return { error: 'La foto no es válida.' };
  if (data.length > MAX_B64) return { error: 'La foto pesa demasiado.' };
  return { data };
}

export async function addSharePhoto(env: PagesEnv, image: unknown): Promise<{ error: string } | { ok: true }> {
  const clean = cleanJpeg(image);
  if ('error' in clean) return clean;
  const { data } = clean;
  const db = await table(env);
  if (!db) return { error: 'No hay base de datos.' };
  if ((await listSharePhotos(env)).length >= MAX_SHARE_PHOTOS) return { error: `Máximo ${MAX_SHARE_PHOTOS} fotos. Borra una.` };
  const id = crypto.randomUUID();
  await db.prepare('UPDATE share_photos SET active = 0').run();
  await db.prepare('INSERT INTO share_photos (id, data, active, created_at) VALUES (?, ?, 1, ?)').bind(id, data, Date.now()).run();
  return { ok: true };
}

// id vacío = volver a la imagen original
export async function useSharePhoto(env: PagesEnv, id: string): Promise<void> {
  const db = await table(env);
  if (db) await db.prepare('UPDATE share_photos SET active = CASE WHEN id = ? THEN 1 ELSE 0 END').bind(id).run();
}

export async function deleteSharePhoto(env: PagesEnv, id: string): Promise<void> {
  const db = await table(env);
  if (db) await db.prepare('DELETE FROM share_photos WHERE id = ?').bind(id).run();
}

export async function sharePhotoResponse(env: PagesEnv, id: string): Promise<Response> {
  const db = await table(env);
  const row = db ? await db.prepare('SELECT data FROM share_photos WHERE id = ?').bind(id).first<{ data: string }>() : null;
  if (!row) return new Response('No encontrada', { status: 404 });
  const bytes = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' } });
}
