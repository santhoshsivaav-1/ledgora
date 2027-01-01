import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { base } from './common.ts';

/** The tenant. Sign-up and membership arrive in Phase 2; Phase 1 only needs the row to hang data on. */
export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  /** Better Auth's organization plugin reads these two; the app does not use them yet. */
  slug: text('slug').unique(),
  logo: text('logo'),
  metadata: text('metadata'),
  state: text('state').notNull().default('active'), // active | suspended | deletion_requested
  stateReason: text('state_reason'),
  stateChangedAt: timestamp('state_changed_at', { withTimezone: true }),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});

/** An uploaded object (logo, signature, stamp, saved PDF). The bytes live in S3/R2 or the local disk driver. */
export const files = pgTable(
  'files',
  {
    ...base(),
    kind: text('kind').notNull(), // logo | signature | stamp | invoice_pdf | attachment | export
    storageKey: text('storage_key').notNull(),
    fileName: text('file_name').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull().default(0),
    ownerType: text('owner_type'), // business | invoice | purchase | expense
    ownerId: uuid('owner_id'),
    sha256: text('sha256'),
    status: text('status').notNull().default('pending'), // pending (URL issued) | ready (bytes stored)
  },
  (t) => [
    unique('files_org_id_id').on(t.orgId, t.id),
    index('files_owner_idx').on(t.orgId, t.ownerType, t.ownerId),
  ],
);

/** Who changed what. Written by the API in the same transaction as the change. */
export const auditLog = pgTable(
  'audit_log',
  {
    ...base(),
    actorId: text('actor_id'),
    role: text('role'),
    ip: text('ip'),
    action: text('action').notNull(), // invoice.create, invoice.cancel, party.delete, ...
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id'),
    reason: text('reason'),
    outcome: text('outcome'),
    correlationId: text('correlation_id'),
    before: jsonb('before'),
    after: jsonb('after'),
  },
  (t) => [index('audit_entity_idx').on(t.orgId, t.entityType, t.entityId)],
);

/** Durable webhook event log (deduplication, ordering, retry, and reconciliation). Not granted to app_user. */
export const billingEvents = pgTable(
  'billing_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provider: text('provider').notNull(),
    eventId: text('event_id').notNull(),
    eventType: text('event_type').notNull(),
    orgId: uuid('org_id'),
    providerSubscriptionId: text('provider_subscription_id'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    eventCreatedAt: timestamp('event_created_at', { withTimezone: true }),
    verified: boolean('verified').notNull().default(false),
    processingState: text('processing_state').notNull().default('pending'), // pending | processed | ignored | failed
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    lastErrorCategory: text('last_error_category'),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    correlationId: text('correlation_id'),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (t) => [
    unique('billing_events_provider_event').on(t.provider, t.eventId),
    index('billing_events_state_idx').on(t.processingState, t.nextAttemptAt),
    index('billing_events_sub_idx').on(t.providerSubscriptionId, t.receivedAt),
  ],
);

/** Background work such as the legacy import and the full export (change 1.24). */
export const jobs = pgTable(
  'jobs',
  {
    ...base(),
    kind: text('kind').notNull(), // import.legacy | export.full
    status: text('status').notNull().default('queued'), // queued | running | done | failed | cancelled
    progress: integer('progress').notNull().default(0),
    target: text('target'),
    idempotencyKey: text('idempotency_key'),
    attempts: integer('attempts').notNull().default(0),
    leaseUntil: timestamp('lease_until', { withTimezone: true }),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    correlationId: text('correlation_id'),
    result: jsonb('result'),
    error: text('error'),
  },
  (t) => [index('jobs_org_idx').on(t.orgId, t.createdAt)],
);

/** Tenant-scoped idempotency cache for retryable POST/PUT/PATCH requests. */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id').notNull(),
    key: text('key').notNull(),
    method: text('method').notNull(),
    path: text('path').notNull(),
    status: integer('status').notNull(),
    responseJson: jsonb('response_json').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    unique('idempotency_keys_unique').on(t.orgId, t.key, t.method, t.path),
    index('idempotency_keys_expires_idx').on(t.expiresAt),
  ],
);

/** Platform operator RBAC (separate from merchant roles; never granted to app_user). */
export const platformOperators = pgTable('platform_operators', {
  userId: text('user_id').primaryKey(),
  role: text('role').notNull(), // platform_owner | support | billing_ops | auditor
  mfaRequired: boolean('mfa_required').notNull().default(true),
  grantedBy: text('granted_by'),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  revokedBy: text('revoked_by'),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  reason: text('reason').notNull().default(''),
});

/** Append-only platform audit log (immutable trigger; never granted to app_user). */
export const platformAuditLog = pgTable(
  'platform_audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: text('actor_id').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id'),
    orgId: uuid('org_id'),
    outcome: text('outcome').notNull(), // ok | denied | failed
    reason: text('reason'),
    correlationId: text('correlation_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('platform_audit_org_idx').on(t.orgId, t.createdAt),
    index('platform_audit_actor_idx').on(t.actorId, t.createdAt),
  ],
);

/** Versioned plan catalogue (platform-owned). */
export const plans = pgTable('plans', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  state: text('state').notNull().default('draft'), // draft | active | archived
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const planVersions = pgTable(
  'plan_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    planId: text('plan_id')
      .notNull()
      .references(() => plans.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    state: text('state').notNull().default('draft'), // draft | published | archived
    currency: text('currency').notNull().default('INR'),
    interval: text('interval').notNull(), // month | year
    priceMinor: integer('price_minor').notNull(),
    trialDays: integer('trial_days').notNull().default(0),
    entitlements: jsonb('entitlements').$type<Record<string, boolean>>().notNull().default({}),
    usageLimits: jsonb('usage_limits').$type<Record<string, number>>().notNull().default({}),
    providerPlanId: text('provider_plan_id'),
    effectiveAt: timestamp('effective_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('plan_versions_plan_ver_unique').on(t.planId, t.version)],
);

/** Support cases & consented, time-limited support access grants (platform-owned). */
export const supportCases = pgTable(
  'support_cases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    category: text('category').notNull(),
    subject: text('subject').notNull(),
    state: text('state').notNull().default('open'), // open | closed
    assigneeId: text('assignee_id'),
    openedBy: text('opened_by').notNull(),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => [index('support_cases_org_idx').on(t.orgId, t.openedAt)],
);

export const supportGrants = pgTable(
  'support_grants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    caseId: uuid('case_id')
      .notNull()
      .references(() => supportCases.id, { onDelete: 'cascade' }),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    operatorId: text('operator_id').notNull(),
    scope: jsonb('scope').$type<string[]>().notNull().default([]),
    reason: text('reason').notNull(),
    state: text('state').notNull().default('requested'), // requested | active | revoked | expired
    consentedBy: text('consented_by'),
    consentedAt: timestamp('consented_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('support_grants_case_idx').on(t.caseId, t.state)],
);

/**
 * P9-S6 online catalog: the public address of a business's catalogue. Looked up without a tenant (a visitor is not
 * signed in), so it is a platform table like organizations, not a tenant table; the API only writes the caller's own row.
 */
export const publicCatalogs = pgTable('public_catalogs', {
  slug: text('slug').primaryKey(),
  orgId: uuid('org_id').notNull().unique(),
  businessId: uuid('business_id').notNull(),
  enabled: boolean('enabled').notNull().default(false),
  title: text('title').notNull().default(''),
  /** The WhatsApp number enquiries go to, with country code. */
  whatsapp: text('whatsapp').notNull().default(''),
  showPrice: boolean('show_price').notNull().default(true),
  showStock: boolean('show_stock').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
