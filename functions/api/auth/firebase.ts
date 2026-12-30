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

export async function verifyGoogleToken(token: string): Promise<{ email: string; name: string } | null> {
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
      !(claims.iat <= now + 300) ||
      claims.email_verified !== true ||
      claims.firebase?.sign_in_provider !== 'google.com' ||
      typeof claims.email !== 'string'
    ) {
      return null;
    }

    const email = claims.email.trim().toLowerCase();
    const name = String(claims.name || email.split('@')[0] || 'Usuario').trim().slice(0, 24);
    return { email, name: name || 'Usuario' };
  } catch {
    return null;
  }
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

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const authHeader = context.request.headers.get('Authorization') || '';
  const google = authHeader.startsWith('Bearer ')
    ? await verifyGoogleToken(authHeader.slice(7).trim())
    : null;
  if (!google) {
    return jsonResponse({ ok: false, error: 'No se pudo comprobar tu cuenta de Google.' }, 401);
  }

  try {
    await ensureBootstrapAdmin(context.env);
    const adminEmail =
      typeof context.env.ADMIN_EMAIL === 'string' ? context.env.ADMIN_EMAIL.trim().toLowerCase() : '';
    const isAdmin = Boolean(adminEmail) && adminEmail === google.email;

    let user = await findUserByEmail(context.env, google.email);
    if (!user) {
      user = await createVerifiedUserDirect(context.env, {
        name: google.name,
        email: google.email,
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
      // La cuenta administradora (variable ADMIN_EMAIL) se promueve al entrar con Google.
      user.role = 'admin';
      user.plan = 'Admin Pro · acceso total';
    }

    user.lastLoginAt = Date.now();
    await updateUser(context.env, user);
    const token = await createAuthToken(context.env, user);
    await addAuditEvent(context.env, 'auth', user.email, 'Inicio de sesión con Google');

    return jsonResponse({ ok: true, user: sanitizePublicUser(user, token) });
  } catch (error) {
    console.error('Error en acceso con Google:', error);
    return jsonResponse({ ok: false, error: 'No se pudo iniciar sesión con Google.' }, 500);
  }
}
