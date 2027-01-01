import firebaseConfig from '../../../firebase-applet-config.json' with { type: 'json' };
import { jsonResponse, type PagesContext } from '../../_shared/cf.ts';
import {
  addAuditEvent,
  createAuthToken,
  createVerifiedUserDirect,
  ensureBootstrapAdmin,
  findUserByEmail,
  sanitizePublicUser,
  updateUser,
} from '../../_shared/store.ts';
import { hashPassword } from '../../_shared/crypto.ts';

// Llaves públicas con las que Google firma los accesos de Firebase.
const JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

function decodePart(value: string): Record<string, any> {
  return JSON.parse(new TextDecoder().decode(fromBase64Url(value)));
}

// Comprueba la firma y la vigencia de un acceso de Firebase (Google, Facebook o Microsoft)
async function verifyFirebaseClaims(token: string): Promise<Record<string, any> | null> {
  try {
    const [head, body, signature, extra] = token.split('.');
    if (!head || !body || !signature || extra !== undefined) return null;

    const header = decodePart(head);
    const claims = decodePart(body);
    if (header.alg !== 'RS256' || !header.kid) return null;

    const res = await fetch(JWKS_URL);
    if (!res.ok) return null;
    const { keys } = (await res.json()) as { keys: (JsonWebKey & { kid?: string })[] };
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) return null;

    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      fromBase64Url(signature),
      new TextEncoder().encode(`${head}.${body}`),
    );
    if (!valid) return null;

    const now = Math.floor(Date.now() / 1000);
    const project = firebaseConfig.projectId;
    if (
      claims.aud !== project ||
      claims.iss !== `https://securetoken.google.com/${project}` ||
      !claims.sub ||
      !(claims.exp > now) ||
      !(claims.iat <= now + 300)
    ) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

function cleanName(value: unknown, fallback: string): string {
  return String(value || fallback || 'Usuario').trim().slice(0, 24) || 'Usuario';
}

// Solo Google con correo verificado (también lo usa MEN•SUITE)
export async function verifyGoogleToken(token: string): Promise<{ email: string; name: string } | null> {
  const claims = await verifyFirebaseClaims(token);
  if (
    !claims ||
    claims.email_verified !== true ||
    claims.firebase?.sign_in_provider !== 'google.com' ||
    typeof claims.email !== 'string'
  ) {
    return null;
  }
  const email = claims.email.trim().toLowerCase();
  return { email, name: cleanName(claims.name, email.split('@')[0]) };
}

// Facebook y Microsoft no garantizan que el correo sea de quien entra: cada cuenta
// se identifica por su propio número y nunca se une a una cuenta existente.
const OTHER_PROVIDERS: Record<string, { key: string; tag: string; label: string }> = {
  'facebook.com': { key: 'facebook', tag: 'fb', label: 'Facebook' },
  'microsoft.com': { key: 'microsoft', tag: 'ms', label: 'Microsoft' },
};

export function extraProviders(env: Record<string, unknown>): string[] {
  return String(env.LOGIN_EXTRA || '').toLowerCase().split(',').map((v) => v.trim()).filter(Boolean);
}

async function identify(token: string, env: Record<string, unknown>) {
  const google = await verifyGoogleToken(token);
  if (google) return { ...google, how: 'Google' };
  const claims = await verifyFirebaseClaims(token);
  const other = claims ? OTHER_PROVIDERS[claims.firebase?.sign_in_provider] : undefined;
  if (!claims || !other || !extraProviders(env).includes(other.key)) return null;
  const id = String(claims.sub).toLowerCase();
  return { email: `${other.tag}-${id}@sin-correo.invalid`, name: cleanName(claims.name, other.label), how: other.label };
}

function randomPassword(): string {
  return `${crypto.randomUUID()}${crypto.randomUUID()}`;
}

export async function onRequestGet(): Promise<Response> {
  return jsonResponse({
    ok: true,
    config: {
      projectId: firebaseConfig.projectId,
      appId: firebaseConfig.appId,
      apiKey: firebaseConfig.apiKey,
      authDomain: firebaseConfig.authDomain,
      storageBucket: firebaseConfig.storageBucket,
      messagingSenderId: firebaseConfig.messagingSenderId,
    },
  });
}

// Crea o recupera la cuenta de un correo ya comprobado y abre su sesión
export async function openSession(env: PagesContext['env'], who: { email: string; name: string; how: string }) {
  await ensureBootstrapAdmin(env);
  const adminEmail = typeof env.ADMIN_EMAIL === 'string' ? env.ADMIN_EMAIL.trim().toLowerCase() : '';
  const isAdmin = Boolean(adminEmail) && adminEmail === who.email;

  let user = await findUserByEmail(env, who.email);
  if (!user) {
    user = await createVerifiedUserDirect(env, {
      name: who.name,
      email: who.email,
      password: randomPassword(),
      role: isAdmin ? 'admin' : 'user',
    });
  } else if (!user.verified) {
    // Un registro sin verificar pudo crearlo otra persona: se anula su contraseña.
    const { hash, salt } = await hashPassword(randomPassword());
    user.passwordHash = hash;
    user.passwordSalt = salt;
    user.verified = true;
    user.verificationCode = null;
    user.verificationExpiresAt = 0;
    user.role = isAdmin ? 'admin' : 'user';
    user.plan = isAdmin ? 'Admin Pro · acceso total' : 'Prueba gratis';
  }

  if (isAdmin && user.role !== 'admin') {
    // La cuenta administradora (variable ADMIN_EMAIL) se promueve al entrar.
    user.role = 'admin';
    user.plan = 'Admin Pro · acceso total';
  }

  user.lastLoginAt = Date.now();
  await updateUser(env, user);
  const token = await createAuthToken(env, user);
  await addAuditEvent(env, 'auth', user.email, `Inicio de sesión con ${who.how}`);
  return sanitizePublicUser(user, token);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const authHeader = context.request.headers.get('Authorization') || '';
  const who = authHeader.startsWith('Bearer ') ? await identify(authHeader.slice(7).trim(), context.env) : null;
  if (!who) {
    return jsonResponse({ ok: false, error: 'No se pudo comprobar tu cuenta.' }, 401);
  }
  try {
    return jsonResponse({ ok: true, user: await openSession(context.env, who) });
  } catch (error) {
    console.error('Error en acceso:', error);
    return jsonResponse({ ok: false, error: 'No se pudo iniciar sesión.' }, 500);
  }
}
