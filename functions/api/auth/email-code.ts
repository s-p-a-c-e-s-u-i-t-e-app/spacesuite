// functions/api/auth/email-code.ts
// POST {email} envía un código. POST {email, code} inicia sesión.
// Variables: BREVO_API_KEY, MAIL_FROM (remitente verificado en Brevo).
import { jsonResponse, parseJsonBody, type PagesContext } from '../../_shared/cf.ts';
import {
  addAuditEvent,
  createAuthToken,
  createVerifiedUserDirect,
  findUserByEmail,
  getAuthSecret,
  sanitizePublicUser,
  updateUser,
} from '../../_shared/store.ts';
import { hashPassword } from '../../_shared/crypto.ts';

const TTL = 10 * 60_000;
// Límites de envío en 24 horas
const DAILY_CAP = 200;
const EMAIL_CAP = 5;
const IP_CAP = 10;
const fail = (error: string, status: number) => jsonResponse({ ok: false, error }, status);
const randomPassword = () => `${crypto.randomUUID()}${crypto.randomUUID()}`;

async function hmac(secret: string, text: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const db = env.DB || env.D1;
  const { BREVO_API_KEY, MAIL_FROM } = env as Record<string, any>;
  if (!db || !BREVO_API_KEY || !MAIL_FROM) return fail('El acceso por correo no está configurado.', 503);

  // Sin variable propia se usa la misma clave de sesión que el resto de la app
  const AUTH_SECRET = await getAuthSecret(env);
  const body = await parseJsonBody<Record<string, unknown>>(request);
  const email = String(body.email || '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Escribe un correo válido.', 400);
  // La cuenta administradora entra solo con Google
  if (email === String(env.ADMIN_EMAIL || '').trim().toLowerCase()) return fail('Esta cuenta entra con Google.', 403);

  await db
    .prepare('CREATE TABLE IF NOT EXISTS email_codes (email TEXT PRIMARY KEY, hash TEXT, expires INTEGER, attempts INTEGER, sent INTEGER)')
    .run();
  const now = Date.now();
  const code = String(body.code || '').trim();

  if (!code) {
    // Registro de cada envío, para contar por correo, por IP y en total
    await db.prepare('CREATE TABLE IF NOT EXISTS email_sends (email TEXT, ip TEXT, sent INTEGER)').run();
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const n = await db
      .prepare('SELECT COUNT(*) AS total, SUM(email = ?) AS correo, SUM(ip = ?) AS ip FROM email_sends WHERE sent > ?')
      .bind(email, ip, now - 86_400_000)
      .first<{ total: number; correo: number; ip: number }>();
    if (Number(n?.total) >= DAILY_CAP) return fail('Por hoy no se pueden enviar más códigos. Entra con Google.', 429);
    if (Number(n?.correo) >= EMAIL_CAP || Number(n?.ip) >= IP_CAP) return fail('Pediste demasiados códigos. Entra con Google.', 429);

    const fresh = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
    // Un envío por minuto para cada correo
    const saved = await db
      .prepare(
        'INSERT INTO email_codes VALUES (?, ?, ?, 0, ?) ON CONFLICT(email) DO UPDATE SET hash = excluded.hash, expires = excluded.expires, attempts = 0, sent = excluded.sent WHERE email_codes.sent <= ? RETURNING email',
      )
      .bind(email, await hmac(AUTH_SECRET, `${email}:${fresh}`), now + TTL, now, now - 60_000)
      .first();
    if (!saved) return fail('Espera un minuto antes de pedir otro código.', 429);
    await db.prepare('INSERT INTO email_sends VALUES (?, ?, ?)').bind(email, ip, now).run();

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': BREVO_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { name: 'spaceSUITE', email: MAIL_FROM },
        to: [{ email }],
        subject: 'Tu código de spaceSUITE',
        textContent: `Tu código es ${fresh}. Vence en 10 minutos. Si no lo pediste, ignora este correo.`,
      }),
    });
    return res.ok ? jsonResponse({ ok: true }) : fail('No se pudo enviar el correo.', 502);
  }

  // Máximo 5 intentos por código
  const row = await db
    .prepare('UPDATE email_codes SET attempts = attempts + 1 WHERE email = ? AND expires > ? AND attempts < 5 RETURNING hash')
    .bind(email, now)
    .first<{ hash: string }>();
  if (!row || row.hash !== (await hmac(AUTH_SECRET, `${email}:${code}`))) return fail('Código incorrecto o vencido.', 401);
  // Se usa una sola vez (la fila se queda para respetar el envío por minuto)
  const used = await db.prepare('UPDATE email_codes SET expires = 0 WHERE email = ? AND expires > 0 RETURNING email').bind(email).first();
  if (!used) return fail('Código incorrecto o vencido.', 401);

  let user = await findUserByEmail(env, email);
  if (user?.role === 'admin') return fail('Esta cuenta entra con Google.', 403);
  if (!user) {
    user = await createVerifiedUserDirect(env, {
      name: email.split('@')[0].slice(0, 24),
      email,
      password: randomPassword(),
      role: 'user',
    });
  } else if (!user.verified) {
    // Un registro sin verificar pudo crearlo otra persona: se anula su contraseña
    const { hash, salt } = await hashPassword(randomPassword());
    Object.assign(user, { passwordHash: hash, passwordSalt: salt, verified: true, verificationCode: null, verificationExpiresAt: 0 });
  }
  user.lastLoginAt = now;
  await updateUser(env, user);
  const token = await createAuthToken(env, user);
  await addAuditEvent(env, 'auth', user.email, 'Inicio de sesión con código por correo');
  return jsonResponse({ ok: true, user: sanitizePublicUser(user, token) });
}
