// Qué formas de entrar están activas, y Telegram. Cada opción aparece solo si tiene sus variables.
import { jsonResponse, type PagesEnv } from '../../_shared/cf.ts';
import { getAuthSecret, verifyAuthToken, sanitizePublicUser } from '../../_shared/store.ts';
import { extraProviders, openSession } from './firebase.ts';

const text = (env: PagesEnv, name: string) => String(env[name] || '').trim();
const fail = (error: string, status: number) => jsonResponse({ ok: false, error }, status);
const mailReady = (env: PagesEnv) => Boolean(env.DB && text(env, 'BREVO_API_KEY') && text(env, 'MAIL_FROM'));
const telegramReady = (env: PagesEnv) => Boolean(text(env, 'TELEGRAM_CLIENT_ID') && text(env, 'TELEGRAM_CLIENT_SECRET'));

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha256 = (value: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));

const cookie = (name: string, value: string, seconds: number) =>
  `${name}=${value}; Path=/api/auth/telegram; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
const readCookie = (request: Request, name: string) =>
  (request.headers.get('Cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || '';

function redirect(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

const random = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

async function telegramStart(env: PagesEnv, url: URL): Promise<Response> {
  const state = random();
  const verifier = random();
  const auth = new URL('https://oauth.telegram.org/auth');
  auth.search = new URLSearchParams({
    client_id: text(env, 'TELEGRAM_CLIENT_ID'),
    redirect_uri: `${url.origin}/api/auth/telegram/callback`,
    response_type: 'code',
    scope: 'openid profile',
    state,
    code_challenge: b64url(await sha256(verifier)),
    code_challenge_method: 'S256',
  }).toString();
  return redirect(auth.toString(), [cookie('tg_state', `${state}.${verifier}`, 600)]);
}

// El pase llega directo de Telegram por conexión segura con la clave secreta
async function telegramCallback(env: PagesEnv, request: Request, url: URL): Promise<Response> {
  const back = (result: string, extra: string[] = []) => redirect(`/?entrar=${result}`, [cookie('tg_state', '', 0), ...extra]);
  const [state, verifier] = readCookie(request, 'tg_state').split('.');
  const code = url.searchParams.get('code');
  if (!state || !verifier || !code || url.searchParams.get('state') !== state) return back('error');
  const id = text(env, 'TELEGRAM_CLIENT_ID');
  const res = await fetch('https://oauth.telegram.org/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${id}:${text(env, 'TELEGRAM_CLIENT_SECRET')}`)}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: `${url.origin}/api/auth/telegram/callback`,
      client_id: id,
      code_verifier: verifier,
    }).toString(),
  });
  const data: any = res.ok ? await res.json().catch(() => null) : null;
  let claims: any = null;
  try {
    const part = String(data.id_token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
  } catch {
    return back('error');
  }
  const sub = String(claims.sub || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!sub || claims.iss !== 'https://oauth.telegram.org' || String(claims.aud) !== id || !(claims.exp > Date.now() / 1000)) {
    return back('error');
  }
  const name = String(claims.name || claims.preferred_username || 'Telegram').trim().slice(0, 24) || 'Telegram';
  const user = await openSession(env, { email: `tg-${sub}@sin-correo.invalid`, name, how: 'Telegram' });
  return back('telegram', [cookie('tg_session', String(user.token), 120)]);
}

// La app recoge la sesión una sola vez; no viaja en la dirección
async function telegramSession(env: PagesEnv, request: Request): Promise<Response> {
  const token = readCookie(request, 'tg_session');
  const user = await verifyAuthToken(env, token);
  const res = user ? jsonResponse({ ok: true, user: sanitizePublicUser(user, token) }) : fail('No se pudo entrar con Telegram.', 401);
  res.headers.append('Set-Cookie', cookie('tg_session', '', 0));
  return res;
}

export async function extraAuth(env: PagesEnv, request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const route = `${request.method} ${url.pathname}`;
  if (route === 'GET /api/auth/methods') {
    const extra = extraProviders(env);
    return jsonResponse({
      ok: true,
      code: mailReady(env),
      telegram: telegramReady(env),
      facebook: extra.includes('facebook'),
      microsoft: extra.includes('microsoft'),
    });
  }
  if (url.pathname.startsWith('/api/auth/telegram')) {
    if (!telegramReady(env)) return fail('Esta forma de entrar no está activa.', 404);
    if (route === 'GET /api/auth/telegram') return telegramStart(env, url);
    if (route === 'GET /api/auth/telegram/callback') return telegramCallback(env, request, url);
    if (route === 'POST /api/auth/telegram/session') return telegramSession(env, request);
  }
  return null;
}
