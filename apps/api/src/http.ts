import type { Context, Hono } from 'hono';
import type { z } from 'zod';
import { sql, and, isNull, lt, or, ilike, desc, eq, type SQL } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { withTenant, schema, type Database, type Tx } from '@ledgora/db';
import type { AppEnv } from './env.ts';
import { AppError, validationError } from './errors.ts';
import type { Storage } from './storage.ts';
import type { Providers } from './messaging/providers.ts';
import type { BillingProvider } from './billing/provider.ts';
import type { GspProvider } from './gsp/provider.ts';
import type { Auth } from './auth/auth.ts';
import {
  requireFeature,
  requireOrg,
  requirePermission,
  requireSession,
  type OrgContext,
} from './middleware/index.ts';
import type { Permission } from '@ledgora/contracts';
import { checkQuery, clampResult, hasRange } from './middleware/range.ts';

/** What every module gets: the pool, the settings and file storage. */
export interface Deps {
  db: Database;
  env: AppEnv;
  storage: Storage;
  auth: Auth;
  /** Message providers by channel (P9). Tests pass fakes; omitted = makeProviders(env). */
  providers?: Providers;
  /** SaaS billing provider. Tests pass a fake; omitted = Razorpay from env. */
  billing?: BillingProvider;
  /** GST service provider for IRN, e-way bill and GSTN. Tests pass the sandbox; omitted = from env. */
  gsp?: GspProvider;
}

export interface RouteSpec<
  P extends z.ZodType,
  Q extends z.ZodType,
  B extends z.ZodType,
  R extends z.ZodType,
> {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string; // Hono style: /v1/parties/:id
  tag: string;
  summary: string;
  params?: P;
  query?: Q;
  body?: B;
  response?: R;
  /** 201 for creates, 202 for background jobs. Default 200. */
  status?: 200 | 201 | 202;
  /**
   * Who may call. 'org' (default) runs the whole chain: session, organization, permission, feature, and the handler
   * gets a tenant transaction. 'session' needs only a signed-in user (account pages, accepting an invitation) and gets
   * an owner transaction for the auth tables. 'public' needs nothing (health).
   */
  access?: 'org' | 'session' | 'public';
  /** Overrides the permission the path would imply (null = any member). */
  permission?: Permission | null;
  /** Plan feature the route belongs to; checked by requireFeature once billing exists (change 4.4). */
  feature?: string;
  handler: (a: {
    tx: Tx;
    orgId: string;
    auth: OrgContext;
    params: z.infer<P>;
    query: z.infer<Q>;
    body: z.infer<B>;
    c: Context;
    deps: Deps;
  }) => Promise<unknown>;
}

