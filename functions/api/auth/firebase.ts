import firebaseConfig from '../../../firebase-applet-config.json' with { type: 'json' };
import { jsonResponse, type PagesContext } from '../../_shared/cf.ts';
import {
  addAuditEvent,
  createAuthToken,
  sanitizePublicUser,
  type StoredUser,
} from '../../_shared/store.ts';
import { getOrCreateFirebaseUser } from '../../../src/db/users.ts';
import { verifyFirebaseBearer } from '../../../src/middleware/auth.ts';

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
      oAuthClientId: firebaseConfig.oAuthClientId || '',
    },
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const decoded = await verifyFirebaseBearer(context.request);
  if (!decoded || !decoded.uid || !decoded.email) {
    return jsonResponse(
      { ok: false, error: 'Token de Google/Firebase inválido o sin correo.' },
      401,
    );
  }

  try {
    const adminEmail =
      typeof context.env.ADMIN_EMAIL === 'string' ? context.env.ADMIN_EMAIL : undefined;
    const row = await getOrCreateFirebaseUser({
      uid: decoded.uid,
      email: decoded.email,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
      adminEmail,
    });

    const user: StoredUser = {
      id: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.passwordHash,
      passwordSalt: row.passwordSalt,
      role: row.role === 'admin' ? 'admin' : 'user',
      verified: Number(row.verified) === 1,
      verificationCode: row.verificationCode,
      verificationExpiresAt: Number(row.verificationExpiresAt || 0),
      lastCodeSentAt: Number(row.lastCodeSentAt || 0),
      suiteCode: row.suiteCode,
      suitePass: row.suitePass,
      plan: row.plan,
      createdAt: Number(row.createdAt || Date.now()),
      lastLoginAt: Number(row.lastLoginAt || Date.now()),
    };

    const token = await createAuthToken(context.env, user);
    await addAuditEvent(context.env, 'auth', user.email, 'Inicio de sesión con Google');

    return jsonResponse({
      ok: true,
      user: sanitizePublicUser(user, token),
    });
  } catch (error) {
    console.error('Error syncing Firebase user:', error);
    return jsonResponse(
      { ok: false, error: 'No se pudo completar el inicio de sesión con Google.' },
      500,
    );
  }
}
