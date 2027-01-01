-- Phase 1 Trust Foundation: tenant isolation, append-only audit log, durable billing events,
-- and safe subscription/POS uniqueness constraints. All changes are additive and safe on existing data.

-- 1. public_catalogs is looked up outside tenant context by the API owner connection (modules/catalog.ts).
--    Revoke default RW privileges from app_user so tenant-scoped queries cannot read/modify other orgs' catalogs.
REVOKE ALL ON "public_catalogs" FROM app_user;
--> statement-breakpoint

-- 2. Force RLS on edit_log so reads are always tenant-isolated; allow INSERT for the SECURITY DEFINER trigger owner
--    (app_user remains revoked from INSERT/UPDATE/DELETE/TRUNCATE in 0030_edit_log.sql).
ALTER TABLE "edit_log" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "edit_log_insert" ON "edit_log";
--> statement-breakpoint
CREATE POLICY "edit_log_insert" ON "edit_log" FOR INSERT WITH CHECK ("org_id" IS NOT NULL);
--> statement-breakpoint

-- 3. Make audit_log append-only for app_user and add structured audit columns (nullable/defaulted).
REVOKE UPDATE, DELETE, TRUNCATE ON "audit_log" FROM app_user;
--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN IF NOT EXISTS "role" text;
--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN IF NOT EXISTS "reason" text;
--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN IF NOT EXISTS "outcome" text;
--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN IF NOT EXISTS "correlation_id" text;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION audit_log_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "audit_log_no_mutate" ON "audit_log";
--> statement-breakpoint
CREATE TRIGGER "audit_log_no_mutate"
  BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();
--> statement-breakpoint

-- 4. Durable billing webhook event log for deduplication, ordering, retry, and reconciliation.
--    Accessed only by the webhook handler / platform owner connection (never app_user).
CREATE TABLE IF NOT EXISTS "billing_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider" text NOT NULL,
  "event_id" text NOT NULL,
  "event_type" text NOT NULL,
  "org_id" uuid,
  "provider_subscription_id" text,
  "received_at" timestamp with time zone DEFAULT now() NOT NULL,
  "event_created_at" timestamp with time zone,
  "verified" boolean DEFAULT false NOT NULL,
  "processing_state" text DEFAULT 'pending' NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "next_attempt_at" timestamp with time zone,
  "last_error_category" text,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "correlation_id" text,
  "processed_at" timestamp with time zone,
  CONSTRAINT "billing_events_provider_event" UNIQUE("provider", "event_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_events_state_idx" ON "billing_events" USING btree ("processing_state", "next_attempt_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_events_sub_idx" ON "billing_events" USING btree ("provider_subscription_id", "received_at");
--> statement-breakpoint
REVOKE ALL ON "billing_events" FROM app_user;
--> statement-breakpoint

-- 5. Keep active provider_subscription_id untouched while a replacement checkout is unpaid,
--    and record the latest processed provider event timestamp to block out-of-order regressions.
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "pending_provider_subscription_id" text;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "last_event_at" timestamp with time zone;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "subscriptions_provider_sub_unique"
  ON "subscriptions" ("provider_subscription_id")
  WHERE "provider_subscription_id" IS NOT NULL;
--> statement-breakpoint

-- 6. Prevent concurrent duplicate POS bills sharing the same clientKey within an organization.
CREATE UNIQUE INDEX IF NOT EXISTS "invoices_pos_client_key_unique"
  ON "invoices" ("org_id", ("data"->'pos'->>'clientKey'))
  WHERE "deleted_at" IS NULL AND ("data"->'pos'->>'clientKey') IS NOT NULL;
--> statement-breakpoint

-- 7. Store SHA-256 checksum on files (nullable for legacy rows).
ALTER TABLE "files" ADD COLUMN IF NOT EXISTS "sha256" text;