export interface DocumentedRoute {
  method: string;
  path: string;
  tag: string;
  summary: string;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  response?: z.ZodType;
  status: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Registers routes on a Hono app and remembers them so /v1/openapi.json can describe them. */
export function createRegistrar(app: Hono, deps: Deps) {
  const documented: DocumentedRoute[] = [];

  function route<
    P extends z.ZodType = z.ZodType<undefined>,
    Q extends z.ZodType = z.ZodType<undefined>,
    B extends z.ZodType = z.ZodType<undefined>,
    R extends z.ZodType = z.ZodType<unknown>,
  >(spec: RouteSpec<P, Q, B, R>) {
    documented.push({
      method: spec.method,
      path: spec.path,
      tag: spec.tag,
      summary: spec.summary,
      params: spec.params,
      query: spec.query,
      body: spec.body,
      response: spec.response,
      status: spec.status ?? 200,
    });
    app[spec.method](spec.path, async (c) => {
      const params = spec.params
        ? spec.params.safeParse(c.req.param())
        : { success: true as const, data: undefined };
      if (!params.success) throw validationError(params.error);
      const query = spec.query
        ? spec.query.safeParse(c.req.query())
        : { success: true as const, data: undefined };
      if (!query.success) throw validationError(query.error);
      let body: unknown = undefined;
      if (spec.body) {
        const raw = await c.req.json().catch(() => {
          throw new AppError('bad_request', 'The request body must be JSON');
        });
        const parsed = spec.body.safeParse(raw);
        if (!parsed.success) throw validationError(parsed.error);
        body = parsed.data;
      }
      const run = async (tx: Tx, auth: OrgContext) =>
        spec.handler({
          tx,
          orgId: auth.orgId,
          auth,
          params: params.data as z.infer<P>,
          query: query.data as z.infer<Q>,
          body: body as z.infer<B>,
          c,
          deps,
        });
      let result: unknown;
      const access = spec.access ?? 'org';
      if (access === 'public') {
        result = await deps.db.transaction((tx) => run(tx, { orgId: '' } as unknown as OrgContext));
      } else {
        const session = await requireSession(c, deps.auth, deps.env);
        if (access === 'session') {
          result = await deps.db.transaction((tx) =>
            run(tx, { ...session, orgId: '' } as unknown as OrgContext),
          );
        } else {
          const ctx = await requireOrg(c, deps.db, session, deps.env.AUTH_CACHE_MS);
          // The real path, not the route pattern: a pattern like /v1/workspace/collections/:collection says nothing about which collection.
          await requirePermission(deps.db, ctx, spec.method, c.req.path, spec.permission);
          await requireFeature(deps.db, ctx, spec.method, c.req.path, {
            explicit: spec.feature,
            overwrite: c.req.query('overwrite'),
            inviteRole: (body as { role?: unknown } | undefined)?.role as string | undefined,
          });
          // P7-S6: a member limited to a date range sees only that range (queries outside it are refused, rows cut).
          const limited = spec.method === 'get' && hasRange(ctx);
          if (limited) checkQuery(ctx, query.data);
          // Enforce organization suspension on business writes (owners keep read/export/billing/privacy access).
          const isWrite = spec.method !== 'get';
          const isBillingOrAccount =
            c.req.path.startsWith('/v1/billing') ||
            c.req.path.startsWith('/v1/privacy') ||
            c.req.path.startsWith('/v1/sessions');
          if (isWrite && !isBillingOrAccount) {
            const [orgState] = await deps.db
              .select({ state: schema.organizations.state })
              .from(schema.organizations)
              .where(eq(schema.organizations.id, ctx.orgId))
              .limit(1);
            if (orgState?.state === 'suspended') {
              throw new AppError('forbidden', 'Access suspended. Contact support for help.');
            }
          }
          const rawIdemKey = isWrite ? c.req.header('idempotency-key')?.trim() : undefined;
          const idemKey =
            rawIdemKey && rawIdemKey.length <= 128 && /^[\w\-.:]+$/.test(rawIdemKey)
              ? rawIdemKey
              : undefined;
          const outStatus = spec.status ?? 200;
          result = await withTenant(
            deps.db,
            ctx.orgId,
            async (tx) => {
              if (idemKey) {
                const [existing] = await tx
                  .select({
                    status: schema.idempotencyKeys.status,
                    responseJson: schema.idempotencyKeys.responseJson,
                    expiresAt: schema.idempotencyKeys.expiresAt,
                  })
                  .from(schema.idempotencyKeys)
                  .where(
                    and(
                      eq(schema.idempotencyKeys.orgId, ctx.orgId),
                      eq(schema.idempotencyKeys.key, idemKey),
                      eq(schema.idempotencyKeys.method, spec.method),
                      eq(schema.idempotencyKeys.path, c.req.path),
                    ),
                  )
                  .limit(1);
                if (existing && existing.expiresAt.getTime() > Date.now()) {
                  return {
                    __idempotentHit: true,
                    status: existing.status,
                    body: existing.responseJson,
                  };
                }
              }
              const res = await run(tx, ctx);
              if (idemKey && !(res instanceof Response)) {
                const bodyJson = (res ?? { ok: true }) as Record<string, unknown>;
                await tx
                  .insert(schema.idempotencyKeys)
                  .values({
                    orgId: ctx.orgId,
                    key: idemKey,
                    method: spec.method,
                    path: c.req.path,
                    status: outStatus,
                    responseJson: bodyJson,
                    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
                  })
                  .onConflictDoNothing();
              }
              return res;
            },
            {
              businessIds: ctx.businessIds,
              actorId: ctx.user.id,
              ip: ctx.ip,
            },
          );
          if (
            result &&
            typeof result === 'object' &&
            '__idempotentHit' in (result as Record<string, unknown>)
          ) {
            const hit = result as { status: number; body: unknown };
            return c.json(hit.body as object, hit.status as 200);
          }
          if (limited && !(result instanceof Response)) result = clampResult(ctx, result);
        }
      }
      if (result instanceof Response) return result;
      return c.json((result ?? { ok: true }) as object, (spec.status ?? 200) as 200);
    });
  }

  return { route, documented };
}
export type Registrar = ReturnType<typeof createRegistrar>;

// ---- cursor pagination (change 1.26) -------------------------------------------------------------------------------

/** Microsecond-exact text form of created_at: a JS Date would round it and a cursor could skip or repeat rows. */
export const tsText = (col: PgColumn) =>
  sql<string>`to_char(${col} at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

const encode = (t: string, id: string) =>
  Buffer.from(JSON.stringify([t, id])).toString('base64url');
function decode(cursor: string): [string, string] {
  try {
    const [t, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    if (
      typeof t === 'string' &&
      typeof id === 'string' &&
      UUID.test(id) &&
      !Number.isNaN(Date.parse(t))
    )
      return [t, id];
  } catch {
    /* fall through */
  }
  throw new AppError('bad_request', 'cursor is not valid');
}

type Paged = PgTable & { id: PgColumn; orgId: PgColumn; createdAt: PgColumn; deletedAt: PgColumn };

/** Newest first, `limit` rows, stable under inserts: keyset on (created_at, id). */
export async function listPage<T extends Paged>(
  tx: Tx,
  table: T,
  opts: { limit: number; cursor?: string; q?: string; searchColumns?: PgColumn[]; where?: SQL },
) {
  const conds: (SQL | undefined)[] = [isNull(table.deletedAt), opts.where];
  if (opts.q && opts.searchColumns?.length) {
    const like = `%${opts.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    conds.push(or(...opts.searchColumns.map((col) => ilike(col, like))));
  }
  if (opts.cursor) {
    const [t, id] = decode(opts.cursor);
    conds.push(
      or(
        lt(table.createdAt, sql`${t}::timestamptz`),
        and(eq(table.createdAt, sql`${t}::timestamptz`), lt(table.id, id as never)),
      ),
    );
  }
  const rows = (await tx
    .select({ row: table, ts: tsText(table.createdAt) })
    .from(table as PgTable)
    .where(and(...conds))
    .orderBy(desc(table.createdAt), desc(table.id))
    .limit(opts.limit + 1)) as unknown as { row: T['$inferSelect']; ts: string }[];
  const more = rows.length > opts.limit;
  const slice = more ? rows.slice(0, opts.limit) : rows;
  const last = slice.at(-1);
  return {
    data: slice.map((r) => r.row),
    nextCursor: more && last ? encode(last.ts, (last.row as { id: string }).id) : null,
  };
}

export const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);
export const stamps = (r: { createdAt: Date; updatedAt: Date }) => ({
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});
