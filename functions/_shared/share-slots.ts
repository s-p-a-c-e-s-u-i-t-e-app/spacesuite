// Portada y título propios para cada botón de compartir. Solo las cambia el dueño.
import type { PagesEnv } from './cf.ts';
import { cleanJpeg } from './share-photos.ts';

export const SLOTS = ['app', 'sala', 'native', 'wa', 'tg', 'x', 'mail', 'reddit', 'copy', 'qr'];

export const isOwner = (env: PagesEnv, email: string): boolean => {
  const owner = String(env.ADMIN_EMAIL || '').trim().toLowerCase();
  return Boolean(owner) && String(email || '').trim().toLowerCase() === owner;
};

async function table(env: PagesEnv) {
  const db = env.DB || env.D1;
  if (!db) return null;
  await db
    .prepare('CREATE TABLE IF NOT EXISTS share_slots (slot TEXT PRIMARY KEY, data TEXT NOT NULL, title TEXT NOT NULL, updated_at INTEGER NOT NULL)')
    .run();
  return db;
}

export async function listSlots(env: PagesEnv) {
  const db = await table(env);
  if (!db) return [];
  const res = await db.prepare("SELECT slot, title, updated_at, data <> '' AS img FROM share_slots").all<Record<string, unknown>>();
  return res.results.map((r) => ({ slot: String(r.slot), title: String(r.title), v: Number(r.updated_at), image: Boolean(r.img) }));
}

// image vacía = conservar la que había
export async function saveSlot(env: PagesEnv, slot: string, image: unknown, title: unknown): Promise<{ error: string } | { ok: true }> {
  if (!SLOTS.includes(slot)) return { error: 'Botón no válido.' };
  let data = '';
  if (image) {
    const clean = cleanJpeg(image);
    if ('error' in clean) return clean;
    data = clean.data;
  }
  const db = await table(env);
  if (!db) return { error: 'No hay base de datos.' };
  const text = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 90);
  await db
    .prepare(
      "INSERT INTO share_slots (slot, data, title, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(slot) DO UPDATE SET data = CASE WHEN excluded.data = '' THEN share_slots.data ELSE excluded.data END, title = excluded.title, updated_at = excluded.updated_at",
    )
    .bind(slot, data, text, Date.now())
    .run();
  return { ok: true };
}

export async function clearSlot(env: PagesEnv, slot: string): Promise<void> {
  const db = await table(env);
  if (db) await db.prepare('DELETE FROM share_slots WHERE slot = ?').bind(slot).run();
}

export async function slotImageResponse(env: PagesEnv, slot: string): Promise<Response> {
  const db = await table(env);
  const row = db ? await db.prepare('SELECT data FROM share_slots WHERE slot = ?').bind(slot).first<{ data: string }>() : null;
  if (!row?.data) return new Response('No encontrada', { status: 404 });
  const bytes = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' } });
}

// s=sala.wa -> manda la portada de WhatsApp; si no tiene, la del motivo (sala)
export async function pickSlot(env: PagesEnv, param: string | null) {
  const [reason, via] = String(param || '').split('.');
  if (!SLOTS.includes(reason)) return { image: null, title: '' };
  const all = await listSlots(env);
  const order = [via, reason].map((key) => all.find((s) => s.slot === key));
  const img = order.find((s) => s?.image);
  return {
    image: img ? `/api/share/slot/${img.slot}.jpg?v=${img.v}` : null,
    title: order.find((s) => s?.title)?.title || '',
  };
}
