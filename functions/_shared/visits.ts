// Movimientos por persona: entrada, salida, reconexiones, ciudad aproximada y tipo de teléfono. Se borran a los 90 días.
const TABLE =
  'CREATE TABLE IF NOT EXISTS room_visit (id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, user_id TEXT, joined_at INTEGER NOT NULL, left_at INTEGER NOT NULL DEFAULT 0, away INTEGER NOT NULL DEFAULT 0, reconnects INTEGER NOT NULL DEFAULT 0, city TEXT, country TEXT, lat REAL, lon REAL, device TEXT)';
const KEEP_MS = 90 * 86_400_000;

export interface Geo {
  city: string;
  country: string;
  lat: number | null;
  lon: number | null;
  device: string;
}

// Solo ciudad aproximada: las coordenadas se redondean a un decimal (unos 11 km). No se guarda la IP.
export function geoOf(request: any): Geo {
  const cf = request?.cf || {};
  const ua = String(request?.headers?.get('User-Agent') || '');
  const round = (v: unknown) => (Number.isFinite(parseFloat(String(v))) ? Math.round(parseFloat(String(v)) * 10) / 10 : null);
  return {
    city: String(cf.city || '').slice(0, 40),
    country: String(cf.country || '').slice(0, 2),
    lat: round(cf.latitude),
    lon: round(cf.longitude),
    device: /iPhone|iPad|iPod/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'Computadora',
  };
}

export async function trackVisits(db: any, room: any, open: Record<string, { id: string; away: boolean }>): Promise<void> {
  const now = Date.now();
  const peers: any[] = room.ended ? [] : room.peers;
  const here = new Set(peers.map((p) => p.clientId));
  const writes: any[] = [];
  for (const p of peers) {
    const seen = open[p.clientId];
    const away = Boolean(p.away);
    if (!seen) {
      const g: Partial<Geo> = room.geo?.[p.clientId] || {};
      const id = crypto.randomUUID();
      open[p.clientId] = { id, away };
      writes.push(
        db
          .prepare('INSERT INTO room_visit (id, code, name, user_id, joined_at, away, city, country, lat, lon, device) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(id, room.meta.code, p.name, room.accounts?.[p.clientId] || null, now, away ? 1 : 0, g.city || '', g.country || '', g.lat ?? null, g.lon ?? null, g.device || ''),
      );
    } else if (seen.away !== away) {
      seen.away = away;
      writes.push(db.prepare('UPDATE room_visit SET away = ?, reconnects = reconnects + ? WHERE id = ?').bind(away ? 1 : 0, away ? 0 : 1, seen.id));
    }
  }
  for (const [clientId, v] of Object.entries(open)) {
    if (here.has(clientId)) continue;
    writes.push(db.prepare('UPDATE room_visit SET left_at = ? WHERE id = ?').bind(now, v.id));
    delete open[clientId];
  }
  if (!writes.length) return;
  await db.prepare(TABLE).run();
  for (const w of writes) await w.run();
}

export async function readVisits(db: any) {
  await db.prepare(TABLE).run();
  await db.prepare('DELETE FROM room_visit WHERE joined_at < ?').bind(Date.now() - KEEP_MS).run();
  const res = await db
    .prepare(
      'SELECT v.*, u.email AS email, u.name AS account FROM room_visit v LEFT JOIN users u ON u.id = v.user_id ORDER BY v.joined_at DESC LIMIT 500',
    )
    .all();
  return res.results.map((r: any) => ({
    code: String(r.code),
    name: String(r.name),
    email: r.email ? String(r.email) : '',
    joinedAt: Number(r.joined_at),
    leftAt: Number(r.left_at),
    away: Boolean(r.away),
    reconnects: Number(r.reconnects),
    city: String(r.city || ''),
    country: String(r.country || ''),
    lat: r.lat === null ? null : Number(r.lat),
    lon: r.lon === null ? null : Number(r.lon),
    device: String(r.device || ''),
  }));
}
