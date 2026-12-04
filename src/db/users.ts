import { and, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';
import {
  generateServerSuiteCode,
  generateServerSuitePass,
} from '../../functions/_shared/crypto.ts';

export async function getOrCreateFirebaseUser(params: {
  uid: string;
  email: string;
  name?: string;
  adminEmail?: string;
}) {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = (params.name || cleanEmail.split('@')[0] || 'Usuario').trim().slice(0, 24) || 'Usuario';
  const now = Date.now();
  const isBootstrapAdmin = Boolean(
    params.adminEmail && cleanEmail === params.adminEmail.trim().toLowerCase(),
  );

  try {
    const byEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);

    if (byEmail.length > 0) {
      const existing = byEmail[0];
      const promoteAdmin = isBootstrapAdmin || existing.role === 'admin';
      const updated = await db
        .update(users)
        .set({
          uid: params.uid,
          name: existing.name || cleanName,
          verified: 1,
          role: promoteAdmin ? 'admin' : existing.role,
          plan: promoteAdmin ? 'Admin Pro · acceso total' : existing.plan,
          lastLoginAt: now,
        })
        .where(eq(users.id, existing.id))
        .returning();
      return updated[0];
    }

    let assignAdmin = isBootstrapAdmin;
    if (!assignAdmin) {
      const adminCountRows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(and(eq(users.role, 'admin'), eq(users.verified, 1)));
      if (Number(adminCountRows[0]?.count || 0) === 0) {
        assignAdmin = true;
      }
    }

    const result = await db
      .insert(users)
      .values({
        id: crypto.randomUUID(),
        uid: params.uid,
        name: cleanName,
        email: cleanEmail,
        passwordHash: '',
        passwordSalt: '',
        role: assignAdmin ? 'admin' : 'user',
        verified: 1,
        verificationCode: null,
        verificationExpiresAt: 0,
        lastCodeSentAt: now,
        suiteCode: generateServerSuiteCode(),
        suitePass: generateServerSuitePass(),
        plan: assignAdmin ? 'Admin Pro · acceso total' : 'Prueba gratis',
        createdAt: now,
        lastLoginAt: now,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail,
          verified: 1,
          lastLoginAt: now,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateFirebaseUser:', error);
    throw new Error('No se pudo sincronizar el usuario en la base de datos.', { cause: error });
  }
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Database query failed in getUserByUid:', error);
    throw new Error('No se pudo consultar el usuario en la base de datos.', { cause: error });
  }
}
