// MEN: registro de modelos con revisión del dueño. Identificación y selfie viven solo en D1 y se borran al decidir.
import { requireAuth } from '../_shared/auth.ts';
import { jsonResponse, type D1Database, type PagesContext, type PagesEnv } from '../_shared/cf.ts';
import { isOwner } from '../_shared/share-slots.ts';
import { cleanJpeg } from '../_shared/share-photos.ts';
import { addAuditEvent, getAuthSecret } from '../_shared/store.ts';
import { signTokenPayload, verifyTokenPayload } from '../_shared/crypto.ts';
import { verifyGoogleToken } from './auth/firebase.ts';

// 0 = prueba de lanzamiento: $1 por 7 días, una sola vez por cuenta y por número
export const MEN_PRICES: Record<number, number> = { 0: 1, 7: 259, 14: 399, 28: 599 };
const DAY = 86_400_000;
const REASONS = ['menor', 'fotos', 'sexual', 'estafa', 'otro'];
const GESTURES = [
  'dos dedos en la mejilla', 'la mano abierta junto a la cara', 'el pulgar arriba bajo la barbilla',
  'un dedo en la frente', 'la mano sobre el hombro contrario', 'tres dedos junto a la oreja',
];

type Row = Record<string, any>;
const fail = (error: string, status = 400) => jsonResponse({ ok: false, error }, status);
const digits = (n: number) => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10 ** n).padStart(n, '0');

async function getDb(env: PagesEnv): Promise<D1Database | null> {
  const db = env.DB || env.D1;
  if (!db) return null;
  for (const sql of [
    'CREATE TABLE IF NOT EXISTS men_profiles (id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, email TEXT NOT NULL, name TEXT NOT NULL, bio TEXT NOT NULL, phone TEXT NOT NULL, days INTEGER NOT NULL, status TEXT NOT NULL, wa_code TEXT NOT NULL, wa_ok INTEGER NOT NULL, wa_tries INTEGER NOT NULL, task TEXT NOT NULL, note TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS men_photos (id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, pos INTEGER NOT NULL, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS men_docs (profile_id TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (profile_id, kind))',
    'CREATE TABLE IF NOT EXISTS men_trials (phone_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, used_at INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS men_tasks (user_id TEXT PRIMARY KEY, task TEXT NOT NULL, expires_at INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS men_reports (profile_id TEXT NOT NULL, who TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (profile_id, who))',
    // Referidos: un solo nivel, premio en días
    'CREATE TABLE IF NOT EXISTS men_codes (code TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, bonus INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS men_referrals (user_id TEXT PRIMARY KEY, phone_hash TEXT NOT NULL UNIQUE, code TEXT NOT NULL, rewarded_at INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS men_paid (phone_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS men_checks (profile_id TEXT PRIMARY KEY, birth TEXT NOT NULL, flags TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS men_hashes (hash TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY (hash, user_id))',
    'CREATE TABLE IF NOT EXISTS men_stats (profile_id TEXT NOT NULL, day TEXT NOT NULL, views INTEGER NOT NULL, taps INTEGER NOT NULL, PRIMARY KEY (profile_id, day))',
    'CREATE TABLE IF NOT EXISTS men_payments (id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, amount INTEGER NOT NULL, days INTEGER NOT NULL, at INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS men_links (days INTEGER PRIMARY KEY, url TEXT NOT NULL)',
    // Renovación semanal con el link recurrente de Clip. stop = 1: falta cancelar el cobro en Clip
    'CREATE TABLE IF NOT EXISTS men_auto (user_id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, stop INTEGER NOT NULL)',
  ]) await db.prepare(sql).run();
  return db;
}

const one = (db: D1Database, sql: string, ...v: Array<string | number>) => db.prepare(sql).bind(...v).first<Row>();
const run = (db: D1Database, sql: string, ...v: Array<string | number>) => db.prepare(sql).bind(...v).run();
const many = async (db: D1Database, sql: string, ...v: Array<string | number>) =>
  (await db.prepare(sql).bind(...v).all<Row>()).results;

const photoIds = async (db: D1Database, id: string) =>
  (await many(db, 'SELECT id FROM men_photos WHERE profile_id = ? ORDER BY pos', id)).map((r) => String(r.id));

const isLive = (p: Row | null) => Boolean(p) && p!.status === 'activo' && Number(p!.expires_at) > Date.now();

