-- Phase 2/3 Foundation: idempotency keys, optimistic concurrency versions, organization suspension state,
-- DB-backed platform operator RBAC, append-only platform audit log, versioned plans, support grants,
-- and durable job leasing metadata. All changes are additive and backwards-compatible.

-- 1. Organization lifecycle & suspension state + optimistic version.
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "state" text DEFAULT 'active' NOT NULL;
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "state_reason" text;
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "state_changed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint

-- 2. Optimistic version columns on core mutable financial & billing tables.
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "plan_version_id" uuid;
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint

-- 3. Idempotency keys for retryable financial & external mutations (tenant-scoped via RLS).
CREATE TABLE IF NOT EXISTS "idempotency_keys" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL,
  "key" text NOT NULL,
  "method" text NOT NULL,
  "path" text NOT NULL,
  "status" integer NOT NULL,
  "response_json" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  CONSTRAINT "idempotency_keys_unique" UNIQUE("org_id", "key", "method", "path")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idempotency_keys_expires_idx" ON "idempotency_keys" USING btree ("expires_at");
--> statement-breakpoint
ALTER TABLE "idempotency_keys" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "idempotency_keys" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation" ON "idempotency_keys";
--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "idempotency_keys"
  USING ("org_id" = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK ("org_id" = nullif(current_setting('app.org_id', true), '')::uuid);
--> statement-breakpoint

-- 4. Durable job leasing columns on existing jobs table.
ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "target" text;
--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "idempotency_key" text;
--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "attempts" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "lease_until" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "next_attempt_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "correlation_id" text;
--> statement-breakpoint

-- 5. Platform operator RBAC (separate from merchant roles; never readable/writable by app_user).
CREATE TABLE IF NOT EXISTS "platform_operators" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "role" text NOT NULL,
  "mfa_required" boolean DEFAULT true NOT NULL,
  "granted_by" text,
  "granted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "revoked_by" text,
  "revoked_at" timestamp with time zone,
  "reason" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
REVOKE ALL ON "platform_operators" FROM app_user;
--> statement-breakpoint

-- 6. Append-only platform audit log (immutable via trigger, never accessible to app_user).
CREATE TABLE IF NOT EXISTS "platform_audit_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "actor_id" text NOT NULL,
  "actor_role" text NOT NULL,
  "action" text NOT NULL,
  "target_type" text NOT NULL,
  "target_id" text,
  "org_id" uuid,
  "outcome" text NOT NULL,
  "reason" text,
  "correlation_id" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "platform_audit_org_idx" ON "platform_audit_log" USING btree ("org_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "platform_audit_actor_idx" ON "platform_audit_log" USING btree ("actor_id", "created_at");
--> statement-breakpoint
REVOKE ALL ON "platform_audit_log" FROM app_user;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION platform_audit_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'platform_audit_log is append-only';
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "platform_audit_no_mutate" ON "platform_audit_log";
--> statement-breakpoint
CREATE TRIGGER "platform_audit_no_mutate"
  BEFORE UPDATE OR DELETE ON "platform_audit_log"
  FOR EACH ROW EXECUTE FUNCTION platform_audit_immutable();
--> statement-breakpoint

-- 7. Versioned plan catalogue (immutable published versions; platform-owned).
CREATE TABLE IF NOT EXISTS "plans" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "state" text DEFAULT 'draft' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "plan_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "plan_id" text NOT NULL REFERENCES "plans"("id") ON DELETE cascade,
  "version" integer NOT NULL,
  "state" text DEFAULT 'draft' NOT NULL,
  "currency" text DEFAULT 'INR' NOT NULL,
  "interval" text NOT NULL,
  "price_minor" integer NOT NULL,
  "trial_days" integer DEFAULT 0 NOT NULL,
  "entitlements" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "usage_limits" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "provider_plan_id" text,
  "effective_at" timestamp with time zone,
  "published_at" timestamp with time zone,
  "archived_at" timestamp with time zone,
  "created_by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "plan_versions_plan_ver_unique" UNIQUE("plan_id", "version")
);
--> statement-breakpoint
REVOKE ALL ON "plans" FROM app_user;
--> statement-breakpoint
REVOKE ALL ON "plan_versions" FROM app_user;
--> statement-breakpoint

-- 8. Support cases & consented, time-limited support access grants (platform-owned).
CREATE TABLE IF NOT EXISTS "support_cases" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "category" text NOT NULL,
  "subject" text NOT NULL,
  "state" text DEFAULT 'open' NOT NULL,
  "assignee_id" text,
  "opened_by" text NOT NULL,
  "opened_at" timestamp with time zone DEFAULT now() NOT NULL,
  "closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "support_grants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "case_id" uuid NOT NULL REFERENCES "support_cases"("id") ON DELETE cascade,
  "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
  "operator_id" text NOT NULL,
  "scope" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "reason" text NOT NULL,
  "state" text DEFAULT 'requested' NOT NULL,
  "consented_by" text,
  "consented_at" timestamp with time zone,
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "support_cases_org_idx" ON "support_cases" USING btree ("org_id", "opened_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "support_grants_case_idx" ON "support_grants" USING btree ("case_id", "state");
--> statement-breakpoint
REVOKE ALL ON "support_cases" FROM app_user;
--> statement-breakpoint
REVOKE ALL ON "support_grants" FROM app_user;
