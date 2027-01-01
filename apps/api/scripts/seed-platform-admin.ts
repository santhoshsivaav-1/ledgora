// Seeds or updates a platform operator account using Better Auth's native password hashing.
// Reads credentials from environment variables so no password is ever hardcoded in source control:
//
//   PLATFORM_ADMIN_EMAIL=platform@forquesolutions.com \
//   PLATFORM_ADMIN_PASSWORD='<password>' \
//   DATABASE_URL=postgres://... \
//   ./apps/api/node_modules/.bin/tsx apps/api/scripts/seed-platform-admin.ts
//
import { and, eq } from 'drizzle-orm';
import { createDb, schema } from '@ledgora/db';
import { loadEnv } from '../src/env.ts';
import { createAuth } from '../src/auth/auth.ts';

const email = (process.env.PLATFORM_ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.PLATFORM_ADMIN_PASSWORD || '';
const name = (process.env.PLATFORM_ADMIN_NAME || 'Platform Admin').trim();
const role = (process.env.PLATFORM_ADMIN_ROLE || 'platform_owner') as
  'platform_owner' | 'support' | 'billing_ops' | 'auditor';

if (!email || !email.includes('@')) {
  console.error('Set PLATFORM_ADMIN_EMAIL to a valid email address.');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Set PLATFORM_ADMIN_PASSWORD (at least 8 characters).');
  process.exit(1);
}

const env = loadEnv();
const { db, close } = createDb(env.DATABASE_URL);
const auth = createAuth(db, env);
const ctx = await auth.$context;
const hash = await ctx.password.hash(password);
const { user, account, platformOperators } = schema;

try {
  const [existing] = await db.select().from(user).where(eq(user.email, email)).limit(1);
  let userId: string;

  if (!existing) {
    // Create via Better Auth signup so onboarding/defaults stay consistent, then force emailVerified=true.
    const res = await auth.api.signUpEmail({
      body: { email, password, name },
    });
    if (!res?.user?.id) throw new Error('Could not create platform user via Better Auth.');
    userId = res.user.id;
    await db.update(user).set({ emailVerified: true, name }).where(eq(user.id, userId));
  } else {
    userId = existing.id;
    await db.update(user).set({ emailVerified: true, name }).where(eq(user.id, userId));
    const [cred] = await db
      .select()
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
      .limit(1);
    if (cred) {
      await db
        .update(account)
        .set({ password: hash, updatedAt: new Date() })
        .where(eq(account.id, cred.id));
    } else {
      await db.insert(account).values({
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: hash,
      });
    }
  }

  // Upsert into DB-backed platform_operators RBAC table.
  const [op] = await db
    .select()
    .from(platformOperators)
    .where(eq(platformOperators.userId, userId))
    .limit(1);
  if (op) {
    await db
      .update(platformOperators)
      .set({ role, revokedAt: null })
      .where(eq(platformOperators.userId, userId));
  } else {
    await db.insert(platformOperators).values({
      userId,
      role,
    });
  }

  console.log(`Platform operator ready: ${email} (role=${role}, userId=${userId})`);
} finally {
  await close();
}