// El enlace puesto en el panel manda; si no hay, la variable de Cloudflare
async function payLink(env: PagesEnv, db: D1Database, days: number): Promise<string> {
  const saved = await one(db, 'SELECT url FROM men_links WHERE days = ?', days);
  const url = String(saved?.url || (env as any)[`CLIP_MEN_${days || 'PRUEBA'}`] || '').trim();
  return url.startsWith('https://') ? url : '';
}

function ageOf(birth: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return -1;
  const d = new Date(`${birth}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== birth) return -1;
  const now = new Date();
  const passed = now.getUTCMonth() > d.getUTCMonth() || (now.getUTCMonth() === d.getUTCMonth() && now.getUTCDate() >= d.getUTCDate());
  return now.getUTCFullYear() - d.getUTCFullYear() - (passed ? 0 : 1);
}

async function count(db: D1Database, id: string, column: 'views' | 'taps') {
  const day = new Date().toISOString().slice(0, 10);
  await run(db, 'INSERT OR IGNORE INTO men_stats (profile_id, day, views, taps) VALUES (?, ?, 0, 0)', id, day);
  await run(db, `UPDATE men_stats SET ${column} = ${column} + 1 WHERE profile_id = ? AND day = ?`, id, day);
}

async function hashOf(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}

// La marca de la prueba se queda aunque el perfil se dé de baja
const trialUsed = async (db: D1Database, userId: string, phone: string) =>
  Boolean(await one(db, 'SELECT used_at FROM men_trials WHERE user_id = ? OR phone_hash = ?', userId, await hashOf(`trial:${phone}`)));

const REF = { give: 7, get: 3, max: 4 };
const phoneHash = (phone: unknown) => hashOf(`paid:${phone}`);

async function codeOf(db: D1Database, userId: string): Promise<Row> {
  await run(db, 'INSERT OR IGNORE INTO men_codes (code, user_id, bonus) VALUES (?, ?, 0)', crypto.randomUUID().slice(0, 8), userId);
  return (await one(db, 'SELECT code, bonus FROM men_codes WHERE user_id = ?', userId))!;
}

// Invitación pendiente de premio de quien está por pagar
const pendingRef = (db: D1Database, userId: string) =>
  one(db, 'SELECT code FROM men_referrals WHERE user_id = ? AND rewarded_at = 0', userId);

// Se llama al confirmar un pago completo (no la prueba). Devuelve los días extra para quien paga
async function reward(db: D1Database, userId: string, phone: string): Promise<number> {
  const mineCode = await one(db, 'SELECT bonus FROM men_codes WHERE user_id = ?', userId);
  let extra = Number(mineCode?.bonus || 0);
  if (extra) await run(db, 'UPDATE men_codes SET bonus = 0 WHERE user_id = ?', userId);
  await run(db, 'INSERT OR IGNORE INTO men_paid (phone_hash, user_id) VALUES (?, ?)', await phoneHash(phone), userId);
  const ref = await pendingRef(db, userId);
  if (!ref) return extra;
  extra += REF.get;
  const host = await one(db, 'SELECT c.user_id, p.status, p.expires_at FROM men_codes c JOIN men_profiles p ON p.user_id = c.user_id WHERE c.code = ?', String(ref.code));
  const done = await one(db, 'SELECT COUNT(*) AS n FROM men_referrals WHERE code = ? AND rewarded_at > ?', String(ref.code), Date.now() - 30 * DAY);
  await run(db, 'UPDATE men_referrals SET rewarded_at = ? WHERE user_id = ?', Date.now(), userId);
  if (!host || host.status === 'retirado' || Number(done?.n || 0) >= REF.max) return extra;
  // Publicado: se alarga ya. Si no, los días se guardan para su siguiente pago
  if (isLive(host)) await run(db, 'UPDATE men_profiles SET expires_at = expires_at + ? WHERE user_id = ?', REF.give * DAY, String(host.user_id));
  else await run(db, 'UPDATE men_codes SET bonus = bonus + ? WHERE user_id = ?', REF.give, String(host.user_id));
  return extra;
}

const autoLink = (env: PagesEnv) => {
  const url = String((env as any).CLIP_MEN_AUTO || '').trim();
  return url.startsWith('https://') ? url : '';
};
const autoOf = (db: D1Database, userId: string) => one(db, 'SELECT stop FROM men_auto WHERE user_id = ?', userId);
const stopAuto = (db: D1Database, userId: string) => run(db, 'UPDATE men_auto SET stop = 1 WHERE user_id = ?', userId);

async function dropFiles(db: D1Database, id: string) {
  await run(db, 'DELETE FROM men_docs WHERE profile_id = ?', id);
  await run(db, 'DELETE FROM men_photos WHERE profile_id = ?', id);
}

// Tope por dirección para que no se copien los números en serie
const hits = new Map<string, { since: number; n: number }>();
function tooMany(key: string, max: number): boolean {
  const now = Date.now();
  let h = hits.get(key);
  if (!h || now - h.since > 10 * 60_000) h = { since: now, n: 0 };
  h.n++;
  hits.set(key, h);
  return h.n > max;
}

const bearer = (request: Request) => (request.headers.get('Authorization') || '').replace(/^Bearer /, '').trim();

// Las cuentas de MEN son aparte: su sesión no sirve en SpaceSuite ni al revés
async function menUser(env: PagesEnv, request: Request): Promise<{ id: string; email: string } | null> {
  const p = await verifyTokenPayload<{ sub?: string; email?: string; scope?: string; exp?: number }>(bearer(request), await getAuthSecret(env));
  if (!p?.sub || p.scope !== 'men' || !p.email || !p.exp || p.exp < Date.now()) return null;
  return { id: p.sub, email: p.email };
}

async function menLogin(env: PagesEnv, db: D1Database, request: Request) {
  const google = await verifyGoogleToken(bearer(request));
  if (!google) return fail('No se pudo comprobar tu cuenta de Google.', 401);
  const id = `men:${await hashOf(`user:${google.email}`)}`;
  // Quien se registró antes de separar las cuentas conserva su perfil
  const old = await one(db, "SELECT user_id FROM men_profiles WHERE email = ? AND user_id NOT LIKE 'men:%'", google.email);
  if (old) {
    for (const t of ['men_profiles', 'men_codes', 'men_referrals', 'men_trials', 'men_paid', 'men_auto']) {
      await run(db, `UPDATE OR IGNORE ${t} SET user_id = ? WHERE user_id = ?`, id, String(old.user_id));
    }
  }
  const token = await signTokenPayload({ sub: id, email: google.email, scope: 'men', exp: Date.now() + 14 * DAY }, await getAuthSecret(env));
  return jsonResponse({ ok: true, token, email: google.email });
}

const ipKey = (request: Request) => hashOf(`men:${request.headers.get('CF-Connecting-IP') || 'local'}`);

async function readBody(request: Request): Promise<Row> {
  if (Number(request.headers.get('content-length') || 0) > 3_500_000) return {};
  try {
    const text = await request.text();
    return text.length > 3_500_000 ? {} : JSON.parse(text) || {};
  } catch {
    return {};
  }
}

async function mine(env: PagesEnv, db: D1Database, userId: string) {
  const p = await one(db, 'SELECT * FROM men_profiles WHERE user_id = ?', userId);
  if (!p) return null;
  const expired = p.status === 'activo' && !isLive(p);
  // El código para invitar solo existe cuando el perfil ya pasó la revisión
  const invite = p.status === 'aprobado' || p.status === 'activo' ? await codeOf(db, userId) : null;
  const mark = await autoOf(db, userId);
  const auto = Boolean(mark) && !mark!.stop;
  return {
    auto,
    autoOffer: !mark && expired && Boolean(autoLink(env)),
    autoStopping: Boolean(mark?.stop),
    invite: invite ? { code: invite.code, bonus: Number(invite.bonus) } : null,
    id: p.id,
    name: p.name,
    status: expired ? 'vencido' : p.status,
    days: Number(p.days),
    trialFree: !(await trialUsed(db, userId, String(p.phone))),
    waOk: Boolean(p.wa_ok),
    note: p.note,
    expiresAt: Number(p.expires_at),
    payUrl: p.status === 'aprobado' ? (auto ? autoLink(env) : await payLink(env, db, Number(p.days))) : '',
    stats: await one(db, 'SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(taps), 0) AS taps FROM men_stats WHERE profile_id = ?', String(p.id)),
  };
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/men\/?/, '').replace(/\/$/, '');
  const method = request.method.toUpperCase();
  const db = await getDb(env);
  if (!db) return fail('No hay base de datos.', 503);

  // ---------- Público ----------
  if (method === 'GET' && !path) {
    const rows = await many(db, "SELECT id, name, bio FROM men_profiles WHERE status = 'activo' AND expires_at > ? ORDER BY expires_at DESC", Date.now());
    const profiles = [];
    for (const r of rows) profiles.push({ id: r.id, name: r.name, bio: r.bio, photos: await photoIds(db, String(r.id)) });
    return jsonResponse({ ok: true, profiles, prices: MEN_PRICES });
  }

  const photo = /^photo\/([0-9a-f-]{36})$/.exec(path);
  if (method === 'GET' && photo) {
    const row = await one(db, 'SELECT f.data, p.status, p.expires_at FROM men_photos f JOIN men_profiles p ON p.id = f.profile_id WHERE f.id = ?', photo[1]);
    if (!row || !isLive(row)) return new Response('No encontrada', { status: 404 });
    return new Response(Uint8Array.from(atob(String(row.data)), (c) => c.charCodeAt(0)), {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=60' },
    });
  }

  if (method === 'POST' && path === 'contact') {
    const b = await readBody(request);
    if (b.adult !== true) return fail('Confirma que eres mayor de 18.', 403);
    if (tooMany(`c:${await ipKey(request)}`, 15)) return fail('Demasiados intentos. Espera unos minutos.', 429);
    const p = await one(db, 'SELECT phone, status, expires_at FROM men_profiles WHERE id = ?', String(b.id || ''));
    if (!isLive(p)) return fail('Este perfil ya no está disponible.', 404);
    await count(db, String(b.id), 'taps');
    return jsonResponse({ ok: true, url: `https://wa.me/52${p!.phone}` });
  }

  if (method === 'POST' && path === 'view') {
    const b = await readBody(request);
    const id = String(b.id || '');
    if (!tooMany(`v:${await ipKey(request)}:${id}`, 1)) {
      const p = await one(db, 'SELECT status, expires_at FROM men_profiles WHERE id = ?', id);
      if (isLive(p)) await count(db, id, 'views');
    }
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && path === 'report') {
    const b = await readBody(request);
    const reason = String(b.reason || '');
    if (!REASONS.includes(reason)) return fail('Elige un motivo.');
    const who = await ipKey(request);
    if (tooMany(`r:${who}`, 3)) return fail('Ya enviaste varios reportes. Espera unos minutos.', 429);
    const p = await one(db, 'SELECT id, status, expires_at FROM men_profiles WHERE id = ?', String(b.id || ''));
    if (!isLive(p)) return fail('Este perfil ya no está disponible.', 404);
    await run(db, 'INSERT OR REPLACE INTO men_reports (profile_id, who, reason, created_at) VALUES (?, ?, ?, ?)', String(p!.id), who, reason, Date.now());
    // Posible menor: se oculta de inmediato hasta que el dueño revise
    if (reason === 'menor') await run(db, "UPDATE men_profiles SET status = 'pausado' WHERE id = ?", String(p!.id));
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && path === 'login') {
    if (tooMany(`l:${await ipKey(request)}`, 20)) return fail('Demasiados intentos. Espera unos minutos.', 429);
    return menLogin(env, db, request);
  }

  // ---------- Con cuenta: la de MEN, o la de SpaceSuite solo para el dueño ----------
  let user: { id: string; email: string };
  let owner = false;
  if (path.startsWith('admin')) {
    const auth = await requireAuth(context);
    if ('errorResponse' in auth) return auth.errorResponse;
    user = { id: String(auth.user.id), email: auth.user.email };
    owner = auth.user.role === 'admin' && isOwner(env, auth.user.email);
  } else {
    const men = await menUser(env, request);
    if (!men) return fail('Entra a tu cuenta de MEN•SUITE.', 401);
    user = men;
  }
  const uid = user.id;

  if (method === 'GET' && path === 'me') return jsonResponse({ ok: true, profile: await mine(env, db, uid) });

  // Código y gesto nuevos para la selfie
  if (method === 'POST' && path === 'task') {
    const gesture = GESTURES[Number(digits(4)) % GESTURES.length];
    const task = `Escribe ${digits(4)} en un papel, muéstralo y pon ${gesture}.`;
    await run(db, 'INSERT OR REPLACE INTO men_tasks (user_id, task, expires_at) VALUES (?, ?, ?)', uid, task, Date.now() + 30 * 60_000);
    return jsonResponse({ ok: true, task });
  }

  if (method === 'POST' && path === 'apply') {
    const b = await readBody(request);
    const name = String(b.name || '').trim().replace(/\s+/g, ' ');
    const bio = String(b.bio || '').trim();
    let phone = String(b.phone || '').replace(/\D/g, '');
    if (phone.length > 10) phone = phone.replace(/^521?/, '');
    const days = Number(b.days);
    if (name.length < 2 || name.length > 24) return fail('Nombre artístico: de 2 a 24 letras.');
    if (bio.length < 10 || bio.length > 160) return fail('Descripción: de 10 a 160 letras.');
    if (!/^\d{10}$/.test(phone)) return fail('WhatsApp: 10 dígitos, sin lada del país.');
    if (!MEN_PRICES[days]) return fail('Elige un tiempo.');
    const birth = String(b.birth || '');
    const age = ageOf(birth);
    if (age < 0 || age > 90) return fail('Escribe tu fecha de nacimiento.');
    if (age < 18) return fail('Solo mayores de 18.', 403);
    if (b.adult !== true || b.ownPhotos !== true || b.showPhone !== true || b.privacy !== true) return fail('Marca las cuatro casillas.');
    const old = await one(db, 'SELECT id, status FROM men_profiles WHERE user_id = ?', uid);
    if (old && old.status !== 'rechazado') return fail(old.status === 'retirado' ? 'Tu perfil fue retirado. Escríbenos.' : 'Ya tienes un perfil.', 409);
    if (days === 0 && (await trialUsed(db, uid, phone))) return fail('La prueba de $1 es solo una vez. Elige 7, 14 o 28 días.', 409);
    const task = await one(db, 'SELECT task, expires_at FROM men_tasks WHERE user_id = ?', uid);
    if (!task || Number(task.expires_at) < Date.now()) return fail('El código de la selfie venció. Pide otro y repite la selfie.', 410);

    const list: unknown[] = Array.isArray(b.photos) ? b.photos : [];
    if (list.length < 1 || list.length > 3) return fail('Sube de 1 a 3 fotos.');
    const images = [...list, b.idDoc, b.selfie].map(cleanJpeg);
    if (images.some((i) => 'error' in i)) return fail('Revisa las fotos, la identificación y la selfie.');
    const data = images.map((i) => (i as { data: string }).data);
    const selfie = data.pop()!;
    const idDoc = data.pop()!;

    // Revisión automática: avisa al dueño, pero nunca aprueba sola
    const flags: string[] = [];
    const prints = await Promise.all([idDoc, selfie, ...data].map(hashOf));
    const kinds = ['identificación', 'selfie', ...data.map(() => 'foto')];
    if (new Set(prints).size < prints.length) flags.push('Repitió la misma imagen en dos campos');
    for (const [i, h] of prints.entries()) {
      if (await one(db, 'SELECT user_id FROM men_hashes WHERE hash = ? AND user_id <> ?', h, uid)) flags.push(`Su ${kinds[i]} ya se usó en otra cuenta`);
    }
    if (await one(db, 'SELECT id FROM men_profiles WHERE phone = ? AND user_id <> ?', phone, uid)) flags.push('Su WhatsApp está en otra cuenta');
    for (const [i, h] of prints.entries()) await run(db, 'INSERT OR IGNORE INTO men_hashes (hash, user_id, kind) VALUES (?, ?, ?)', h, uid, kinds[i]);

    const id = crypto.randomUUID();
    await run(db, 'INSERT INTO men_checks (profile_id, birth, flags) VALUES (?, ?, ?)', id, birth, JSON.stringify(flags));
    if (old) {
      await dropFiles(db, String(old.id));
      await run(db, 'DELETE FROM men_profiles WHERE id = ?', String(old.id));
    }
    // Primero los archivos: si algo falla a medias no queda un perfil incompleto
    for (const [pos, d] of data.entries()) {
      await run(db, 'INSERT INTO men_photos (id, profile_id, pos, data) VALUES (?, ?, ?, ?)', crypto.randomUUID(), id, pos, d);
    }
    await run(db, 'INSERT INTO men_docs (profile_id, kind, data) VALUES (?, ?, ?)', id, 'id', idDoc);
    await run(db, 'INSERT INTO men_docs (profile_id, kind, data) VALUES (?, ?, ?)', id, 'selfie', selfie);
    await run(
      db,
      "INSERT INTO men_profiles (id, user_id, email, name, bio, phone, days, status, wa_code, wa_ok, wa_tries, task, note, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'revision', ?, 0, 0, ?, '', ?, 0)",
      id, uid, user.email, name, bio, phone, days, digits(6), String(task.task), Date.now(),
    );
    await run(db, 'DELETE FROM men_tasks WHERE user_id = ?', uid);
    // Cuenta la invitación si el código es de otra persona y este número nunca ha pagado
    const code = String(b.ref || '').trim().toLowerCase();
    const tel = await phoneHash(phone);
    if (/^[0-9a-f]{8}$/.test(code)) {
      const host = await one(db, 'SELECT c.user_id, p.phone FROM men_codes c JOIN men_profiles p ON p.user_id = c.user_id WHERE c.code = ?', code);
      const paid = await one(db, 'SELECT user_id FROM men_paid WHERE user_id = ? OR phone_hash = ?', uid, tel);
      if (host && host.user_id !== uid && host.phone !== phone && !paid) {
        await run(db, 'DELETE FROM men_referrals WHERE (user_id = ? OR phone_hash = ?) AND rewarded_at = 0', uid, tel);
        await run(db, 'INSERT OR IGNORE INTO men_referrals (user_id, phone_hash, code, rewarded_at) VALUES (?, ?, ?, 0)', uid, tel, code);
      }
    }
    return jsonResponse({ ok: true, profile: await mine(env, db, uid) });
  }

  if (method === 'POST' && path === 'code') {
    const b = await readBody(request);
    const p = await one(db, "SELECT id, wa_code, wa_tries FROM men_profiles WHERE user_id = ? AND status = 'revision'", uid);
    if (!p) return fail('No hay registro en revisión.', 404);
    if (Number(p.wa_tries) >= 5) return fail('Demasiados intentos. Escríbenos.', 429);
    if (String(b.code || '').trim() !== p.wa_code) {
      await run(db, 'UPDATE men_profiles SET wa_tries = wa_tries + 1 WHERE id = ?', String(p.id));
      return fail('Ese código no coincide.');
    }
    await run(db, 'UPDATE men_profiles SET wa_ok = 1 WHERE id = ?', String(p.id));
    return jsonResponse({ ok: true, profile: await mine(env, db, uid) });
  }

  // El modelo activa o cancela su renovación semanal
  if (method === 'POST' && path === 'auto') {
    const b = await readBody(request);
    const p = await one(db, 'SELECT id, name, status, expires_at FROM men_profiles WHERE user_id = ?', uid);
    if (b.off === true) await stopAuto(db, uid);
    else {
      if (!autoLink(env) || !p || p.status !== 'activo' || isLive(p) || (await autoOf(db, uid))) return fail('No se puede activar ahora.', 409);
      if (b.accept !== true) return fail('Acepta el cobro semanal.');
      await run(db, 'INSERT INTO men_auto (user_id, email, name, stop) VALUES (?, ?, ?, 0)', uid, user.email, String(p.name));
      await run(db, "UPDATE men_profiles SET days = 7, status = 'aprobado' WHERE id = ?", String(p.id));
    }
    return jsonResponse({ ok: true, profile: await mine(env, db, uid) });
  }

  // Cambiar el tiempo antes de pagar, o renovar uno vencido
  if (method === 'POST' && path === 'renew') {
    const b = await readBody(request);
    const days = Number(b.days);
    const p = await one(db, 'SELECT id, status, expires_at, phone FROM men_profiles WHERE user_id = ?', uid);
    if (!MEN_PRICES[days] || !p || !(p.status === 'aprobado' || (p.status === 'activo' && !isLive(p)))) return fail('No se puede cambiar ahora.', 409);
    if (days === 0 && (await trialUsed(db, uid, String(p.phone)))) return fail('La prueba de $1 es solo una vez.', 409);
    await stopAuto(db, uid);
    await run(db, "UPDATE men_profiles SET days = ?, status = 'aprobado' WHERE id = ?", days, String(p.id));
    return jsonResponse({ ok: true, profile: await mine(env, db, uid) });
  }

  if (method === 'POST' && path === 'leave') {
    const p = await one(db, 'SELECT id, status FROM men_profiles WHERE user_id = ?', uid);
    if (p) {
      await stopAuto(db, uid);
      await dropFiles(db, String(p.id));
      await run(db, 'DELETE FROM men_checks WHERE profile_id = ?', String(p.id));
      await run(db, 'DELETE FROM men_stats WHERE profile_id = ?', String(p.id));
      // Un perfil retirado conserva la marca para que no vuelva a entrar solo
      if (p.status === 'retirado') await run(db, "UPDATE men_profiles SET phone = '', bio = '' WHERE id = ?", String(p.id));
      else {
        await run(db, 'DELETE FROM men_reports WHERE profile_id = ?', String(p.id));
        await run(db, 'DELETE FROM men_profiles WHERE id = ?', String(p.id));
      }
    }
    return jsonResponse({ ok: true, profile: await mine(env, db, uid) });
  }

  // ---------- Solo el dueño ----------
  if (!path.startsWith('admin')) return fail('Ruta no encontrada', 404);
  if (!owner) return fail('Solo el dueño.', 403);

  const doc = /^admin\/doc\/([0-9a-f-]{36})\/(id|selfie)$/.exec(path);
  if (method === 'GET' && doc) {
    const row = await one(db, 'SELECT data FROM men_docs WHERE profile_id = ? AND kind = ?', doc[1], doc[2]);
    return row ? jsonResponse({ ok: true, image: `data:image/jpeg;base64,${row.data}` }) : fail('Ya se borró.', 404);
  }

  if (method === 'POST' && path === 'admin/links') {
    const b = await readBody(request);
    for (const days of Object.keys(MEN_PRICES).map(Number)) {
      const url = String(b.links?.[days] || '').trim();
      if (url && !/^https:\/\/[^\s]{4,300}$/.test(url)) return fail('Cada enlace debe empezar con https://');
      if (url) await run(db, 'INSERT OR REPLACE INTO men_links (days, url) VALUES (?, ?)', days, url);
      else await run(db, 'DELETE FROM men_links WHERE days = ?', days);
    }
    await addAuditEvent(env, 'admin', user.email, 'MEN enlaces de pago');
  } else if (method === 'POST' && path === 'admin') {
    const b = await readBody(request);
    const id = String(b.id || '');
    const action = String(b.action || '');
    const p = action === 'cancelled' ? { name: id } : await one(db, 'SELECT * FROM men_profiles WHERE id = ?', id);
    if (!p) return fail('Ese perfil ya no existe.', 404);
    if (action === 'cancelled') {
      // Aquí id es la cuenta: el perfil puede haberse borrado ya
      await run(db, 'DELETE FROM men_auto WHERE user_id = ? AND stop = 1', id);
    } else if (action === 'charge') {
      const mark = await autoOf(db, String(p.user_id));
      if (p.status !== 'activo' || !mark || mark.stop) return fail('No tiene renovación activa.', 409);
      // El mismo aviso no suma dos veces
      if (Number(b.expiresAt) !== Number(p.expires_at)) return fail('Ya se sumó. Actualiza la lista.', 409);
      const extra = await reward(db, String(p.user_id), String(p.phone));
      await run(db, 'UPDATE men_profiles SET expires_at = ? WHERE id = ?', Math.max(Date.now(), Number(p.expires_at)) + (7 + extra) * DAY, id);
      await run(db, 'INSERT INTO men_payments (id, profile_id, amount, days, at) VALUES (?, ?, ?, ?, ?)', crypto.randomUUID(), id, MEN_PRICES[7], 7, Date.now());
    } else if (action === 'approve') {
      if (p.status !== 'revision') return fail('No está en revisión.', 409);
      if (!p.wa_ok) return fail('Falta comprobar su WhatsApp.', 409);
      if (b.checked !== true) return fail('Confirma que revisaste edad y rostro.');
      await run(db, 'DELETE FROM men_docs WHERE profile_id = ?', id);
      await run(db, "UPDATE men_profiles SET status = 'aprobado', note = '' WHERE id = ?", id);
    } else if (action === 'reject') {
      await dropFiles(db, id);
      await run(db, "UPDATE men_profiles SET status = 'rechazado', phone = '', bio = '', note = ? WHERE id = ?", String(b.note || '').slice(0, 200), id);
    } else if (action === 'paid') {
      if (p.status !== 'aprobado') return fail('No está esperando pago.', 409);
      if (!Number(p.days)) {
        if (await trialUsed(db, String(p.user_id), String(p.phone))) return fail('Ese número o cuenta ya usó la prueba.', 409);
        await run(db, 'INSERT INTO men_trials (phone_hash, user_id, used_at) VALUES (?, ?, ?)', await hashOf(`trial:${p.phone}`), String(p.user_id), Date.now());
      }
      const extra = Number(p.days) ? await reward(db, String(p.user_id), String(p.phone)) : 0;
      await run(db, "UPDATE men_profiles SET status = 'activo', expires_at = ? WHERE id = ?", Date.now() + ((Number(p.days) || 7) + extra) * DAY, id);
      await run(db, 'INSERT INTO men_payments (id, profile_id, amount, days, at) VALUES (?, ?, ?, ?, ?)', crypto.randomUUID(), id, MEN_PRICES[Number(p.days)], Number(p.days), Date.now());
    } else if (action === 'remove') {
      await stopAuto(db, String(p.user_id));
      await dropFiles(db, id);
      await run(db, "UPDATE men_profiles SET status = 'retirado', phone = '', bio = '' WHERE id = ?", id);
    } else if (action === 'restore') {
      if (p.status !== 'pausado') return fail('No está pausado.', 409);
      await run(db, "UPDATE men_profiles SET status = 'activo' WHERE id = ?", id);
      await run(db, 'DELETE FROM men_reports WHERE profile_id = ?', id);
    } else {
      return fail('Acción no válida.');
    }
    await addAuditEvent(env, 'admin', user.email, `MEN ${action}: ${p.name}`);
  } else if (!(method === 'GET' && path === 'admin')) {
    return fail('Ruta no encontrada', 404);
  }

  // Documentos sin decisión en 30 días se borran solos
  const stale = await many(db, "SELECT id FROM men_profiles WHERE status = 'revision' AND created_at < ?", Date.now() - 30 * DAY);
  for (const s of stale) {
    await dropFiles(db, String(s.id));
    await run(db, "UPDATE men_profiles SET status = 'rechazado', phone = '', bio = '', note = 'Venció sin revisión. Regístrate otra vez.' WHERE id = ?", String(s.id));
  }

  const rows = await many(db, "SELECT * FROM men_profiles WHERE status NOT IN ('rechazado', 'retirado') ORDER BY created_at DESC");
  const profiles = [];
  for (const r of rows) {
    const photos = await many(db, 'SELECT data FROM men_photos WHERE profile_id = ? ORDER BY pos', String(r.id));
    profiles.push({
      id: r.id,
      name: r.name,
      bio: r.bio,
      email: r.email,
      phone: r.phone,
      days: Number(r.days),
      auto: (await autoOf(db, String(r.user_id)))?.stop === 0,
      invited: Number(r.days) > 0 && Boolean(await pendingRef(db, String(r.user_id))),
      status: r.status === 'activo' && !isLive(r) ? 'vencido' : r.status,
      waOk: Boolean(r.wa_ok),
      waCode: r.status === 'revision' ? r.wa_code : '',
      task: r.task,
      expiresAt: Number(r.expires_at),
      photos: photos.map((f) => `data:image/jpeg;base64,${f.data}`),
      reports: (await many(db, 'SELECT reason FROM men_reports WHERE profile_id = ?', String(r.id))).map((x) => x.reason),
      ...(await checksOf(db, String(r.id))),
      stats: await one(db, 'SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(taps), 0) AS taps FROM men_stats WHERE profile_id = ?', String(r.id)),
    });
  }
  const since = new Date(Date.now() - 6 * DAY).toISOString().slice(0, 10);
  const links: Record<number, string> = {};
  for (const days of Object.keys(MEN_PRICES).map(Number)) links[days] = await payLink(env, db, days);
  const toCancel = await many(db, 'SELECT user_id, email, name FROM men_auto WHERE stop = 1');
  return jsonResponse({
    ok: true,
    profiles,
    toCancel,
    links,
    stats: {
      week: await many(db, 'SELECT day, SUM(views) AS views, SUM(taps) AS taps FROM men_stats WHERE day >= ? GROUP BY day ORDER BY day', since),
      money: Number((await one(db, 'SELECT COALESCE(SUM(amount), 0) AS n FROM men_payments'))?.n || 0),
      payments: await many(db, 'SELECT y.amount, y.days, y.at, p.name FROM men_payments y LEFT JOIN men_profiles p ON p.id = y.profile_id ORDER BY y.at DESC LIMIT 20'),
    },
  });
}

async function checksOf(db: D1Database, id: string) {
  const c = await one(db, 'SELECT birth, flags FROM men_checks WHERE profile_id = ?', id);
  return { age: c ? ageOf(String(c.birth)) : 0, birth: c?.birth || '', flags: c ? (JSON.parse(String(c.flags)) as string[]) : [] };
}
