// Platform operator console: DB-backed operator RBAC (platform_owner | support | billing_ops | auditor),
// with PLATFORM_ADMIN_EMAILS as a confirmed-email bootstrap fallback for platform_owner.
// Every endpoint enforces role checks server-side and writes to the append-only platform_audit_log.
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { schema, withTenant } from '@ledgora/db';
import { effectivePlan } from '@ledgora/contracts';
import type { AppEnv } from '../env.ts';
import { AppError, notFound } from '../errors.ts';
import type { Deps, Registrar } from '../http.ts';
import type { SessionUser } from '../middleware/context.ts';
import { forgetSessions } from '../middleware/session.ts';
import { razorpayProvider } from '../billing/provider.ts';

const {
  subscriptions,
  subscriptionInvoices,
  billingEvents,
  organizations,
  member,
  user,
  session,
  businesses,
  platformOperators,
  platformAuditLog,
  plans,
  planVersions,
  supportCases,
  supportGrants,
  jobs,
} = schema;

export const PLATFORM_ROLES = ['platform_owner', 'support', 'billing_ops', 'auditor'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

const ALL_OPS: PlatformRole[] = [...PLATFORM_ROLES];
const OWNER_BILLING: PlatformRole[] = ['platform_owner', 'billing_ops'];
const OWNER_SUPPORT: PlatformRole[] = ['platform_owner', 'support'];

const maskEmail = (e: string | null | undefined) => {
  if (!e || e.endsWith('.invalid')) return '';
  const [name, dom] = e.split('@');
  if (!name || !dom) return '***';
  return `${name.slice(0, 2)}***@${dom}`;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Only a confirmed e-mail on the bootstrap allowlist counts.
 */
export function isPlatformAdmin(
  env: Pick<AppEnv, 'PLATFORM_ADMIN_EMAILS' | 'REQUIRE_EMAIL_VERIFICATION'>,
  u: Pick<SessionUser, 'email' | 'emailVerified'>,
) {
  if (!env.REQUIRE_EMAIL_VERIFICATION || !u.emailVerified) return false;
  const list = env.PLATFORM_ADMIN_EMAILS.split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(u.email.trim().toLowerCase());
}

export async function isPlatformOperator(deps: Deps, u: SessionUser): Promise<boolean> {
  return (await resolveOperator(deps, u)) !== null;
}

async function resolveOperator(
  deps: Deps,
  u: SessionUser,
): Promise<{ userId: string; role: PlatformRole; source: 'db' | 'env' } | null> {
  if (!deps.env.REQUIRE_EMAIL_VERIFICATION || !u.emailVerified) return null;
  const [row] = await deps.db
    .select()
    .from(platformOperators)
    .where(and(eq(platformOperators.userId, u.id), isNull(platformOperators.revokedAt)))
    .limit(1);
  if (row && (PLATFORM_ROLES as readonly string[]).includes(row.role)) {
    return { userId: u.id, role: row.role as PlatformRole, source: 'db' };
  }
  if (isPlatformAdmin(deps.env, u)) {
    return { userId: u.id, role: 'platform_owner', source: 'env' };
  }
  return null;
}

async function logAudit(
  deps: Deps,
  actorId: string,
  actorRole: string,
  action: string,
  targetType: string,
  outcome: 'ok' | 'denied' | 'failed',
  opts: {
    targetId?: string | null;
    orgId?: string | null;
    reason?: string | null;
    metadata?: Record<string, unknown>;
  } = {},
) {
  try {
    await deps.db.insert(platformAuditLog).values({
      actorId,
      actorRole,
      action,
      targetType,
      targetId: opts.targetId ?? null,
      orgId: opts.orgId ?? null,
      outcome,
      reason: opts.reason ?? null,
      metadata: opts.metadata ?? {},
    });
  } catch (e) {
    console.error('[platform] audit write failed', e instanceof Error ? e.message : e);
  }
}

async function requireOp(
  deps: Deps,
  u: SessionUser,
  allowed: PlatformRole[],
  action: string,
  targetType: string,
  targetId?: string | null,
  orgId?: string | null,
) {
  const op = await resolveOperator(deps, u);
  if (!op || !allowed.includes(op.role)) {
    await logAudit(deps, u.id, op?.role ?? 'none', action, targetType, 'denied', {
      targetId,
      orgId,
    });
    throw new AppError('forbidden', 'You do not have access to this page.');
  }
  return op;
}

const reasonBody = z.object({
  reason: z.string().trim().min(3, 'Enter a reason (at least 3 characters)').max(500),
  version: z.number().int().positive().optional(),
});

const paging = z.object({
  q: z.string().trim().max(100).default(''),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export function platformModule({ route }: Registrar) {
  // ---- Overview (kept backwards-compatible with existing AdminPage consumers) ----
  route({
    method: 'get',
    path: '/v1/platform/overview',
    tag: 'Platform',
    summary: 'Overview totals and subscriber summary (platform operators only)',
    access: 'session',
    handler: async ({ auth, deps }) => {
      const op = await requireOp(deps, auth.user, ALL_OPS, 'overview.read', 'overview');
      const { subs, invoices, biz } = await deps.db.transaction(async (tx) => {
        await tx.execute(sql`set local role app_user`);
        await tx.execute(sql`select set_config('app.scheduler', 'on', true)`);
        return {
          biz: await tx
            .select({
              orgId: businesses.orgId,
              name: businesses.name,
              gstin: businesses.gstin,
              state: businesses.state,
            })
            .from(businesses)
            .where(isNull(businesses.deletedAt))
            .orderBy(asc(businesses.createdAt)),
          subs: await tx.select().from(subscriptions).orderBy(desc(subscriptions.createdAt)),
          invoices: await tx
            .select({
              orgId: subscriptionInvoices.orgId,
              n: sql<number>`count(*)::int`,
              total: sql<number>`coalesce(sum(${subscriptionInvoices.total}), 0)::float`,
            })
            .from(subscriptionInvoices)
            .groupBy(subscriptionInvoices.orgId),
        };
      });
      const latest = new Map<string, (typeof subs)[number]>();
      for (const s of subs) if (!latest.has(s.orgId)) latest.set(s.orgId, s);
      const orgIds = [...latest.keys()];
      const orgs = orgIds.length
        ? await deps.db
            .select({
              id: organizations.id,
              name: organizations.name,
              state: organizations.state,
              version: organizations.version,
              createdAt: organizations.createdAt,
            })
            .from(organizations)
            .where(inArray(organizations.id, orgIds))
            .orderBy(asc(organizations.createdAt))
        : [];
      const owners = orgIds.length
        ? await deps.db
            .select({
              orgId: member.organizationId,
              email: user.email,
              name: user.name,
              verified: user.emailVerified,
              phone: user.phoneNumber,
            })
            .from(member)
            .innerJoin(user, eq(user.id, member.userId))
            .where(and(inArray(member.organizationId, orgIds), eq(member.role, 'owner')))
        : [];
      const ownerOf = new Map(owners.map((o) => [o.orgId, o]));
      const bizOf = new Map<string, { name: string; gstin: string; state: string }[]>();
      for (const b of biz)
        bizOf.set(b.orgId, [
          ...(bizOf.get(b.orgId) ?? []),
          { name: b.name, gstin: b.gstin ?? '', state: b.state },
        ]);
      const paid = new Map(invoices.map((i) => [i.orgId, i]));
      const now = new Date();
      const canSeeFullEmail = op.role === 'platform_owner' || op.role === 'billing_ops';
      const rows = orgs.map((o) => {
        const s = latest.get(o.id)!;
        const eff = effectivePlan(s, now);
        const ow = ownerOf.get(o.id);
        return {
          organizationId: o.id,
          organization: o.name,
          accountState: o.state,
          version: o.version,
          ownerName: ow?.name ?? '',
          ownerEmail: canSeeFullEmail
            ? ow?.email?.endsWith('.invalid')
              ? ''
              : (ow?.email ?? '')
            : maskEmail(ow?.email),
          ownerPhone: canSeeFullEmail ? (ow?.phone ?? '') : '',
          emailConfirmed: !!ow?.verified,
          signedUp: o.createdAt.toISOString(),
          plan: eff.plan,
          planLabel: eff.label,
          status: s.status,
          trial: eff.trial,
          trialEndsAt: s.trialEndsAt?.toISOString() ?? null,
          currentPeriodEnd: s.currentPeriodEnd?.toISOString() ?? null,
          interval: s.billingInterval,
          locked: eff.locked,
          businessCount: bizOf.get(o.id)?.length ?? 0,
          businesses: bizOf.get(o.id) ?? [],
          invoices: paid.get(o.id)?.n ?? 0,
          paidTotal: r2(paid.get(o.id)?.total ?? 0),
        };
      });
      const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
      const recentEvents = await deps.db
        .select()
        .from(platformAuditLog)
        .orderBy(desc(platformAuditLog.createdAt))
        .limit(15);
      return {
        operatorRole: op.role,
        totals: {
          accounts: rows.length,
          businesses: biz.length,
          businessesWithGstin: biz.filter((b) => b.gstin).length,
          onTrial: count((r) => r.trial),
          paying: count((r) => r.status === 'active' && r.plan !== 'free' && !r.trial),
          free: count((r) => r.plan === 'free' && !r.trial && r.status !== 'pending'),
          notChosen: count((r) => r.status === 'pending'),
          pastDue: count((r) => r.status === 'past_due'),
          cancelled: count((r) => r.status === 'canceled'),
          suspended: count((r) => r.accountState === 'suspended'),
          silver: count((r) => r.plan === 'silver' && !r.trial),
          gold: count((r) => r.plan === 'gold' && !r.trial),
          revenue: r2(rows.reduce((a, r) => a + r.paidTotal, 0)),
        },
        rows: rows.reverse().slice(0, 500),
        recentEvents: recentEvents.map((e) => ({
          id: e.id,
          at: e.createdAt.toISOString(),
          actorId: e.actorId,
          actorRole: e.actorRole,
          action: e.action,
          targetType: e.targetType,
          targetId: e.targetId,
          orgId: e.orgId,
          outcome: e.outcome,
          reason: e.reason,
        })),
      };
    },
  });

  // ---- Customers ----
  route({
    method: 'get',
    path: '/v1/platform/customers',
    tag: 'Platform',
    summary: 'Paginated customer organizations list',
    access: 'session',
    query: paging.extend({ state: z.string().optional() }),
    handler: async ({ auth, deps, query }) => {
      const op = await requireOp(deps, auth.user, ALL_OPS, 'customers.list', 'organization');
      const conds = [
        query.state ? eq(organizations.state, query.state) : undefined,
        query.q
          ? or(
              ilike(organizations.name, `%${query.q}%`),
              sql`${organizations.id}::text ilike ${`%${query.q}%`}`,
            )
          : undefined,
      ];
      const rows = await deps.db
        .select()
        .from(organizations)
        .where(and(...conds))
        .orderBy(desc(organizations.createdAt), desc(organizations.id))
        .limit(query.limit)
        .offset(query.offset);
      const [{ total }] = await deps.db
        .select({ total: sql<number>`count(*)::int` })
        .from(organizations)
        .where(and(...conds));
      const ids = rows.map((r) => r.id);
      const owners = ids.length
        ? await deps.db
            .select({
              orgId: member.organizationId,
              email: user.email,
              name: user.name,
            })
            .from(member)
            .innerJoin(user, eq(user.id, member.userId))
            .where(and(inArray(member.organizationId, ids), eq(member.role, 'owner')))
        : [];
      const ownerOf = new Map(owners.map((o) => [o.orgId, o]));
      const memberCounts = ids.length
        ? await deps.db
            .select({
              orgId: member.organizationId,
              n: sql<number>`count(*)::int`,
            })
            .from(member)
            .where(inArray(member.organizationId, ids))
            .groupBy(member.organizationId)
        : [];
      const mCountOf = new Map(memberCounts.map((c) => [c.orgId, c.n]));
      const fullPii = op.role === 'platform_owner' || op.role === 'billing_ops';
      return {
        total,
        data: rows.map((o) => ({
          id: o.id,
          name: o.name,
          state: o.state,
          stateReason: o.stateReason,
          stateChangedAt: o.stateChangedAt?.toISOString() ?? null,
          version: o.version,
          ownerName: ownerOf.get(o.id)?.name ?? '',
          ownerEmail: fullPii
            ? (ownerOf.get(o.id)?.email ?? '').replace(/\.invalid$/, '')
            : maskEmail(ownerOf.get(o.id)?.email),
          userCount: mCountOf.get(o.id) ?? 0,
          createdAt: o.createdAt.toISOString(),
        })),
      };
    },
  });

  route({
    method: 'get',
    path: '/v1/platform/customers/:orgId',
    tag: 'Platform',
    summary: 'Customer detail metadata (no merchant invoice contents)',
    access: 'session',
    params: z.object({ orgId: z.string().uuid() }),
    handler: async ({ auth, deps, params }) => {
      const op = await requireOp(
        deps,
        auth.user,
        ALL_OPS,
        'customers.view',
        'organization',
        params.orgId,
        params.orgId,
      );
      const [org] = await deps.db
        .select()
        .from(organizations)
        .where(eq(organizations.id, params.orgId))
        .limit(1);
      if (!org) throw notFound('Customer');
      const members = await deps.db
        .select({
          id: member.id,
          userId: user.id,
          name: user.name,
          email: user.email,
          role: member.role,
          emailVerified: user.emailVerified,
        })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(eq(member.organizationId, org.id));
      const { biz, sub } = await withTenant(deps.db, org.id, async (tx) => ({
        biz: await tx
          .select({
            id: businesses.id,
            name: businesses.name,
            gstin: businesses.gstin,
            state: businesses.state,
          })
          .from(businesses)
          .where(isNull(businesses.deletedAt)),
        sub:
          (
            await tx.select().from(subscriptions).orderBy(desc(subscriptions.createdAt)).limit(1)
          )[0] ?? null,
      }));
      const activity = await deps.db
        .select()
        .from(platformAuditLog)
        .where(eq(platformAuditLog.orgId, org.id))
        .orderBy(desc(platformAuditLog.createdAt))
        .limit(30);
      const grants = await deps.db
        .select()
        .from(supportGrants)
        .where(eq(supportGrants.orgId, org.id))
        .orderBy(desc(supportGrants.createdAt))
        .limit(20);
      const fullPii = op.role === 'platform_owner' || op.role === 'billing_ops';
      return {
        profile: {
          id: org.id,
          name: org.name,
          state: org.state,
          stateReason: org.stateReason,
          stateChangedAt: org.stateChangedAt?.toISOString() ?? null,
          version: org.version,
          createdAt: org.createdAt.toISOString(),
        },
        businesses: biz,
        users: members.map((m) => ({
          ...m,
          email: fullPii ? m.email : maskEmail(m.email),
        })),
        subscription: sub
          ? {
              id: sub.id,
              plan: sub.plan,
              status: sub.status,
              interval: sub.billingInterval,
              trialEndsAt: sub.trialEndsAt?.toISOString() ?? null,
              currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
              version: sub.version,
            }
          : null,
        activity: activity.map((a) => ({
          id: a.id,
          at: a.createdAt.toISOString(),
          actorId: a.actorId,
          actorRole: a.actorRole,
          action: a.action,
          outcome: a.outcome,
          reason: a.reason,
        })),
        supportGrants: grants,
      };
    },
  });

  const setOrgState = (
    path: string,
    targetState: 'suspended' | 'active' | 'deletion_requested',
    allowed: PlatformRole[],
    action: string,
  ) =>
    route({
      method: 'post',
      path,
      tag: 'Platform',
      summary: `Set customer organization state to ${targetState}`,
      access: 'session',
      params: z.object({ orgId: z.string().uuid() }),
      body: reasonBody,
      handler: async ({ auth, deps, params, body }) => {
        const op = await requireOp(
          deps,
          auth.user,
          allowed,
          action,
          'organization',
          params.orgId,
          params.orgId,
        );
        const [cur] = await deps.db
          .select()
          .from(organizations)
          .where(eq(organizations.id, params.orgId))
          .limit(1);
        if (!cur) throw notFound('Customer');
        if (body.version !== undefined && cur.version !== body.version) {
          await logAudit(deps, op.userId, op.role, action, 'organization', 'failed', {
            targetId: params.orgId,
            orgId: params.orgId,
            reason: body.reason,
            metadata: { conflict: true },
          });
          throw new AppError('conflict', 'This record changed. Reload and review your changes.');
        }
        const [updated] = await deps.db
          .update(organizations)
          .set({
            state: targetState,
            stateReason: body.reason,
            stateChangedAt: new Date(),
            version: cur.version + 1,
            updatedAt: new Date(),
          })
          .where(and(eq(organizations.id, params.orgId), eq(organizations.version, cur.version)))
          .returning();
        if (!updated)
          throw new AppError('conflict', 'This record changed. Reload and review your changes.');
        if (targetState === 'suspended') {
          await deps.db.delete(session).where(eq(session.activeOrganizationId, params.orgId));
          forgetSessions();
        }
        await logAudit(deps, op.userId, op.role, action, 'organization', 'ok', {
          targetId: params.orgId,
          orgId: params.orgId,
          reason: body.reason,
          metadata: { from: cur.state, to: targetState },
        });
        return { ok: true, state: updated.state, version: updated.version };
      },
    });

  setOrgState(
    '/v1/platform/customers/:orgId/suspend',
    'suspended',
    OWNER_BILLING,
    'customer.suspend',
  );
  setOrgState('/v1/platform/customers/:orgId/restore', 'active', OWNER_BILLING, 'customer.restore');
  setOrgState(
    '/v1/platform/customers/:orgId/request-deletion',
    'deletion_requested',
    ['platform_owner'],
    'customer.request_deletion',
  );

  // ---- Users ----
  route({
    method: 'get',
    path: '/v1/platform/users',
    tag: 'Platform',
    summary: 'Paginated platform users list (emails masked for non-owners)',
    access: 'session',
    query: paging,
    handler: async ({ auth, deps, query }) => {
      const op = await requireOp(deps, auth.user, ALL_OPS, 'users.list', 'user');
      const cond = query.q
        ? or(ilike(user.name, `%${query.q}%`), ilike(user.email, `%${query.q}%`))
        : undefined;
      const rows = await deps.db
        .select()
        .from(user)
        .where(cond)
        .orderBy(desc(user.createdAt), desc(user.id))
        .limit(query.limit)
        .offset(query.offset);
      const [{ total }] = await deps.db
        .select({ total: sql<number>`count(*)::int` })
        .from(user)
        .where(cond);
      const fullPii = op.role === 'platform_owner';
      return {
        total,
        data: rows.map((u) => ({
          id: u.id,
          name: u.name,
          email: fullPii ? u.email : maskEmail(u.email),
          emailVerified: u.emailVerified,
          twoFactorEnabled: u.twoFactorEnabled,
          createdAt: u.createdAt.toISOString(),
        })),
      };
    },
  });

  route({
    method: 'post',
    path: '/v1/platform/users/:userId/revoke-sessions',
    tag: 'Platform',
    summary: 'Revoke all active sessions for a user',
    access: 'session',
    params: z.object({ userId: z.string().min(1) }),
    body: reasonBody,
    handler: async ({ auth, deps, params, body }) => {
      const op = await requireOp(
        deps,
        auth.user,
        OWNER_SUPPORT,
        'user.revoke_sessions',
        'user',
        params.userId,
      );
      const gone = await deps.db
        .delete(session)
        .where(eq(session.userId, params.userId))
        .returning({ id: session.id });
      forgetSessions();
      await logAudit(deps, op.userId, op.role, 'user.revoke_sessions', 'user', 'ok', {
        targetId: params.userId,
        reason: body.reason,
        metadata: { revoked: gone.length },
      });
      return { ok: true, revoked: gone.length };
    },
  });

  // ---- Versioned Plans ----
  route({
    method: 'get',
    path: '/v1/platform/plans',
    tag: 'Platform',
    summary: 'List versioned plans and versions',
    access: 'session',
    handler: async ({ auth, deps }) => {
      await requireOp(deps, auth.user, ALL_OPS, 'plans.list', 'plan');
      const allPlans = await deps.db.select().from(plans).orderBy(asc(plans.id));
      const allVersions = await deps.db
        .select()
        .from(planVersions)
        .orderBy(asc(planVersions.planId), desc(planVersions.version));
      return {
        data: allPlans.map((p) => ({
          ...p,
          versions: allVersions.filter((v) => v.planId === p.id),
        })),
      };
    },
  });

  route({
    method: 'post',
    path: '/v1/platform/plans',
    tag: 'Platform',
    summary: 'Create a draft plan in the catalogue',
    access: 'session',
    body: z.object({
      id: z
        .string()
        .trim()
        .regex(/^[a-z0-9_-]{2,40}$/),
      name: z.string().trim().min(2).max(80),
      description: z.string().trim().max(400).default(''),
      currency: z.string().trim().length(3).default('INR'),
      interval: z.enum(['month', 'year']),
      priceMinor: z.number().int().min(0),
      trialDays: z.number().int().min(0).max(365).default(0),
      providerPlanId: z.string().trim().max(120).optional(),
    }),
    status: 201,
    handler: async ({ auth, deps, body }) => {
      const op = await requireOp(deps, auth.user, OWNER_BILLING, 'plan.create', 'plan', body.id);
      await deps.db.insert(plans).values({
        id: body.id,
        name: body.name,
        description: body.description,
        state: 'draft',
      });
      const [ver] = await deps.db
        .insert(planVersions)
        .values({
          planId: body.id,
          version: 1,
          state: 'draft',
          currency: body.currency.toUpperCase(),
          interval: body.interval,
          priceMinor: body.priceMinor,
          trialDays: body.trialDays,
          providerPlanId: body.providerPlanId ?? null,
          createdBy: op.userId,
        })
        .returning();
      await logAudit(deps, op.userId, op.role, 'plan.create', 'plan', 'ok', {
        targetId: body.id,
        metadata: { version: 1, priceMinor: body.priceMinor, interval: body.interval },
      });
      return { ok: true, id: body.id, version: ver };
    },
  });

  route({
    method: 'post',
    path: '/v1/platform/plans/:id/versions',
    tag: 'Platform',
    summary: 'Create a new draft version of an existing plan (never edits published contracts)',
    access: 'session',
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      currency: z.string().trim().length(3).default('INR'),
      interval: z.enum(['month', 'year']),
      priceMinor: z.number().int().min(0),
      trialDays: z.number().int().min(0).max(365).default(0),
      providerPlanId: z.string().trim().max(120).optional(),
    }),
    status: 201,
    handler: async ({ auth, deps, params, body }) => {
      const op = await requireOp(
        deps,
        auth.user,
        OWNER_BILLING,
        'plan.version_create',
        'plan',
        params.id,
      );
      const [p] = await deps.db.select().from(plans).where(eq(plans.id, params.id)).limit(1);
      if (!p) throw notFound('Plan');
      const [{ maxVer }] = await deps.db
        .select({ maxVer: sql<number>`coalesce(max(${planVersions.version}), 0)::int` })
        .from(planVersions)
        .where(eq(planVersions.planId, params.id));
      const [ver] = await deps.db
        .insert(planVersions)
        .values({
          planId: params.id,
          version: maxVer + 1,
          state: 'draft',
          currency: body.currency.toUpperCase(),
          interval: body.interval,
          priceMinor: body.priceMinor,
          trialDays: body.trialDays,
          providerPlanId: body.providerPlanId ?? null,
          createdBy: op.userId,
        })
        .returning();
      await logAudit(deps, op.userId, op.role, 'plan.version_create', 'plan_version', 'ok', {
        targetId: ver.id,
        metadata: { planId: params.id, version: ver.version },
      });
      return { ok: true, version: ver };
    },
  });

  for (const act of ['publish', 'archive'] as const) {
    route({
      method: 'post',
      path: `/v1/platform/plans/versions/:versionId/${act}`,
      tag: 'Platform',
      summary: `${act === 'publish' ? 'Publish' : 'Archive'} a plan version`,
      access: 'session',
      params: z.object({ versionId: z.string().uuid() }),
      handler: async ({ auth, deps, params }) => {
        const op = await requireOp(
          deps,
          auth.user,
          OWNER_BILLING,
          `plan.${act}`,
          'plan_version',
          params.versionId,
        );
        const [v] = await deps.db
          .select()
          .from(planVersions)
          .where(eq(planVersions.id, params.versionId))
          .limit(1);
        if (!v) throw notFound('Plan version');
        if (act === 'publish' && v.state !== 'draft')
          throw new AppError('conflict', 'Only draft versions can be published');
        const patch =
          act === 'publish'
            ? {
                state: 'published',
                publishedAt: new Date(),
                effectiveAt: v.effectiveAt ?? new Date(),
              }
            : { state: 'archived', archivedAt: new Date() };
        const [updated] = await deps.db
          .update(planVersions)
          .set(patch)
          .where(eq(planVersions.id, params.versionId))
          .returning();
        if (act === 'publish') {
          await deps.db
            .update(plans)
            .set({ state: 'active', updatedAt: new Date() })
            .where(eq(plans.id, v.planId));
        }
        await logAudit(deps, op.userId, op.role, `plan.${act}`, 'plan_version', 'ok', {
          targetId: params.versionId,
          metadata: { planId: v.planId, version: v.version },
        });
        return { ok: true, version: updated };
      },
    });
  }

  // ---- Subscriptions & Billing events ----
  route({
    method: 'get',
    path: '/v1/platform/subscriptions',
    tag: 'Platform',
    summary: 'List subscriptions across organizations',
    access: 'session',
    query: paging.extend({ status: z.string().optional() }),
    handler: async ({ auth, deps, query }) => {
      await requireOp(deps, auth.user, ALL_OPS, 'subscriptions.list', 'subscription');
      const rows = await deps.db.transaction(async (tx) => {
        await tx.execute(sql`set local role app_user`);
        await tx.execute(sql`select set_config('app.scheduler', 'on', true)`);
        return tx
          .select()
          .from(subscriptions)
          .where(query.status ? eq(subscriptions.status, query.status) : undefined)
          .orderBy(desc(subscriptions.updatedAt), desc(subscriptions.id))
          .limit(query.limit)
          .offset(query.offset);
      });
      return {
        data: rows.map((s) => ({
          id: s.id,
          orgId: s.orgId,
          plan: s.plan,
          status: s.status,
          interval: s.billingInterval,
          provider: s.provider,
          providerRef: s.providerSubscriptionId ? `***${s.providerSubscriptionId.slice(-6)}` : null,
          trialEndsAt: s.trialEndsAt?.toISOString() ?? null,
          currentPeriodEnd: s.currentPeriodEnd?.toISOString() ?? null,
          replacesPending: !!s.replacesSubscriptionId,
          version: s.version,
        })),
      };
    },
  });

  route({
    method: 'post',
    path: '/v1/platform/subscriptions/:id/reconcile',
    tag: 'Platform',
    summary: 'Reconcile a subscription against the payment provider',
    access: 'session',
    params: z.object({ id: z.string().uuid() }),
    handler: async ({ auth, deps, params }) => {
      const op = await requireOp(
        deps,
        auth.user,
        OWNER_BILLING,
        'subscription.reconcile',
        'subscription',
        params.id,
      );
      const sub = await deps.db.transaction(async (tx) => {
        await tx.execute(sql`set local role app_user`);
        await tx.execute(sql`select set_config('app.scheduler', 'on', true)`);
        const [r] = await tx
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.id, params.id))
          .limit(1);
        return r;
      });
      if (!sub) throw notFound('Subscription');
      if (!sub.providerSubscriptionId)
        return { ok: true, status: sub.status, note: 'No provider subscription linked' };
      const provider = deps.billing ?? razorpayProvider(deps.env);
      if (!provider.configured || !provider.fetchSubscription) {
        return { ok: true, status: sub.status, note: 'Provider reconciliation not configured' };
      }
      const remote = await provider.fetchSubscription(sub.providerSubscriptionId);
      await logAudit(deps, op.userId, op.role, 'subscription.reconcile', 'subscription', 'ok', {
        targetId: params.id,
        orgId: sub.orgId,
        metadata: { remoteStatus: remote.status ?? null },
      });
      return { ok: true, localStatus: sub.status, remoteStatus: remote.status ?? null };
    },
  });

  route({
    method: 'get',
    path: '/v1/platform/billing-events',
    tag: 'Platform',
    summary: 'Redacted webhook billing events log',
    access: 'session',
    query: paging.extend({ state: z.string().optional() }),
    handler: async ({ auth, deps, query }) => {
      await requireOp(deps, auth.user, OWNER_BILLING, 'billing_events.list', 'billing_event');
      const rows = await deps.db
        .select()
        .from(billingEvents)
        .where(query.state ? eq(billingEvents.processingState, query.state) : undefined)
        .orderBy(desc(billingEvents.receivedAt))
        .limit(query.limit)
        .offset(query.offset);
      return {
        data: rows.map((e) => ({
          id: e.id,
          provider: e.provider,
          eventId: e.eventId,
          eventType: e.eventType,
          orgId: e.orgId,
          processingState: e.processingState,
          attempts: e.attempts,
          lastErrorCategory: e.lastErrorCategory,
          receivedAt: e.receivedAt.toISOString(),
          processedAt: e.processedAt?.toISOString() ?? null,
        })),
      };
    },
  });

  route({
    method: 'post',
    path: '/v1/platform/billing-events/:id/retry',
    tag: 'Platform',
    summary: 'Requeue a failed billing event for retry',
    access: 'session',
    params: z.object({ id: z.string().uuid() }),
    handler: async ({ auth, deps, params }) => {
      const op = await requireOp(
        deps,
        auth.user,
        OWNER_BILLING,
        'billing_event.retry',
        'billing_event',
        params.id,
      );
      const [ev] = await deps.db
        .update(billingEvents)
        .set({
          processingState: 'pending',
          nextAttemptAt: new Date(),
          attempts: sql`${billingEvents.attempts} + 1`,
        })
        .where(eq(billingEvents.id, params.id))
        .returning();
      if (!ev) throw notFound('Billing event');
      await logAudit(deps, op.userId, op.role, 'billing_event.retry', 'billing_event', 'ok', {
        targetId: params.id,
        orgId: ev.orgId,
      });
      return { ok: true, state: ev.processingState };
    },
  });

  // ---- Support Cases & Consented Grants ----
  route({
    method: 'get',
    path: '/v1/platform/support',
    tag: 'Platform',
    summary: 'Support cases and grant states',
    access: 'session',
    handler: async ({ auth, deps }) => {
      await requireOp(deps, auth.user, OWNER_SUPPORT, 'support.list', 'support_case');
      const cases = await deps.db
        .select()
        .from(supportCases)
        .orderBy(desc(supportCases.openedAt))
        .limit(100);
      const grants = await deps.db
        .select()
        .from(supportGrants)
        .orderBy(desc(supportGrants.createdAt))
        .limit(200);
      return {
        data: cases.map((c) => ({
          ...c,
          openedAt: c.openedAt.toISOString(),
          closedAt: c.closedAt?.toISOString() ?? null,
          grants: grants.filter((g) => g.caseId === c.id),
        })),
      };
    },
  });

  route({
    method: 'post',
    path: '/v1/platform/support',
    tag: 'Platform',
    summary: 'Open a support case',
    access: 'session',
    body: z.object({
      orgId: z.string().uuid(),
      category: z.string().trim().min(2).max(60),
      subject: z.string().trim().min(3).max(200),
    }),
    status: 201,
    handler: async ({ auth, deps, body }) => {
      const op = await requireOp(
        deps,
        auth.user,
        OWNER_SUPPORT,
        'support.open',
        'support_case',
        null,
        body.orgId,
      );
      const [created] = await deps.db
        .insert(supportCases)
        .values({
          orgId: body.orgId,
          category: body.category,
          subject: body.subject,
          openedBy: op.userId,
          assigneeId: op.userId,
        })
        .returning();
      await logAudit(deps, op.userId, op.role, 'support.open', 'support_case', 'ok', {
        targetId: created.id,
        orgId: body.orgId,
      });
      return { ok: true, id: created.id };
    },
  });

  route({
    method: 'post',
    path: '/v1/platform/support/:id/request-access',
    tag: 'Platform',
    summary: 'Request time-limited, consented support access (never active until consented)',
    access: 'session',
    params: z.object({ id: z.string().uuid() }),
    body: z.object({
      scope: z.array(z.string().min(1).max(60)).min(1),
      reason: z.string().trim().min(3).max(500),
      hours: z.number().int().min(1).max(72).default(4),
    }),
    handler: async ({ auth, deps, params, body }) => {
      const op = await requireOp(
        deps,
        auth.user,
        OWNER_SUPPORT,
        'support.request_access',
        'support_case',
        params.id,
      );
      const [sc] = await deps.db
        .select()
        .from(supportCases)
        .where(eq(supportCases.id, params.id))
        .limit(1);
      if (!sc) throw notFound('Support case');
      const [grant] = await deps.db
        .insert(supportGrants)
        .values({
          caseId: sc.id,
          orgId: sc.orgId,
          operatorId: op.userId,
          scope: body.scope,
          reason: body.reason,
          state: 'requested',
          expiresAt: new Date(Date.now() + body.hours * 3_600_000),
        })
        .returning();
      await logAudit(deps, op.userId, op.role, 'support.request_access', 'support_grant', 'ok', {
        targetId: grant.id,
        orgId: sc.orgId,
        reason: body.reason,
        metadata: { scope: body.scope, hours: body.hours },
      });
      return { ok: true, grant };
    },
  });

  route({
    method: 'post',
    path: '/v1/platform/support/:id/end-access',
    tag: 'Platform',
    summary: 'End/revoke all active or requested support grants for a case',
    access: 'session',
    params: z.object({ id: z.string().uuid() }),
    handler: async ({ auth, deps, params }) => {
      const op = await requireOp(
        deps,
        auth.user,
        OWNER_SUPPORT,
        'support.end_access',
        'support_case',
        params.id,
      );
      await deps.db
        .update(supportGrants)
        .set({ state: 'revoked', revokedAt: new Date() })
        .where(eq(supportGrants.caseId, params.id));
      await logAudit(deps, op.userId, op.role, 'support.end_access', 'support_case', 'ok', {
        targetId: params.id,
      });
      return { ok: true };
    },
  });

  route({
    method: 'post',
    path: '/v1/platform/support/:id/close',
    tag: 'Platform',
    summary: 'Close a support case and revoke its grants',
    access: 'session',
    params: z.object({ id: z.string().uuid() }),
    handler: async ({ auth, deps, params }) => {
      const op = await requireOp(
        deps,
        auth.user,
        OWNER_SUPPORT,
        'support.close',
        'support_case',
        params.id,
      );
      await deps.db
        .update(supportGrants)
        .set({ state: 'revoked', revokedAt: new Date() })
        .where(eq(supportGrants.caseId, params.id));
      await deps.db
        .update(supportCases)
        .set({ state: 'closed', closedAt: new Date() })
        .where(eq(supportCases.id, params.id));
      await logAudit(deps, op.userId, op.role, 'support.close', 'support_case', 'ok', {
        targetId: params.id,
      });
      return { ok: true };
    },
  });

  // ---- Jobs ----
  route({
    method: 'get',
    path: '/v1/platform/jobs',
    tag: 'Platform',
    summary: 'List background jobs across tenants',
    access: 'session',
    query: paging.extend({ status: z.string().optional() }),
    handler: async ({ auth, deps, query }) => {
      await requireOp(deps, auth.user, OWNER_SUPPORT, 'jobs.list', 'job');
      const rows = await deps.db
        .select()
        .from(jobs)
        .where(query.status ? eq(jobs.status, query.status) : undefined)
        .orderBy(desc(jobs.createdAt))
        .limit(query.limit)
        .offset(query.offset);
      return {
        data: rows.map((j) => ({
          id: j.id,
          orgId: j.orgId,
          kind: j.kind,
          status: j.status,
          progress: j.progress,
          attempts: j.attempts,
          nextAttemptAt: j.nextAttemptAt?.toISOString() ?? null,
          error: j.error,
          createdAt: j.createdAt.toISOString(),
        })),
      };
    },
  });

  for (const act of ['retry', 'cancel'] as const) {
    route({
      method: 'post',
      path: `/v1/platform/jobs/:id/${act}`,
      tag: 'Platform',
      summary: `${act === 'retry' ? 'Queue retry for' : 'Cancel'} a job`,
      access: 'session',
      params: z.object({ id: z.string().uuid() }),
      handler: async ({ auth, deps, params }) => {
        const op = await requireOp(
          deps,
          auth.user,
          ['platform_owner'],
          `job.${act}`,
          'job',
          params.id,
        );
        const [j] = await deps.db
          .update(jobs)
          .set(
            act === 'retry'
              ? { status: 'queued', nextAttemptAt: new Date(), error: null, updatedAt: new Date() }
              : { status: 'cancelled', updatedAt: new Date() },
          )
          .where(eq(jobs.id, params.id))
          .returning();
        if (!j) throw notFound('Job');
        await logAudit(deps, op.userId, op.role, `job.${act}`, 'job', 'ok', {
          targetId: params.id,
          orgId: j.orgId,
        });
        return { ok: true, status: j.status };
      },
    });
  }

  // ---- Audit Log ----
  route({
    method: 'get',
    path: '/v1/platform/audit',
    tag: 'Platform',
    summary: 'Read append-only platform audit log',
    access: 'session',
    query: paging.extend({ action: z.string().optional() }),
    handler: async ({ auth, deps, query }) => {
      await requireOp(
        deps,
        auth.user,
        ['platform_owner', 'auditor'],
        'audit.list',
        'platform_audit',
      );
      const rows = await deps.db
        .select()
        .from(platformAuditLog)
        .where(query.action ? ilike(platformAuditLog.action, `%${query.action}%`) : undefined)
        .orderBy(desc(platformAuditLog.createdAt))
        .limit(query.limit)
        .offset(query.offset);
      return {
        data: rows.map((e) => ({
          id: e.id,
          at: e.createdAt.toISOString(),
          actorId: e.actorId,
          actorRole: e.actorRole,
          action: e.action,
          targetType: e.targetType,
          targetId: e.targetId,
          orgId: e.orgId,
          outcome: e.outcome,
          reason: e.reason,
        })),
      };
    },
  });

  // ---- Operator Role Management (platform_owner only) ----
  route({
    method: 'get',
    path: '/v1/platform/operators',
    tag: 'Platform',
    summary: 'List platform operators',
    access: 'session',
    handler: async ({ auth, deps }) => {
      await requireOp(deps, auth.user, ['platform_owner'], 'operators.list', 'operator');
      const rows = await deps.db
        .select({
          userId: platformOperators.userId,
          role: platformOperators.role,
          mfaRequired: platformOperators.mfaRequired,
          grantedAt: platformOperators.grantedAt,
          revokedAt: platformOperators.revokedAt,
          name: user.name,
          email: user.email,
        })
        .from(platformOperators)
        .leftJoin(user, eq(user.id, platformOperators.userId))
        .orderBy(desc(platformOperators.grantedAt));
      return { data: rows };
    },
  });

  route({
    method: 'post',
    path: '/v1/platform/operators',
    tag: 'Platform',
    summary: 'Grant a platform operator role',
    access: 'session',
    body: z.object({
      email: z.string().trim().email(),
      role: z.enum(PLATFORM_ROLES),
      reason: z.string().trim().min(3).max(500),
    }),
    handler: async ({ auth, deps, body }) => {
      const op = await requireOp(deps, auth.user, ['platform_owner'], 'operator.grant', 'operator');
      const [u] = await deps.db
        .select({ id: user.id, emailVerified: user.emailVerified })
        .from(user)
        .where(eq(user.email, body.email.toLowerCase()))
        .limit(1);
      if (!u) throw notFound('User');
      if (!u.emailVerified)
        throw new AppError(
          'unprocessable',
          'User must verify their email before receiving operator access',
        );
      await deps.db
        .insert(platformOperators)
        .values({
          userId: u.id,
          role: body.role,
          grantedBy: op.userId,
          reason: body.reason,
          revokedAt: null,
          revokedBy: null,
        })
        .onConflictDoUpdate({
          target: platformOperators.userId,
          set: {
            role: body.role,
            grantedBy: op.userId,
            grantedAt: new Date(),
            reason: body.reason,
            revokedAt: null,
            revokedBy: null,
          },
        });
      await logAudit(deps, op.userId, op.role, 'operator.grant', 'operator', 'ok', {
        targetId: u.id,
        reason: body.reason,
        metadata: { role: body.role },
      });
      return { ok: true, userId: u.id, role: body.role };
    },
  });

  route({
    method: 'delete',
    path: '/v1/platform/operators/:userId',
    tag: 'Platform',
    summary: 'Revoke a platform operator role and clear their sessions',
    access: 'session',
    params: z.object({ userId: z.string().min(1) }),
    handler: async ({ auth, deps, params }) => {
      const op = await requireOp(
        deps,
        auth.user,
        ['platform_owner'],
        'operator.revoke',
        'operator',
        params.userId,
      );
      if (params.userId === op.userId)
        throw new AppError('conflict', 'You cannot revoke your own operator role');
      await deps.db
        .update(platformOperators)
        .set({ revokedAt: new Date(), revokedBy: op.userId })
        .where(eq(platformOperators.userId, params.userId));
      await deps.db.delete(session).where(eq(session.userId, params.userId));
      forgetSessions();
      await logAudit(deps, op.userId, op.role, 'operator.revoke', 'operator', 'ok', {
        targetId: params.userId,
      });
      return { ok: true };
    },
  });
}
