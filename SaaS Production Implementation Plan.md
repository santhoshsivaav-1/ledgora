# SaaS Production Implementation Plan

Free-GST-Billing-Software | AI handoff | Draft 29 December 2026 | Baseline reviewed at `6c67d94`
Inventory guide: Appendices A–G add static source indexes for schema declarations and field lines, navigation, buttons, API method/path lines and UI labels, plus a Vyapar comparison. They improve coverage but are not an exhaustive rendered or live inventory: spreads, derived controls, multiline text, migrations and authorization require further review. No tests or builds were run in this investigation.

This is an implementation specification and phased backlog, not proof of production readiness. Current behavior must be verified against the active checkout and tests before changing it. Items marked PROPOSED are target behavior, not claims about existing functionality.

## 1. Outcome, scope and execution rules

Build a multi-tenant GST billing SaaS for merchants and a separate platform-operator console for the provider. The provider needs to see customers and manage subscription plans; merchant users manage only their own business. Target 100,000 registered users is a planning goal, not measured capacity. Do not equate it to 100,000 concurrent users. The companion `Vyapar Comparison and Production Readiness.md` records the limitations and comparison.
AI implementer: first inspect the current checkout, migrations, contracts, routes, tests and navigation; record HEAD and existing behavior. Do not replace working modules or duplicate data models from this proposal. For each numbered item: map current files, write failing tests, make the smallest change, run relevant tests, document migration and rollback, and report evidence and remaining questions. Work on one vertical slice at a time. Never use real customer data for tests; never deploy, send messages, change live billing or create persistent access without appropriate authorization.
Status vocabulary: OBSERVED = static code or UI was seen; VERIFIED = demonstrated by named passing test or accepted manual result; PROPOSED = target to implement; OPEN = product or compliance decision needed. A filename or code path is not a VERIFIED capability. Completion requires the release gates in section 12, not just code generation.

## 2. Baseline and gaps to verify

- OBSERVED: `apps/web/src/features/admin/AdminPage.jsx` and `apps/api/src/modules/platform.ts` implement a read-only platform overview with organization/owner, plan and status, filters and CSV. The page says to use the payment provider to change a plan. It is not a full management console. Server code checks configured platform-admin emails and confirmed email; review and test authorization and deployment configuration, not just page hiding.
- OBSERVED: `apps/api/src/modules/billing.ts` contains billing and Razorpay webhook logic; `packages/db/src/schema` contains platform, business and transaction schema; `packages/db/src/tenant.ts` sets transaction-scoped tenant context. `apps/web/src/app/navigation.ts` lists merchant navigation including planned entries. `apps/api/src/server.ts` starts background schedulers. These are code observations, not tested or production-proven.
- OBSERVED: `invoices.ts` has cursor pagination for invoice lists. Tests exist for sales, tenant isolation and paging; no tests, deploy, portal submission or load test were run in this review. `docs/FEATURE_GAPS_2026-11.md` identifies unverified return uploads; `README.md` has legacy offline/install claims inconsistent with its SaaS migration note. Revalidate everything at current HEAD.
- OPEN before implementation: target market and languages; concurrency and workload; plans, prices, trial and grace rules; billing provider and contracts; supported GST returns and filing integrations; tenant data retention/deletion; support access consent; RPO/RTO and SLOs. Do not invent financial terms, tax rules or live customer policies. Use configuration/test fixtures, not hard-coded commercial decisions.

## 3. Phase order and dependencies

- P0 Baseline: inventory every route, schema, UI, permission and test; clean build and isolated CI; reconcile drift. Record a capability matrix with current evidence and test result. Exit: reproducible baseline and agreed decisions.
- P1 Trust foundation: identity, organization isolation, business roles, financial invariants, audit, backups and migration safety. Exit: negative authorization and recovery tests pass.
- P2 Merchant core: onboarding, parties, items, sales, purchase, payments, stock and ledger. Exit: end-to-end reconciliation and failure tests pass on representative fixtures.
- P3 SaaS control plane: platform operators, tenant and plan administration, subscription lifecycle, provider integration and support workflow. Depends on P1; exit: guarded actions, audit and webhook/failure tests pass.
- P4 Compliance and polish: reports, print, GST, import/export, utility and accessibility. Exit: independent domain review and per-feature acceptance; unverified filing remains labelled worksheet.
- P5 Operations and scale: observability, durable jobs, replica safety, performance, disaster recovery and controlled pilot. Exit: measured SLOs, drills and capacity report before expanding to 100,000 registered users.
  These phases may overlap in discovery, but no pilot with real financial data until P1 and relevant P2/P3 gates pass. Growth integrations and advanced parity are later, demand-driven work.

## 4. Global contracts for every screen and action (PROPOSED)

All tables: server-authorized data only; stable sort with a unique tie-breaker and bounded cursor pagination; search and filters applied server-side; loading, empty, error and retry states; displayed timezone and currency; accessible names, keyboard focus and responsive layout. Exports follow the same authorization and filters, run as bounded jobs, and expire securely. Do not expose secrets or raw card data.
All mutations: validate client and server; compute prices, tax and permissions on server; CSRF protection where needed; use idempotency keys for retryable financial or external operations; optimistic version/conflict handling. Display pending state, disable duplicate submission, return actionable errors and audit actor, target, timestamp, reason and result. Never show success until the committed operation succeeds. Mutations with external effects use a durable outbox and reconciliation.
Common exact UI copy: primary button `Save`; secondary `Cancel`; list `Search`, `Filter`, `Clear filters`, `Export`; pending `Saving...`; success `Saved successfully`; empty `No records found`; failure `Could not save. Please try again.`; conflict `This record changed. Reload and review your changes.` Destructive actions use a distinct confirmation naming the target and effect; never silently delete financial history.

## 5. Platform console: menu, table, button and text specification (P3, PROPOSED)

Platform access is separate from merchant roles. Roles: `platform_owner` manages operators and policies; `support` sees minimal account metadata and consented support cases; `billing_ops` manages plans and subscription exceptions; `auditor` reads audit records. Default deny; server checks every endpoint. Require MFA and step-up authentication for privileged changes; revoke sessions on role removal. No unrestricted access to merchant invoice content. Time-limited, consented support access must show scope and expiry and be audited. Have security review this model before production.
Navigation labels: `Overview`, `Customers`, `Users`, `Plans`, `Subscriptions`, `Billing events`, `Support`, `Jobs`, `Audit log`, `Platform settings`. Hide unavailable actions in UI but always enforce on server. All menu and button names below are target copy, not current implementation claims.

### 5.1 Overview

Cards: `Customers`, `Active subscriptions`, `Trials`, `Past due`, `Revenue` (define period, currency and source). Click a card to open the corresponding filtered list. Table `Recent events`: Time, Customer, Event, Result, Actor; button `View event`. Filters: period and status. Empty copy: `No events in this period.` Acceptance: counts reconcile with source data, role-scoped aggregates, no duplicate charge counted, and all links preserve filters.

### 5.2 Customers

Table: Customer/organization name, ID, owner email, business count, plan, subscription status, created date, last activity, actions. Search name/ID/email; filters status, plan and created date; columns do not reveal merchant invoice details. `View` opens tabs `Profile`, `Businesses`, `Users`, `Subscription`, `Activity`, `Support access`. Profile shows display name, ID, created and state. `Export` uses audited, permission-scoped asynchronous export.
Buttons: `Suspend access` opens a dialog with customer name, required reason, effect and `Suspend` / `Cancel`; `Restore access` requires reason and confirmation. Suspension blocks new business operations according to agreed policy but does not delete data or invoices. `Request deletion` starts a separately reviewed retention workflow; no direct hard delete. Show `Access suspended` and a support contact to affected users. Audit every attempt, including denied requests. Tests: another tenant cannot see the record; retries do not duplicate changes; suspension and restoration are consistent across sessions and replicas.

### 5.3 Users

Table: name, masked email, organization, role, verification state, account state, last sign-in and actions. Search and filter role/state. `View` shows memberships, invitations and sessions with least-privilege visibility. `Revoke sessions` requires reason and confirmation, invalidates active sessions; `Disable user` / `Enable user` require reason and audit. Do not allow an operator to reset a password or impersonate silently. Prevent removing the last authorized owner without an approved recovery procedure. Tests: revoked sessions fail, cross-tenant IDs are rejected and privileged operators cannot elevate themselves.

### 5.4 Plans

Table: plan name, internal ID, version, state, currency, interval, price, trial policy, subscriber count, effective date and actions. `Create plan` opens fields `Name`, `Description`, `Currency`, `Billing interval`, `Price`, `Trial days`, `Feature entitlements`, `Usage limits`, `Effective date`; validate nonnegative amounts and unique version. `Save draft` never changes subscribers. `Publish` shows an exact price/interval/entitlements summary and requires authorization; `Archive` prevents new purchases but preserves existing contracts. `View versions` and `Compare` show immutable historical prices and entitlements. Commercial defaults are OPEN until owner decides.
Plan edits create a version; do not silently alter an already purchased contract. Payment-provider mapping must be explicit and reconciled before publication. Tests: published versions immutable, entitlement evaluation uses the agreed version, archive does not cancel subscribers, unauthorized writes fail and a retry does not publish twice.

### 5.5 Subscriptions and billing events

Subscriptions table: customer, plan/version, status, interval, trial end, current period end, provider reference (masked), last payment state and actions. Filters: trial, active, past due, cancelled, plan and period. Detail tabs: `Timeline`, `Invoices`, `Entitlements`, `Provider status`. Buttons: `Change plan`, `Cancel subscription`, `Retry reconciliation`; every change displays effective date, price and consequences from provider, requires reason and authorized confirmation. Do not charge directly from this screen without an approved payment flow. If provider availability fails, show `Change pending` or `Could not complete the change`; never assert success early.
State transitions and grace period are OPEN business decisions. Specify and test trial -> active -> past due -> cancelled/expired, upgrades/downgrades and scheduled vs immediate cancellation with provider-specific rules. Provider webhooks: verify signatures, deduplicate event IDs, process out of order safely, use durable retry and a dead-letter queue, reconcile with provider, preserve an immutable event trail, and log no secret payloads. A payment, invoice and entitlement change must not be duplicated on replay. Tests: fake provider, duplicate/out-of-order events, timeout, crash, partial write and reconciliation.
Billing events table: time, customer, provider event ID, type, processing state, attempts, last error category; buttons `View details`, `Retry`, `Reconcile`. Restrict raw payloads, redact personal data; retries are idempotent and individually audited. Alert on stuck or repeatedly failing events.

### 5.6 Support, jobs, audit and settings

Support table: case ID, customer, issue category, state, assignee, opened, consent expiry. Buttons `Open case`, `Request access`, `End access`, `Close case`. A grant is scoped, time-limited and explicitly consented; list the exact actions exposed and record every use. No blanket impersonation. Support data retention and access are OPEN policy decisions.
Jobs table: job ID/type, tenant, state, attempts, next retry, duration, created, correlation ID. `View`, `Retry` and `Cancel` obey role and idempotency rules; show `Retry queued` only after durable enqueue. Audit log table: time, actor, role, action, target, result, reason, correlation ID; filter by actor/target/date; append-only, tamper-evident retention managed by policy. Settings: operator roles, MFA, provider configuration references, limits and retention policy. Never display secrets; changes require step-up, audit and a verified safe rollout.
P3 acceptance: normal users cannot call platform endpoints; support cannot edit plans; billing operator cannot grant platform-owner role; disabled/expired sessions fail; no sensitive full export without permission; every state change has a traceable audit record; actions recover safely after retries and replica restarts. Independent security review is a gate, not a unit test substitute.

## 6. Data and API contracts (P1-P3, PROPOSED)

These are logical entities, NOT instructions to create duplicate physical tables. Map them to `packages/db/src/schema`, migrations and contracts first. Prefer additive, backwards-compatible migrations with backfill, validation, then constraint enforcement; rehearse on a production-sized synthetic copy. All tenant-owned records carry an organization key; business-scoped records also carry a business key. Every reference must resolve within the same permitted scope.

- Organization: ID, display name, lifecycle state, created/updated, version; unique ID. Business: ID, org ID, legal/display name, GSTIN where applicable, address, timezone, currency, financial year, state. Membership: user ID + org/business scope + role/state; unique active membership per scope. Invitations: token hash, intended scope/role, expiry, accepted/revoked; never store a plaintext token. Sessions: user, expiry, revocation/version and device metadata under retention policy.
- Platform operator role/grant: actor, role, scope, granted/revoked by and dates; no self-elevation. Plan: stable ID; plan version: immutable price/currency/interval, trial policy, entitlements, effective dates and provider mapping. Subscription: org, plan version, provider ID, status, period, trial/grace timestamps, cancellation intent and version. Enforce one effective subscription per agreed scope and retain history.
- Billing event: provider + unique event ID, type, received time, verified state, processing state and correlation; unique deduplication key. Subscription invoice/payment: provider reference, org, amount/currency, tax snapshot, status and dates; unique provider transaction reference. Do not store card credentials. Outbox/job: ID, type, target, idempotency key, state, attempts, lease/next attempt, timestamps; unique effect key where required.
- Audit event: immutable actor, role, organization/target, action, timestamp, reason, outcome, correlation and appropriately redacted before/after summary. Support grant: customer, approved scope, actor, consent record, start/expiry/revocation. Enforce expiry server-side. File: scoped owner, storage key, content type, size, checksum, lifecycle, authorization; never trust a client-supplied path.
- Party and item masters: scoped ID, names, tax/units/pricing/stock fields, active state and version; enforce tenant-scoped uniqueness where business rules demand. Invoice header/lines, purchase header/lines, payments/allocations, stock movements, ledger entries and tax snapshots: retain source IDs, currency, document date, version and immutable posted amounts. Use fixed decimal representation, atomic posting and reversible entries, not floating-point money or deletion of posted history.
  API implementation should reuse existing Hono/Zod patterns. Define request/response schemas and permission per endpoint: list/detail/create/update/transition; explicit pagination, stable error codes (`UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `CONFLICT`, `NOT_FOUND`, `DEPENDENCY_UNAVAILABLE`). Do not leak whether another tenant's ID exists. Map platform permissions on server independently of UI. Version contracts when semantics change; provide migration and compatibility tests. Webhook endpoint accepts only verified provider events and is not a normal tenant session route.
  P1 acceptance: scoped foreign keys and RLS prevent cross-organization linking, including jobs and file URLs; pooled connections do not retain prior context; direct API requests enforce permissions; duplicate idempotency keys return the same result; invalid/concurrent writes do not create partial ledger, stock or subscription state.

## 7. Merchant workspace: menu-by-menu target (P2-P4, PROPOSED)

Map these targets against `apps/web/src/app/navigation.ts` and each feature before coding. Some navigation entries are flagged planned; labels below are design targets, not evidence of current behavior. Every screen inherits section 4. Merchant owner/admin/staff permissions are scoped to organization and business; accountant access is explicit and revocable.

### 7.1 Sign-in, onboarding, business and team

`Sign in`: fields `Email`, `Password`; buttons `Sign in`, `Forgot password`; generic failure `Email or password is incorrect.` Do not disclose account existence. `Sign up`: name, email, password, consent as required; verify email before privileged access. `Create business`: legal name, display name, GSTIN if applicable, address, state, financial year and currency; `Save and continue`, `Back`. Validate GSTIN and state using current rules; never infer legal identity from format alone. `Switch business` changes scoped context and clears cached tenant data.
`Team`: table Name, Email, Role, Business access, Status, Last active, Actions. `Invite user` requires email, approved role/scope and expiry; `Resend invitation`, `Revoke invitation`, `Change role`, `Remove access` are server-authorized and audited. Cannot remove the last owner without approved recovery. Tests: expired/replayed invitation denied, business switch does not leak data, role revocation takes effect and concurrent invites do not duplicate membership.

### 7.2 Home and Parties

`Home`: cards Receivable, Payable, Sales and Cash with explicit date/business filters; each links to the underlying filtered report. Show `No transactions yet` without fake totals. Reconcile cards to source transactions and respect permissions.
`Parties > All Parties`: table Name, Phone, GSTIN, Receivable, Payable, Status, Actions; filters group/status and search. `Add Party` fields Name, Phone, Email, GSTIN, billing/shipping address, opening balance/date and group; `Save`, `Cancel`. `View` tabs Details, Transactions, Statement; actions `Edit`, `Deactivate`, `Export statement`. Deactivation preserves history and blocks new use under agreed rules. Validate duplicate identifiers and scope; test opening balance and statement reconciliation. `Party Groups` and `Import Parties`: preview rows, validation errors, duplicate policy and `Confirm import`; no write before confirmation.

### 7.3 Items, units, categories and godowns

`Items > All Items`: table Name, Code, HSN/SAC, Unit, Sale price, Tax, Available stock, Status, Actions. `Add Item` tabs `Details`, `Pricing`, `Stock`: product/service, name, code, HSN/SAC, unit/category; sale/purchase price, tax basis/rate and discount; opening quantity/value/date, minimum stock and location. Buttons `Save`, `Cancel`, `Edit`, `Deactivate`. Validate precision, nonnegative constraints where applicable and service/stock rules. Avoid changing historical invoices when a master is edited.
`Categories` and `Units`: table Name, Code, Status, Actions; `Add`, `Edit`, `Deactivate`. `Godowns`: table Name, Location, Status; `Add godown`, `Transfer stock`, `View movements`. Transfer form: source, destination, item, quantity, date, reason; `Review transfer`, `Confirm transfer`. Source and destination must differ; post paired movements atomically with no duplicate on retry. Test concurrent transfers, insufficient stock and business isolation. Batch/serial/expiry support requires separate domain acceptance before claiming it.

### 7.4 Sales, POS and payment-in

`Sale > Overview`, `Sale Invoices`, `Estimate/Quotation`, `Proforma`, `Sale Order`, `Delivery Challan`, `Sale Return/Credit Note`, `POS`, `Payment In`, `Recurring`: document list table Date, Number, Party, Type, Status, Total, Paid, Balance, Actions; date/status/party filters and search. Buttons `Create`, `View`, `Edit draft`, `Print`, `Export`; posted document changes use approved correction/cancellation paths, not silent overwrite.
`Create sale`: party, date, number series, place of supply, line items (item, quantity, unit, rate, discount, tax), charges, round-off, payment terms and notes. Display subtotal, tax breakup, total, received and balance; calculate on server and show snapshot. Buttons `Add item`, `Remove line`, `Save draft`, `Review`, `Post invoice`, `Cancel`. Review shows exact amounts before posting; post atomically updates stock, allocations and ledger. `Print` uses a stored snapshot. `Share` must preview recipient and content and only send when authorized.
`Convert` on eligible estimate/order/challan shows source, remaining quantities and destination; prevent over-conversion and duplicate conversion. `Return` selects original lines and remaining quantities, restock/refund treatment and reason; post reversal with traceability. `Cancel invoice` names invoice and financial/stock implications and requires reason; closed-period rules apply. POS uses the same server invariants and permissions, including duplicate-submit protection and printer failure recovery.
`Payment In`: table Date, Receipt no., Party, Method, Amount, Allocated, Unallocated, Status. `Record payment` fields party/date/method/amount/reference and allocations; `Save`, `Cancel`. Validate total allocation <= payment and invoice outstanding under locking/version control; excess follows agreed advance policy. Receipt edits/cancellations preserve audit and recalculate affected balances atomically. Tests: partial, overpayment, simultaneous payments, duplicate requests, return/refund, rollback and reconciliation.

### 7.5 Purchases, expenses and payment-out

`Purchase & Expense > Purchase Bills`, `Purchase Order`, `Purchase Return/Debit Note`, `Expenses`, `Other Income`, `Payment Out`: lists use Date, Number, Counterparty, Status, Amount, Paid, Balance, Actions. Create/edit/review/post/print follow sale contracts with supplier, due date, input tax, line items and attachment. `Convert order` limits remaining quantities; `Return` references original purchase and prevents over-return. Purchase posting updates stock, payable and ledger atomically. Expense form: category, date, amount, tax, payment method, description, attachment; `Save`, `Cancel`. Payment-out allocations follow the same invariants as payment-in. Test supplier isolation, attachment authorization, partial payments and failure rollback.

### 7.6 Cash, bank, cheques and loans

`Cash & Bank > Bank Accounts`, `Cash in Hand`, `Transfers`, `Cheques`, `Loan Accounts`, `Reconcile`: account table Name, Type, Opening balance, Current balance, Status, Actions. `Add account`, `Adjust cash`, `Transfer`, `View statement` require amount, date, description and appropriate source/destination. Cheque table Number, Party, Bank, Due date, Amount, State; transitions require allowed state and reason. Reconciliation table Statement date, Reference, Amount, Matched transaction, State; `Match`, `Unmatch`, `Finish` must never silently change accounting entries. Loan schedule shows principal, interest, due date and payment; verify calculations with fixtures. Totals must reconcile to ledger.

### 7.7 Accounting and reports

`Accounting > Ledger Setup`, `Chart of Accounts`, `Ledger`, `Trial Balance`, `Journal`: chart table Code, Name, Type, Active, Actions; ledger table Date, Source, Debit, Credit, Balance; journal table Date, Number, Memo, Debits, Credits, Status. `Create journal`, `Review`, `Post`, `Reverse` require balanced debit/credit, valid fiscal period and reason for reversal. Never delete posted entries. `Close financial year` shows affected period, prerequisites and consequences; prevent posting into a closed period unless a separately authorized audited override exists.
`Reports`: transaction, party, stock, tax, cash/bank and profit reports. Each has business/date and relevant dimension filters, table columns appropriate to the report, totals and `Export` / `Print`; clicking a row drills to an authorized source. State the data-as-of time and rounding basis. Compare totals to ledger and source transactions. Large reports run asynchronously with progress, expiry and safe retry; never return another tenant's data.

### 7.8 Taxes, filing and print

`Taxes > GST Returns`, `TDS/TCS`, `Income Tax`, `Return Register`: table Period, Form, Status, Prepared at, Validation result, Actions. Buttons `Prepare`, `Validate`, `Download`, `View history`; only show `Submit` after an approved, tested integration and explicit confirmation. Show `Worksheet — not filed` until a verified receipt is recorded. Tax rules, HSN, place of supply, reverse charge, rounding, amendments and portal format must follow current authoritative rules and CA review. Keep tax snapshots/versioning and reconciliation against invoices; test portal/sandbox acceptance per supported format.
`Print`: select regular/thermal layout, paper, header/logo, tax summary, totals, footer and language. Buttons `Preview`, `Print`, `Download PDF`, `Save settings`; preview must match posted snapshot. Test long names, pagination, fonts, rounding and representative printers. Print failure must not repost the financial document.

### 7.9 Settings, backup, utilities and growth

`Settings`: tabs Business, Transaction, Tax, Print, Party, Item, Users/Roles, Billing, Data. Each setting shows current value, scope and effective date; `Save` / `Cancel`. Permission-check both read and write. Version settings that affect future calculations and preserve old snapshots. `Billing`: current plan/status, period and invoices; `Change plan`, `Cancel subscription` show exact terms and provider outcome, with user confirmation and state reconciliation.
`Backup & Restore`: table Date, Scope, Status, Size, Created by; `Create backup`, `Download`, `Restore`. Restore must be owner-only, show scope and consequences, create a safety snapshot and require explicit confirmation; isolate and test before use. Application backup does not replace infrastructure PITR. `Utilities`: Import Items/Parties, Bulk Update, Barcode Generator, Verify Data, Export to Tally, Close Financial Year, Trash and Setup. Import/bulk flows show sample, mapping, validation and preview; `Confirm` applies atomically or reports per-row outcomes. No irreversible purge without explicit authorized workflow and retention policy.
`Grow Your Business`: Payment Reminders and Online Catalog where supported. Table Recipient/Campaign, State, Scheduled, Delivery result, Actions; `Preview`, `Send`, `Schedule`, `Cancel`. Require recipient scope and consent as applicable; preview exact content, record delivery and handle retries without duplicate sends. External integrations and online store are later phases until provider, consent and reliability are verified.
P2/P4 acceptance: each menu has role-scoped direct-link tests, all buttons have keyboard/disabled/loading/error states, no data loss on validation failures, and a scenario matrix covers create/edit/cancel/return/conversion/print with expected tax, stock, cash and ledger outcomes.

## 8. Implementation work packages and dependencies

- `F1 Identity`: map auth endpoints and session storage; add missing verified-email, reset, invitation, role and revocation tests; audit privileged changes. Deliverable: permission matrix and negative tests. Depends on baseline.
- `F2 Isolation`: map every tenant-scoped table and route, including attachments, reports, jobs and exports; verify RLS and deployment role; add cross-scope foreign-key checks and pooled-connection tests. Deliverable: table-by-table ownership matrix and tests, not just middleware coverage. Depends on F1.
- `F3 Financial core`: map source document -> payment allocation -> stock -> ledger -> reports for sale, purchase, return and cancellation. Define decimal rounding and idempotency; test failures at each boundary and concurrent writes. Deliverable: invariant fixtures and reconciliation report. Depends on F2.
- `F4 Platform console`: implement section 5 in slices: read-only lists; operator roles/audit; user and customer lifecycle; plans; subscription/provider operations; support grants. Add API/schema/UI/tests together. Depends on F1/F2 and billing contract decisions.
- `F5 Compliance`: version tax rules, fixtures and return formats; obtain CA and portal/sandbox review. Never label a worksheet as a filing. Depends on F3 and approved scope.
- `F6 Operations`: durable jobs/outbox, alerting, backups, deployment and recovery; rework schedulers for safe multi-replica execution. Depends on F2/F3/F4.
- `F7 Pilot/scale`: synthetic workload and failure tests, controlled pilot, SLO monitoring and cost review. Depends on F1-F6 gates for features exposed to customers.

## 9. Background jobs, integrations and recovery

Inventory report, backup, trial-mail and messaging schedulers started by `apps/api/src/server.ts`. For each, document ownership, frequency, input, dedupe key, side effect, retry, timeout and alert. The report scheduler uses a row lock and period check but delivers mail before updating the period; test crash and partial failure. Move long external I/O outside DB locks with a durable state machine/outbox where appropriate. Test two replicas, kill/restart around each state transition and confirm one logical effect per key.
Define provider adapters with sandbox fixtures, timeout, retry/backoff, circuit breaker, reconciliation and explicit degraded state. Keep secrets in a managed store and rotate them; do not log sensitive data. Scheduled messages require agreed consent and delivery policy. Database and object storage need separate encrypted, independent backups, PITR where supported, retention and regular isolated restore drills. Record measured RPO/RTO and verify invoices, ledger and attachments after restore.
Deployment: one migration owner per release, backwards-compatible schema changes, health/readiness checks, graceful shutdown, feature flags, rolling deploy and documented rollback/forward recovery. No live credentials or payment operations in CI. Test backup restore, replica loss, DB failover, expired provider credentials and queue exhaustion; record recovery steps and owners.

## 10. Capacity and observability (P5)

Agree whether 100,000 means registered, active or concurrent, plus tenant sizes, peak mix, retention, region and SLO. Illustrative only: 100,000 registered, 10% active concurrently and one request per active user per 30 seconds yields about 333 requests/second; a 3x burst is about 1,000. This is not a measured result. Model a 100,000-concurrent requirement separately.
Instrument request/endpoint counts, p50/p95/p99, error rate, DB query plans and lock/connection pressure, queue age/retries, storage, backup age and financial reconciliation. Trace by correlation ID without secrets or sensitive payloads. Alert on SLO burn, stuck jobs, webhook failures and backup age. Define dashboards, on-call and runbooks.
Load test on production-like multi-replica infrastructure with synthetic tenants, large/small skew, years of data, reads, writes, reports, exports, webhooks and jobs. Run ramp, burst, soak, one-node loss, DB failover and recovery; record configuration, data size, latency distribution, saturation, errors, cost and invariant checks. Establish and agree explicit p95/p99, errors, availability, RPO/RTO and headroom before claiming readiness. A single 50,000-row query test cannot establish user capacity.

## 11. Test matrix and evidence

For every work package record test ID, fixture, steps, expected result, command/environment, actual result and owner. Required suites: unit tax and decimal golden fixtures; API authorization matrix including cross-tenant negatives; DB constraints/RLS under actual application role; financial integration rollback/concurrency/idempotency; browser flows and keyboard/accessibility; provider webhook replay/order/failure; migration compatibility and restore; load/soak/failover; print snapshots; CA/portal acceptance for each claimed return.
Minimum release scenarios: (1) two organizations cannot read/change/reference each other's entities/files/reports; (2) sale, partial payment, return and cancellation reconcile invoice, stock and balanced ledger; (3) duplicate webhook and duplicate post create one logical effect; (4) revoke membership/session immediately closes access; (5) failed provider or job restart does not falsely mark success; (6) restore recovers an isolated business and attachments within agreed RPO/RTO; (7) a sustained peak workload meets agreed SLO and invariant checks.
Review current CI workflows and actual results; add missing tests to CI, use isolated synthetic data and fail builds on regressions. Preserve explicit `not run`, `failed`, `blocked` and `passed` statuses with dates and links. Test names or generated code alone are not passing evidence.

## 12. Release gates and handoff

Gate A: P0 inventory and decisions complete; clean build, migration rehearsal and CI reports attached. Gate B: tenant isolation, auth, financial invariants, backups/restore and privileged admin actions pass independent review and tests. Gate C: tax/compliance claims signed off by a qualified reviewer and relevant portal/sandbox acceptance proven. Gate D: sandbox provider reconciliation and safe retry pass; monitoring, incident ownership and rollback exist. Gate E: small opt-in pilot meets agreed SLOs with daily reconciliation and no unexplained loss, duplicate posting or cross-tenant leakage. Gate F: capacity and failure drills meet the actual agreed 100,000-user workload with documented headroom and cost.
If a gate fails, do not mark it done or deploy broadly. Log the defect, owner, severity, reproduction, fix and retest evidence. Production readiness is a decision based on evidence and operational ownership, not a promise from this document or an AI.
Handoff template for each AI change: `Work package / current HEAD / observed files / proposed behavior / open decisions / schema and API diff / UI labels and states / migration and rollback / tests run and results / risks / next step`. Preserve this file as the target spec; update status only with linked evidence. Re-inventory any menu, field or physical table not covered here before implementing it; this plan is not a verified exhaustive catalog of the existing app.

## 13. Detailed platform workflows and acceptance cases

### 13.1 Operator access

`Platform sign in`: an existing authenticated account requests platform access. Server checks active operator role and verified identity; the UI alone never grants access. If MFA or step-up is required, show `Verify your identity` and a time-limited challenge. Exact denial copy: `You do not have access to this page.` Log outcome without revealing another user's details. Do not create a new operator from an email string alone. Existing allowlist behavior must be migrated deliberately with a rollback path and explicit owner approval.
Acceptance PA-01: ordinary merchant calls every platform read/write endpoint -> 403/consistent not-found, no rows or effects. PA-02: revoked operator's old session and cached UI cannot mutate. PA-03: support operator's direct request to publish a plan fails, even if UI control is hidden. PA-04: MFA/step-up expired -> sensitive action rejected. PA-05: two concurrent operator changes produce one committed version or an explicit conflict and audit both outcomes.

### 13.2 Customer suspension

From `Customers > View > Profile`, select `Suspend access`. Dialog title `Suspend access?`; body `Users in this customer account will not be able to perform restricted actions. Data will be retained.` Fields `Reason` (required, bounded, not secret) and read-only target name/ID. Buttons `Suspend access`, `Cancel`. On commit, server changes account state, invalidates or rechecks sessions, writes audit and returns committed state. Success `Access suspended.` If policy only blocks writes, copy must say so. Restore uses `Restore access?`, a required reason and the same audited flow. Policy for grace periods, outstanding payments, downloads and support is OPEN.
Acceptance CU-01: cancel dialog -> no write; CU-02: missing reason -> validation error and no change; CU-03: double submit -> one state transition/audit result; CU-04: stale version -> conflict with no lost update; CU-05: after suspend, test all session/API paths across replicas; CU-06: restore does not change plan or financial records.

### 13.3 Plan publication and subscription change

`Create plan` validates Name (required; bounded), Description (bounded), Currency (approved ISO code), Billing interval (approved enum), Price (decimal >= 0, currency precision), Trial days (nonnegative integer), Entitlements (known feature keys and limits), Effective date (valid zone-aware date). `Save draft` persists no provider effect. `Publish` opens a read-only summary of version, amount, interval, features, effective date and provider mapping; buttons `Publish plan`, `Cancel`. If mapping or provider operation fails, remain draft/pending and show `Plan was not published. Check the provider status.` Never mutate existing contract terms silently.
Subscription `Change plan` displays current and proposed version, price, proration/effective date and any pending charge as returned by the provider. OPEN: proration, tax, refunds and billing cadence. `Confirm change` is enabled only when terms are resolved and authorized; pending state is reconciled from a verified provider event. Cancellation summary shows end date and access effect; `Confirm cancellation` initiates provider request and status stays pending until verified. A provider timeout must not trigger blind retry without an idempotency key.
Acceptance PL-01: draft has no effect on subscriber; PL-02: publish twice creates one version/provider mapping; PL-03: existing subscription keeps its contracted version; PL-04: plan change after provider timeout reconciles exactly once; PL-05: webhook replay/out-of-order events do not regress current status or create duplicate invoice; PL-06: archived plan cannot be selected for new subscription, while existing entitlements follow policy.

### 13.4 Export and support access

`Export` must display scope, filters, included fields and expiry; permission-check before job creation and again before download. Exact copy: `Export prepared. Download is available until [time].` Redact or omit fields not needed for the operator role. `Request access` in a support case displays customer, scope, reason, duration and allowed actions. No access until consent is recorded; revoke automatically on expiry or `End access`. Acceptance EX-01: a different operator cannot use a download link unless authorized; EX-02: expired download fails; SU-01: support access without consent fails; SU-02: expiry removes access; SU-03: every view/mutation through the grant is attributed to the operator and case.

## 14. Core acceptance details and implementation tickets

`CORE-01 Business setup` (P1): map `businesses`, settings and onboarding contracts. Required: legal name, state, financial year, currency; conditional: GSTIN based on tax registration. On invalid input keep all draft values and focus the first error; show `Enter a valid [field].` On save, create business and scoped defaults once in a transaction. Tests: duplicate submission, tenant isolation, invalid GSTIN/state, timezone and restore.
`CORE-02 Party` (P2): required name; optional contact and address with bounded lengths; GSTIN validation when supplied; opening balance is a decimal plus direction and date. `Save` rejects cross-business references. `Deactivate` keeps historic documents. Tests: concurrent duplicate creation, search pagination stability, same name in separate tenants and statement totals.
`CORE-03 Item` (P2): required name, product/service and unit; optional code/HSN/category; decimal price, tax rate, quantity precision and inventory policy validated on server. Opening stock creates a dated movement rather than an unexplained current balance. Tests: price edits do not alter history, product vs service stock behavior, negative-stock policy and tenant-scoped references.
`CORE-04 Sale post` (P2): map invoice, line, tax, allocation, stock and ledger schema before changes. Require party or explicit walk-in policy, document date, at least one valid line, quantity > 0, valid rate/tax and approved number series. Review copy `Post this invoice?` displays totals and stock effect; buttons `Post invoice`, `Back`. On successful transaction return document ID/version; on failure `Invoice was not posted. Review the errors and try again.` Preserve draft. Tests: mid-transaction failure, concurrent numbering, duplicate submission, tax golden fixtures and cross-tenant item/party IDs.
`CORE-05 Payment` (P2): require scoped party, amount > 0, date and valid method; allocate to eligible outstanding invoices. Lock/recheck outstanding balance, record one receipt and allocation set atomically; excess follows approved advance rules. Tests: simultaneous allocations, over-allocation, reversal, idempotent retry and reconciliation.
`CORE-06 Return/cancel` (P2): require source document, allowed state, reason and valid remaining quantities. Preview refund/credit and stock effect; `Confirm return` or `Confirm cancellation` only after review. Failure text `No changes were made.` only when rollback is actually confirmed; otherwise show pending/reconciliation status. Tests: over-return, already cancelled, closed period, partial refund and crash/rollback.
`CORE-07 Reports` (P4): define each report's source query, time boundary, signs, rounding and drill-down permission before implementation. Reconcile sum and rows to journals and documents; test a booked transaction, reversal and fiscal boundary. Long export must be resumable/expiring and re-authorized.
`CORE-08 Filing` (P4): for each form write field mapping, statutory source and example fixture; compare totals to posted source. `Validate` reports row/field errors without transmitting data. `Download worksheet` is never called `File return`. Enable submission only with approved integration and verified receipt semantics. CA review and current portal acceptance required for each version.
`CORE-09 Backup/restore` (P1/P5): enumerate database, files and settings in scope; encrypt, retain off-site, verify checksums and restore to an isolated environment. UI lists backup scope/time/status; `Restore` requires owner, explicit target and a safety snapshot. Test wrong scope, failed restore and recovery to measured RPO/RTO.
For every ticket: create a mapping record with current file paths, actual schema/table and columns, route(s), UI menu/field/button text, existing tests, target behavior, migration, permission, failure cases, test evidence and status. Do not mark an uncovered table/button complete simply because it inherits the common contract. Expand this inventory from the current checkout before each implementation slice.

## 15. Concrete baseline anchors for the AI implementer

The following were read statically at `6c67d94`; recheck current code and migrations. They are not runtime verification or an exhaustive schema catalog.

- `packages/db/src/schema/auth.ts`: `subscriptions` includes status, plan/trial/period/provider-related fields and replacement reference. `subscriptionInvoices` includes organization, number, provider payment ID, tax amounts and buyer/seller snapshots, with unique provider-payment and invoice-number indexes in the definition. Reuse and migrate deliberately; test provider replay, ordering, amount precision and historical snapshots. Do not assume indexes alone make the whole process exactly-once.
- `packages/db/src/schema/platform.ts`: `auditLog` includes actor, action, entity, before/after; `jobs` includes kind, state, progress, result and error; `publicCatalogs` stores a public catalog pointer and display options. These definitions do not prove tamper resistance, full job leasing/retry or safe public access. Assess those requirements before adding new tables.
- `apps/api/src/modules/billing.ts`: the current billing read path returns effective plan, limits/features, usage and provider configuration status; a trial route exists and the webhook handles provider subscription events. Verify exact routes, ownership checks and behavior against the current source and sandbox; do not change commercial terms or provider setup implicitly.
- `apps/web/src/features/admin/AdminPage.jsx`: current read-only overview obtains `/v1/platform/overview`, supports filters/search and CSV, and tells the operator to use the provider to change an account's plan. The proposed management buttons in sections 5 and 13 are not demonstrated by this screen.
- Navigation and schema anchors: `apps/web/src/app/navigation.ts`, `packages/db/src/schema/*.ts`, `apps/api/src/modules/*.ts`, `packages/contracts/src`, and `.github/workflows/ci.yml`. Build an evidence-backed mapping for every actual menu, button, route and table before implementing. The target UI copy above is proposed, not a verbatim inventory of the existing app.

## Appendix A. Existing schema declarations (static source inventory)

The following are matching exported `pgTable` declarations in `packages/db/src/schema` at the reviewed HEAD. They are source symbols and locations, not verified live database tables, field/constraint or RLS coverage. SQL-only migrations, differently declared tables and runtime state are not covered by this extraction. Consult each source file and migrations before changing it.

```text
packages/db/src/schema/messaging.ts:23:export const messageTemplates = pgTable(
packages/db/src/schema/messaging.ts:48:export const messages = pgTable(
packages/db/src/schema/messaging.ts:84:export const documentLinks = pgTable(
packages/db/src/schema/messaging.ts:99:export const serviceReminders = pgTable(
packages/db/src/schema/messaging.ts:129:export const staffConsents = pgTable(
packages/db/src/schema/messaging.ts:146:export const staffVisits = pgTable(
packages/db/src/schema/items.ts:14:export const units = pgTable(
packages/db/src/schema/items.ts:24:export const items = pgTable(
packages/db/src/schema/items.ts:47:export const stockMovements = pgTable(
packages/db/src/schema/utilities.ts:22:export const backups = pgTable(
packages/db/src/schema/utilities.ts:46:export const backupSettings = pgTable(
packages/db/src/schema/utilities.ts:65:export const fyCloses = pgTable(
packages/db/src/schema/utilities.ts:95:export const backupDrive = pgTable(
packages/db/src/schema/cashbank.ts:23:export const transfers = pgTable(
packages/db/src/schema/cashbank.ts:58:export const cashEntries = pgTable(
packages/db/src/schema/cashbank.ts:91:export const cheques = pgTable(
packages/db/src/schema/cashbank.ts:132:export const loans = pgTable(
packages/db/src/schema/cashbank.ts:175:export const loanSchedule = pgTable(
packages/db/src/schema/cashbank.ts:195:export const loanPayments = pgTable(
packages/db/src/schema/cashbank.ts:234:export const loanInterestCredits = pgTable(
packages/db/src/schema/cashbank.ts:260:export const bankRecon = pgTable(
packages/db/src/schema/workspace.ts:12:export const documents = pgTable(
packages/db/src/schema/workspace.ts:59:export const workspaceKv = pgTable(
packages/db/src/schema/reports.ts:21:export const reportPrefs = pgTable(
packages/db/src/schema/reports.ts:37:export const reportSchedules = pgTable(
packages/db/src/schema/reports.ts:64:export const ewayBills = pgTable(
packages/db/src/schema/assets.ts:22:export const fixedAssets = pgTable(
packages/db/src/schema/assets.ts:50:export const assetBlockOpenings = pgTable(
packages/db/src/schema/business.ts:14:export const businesses = pgTable(
packages/db/src/schema/business.ts:40:export const businessSettings = pgTable(
packages/db/src/schema/business.ts:58:export const paymentAccounts = pgTable(
packages/db/src/schema/business.ts:96:export const settingValues = pgTable(
packages/db/src/schema/business.ts:117:export const rolePermissions = pgTable(
packages/db/src/schema/godowns.ts:24:export const godowns = pgTable(
packages/db/src/schema/godowns.ts:41:export const stockTransfers = pgTable(
packages/db/src/schema/godowns.ts:62:export const stockTransferLines = pgTable(
packages/db/src/schema/godowns.ts:83:export const bomComponents = pgTable(
packages/db/src/schema/godowns.ts:106:export const manufactureRuns = pgTable(
packages/db/src/schema/platform.ts:15:export const organizations = pgTable('organizations', {
packages/db/src/schema/platform.ts:28:export const files = pgTable(
packages/db/src/schema/platform.ts:48:export const auditLog = pgTable(
packages/db/src/schema/platform.ts:64:export const jobs = pgTable(
packages/db/src/schema/platform.ts:81:export const publicCatalogs = pgTable('public_catalogs', {
packages/db/src/schema/editLog.ts:7:export const editLog = pgTable(
packages/db/src/schema/ledger.ts:17:export const accounts = pgTable(
packages/db/src/schema/ledger.ts:50:export const ledgerEntries = pgTable(
packages/db/src/schema/ledger.ts:85:export const financialYears = pgTable(
packages/db/src/schema/ledger.ts:111:export const tdsEntries = pgTable(
packages/db/src/schema/purchases.ts:19:export const purchaseOrders = pgTable(
packages/db/src/schema/purchases.ts:50:export const purchaseOrderLines = pgTable(
packages/db/src/schema/purchases.ts:75:export const purchases = pgTable(
packages/db/src/schema/purchases.ts:135:export const purchaseLines = pgTable(
packages/db/src/schema/purchases.ts:169:export const expenseCategories = pgTable(
packages/db/src/schema/purchases.ts:190:export const expenseItems = pgTable(
packages/db/src/schema/purchases.ts:209:export const expenses = pgTable(
packages/db/src/schema/filing.ts:22:export const filingPacks = pgTable(
packages/db/src/schema/filing.ts:79:export const filingEvents = pgTable(
packages/db/src/schema/sales.ts:19:export const numberSeries = pgTable(
packages/db/src/schema/sales.ts:36:export const invoices = pgTable(
packages/db/src/schema/sales.ts:82:export const invoiceLines = pgTable(
packages/db/src/schema/incomeTax.ts:21:export const taxpayerProfiles = pgTable(
packages/db/src/schema/incomeTax.ts:63:export const itrDrafts = pgTable(
packages/db/src/schema/incomeTax.ts:85:export const taxChallans = pgTable(
packages/db/src/schema/incomeTax.ts:111:export const aisImports = pgTable(
packages/db/src/schema/recurring.ts:16:export const recurringSchedules = pgTable(
packages/db/src/schema/recurring.ts:47:export const termsTemplates = pgTable('terms_templates', {
packages/db/src/schema/staff.ts:5:export const staff = pgTable(
packages/db/src/schema/payments.ts:10:export const payments = pgTable(
packages/db/src/schema/payments.ts:65:export const paymentAllocations = pgTable(
packages/db/src/schema/auth.ts:23:export const user = pgTable('user', {
packages/db/src/schema/auth.ts:36:export const session = pgTable(
packages/db/src/schema/auth.ts:54:export const account = pgTable(
packages/db/src/schema/auth.ts:76:export const verification = pgTable('verification', {
packages/db/src/schema/auth.ts:85:export const twoFactor = pgTable(
packages/db/src/schema/auth.ts:101:export const member = pgTable(
packages/db/src/schema/auth.ts:124:export const invitation = pgTable(
packages/db/src/schema/auth.ts:149:export const userDevices = pgTable(
packages/db/src/schema/auth.ts:165:export const memberBusinesses = pgTable(
packages/db/src/schema/auth.ts:184:export const subscriptions = pgTable('subscriptions', {
packages/db/src/schema/auth.ts:203:export const subscriptionInvoices = pgTable(
packages/db/src/schema/pos.ts:15:export const loyaltyPoints = pgTable(
packages/db/src/schema/parties.ts:21:export const partyGroups = pgTable(
packages/db/src/schema/parties.ts:39:export const parties = pgTable(
```

## Appendix B. Existing navigation label declarations

The following static `label:` matches are from `apps/web/src/app/navigation.ts`. They are source evidence, not proof a menu is visible to every role or that its actions work. Computed labels, imported collections and other UI text can be missed; review route guards and feature pages alongside these entries.

```text
47:  label: string;
84:  { id: 'home', label: 'Home', icon: Home, view: 'dashboard' },
87:    label: 'Parties',
92:      { id: 'parties-all', label: 'All Parties', view: 'clients' },
93:      { id: 'party-groups', label: 'Party Groups', path: '/parties/groups', planned: 'P1' },
94:      { id: 'parties-import', label: 'Import Parties', path: '/utilities/import-parties', planned: 'P1' },
99:    label: 'Items',
104:      { id: 'items-all', label: 'All Items', view: 'inventory' },
105:      { id: 'godowns', label: 'Godowns', path: '/godowns', match: '/godowns' },
106:      { id: 'item-categories', label: 'Categories', path: '/products/categories', planned: 'P1' },
107:      { id: 'item-units', label: 'Units', path: '/products/units', planned: 'P1' },
112:    label: 'Sale',
117:      { id: 'sale-overview', label: 'Overview', view: 'sales', icon: Workflow },
118:      ...SALES_PAGES.map((p: { id: string; label: string }) => ({
120:        label: p.id === 'sales-credit' ? 'Sale Return / Credit Note' : p.label,
125:      { id: 'pos', label: 'POS', view: 'pos', icon: ScanBarcode, module: 'invoicing', perm: 'invoice:write' },
126:      { id: 'payment-in', label: 'Payment In', view: 'receipts', icon: Receipt, module: 'receipts', perm: 'payment:read' },
127:      { id: 'recurring', label: 'Recurring', view: 'recurring', icon: RefreshCw, module: 'recurring', perm: 'recurring:read' },
132:    label: 'Purchase & Expense',
135:      { id: 'purchase-bills', label: 'Purchase Bills', view: 'purchases', module: 'purchases', perm: 'purchase:read' },
136:      { id: 'payment-out', label: 'Payment Out', view: 'payment-out', module: 'purchases', perm: 'payment:read' },
137:      { id: 'purchase-orders', label: 'Purchase Order', view: 'purchase-orders', module: 'purchases', perm: 'purchase:read' },
138:      { id: 'purchase-returns', label: 'Purchase Return / Debit Note', view: 'purchase-returns', module: 'purchases', perm: 'purchase:read' },
139:      { id: 'expenses', label: 'Expenses', view: 'expenses', module: 'expenses', perm: 'expense:read' },
140:      { id: 'other-income', label: 'Other Income', view: 'other-income', module: 'expenses', perm: 'expense:read' },
145:    label: 'Grow Your Business',
148:      { id: 'reminders', label: 'Payment Reminders', view: 'reminders', perm: 'message:read' },
149:      { id: 'catalog', label: 'Online Catalog', view: 'catalog', perm: 'business:read' },
153:        label: 'Salesman',
163:    label: 'Cash & Bank',
167:      { id: 'bank-accounts', label: 'Bank Accounts', path: '/cash-bank/accounts', perm: 'cashbank:read' },
168:      { id: 'cash-in-hand', label: 'Cash in Hand', path: '/cash-bank/cash', perm: 'cashbank:read' },
169:      { id: 'transfers', label: 'Transfers', path: '/cash-bank/transfers', perm: 'cashbank:read' },
170:      { id: 'cheques', label: 'Cheques', path: '/cash-bank/cheques', perm: 'cashbank:read' },
171:      { id: 'loans', label: 'Loan Accounts', path: '/cash-bank/loans', perm: 'cashbank:read' },
172:      { id: 'reconcile', label: 'Reconcile', path: '/cash-bank/reconcile', perm: 'cashbank:read' },
176:  { id: 'reports', label: 'Reports', icon: BarChart3, view: 'reports', module: 'reports', perm: 'report:read', match: '/reports' },
180:    label: 'Accounting',
184:      { id: 'ledger-setup', label: 'Ledger Setup', path: '/accounting/setup', perm: 'ledger:read' },
185:      { id: 'chart-of-accounts', label: 'Chart of Accounts', path: '/accounting/accounts', perm: 'ledger:read' },
186:      { id: 'account-ledger', label: 'Ledger', path: '/accounting/ledger', perm: 'ledger:read' },
187:      { id: 'trial-balance', label: 'Trial Balance', path: '/accounting/trial-balance', perm: 'ledger:read' },
188:      { id: 'journal', label: 'Journal', path: '/accounting/journal', perm: 'ledger:read' },
193:    label: 'Taxes',
196:      { id: 'gst-returns', label: 'GST Returns', view: 'filing', icon: BookOpen, module: 'gstReturns', perm: 'report:read' },
197:      { id: 'tds-tcs', label: 'TDS / TCS', path: '/gst-returns/tds', module: 'gstReturns', perm: 'report:read' },
198:      { id: 'tds-deducted', label: 'TDS Deducted', view: 'tdsdeducted', icon: ClipboardList, perm: 'payment:read' },
199:      { id: 'income-tax', label: 'Income Tax', view: 'incometax', module: 'incomeTax', perm: 'report:read' },
200:      { id: 'itr4', label: 'ITR-4 Filing', view: 'itr4', icon: Calculator, perm: 'filing:prepare' },
201:      { id: 'itr3', label: 'ITR-3 Filing', view: 'itr3', icon: Calculator, perm: 'filing:prepare' },
202:      { id: 'assets', label: 'Fixed Assets', view: 'assets', icon: Calculator, perm: 'filing:prepare' },
203:      { id: 'return-register', label: 'Return Register', view: 'returns', icon: ClipboardList, perm: 'filing:read' },
204:      { id: 'practice', label: 'CA Dashboard', view: 'practice', icon: Briefcase, when: 'ca' },
209:    label: 'Backup & Sync',
212:      { id: 'backup', label: 'Backup & Restore', view: 'settings-data', perm: 'data:export' },
213:      { id: 'auto-backup', label: 'Auto Backup', view: 'backup', perm: 'data:export' },
218:    label: 'Utilities',
221:      { id: 'import-items', label: 'Import Items', path: '/utilities/import-items', planned: 'P1' },
222:      { id: 'bulk-update', label: 'Bulk Update', path: '/utilities/bulk-update', planned: 'P7' },
223:      { id: 'barcode', label: 'Barcode Generator', view: 'barcode', module: 'inventory', perm: 'item:read' },
224:      { id: 'verify', label: 'Verify My Data', view: 'verify', perm: 'verify:run' },
225:      { id: 'edit-log', label: 'Edit Log', view: 'edit-log', perm: 'audit:read' },
226:      { id: 'tally', label: 'Export to Tally', view: 'tally', perm: 'data:export' },
227:      { id: 'close-fy', label: 'Close Financial Year', view: 'close-fy', perm: 'accounting:manage' },
228:      { id: 'setup', label: 'Setup My Business', view: 'setup', perm: 'business:read' },
229:      { id: 'trash', label: 'Trash', view: 'trash', perm: 'trash:manage' },
230:      { id: 'all-documents', label: 'All Documents', view: 'invoices', module: 'invoicing', perm: 'invoice:read' },
231:      { id: 'user-guide', label: 'User Guide', href: DOCS_URL, icon: HelpCircle },
234:  { id: 'settings', label: 'Settings', icon: Settings, view: 'settings-general', match: '/settings' },
235:  { id: 'plans', label: 'Plans & Pricing', icon: Award, path: '/plans', planned: 'P8' },
268:    if (children.length === 1) out.push({ ...children[0], id: entry.id, label: entry.label, icon: entry.icon });
311:  return { group: hit.group?.label ?? null, label: hit.leaf.label };
337:    { id: 'sales', icon: Workflow, label: 'Overview', module: 'invoicing' },
338:    ...SALES_PAGES.map((p: { id: string; label: string }) => ({
341:      label: p.label,
344:    { id: 'receipts', icon: Receipt, label: 'Receipts', module: 'receipts' },
345:    { id: 'recurring', icon: RefreshCw, label: 'Recurring', module: 'recurring' },
348:    { id: 'dashboard', icon: Home, label: 'Dashboard', module: 'dashboard' },
349:    { id: 'sales-menu', icon: FileText, label: 'Sales', module: 'dashboard', children: salesChildren },
350:    { id: 'clients', icon: Users, label: 'Clients', module: 'clients' },
351:    { id: 'inventory', icon: Package, label: 'Products', module: 'inventory' },
353:    { id: 'godowns', icon: Warehouse, label: 'Godowns', module: 'inventory' },
354:    { id: 'expenses', icon: Wallet, label: 'Expenses', module: 'expenses' },
355:    { id: 'purchases', icon: ShoppingCart, label: 'Purchases', module: 'purchases' },
356:    { id: 'reports', icon: BarChart3, label: 'Reports', module: 'reports' },
357:    { id: 'filing', icon: BookOpen, label: 'GST Returns', module: 'gstReturns' },
358:    { id: 'incometax', icon: Calculator, label: 'Income Tax', module: 'incomeTax' },
360:    { id: 'itr4', icon: Calculator, label: 'ITR-4 Filing', module: 'gstReturns' },
361:    { id: 'returns', icon: ClipboardList, label: 'Return Register', module: 'gstReturns' },
362:    ...(isCa ? [{ id: 'practice', icon: Briefcase, label: 'CA Dashboard', module: 'dashboard' }] : []),
365:    { id: 'guide', icon: HelpCircle, label: 'User Guide', module: 'dashboard', onClick: openDocs }, // gated by dashboard so it's always available
```

## Appendix C. Static schema field-line inventory

Source evidence from `packages/db/src/schema`: exported `pgTable` declarations and lines beginning with an identifier and colon, with paths and line numbers. Entries between a declaration and the next declaration in the same file are candidates for that table; relation options such as `columns` are not data fields. This is a textual index, not a parser: it omits spreads such as `...base()`, multiline continuations, indexes/constraints on other lines, SQL-only migrations and runtime schema. A field's presence is not a claim that it is used safely or deployed. Cross-check the original file, shared helpers and migrations before changes.

```text
packages/db/src/schema/messaging.ts:23:export const messageTemplates = pgTable(
packages/db/src/schema/messaging.ts:27:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/messaging.ts:28:    event: text('event').notNull(),
packages/db/src/schema/messaging.ts:29:    channel: text('channel').notNull(),
packages/db/src/schema/messaging.ts:30:    language: text('language').notNull().default('en'),
packages/db/src/schema/messaging.ts:31:    subject: text('subject').notNull().default(''),
packages/db/src/schema/messaging.ts:32:    body: text('body').notNull(),
packages/db/src/schema/messaging.ts:33:    active: boolean('active').notNull().default(true),
packages/db/src/schema/messaging.ts:38:      columns: [t.orgId, t.businessId],
packages/db/src/schema/messaging.ts:39:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/messaging.ts:48:export const messages = pgTable(
packages/db/src/schema/messaging.ts:52:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/messaging.ts:53:    channel: text('channel').notNull(),
packages/db/src/schema/messaging.ts:54:    toAddress: text('to_address').notNull(),
packages/db/src/schema/messaging.ts:55:    partyId: uuid('party_id'),
packages/db/src/schema/messaging.ts:56:    event: text('event').notNull(),
packages/db/src/schema/messaging.ts:57:    refType: text('ref_type').notNull(),
packages/db/src/schema/messaging.ts:58:    refId: uuid('ref_id').notNull(),
packages/db/src/schema/messaging.ts:59:    subject: text('subject').notNull().default(''),
packages/db/src/schema/messaging.ts:60:    body: text('body').notNull(),
packages/db/src/schema/messaging.ts:62:    status: text('status').notNull().default('queued'),
packages/db/src/schema/messaging.ts:63:    error: text('error'),
packages/db/src/schema/messaging.ts:64:    attempts: integer('attempts').notNull().default(0),
packages/db/src/schema/messaging.ts:65:    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/messaging.ts:66:    sentAt: timestamp('sent_at', { withTimezone: true }),
packages/db/src/schema/messaging.ts:67:    idempotencyKey: text('idempotency_key').notNull(),
packages/db/src/schema/messaging.ts:68:    providerId: text('provider_id'),
packages/db/src/schema/messaging.ts:70:    meta: jsonb('meta').notNull().default({}),
packages/db/src/schema/messaging.ts:77:      columns: [t.orgId, t.businessId],
packages/db/src/schema/messaging.ts:78:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/messaging.ts:84:export const documentLinks = pgTable(
packages/db/src/schema/messaging.ts:88:    token: text('token').notNull().unique(),
packages/db/src/schema/messaging.ts:89:    refType: text('ref_type').notNull(),
packages/db/src/schema/messaging.ts:90:    refId: uuid('ref_id').notNull(),
packages/db/src/schema/messaging.ts:91:    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
packages/db/src/schema/messaging.ts:92:    revokedAt: timestamp('revoked_at', { withTimezone: true }),
packages/db/src/schema/messaging.ts:93:    views: integer('views').notNull().default(0),
packages/db/src/schema/messaging.ts:99:export const serviceReminders = pgTable(
packages/db/src/schema/messaging.ts:103:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/messaging.ts:104:    name: text('name').notNull(),
packages/db/src/schema/messaging.ts:105:    itemId: uuid('item_id'),
packages/db/src/schema/messaging.ts:106:    partyId: uuid('party_id'),
packages/db/src/schema/messaging.ts:108:    intervalUnit: text('interval_unit').notNull(),
packages/db/src/schema/messaging.ts:109:    intervalEvery: integer('interval_every').notNull(),
packages/db/src/schema/messaging.ts:110:    remindBeforeDays: integer('remind_before_days').notNull().default(7),
packages/db/src/schema/messaging.ts:111:    channel: text('channel').notNull().default('whatsapp'),
packages/db/src/schema/messaging.ts:112:    nextDue: text('next_due').notNull(),
packages/db/src/schema/messaging.ts:114:    lastSentFor: text('last_sent_for'),
packages/db/src/schema/messaging.ts:115:    lastDoneAt: text('last_done_at'),
packages/db/src/schema/messaging.ts:116:    active: boolean('active').notNull().default(true),
packages/db/src/schema/messaging.ts:121:      columns: [t.orgId, t.businessId],
packages/db/src/schema/messaging.ts:122:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/messaging.ts:129:export const staffConsents = pgTable(
packages/db/src/schema/messaging.ts:133:    staffId: uuid('staff_id').notNull(),
packages/db/src/schema/messaging.ts:135:    textVersion: text('text_version').notNull(),
packages/db/src/schema/messaging.ts:136:    consentedAt: timestamp('consented_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/messaging.ts:137:    revokedAt: timestamp('revoked_at', { withTimezone: true }),
packages/db/src/schema/messaging.ts:146:export const staffVisits = pgTable(
packages/db/src/schema/messaging.ts:150:    staffId: uuid('staff_id').notNull(),
packages/db/src/schema/messaging.ts:151:    partyId: uuid('party_id'),
packages/db/src/schema/messaging.ts:152:    lat: doublePrecision('lat').notNull(),
packages/db/src/schema/messaging.ts:153:    lng: doublePrecision('lng').notNull(),
packages/db/src/schema/messaging.ts:154:    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/messaging.ts:155:    note: text('note').notNull().default(''),
packages/db/src/schema/items.ts:14:export const units = pgTable(
packages/db/src/schema/items.ts:18:    code: text('code').notNull(), // PCS, KGS, ...
packages/db/src/schema/items.ts:19:    name: text('name').notNull(),
packages/db/src/schema/items.ts:24:export const items = pgTable(
packages/db/src/schema/items.ts:28:    name: text('name').notNull(),
packages/db/src/schema/items.ts:29:    sku: text('sku'),
packages/db/src/schema/items.ts:30:    hsn: text('hsn').notNull().default(''),
packages/db/src/schema/items.ts:31:    unit: text('unit').notNull().default('PCS'),
packages/db/src/schema/items.ts:32:    salePrice: money('sale_price').notNull().default(0),
packages/db/src/schema/items.ts:33:    purchasePrice: money('purchase_price').notNull().default(0),
packages/db/src/schema/items.ts:34:    taxPercent: money('tax_percent').notNull().default(0),
packages/db/src/schema/items.ts:35:    cessPercent: money('cess_percent').notNull().default(0),
packages/db/src/schema/items.ts:36:    trackStock: boolean('track_stock').notNull().default(true),
packages/db/src/schema/items.ts:37:    extra: jsonb('extra').notNull().default({}),
packages/db/src/schema/items.ts:47:export const stockMovements = pgTable(
packages/db/src/schema/items.ts:51:    itemId: uuid('item_id').notNull(),
packages/db/src/schema/items.ts:52:    quantity: qty('quantity').notNull(),
packages/db/src/schema/items.ts:53:    reason: text('reason').notNull(), // opening | sale | sale_return | purchase | adjustment | cancel | transfer | manufacture
packages/db/src/schema/items.ts:54:    refType: text('ref_type'), // invoice | purchase | transfer | manufacture
packages/db/src/schema/items.ts:55:    refId: uuid('ref_id'),
packages/db/src/schema/items.ts:56:    godownId: uuid('godown_id'),
packages/db/src/schema/items.ts:57:    note: text('note').notNull().default(''),
packages/db/src/schema/items.ts:58:    movedAt: timestamp('moved_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/utilities.ts:22:export const backups = pgTable(
packages/db/src/schema/utilities.ts:27:    kind: text('kind').notNull(),
packages/db/src/schema/utilities.ts:28:    fileId: uuid('file_id'),
packages/db/src/schema/utilities.ts:29:    fileName: text('file_name').notNull(),
packages/db/src/schema/utilities.ts:30:    sizeBytes: integer('size_bytes').notNull().default(0),
packages/db/src/schema/utilities.ts:31:    encrypted: boolean('encrypted').notNull().default(false),
packages/db/src/schema/utilities.ts:33:    keyMode: text('key_mode').notNull().default('none'),
packages/db/src/schema/utilities.ts:35:    driveFileId: text('drive_file_id'),
packages/db/src/schema/utilities.ts:36:    schemaVersion: integer('schema_version').notNull(),
packages/db/src/schema/utilities.ts:37:    sha256: text('sha256').notNull(),
packages/db/src/schema/utilities.ts:38:    counts: jsonb('counts').notNull().default({}),
packages/db/src/schema/utilities.ts:39:    createdBy: text('created_by').notNull().default(''),
packages/db/src/schema/utilities.ts:40:    note: text('note').notNull().default(''),
packages/db/src/schema/utilities.ts:46:export const backupSettings = pgTable(
packages/db/src/schema/utilities.ts:51:    frequency: text('frequency').notNull().default('off'),
packages/db/src/schema/utilities.ts:53:    hour: integer('hour').notNull().default(21),
packages/db/src/schema/utilities.ts:54:    keepLast: integer('keep_last').notNull().default(7),
packages/db/src/schema/utilities.ts:55:    remind: boolean('remind').notNull().default(true),
packages/db/src/schema/utilities.ts:56:    remindDays: integer('remind_days').notNull().default(7),
packages/db/src/schema/utilities.ts:57:    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
packages/db/src/schema/utilities.ts:58:    lastSlot: text('last_slot'),
packages/db/src/schema/utilities.ts:59:    lastError: text('last_error'),
packages/db/src/schema/utilities.ts:65:export const fyCloses = pgTable(
packages/db/src/schema/utilities.ts:69:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/utilities.ts:70:    yearId: uuid('year_id').notNull(),
packages/db/src/schema/utilities.ts:72:    method: text('method').notNull(),
packages/db/src/schema/utilities.ts:73:    newPrefix: text('new_prefix').notNull().default(''),
packages/db/src/schema/utilities.ts:74:    netProfit: money('net_profit').notNull().default(0),
packages/db/src/schema/utilities.ts:75:    summary: jsonb('summary').notNull().default({}),
packages/db/src/schema/utilities.ts:76:    closedBy: text('closed_by').notNull().default(''),
packages/db/src/schema/utilities.ts:77:    reopenedAt: timestamp('reopened_at', { withTimezone: true }),
packages/db/src/schema/utilities.ts:78:    reopenedBy: text('reopened_by'),
packages/db/src/schema/utilities.ts:79:    reopenReason: text('reopen_reason'),
packages/db/src/schema/utilities.ts:83:      columns: [t.orgId, t.businessId],
packages/db/src/schema/utilities.ts:84:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/utilities.ts:95:export const backupDrive = pgTable(
packages/db/src/schema/utilities.ts:99:    email: text('email').notNull().default(''),
packages/db/src/schema/utilities.ts:100:    refreshTokenEnc: text('refresh_token_enc').notNull(),
packages/db/src/schema/utilities.ts:102:    folderId: text('folder_id'),
packages/db/src/schema/utilities.ts:103:    lastError: text('last_error'),
packages/db/src/schema/cashbank.ts:23:export const transfers = pgTable(
packages/db/src/schema/cashbank.ts:27:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/cashbank.ts:28:    fromAccountId: uuid('from_account_id').notNull(),
packages/db/src/schema/cashbank.ts:29:    toAccountId: uuid('to_account_id').notNull(),
packages/db/src/schema/cashbank.ts:30:    amount: money('amount').notNull(),
packages/db/src/schema/cashbank.ts:32:    fee: money('fee').notNull().default(0),
packages/db/src/schema/cashbank.ts:33:    date: date('date').notNull(),
packages/db/src/schema/cashbank.ts:34:    reference: text('reference').notNull().default(''),
packages/db/src/schema/cashbank.ts:35:    notes: text('notes').notNull().default(''),
packages/db/src/schema/cashbank.ts:39:      columns: [t.orgId, t.businessId],
packages/db/src/schema/cashbank.ts:40:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/cashbank.ts:43:      columns: [t.orgId, t.fromAccountId],
packages/db/src/schema/cashbank.ts:44:      foreignColumns: [accounts.orgId, accounts.id],
packages/db/src/schema/cashbank.ts:47:      columns: [t.orgId, t.toAccountId],
packages/db/src/schema/cashbank.ts:48:      foreignColumns: [accounts.orgId, accounts.id],
packages/db/src/schema/cashbank.ts:58:export const cashEntries = pgTable(
packages/db/src/schema/cashbank.ts:62:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/cashbank.ts:64:    accountId: uuid('account_id').notNull(),
packages/db/src/schema/cashbank.ts:65:    kind: text('kind').notNull(),
packages/db/src/schema/cashbank.ts:67:    direction: text('direction').notNull(),
packages/db/src/schema/cashbank.ts:68:    amount: money('amount').notNull(),
packages/db/src/schema/cashbank.ts:69:    date: date('date').notNull(),
packages/db/src/schema/cashbank.ts:70:    remarks: text('remarks').notNull().default(''),
packages/db/src/schema/cashbank.ts:71:    countAsIncome: boolean('count_as_income').notNull().default(false),
packages/db/src/schema/cashbank.ts:73:    category: text('category'),
packages/db/src/schema/cashbank.ts:75:    counterAccountId: uuid('counter_account_id'),
packages/db/src/schema/cashbank.ts:77:    systemBalance: money('system_balance'),
packages/db/src/schema/cashbank.ts:78:    counted: money('counted'),
packages/db/src/schema/cashbank.ts:82:      columns: [t.orgId, t.businessId],
packages/db/src/schema/cashbank.ts:83:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/cashbank.ts:91:export const cheques = pgTable(
packages/db/src/schema/cashbank.ts:95:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/cashbank.ts:97:    direction: text('direction').notNull(),
packages/db/src/schema/cashbank.ts:98:    partyId: uuid('party_id').notNull(),
packages/db/src/schema/cashbank.ts:99:    number: text('number').notNull(),
packages/db/src/schema/cashbank.ts:100:    amount: money('amount').notNull(),
packages/db/src/schema/cashbank.ts:101:    chequeDate: date('cheque_date').notNull(),
packages/db/src/schema/cashbank.ts:102:    receivedDate: date('received_date').notNull(),
packages/db/src/schema/cashbank.ts:104:    bankAccountId: uuid('bank_account_id'),
packages/db/src/schema/cashbank.ts:106:    status: text('status').notNull().default('open'),
packages/db/src/schema/cashbank.ts:107:    statusDate: date('status_date'),
packages/db/src/schema/cashbank.ts:108:    bounceCharges: money('bounce_charges').notNull().default(0),
packages/db/src/schema/cashbank.ts:110:    chargeTo: text('charge_to').notNull().default('party'),
packages/db/src/schema/cashbank.ts:111:    paymentId: uuid('payment_id'),
packages/db/src/schema/cashbank.ts:112:    reminderDays: integer('reminder_days').notNull().default(3),
packages/db/src/schema/cashbank.ts:113:    notes: text('notes').notNull().default(''),
packages/db/src/schema/cashbank.ts:115:    noticeServedOn: date('notice_served_on'),
packages/db/src/schema/cashbank.ts:119:      columns: [t.orgId, t.businessId],
packages/db/src/schema/cashbank.ts:120:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/cashbank.ts:132:export const loans = pgTable(
packages/db/src/schema/cashbank.ts:136:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/cashbank.ts:137:    name: text('name').notNull(),
packages/db/src/schema/cashbank.ts:138:    lender: text('lender').notNull().default(''),
packages/db/src/schema/cashbank.ts:140:    type: text('type').notNull().default('term'),
packages/db/src/schema/cashbank.ts:141:    principal: money('principal').notNull(),
packages/db/src/schema/cashbank.ts:142:    ratePct: qty('rate_pct').notNull().default(0),
packages/db/src/schema/cashbank.ts:144:    interestType: text('interest_type').notNull().default('reducing'),
packages/db/src/schema/cashbank.ts:145:    tenureMonths: integer('tenure_months').notNull(),
packages/db/src/schema/cashbank.ts:146:    emi: money('emi').notNull(),
packages/db/src/schema/cashbank.ts:147:    firstEmiDate: date('first_emi_date').notNull(),
packages/db/src/schema/cashbank.ts:148:    receivedOn: date('received_on').notNull(),
packages/db/src/schema/cashbank.ts:150:    receivedAccountId: uuid('received_account_id'),
packages/db/src/schema/cashbank.ts:151:    processingFee: money('processing_fee').notNull().default(0),
packages/db/src/schema/cashbank.ts:153:    purpose: text('purpose').notNull().default('business'),
packages/db/src/schema/cashbank.ts:155:    status: text('status').notNull().default('active'),
packages/db/src/schema/cashbank.ts:156:    notes: text('notes').notNull().default(''),
packages/db/src/schema/cashbank.ts:158:    lenderType: text('lender_type').notNull().default('bank'),
packages/db/src/schema/cashbank.ts:159:    lenderPan: text('lender_pan').notNull().default(''),
packages/db/src/schema/cashbank.ts:161:    lenderPartyId: uuid('lender_party_id'),
packages/db/src/schema/cashbank.ts:163:    tdsExempt: boolean('tds_exempt').notNull().default(false),
packages/db/src/schema/cashbank.ts:167:      columns: [t.orgId, t.businessId],
packages/db/src/schema/cashbank.ts:168:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/cashbank.ts:175:export const loanSchedule = pgTable(
packages/db/src/schema/cashbank.ts:179:    loanId: uuid('loan_id').notNull(),
packages/db/src/schema/cashbank.ts:180:    n: integer('n').notNull(),
packages/db/src/schema/cashbank.ts:181:    dueDate: date('due_date').notNull(),
packages/db/src/schema/cashbank.ts:182:    emi: money('emi').notNull(),
packages/db/src/schema/cashbank.ts:183:    principalPart: money('principal_part').notNull(),
packages/db/src/schema/cashbank.ts:184:    interestPart: money('interest_part').notNull(),
packages/db/src/schema/cashbank.ts:185:    balanceAfter: money('balance_after').notNull(),
packages/db/src/schema/cashbank.ts:187:    status: text('status').notNull().default('due'),
packages/db/src/schema/cashbank.ts:188:    paidOn: date('paid_on'),
packages/db/src/schema/cashbank.ts:189:    paidPrincipal: money('paid_principal').notNull().default(0),
packages/db/src/schema/cashbank.ts:190:    paidInterest: money('paid_interest').notNull().default(0),
packages/db/src/schema/cashbank.ts:195:export const loanPayments = pgTable(
packages/db/src/schema/cashbank.ts:199:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/cashbank.ts:200:    loanId: uuid('loan_id').notNull(),
packages/db/src/schema/cashbank.ts:201:    date: date('date').notNull(),
packages/db/src/schema/cashbank.ts:203:    kind: text('kind').notNull().default('emi'),
packages/db/src/schema/cashbank.ts:204:    principal: money('principal').notNull().default(0),
packages/db/src/schema/cashbank.ts:205:    interest: money('interest').notNull().default(0),
packages/db/src/schema/cashbank.ts:206:    charges: money('charges').notNull().default(0),
packages/db/src/schema/cashbank.ts:208:    accountId: uuid('account_id'),
packages/db/src/schema/cashbank.ts:210:    reschedule: text('reschedule').notNull().default('tenure'),
packages/db/src/schema/cashbank.ts:211:    notes: text('notes').notNull().default(''),
packages/db/src/schema/cashbank.ts:213:    tdsAmount: money('tds_amount').notNull().default(0),
packages/db/src/schema/cashbank.ts:214:    tdsBase: money('tds_base').notNull().default(0),
packages/db/src/schema/cashbank.ts:215:    tdsRate: money('tds_rate').notNull().default(0),
packages/db/src/schema/cashbank.ts:217:    accruedSettled: money('accrued_settled').notNull().default(0),
packages/db/src/schema/cashbank.ts:218:    accruedTds: money('accrued_tds').notNull().default(0),
packages/db/src/schema/cashbank.ts:222:      columns: [t.orgId, t.businessId],
packages/db/src/schema/cashbank.ts:223:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/cashbank.ts:234:export const loanInterestCredits = pgTable(
packages/db/src/schema/cashbank.ts:238:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/cashbank.ts:239:    loanId: uuid('loan_id').notNull(),
packages/db/src/schema/cashbank.ts:240:    date: date('date').notNull(),
packages/db/src/schema/cashbank.ts:241:    amount: money('amount').notNull(),
packages/db/src/schema/cashbank.ts:242:    tdsAmount: money('tds_amount').notNull().default(0),
packages/db/src/schema/cashbank.ts:243:    tdsBase: money('tds_base').notNull().default(0),
packages/db/src/schema/cashbank.ts:244:    tdsRate: money('tds_rate').notNull().default(0),
packages/db/src/schema/cashbank.ts:245:    notes: text('notes').notNull().default(''),
packages/db/src/schema/cashbank.ts:249:      columns: [t.orgId, t.businessId],
packages/db/src/schema/cashbank.ts:250:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/cashbank.ts:260:export const bankRecon = pgTable(
packages/db/src/schema/cashbank.ts:264:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/cashbank.ts:265:    bankAccountId: uuid('bank_account_id').notNull(),
packages/db/src/schema/cashbank.ts:266:    entryId: uuid('entry_id'),
packages/db/src/schema/cashbank.ts:267:    statementRowHash: text('statement_row_hash').notNull(),
packages/db/src/schema/cashbank.ts:268:    statementDate: date('statement_date'),
packages/db/src/schema/cashbank.ts:269:    clearedOn: date('cleared_on').notNull(),
packages/db/src/schema/cashbank.ts:270:    ignored: boolean('ignored').notNull().default(false),
packages/db/src/schema/cashbank.ts:271:    reason: text('reason').notNull().default(''),
packages/db/src/schema/workspace.ts:12:export const documents = pgTable(
packages/db/src/schema/workspace.ts:16:    collection: text('collection').notNull(), // bills | clients | products | expenses | purchases | receipts | recurring | profiles | templates
packages/db/src/schema/workspace.ts:18:    key: text('key').notNull(),
packages/db/src/schema/workspace.ts:19:    data: jsonb('data').notNull(),
packages/db/src/schema/workspace.ts:59:export const workspaceKv = pgTable(
packages/db/src/schema/workspace.ts:62:    orgId: base().orgId,
packages/db/src/schema/workspace.ts:63:    key: text('key').notNull(),
packages/db/src/schema/workspace.ts:64:    value: jsonb('value').notNull(),
packages/db/src/schema/workspace.ts:65:    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/reports.ts:21:export const reportPrefs = pgTable(
packages/db/src/schema/reports.ts:25:    userId: text('user_id').notNull(),
packages/db/src/schema/reports.ts:26:    favourites: jsonb('favourites').notNull().default([]),
packages/db/src/schema/reports.ts:27:    recent: jsonb('recent').notNull().default([]),
packages/db/src/schema/reports.ts:28:    views: jsonb('views').notNull().default([]),
packages/db/src/schema/reports.ts:37:export const reportSchedules = pgTable(
packages/db/src/schema/reports.ts:41:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/reports.ts:42:    reportId: text('report_id').notNull(),
packages/db/src/schema/reports.ts:44:    params: jsonb('params').notNull().default({}),
packages/db/src/schema/reports.ts:46:    frequency: text('frequency').notNull(),
packages/db/src/schema/reports.ts:47:    recipients: jsonb('recipients').notNull().default([]),
packages/db/src/schema/reports.ts:48:    createdBy: text('created_by').notNull().default(''),
packages/db/src/schema/reports.ts:49:    active: boolean('active').notNull().default(true),
packages/db/src/schema/reports.ts:50:    lastPeriod: text('last_period'),
packages/db/src/schema/reports.ts:51:    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
packages/db/src/schema/reports.ts:52:    lastError: text('last_error'),
packages/db/src/schema/reports.ts:56:      columns: [t.orgId, t.businessId],
packages/db/src/schema/reports.ts:57:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/reports.ts:64:export const ewayBills = pgTable(
packages/db/src/schema/reports.ts:68:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/reports.ts:69:    invoiceId: uuid('invoice_id').notNull(),
packages/db/src/schema/reports.ts:70:    ewayNo: text('eway_no').notNull().default(''),
packages/db/src/schema/reports.ts:71:    vehicleNo: text('vehicle_no').notNull().default(''),
packages/db/src/schema/reports.ts:72:    distanceKm: text('distance_km').notNull().default(''),
packages/db/src/schema/reports.ts:74:    status: text('status').notNull().default('pending'),
packages/db/src/schema/reports.ts:75:    validUntil: date('valid_until'),
packages/db/src/schema/reports.ts:77:    jsonExportedOn: date('json_exported_on'),
packages/db/src/schema/reports.ts:78:    notes: text('notes').notNull().default(''),
packages/db/src/schema/reports.ts:82:      columns: [t.orgId, t.businessId],
packages/db/src/schema/reports.ts:83:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/assets.ts:22:export const fixedAssets = pgTable(
packages/db/src/schema/assets.ts:26:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/assets.ts:27:    name: text('name').notNull(),
packages/db/src/schema/assets.ts:29:    block: text('block').notNull(),
packages/db/src/schema/assets.ts:30:    cost: money('cost').notNull(),
packages/db/src/schema/assets.ts:31:    putToUse: date('put_to_use').notNull(),
packages/db/src/schema/assets.ts:33:    lifeYears: integer('life_years'),
packages/db/src/schema/assets.ts:34:    residualPct: numeric('residual_pct', { precision: 5, scale: 2 }),
packages/db/src/schema/assets.ts:35:    note: text('note').notNull().default(''),
packages/db/src/schema/assets.ts:36:    disposalDate: date('disposal_date'),
packages/db/src/schema/assets.ts:37:    disposalProceeds: money('disposal_proceeds'),
packages/db/src/schema/assets.ts:38:    disposalExpenses: money('disposal_expenses'),
packages/db/src/schema/assets.ts:42:      columns: [t.orgId, t.businessId],
packages/db/src/schema/assets.ts:43:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/assets.ts:50:export const assetBlockOpenings = pgTable(
packages/db/src/schema/assets.ts:54:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/assets.ts:55:    fy: text('fy').notNull(),
packages/db/src/schema/assets.ts:56:    block: text('block').notNull(),
packages/db/src/schema/assets.ts:57:    wdv: money('wdv').notNull(),
packages/db/src/schema/assets.ts:59:    trackedAll: boolean('tracked_all').notNull().default(false),
packages/db/src/schema/assets.ts:63:      columns: [t.orgId, t.businessId],
packages/db/src/schema/assets.ts:64:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/common.ts:8:  id: uuid('id').primaryKey().defaultRandom(),
packages/db/src/schema/common.ts:9:  orgId: uuid('org_id').notNull(),
packages/db/src/schema/common.ts:10:  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/common.ts:11:  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/common.ts:12:  deletedAt: timestamp('deleted_at', { withTimezone: true }),
packages/db/src/schema/business.ts:14:export const businesses = pgTable(
packages/db/src/schema/business.ts:18:    name: text('name').notNull(),
packages/db/src/schema/business.ts:19:    gstin: text('gstin'),
packages/db/src/schema/business.ts:20:    pan: text('pan'),
packages/db/src/schema/business.ts:21:    address: text('address').notNull().default(''),
packages/db/src/schema/business.ts:22:    city: text('city').notNull().default(''),
packages/db/src/schema/business.ts:23:    pin: text('pin').notNull().default(''),
packages/db/src/schema/business.ts:24:    state: text('state').notNull().default(''),
packages/db/src/schema/business.ts:25:    country: text('country').notNull().default('India'),
packages/db/src/schema/business.ts:26:    email: text('email').notNull().default(''),
packages/db/src/schema/business.ts:27:    phone: text('phone').notNull().default(''),
packages/db/src/schema/business.ts:28:    logoFileId: uuid('logo_file_id'),
packages/db/src/schema/business.ts:29:    signatureFileId: uuid('signature_file_id'),
packages/db/src/schema/business.ts:30:    stampFileId: uuid('stamp_file_id'),
packages/db/src/schema/business.ts:31:    isDefault: boolean('is_default').notNull().default(false),
packages/db/src/schema/business.ts:40:export const businessSettings = pgTable(
packages/db/src/schema/business.ts:44:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/business.ts:45:    numberSettings: jsonb('number_settings').notNull().default({}),
packages/db/src/schema/business.ts:46:    printSettings: jsonb('print_settings').notNull().default({}),
packages/db/src/schema/business.ts:47:    preferences: jsonb('preferences').notNull().default({}),
packages/db/src/schema/business.ts:52:      columns: [t.orgId, t.businessId],
packages/db/src/schema/business.ts:53:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/business.ts:58:export const paymentAccounts = pgTable(
packages/db/src/schema/business.ts:62:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/business.ts:63:    label: text('label').notNull(),
packages/db/src/schema/business.ts:64:    bankName: text('bank_name').notNull().default(''),
packages/db/src/schema/business.ts:65:    accountHolderName: text('account_holder_name').notNull().default(''),
packages/db/src/schema/business.ts:66:    accountNumber: text('account_number').notNull().default(''),
packages/db/src/schema/business.ts:67:    accountType: text('account_type').notNull().default(''),
packages/db/src/schema/business.ts:68:    ifsc: text('ifsc').notNull().default(''),
packages/db/src/schema/business.ts:70:    branch: text('branch').notNull().default(''),
packages/db/src/schema/business.ts:71:    swift: text('swift').notNull().default(''),
packages/db/src/schema/business.ts:72:    upiId: text('upi_id').notNull().default(''),
packages/db/src/schema/business.ts:73:    notes: text('notes').notNull().default(''),
packages/db/src/schema/business.ts:74:    isDefault: boolean('is_default').notNull().default(false),
packages/db/src/schema/business.ts:75:    isActive: boolean('is_active').notNull().default(true),
packages/db/src/schema/business.ts:78:    openingBalance: money('opening_balance').notNull().default(0),
packages/db/src/schema/business.ts:79:    openingDate: date('opening_date'),
packages/db/src/schema/business.ts:80:    printOnInvoice: boolean('print_on_invoice').notNull().default(true),
packages/db/src/schema/business.ts:84:      columns: [t.orgId, t.businessId],
packages/db/src/schema/business.ts:85:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/business.ts:96:export const settingValues = pgTable(
packages/db/src/schema/business.ts:100:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/business.ts:101:    key: text('key').notNull(),
packages/db/src/schema/business.ts:102:    value: jsonb('value').notNull(),
packages/db/src/schema/business.ts:107:      columns: [t.orgId, t.businessId],
packages/db/src/schema/business.ts:108:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/business.ts:117:export const rolePermissions = pgTable(
packages/db/src/schema/business.ts:121:    role: text('role').notNull(),
packages/db/src/schema/business.ts:122:    permissions: jsonb('permissions').notNull().$type<string[]>(),
packages/db/src/schema/business.ts:124:    label: text('label'),
packages/db/src/schema/business.ts:126:    ownOnly: boolean('own_only').notNull().default(false),
packages/db/src/schema/business.ts:128:    hideCost: boolean('hide_cost').notNull().default(false),
packages/db/src/schema/godowns.ts:24:export const godowns = pgTable(
packages/db/src/schema/godowns.ts:28:    name: text('name').notNull(),
packages/db/src/schema/godowns.ts:29:    code: text('code').notNull().default(''),
packages/db/src/schema/godowns.ts:30:    address: text('address').notNull().default(''),
packages/db/src/schema/godowns.ts:31:    isDefault: boolean('is_default').notNull().default(false),
packages/db/src/schema/godowns.ts:41:export const stockTransfers = pgTable(
packages/db/src/schema/godowns.ts:45:    number: text('number').notNull(),
packages/db/src/schema/godowns.ts:46:    transferDate: date('transfer_date').notNull(),
packages/db/src/schema/godowns.ts:47:    fromGodownId: uuid('from_godown_id').notNull(),
packages/db/src/schema/godowns.ts:48:    toGodownId: uuid('to_godown_id').notNull(),
packages/db/src/schema/godowns.ts:49:    note: text('note').notNull().default(''),
packages/db/src/schema/godowns.ts:62:export const stockTransferLines = pgTable(
packages/db/src/schema/godowns.ts:66:    transferId: uuid('transfer_id').notNull(),
packages/db/src/schema/godowns.ts:67:    itemId: uuid('item_id').notNull(),
packages/db/src/schema/godowns.ts:68:    quantity: qty('quantity').notNull(),
packages/db/src/schema/godowns.ts:70:    extra: jsonb('extra').notNull().default({}),
packages/db/src/schema/godowns.ts:74:      columns: [t.orgId, t.transferId],
packages/db/src/schema/godowns.ts:75:      foreignColumns: [stockTransfers.orgId, stockTransfers.id],
packages/db/src/schema/godowns.ts:83:export const bomComponents = pgTable(
packages/db/src/schema/godowns.ts:87:    itemId: uuid('item_id').notNull(),
packages/db/src/schema/godowns.ts:88:    componentItemId: uuid('component_item_id').notNull(),
packages/db/src/schema/godowns.ts:89:    quantity: qty('quantity').notNull(),
packages/db/src/schema/godowns.ts:90:    scrapPercent: numeric('scrap_percent', { precision: 5, scale: 2, mode: 'number' })
packages/db/src/schema/godowns.ts:93:    note: text('note').notNull().default(''),
packages/db/src/schema/godowns.ts:106:export const manufactureRuns = pgTable(
packages/db/src/schema/godowns.ts:110:    number: text('number').notNull(),
packages/db/src/schema/godowns.ts:111:    runDate: date('run_date').notNull(),
packages/db/src/schema/godowns.ts:112:    itemId: uuid('item_id').notNull(),
packages/db/src/schema/godowns.ts:113:    quantity: qty('quantity').notNull(),
packages/db/src/schema/godowns.ts:115:    bomSnapshot: jsonb('bom_snapshot').notNull().default([]),
packages/db/src/schema/godowns.ts:116:    unitCost: money('unit_cost').notNull().default(0),
packages/db/src/schema/godowns.ts:117:    godownId: uuid('godown_id'),
packages/db/src/schema/godowns.ts:118:    note: text('note').notNull().default(''),
packages/db/src/schema/platform.ts:15:export const organizations = pgTable('organizations', {
packages/db/src/schema/platform.ts:16:  id: uuid('id').primaryKey().defaultRandom(),
packages/db/src/schema/platform.ts:17:  name: text('name').notNull(),
packages/db/src/schema/platform.ts:19:  slug: text('slug').unique(),
packages/db/src/schema/platform.ts:20:  logo: text('logo'),
packages/db/src/schema/platform.ts:21:  metadata: text('metadata'),
packages/db/src/schema/platform.ts:22:  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/platform.ts:23:  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/platform.ts:24:  deletedAt: timestamp('deleted_at', { withTimezone: true }),
packages/db/src/schema/platform.ts:28:export const files = pgTable(
packages/db/src/schema/platform.ts:32:    kind: text('kind').notNull(), // logo | signature | stamp | invoice_pdf | attachment | export
packages/db/src/schema/platform.ts:33:    storageKey: text('storage_key').notNull(),
packages/db/src/schema/platform.ts:34:    fileName: text('file_name').notNull(),
packages/db/src/schema/platform.ts:35:    contentType: text('content_type').notNull(),
packages/db/src/schema/platform.ts:36:    sizeBytes: integer('size_bytes').notNull().default(0),
packages/db/src/schema/platform.ts:37:    ownerType: text('owner_type'), // business | invoice | purchase | expense
packages/db/src/schema/platform.ts:38:    ownerId: uuid('owner_id'),
packages/db/src/schema/platform.ts:39:    status: text('status').notNull().default('pending'), // pending (URL issued) | ready (bytes stored)
packages/db/src/schema/platform.ts:48:export const auditLog = pgTable(
packages/db/src/schema/platform.ts:52:    actorId: text('actor_id'),
packages/db/src/schema/platform.ts:53:    ip: text('ip'),
packages/db/src/schema/platform.ts:54:    action: text('action').notNull(), // invoice.create, invoice.cancel, party.delete, ...
packages/db/src/schema/platform.ts:55:    entityType: text('entity_type').notNull(),
packages/db/src/schema/platform.ts:56:    entityId: uuid('entity_id'),
packages/db/src/schema/platform.ts:57:    before: jsonb('before'),
packages/db/src/schema/platform.ts:58:    after: jsonb('after'),
packages/db/src/schema/platform.ts:64:export const jobs = pgTable(
packages/db/src/schema/platform.ts:68:    kind: text('kind').notNull(), // import.legacy | export.full
packages/db/src/schema/platform.ts:69:    status: text('status').notNull().default('queued'), // queued | running | done | failed
packages/db/src/schema/platform.ts:70:    progress: integer('progress').notNull().default(0),
packages/db/src/schema/platform.ts:71:    result: jsonb('result'),
packages/db/src/schema/platform.ts:72:    error: text('error'),
packages/db/src/schema/platform.ts:81:export const publicCatalogs = pgTable('public_catalogs', {
packages/db/src/schema/platform.ts:82:  slug: text('slug').primaryKey(),
packages/db/src/schema/platform.ts:83:  orgId: uuid('org_id').notNull().unique(),
packages/db/src/schema/platform.ts:84:  businessId: uuid('business_id').notNull(),
packages/db/src/schema/platform.ts:85:  enabled: boolean('enabled').notNull().default(false),
packages/db/src/schema/platform.ts:86:  title: text('title').notNull().default(''),
packages/db/src/schema/platform.ts:88:  whatsapp: text('whatsapp').notNull().default(''),
packages/db/src/schema/platform.ts:89:  showPrice: boolean('show_price').notNull().default(true),
packages/db/src/schema/platform.ts:90:  showStock: boolean('show_stock').notNull().default(true),
packages/db/src/schema/platform.ts:91:  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/editLog.ts:7:export const editLog = pgTable(
packages/db/src/schema/editLog.ts:10:    id: bigserial('id', { mode: 'number' }).primaryKey(),
packages/db/src/schema/editLog.ts:11:    orgId: uuid('org_id').notNull(),
packages/db/src/schema/editLog.ts:12:    tableName: text('table_name').notNull(),
packages/db/src/schema/editLog.ts:13:    rowId: uuid('row_id').notNull(),
packages/db/src/schema/editLog.ts:15:    action: text('action').notNull(),
packages/db/src/schema/editLog.ts:16:    oldRow: jsonb('old_row'),
packages/db/src/schema/editLog.ts:17:    newRow: jsonb('new_row'),
packages/db/src/schema/editLog.ts:19:    changed: text('changed').array(),
packages/db/src/schema/editLog.ts:20:    actorId: text('actor_id'),
packages/db/src/schema/editLog.ts:21:    ip: text('ip'),
packages/db/src/schema/editLog.ts:22:    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/ledger.ts:17:export const accounts = pgTable(
packages/db/src/schema/ledger.ts:21:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/ledger.ts:22:    code: text('code').notNull(),
packages/db/src/schema/ledger.ts:23:    name: text('name').notNull(),
packages/db/src/schema/ledger.ts:24:    group: text('group').notNull(),
packages/db/src/schema/ledger.ts:26:    kind: text('kind').notNull(),
packages/db/src/schema/ledger.ts:28:    system: boolean('system').notNull().default(false),
packages/db/src/schema/ledger.ts:30:    bankAccountId: uuid('bank_account_id'),
packages/db/src/schema/ledger.ts:31:    loanId: uuid('loan_id'),
packages/db/src/schema/ledger.ts:32:    categoryId: uuid('category_id'),
packages/db/src/schema/ledger.ts:33:    active: boolean('active').notNull().default(true),
packages/db/src/schema/ledger.ts:39:      columns: [t.orgId, t.businessId],
packages/db/src/schema/ledger.ts:40:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/ledger.ts:50:export const ledgerEntries = pgTable(
packages/db/src/schema/ledger.ts:54:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/ledger.ts:55:    txnDate: date('txn_date').notNull(),
packages/db/src/schema/ledger.ts:56:    accountId: uuid('account_id').notNull(),
packages/db/src/schema/ledger.ts:57:    debit: money('debit').notNull().default(0),
packages/db/src/schema/ledger.ts:58:    credit: money('credit').notNull().default(0),
packages/db/src/schema/ledger.ts:60:    refType: text('ref_type').notNull(),
packages/db/src/schema/ledger.ts:61:    refId: uuid('ref_id').notNull(),
packages/db/src/schema/ledger.ts:63:    voucherId: uuid('voucher_id').notNull(),
packages/db/src/schema/ledger.ts:64:    partyId: uuid('party_id'),
packages/db/src/schema/ledger.ts:65:    narration: text('narration').notNull().default(''),
packages/db/src/schema/ledger.ts:66:    fy: text('fy').notNull(),
packages/db/src/schema/ledger.ts:67:    reversalOf: uuid('reversal_of'),
packages/db/src/schema/ledger.ts:72:      columns: [t.orgId, t.businessId],
packages/db/src/schema/ledger.ts:73:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/ledger.ts:85:export const financialYears = pgTable(
packages/db/src/schema/ledger.ts:89:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/ledger.ts:90:    label: text('label').notNull(),
packages/db/src/schema/ledger.ts:91:    startDate: date('start_date').notNull(),
packages/db/src/schema/ledger.ts:92:    endDate: date('end_date').notNull(),
packages/db/src/schema/ledger.ts:94:    status: text('status').notNull().default('open'),
packages/db/src/schema/ledger.ts:95:    lockedAt: date('locked_at'),
packages/db/src/schema/ledger.ts:96:    lockedBy: text('locked_by'),
packages/db/src/schema/ledger.ts:101:      columns: [t.orgId, t.businessId],
packages/db/src/schema/ledger.ts:102:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/ledger.ts:111:export const tdsEntries = pgTable(
packages/db/src/schema/ledger.ts:115:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/ledger.ts:117:    direction: text('direction').notNull().default('deducted_by_us'),
packages/db/src/schema/ledger.ts:118:    partyId: uuid('party_id'),
packages/db/src/schema/ledger.ts:119:    partyName: text('party_name').notNull().default(''),
packages/db/src/schema/ledger.ts:120:    pan: text('pan').notNull().default(''),
packages/db/src/schema/ledger.ts:121:    section: text('section').notNull(),
packages/db/src/schema/ledger.ts:122:    baseAmount: money('base_amount').notNull().default(0),
packages/db/src/schema/ledger.ts:123:    rate: money('rate').notNull().default(0),
packages/db/src/schema/ledger.ts:124:    tdsAmount: money('tds_amount').notNull(),
packages/db/src/schema/ledger.ts:125:    date: date('date').notNull(),
packages/db/src/schema/ledger.ts:126:    refType: text('ref_type').notNull(),
packages/db/src/schema/ledger.ts:127:    refId: uuid('ref_id').notNull(),
packages/db/src/schema/ledger.ts:128:    challanNo: text('challan_no'),
packages/db/src/schema/ledger.ts:129:    bsrCode: text('bsr_code'),
packages/db/src/schema/ledger.ts:130:    challanDate: date('challan_date'),
packages/db/src/schema/ledger.ts:132:    status: text('status').notNull().default('accrued'),
packages/db/src/schema/ledger.ts:136:      columns: [t.orgId, t.businessId],
packages/db/src/schema/ledger.ts:137:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/purchases.ts:19:export const purchaseOrders = pgTable(
packages/db/src/schema/purchases.ts:23:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/purchases.ts:24:    number: text('number').notNull(),
packages/db/src/schema/purchases.ts:25:    supplierId: uuid('supplier_id'),
packages/db/src/schema/purchases.ts:26:    supplierName: text('supplier_name').notNull().default(''),
packages/db/src/schema/purchases.ts:27:    supplierGstin: text('supplier_gstin').notNull().default(''),
packages/db/src/schema/purchases.ts:28:    orderDate: date('order_date').notNull(),
packages/db/src/schema/purchases.ts:29:    expectedDate: date('expected_date'),
packages/db/src/schema/purchases.ts:30:    interstate: boolean('interstate').notNull().default(false),
packages/db/src/schema/purchases.ts:32:    status: text('status').notNull().default('open'),
packages/db/src/schema/purchases.ts:33:    taxableAmount: money('taxable_amount').notNull().default(0),
packages/db/src/schema/purchases.ts:34:    total: money('total').notNull().default(0),
packages/db/src/schema/purchases.ts:36:    data: jsonb('data').notNull().default({}),
packages/db/src/schema/purchases.ts:41:      columns: [t.orgId, t.businessId],
packages/db/src/schema/purchases.ts:42:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/purchases.ts:50:export const purchaseOrderLines = pgTable(
packages/db/src/schema/purchases.ts:54:    orderId: uuid('order_id').notNull(),
packages/db/src/schema/purchases.ts:55:    itemId: uuid('item_id'),
packages/db/src/schema/purchases.ts:56:    name: text('name').notNull(),
packages/db/src/schema/purchases.ts:57:    hsn: text('hsn').notNull().default(''),
packages/db/src/schema/purchases.ts:58:    quantity: qty('quantity').notNull().default(1),
packages/db/src/schema/purchases.ts:59:    rate: money('rate').notNull().default(0),
packages/db/src/schema/purchases.ts:60:    taxPercent: money('tax_percent').notNull().default(0),
packages/db/src/schema/purchases.ts:61:    cessPercent: money('cess_percent').notNull().default(0),
packages/db/src/schema/purchases.ts:63:    receivedQty: qty('received_qty').notNull().default(0),
packages/db/src/schema/purchases.ts:67:      columns: [t.orgId, t.orderId],
packages/db/src/schema/purchases.ts:68:      foreignColumns: [purchaseOrders.orgId, purchaseOrders.id],
packages/db/src/schema/purchases.ts:75:export const purchases = pgTable(
packages/db/src/schema/purchases.ts:79:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/purchases.ts:80:    supplierId: uuid('supplier_id'),
packages/db/src/schema/purchases.ts:81:    supplierName: text('supplier_name').notNull().default(''),
packages/db/src/schema/purchases.ts:82:    supplierGstin: text('supplier_gstin').notNull().default(''),
packages/db/src/schema/purchases.ts:83:    supplierAddress: text('supplier_address').notNull().default(''),
packages/db/src/schema/purchases.ts:84:    invoiceNumber: text('invoice_number').notNull().default(''),
packages/db/src/schema/purchases.ts:85:    purchaseDate: date('purchase_date').notNull(),
packages/db/src/schema/purchases.ts:86:    interstate: boolean('interstate').notNull().default(false),
packages/db/src/schema/purchases.ts:87:    paymentStatus: text('payment_status').notNull().default('Unpaid'),
packages/db/src/schema/purchases.ts:88:    taxableAmount: money('taxable_amount').notNull().default(0),
packages/db/src/schema/purchases.ts:89:    cgst: money('cgst').notNull().default(0),
packages/db/src/schema/purchases.ts:90:    sgst: money('sgst').notNull().default(0),
packages/db/src/schema/purchases.ts:91:    igst: money('igst').notNull().default(0),
packages/db/src/schema/purchases.ts:92:    cess: money('cess').notNull().default(0),
packages/db/src/schema/purchases.ts:93:    total: money('total').notNull().default(0),
packages/db/src/schema/purchases.ts:95:    data: jsonb('data').notNull().default({}),
packages/db/src/schema/purchases.ts:98:    docType: text('doc_type').notNull().default('bill'),
packages/db/src/schema/purchases.ts:100:    number: text('number').notNull().default(''),
packages/db/src/schema/purchases.ts:101:    dueDate: date('due_date'),
packages/db/src/schema/purchases.ts:102:    placeOfSupply: text('place_of_supply').notNull().default(''),
packages/db/src/schema/purchases.ts:103:    reverseCharge: boolean('reverse_charge').notNull().default(false),
packages/db/src/schema/purchases.ts:105:    tdsAmount: money('tds_amount').notNull().default(0),
packages/db/src/schema/purchases.ts:107:    paidAmount: money('paid_amount').notNull().default(0),
packages/db/src/schema/purchases.ts:108:    poId: uuid('po_id'),
packages/db/src/schema/purchases.ts:109:    againstPurchaseId: uuid('against_purchase_id'),
packages/db/src/schema/purchases.ts:110:    returnReason: text('return_reason'),
packages/db/src/schema/purchases.ts:111:    refundMode: text('refund_mode').notNull().default('adjust'),
packages/db/src/schema/purchases.ts:112:    fileId: uuid('file_id'),
packages/db/src/schema/purchases.ts:113:    notes: text('notes').notNull().default(''),
packages/db/src/schema/purchases.ts:115:    duplicateOf: uuid('duplicate_of'),
packages/db/src/schema/purchases.ts:120:      columns: [t.orgId, t.poId],
packages/db/src/schema/purchases.ts:121:      foreignColumns: [purchaseOrders.orgId, purchaseOrders.id],
packages/db/src/schema/purchases.ts:127:      columns: [t.orgId, t.businessId],
packages/db/src/schema/purchases.ts:128:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/purchases.ts:135:export const purchaseLines = pgTable(
packages/db/src/schema/purchases.ts:139:    purchaseId: uuid('purchase_id').notNull(),
packages/db/src/schema/purchases.ts:140:    itemId: uuid('item_id'),
packages/db/src/schema/purchases.ts:141:    name: text('name').notNull(),
packages/db/src/schema/purchases.ts:142:    hsn: text('hsn').notNull().default(''),
packages/db/src/schema/purchases.ts:143:    quantity: qty('quantity').notNull().default(1),
packages/db/src/schema/purchases.ts:144:    rate: money('rate').notNull().default(0),
packages/db/src/schema/purchases.ts:145:    taxPercent: money('tax_percent').notNull().default(0),
packages/db/src/schema/purchases.ts:146:    cessPercent: money('cess_percent').notNull().default(0),
packages/db/src/schema/purchases.ts:147:    taxableAmount: money('taxable_amount').notNull().default(0),
packages/db/src/schema/purchases.ts:148:    taxAmount: money('tax_amount').notNull().default(0),
packages/db/src/schema/purchases.ts:149:    lineTotal: money('line_total').notNull().default(0),
packages/db/src/schema/purchases.ts:151:    itcStatus: text('itc_status').notNull().default('eligible'),
packages/db/src/schema/purchases.ts:153:    landedCost: numeric('landed_cost', { precision: 14, scale: 4, mode: 'number' })
packages/db/src/schema/purchases.ts:157:    extra: jsonb('extra').notNull().default({}),
packages/db/src/schema/purchases.ts:161:      columns: [t.orgId, t.purchaseId],
packages/db/src/schema/purchases.ts:162:      foreignColumns: [purchases.orgId, purchases.id],
packages/db/src/schema/purchases.ts:169:export const expenseCategories = pgTable(
packages/db/src/schema/purchases.ts:173:    name: text('name').notNull(),
packages/db/src/schema/purchases.ts:175:    parentId: uuid('parent_id'),
packages/db/src/schema/purchases.ts:177:    kind: text('kind').notNull().default('indirect'),
packages/db/src/schema/purchases.ts:179:    isSystem: boolean('is_system').notNull().default(false),
packages/db/src/schema/purchases.ts:190:export const expenseItems = pgTable(
packages/db/src/schema/purchases.ts:194:    name: text('name').notNull(),
packages/db/src/schema/purchases.ts:195:    sac: text('sac').notNull().default(''),
packages/db/src/schema/purchases.ts:196:    defaultRate: money('default_rate').notNull().default(0),
packages/db/src/schema/purchases.ts:197:    gstRate: money('gst_rate').notNull().default(0),
packages/db/src/schema/purchases.ts:198:    defaultCategoryId: uuid('default_category_id'),
packages/db/src/schema/purchases.ts:203:      columns: [t.orgId, t.defaultCategoryId],
packages/db/src/schema/purchases.ts:204:      foreignColumns: [expenseCategories.orgId, expenseCategories.id],
packages/db/src/schema/purchases.ts:209:export const expenses = pgTable(
packages/db/src/schema/purchases.ts:213:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/purchases.ts:214:    categoryId: uuid('category_id'),
packages/db/src/schema/purchases.ts:215:    expenseDate: date('expense_date').notNull(),
packages/db/src/schema/purchases.ts:216:    description: text('description').notNull().default(''),
packages/db/src/schema/purchases.ts:217:    vendor: text('vendor').notNull().default(''),
packages/db/src/schema/purchases.ts:218:    amount: money('amount').notNull(),
packages/db/src/schema/purchases.ts:219:    taxAmount: money('tax_amount').notNull().default(0),
packages/db/src/schema/purchases.ts:220:    paymentMode: text('payment_mode').notNull().default('cash'),
packages/db/src/schema/purchases.ts:221:    fileId: uuid('file_id'),
packages/db/src/schema/purchases.ts:223:    data: jsonb('data').notNull().default({}),
packages/db/src/schema/purchases.ts:226:    kind: text('kind').notNull().default('expense'),
packages/db/src/schema/purchases.ts:228:    number: text('number').notNull().default(''),
packages/db/src/schema/purchases.ts:229:    payeePartyId: uuid('payee_party_id'),
packages/db/src/schema/purchases.ts:230:    interstate: boolean('interstate').notNull().default(false),
packages/db/src/schema/purchases.ts:231:    itcEligible: boolean('itc_eligible').notNull().default(true),
packages/db/src/schema/purchases.ts:232:    exempt: boolean('exempt').notNull().default(false),
packages/db/src/schema/purchases.ts:233:    accountId: uuid('account_id'),
packages/db/src/schema/purchases.ts:235:    paidAmount: money('paid_amount'),
packages/db/src/schema/purchases.ts:241:      columns: [t.orgId, t.businessId],
packages/db/src/schema/purchases.ts:242:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/purchases.ts:245:      columns: [t.orgId, t.categoryId],
packages/db/src/schema/purchases.ts:246:      foreignColumns: [expenseCategories.orgId, expenseCategories.id],
packages/db/src/schema/filing.ts:22:export const filingPacks = pgTable(
packages/db/src/schema/filing.ts:26:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/filing.ts:28:    kind: text('kind').notNull(),
packages/db/src/schema/filing.ts:30:    period: text('period').notNull(),
packages/db/src/schema/filing.ts:31:    quarterly: boolean('quarterly').notNull().default(false),
packages/db/src/schema/filing.ts:32:    periodFrom: date('period_from').notNull(),
packages/db/src/schema/filing.ts:33:    periodTo: date('period_to').notNull(),
packages/db/src/schema/filing.ts:34:    version: integer('version').notNull().default(1),
packages/db/src/schema/filing.ts:36:    status: text('status').notNull(),
packages/db/src/schema/filing.ts:37:    payload: jsonb('payload').notNull(),
packages/db/src/schema/filing.ts:39:    gspReference: text('gsp_reference'),
packages/db/src/schema/filing.ts:40:    gspStatus: text('gsp_status'),
packages/db/src/schema/filing.ts:41:    gspCheckedAt: timestamp('gsp_checked_at', { withTimezone: true }),
packages/db/src/schema/filing.ts:43:    sha256: text('sha256').notNull(),
packages/db/src/schema/filing.ts:44:    sizeBytes: integer('size_bytes').notNull().default(0),
packages/db/src/schema/filing.ts:46:    issues: jsonb('issues').notNull().default([]),
packages/db/src/schema/filing.ts:48:    acknowledged: jsonb('acknowledged').notNull().default([]),
packages/db/src/schema/filing.ts:50:    itc2b: jsonb('itc2b'),
packages/db/src/schema/filing.ts:51:    preparedBy: text('prepared_by').notNull().default(''),
packages/db/src/schema/filing.ts:53:    reviewRequestedAt: timestamp('review_requested_at', { withTimezone: true }),
packages/db/src/schema/filing.ts:54:    reviewedBy: text('reviewed_by'),
packages/db/src/schema/filing.ts:55:    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
packages/db/src/schema/filing.ts:57:    approvedSha256: text('approved_sha256'),
packages/db/src/schema/filing.ts:58:    arn: text('arn'),
packages/db/src/schema/filing.ts:59:    filedOn: date('filed_on'),
packages/db/src/schema/filing.ts:60:    filedBy: text('filed_by'),
packages/db/src/schema/filing.ts:61:    ackFileId: uuid('ack_file_id'),
packages/db/src/schema/filing.ts:62:    supersededAt: timestamp('superseded_at', { withTimezone: true }),
packages/db/src/schema/filing.ts:66:      columns: [t.orgId, t.businessId],
packages/db/src/schema/filing.ts:67:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/filing.ts:79:export const filingEvents = pgTable(
packages/db/src/schema/filing.ts:83:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/filing.ts:84:    packId: uuid('pack_id')
packages/db/src/schema/filing.ts:88:    kind: text('kind').notNull(),
packages/db/src/schema/filing.ts:89:    actorId: text('actor_id').notNull().default(''),
packages/db/src/schema/filing.ts:90:    actorName: text('actor_name').notNull().default(''),
packages/db/src/schema/filing.ts:91:    actorRole: text('actor_role').notNull().default(''),
packages/db/src/schema/filing.ts:92:    fromStatus: text('from_status'),
packages/db/src/schema/filing.ts:93:    toStatus: text('to_status'),
packages/db/src/schema/filing.ts:94:    body: text('body').notNull().default(''),
packages/db/src/schema/filing.ts:98:      columns: [t.orgId, t.businessId],
packages/db/src/schema/filing.ts:99:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/sales.ts:19:export const numberSeries = pgTable(
packages/db/src/schema/sales.ts:23:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/sales.ts:24:    counterKey: text('counter_key').notNull(),
packages/db/src/schema/sales.ts:25:    lastValue: integer('last_value').notNull().default(0),
packages/db/src/schema/sales.ts:30:      columns: [t.orgId, t.businessId],
packages/db/src/schema/sales.ts:31:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/sales.ts:36:export const invoices = pgTable(
packages/db/src/schema/sales.ts:40:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/sales.ts:41:    partyId: uuid('party_id'),
packages/db/src/schema/sales.ts:42:    invoiceType: text('invoice_type').notNull().default('tax-invoice'),
packages/db/src/schema/sales.ts:43:    number: text('number').notNull(),
packages/db/src/schema/sales.ts:44:    invoiceDate: date('invoice_date').notNull(),
packages/db/src/schema/sales.ts:45:    dueDate: date('due_date'),
packages/db/src/schema/sales.ts:46:    status: text('status').notNull().default('unpaid'), // unpaid | partial | paid | cancelled
packages/db/src/schema/sales.ts:47:    currency: text('currency').notNull().default('INR'),
packages/db/src/schema/sales.ts:48:    placeOfSupply: text('place_of_supply').notNull().default(''),
packages/db/src/schema/sales.ts:49:    subtotal: money('subtotal').notNull().default(0),
packages/db/src/schema/sales.ts:50:    taxableAmount: money('taxable_amount').notNull().default(0),
packages/db/src/schema/sales.ts:51:    cgst: money('cgst').notNull().default(0),
packages/db/src/schema/sales.ts:52:    sgst: money('sgst').notNull().default(0),
packages/db/src/schema/sales.ts:53:    igst: money('igst').notNull().default(0),
packages/db/src/schema/sales.ts:54:    cess: money('cess').notNull().default(0),
packages/db/src/schema/sales.ts:55:    totalTax: money('total_tax').notNull().default(0),
packages/db/src/schema/sales.ts:56:    total: money('total').notNull().default(0),
packages/db/src/schema/sales.ts:57:    paidAmount: money('paid_amount').notNull().default(0),
packages/db/src/schema/sales.ts:58:    generatedFromId: uuid('generated_from_id'),
packages/db/src/schema/sales.ts:60:    salesmanId: uuid('salesman_id'),
packages/db/src/schema/sales.ts:62:    createdBy: text('created_by'),
packages/db/src/schema/sales.ts:63:    cancelledAt: date('cancelled_at'),
packages/db/src/schema/sales.ts:65:    data: jsonb('data').notNull().default({}),
packages/db/src/schema/sales.ts:75:      columns: [t.orgId, t.businessId],
packages/db/src/schema/sales.ts:76:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/sales.ts:82:export const invoiceLines = pgTable(
packages/db/src/schema/sales.ts:86:    invoiceId: uuid('invoice_id').notNull(),
packages/db/src/schema/sales.ts:87:    position: integer('position').notNull().default(0),
packages/db/src/schema/sales.ts:88:    itemId: uuid('item_id'),
packages/db/src/schema/sales.ts:89:    name: text('name').notNull(),
packages/db/src/schema/sales.ts:90:    description: text('description').notNull().default(''),
packages/db/src/schema/sales.ts:91:    hsn: text('hsn').notNull().default(''),
packages/db/src/schema/sales.ts:92:    unit: text('unit').notNull().default('PCS'),
packages/db/src/schema/sales.ts:93:    quantity: qty('quantity').notNull().default(1),
packages/db/src/schema/sales.ts:94:    rate: money('rate').notNull().default(0),
packages/db/src/schema/sales.ts:95:    discount: money('discount').notNull().default(0),
packages/db/src/schema/sales.ts:96:    taxPercent: money('tax_percent').notNull().default(0),
packages/db/src/schema/sales.ts:97:    cessPercent: money('cess_percent').notNull().default(0),
packages/db/src/schema/sales.ts:98:    taxableAmount: money('taxable_amount').notNull().default(0),
packages/db/src/schema/sales.ts:99:    taxAmount: money('tax_amount').notNull().default(0),
packages/db/src/schema/sales.ts:100:    lineTotal: money('line_total').notNull().default(0),
packages/db/src/schema/sales.ts:101:    extra: jsonb('extra').notNull().default({}),
packages/db/src/schema/incomeTax.ts:21:export const taxpayerProfiles = pgTable(
packages/db/src/schema/incomeTax.ts:25:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/incomeTax.ts:26:    pan: text('pan').notNull(),
packages/db/src/schema/incomeTax.ts:27:    firstName: text('first_name').notNull().default(''),
packages/db/src/schema/incomeTax.ts:28:    middleName: text('middle_name').notNull().default(''),
packages/db/src/schema/incomeTax.ts:29:    surname: text('surname').notNull(),
packages/db/src/schema/incomeTax.ts:30:    fatherName: text('father_name').notNull(),
packages/db/src/schema/incomeTax.ts:31:    dob: date('dob').notNull(),
packages/db/src/schema/incomeTax.ts:32:    residenceNo: text('residence_no').notNull().default(''),
packages/db/src/schema/incomeTax.ts:33:    residenceName: text('residence_name').notNull().default(''),
packages/db/src/schema/incomeTax.ts:34:    roadOrStreet: text('road_or_street').notNull().default(''),
packages/db/src/schema/incomeTax.ts:35:    locality: text('locality').notNull().default(''),
packages/db/src/schema/incomeTax.ts:36:    city: text('city').notNull().default(''),
packages/db/src/schema/incomeTax.ts:37:    stateCode: text('state_code').notNull().default(''),
packages/db/src/schema/incomeTax.ts:38:    pinCode: text('pin_code').notNull().default(''),
packages/db/src/schema/incomeTax.ts:39:    mobile: text('mobile').notNull().default(''),
packages/db/src/schema/incomeTax.ts:40:    email: text('email').notNull().default(''),
packages/db/src/schema/incomeTax.ts:42:    aadhaarSealed: text('aadhaar_sealed').notNull().default(''),
packages/db/src/schema/incomeTax.ts:44:    employerCategory: text('employer_category').notNull().default('NA'),
packages/db/src/schema/incomeTax.ts:45:    place: text('place').notNull().default(''),
packages/db/src/schema/incomeTax.ts:47:    bankAccounts: jsonb('bank_accounts').notNull().default([]),
packages/db/src/schema/incomeTax.ts:49:    form10Iea: jsonb('form_10iea'),
packages/db/src/schema/incomeTax.ts:53:      columns: [t.orgId, t.businessId],
packages/db/src/schema/incomeTax.ts:54:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/incomeTax.ts:63:export const itrDrafts = pgTable(
packages/db/src/schema/incomeTax.ts:67:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/incomeTax.ts:69:    fy: text('fy').notNull(),
packages/db/src/schema/incomeTax.ts:70:    data: jsonb('data').notNull().default({}),
packages/db/src/schema/incomeTax.ts:71:    updatedBy: text('updated_by').notNull().default(''),
packages/db/src/schema/incomeTax.ts:75:      columns: [t.orgId, t.businessId],
packages/db/src/schema/incomeTax.ts:76:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/incomeTax.ts:85:export const taxChallans = pgTable(
packages/db/src/schema/incomeTax.ts:89:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/incomeTax.ts:91:    fy: text('fy').notNull(),
packages/db/src/schema/incomeTax.ts:92:    bsrCode: text('bsr_code').notNull(),
packages/db/src/schema/incomeTax.ts:93:    challanDate: date('challan_date').notNull(),
packages/db/src/schema/incomeTax.ts:94:    serialNo: integer('serial_no').notNull(),
packages/db/src/schema/incomeTax.ts:95:    amount: money('amount').notNull(),
packages/db/src/schema/incomeTax.ts:96:    note: text('note').notNull().default(''),
packages/db/src/schema/incomeTax.ts:100:      columns: [t.orgId, t.businessId],
packages/db/src/schema/incomeTax.ts:101:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/incomeTax.ts:111:export const aisImports = pgTable(
packages/db/src/schema/incomeTax.ts:115:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/incomeTax.ts:116:    fy: text('fy').notNull(),
packages/db/src/schema/incomeTax.ts:118:    kind: text('kind').notNull(),
packages/db/src/schema/incomeTax.ts:119:    fileName: text('file_name').notNull().default(''),
packages/db/src/schema/incomeTax.ts:120:    rows: jsonb('rows').notNull().default([]),
packages/db/src/schema/incomeTax.ts:121:    importedBy: text('imported_by').notNull().default(''),
packages/db/src/schema/incomeTax.ts:125:      columns: [t.orgId, t.businessId],
packages/db/src/schema/incomeTax.ts:126:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/recurring.ts:16:export const recurringSchedules = pgTable(
packages/db/src/schema/recurring.ts:20:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/recurring.ts:21:    partyId: uuid('party_id'),
packages/db/src/schema/recurring.ts:22:    name: text('name').notNull(),
packages/db/src/schema/recurring.ts:23:    invoiceType: text('invoice_type').notNull().default('tax-invoice'),
packages/db/src/schema/recurring.ts:24:    frequency: text('frequency').notNull().default('monthly'), // weekly | monthly | quarterly | yearly
packages/db/src/schema/recurring.ts:25:    interval: integer('interval').notNull().default(1),
packages/db/src/schema/recurring.ts:26:    anchorDay: integer('anchor_day'),
packages/db/src/schema/recurring.ts:27:    nextDate: date('next_date').notNull(),
packages/db/src/schema/recurring.ts:28:    endMode: text('end_mode').notNull().default('never'), // never | onDate | afterN
packages/db/src/schema/recurring.ts:29:    endDate: date('end_date'),
packages/db/src/schema/recurring.ts:30:    maxOccurrences: integer('max_occurrences'),
packages/db/src/schema/recurring.ts:31:    occurrencesCreated: integer('occurrences_created').notNull().default(0),
packages/db/src/schema/recurring.ts:32:    lastGenerated: date('last_generated'),
packages/db/src/schema/recurring.ts:33:    dueDays: integer('due_days'),
packages/db/src/schema/recurring.ts:34:    active: boolean('active').notNull().default(true),
packages/db/src/schema/recurring.ts:36:    template: jsonb('template').notNull().default({}),
packages/db/src/schema/recurring.ts:40:      columns: [t.orgId, t.businessId],
packages/db/src/schema/recurring.ts:41:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/recurring.ts:47:export const termsTemplates = pgTable('terms_templates', {
packages/db/src/schema/recurring.ts:49:  name: text('name').notNull(),
packages/db/src/schema/recurring.ts:50:  content: text('content').notNull().default(''),
packages/db/src/schema/recurring.ts:51:  isDefault: boolean('is_default').notNull().default(false),
packages/db/src/schema/staff.ts:5:export const staff = pgTable(
packages/db/src/schema/staff.ts:9:    name: text('name').notNull(),
packages/db/src/schema/staff.ts:10:    phone: text('phone').notNull().default(''),
packages/db/src/schema/staff.ts:11:    userId: text('user_id'),
packages/db/src/schema/staff.ts:12:    commissionPct: numeric('commission_pct', { precision: 5, scale: 2, mode: 'number' })
packages/db/src/schema/staff.ts:15:    monthlyTarget: money('monthly_target').notNull().default(0),
packages/db/src/schema/staff.ts:16:    active: boolean('active').notNull().default(true),
packages/db/src/schema/payments.ts:10:export const payments = pgTable(
packages/db/src/schema/payments.ts:14:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/payments.ts:15:    partyId: uuid('party_id').notNull(),
packages/db/src/schema/payments.ts:16:    amount: money('amount').notNull(),
packages/db/src/schema/payments.ts:17:    mode: text('mode').notNull().default('cash'), // cash | upi | bank | cheque | card | other
packages/db/src/schema/payments.ts:18:    paymentDate: date('payment_date').notNull(),
packages/db/src/schema/payments.ts:19:    reference: text('reference').notNull().default(''),
packages/db/src/schema/payments.ts:20:    notes: text('notes').notNull().default(''),
packages/db/src/schema/payments.ts:23:    direction: text('direction').notNull().default('in'),
packages/db/src/schema/payments.ts:25:    accountId: uuid('account_id'),
packages/db/src/schema/payments.ts:26:    chequeDate: date('cheque_date'),
packages/db/src/schema/payments.ts:28:    discountAmount: money('discount_amount').notNull().default(0),
packages/db/src/schema/payments.ts:29:    tdsAmount: money('tds_amount').notNull().default(0),
packages/db/src/schema/payments.ts:31:    source: text('source').notNull().default('receipt'),
packages/db/src/schema/payments.ts:33:    tdsSection: text('tds_section'),
packages/db/src/schema/payments.ts:35:    purchaseId: uuid('purchase_id'),
packages/db/src/schema/payments.ts:37:    purchaseOrderId: uuid('purchase_order_id'),
packages/db/src/schema/payments.ts:39:    invoiceId: uuid('invoice_id'),
packages/db/src/schema/payments.ts:41:    number: text('number').notNull().default(''),
packages/db/src/schema/payments.ts:45:      columns: [t.orgId, t.businessId],
packages/db/src/schema/payments.ts:46:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/payments.ts:54:      columns: [t.orgId, t.purchaseId],
packages/db/src/schema/payments.ts:55:      foreignColumns: [purchases.orgId, purchases.id],
packages/db/src/schema/payments.ts:58:      columns: [t.orgId, t.purchaseOrderId],
packages/db/src/schema/payments.ts:59:      foreignColumns: [purchaseOrders.orgId, purchaseOrders.id],
packages/db/src/schema/payments.ts:65:export const paymentAllocations = pgTable(
packages/db/src/schema/payments.ts:69:    paymentId: uuid('payment_id').notNull(),
packages/db/src/schema/payments.ts:71:    invoiceId: uuid('invoice_id'),
packages/db/src/schema/payments.ts:73:    purchaseId: uuid('purchase_id'),
packages/db/src/schema/payments.ts:74:    amount: money('amount').notNull(),
packages/db/src/schema/payments.ts:81:      columns: [t.orgId, t.purchaseId],
packages/db/src/schema/payments.ts:82:      foreignColumns: [purchases.orgId, purchases.id],
packages/db/src/schema/auth.ts:23:export const user = pgTable('user', {
packages/db/src/schema/auth.ts:24:  id: text('id').primaryKey(),
packages/db/src/schema/auth.ts:25:  name: text('name').notNull(),
packages/db/src/schema/auth.ts:26:  email: text('email').notNull().unique(),
packages/db/src/schema/auth.ts:27:  emailVerified: boolean('email_verified').notNull().default(false),
packages/db/src/schema/auth.ts:28:  image: text('image'),
packages/db/src/schema/auth.ts:29:  phoneNumber: text('phone_number').unique(),
packages/db/src/schema/auth.ts:30:  phoneNumberVerified: boolean('phone_number_verified').notNull().default(false),
packages/db/src/schema/auth.ts:31:  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
packages/db/src/schema/auth.ts:32:  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:33:  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:36:export const session = pgTable(
packages/db/src/schema/auth.ts:39:    id: text('id').primaryKey(),
packages/db/src/schema/auth.ts:40:    token: text('token').notNull().unique(),
packages/db/src/schema/auth.ts:41:    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
packages/db/src/schema/auth.ts:42:    ipAddress: text('ip_address'),
packages/db/src/schema/auth.ts:43:    userAgent: text('user_agent'),
packages/db/src/schema/auth.ts:44:    userId: text('user_id')
packages/db/src/schema/auth.ts:47:    activeOrganizationId: uuid('active_organization_id'),
packages/db/src/schema/auth.ts:48:    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:49:    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:54:export const account = pgTable(
packages/db/src/schema/auth.ts:57:    id: text('id').primaryKey(),
packages/db/src/schema/auth.ts:58:    accountId: text('account_id').notNull(),
packages/db/src/schema/auth.ts:59:    providerId: text('provider_id').notNull(),
packages/db/src/schema/auth.ts:60:    userId: text('user_id')
packages/db/src/schema/auth.ts:63:    accessToken: text('access_token'),
packages/db/src/schema/auth.ts:64:    refreshToken: text('refresh_token'),
packages/db/src/schema/auth.ts:65:    idToken: text('id_token'),
packages/db/src/schema/auth.ts:66:    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
packages/db/src/schema/auth.ts:67:    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
packages/db/src/schema/auth.ts:68:    scope: text('scope'),
packages/db/src/schema/auth.ts:69:    password: text('password'),
packages/db/src/schema/auth.ts:70:    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:71:    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:76:export const verification = pgTable('verification', {
packages/db/src/schema/auth.ts:77:  id: text('id').primaryKey(),
packages/db/src/schema/auth.ts:78:  identifier: text('identifier').notNull(),
packages/db/src/schema/auth.ts:79:  value: text('value').notNull(),
packages/db/src/schema/auth.ts:80:  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
packages/db/src/schema/auth.ts:81:  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:82:  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:85:export const twoFactor = pgTable(
packages/db/src/schema/auth.ts:88:    id: text('id').primaryKey(),
packages/db/src/schema/auth.ts:89:    secret: text('secret').notNull(),
packages/db/src/schema/auth.ts:90:    backupCodes: text('backup_codes').notNull(),
packages/db/src/schema/auth.ts:91:    verified: boolean('verified').notNull().default(true),
packages/db/src/schema/auth.ts:92:    failedVerificationCount: integer('failed_verification_count').notNull().default(0),
packages/db/src/schema/auth.ts:93:    lockedUntil: timestamp('locked_until', { withTimezone: true }),
packages/db/src/schema/auth.ts:94:    userId: text('user_id')
packages/db/src/schema/auth.ts:101:export const member = pgTable(
packages/db/src/schema/auth.ts:104:    id: text('id').primaryKey(),
packages/db/src/schema/auth.ts:105:    organizationId: uuid('organization_id')
packages/db/src/schema/auth.ts:108:    userId: text('user_id')
packages/db/src/schema/auth.ts:112:    role: text('role').notNull().default('viewer'),
packages/db/src/schema/auth.ts:114:    dataFrom: date('data_from'),
packages/db/src/schema/auth.ts:115:    dataTo: date('data_to'),
packages/db/src/schema/auth.ts:116:    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:124:export const invitation = pgTable(
packages/db/src/schema/auth.ts:127:    id: text('id').primaryKey(),
packages/db/src/schema/auth.ts:128:    organizationId: uuid('organization_id')
packages/db/src/schema/auth.ts:132:    email: text('email').notNull().default(''),
packages/db/src/schema/auth.ts:133:    phone: text('phone'),
packages/db/src/schema/auth.ts:134:    role: text('role').notNull().default('viewer'),
packages/db/src/schema/auth.ts:135:    businessIds: jsonb('business_ids').notNull().default([]),
packages/db/src/schema/auth.ts:136:    dataFrom: date('data_from'),
packages/db/src/schema/auth.ts:137:    dataTo: date('data_to'),
packages/db/src/schema/auth.ts:138:    status: text('status').notNull().default('pending'), // pending | accepted | revoked
packages/db/src/schema/auth.ts:139:    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
packages/db/src/schema/auth.ts:140:    inviterId: text('inviter_id')
packages/db/src/schema/auth.ts:143:    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:149:export const userDevices = pgTable(
packages/db/src/schema/auth.ts:152:    id: uuid('id').primaryKey().defaultRandom(),
packages/db/src/schema/auth.ts:153:    userId: text('user_id')
packages/db/src/schema/auth.ts:156:    fingerprint: text('fingerprint').notNull(),
packages/db/src/schema/auth.ts:157:    label: text('label').notNull().default(''),
packages/db/src/schema/auth.ts:158:    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:159:    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:165:export const memberBusinesses = pgTable(
packages/db/src/schema/auth.ts:169:    memberId: text('member_id')
packages/db/src/schema/auth.ts:172:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/auth.ts:177:      columns: [t.orgId, t.businessId],
packages/db/src/schema/auth.ts:178:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/auth.ts:184:export const subscriptions = pgTable('subscriptions', {
packages/db/src/schema/auth.ts:186:  plan: text('plan').notNull().default('trial'),
packages/db/src/schema/auth.ts:187:  status: text('status').notNull().default('trialing'), // pending | trialing | active | past_due | canceled
packages/db/src/schema/auth.ts:188:  trialEndsAt: timestamp('trial_ends_at', { withTimezone: true }),
packages/db/src/schema/auth.ts:190:  startedAt: timestamp('started_at', { withTimezone: true }),
packages/db/src/schema/auth.ts:191:  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
packages/db/src/schema/auth.ts:193:  provider: text('provider'),
packages/db/src/schema/auth.ts:194:  providerSubscriptionId: text('provider_subscription_id'),
packages/db/src/schema/auth.ts:195:  billingInterval: text('billing_interval'),
packages/db/src/schema/auth.ts:197:  replacesSubscriptionId: text('replaces_subscription_id'),
packages/db/src/schema/auth.ts:199:  notices: jsonb('notices').$type<string[]>().notNull().default([]),
packages/db/src/schema/auth.ts:203:export const subscriptionInvoices = pgTable(
packages/db/src/schema/auth.ts:206:    id: uuid('id').primaryKey().defaultRandom(),
packages/db/src/schema/auth.ts:207:    orgId: uuid('org_id').notNull(),
packages/db/src/schema/auth.ts:208:    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:210:    number: text('number').notNull(),
packages/db/src/schema/auth.ts:211:    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
packages/db/src/schema/auth.ts:212:    plan: text('plan').notNull(),
packages/db/src/schema/auth.ts:213:    interval: text('interval').notNull(),
packages/db/src/schema/auth.ts:214:    periodStart: timestamp('period_start', { withTimezone: true }),
packages/db/src/schema/auth.ts:215:    periodEnd: timestamp('period_end', { withTimezone: true }),
packages/db/src/schema/auth.ts:217:    providerPaymentId: text('provider_payment_id').notNull(),
packages/db/src/schema/auth.ts:218:    taxable: numeric('taxable', { precision: 14, scale: 2, mode: 'number' }).notNull(),
packages/db/src/schema/auth.ts:219:    cgst: numeric('cgst', { precision: 14, scale: 2, mode: 'number' }).notNull().default(0),
packages/db/src/schema/auth.ts:220:    sgst: numeric('sgst', { precision: 14, scale: 2, mode: 'number' }).notNull().default(0),
packages/db/src/schema/auth.ts:221:    igst: numeric('igst', { precision: 14, scale: 2, mode: 'number' }).notNull().default(0),
packages/db/src/schema/auth.ts:222:    total: numeric('total', { precision: 14, scale: 2, mode: 'number' }).notNull(),
packages/db/src/schema/auth.ts:224:    buyer: jsonb('buyer').$type<Record<string, string>>().notNull(),
packages/db/src/schema/auth.ts:225:    seller: jsonb('seller').$type<Record<string, string>>().notNull(),
packages/db/src/schema/pos.ts:15:export const loyaltyPoints = pgTable(
packages/db/src/schema/pos.ts:19:    businessId: uuid('business_id').notNull(),
packages/db/src/schema/pos.ts:20:    partyId: uuid('party_id').notNull(),
packages/db/src/schema/pos.ts:21:    invoiceId: uuid('invoice_id').notNull(),
packages/db/src/schema/pos.ts:23:    kind: text('kind').notNull(),
packages/db/src/schema/pos.ts:25:    points: money('points').notNull(),
packages/db/src/schema/pos.ts:27:    value: money('value').notNull().default(0),
packages/db/src/schema/pos.ts:31:      columns: [t.orgId, t.businessId],
packages/db/src/schema/pos.ts:32:      foreignColumns: [businesses.orgId, businesses.id],
packages/db/src/schema/parties.ts:21:export const partyGroups = pgTable(
packages/db/src/schema/parties.ts:25:    name: text('name').notNull(),
packages/db/src/schema/parties.ts:26:    parentId: uuid('parent_id'),
packages/db/src/schema/parties.ts:39:export const parties = pgTable(
packages/db/src/schema/parties.ts:43:    kind: text('kind').notNull().default('customer'), // customer | supplier | both
packages/db/src/schema/parties.ts:44:    name: text('name').notNull(),
packages/db/src/schema/parties.ts:45:    gstin: text('gstin'),
packages/db/src/schema/parties.ts:46:    pan: text('pan'),
packages/db/src/schema/parties.ts:47:    address: text('address').notNull().default(''),
packages/db/src/schema/parties.ts:48:    city: text('city').notNull().default(''),
packages/db/src/schema/parties.ts:49:    pin: text('pin').notNull().default(''),
packages/db/src/schema/parties.ts:50:    state: text('state').notNull().default(''),
packages/db/src/schema/parties.ts:51:    country: text('country').notNull().default('India'),
packages/db/src/schema/parties.ts:52:    email: text('email').notNull().default(''),
packages/db/src/schema/parties.ts:53:    phone: text('phone').notNull().default(''),
packages/db/src/schema/parties.ts:54:    isSez: boolean('is_sez').notNull().default(false),
packages/db/src/schema/parties.ts:55:    openingBalance: money('opening_balance').notNull().default(0),
packages/db/src/schema/parties.ts:56:    groupId: uuid('group_id'),
packages/db/src/schema/parties.ts:58:    creditLimit: money('credit_limit'),
packages/db/src/schema/parties.ts:59:    creditMode: text('credit_mode').notNull().default('none'),
packages/db/src/schema/parties.ts:61:    doNotMessage: boolean('do_not_message').notNull().default(false),
packages/db/src/schema/parties.ts:63:    msme: boolean('msme').notNull().default(false),
packages/db/src/schema/parties.ts:64:    msmeAgreedDays: integer('msme_agreed_days'),
packages/db/src/schema/parties.ts:65:    extra: jsonb('extra').notNull().default({}),
packages/db/src/schema/parties.ts:72:      columns: [t.orgId, t.groupId],
packages/db/src/schema/parties.ts:73:      foreignColumns: [partyGroups.orgId, partyGroups.id],
```

## Appendix D. Static button-source index

This index records matching opening `<button` and `<Button` lines in `apps/web/src`, with source paths and line numbers. Literal text, accessible names and handlers on the same line are included where present. A match is not proof the control is visible or functional. Labels/handlers on following lines, custom components, links acting as buttons, generated controls, conditionals and localized text are not completely captured; read surrounding source and the target UI contracts above. No button interactions were tested.

```text
apps/web/src/app/UnassignedBanner.jsx:72:      <button type="button" className="btn" onClick={handleClick} style={{ fontSize: '0.85rem' }}>
apps/web/src/app/BusinessNameField.jsx:31:        <button type="button" className="vy-biz-dot" onClick={onSetup} aria-label="Finish setting up your business profile" title="Finish setting up your business profile" />
apps/web/src/app/BusinessNameField.jsx:34:        <button type="button" className="vy-biz-name" onClick={onEdit} title="Edit business profile">
apps/web/src/app/CompanySwitcher.jsx:49:            <button key={bp.id || bp.businessName} type="button" role="menuitem" className="vy-company-item" aria-current={same(bp) || undefined} onClick={() => pick(() => handleSwitchProfile(bp))}>
apps/web/src/app/CompanySwitcher.jsx:55:            <button key={b.id} type="button" role="menuitem" className="vy-company-item" onClick={() => pick(() => handleSwitchBranch(b))}>
apps/web/src/app/CompanySwitcher.jsx:62:            <button type="button" role="menuitem" className="vy-company-item" onClick={() => pick(onAddBranch)}>
apps/web/src/app/CompanySwitcher.jsx:66:          <button type="button" role="menuitem" className="vy-company-item" onClick={() => pick(onManage)}>
apps/web/src/app/CompanySwitcher.jsx:71:      <button type="button" className="vy-company-btn" aria-haspopup="menu" aria-expanded={open} title={name} onClick={() => setOpen((o) => !o)}>
apps/web/src/app/VyTopBar.jsx:54:      <button type="button" className="ui-icon-btn vy-topbar-menu" onClick={onOpenMenu} aria-label="Open menu">
apps/web/src/app/VyTopBar.jsx:73:          <button type="button" className="ui-btn ui-btn-primary ui-btn-sm" onClick={onNew} title={`${newLabel} (Alt+N)`}>
apps/web/src/app/VyTopBar.jsx:80:          <button type="button" className="ui-icon-btn" onClick={onBell} aria-label={notifTotal ? `Notifications, ${notifTotal} new` : 'Notifications'} title="Notifications">
apps/web/src/app/VyTopBar.jsx:85:        <button type="button" className="ui-icon-btn" onClick={() => onGo('/settings')} aria-label="Settings" title="Settings">
apps/web/src/app/TopBar.jsx:117:          <button type="button" className="btn btn-primary topbar-new" onClick={onNewInvoice}>
apps/web/src/app/ShortcutsHelp.jsx:33:          <button className="icon-btn" onClick={() => onClose()} title="Close">
apps/web/src/app/nav/VySidebar.jsx:70:        <button type="button" className="vy-search" onClick={onOpenAnything} title="Open Anything (Ctrl+F)">
apps/web/src/app/nav/NavItem.jsx:56:      <button type="button" className="vy-item" aria-expanded={open} aria-controls={`nav-${entry.id}`} title={label} onClick={() => onToggle(entry.id)}>
apps/web/src/app/NotificationBell.jsx:49:            <button className="icon-btn" onClick={() => onClose()} title="Close">
apps/web/src/features/accounting/VerifyData.jsx:56:        <button className="btn btn-secondary" style={{ marginLeft: 'auto' }} onClick={run} disabled={busy}><RefreshCw size={14} /> {busy ? 'Running…' : 'Run again'}</button>
apps/web/src/features/accounting/VerifyData.jsx:67:                {c.count > 0 && <button className="btn btn-secondary" style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }} onClick={() => setOpen(open === c.id ? null : c.id)}>{open === c.id ? 'Hide' : 'View'}</button>}
apps/web/src/features/accounting/VerifyData.jsx:68:                {c.count > 0 && c.fix && <Can do="accounting:manage"><button className="btn btn-primary" style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }} onClick={() => fix(c)}>Fix automatically</button></Can>}
apps/web/src/features/accounting/AccountingPage.jsx:80:          <EmptyState title="The ledger is off" hint="Turn it on in Ledger setup to see accounts, the ledger, the trial balance and journals." action={<button className="btn btn-primary" onClick={() => navigate('/accounting/setup')}>Go to Ledger setup</button>} />
apps/web/src/features/accounting/AccountingPage.jsx:146:            <button className="btn btn-secondary" onClick={() => run(true)} disabled={busy}>Step 1 · Run check (no changes)</button>
apps/web/src/features/accounting/AccountingPage.jsx:147:            <button className="btn btn-primary" onClick={() => enable(false)} disabled={busy || !check || check.problems.length > 0 || check.diffs.length > 0}>
apps/web/src/features/accounting/AccountingPage.jsx:164:                <Can do="accounting:manage"><button className="btn btn-secondary" style={{ marginTop: 8 }} onClick={() => enable(true)}>Turn on anyway…</button></Can>
apps/web/src/features/accounting/AccountingPage.jsx:181:            <Can do="accounting:manage"><button className="btn btn-primary" onClick={() => saveLockBody({})}>Save</button></Can>
apps/web/src/features/accounting/AccountingPage.jsx:196:                <td><Can do="accounting:manage"><button className="btn btn-secondary" style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }} onClick={() => toggleYear(y)}>{y.status === 'open' ? 'Close year' : 'Reopen'}</button></Can></td>
apps/web/src/features/accounting/AccountingPage.jsx:235:        <Can do="accounting:manage"><button className="btn btn-primary" onClick={() => setForm({ name: '', group: 'Indirect expense', kind: 'asset', code: '', opening: '', side: 'Dr', date: localToday() })}><Plus size={16} /> Add Account</button></Can>
apps/web/src/features/accounting/AccountingPage.jsx:248:                      {!a.system && <button className="btn btn-secondary" style={{ padding: '0.15rem 0.5rem', fontSize: '0.75rem' }} onClick={() => toggle(a)}>{a.active ? 'Switch off' : 'Switch on'}</button>}
apps/web/src/features/accounting/AccountingPage.jsx:249:                      {!a.system && <button className="icon-btn icon-btn-red" aria-label={`Delete ${a.name}`} onClick={() => remove(a)}><Trash2 size={14} /></button>}
apps/web/src/features/accounting/AccountingPage.jsx:270:            <div className="flex gap-2 justify-end mt-4"><button className="btn btn-secondary" onClick={() => setForm(null)}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={!form.name.trim()}>Save</button></div>
apps/web/src/features/accounting/AccountingPage.jsx:317:                      <td>{refLink(e.refType) ? <button className="btn btn-secondary" style={{ padding: '0.1rem 0.45rem', fontSize: '0.72rem' }} onClick={() => navigate(refLink(e.refType))}>{e.refType}</button> : e.refType}</td>
apps/web/src/features/accounting/AccountingPage.jsx:382:        <Can do="journal:write"><button className="btn btn-primary" onClick={() => setForm({ date: localToday(), narration: '', rows: [blankRow(), blankRow()] })}><Plus size={16} /> New Journal Voucher</button></Can>
apps/web/src/features/accounting/AccountingPage.jsx:396:                      <button className="btn btn-secondary" style={{ padding: '0.15rem 0.5rem', fontSize: '0.75rem' }} onClick={() => setForm({ id: j.id, number: j.number, date: j.date, narration: j.narration, rows: j.rows.map((r) => ({ accountId: r.accountId, debit: r.debit || '', credit: r.credit || '' })) })}>Edit</button>
apps/web/src/features/accounting/AccountingPage.jsx:397:                      <button className="icon-btn icon-btn-red" aria-label={`Delete ${j.number}`} onClick={() => remove(j)}><Trash2 size={14} /></button>
apps/web/src/features/accounting/AccountingPage.jsx:422:                    <td>{form.rows.length > 2 && <button className="icon-btn icon-btn-red" aria-label={`Remove row ${i + 1}`} onClick={() => setForm({ ...form, rows: form.rows.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>}</td>
apps/web/src/features/accounting/AccountingPage.jsx:428:              <button className="btn btn-secondary" onClick={() => setForm({ ...form, rows: [...form.rows, blankRow()] })}><Plus size={14} /> Add row</button>
apps/web/src/features/accounting/AccountingPage.jsx:434:            <div className="flex gap-2 justify-end mt-4"><button className="btn btn-secondary" onClick={() => setForm(null)}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={!st.ok}>Save</button></div>
apps/web/src/features/settings/SettingsDataTab.jsx:97:          <button type="button" className="btn btn-primary" onClick={() => setShowExportModal(true)}><Download size={18} /> Export Backup…</button>
apps/web/src/features/settings/SettingsDataTab.jsx:98:          <button type="button" className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}><Upload size={18} /> Import Backup…</button>
apps/web/src/features/settings/SettingsDataTab.jsx:112:              <button type="button" className="btn btn-secondary" onClick={() => exportToggleAll(true)} style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }}>Select all</button>
apps/web/src/features/settings/SettingsDataTab.jsx:113:              <button type="button" className="btn btn-secondary" onClick={() => exportToggleAll(false)} style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }}>Clear all</button>
apps/web/src/features/settings/SettingsDataTab.jsx:128:              <button type="button" className="btn btn-secondary" onClick={() => setShowExportModal(false)}>Cancel</button>
apps/web/src/features/settings/SettingsDataTab.jsx:129:              <button type="button" className="btn btn-primary" onClick={runExport} disabled={!Object.values(exportSel).some(Boolean)}>
apps/web/src/features/settings/SettingsDataTab.jsx:155:              <button type="button" className="btn btn-secondary" onClick={() => importToggleAll(true)} style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }}>Select all (with data)</button>
apps/web/src/features/settings/SettingsDataTab.jsx:156:              <button type="button" className="btn btn-secondary" onClick={() => importToggleAll(false)} style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }}>Clear all</button>
apps/web/src/features/settings/SettingsDataTab.jsx:176:              <button type="button" className="btn btn-secondary" onClick={() => setShowImportModal(false)}>Cancel</button>
apps/web/src/features/settings/SettingsDataTab.jsx:177:              <button type="button" className="btn btn-primary" onClick={runImport} disabled={!Object.values(importSel).some(Boolean)}>
apps/web/src/features/settings/SettingsDataTab.jsx:264:                <button className="btn btn-secondary" style={{ fontSize: '0.7rem', padding: '0.2rem 0.4rem' }}
apps/web/src/features/settings/SettingsDataTab.jsx:266:                <button className="btn btn-secondary" style={{ fontSize: '0.7rem', padding: '0.2rem 0.4rem', color: '#dc2626', borderColor: '#fca5a5' }}
apps/web/src/features/settings/SettingsCompanySection.jsx:140:          <button type="submit" className="btn btn-primary" disabled={saving}>
apps/web/src/features/settings/SettingsCompanySection.jsx:292:                <button type="button" className="btn btn-primary" onClick={openAddAccount}>
apps/web/src/features/settings/SettingsCompanySection.jsx:304:                      <button type="button" className="btn btn-secondary" onClick={importLegacyAsAccount} style={{ fontSize: '0.78rem', padding: '0.3rem 0.7rem' }}>
apps/web/src/features/settings/SettingsCompanySection.jsx:342:                          <button type="button" className="icon-btn" onClick={() => markDefault(a)} title="Set as default">⭐</button>
apps/web/src/features/settings/SettingsCompanySection.jsx:344:                        <button type="button" className="icon-btn" onClick={() => moveAccountIdx(idx, -1)} disabled={idx === 0} title="Move up">↑</button>
apps/web/src/features/settings/SettingsCompanySection.jsx:345:                        <button type="button" className="icon-btn" onClick={() => moveAccountIdx(idx, 1)} disabled={idx === accounts.length - 1} title="Move down">↓</button>
apps/web/src/features/settings/SettingsCompanySection.jsx:346:                        <button type="button" className="icon-btn" onClick={() => toggleAccountActive(a)} title={a.isActive === false ? 'Activate' : 'Deactivate'}>
apps/web/src/features/settings/SettingsCompanySection.jsx:349:                        <button type="button" className="icon-btn icon-btn-blue" onClick={() => openEditAccount(a)} title="Edit"><Edit3 size={15} /></button>
apps/web/src/features/settings/SettingsCompanySection.jsx:350:                        <button type="button" className="icon-btn icon-btn-red" onClick={() => removeAccount(a)} title="Delete"><Trash2 size={15} /></button>
apps/web/src/features/settings/SettingsCompanySection.jsx:454:                      <button type="button" className="btn btn-secondary" onClick={cancelAccount}>Cancel</button>
apps/web/src/features/settings/SettingsCompanySection.jsx:455:                      <button type="button" className="btn btn-primary" onClick={saveAccountForm}>
apps/web/src/features/settings/SettingsCompanySection.jsx:570:                    <button type="button" className="icon-btn icon-btn-red upload-remove" onClick={() => removeImage('logo')}><Trash2 size={14} /></button>
apps/web/src/features/settings/SettingsCompanySection.jsx:581:                  <button type="button" className="upload-change-btn" onClick={() => logoInputRef.current?.click()}>Change Logo</button>
apps/web/src/features/settings/SettingsCompanySection.jsx:584:                <button type="button" className="upload-btn" onClick={() => logoInputRef.current?.click()}>
apps/web/src/features/settings/SettingsCompanySection.jsx:598:                    <button type="button" className="icon-btn icon-btn-red upload-remove" onClick={() => removeImage('signature')}><Trash2 size={14} /></button>
apps/web/src/features/settings/SettingsCompanySection.jsx:609:                  <button type="button" className="upload-change-btn" onClick={() => sigInputRef.current?.click()}>Change Signature</button>
apps/web/src/features/settings/SettingsCompanySection.jsx:612:                <button type="button" className="upload-btn" onClick={() => sigInputRef.current?.click()}>
apps/web/src/features/settings/SettingsCompanySection.jsx:626:                    <button type="button" className="icon-btn icon-btn-red upload-remove" onClick={() => removeImage('stamp')}><Trash2 size={14} /></button>
apps/web/src/features/settings/SettingsCompanySection.jsx:637:                  <button type="button" className="upload-change-btn" onClick={() => stampInputRef.current?.click()}>Change Stamp</button>
apps/web/src/features/settings/SettingsCompanySection.jsx:640:                <button type="button" className="upload-btn" onClick={() => stampInputRef.current?.click()}>
apps/web/src/features/settings/security/SecurityPage.jsx:58:            <button className="btn btn-primary" disabled={!password || start.isPending} onClick={() => start.mutate()}>Turn on</button>
apps/web/src/features/settings/security/SecurityPage.jsx:68:            <button className="btn btn-primary" disabled={code.length < 6 || confirm.isPending} onClick={() => confirm.mutate()}>Confirm</button>
apps/web/src/features/settings/security/SecurityPage.jsx:81:            <button className="btn btn-secondary" disabled={!password || off.isPending} onClick={() => off.mutate()}>Turn off</button>
apps/web/src/features/settings/security/SecurityPage.jsx:89:          <button className="btn btn-secondary" disabled={endOthers.isPending || (sessions.data?.data?.length ?? 0) < 2} onClick={() => endOthers.mutate()}>Log out everywhere else</button>
apps/web/src/features/settings/security/SecurityPage.jsx:96:            {!s.current && <button className="btn btn-secondary" onClick={() => endOne.mutate(s.id)}>Log out</button>}
apps/web/src/features/settings/SettingsBusinessTab.jsx:26:            <button type="button" className="btn btn-secondary" onClick={handleAddNewProfile}>
apps/web/src/features/settings/SettingsBusinessTab.jsx:29:            <button type="button" className="btn btn-primary" onClick={handleSaveAsProfile}>
apps/web/src/features/settings/SettingsBusinessTab.jsx:47:                <button type="button" className="btn btn-primary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }} onClick={onAddBranch}>
apps/web/src/features/settings/SettingsBusinessTab.jsx:88:                    <button className="btn btn-secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }}
apps/web/src/features/settings/SettingsBusinessTab.jsx:92:                    <button className="icon-btn icon-btn-red" onClick={() => handleDeleteProfile(bp.id)} title="Delete">
apps/web/src/features/settings/SettingsBusinessTab.jsx:116:          <button type="button" className="btn btn-secondary" onClick={() => setEditingTemplate({ id: '', name: '', content: '' })}>
apps/web/src/features/settings/SettingsBusinessTab.jsx:134:                <button key={i} type="button" className="quick-template-btn" onClick={async () => {
apps/web/src/features/settings/SettingsBusinessTab.jsx:163:              <button type="button" className="btn btn-secondary" onClick={() => setEditingTemplate(null)}>Cancel</button>
apps/web/src/features/settings/SettingsBusinessTab.jsx:164:              <button type="button" className="btn btn-primary" onClick={handleSaveTemplate}><Save size={16} /> Save Template</button>
apps/web/src/features/settings/SettingsBusinessTab.jsx:178:                    <button className="icon-btn icon-btn-blue" onClick={() => setEditingTemplate({ ...tpl })} title="Edit"><EditIcon size={14} /></button>
apps/web/src/features/settings/SettingsBusinessTab.jsx:179:                    <button className="icon-btn icon-btn-red" onClick={() => handleDeleteTemplate(tpl.id)} title="Delete"><Trash2 size={14} /></button>
apps/web/src/features/settings/PrivacyRequests.jsx:46:        <div><button className="btn btn-secondary" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button></div>
apps/web/src/features/settings/team/TeamPage.jsx:96:                        <button type="button" className="btn btn-secondary" onClick={async () => { if (await confirmAction({ title: 'Remove member', message: `${m.name} will lose access to this business.`, confirmLabel: 'Remove', danger: true })) remove.mutate(m.id); }}>Remove</button>
apps/web/src/features/settings/team/TeamPage.jsx:134:          <button className="btn btn-primary" disabled={invite.isPending}>{invite.isPending ? 'Sending…' : 'Send invitation'}</button>
apps/web/src/features/settings/team/TeamPage.jsx:143:                <button type="button" className="btn btn-secondary" title="Copy the invitation link" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/accept-invite/${i.id}`); toast('Link copied', 'success'); }}><Copy size={14} /></button>
apps/web/src/features/settings/team/TeamPage.jsx:144:                <button type="button" className="btn btn-secondary" title="Withdraw" onClick={() => revoke.mutate(i.id)}><X size={14} /></button>
apps/web/src/features/settings/team/RolesPage.jsx:86:          {owner && <button type="button" className="btn btn-secondary" onClick={newRole}><Plus size={14} /> New role</button>}
apps/web/src/features/settings/team/RolesPage.jsx:117:            <button type="button" className="btn btn-primary" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>Save changes</button>
apps/web/src/features/settings/team/RolesPage.jsx:119:              <button type="button" className="btn btn-secondary" disabled={reset.isPending}
apps/web/src/features/settings/team/RolesPage.jsx:124:              <button type="button" className="btn btn-secondary" disabled={!current.customised || reset.isPending}
apps/web/src/features/settings/BranchModal.jsx:52:          <button type="button" className="icon-btn" onClick={onClose} disabled={busy} aria-label="Close">
apps/web/src/features/settings/BranchModal.jsx:113:          <button className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create branch'}</button>
apps/web/src/features/settings/BranchModal.jsx:114:          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:189:            <button type="button" className={`type-chip ${scope === 'shared' ? 'type-chip-active' : ''}`} onClick={() => pickScope('shared')}>
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:192:            <button type="button" className={`type-chip ${scope === 'own' ? 'type-chip-active' : ''}`} onClick={() => pickScope('own')}>
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:226:              <button key={f.id} type="button"
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:280:                <button key={sep} type="button"
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:294:                  <button type="button" className={`type-chip ${draft.showFinYear && draft.fyStyle !== 'short' ? 'type-chip-active' : ''}`}
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:296:                  <button type="button" className={`type-chip ${draft.showFinYear && draft.fyStyle === 'short' ? 'type-chip-active' : ''}`}
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:298:                  <button type="button" className={`type-chip ${!draft.showFinYear ? 'type-chip-active' : ''}`}
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:316:        <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
apps/web/src/features/settings/registry/BusinessProfile.jsx:83:          <button type="button" className="btn btn-secondary" disabled={!dirty || busy} onClick={() => setForm(saved)}>Reset</button>
apps/web/src/features/settings/registry/BusinessProfile.jsx:84:          <button type="button" className="btn btn-primary" disabled={!dirty || invalid || busy} onClick={save}>{busy ? 'Saving…' : 'Save business details'}</button>
apps/web/src/features/settings/registry/SettingsTabPage.jsx:99:          <button type="button" className="btn btn-ghost" disabled={disabled} aria-label={`Remove row ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>
apps/web/src/features/settings/registry/SettingsTabPage.jsx:103:        <button type="button" className="btn btn-ghost" disabled={disabled} onClick={() => setRows([...rows, { ...spec.add }])}>Add</button>
apps/web/src/features/settings/registry/SettingsTabPage.jsx:104:        {dirty && <button type="button" className="btn btn-primary" disabled={disabled} onClick={() => onChange(rows)}>Save</button>}
apps/web/src/features/settings/registry/SettingsTabPage.jsx:230:                  <button type="button" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'space-between' }} onClick={() => { setQ(''); navigate(`/settings/${h.tab}?focus=${encodeURIComponent(h.key)}`); }}>
apps/web/src/features/settings/SettingsFeatureTab.jsx:72:                  <button key={p.val} type="button"
apps/web/src/features/settings/SettingsFeatureTab.jsx:107:          <button type="button" className="btn btn-primary"
apps/web/src/features/settings/SettingsFeatureTab.jsx:131:          <button type="button" className="btn btn-secondary" onClick={resetModules} style={{ fontSize: '0.78rem', padding: '0.35rem 0.7rem' }}>
apps/web/src/features/settings/SettingsFeatureTab.jsx:184:            <button key={opt.id} type="button"
apps/web/src/features/settings/SettingsView.jsx:595:          <button type="button" className="btn" onClick={discardAll} style={{ fontSize: '0.85rem' }}>Discard</button>
apps/web/src/features/settings/SettingsView.jsx:597:        <button type="button" className="btn btn-primary" disabled={saving || invNumSaving || stockAlertsSaving} onClick={saveAll} style={{ fontSize: '0.85rem' }}>
apps/web/src/features/landing/Landing.jsx:88:            <button key={v} type="button" role="radio" aria-checked={interval === v} onClick={() => setInterval(v)}>{l}</button>
apps/web/src/features/payments/PaymentVoucher.jsx:207:          <button className="btn btn-primary" onClick={startNew}><Plus size={16} /> Add Payment Out</button>
apps/web/src/features/payments/PaymentVoucher.jsx:218:        <button type="button" className="btn btn-secondary" style={{ fontSize: '0.8rem', padding: '0.3rem 0.7rem' }} onClick={() => setShowTds((v) => !v)}>
apps/web/src/features/payments/PaymentVoucher.jsx:233:          <EmptyState title="No payments out yet" hint="Record what you pay suppliers and it settles their purchase bills." action={<button className="btn btn-primary" onClick={startNew}><Plus size={16} /> Add Payment Out</button>} />
apps/web/src/features/payments/PaymentVoucher.jsx:242:                    <td><button type="button" className="btn btn-secondary" style={{ padding: '0.15rem 0.5rem', fontSize: '0.8rem' }} onClick={() => edit(v)}>{v.voucherNo || '—'}</button></td>
apps/web/src/features/payments/PaymentVoucher.jsx:248:                    <td><button className="icon-btn icon-btn-red" onClick={() => remove(v)} aria-label={`Delete ${v.voucherNo}`}><Trash2 size={15} /></button></td>
apps/web/src/features/payments/PaymentVoucher.jsx:320:                    <button type="button" className="btn btn-secondary" title="Use the suggested amount" disabled={!form.tdsSection}
apps/web/src/features/payments/PaymentVoucher.jsx:389:              <button className="btn btn-secondary" onClick={() => setForm(null)}>Cancel</button>
apps/web/src/features/payments/PaymentVoucher.jsx:390:              <button className="btn btn-primary" onClick={save} disabled={saving || !plan.ok}>{saving ? 'Saving…' : 'Save'}</button>
apps/web/src/features/payments/PaymentVoucher.jsx:429:        <button type="button" className="btn btn-secondary" onClick={download} disabled={!reg.rows.length}>CSV</button>
apps/web/src/features/payments/PaymentVoucher.jsx:452:                      : <button type="button" className="btn btn-secondary" style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }} onClick={() => { setPaying(r); setChallan({ no: '', bsr: '', date: localToday() }); }}>Mark deposited</button>}
apps/web/src/features/payments/PaymentVoucher.jsx:468:            <button type="button" className="btn btn-primary" onClick={save}>Save</button>
apps/web/src/features/payments/PaymentVoucher.jsx:469:            <button type="button" className="btn btn-secondary" onClick={() => setPaying(null)}>Cancel</button>
apps/web/src/features/payments/ReceiptVoucher.jsx:415:        <button className="btn btn-primary" onClick={openAdd}><Plus size={18} /> New Receipt</button>
apps/web/src/features/payments/ReceiptVoucher.jsx:446:                    <button key={bill.id} className="client-picker-item" onClick={() => selectInvoice(bill)}>
apps/web/src/features/payments/ReceiptVoucher.jsx:555:              <button className="btn btn-secondary" onClick={closeForm}>Cancel</button>
apps/web/src/features/payments/ReceiptVoucher.jsx:556:              <button className="btn btn-primary" onClick={handleSave}>Save Receipt</button>
apps/web/src/features/payments/ReceiptVoucher.jsx:607:            {receipts.length === 0 && <button className="btn btn-primary" onClick={openAdd}><Plus size={18} /> Create Receipt</button>}
apps/web/src/features/payments/ReceiptVoucher.jsx:634:                        <button className="icon-btn icon-btn-blue" onClick={() => printReceipt(rcp)} title="Print"><Printer size={15} /></button>
apps/web/src/features/payments/ReceiptVoucher.jsx:635:                        <button className="icon-btn" onClick={() => openEdit(rcp)} title="Edit"><Pencil size={15} /></button>
apps/web/src/features/payments/ReceiptVoucher.jsx:638:                            <button className="btn btn-ghost" style={{ fontSize: '0.75rem' }} onClick={() => adjustAdvance(rcp, 'invoice')} title="Set this advance off against an invoice">Adjust</button>
apps/web/src/features/payments/ReceiptVoucher.jsx:639:                            <button className="btn btn-ghost" style={{ fontSize: '0.75rem' }} onClick={() => adjustAdvance(rcp, 'refund')} title="Record money paid back with no supply">Refund</button>
apps/web/src/features/payments/ReceiptVoucher.jsx:642:                        <button className="icon-btn icon-btn-red" onClick={() => handleDelete(rcp.id)} title="Delete"><Trash2 size={15} /></button>
apps/web/src/features/purchases/DebitNotes.jsx:186:          <button className="btn btn-primary" onClick={startNew}><Plus size={16} /> Add Debit Note</button>
apps/web/src/features/purchases/DebitNotes.jsx:199:          <EmptyState title="No debit notes yet" hint="Record goods you send back to a supplier." action={<button className="btn btn-primary" onClick={startNew}><Plus size={16} /> Add Debit Note</button>} />
apps/web/src/features/purchases/DebitNotes.jsx:207:                    <td><button type="button" className="btn btn-secondary" style={{ padding: '0.15rem 0.5rem', fontSize: '0.8rem' }} onClick={() => setForm({ ...blank(), ...n, lines: itemsToGrid(n.items) })}>{n.number}</button></td>
apps/web/src/features/purchases/DebitNotes.jsx:215:                      <button className="icon-btn" title="Download PDF" aria-label={`PDF of ${n.number}`} onClick={() => purchaseDocPdf(n, { title: 'DEBIT NOTE' })}><FileDown size={15} /></button>
apps/web/src/features/purchases/DebitNotes.jsx:216:                      <button className="icon-btn icon-btn-red" aria-label={`Delete ${n.number}`} onClick={() => remove(n)}><Trash2 size={15} /></button>
apps/web/src/features/purchases/DebitNotes.jsx:281:              <button className="btn btn-secondary" onClick={() => setForm(null)}>Cancel</button>
apps/web/src/features/purchases/DebitNotes.jsx:282:              <button className="btn btn-primary" onClick={save} disabled={saving || over.length > 0}>{saving ? 'Saving…' : 'Save'}</button>
apps/web/src/features/purchases/BillOCR.jsx:477:          <button className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
apps/web/src/features/purchases/BillOCR.jsx:513:              <button className="btn btn-primary" onClick={runOCR} style={{ marginTop: 10, width: '100%' }}>
apps/web/src/features/purchases/BillOCR.jsx:559:                  <button type="button" className="btn btn-secondary" onClick={addItem}
apps/web/src/features/purchases/BillOCR.jsx:578:                          <button type="button" className="icon-btn icon-btn-red"
apps/web/src/features/purchases/BillOCR.jsx:633:              <button className="btn btn-primary" onClick={applyToForm} style={{ marginTop: 10, width: '100%' }}>
apps/web/src/features/purchases/SupplierStatement.jsx:38:          <button type="button" className="btn btn-secondary" onClick={download} disabled={!st?.rows.length}>CSV</button>
apps/web/src/features/purchases/SupplierStatement.jsx:64:        <div className="flex justify-end mt-4"><button className="btn btn-secondary" onClick={onClose}>Close</button></div>
apps/web/src/features/purchases/PurchaseOrders.jsx:156:          <button className="btn btn-primary" onClick={startNew}><Plus size={16} /> Add Purchase Order</button>
apps/web/src/features/purchases/PurchaseOrders.jsx:173:          <EmptyState title={orders.length ? 'No orders match' : 'No purchase orders yet'} hint="Order goods from a supplier, then receive them on a purchase bill." action={<button className="btn btn-primary" onClick={startNew}><Plus size={16} /> Add Purchase Order</button>} />
apps/web/src/features/purchases/PurchaseOrders.jsx:181:                    <td><button type="button" className="btn btn-secondary" style={{ padding: '0.15rem 0.5rem', fontSize: '0.8rem' }} onClick={() => edit(o)}>{o.number || '—'}</button></td>
apps/web/src/features/purchases/PurchaseOrders.jsx:192:                          <button className="icon-btn" title="Receive goods on a purchase bill" aria-label={`Receive goods for ${o.number}`} onClick={() => receive(o)}><PackageCheck size={15} /></button>
apps/web/src/features/purchases/PurchaseOrders.jsx:193:                          <button className="icon-btn" title="Cancel order" aria-label={`Cancel ${o.number}`} onClick={() => cancel(o)}><Ban size={15} /></button>
apps/web/src/features/purchases/PurchaseOrders.jsx:196:                      <button className="icon-btn" title="Download PDF" aria-label={`PDF of ${o.number}`} onClick={() => purchaseDocPdf({ ...o, status }, { title: 'PURCHASE ORDER' })}><FileDown size={15} /></button>
apps/web/src/features/purchases/PurchaseOrders.jsx:197:                      <button className="icon-btn icon-btn-red" title="Delete" aria-label={`Delete ${o.number}`} onClick={() => remove(o, status)}><Trash2 size={15} /></button>
apps/web/src/features/purchases/PurchaseOrders.jsx:248:              <button className="btn btn-secondary" onClick={() => setForm(null)}>Cancel</button>
apps/web/src/features/purchases/PurchaseOrders.jsx:249:              <button className="btn btn-primary" onClick={save}>Save</button>
apps/web/src/features/purchases/PurchaseBills.jsx:844:            <button className="btn btn-secondary" onClick={() => setShowOCR(true)} title="Extract fields from a bill photo/scan">
apps/web/src/features/purchases/PurchaseBills.jsx:849:          <button className="btn btn-secondary" onClick={() => setShowStatement(true)} disabled={!purchases.length}>Supplier statement</button>
apps/web/src/features/purchases/PurchaseBills.jsx:850:          <button className="btn btn-primary" onClick={openAdd}><Plus size={18} /> Add Purchase</button>
apps/web/src/features/purchases/PurchaseBills.jsx:870:                <button className="icon-btn" onClick={() => setViewPurchase(null)} title="Close"><X size={18} /></button>
apps/web/src/features/purchases/PurchaseBills.jsx:940:                <button className="btn btn-secondary" onClick={() => setViewPurchase(null)}>Close</button>
apps/web/src/features/purchases/PurchaseBills.jsx:941:                <button className="btn btn-secondary" onClick={() => { openEdit(p); setViewPurchase(null); }}><Edit3 size={14} /> Edit</button>
apps/web/src/features/purchases/PurchaseBills.jsx:942:                <button className="btn btn-primary" onClick={() => viewAsPdf(p)}><Download size={14} /> Download PDF</button>
apps/web/src/features/purchases/PurchaseBills.jsx:986:            <button className="icon-btn icon-btn-red" onClick={() => setSearch('')} title="Clear search" aria-label="Clear search"><X size={15} /></button>
apps/web/src/features/purchases/PurchaseBills.jsx:1220:                    <button className="icon-btn icon-btn-red" onClick={() => removeItem(idx)} title="Remove"><Trash2 size={15} /></button>
apps/web/src/features/purchases/PurchaseBills.jsx:1225:            <button className="btn btn-secondary" style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem', marginTop: '0.25rem' }}
apps/web/src/features/purchases/PurchaseBills.jsx:1281:              <button className="btn btn-secondary" onClick={closeForm}>Cancel</button>
apps/web/src/features/purchases/PurchaseBills.jsx:1282:              <button className="btn btn-primary" onClick={handleSave}><Save size={16} /> {editingId ? 'Update' : 'Save'}</button>
apps/web/src/features/purchases/PurchaseBills.jsx:1325:            {purchases.length === 0 && <button className="btn btn-primary" onClick={openAdd}><Plus size={18} /> Add Purchase</button>}
apps/web/src/features/purchases/PurchaseBills.jsx:1386:                          <button className="icon-btn" onClick={() => setViewPurchase(p)} title="View details (no download)"><Eye size={15} /></button>
apps/web/src/features/purchases/PurchaseBills.jsx:1387:                          <button className="icon-btn icon-btn-blue" onClick={() => openEdit(p)} title="Edit"><Edit3 size={15} /></button>
apps/web/src/features/purchases/PurchaseBills.jsx:1388:                          <button className="icon-btn icon-btn-red" onClick={() => handleDelete(p.id)} title="Delete"><Trash2 size={15} /></button>
apps/web/src/features/income-tax/IncomeTax.jsx:275:            <button key={t.key}
apps/web/src/features/income-tax/IncomeTax.jsx:404:            <button key={opt.key}
apps/web/src/features/income-tax/IncomeTax.jsx:465:              <button className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={onPushToCalculator}>
apps/web/src/features/income-tax/IncomeTax.jsx:587:                  <button className="icon-btn icon-btn-red" onClick={() => removePayment(i)} title="Remove"><X size={14} /></button>
apps/web/src/features/income-tax/IncomeTax.jsx:590:              <button className="btn btn-secondary" style={{ fontSize: '0.78rem', marginTop: '0.5rem' }} onClick={addPayment}>
apps/web/src/features/income-tax/IncomeTax.jsx:636:          <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }} onClick={onReset}>
apps/web/src/features/income-tax/IncomeTax.jsx:854:          <button type="button" className="btn btn-secondary" style={{ marginTop: '0.75rem' }}
apps/web/src/features/income-tax/IncomeTax.jsx:873:          <button className="btn btn-secondary" onClick={() => setBankImport({ bankName: '', transactions: [] })}>
apps/web/src/features/income-tax/IncomeTax.jsx:876:          <button className="btn btn-primary" onClick={() => onCommit(totals)}>
apps/web/src/features/income-tax/IncomeTax.jsx:1114:          <button className="btn btn-primary" onClick={generateITR4PDF}>
apps/web/src/features/income-tax/BooksItr3Tab.jsx:82:        <button type="button" className="btn btn-primary" onClick={() => { onUseIncome(Number(projected) || 0); toast('Business income set from the books; Advance Tax uses it too', 'success'); }}>
apps/web/src/features/income-tax/BooksItr3Tab.jsx:85:        <button type="button" className="btn btn-secondary" onClick={download}>Download JSON</button>
apps/web/src/features/income-tax/LoanDeductions.jsx:43:        <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem' }} disabled={applied} onClick={() => onApply({ '24b': s['24b'], '80E': s['80E'] })}>{applied ? 'Used for §24(b) and §80E ✔' : 'Use for §24(b) and §80E'}</button>
apps/web/src/features/income-tax/LoanDeductions.jsx:45:          <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem' }} disabled={added80C} onClick={() => { onApply({ '80C': (Number(deductions?.['80C']) || 0) + s['80C'] }); setAdded80C(true); }}>{added80C ? 'Added to §80C ✔' : `Add ${money(s['80C'])} to §80C`}</button>
apps/web/src/features/sales/SalesOverview.jsx:74:        <button className="btn btn-primary" onClick={() => onNew('tax-invoice')}><Plus size={18} /> New Invoice</button>
apps/web/src/features/sales/SalesOverview.jsx:81:              <button type="button" className="flow-stage-main" onClick={() => go(st.page)}>
apps/web/src/features/sales/SalesOverview.jsx:91:              <button type="button" className="flow-stage-new" onClick={() => onNew(st.newType)} title={`New ${INVOICE_TYPES[st.newType].label}`}>
apps/web/src/features/sales/SalesOverview.jsx:100:            <button type="button" className="flow-stage-main" onClick={() => go('receipts')}>
apps/web/src/features/sales/SalesOverview.jsx:111:        <button type="button" className="flow-branch-card" onClick={() => go('sales-credit')}>
apps/web/src/features/sales/SalesOverview.jsx:116:        <button type="button" className="flow-branch-card" onClick={() => go('sales-proforma')}>
apps/web/src/features/sales/SalesOverview.jsx:132:                  <button type="button" onClick={() => go(a.page)}>
apps/web/src/features/sales/SalesOverview.jsx:160:                        <button type="button" className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem', whiteSpace: 'nowrap' }}
apps/web/src/features/sales/SalesOverview.jsx:177:          <button key={p.id} type="button" className="flow-link" onClick={() => go(p.id)}>{p.label}</button>
apps/web/src/features/sales/SalesOverview.jsx:179:        <button type="button" className="flow-link" onClick={() => go('invoices')}>All documents</button>
apps/web/src/features/sales/LocationCard.jsx:42:          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act(() => giveConsent(c.version))}>I agree</button>
apps/web/src/features/sales/LocationCard.jsx:48:            <button type="button" className="btn btn-primary" disabled={busy} onClick={here}>Check in here</button>
apps/web/src/features/sales/LocationCard.jsx:49:            <button type="button" className="btn btn-ghost" disabled={busy} onClick={withdraw}>Withdraw consent</button>
apps/web/src/features/sales/SalesmenView.jsx:116:            <button type="button" className="btn btn-primary" onClick={() => setForm({ ...blank })}>
apps/web/src/features/sales/SalesmenView.jsx:193:          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
apps/web/src/features/sales/SalesmenView.jsx:194:          <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
apps/web/src/features/invoices/list/ActionsMenu.jsx:56:      <button ref={btn} type="button" className="icon-btn" onClick={toggle} title={label}
apps/web/src/features/invoices/list/ActionsMenu.jsx:70:              <button key={item.label} type="button" role="menuitem" title={item.title || item.label}
apps/web/src/features/invoices/list/InvoiceTable.jsx:54:            {hasFilters && <button className="icon-btn icon-btn-red" onClick={clearFilters} title="Clear" aria-label="Clear filters"><X size={15} /></button>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:55:            <button type="button" className="btn btn-secondary" onClick={() => setShowColumnPicker(v => !v)}
apps/web/src/features/invoices/list/InvoiceTable.jsx:99:            <button type="button" className="btn btn-secondary" disabled={bulkBusy}
apps/web/src/features/invoices/list/InvoiceTable.jsx:106:            <button type="button" className="btn btn-secondary" disabled={bulkBusy}
apps/web/src/features/invoices/list/InvoiceTable.jsx:113:            <button type="button" className="btn btn-secondary" disabled={bulkBusy}
apps/web/src/features/invoices/list/InvoiceTable.jsx:118:            <button type="button" className="btn btn-secondary" disabled={bulkBusy}
apps/web/src/features/invoices/list/InvoiceTable.jsx:136:              <button type="button" className="btn btn-secondary" disabled={bulkBusy} onClick={() => bulkMarkStatus('paid')}
apps/web/src/features/invoices/list/InvoiceTable.jsx:138:              <button type="button" className="btn btn-secondary" disabled={bulkBusy} onClick={() => bulkMarkStatus('unpaid')}
apps/web/src/features/invoices/list/InvoiceTable.jsx:140:              <button type="button" className="btn btn-secondary" disabled={bulkBusy} onClick={() => bulkMarkStatus('overdue')}
apps/web/src/features/invoices/list/InvoiceTable.jsx:143:              <button type="button" className="btn btn-secondary" disabled={bulkBusy} onClick={bulkExportJSON}
apps/web/src/features/invoices/list/InvoiceTable.jsx:145:              <button type="button" className="btn btn-secondary" disabled={bulkBusy} onClick={() => bulkExportPDF()}
apps/web/src/features/invoices/list/InvoiceTable.jsx:153:                <button type="button" className="btn btn-secondary"
apps/web/src/features/invoices/list/InvoiceTable.jsx:158:              <button type="button" className="btn btn-secondary" disabled={bulkBusy} onClick={bulkCancel}
apps/web/src/features/invoices/list/InvoiceTable.jsx:162:              <button type="button" className="icon-btn" onClick={clearSelection} title="Clear selection" style={{ marginLeft: 'auto' }}>
apps/web/src/features/invoices/list/InvoiceTable.jsx:172:              {bills.length === 0 && <button className="btn btn-primary" onClick={onNew}><Plus size={18} /> Create Invoice</button>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:279:                              <button className="icon-btn icon-btn-blue" onClick={() => setViewBill(bill)} title="View"
apps/web/src/features/invoices/list/InvoiceTable.jsx:283:                              <button className="icon-btn icon-btn-blue" onClick={() => handleView(bill)} title="Edit"><Edit3 size={15} /></button>
apps/web/src/features/invoices/list/InvoiceTable.jsx:286:                              <button className="icon-btn icon-btn-blue" onClick={() => undoCancel(bill)} title="Undo cancel" aria-label={`Undo cancel of ${bill.invoiceNumber}`}>
apps/web/src/features/invoices/list/InvoiceTable.jsx:293:                              <button className="icon-btn icon-btn-green" onClick={() => openPaymentModal(bill)}
apps/web/src/features/invoices/list/InvoiceTable.jsx:298:                              <button className="icon-btn icon-btn-green" onClick={() => onConvert(bill, primaryStep)} title={primaryStep.label}
apps/web/src/features/invoices/list/EinvoiceDialog.jsx:92:            <button type="button" className="btn btn-secondary" onClick={() => navigator.clipboard?.writeText(current.irn).then(() => toast('IRN copied', 'success'))}>Copy IRN</button>
apps/web/src/features/invoices/list/EinvoiceDialog.jsx:94:              ? <button type="button" className="btn btn-ghost" disabled={busy} onClick={cancelIrn}>Mark IRN cancelled</button>
apps/web/src/features/invoices/list/EinvoiceDialog.jsx:104:              <button type="button" className="btn btn-primary" style={{ marginTop: 6 }} disabled={busy || problems.length > 0 || !businessId} onClick={generateOnline}>{busy ? 'Working…' : 'Generate IRN'}</button>
apps/web/src/features/invoices/list/EinvoiceDialog.jsx:115:            <button type="button" className="btn btn-primary" style={{ marginTop: 6 }} disabled={problems.length > 0} onClick={download}>Download IRP JSON</button>
apps/web/src/features/invoices/list/EinvoiceDialog.jsx:135:            <button type="button" className="btn btn-primary" style={{ marginTop: 8 }} disabled={busy || errs.length > 0} onClick={saveIrn}>Save IRN and lock invoice</button>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:36:                  <button key={key} type="button"
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:63:                <button key={opt.id} type="button"
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:328:                      <button key={s.id} type="button"
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:338:                    <button type="button" title="Auto (match invoice type)"
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:344:                      <button key={p.color} type="button" title={p.label}
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:464:                                <button type="button" key={p.label}
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:555:                  <button type="button" className="btn btn-secondary"
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:563:                  <button type="button" className="btn btn-secondary"
apps/web/src/features/invoices/editor/LineItemsGrid.jsx:67:              <button className="btn btn-secondary mt-2" onClick={addItem}><Plus size={18} /> Add Item</button>
apps/web/src/features/invoices/editor/LineItemsGrid.jsx:69:                <button type="button" className="btn btn-secondary mt-2" onClick={addDeliveryCharge}
apps/web/src/features/invoices/editor/ChargeRows.jsx:47:          <button type="button" className="ui-btn ui-btn-ghost" onClick={() => onChange(charges.filter((_, j) => j !== i))} aria-label={`Remove charge ${i + 1}`}>
apps/web/src/features/invoices/editor/ChargeRows.jsx:53:        <button type="button" className="btn btn-secondary" onClick={add} disabled={charges.length >= 20}>
apps/web/src/features/invoices/editor/DiscountControls.jsx:51:                <button type="button" className="btn btn-secondary" onClick={applyOffer}>Apply</button>
apps/web/src/features/invoices/editor/DiscountControls.jsx:53:                  <button type="button" className="btn btn-secondary" onClick={() => { setCode(''); setInvoiceOptions((prev) => ({ ...prev, offerCode: undefined, invoiceDiscountValue: 0 })); }}>
apps/web/src/features/invoices/editor/PaymentBlock.jsx:74:          <button type="button" className="ui-btn ui-btn-ghost" onClick={() => onRowsChange(rows.filter((_, j) => j !== i))} aria-label={`Remove payment ${i + 1}`}>
apps/web/src/features/invoices/editor/PaymentBlock.jsx:81:        <button type="button" className="btn btn-secondary" onClick={add} disabled={rows.length >= MAX_ROWS}>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:451:        <button type="button" className="canvas-back" onClick={handleBack} title="Back" aria-label="Back"><ArrowLeft size={18} /></button>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:694:            <button type="button" title="Zoom out" onClick={() => setPreviewZoom(z => Math.max(50, z - 10))}>−</button>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:696:            <button type="button" title="Zoom in" onClick={() => setPreviewZoom(z => Math.min(200, z + 10))}>+</button>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:698:          <button type="button" className="canvas-fit" title="Fit preview to the drawer width" onClick={handleFitToWidth}>Fit</button>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:699:          <button type="button" className="canvas-drawer-close" title="Close preview (Esc)" aria-label="Close preview" onClick={() => setPreviewCollapsed(true)}>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:754:              <button className="btn btn-secondary" onClick={leaveActions.cancel}>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:757:              <button className="btn btn-secondary" style={{ color: '#dc2626', borderColor: '#fca5a5' }} onClick={leaveActions.discardAndExit}>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:760:              <button className="btn btn-primary" onClick={leaveActions.saveAndExit}>
apps/web/src/features/invoices/editor/ExtraSectionsPanel.jsx:12:              <button type="button" className="btn btn-secondary" style={{ padding: '0.4rem 0.75rem', fontSize: '0.8rem' }}
apps/web/src/features/invoices/editor/ExtraSectionsPanel.jsx:29:                    <button className="icon-btn" onClick={() => {
apps/web/src/features/invoices/editor/ExtraSectionsPanel.jsx:32:                    <button className="icon-btn" onClick={() => {
apps/web/src/features/invoices/editor/ExtraSectionsPanel.jsx:35:                    <button className="icon-btn icon-btn-red" onClick={() => setExtraSections(prev => prev.filter(s => s.id !== section.id))} title="Remove"><Trash2 size={14} /></button>
apps/web/src/features/invoices/editor/TermsPanel.jsx:35:                    <button key={mode.id} type="button"
apps/web/src/features/invoices/editor/PartyPicker.jsx:43:                    <button type="button" className="btn btn-secondary"
apps/web/src/features/invoices/editor/PartyPicker.jsx:49:                      <button type="button" className="btn btn-secondary"
apps/web/src/features/invoices/editor/PartyPicker.jsx:109:                    <button type="button" className="btn-client-edit" onClick={() => openEditClientModal(savedClients.find(c => c.id === selectedClientId))} title="Edit saved client">
apps/web/src/features/invoices/editor/PartyPicker.jsx:119:                        <button type="button" className="client-suggestion-item"
apps/web/src/features/invoices/editor/PartyPicker.jsx:128:                        <button type="button" className="client-suggestion-edit" onClick={() => { openEditClientModal(cli); setShowClientSuggestions(false); }} title="Edit client">
apps/web/src/features/invoices/editor/PartyPicker.jsx:134:                      <button type="button" className="client-suggestion-save" onClick={openAddClientModal}>
apps/web/src/features/invoices/editor/InvoiceRail.jsx:57:    <button type="button" className={`canvas-status canvas-status--${tone}`} onClick={onClick} disabled={!isDraft}
apps/web/src/features/invoices/editor/InvoiceRail.jsx:102:        <button type="button" className="rail-btn rail-btn-primary" onClick={saveOnly} disabled={saving || readOnlyDoc}
apps/web/src/features/invoices/editor/InvoiceRail.jsx:108:            <button type="button" className="rail-btn" onClick={saveAndNew} disabled={saving || readOnlyDoc}
apps/web/src/features/invoices/editor/InvoiceRail.jsx:113:          <button type="button" className="rail-btn" onClick={generatePDF} disabled={saving} title="Save + download the PDF">
apps/web/src/features/invoices/editor/InvoiceRail.jsx:118:          <button type="button" className="rail-icon" onClick={directPrint} disabled={saving}
apps/web/src/features/invoices/editor/InvoiceRail.jsx:122:          <button type="button" className="rail-icon rail-icon-wa" onClick={shareWhatsApp} disabled={saving} title="Share on WhatsApp">
apps/web/src/features/invoices/editor/InvoiceRail.jsx:126:            <button type="button" className="rail-icon" onClick={exportEWayBill} disabled={saving} title="Download E-Way Bill JSON for NIC portal upload">
apps/web/src/features/invoices/editor/InvoiceRail.jsx:136:            <button type="button" className={stepDone[i] ? 'done' : ''} onClick={() => jumpTo(st.key)}>
apps/web/src/features/invoices/editor/InvoiceRail.jsx:145:        <button type="button" className={`rail-tool${previewCollapsed ? '' : ' on'}`} onClick={() => setPreviewCollapsed((v) => !v)}
apps/web/src/features/invoices/editor/InvoiceRail.jsx:149:        <button type="button" className={`rail-tool${showOptions ? ' on' : ''}`} onClick={() => setShowOptions(!showOptions)}
apps/web/src/features/invoices/editor/RichEditor.jsx:45:          <button type="button" onClick={() => applyFormat('bold')}        title="Bold (Ctrl+B)"      style={{ ...btnStyle, fontWeight: 700 }}>B</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:46:          <button type="button" onClick={() => applyFormat('italic')}      title="Italic (Ctrl+I)"    style={{ ...btnStyle, fontStyle: 'italic' }}>I</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:47:          <button type="button" onClick={() => applyFormat('underline')}   title="Underline (Ctrl+U)" style={{ ...btnStyle, textDecoration: 'underline' }}>U</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:49:          <button type="button" onClick={() => applyFormat('insertUnorderedList')} title="Bullet list"  style={btnStyle}>•&nbsp;List</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:50:          <button type="button" onClick={() => applyFormat('insertOrderedList')}   title="Numbered list" style={btnStyle}>1.&nbsp;List</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:52:          <button type="button" onClick={() => applyFormat('formatBlock', '<h4>')}  title="Heading"   style={{ ...btnStyle, fontWeight: 700, fontSize: '0.85rem' }}>H</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:53:          <button type="button" onClick={() => applyFormat('formatBlock', '<p>')}   title="Paragraph" style={btnStyle}>¶</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:54:          <button type="button" onClick={async () => {
apps/web/src/features/invoices/editor/RichEditor.jsx:64:          <button type="button" onClick={() => applyFormat('removeFormat')} title="Clear formatting" style={btnStyle}>✕</button>
apps/web/src/features/invoices/editor/LineItemRow.jsx:310:        <button className="icon-btn icon-btn-red" onClick={() => onRemove(item.id)}
apps/web/src/features/invoices/editor/LineItemRow.jsx:362:          <button type="button" className="btn btn-secondary"
apps/web/src/features/auth/PlansScreen.jsx:50:            <button key={v} type="button" role="radio" aria-checked={interval === v} className={`btn ${interval === v ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setInterval(v)}>{l}</button>
apps/web/src/features/auth/PlansScreen.jsx:63:              <button type="button" className="btn btn-primary plans-cta" disabled={!!busy} onClick={() => choose('trial')}>
apps/web/src/features/auth/PlansScreen.jsx:67:            <button type="button" className={ended ? 'btn btn-primary plans-cta' : 'auth-link'} disabled={!!busy} onClick={() => (ended ? stayFree() : choose('free'))}>
apps/web/src/features/auth/PlansScreen.jsx:70:            {ended && <button type="button" className="auth-link" disabled={!!busy} onClick={onDone}>Look at my data first (read-only)</button>}
apps/web/src/features/auth/PlansScreen.jsx:76:            <button type="button" className="btn btn-primary plans-cta" onClick={onDone}>Continue</button>
apps/web/src/features/auth/PlansScreen.jsx:79:        <button type="button" className="auth-link" onClick={onSignOut}><LogOut size={14} /> Log out</button>
apps/web/src/features/auth/AuthGate.jsx:122:          <button type="button" className="btn btn-primary auth-wide" onClick={() => { setPhase('loading'); refresh(); }}>Try again</button>
apps/web/src/features/auth/LoginScreen.jsx:130:    <button type="button" className="auth-link auth-back" onClick={() => { go('signin'); setNotice(''); setCodeSent(false); setUseBackup(false); }}><ArrowLeft size={14} /> Back to sign in</button>
apps/web/src/features/auth/LoginScreen.jsx:158:            <button type="button" role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'on' : ''} onClick={() => go('signin')}><Mail size={14} /> {tr('auth.signIn', 'Sign in')}</button>
apps/web/src/features/auth/LoginScreen.jsx:159:            <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'on' : ''} onClick={() => go('signup')}>{tr('auth.createAccount', 'Create account')}</button>
apps/web/src/features/auth/LoginScreen.jsx:160:            <button type="button" role="tab" aria-selected={mode === 'phone'} className={mode === 'phone' ? 'on' : ''} onClick={() => go('phone')}><Phone size={14} /> {tr('auth.phone', 'Phone')}</button>
apps/web/src/features/auth/LoginScreen.jsx:171:            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
apps/web/src/features/auth/LoginScreen.jsx:172:            <button type="button" className="auth-link" onClick={() => go('forgot')}>{tr('auth.forgot', 'Forgot password?')}</button>
apps/web/src/features/auth/LoginScreen.jsx:188:            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
apps/web/src/features/auth/LoginScreen.jsx:200:            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Please wait…' : codeSent ? 'Confirm code' : 'Send code'}</button>
apps/web/src/features/auth/LoginScreen.jsx:201:            {codeSent && <button type="button" className="auth-link" onClick={askCode}>Send a new code</button>}
apps/web/src/features/auth/LoginScreen.jsx:211:            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>
apps/web/src/features/auth/LoginScreen.jsx:212:            <button type="button" className="auth-link" onClick={() => { setUseBackup((v) => !v); setF((s) => ({ ...s, code: '' })); }}>{useBackup ? 'Use the authenticator app' : 'Use a backup code instead'}</button>
apps/web/src/features/auth/LoginScreen.jsx:222:            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
apps/web/src/features/auth/LoginScreen.jsx:232:            <button className="btn btn-primary auth-wide" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
apps/web/src/features/auth/LoginScreen.jsx:245:            {mode !== 'check-mail-reset' && <button type="button" className="btn btn-secondary auth-wide" disabled={busy} onClick={resend}>Send the link again</button>}
apps/web/src/features/auth/BusinessSetup.jsx:188:            {step > 0 && <button type="button" className="btn btn-secondary" onClick={() => { setErrors({}); setStep((n) => n - 1); }}><ArrowLeft size={14} /> {tr('setup.back', 'Back')}</button>}
apps/web/src/features/auth/BusinessSetup.jsx:189:            <button type="button" className="auth-link" style={{ marginTop: 0 }} onClick={onSignOut}><LogOut size={14} /> {tr('common.logout', 'Log out')}</button>
apps/web/src/features/auth/BusinessSetup.jsx:195:                {id === 'money' && <button key="skip" type="button" className="btn btn-ghost" onClick={() => { setErrors({}); setStep((n) => n + 1); }}>Skip for now</button>}
apps/web/src/features/auth/BusinessSetup.jsx:196:                <button key="next" type="button" className="btn btn-primary" onClick={next}>{tr('setup.next', 'Next')} <ArrowRight size={14} /></button>
apps/web/src/features/auth/BusinessSetup.jsx:198:            : <button key="finish" type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : tr('setup.finish', 'Finish setup')}</button>}
apps/web/src/features/auth/AcceptInvitePage.jsx:36:            <button className="btn btn-secondary" onClick={() => navigate('/', { replace: true })}>Go to my dashboard</button>
apps/web/src/features/auth/AcceptInvitePage.jsx:43:            <button className="btn btn-primary" disabled={busy} onClick={accept}>{busy ? 'Joining…' : 'Accept and join'}</button>
apps/web/src/features/godowns/GodownsPage.jsx:166:          <button className="btn btn-primary" onClick={openAdd}><Plus size={16} /> Add godown</button>
apps/web/src/features/godowns/GodownsPage.jsx:186:                          <button className="icon-btn icon-btn-blue" title="Make the default godown" onClick={() => makeDefault(g)}>
apps/web/src/features/godowns/GodownsPage.jsx:190:                        <button className="icon-btn icon-btn-blue" title="Edit" onClick={() => openEdit(g)}>
apps/web/src/features/godowns/GodownsPage.jsx:193:                        <button className="icon-btn icon-btn-red" title="Delete" onClick={() => remove(g)}>
apps/web/src/features/godowns/godownParts.jsx:34:      <button className="btn btn-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
apps/web/src/features/godowns/godownParts.jsx:35:      <button className="btn btn-primary" onClick={run} disabled={disabled || busy}>{busy ? 'Saving…' : label}</button>
apps/web/src/features/godowns/ManufactureRuns.jsx:29:          <button className="btn btn-primary" onClick={() => setShowForm(true)}><Plus size={16} /> New run</button>
apps/web/src/features/godowns/ManufactureRuns.jsx:67:            <button className="btn btn-secondary" onClick={page.loadMore}>Load more</button>
apps/web/src/features/godowns/Transfers.jsx:30:          <button className="btn btn-primary" onClick={() => setShowForm(true)}><Plus size={16} /> New transfer</button>
apps/web/src/features/godowns/Transfers.jsx:56:                        <button className="icon-btn icon-btn-red" title="Delete — the stock goes back"
apps/web/src/features/godowns/Transfers.jsx:74:            <button className="btn btn-secondary" onClick={page.loadMore}>Load more</button>
apps/web/src/features/godowns/Transfers.jsx:146:      <button className="btn btn-secondary" style={{ marginTop: 6 }} onClick={() => setLines((cur) => [...cur, blankLine()])}>
apps/web/src/features/godowns/Transfers.jsx:183:          <button type="button" className="icon-btn icon-btn-red" title="Remove line"
apps/web/src/features/expenses/ExpenseTracker.jsx:330:          <button className="btn btn-primary" onClick={openAdd}><Plus size={18} /> {income ? 'Add Income' : 'Add Expense'}</button>
apps/web/src/features/expenses/ExpenseTracker.jsx:359:        <button type="button" className="btn btn-secondary" style={{ fontSize: '0.8rem', padding: '0.3rem 0.7rem' }} onClick={() => setShowRollup(v => !v)}>
apps/web/src/features/expenses/ExpenseTracker.jsx:404:            <button className="icon-btn icon-btn-red" onClick={() => { setSearch(''); setCategoryFilter('all'); setFyFilter(defaultFy); }} title="Clear filters" aria-label="Clear filters"><X size={15} /></button>
apps/web/src/features/expenses/ExpenseTracker.jsx:424:                <button type="button" className="field-hint" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', textDecoration: 'underline' }}
apps/web/src/features/expenses/ExpenseTracker.jsx:552:              <button className="btn btn-secondary" onClick={closeForm}>Cancel</button>
apps/web/src/features/expenses/ExpenseTracker.jsx:553:              <button className="btn btn-primary" onClick={handleSave}><Save size={16} /> {editingId ? 'Update' : 'Save'}</button>
apps/web/src/features/expenses/ExpenseTracker.jsx:572:            {expenses.length === 0 && <button className="btn btn-primary" onClick={openAdd}><Plus size={18} /> Add Expense</button>}
apps/web/src/features/expenses/ExpenseTracker.jsx:601:                        <button className="icon-btn icon-btn-blue" onClick={() => openEdit(exp)} title="Edit"><Edit3 size={15} /></button>
apps/web/src/features/expenses/ExpenseTracker.jsx:602:                        <button className="icon-btn icon-btn-red" onClick={() => handleDelete(exp.id)} title="Delete"><Trash2 size={15} /></button>
apps/web/src/features/expenses/ExpenseTracker.jsx:652:            <button type="button" className="icon-btn icon-btn-red" aria-label={`Remove ${c.name}`} onClick={() => onSave({ ...setup, categories: removeCategory(setup.categories, c.name) })}><Trash2 size={14} /></button>
apps/web/src/features/expenses/ExpenseTracker.jsx:667:          <button type="button" className="btn btn-primary" onClick={add}><Plus size={14} /> Add</button>
apps/web/src/features/expenses/ExpenseTracker.jsx:676:                <button type="button" className="icon-btn icon-btn-red" aria-label={`Remove ${i.name}`} onClick={() => onSave({ ...setup, items: setup.items.filter(x => x.name !== i.name) })}><Trash2 size={14} /></button>
apps/web/src/features/expenses/ExpenseTracker.jsx:688:              <button type="button" className="btn btn-primary" onClick={addItem}><Plus size={14} /> Add</button>
apps/web/src/features/expenses/ExpenseTracker.jsx:692:        <div className="flex justify-end mt-4"><button className="btn btn-secondary" onClick={onClose}>Done</button></div>
apps/web/src/features/catalog/CatalogSettingsPage.jsx:62:          {editable && <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>}
apps/web/src/features/catalog/CatalogSettingsPage.jsx:63:          <button type="button" className="btn btn-secondary" onClick={() => { navigator.clipboard?.writeText(url); toast('Link copied', 'success'); }}><Copy size={14} /> Copy link</button>
apps/web/src/features/admin/AdminPage.jsx:65:          <span><span className="ui-help">{me.user.email}</span> <button type="button" className="btn btn-secondary btn-sm" onClick={signOut}>Sign out</button></span>
apps/web/src/features/admin/AdminPage.jsx:69:        actions={<button type="button" className="btn btn-secondary" onClick={download}><Download size={14} /> Download CSV</button>} />
apps/web/src/features/admin/AdminPage.jsx:76:            {FILTERS.map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} className={`btn btn-sm ${filter === id ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilter(id)}>{label}</button>)}
apps/web/src/features/grow/RemindersPage.jsx:61:        <button type="button" className="btn btn-primary" disabled={!picked.size || busy || !can('message:write')} onClick={send}>
apps/web/src/features/grow/RemindersPage.jsx:71:            return <div key={s.messageId}><button type="button" className="btn btn-secondary" onClick={() => open(s)}>Open WhatsApp for {r?.partyName || s.invoiceId}</button></div>;
apps/web/src/features/grow/RemindersPage.jsx:86:                <td>{r.partyId && !r.optedOut && <button type="button" className="btn btn-ghost" onClick={() => optOut(r)}>Do not message</button>}</td>
apps/web/src/features/grow/RemindersPage.jsx:110:        <button type="button" className="btn btn-primary" disabled={!form.name.trim()} onClick={run(async () => { await api.addServiceReminder({ businessId, ...form, name: form.name.trim() }); setForm({ ...form, name: '' }); })}>Add reminder</button>
apps/web/src/features/grow/RemindersPage.jsx:121:                  <button type="button" className="btn btn-secondary" onClick={run(() => api.markServiceDone(r.id))}>Done</button>
apps/web/src/features/grow/RemindersPage.jsx:122:                  <button type="button" className="btn btn-secondary" onClick={run(() => api.snoozeService(r.id, 7))}>Snooze 7 days</button>
apps/web/src/features/grow/RemindersPage.jsx:123:                  <button type="button" className="btn btn-ghost" onClick={run(() => api.deleteService(r.id))}>Delete</button>
apps/web/src/features/grow/RemindersPage.jsx:150:            <td>{m.status === 'failed' && <button type="button" className="btn btn-secondary" onClick={async () => { await api.retryMessage(m.id).catch((e) => toast(err(e), 'error')); load(); }}>Retry</button>}</td>
apps/web/src/features/grow/RemindersPage.jsx:184:      <div className="ui-help">Variables: {VARS.map((v) => <button key={v} type="button" className="btn btn-ghost" onClick={() => setBody((b) => `${b}{${v}}`)}>{`{${v}}`}</button>)}</div>
apps/web/src/features/grow/RemindersPage.jsx:186:        <button type="button" className="btn btn-primary" disabled={!!unknown.length || !body.trim()} onClick={save}>Save</button>
apps/web/src/features/grow/RemindersPage.jsx:187:        {cur?.custom && <button type="button" className="btn btn-secondary" onClick={async () => { await api.resetTemplate({ businessId, ...sel, language: 'en' }); await load(); }}>Reset to default</button>}
apps/web/src/features/grow/ShareDialog.jsx:76:        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
apps/web/src/features/grow/ShareDialog.jsx:77:        <button type="button" className="btn btn-primary" disabled={busy || (channel !== 'link' && blocked)} onClick={go}>
apps/web/src/features/tds/TdsDeductedPage.jsx:55:      <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>{busy ? 'Working it out…' : 'Work it out'}</button>
apps/web/src/features/tds/TdsDeductedPage.jsx:80:      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={save}>Save</button>
apps/web/src/features/tds/TdsDeductedPage.jsx:108:          {QUARTERS.map((q) => <button key={q} type="button" aria-pressed={quarter === q} className={`btn btn-sm ${quarter === q ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setQuarter(q)}>{q}</button>)}
apps/web/src/features/tds/TdsDeductedPage.jsx:111:        {data && <button type="button" className="btn btn-secondary" onClick={csv}><Download size={14} /> Download CSV</button>}
apps/web/src/features/tds/TdsDeductedPage.jsx:135:                      <td>{r.status !== 'deposited' && (open === r.id ? <Deposit entry={r} businessId={businessId} onDone={() => { setOpen(''); load(); }} /> : <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(r.id)}>Mark deposited</button>)}</td>
apps/web/src/features/print/PrintSettings.jsx:179:          <button className="btn btn-secondary" style={{ fontSize: '0.82rem' }}
apps/web/src/features/print/PrintSettings.jsx:188:          <button className="btn btn-secondary" style={{ fontSize: '0.82rem' }} onClick={reset}>
apps/web/src/features/print/PrintSettings.jsx:191:          <button className="btn btn-primary" style={{ fontSize: '0.82rem' }} onClick={runTestPrint}>
apps/web/src/features/print/PrintPreviewModal.jsx:127:          <button type="button" className="icon-btn" onClick={onClose} disabled={printing}
apps/web/src/features/print/PrintPreviewModal.jsx:176:            <button type="button" className="icon-btn" onClick={() => stepZoom(-10)} aria-label="Zoom out" title="Zoom out">
apps/web/src/features/print/PrintPreviewModal.jsx:182:            <button type="button" className="icon-btn" onClick={() => stepZoom(10)} aria-label="Zoom in" title="Zoom in">
apps/web/src/features/print/PrintPreviewModal.jsx:185:            <button type="button" onClick={() => setZoom(null)} title="Back to the default size"
apps/web/src/features/print/PrintPreviewModal.jsx:191:            <button type="button" className="btn btn-secondary"
apps/web/src/features/print/PrintPreviewModal.jsx:198:          <button type="button" className="btn btn-secondary"
apps/web/src/features/print/PrintPreviewModal.jsx:203:          <button type="button" className="btn btn-primary"
apps/web/src/features/print/generalSections.jsx:38:            <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem' }}
apps/web/src/features/print/pdfFeaturesSection.jsx:146:                  <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem' }}
apps/web/src/features/print/pdfFeaturesSection.jsx:297:                  <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem' }}
apps/web/src/features/print/settingControls.jsx:108:            <button type="button" onClick={() => onChange(values.filter((_, j) => j !== i))}
apps/web/src/features/print/settingControls.jsx:117:        <button type="button" className="btn btn-secondary" style={{ fontSize: '0.78rem' }}
apps/web/src/features/print/settingControls.jsx:143:          <button type="button" className="icon-btn icon-btn-red"
apps/web/src/features/print/settingControls.jsx:153:          <button type="button" className="btn btn-secondary" style={{ fontSize: '0.78rem' }}
apps/web/src/features/print/settingControls.jsx:172:          <button type="button" className="btn btn-secondary" style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem' }}
apps/web/src/features/print/settingControls.jsx:174:          <button type="button" className="icon-btn icon-btn-red"
apps/web/src/features/print/settingControls.jsx:182:        <button type="button" className="btn btn-primary" style={{ fontSize: '0.78rem' }}
apps/web/src/features/print/previewPane.jsx:39:          <button key={key} type="button"
apps/web/src/features/print/businessTypeSection.jsx:33:            <button key={key} type="button"
apps/web/src/features/print/businessTypeSection.jsx:72:      <button type="button" className="btn btn-secondary"
apps/web/src/features/dashboard/HomePanel.jsx:33:            <button type="button" className="btn-link" title="Hide this"
apps/web/src/features/dashboard/HomePanel.jsx:50:                <button type="button" className="btn btn-secondary" onClick={s.go}
apps/web/src/features/dashboard/HomePanel.jsx:57:            <button type="button" onClick={onOpenGuide}
apps/web/src/features/dashboard/HomePanel.jsx:77:          <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.75rem', whiteSpace: 'nowrap' }}
apps/web/src/features/dashboard/HomePanel.jsx:121:                      <button className="btn btn-primary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.75rem' }}
apps/web/src/features/dashboard/HomePanel.jsx:131:              <button className="btn btn-secondary" onClick={() => setShowRemindAll(false)}>Close</button>
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:146:              <button key={p.id} type="button" aria-pressed={period === p.id} className={period === p.id ? 'is-on' : ''} onClick={() => choosePeriod(p.id)}>{p.label}</button>
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:163:          <button className="btn btn-primary" onClick={() => onNew()}><Plus size={16} /> New invoice</button>
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:176:              <button type="button" onClick={n.go}>{n.cta}<ChevronRight size={14} aria-hidden="true" /></button>
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:186:          <button className="btn btn-primary" onClick={() => onNew()}><Plus size={16} /> Create an invoice</button>
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:269:          <Panel title="Recent activity" action={<button type="button" className="ad-link" onClick={() => navigate('/invoices')}>All invoices<ChevronRight size={14} aria-hidden="true" /></button>} className="ad-recent">
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:281:                          ? <button type="button" className="ad-row-btn" onClick={(e) => { e.stopPropagation(); onEdit(b); }}>{b.invoiceNumber}</button>
apps/web/src/features/dashboard/Dashboard.jsx:501:        <button className="btn btn-primary" onClick={newDoc}><Plus size={18} /> {scope ? `New ${scope.singular}` : 'New Invoice'}</button>
apps/web/src/features/dashboard/Dashboard.jsx:580:          <button className="btn btn-secondary" onClick={loadMore} disabled={loadingMore}>
apps/web/src/features/dashboard/PaymentModals.jsx:85:                        <button className="btn btn-secondary" style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem' }}
apps/web/src/features/dashboard/PaymentModals.jsx:88:                        <button className="btn btn-secondary" style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem' }}
apps/web/src/features/dashboard/PaymentModals.jsx:91:                        <button className="btn btn-secondary" style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem', color: 'var(--danger)', borderColor: 'var(--danger)' }}
apps/web/src/features/dashboard/PaymentModals.jsx:101:              <button className="btn btn-secondary" onClick={() => setPaymentModal(null)}>Cancel</button>
apps/web/src/features/dashboard/PaymentModals.jsx:102:              <button className="btn btn-primary" onClick={recordPayment}>Record Payment</button>
apps/web/src/features/dashboard/PaymentModals.jsx:116:              <button className="icon-btn" onClick={() => setEditPaymentModal(null)} title="Close"><X size={18} /></button>
apps/web/src/features/dashboard/PaymentModals.jsx:154:              <button className="btn btn-secondary" onClick={() => setEditPaymentModal(null)}>Cancel</button>
apps/web/src/features/dashboard/PaymentModals.jsx:155:              <button className="btn btn-primary" onClick={saveEditedPayment}>Save changes</button>
apps/web/src/features/dashboard/ReceiptModal.jsx:51:          <button className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
apps/web/src/features/dashboard/ReceiptModal.jsx:116:          <button className="btn btn-secondary" onClick={onClose}>Close</button>
apps/web/src/features/dashboard/ReceiptModal.jsx:117:          <button className="btn btn-primary" onClick={doPrint}><Printer size={16} /> Print Receipt</button>
apps/web/src/features/utilities/BackupPage.jsx:105:        <div><button className="btn btn-primary" disabled={busy} onClick={now}>{busy ? 'Backing up…' : 'Back up now'}</button></div>
apps/web/src/features/utilities/BackupPage.jsx:114:              <button className="btn btn-secondary" onClick={disconnect}>Disconnect</button>
apps/web/src/features/utilities/BackupPage.jsx:118:            <div><button className="btn btn-secondary" onClick={connect}>Connect Google Drive</button>
apps/web/src/features/utilities/BackupPage.jsx:147:                  <button className="btn btn-secondary" style={{ padding: '0.1rem 0.5rem', fontSize: '0.75rem' }} onClick={() => downloadBackup(b).catch((e) => toast(errText(e), 'error'))}>Download</button>{' '}
apps/web/src/features/utilities/BackupPage.jsx:148:                  <button className="btn btn-secondary" style={{ padding: '0.1rem 0.5rem', fontSize: '0.75rem' }} onClick={() => setRestore({ backupId: b.id, name: b.fileName, password: '', preview: null, confirm: '' })}>Restore</button>{' '}
apps/web/src/features/utilities/BackupPage.jsx:149:                  <button className="btn btn-secondary" style={{ padding: '0.1rem 0.5rem', fontSize: '0.75rem' }} onClick={() => remove(b)}>Delete</button></td></tr>
apps/web/src/features/utilities/BackupPage.jsx:161:              <div className="flex justify-end"><button className="btn btn-primary" onClick={() => { setRestore(null); window.location.reload(); }}>Done</button></div>
apps/web/src/features/utilities/BackupPage.jsx:167:                  <button className="btn btn-secondary mt-2" onClick={() => look(restore)}>Open</button></div>
apps/web/src/features/utilities/BackupPage.jsx:180:                <button className="btn btn-secondary" disabled={busy} onClick={() => setRestore(null)}>Cancel</button>
apps/web/src/features/utilities/BackupPage.jsx:181:                <button className="btn btn-primary" disabled={busy || restore.confirm !== 'RESTORE' || !restore.preview?.canRestore} onClick={run}>{busy ? 'Restoring…' : 'Restore'}</button>
apps/web/src/features/utilities/SetupPage.jsx:61:          {c.dismissed ? <button className="btn btn-secondary" onClick={() => dismiss(false)}>Show the setup card again</button>
apps/web/src/features/utilities/SetupPage.jsx:62:            : c.canDismiss && c.percent < 100 && <button className="btn btn-secondary" onClick={() => dismiss(true)}>Hide the setup card</button>}
apps/web/src/features/utilities/TallyPage.jsx:98:          <button className="btn btn-secondary" disabled={busy} onClick={preview}>Preview counts</button>
apps/web/src/features/utilities/TallyPage.jsx:109:          <button className="btn btn-primary" disabled={busy || !pre || errors.length > 0 || !pre.summary.vouchers} onClick={() => download('master')}>Download Master.xml</button>
apps/web/src/features/utilities/TallyPage.jsx:110:          <button className="btn btn-primary" disabled={busy || !pre || errors.length > 0 || !pre.summary.vouchers} onClick={() => download('vouchers')}>Download Voucher.xml</button>
apps/web/src/features/utilities/CloseFyPage.jsx:97:            <button className="btn btn-primary" onClick={() => { setResult(null); setStep(0); setConfirmText(''); setYear(null); load(); }}>Done</button>
apps/web/src/features/utilities/CloseFyPage.jsx:119:            <button className="btn btn-secondary" disabled={busy} onClick={backup}>Back up now</button>
apps/web/src/features/utilities/CloseFyPage.jsx:140:          <button className="btn btn-secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
apps/web/src/features/utilities/CloseFyPage.jsx:141:          {step < 3 ? <button className="btn btn-primary" disabled={blocking.length > 0} onClick={() => setStep(step + 1)}>Next</button>
apps/web/src/features/utilities/CloseFyPage.jsx:142:            : <button className="btn btn-primary" disabled={busy || problems.length > 0} onClick={close}>{busy ? 'Closing…' : `Close FY ${year?.label}`}</button>}
apps/web/src/features/utilities/CloseFyPage.jsx:155:                  <td>{!h.reopenedAt && y?.status === 'closed' && <button className="btn btn-secondary" style={{ padding: '0.1rem 0.5rem', fontSize: '0.75rem' }} onClick={() => reopen(y)}>Reopen</button>}</td></tr>
apps/web/src/features/utilities/TrashPage.jsx:54:          <button className="btn btn-secondary" disabled={!picked.size} onClick={restoreMany}>Restore selected ({picked.size})</button>
apps/web/src/features/utilities/TrashPage.jsx:56:          <button className="btn btn-secondary" onClick={empty}>Empty trash older than 30 days</button>
apps/web/src/features/utilities/TrashPage.jsx:62:                <td><button className="btn btn-secondary" style={{ padding: '0.1rem 0.5rem', fontSize: '0.75rem' }} onClick={() => restoreOne(r)}>Restore</button></td></tr>
apps/web/src/features/utilities/BarcodePage.jsx:146:            <button className="btn btn-secondary" disabled={busy || !missing.length} onClick={generate}>Generate missing codes</button>
apps/web/src/features/utilities/BarcodePage.jsx:147:            <button className="btn btn-secondary" disabled={!!problem} onClick={savePreset}>Save these settings</button>
apps/web/src/features/utilities/BarcodePage.jsx:148:            <button className="btn btn-primary" disabled={busy || !chosen.length || !!problem} onClick={print}>Print / Save as PDF</button>
apps/web/src/features/import-export/BulkCsvImport.jsx:132:      <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}
apps/web/src/features/import-export/BulkCsvImport.jsx:141:              <button type="button" className="icon-btn" onClick={close} title="Close"><X size={16} /></button>
apps/web/src/features/import-export/BulkCsvImport.jsx:150:              <button type="button" className="btn btn-secondary" onClick={() => download(sales ? SALES_TEMPLATE : PURCHASE_TEMPLATE, sales ? 'Sales-import-template.csv' : 'Purchase-import-template.csv')}>
apps/web/src/features/import-export/BulkCsvImport.jsx:153:              <button type="button" className="btn btn-secondary" onClick={exportAll}><Download size={15} /> Export all as CSV</button>
apps/web/src/features/import-export/BulkCsvImport.jsx:181:              <button type="button" className="btn btn-secondary" onClick={close} disabled={busy}>Close</button>
apps/web/src/features/import-export/BulkCsvImport.jsx:182:              <button type="button" className="btn btn-primary" onClick={runImport} disabled={busy || !ready}>
apps/web/src/features/import-export/TableExport.jsx:16:      <button type="button" className="btn btn-secondary" onClick={print} title="Print, or Save as PDF"><Printer size={15} /> Print / PDF</button>
apps/web/src/features/import-export/TableExport.jsx:17:      <button type="button" className="btn btn-secondary" onClick={excel} title="Excel (.xlsx)"><FileSpreadsheet size={15} /> Excel</button>
apps/web/src/features/import-export/TableExport.jsx:18:      <button type="button" className="btn btn-secondary" onClick={csv} title="CSV"><Download size={15} /> CSV</button>
apps/web/src/features/pos/PosPage.jsx:340:            {bills.length > 1 && <button className="x" aria-label={`Close bill ${i + 1}`} onClick={(e) => { e.stopPropagation(); setHeld((h) => closeTab(h.bills, h.active, i)); }}><X size={12} /></button>}
apps/web/src/features/pos/PosPage.jsx:343:        <button className="btn btn-secondary" style={{ padding: '0.25rem 0.6rem', fontSize: '0.8rem' }} onClick={actions.newBill}><Plus size={13} /> New Bill [Ctrl+T]</button>
apps/web/src/features/pos/PosPage.jsx:345:        <button className="icon-btn" title="Recent bills (Ctrl+H)" aria-label="Recent bills" onClick={actions.recent}><Printer size={16} /></button>
apps/web/src/features/pos/PosPage.jsx:346:        <button className="icon-btn" title="Full screen" aria-label="Full screen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}><Maximize2 size={16} /></button>
apps/web/src/features/pos/PosPage.jsx:347:        <button className="icon-btn" title="POS settings" aria-label="POS settings" onClick={() => setDrawer(true)}><Settings size={16} /></button>
apps/web/src/features/pos/PosPage.jsx:394:            {!bill.lines.length && <div className="pos-empty">Scan a barcode or search an item to start the bill.<br /><button className="btn btn-secondary mt-2" onClick={() => setDlg({ kind: 'import' })}>Import my products and customers</button> <button className="btn btn-secondary mt-2" onClick={() => setDlg({ kind: 'newItem' })}>Add an item</button></div>}
apps/web/src/features/pos/PosPage.jsx:400:              <button key={act} type="button" onClick={actions[act]} disabled={(['qty', 'itemDiscount', 'removeItem', 'unit'].includes(act) && !selectedLine) || (act === 'billDiscount' && !settings.billDiscount) || (act === 'loyalty' && !settings.loyalty.enabled)}>{label} <kbd>{k}</kbd></button>
apps/web/src/features/pos/PosPage.jsx:408:            <button type="button" className="form-input" style={{ textAlign: 'left', cursor: 'pointer', marginTop: 6 }} onClick={actions.customer}>
apps/web/src/features/pos/PosPage.jsx:415:              <button className="btn btn-secondary" style={{ padding: '0.15rem 0.6rem', fontSize: '0.75rem', marginTop: 4 }} onClick={actions.breakup}>Full Breakup [Ctrl+F]</button></div>
apps/web/src/features/pos/PosPage.jsx:424:                <button className="btn btn-secondary" style={{ padding: '0.15rem 0.6rem', fontSize: '0.75rem' }} onClick={() => patch({ split: null })}>Use one payment</button></div>
apps/web/src/features/pos/PosPage.jsx:433:                {bill.pay.mode === 'cash' && T.total > 0 && <div className="pos-row" style={{ gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>{cashSuggestions(T.total).map((n) => <button key={n} type="button" className="btn btn-secondary" style={{ padding: '0.1rem 0.45rem', fontSize: '0.72rem' }} onClick={() => patch({ pay: { ...bill.pay, received: String(n) } })}>{n}</button>)}</div>}
apps/web/src/features/pos/PosPage.jsx:439:            <button className="pos-act" style={{ width: '100%', marginTop: 6 }} onClick={actions.payments}>Other / Credit Payments <kbd>Ctrl+M</kbd></button>
apps/web/src/features/pos/PosPage.jsx:443:            <button className="btn btn-primary" disabled={saving || !bill.lines.length || !!problem} onClick={() => save({ print: settings.primaryAction === 'save-print' })}>
apps/web/src/features/pos/PosPage.jsx:445:            <button className="btn btn-secondary" disabled={saving || !bill.lines.length || !!problem} onClick={() => save({ print: settings.primaryAction !== 'save-print' })}>
apps/web/src/features/pos/PosPage.jsx:447:            <button className="btn btn-link" style={{ fontSize: '0.75rem' }} onClick={actions.help}>Keyboard shortcuts (F1)</button>
apps/web/src/features/pos/PosPage.jsx:477:      <div className="flex justify-end mt-4"><button className="btn btn-primary" onClick={onClose}>Close</button></div>
apps/web/src/features/pos/PosPage.jsx:490:      <div className="flex gap-2 justify-end mt-4"><button className="btn btn-secondary" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => onPick(u)}>Change</button></div>
apps/web/src/features/pos/PosPage.jsx:507:          <button className="icon-btn" aria-label="Remove charge" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><X size={14} /></button>
apps/web/src/features/pos/PosPage.jsx:510:      {rows.length < 10 && <button className="btn btn-secondary" onClick={() => setRows((r) => [...r, { name: '', amount: '', gstRate: 18 }])}>+ Add charge</button>}
apps/web/src/features/pos/PosPage.jsx:511:      <div className="flex gap-2 justify-end mt-4"><button className="btn btn-secondary" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => onSave(clean)}>Apply</button></div>
apps/web/src/features/pos/PosPage.jsx:530:          <button className="icon-btn" aria-label="Remove row" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><X size={14} /></button>
apps/web/src/features/pos/PosPage.jsx:533:      {rows.length < 6 && <button className="btn btn-secondary" onClick={() => setRows((r) => [...r, { mode: modes[1] || 'cash', amount: '' }])}>+ Add payment</button>}
apps/web/src/features/pos/PosPage.jsx:538:        <button className="btn btn-secondary" onClick={() => { setRows([]); }}>Pay nothing (all credit)</button>
apps/web/src/features/pos/PosPage.jsx:539:        <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
apps/web/src/features/pos/PosPage.jsx:540:        <button className="btn btn-primary" disabled={!!problem} onClick={() => onSave(list.filter((l) => l.amount > 0))}>Apply</button>
apps/web/src/features/pos/PosPage.jsx:573:        <div className="pos-row"><input className="form-input" placeholder="Name" value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} /><input className="form-input" placeholder="Phone" value={add.phone} onChange={(e) => setAdd({ ...add, phone: e.target.value })} /><button className="btn btn-primary" disabled={!add.name.trim()} onClick={create}>Add</button></div>
apps/web/src/features/pos/PosPage.jsx:575:        <button className="btn btn-secondary" onClick={() => setAdd({ name: q.match(/\d/) ? '' : q, phone: q.match(/^\d+$/) ? q : '' })}>+ New customer</button>
apps/web/src/features/pos/PosPage.jsx:577:      <div className="flex gap-2 justify-end mt-4"><button className="btn btn-secondary" onClick={() => onPick(null)}>Walk-in (no customer)</button><button className="btn btn-secondary" onClick={onClose}>Cancel</button></div>
apps/web/src/features/pos/PosPage.jsx:599:              <td><button className="btn btn-secondary" style={{ padding: '0.1rem 0.5rem', fontSize: '0.75rem' }} onClick={() => reprint(b)}>Reprint</button>{b.status !== 'cancelled' && <button className="btn btn-secondary" style={{ padding: '0.1rem 0.5rem', fontSize: '0.75rem', marginLeft: 4 }} onClick={() => cancel(b)}>Cancel</button>}</td></tr>
apps/web/src/features/pos/PosPage.jsx:602:      <div className="flex justify-end mt-4"><button className="btn btn-primary" onClick={onClose}>Close</button></div>
apps/web/src/features/pos/PosPage.jsx:624:      <div className="flex gap-2 justify-end mt-4"><button className="btn btn-secondary" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!f.name.trim()} onClick={save}>Add</button></div>
apps/web/src/features/pos/PosPage.jsx:658:      <div className="flex gap-2 justify-end mt-4"><button className="btn btn-secondary" onClick={onClose}>Close</button><button className="btn btn-primary" disabled={state.busy} onClick={run}>{state.busy ? 'Importing…' : 'Import'}</button></div>
apps/web/src/features/pos/PosSettingsDrawer.jsx:65:          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
apps/web/src/features/pos/PosSettingsDrawer.jsx:66:          <button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
apps/web/src/features/public/PublicPages.jsx:72:          <button key={v} type="button" role="radio" aria-checked={interval === v}
apps/web/src/features/gst-returns/GSTReturns.jsx:498:          <button type="button" onClick={() => toggleFiled('gstr1')}
apps/web/src/features/gst-returns/GSTReturns.jsx:503:          <button type="button" onClick={() => toggleFiled('gstr3b')}
apps/web/src/features/gst-returns/GSTReturns.jsx:577:          <button key={tab.id} role="tab" aria-selected={activeTab === tab.id} className={`btn btn-sm ${activeTab === tab.id ? 'btn-primary' : 'btn-secondary'}`}
apps/web/src/features/gst-returns/Gstr1Page.jsx:15:            <button className="btn btn-primary" onClick={exportGSTR1JSON} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><Upload size={13} /> JSON Export</button>
apps/web/src/features/gst-returns/Gstr1Page.jsx:17:              <button className="btn btn-secondary" onClick={onSaveAmend} disabled={savingPack} title="After GSTR-1 is filed and before GSTR-3B: what changed since, as GSTR-1A" style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}>GSTR-1A</button>
apps/web/src/features/gst-returns/Gstr1Page.jsx:20:              <button className="btn btn-primary" onClick={onSavePack} disabled={savingPack} title="Check the return and keep it for review and filing (Return Register)" style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><ClipboardCheck size={13} /> {savingPack ? 'Saving…' : 'Save filing pack'}</button>
apps/web/src/features/gst-returns/Gstr1Page.jsx:22:            <button className="btn btn-secondary" onClick={exportB2B} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><Download size={13} /> B2B</button>
apps/web/src/features/gst-returns/Gstr1Page.jsx:23:            <button className="btn btn-secondary" onClick={exportB2C} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><Download size={13} /> B2C</button>
apps/web/src/features/gst-returns/Gstr1Page.jsx:24:            <button className="btn btn-secondary" onClick={exportHSN} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><Download size={13} /> HSN</button>
apps/web/src/features/gst-returns/Gstr1Page.jsx:25:            <button className="btn btn-secondary" onClick={exportCDNR} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><Download size={13} /> CDNR</button>
apps/web/src/features/gst-returns/Gstr1Page.jsx:26:            <button className="btn btn-secondary" onClick={exportDocSummary} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><Download size={13} /> Docs</button>
apps/web/src/features/gst-returns/Gstr1Page.jsx:28:              <button className="btn btn-secondary" onClick={() => markFiled('gstr1')} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem', marginLeft: 'auto', color: '#059669', borderColor: '#bbf7d0' }}>
apps/web/src/features/gst-returns/FilingGuidePage.jsx:31:                    <button key={tab.id} className={`btn ${guideTab === tab.id ? 'btn-primary' : 'btn-secondary'}`}
apps/web/src/features/gst-returns/Gstr2bPage.jsx:61:              <button className="btn btn-primary" onClick={() => gstr2bInputRef.current?.click()} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:64:              <button className="btn btn-secondary" onClick={() => downloadJSON('GSTR-2B-sample.json', GSTR2B_SAMPLE)}
apps/web/src/features/gst-returns/Gstr2bPage.jsx:72:                    <button className="btn btn-primary" onClick={onSaveIms} disabled={savingPack} title="What to accept, reject or keep pending in IMS, from this reconciliation" style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:76:                  <button className="btn btn-secondary" onClick={exportReconCSV} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:79:                  <button className="btn btn-secondary" onClick={() => { setGstr2bData(null); setGstr2bFilter('all'); }} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:113:                      <button key={s.k}
apps/web/src/features/gst-returns/Gstr3bPage.jsx:15:            <button className="btn btn-secondary" onClick={exportGSTR3B} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><Download size={13} /> 3B CSV</button>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:16:            <button className="btn btn-primary" onClick={exportGSTR3BJSON} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><Upload size={13} /> 3B JSON</button>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:18:              <button className="btn btn-primary" onClick={onSavePack} disabled={savingPack} title="Check the return and keep it for review and filing (Return Register)" style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><ClipboardCheck size={13} /> {savingPack ? 'Saving…' : 'Save filing pack'}</button>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:21:              <button className="btn btn-secondary" onClick={() => markFiled('gstr3b')} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem', marginLeft: 'auto', color: '#059669', borderColor: '#bbf7d0' }}>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:175:                        <td>Unpaid {onRecordRcm && <button className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem', marginLeft: 6 }} onClick={() => onRecordRcm(b)}>Record payment</button>}</td>
apps/web/src/features/gst-returns/TdsPage.jsx:112:                <button className="btn btn-secondary" onClick={exportTDSCSV} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }} disabled={tdsRows.length === 0}>
apps/web/src/features/gst-returns/TdsPage.jsx:165:                <button className="btn btn-secondary" onClick={exportTCSCSV} style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }} disabled={tcsRows.length === 0}>
apps/web/src/features/gst-returns/gstHelpers.jsx:516:              <button className="icon-btn" onClick={e => { e.stopPropagation(); setChecked(p => ({ ...p, [i]: !p[i] })); }}
apps/web/src/features/dev/UiGallery.jsx:115:            <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={toggle}>
apps/web/src/features/dev/UiGallery.jsx:118:            <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setBrand(brand === 'vyapar' ? 'ledgora' : 'vyapar')}>
apps/web/src/features/dev/UiGallery.jsx:121:            <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setUiMode(mode === 'vyapar' ? 'classic' : 'vyapar')}>
apps/web/src/features/dev/UiGallery.jsx:130:          <button type="button" className="ui-btn ui-btn-primary">Primary</button>
apps/web/src/features/dev/UiGallery.jsx:131:          <button type="button" className="ui-btn ui-btn-secondary">Secondary</button>
apps/web/src/features/dev/UiGallery.jsx:132:          <button type="button" className="ui-btn ui-btn-ghost">Ghost link</button>
apps/web/src/features/dev/UiGallery.jsx:133:          <button type="button" className="ui-btn ui-btn-danger">Delete</button>
apps/web/src/features/dev/UiGallery.jsx:134:          <button type="button" className="ui-btn ui-btn-primary" disabled>Disabled</button>
apps/web/src/features/dev/UiGallery.jsx:153:        <FilterBar right={<button type="button" className="ui-btn ui-btn-secondary">Export</button>}>
apps/web/src/features/dev/UiGallery.jsx:165:            <button key={k} type="button" className={`ui-btn ui-btn-sm ${tableState === k ? 'ui-btn-primary' : 'ui-btn-secondary'}`} onClick={() => setTableState(k)}>
apps/web/src/features/dev/UiGallery.jsx:177:          empty={<EmptyState title="No invoices yet" hint="Your first sale shows up here." illustration={<FileSpreadsheet size={32} />} action={<button type="button" className="ui-btn ui-btn-primary">+ Add Sale</button>} secondary={<button type="button" className="ui-btn ui-btn-secondary">Import from Excel</button>} />}
apps/web/src/features/dev/UiGallery.jsx:251:          <PromoCard icon={<Users size={24} />} title="Invite your accountant" text="Give your CA read-only access to reports." action={<button type="button" className="ui-btn ui-btn-primary ui-btn-sm">Invite</button>} />
apps/web/src/features/dev/UiGallery.jsx:257:          <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setModal(true)}>Open modal</button>
apps/web/src/features/dev/UiGallery.jsx:258:          <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setDirtyModal(true)}>Modal with unsaved changes</button>
apps/web/src/features/dev/UiGallery.jsx:259:          <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setDrawer(true)}>Open drawer</button>
apps/web/src/features/dev/UiGallery.jsx:260:          <button type="button" className="ui-btn ui-btn-secondary" onClick={() => toast('Saved', 'success')}>Toast</button>
apps/web/src/features/dev/UiGallery.jsx:262:        <Modal open={modal} onClose={() => setModal(false)} title="Add Party" footer={<><button type="button" className="ui-btn ui-btn-secondary" onClick={() => setModal(false)}>Cancel</button><button type="button" className="ui-btn ui-btn-primary" onClick={() => setModal(false)}>Save</button></>}>
apps/web/src/features/dev/UiGallery.jsx:294:          left={<button type="button" className="ui-btn ui-btn-ghost">Back</button>}
apps/web/src/features/dev/UiGallery.jsx:295:          right={<><button type="button" className="ui-btn ui-btn-secondary">Save &amp; New</button><button type="button" className="ui-btn ui-btn-primary">Save</button></>}
apps/web/src/features/parties/PartyGroupsModal.jsx:141:            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => startRename(g)} aria-label={`Rename ${g.name}`}>
apps/web/src/features/parties/PartyGroupsModal.jsx:144:            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => remove(g)} disabled={saving} aria-label={`Delete ${g.name}`}>
apps/web/src/features/parties/PartyGroupsModal.jsx:160:          <button type="button" className="ui-btn ui-btn-primary" onClick={startAdd}>
apps/web/src/features/parties/PartyGroupsModal.jsx:201:            <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setRemoving(null)}>
apps/web/src/features/parties/PartyGroupsModal.jsx:204:            <button type="button" className="ui-btn ui-btn-danger" disabled={!removing.moveTo || saving} onClick={() => remove(removing.group, removing.moveTo)}>
apps/web/src/features/parties/PartyGroupsModal.jsx:243:            <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setForm(NO_FORM)}>
apps/web/src/features/parties/PartyGroupsModal.jsx:246:            <button type="submit" className="ui-btn ui-btn-primary" disabled={saving}>
apps/web/src/features/parties/ClientModal.jsx:122:          <button type="button" className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
apps/web/src/features/parties/ClientModal.jsx:252:                  <button type="button" className="icon-btn icon-btn-red" aria-label="Remove rate"
apps/web/src/features/parties/ClientModal.jsx:329:          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
apps/web/src/features/parties/ClientModal.jsx:330:          <button type="button" className="btn btn-primary" onClick={handleSave}>{isEditing ? 'Update Client' : 'Save Client'}</button>
apps/web/src/features/parties/ClientsView.jsx:748:          <button className="btn btn-secondary" onClick={() => downloadCsv(CLIENT_TEMPLATE, 'Clients-import-template.csv')} title="A CSV with the columns Import CSV reads, and two example rows">
apps/web/src/features/parties/ClientsView.jsx:751:          <button className="btn btn-secondary" onClick={() => csvInputRef.current?.click()}>
apps/web/src/features/parties/ClientsView.jsx:754:          <button className="btn btn-secondary" onClick={() => setShowGroups(true)}>
apps/web/src/features/parties/ClientsView.jsx:757:          <button className="btn btn-secondary" onClick={() => openAddClient()}>
apps/web/src/features/parties/ClientsView.jsx:760:          <button className="btn btn-primary" onClick={onNew}>
apps/web/src/features/parties/ClientsView.jsx:776:          {search && <button className="icon-btn" onClick={() => setSearch('')}><X size={14} /></button>}
apps/web/src/features/parties/ClientsView.jsx:793:              <button className="btn btn-secondary" onClick={() => openAddClient()} style={{ marginTop: '0.5rem' }}>
apps/web/src/features/parties/ClientsView.jsx:862:                      <button className="btn btn-secondary" style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}
apps/web/src/features/parties/ClientsView.jsx:868:                      <button className="btn btn-secondary" style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}
apps/web/src/features/parties/ClientsView.jsx:914:                        <button className="btn btn-primary" style={{ fontSize: '0.8rem', padding: '0.4rem 1rem' }} onClick={onNew}>
apps/web/src/features/parties/ClientsView.jsx:959:                                        <button className="icon-btn icon-btn-blue" onClick={() => onEdit(bill)} title="Edit Invoice">
apps/web/src/features/parties/ClientsView.jsx:963:                                      <button className="icon-btn icon-btn-blue" onClick={() => onDuplicate(bill)} title="Duplicate Invoice">
apps/web/src/features/parties/ClientsView.jsx:966:                                      <button className="icon-btn icon-btn-green" onClick={() => shareWhatsApp(bill)} title="WhatsApp">
apps/web/src/features/parties/ClientsView.jsx:969:                                      <button className="icon-btn icon-btn-blue" onClick={() => shareEmail(bill)} title="Email">
apps/web/src/features/parties/ClientsView.jsx:972:                                      <button className="icon-btn icon-btn-red" onClick={() => handleDeleteBill(bill.id)} title="Delete Invoice">
apps/web/src/features/parties/ClientsView.jsx:987:                          <button className="btn btn-secondary" style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }} onClick={() => openEditClient(savedClient)}>
apps/web/src/features/parties/ClientsView.jsx:990:                          <button className="btn btn-secondary" style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem', color: '#dc2626', borderColor: '#fecaca' }} onClick={() => handleDeleteClient(savedClient.id)}>
apps/web/src/features/parties/ClientsView.jsx:995:                        <button className="btn btn-secondary" style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }} onClick={() => openAddClient({ name: clientName })}>
apps/web/src/features/parties/ClientsView.jsx:1011:          <button className="btn btn-secondary" onClick={() => loadMore()} disabled={clientsLoading}>
apps/web/src/features/filing/Itr4Page.jsx:248:      <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={save}>
apps/web/src/features/filing/Itr4Page.jsx:343:      <button type="button" className="btn btn-secondary" onClick={fromBooks}>
apps/web/src/features/filing/Itr4Page.jsx:397:      <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={save}>
apps/web/src/features/filing/Itr4Page.jsx:650:              <button type="button" className="btn btn-primary" onClick={() => confirm('ais')}>
apps/web/src/features/filing/Itr4Page.jsx:653:              <button type="button" className="btn btn-secondary" onClick={() => confirm('tis')}>
apps/web/src/features/filing/Itr4Page.jsx:671:          <button type="button" className="btn btn-link" onClick={() => setPreview(null)}>
apps/web/src/features/filing/Itr4Page.jsx:774:      <button type="button" className="btn btn-primary" onClick={run} disabled={busy}>
apps/web/src/features/filing/EditLogPage.jsx:103:            {next && <button className="btn btn-secondary" style={{ marginTop: 12 }} disabled={busy} onClick={() => load(next)}>{busy ? 'Loading…' : 'Load older'}</button>}
apps/web/src/features/filing/ReturnRegister.jsx:157:              <button type="button" className="btn btn-secondary" disabled={!!building || !businessId} onClick={prepareGstr9} title="The annual return, worked out from this year's filed GSTR-1 and GSTR-3B">
apps/web/src/features/filing/ReturnRegister.jsx:160:              <button type="button" className="btn btn-secondary" disabled={!!building || !businessId} onClick={prepareGstr9c} title="Reconcile the year's books with GSTR-9 (self-certified)">
apps/web/src/features/filing/ReturnRegister.jsx:194:              <button type="button" className="btn-link" style={{ background: 'none', border: 'none', padding: 0, color: 'var(--primary)', cursor: 'pointer' }} onClick={changeTrackFrom}>
apps/web/src/features/filing/ReturnRegister.jsx:236:                      <button type="button" className="btn btn-secondary" style={{ padding: '0.25rem 0.6rem', fontSize: '0.8rem' }} disabled={!!building || !can('filing:prepare')} onClick={() => prepareGst(r)} title="Build it from your books on the server">
apps/web/src/features/filing/ReturnRegister.jsx:240:                      <button type="button" className="btn btn-secondary" style={{ padding: '0.25rem 0.6rem', fontSize: '0.8rem' }} disabled={!!building || !can('filing:prepare')} onClick={prepareGstr4}>
apps/web/src/features/filing/ReturnRegister.jsx:244:                      <button type="button" className="btn btn-secondary" style={{ padding: '0.25rem 0.6rem', fontSize: '0.8rem' }} disabled={!!building || !can('filing:prepare')} onClick={() => prepareCmp08(r)}>
apps/web/src/features/filing/Itr3Page.jsx:327:            <button type="button" className="btn btn-secondary" onClick={() => setTds(tds.filter((_, j) => j !== i))}>
apps/web/src/features/filing/Itr3Page.jsx:333:      <button type="button" className="btn btn-secondary" onClick={() => setTds([...tds, { tan: '', name: '', section: '94C', gross: 0, tdsDeducted: 0, tdsClaimed: 0, headOfIncome: 'BP' }])}>
apps/web/src/features/filing/Itr3Page.jsx:345:      <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={save}>
apps/web/src/features/filing/Itr3Page.jsx:506:      <button type="button" className="btn btn-secondary" style={{ marginTop: 12 }} onClick={load}>
apps/web/src/features/filing/Itr3Page.jsx:548:      <button type="button" className="btn btn-primary" onClick={run} disabled={busy}>
apps/web/src/features/filing/Itr3Page.jsx:595:            <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={save}>
apps/web/src/features/filing/Itr3Page.jsx:637:            <button type="button" className="btn btn-secondary" onClick={() => navigate('/fixed-assets')}>
apps/web/src/features/filing/FilingPackPage.jsx:112:          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
apps/web/src/features/filing/FilingPackPage.jsx:113:          <button className="btn btn-primary" onClick={save} disabled={busy || (needsArn && arn.trim().length !== 15)}>{busy ? 'Saving…' : 'Record'}</button>
apps/web/src/features/filing/FilingPackPage.jsx:256:            <button className="btn btn-primary" onClick={download} disabled={busy}><Download size={15} /> Download file</button>
apps/web/src/features/filing/FilingPackPage.jsx:258:              <button className="btn btn-secondary" onClick={sendForReview} disabled={busy || !pack.ready}>
apps/web/src/features/filing/FilingPackPage.jsx:264:                <button className="btn btn-primary" onClick={approve} disabled={busy}><ClipboardCheck size={15} /> Approve</button>
apps/web/src/features/filing/FilingPackPage.jsx:265:                <button className="btn btn-secondary" onClick={sendBack} disabled={busy}>Send back</button>
apps/web/src/features/filing/FilingPackPage.jsx:269:              <button className="btn btn-secondary" onClick={comparePortal} disabled={busy} title="Check the pack against the figures the portal auto-filled">Compare with portal</button>
apps/web/src/features/filing/FilingPackPage.jsx:272:              <button className="btn btn-primary" onClick={() => act(() => gspGstnUpload(pack.id), gsp.sandbox ? 'Sent to the sandbox' : 'Sent to the GST portal. Check its status in a minute.')} disabled={busy}>Upload to GST portal</button>
apps/web/src/features/filing/FilingPackPage.jsx:275:              <button className="btn btn-secondary" onClick={() => act(async () => { const r = await gspGstnStatus(pack.id); if (r.errors?.length) throw new Error(r.errors[0]); }, 'Status updated')} disabled={busy}>Check status{pack.gspStatus ? ` (${pack.gspStatus})` : ''}</button>
apps/web/src/features/filing/FilingPackPage.jsx:277:            {canFile && <button className="btn btn-primary" onClick={() => setRecording(true)} disabled={busy}>{pack.kind === 'ims' ? 'Record as done' : 'Record as filed'}</button>}
apps/web/src/features/filing/FilingPackPage.jsx:279:              <button className="btn btn-secondary" onClick={reopen} disabled={busy}>Reopen</button>
apps/web/src/features/filing/FilingPackPage.jsx:331:              {canEditAcks && <button className="btn btn-secondary" onClick={saveAcks} disabled={busy}>Save accepted warnings</button>}
apps/web/src/features/filing/FilingPackPage.jsx:356:            <button className="btn btn-secondary" onClick={postComment} disabled={busy || !comment.trim()}>Post</button>
apps/web/src/features/filing/FilingPackPage.jsx:370:          <button className="btn btn-secondary" style={{ marginTop: 12 }} onClick={() => setShowFile((s) => !s)} aria-expanded={showFile}>
apps/web/src/features/filing/PracticePage.jsx:30:          <button type="button" className="btn-link" style={{ background: 'none', border: 'none', padding: 0, color: 'var(--primary)', cursor: 'pointer', textAlign: 'left' }} onClick={() => onOpen(p.id)}>
apps/web/src/features/filing/PracticePage.jsx:115:              <button className="btn btn-secondary" style={{ padding: '0.25rem 0.6rem', fontSize: '0.8rem' }} disabled={!!opening} onClick={() => open(c.orgId, '/filing')}>
apps/web/src/features/cashbank/CashBankWidgets.jsx:29:    <button type="button" className="glass-panel p-4" style={{ textAlign: 'left', cursor: 'pointer', border: tone === 'bad' ? '1px solid #dc2626' : undefined }} onClick={go}>
apps/web/src/features/cashbank/CashBankPage.jsx:62:    <div className="flex gap-2 justify-end mt-4"><button className="btn btn-secondary" onClick={onCancel} disabled={busy}>Cancel</button><button className="btn btn-primary" onClick={run} disabled={disabled || busy}>{busy ? 'Saving…' : label}</button></div>
apps/web/src/features/cashbank/CashBankPage.jsx:128:        <EmptyState title="Cash & Bank needs the accounting ledger" hint="Balances come from the ledger. Turn it on in Accounting › Ledger setup first." action={<button className="btn btn-primary" onClick={() => navigate('/accounting/setup')}>Go to Ledger setup</button>} />
apps/web/src/features/cashbank/CashBankPage.jsx:135:            <button className="btn btn-primary" onClick={() => toggle({ enabled: true })}>Turn on Cash & Bank</button>
apps/web/src/features/cashbank/CashBankPage.jsx:156:              <button className="btn btn-secondary" style={small} onClick={async () => { if (await confirmAction({ title: 'Turn off Cash & Bank?', message: 'The screens go away; everything recorded stays in the books.', confirmLabel: 'Turn off', tone: 'warning' })) toggle({ enabled: false }); }}>Turn off</button>
apps/web/src/features/cashbank/CashBankPage.jsx:192:                  <td>{cashbankRefLink(r.refType) ? <button className="btn btn-secondary" style={small} onClick={() => navigate(cashbankRefLink(r.refType))}>{refTypeLabel(r.refType)}</button> : refTypeLabel(r.refType)}</td>
apps/web/src/features/cashbank/CashBankPage.jsx:304:            <button type="button" className="btn btn-secondary" style={small} disabled={!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.ifsc.trim().toUpperCase())} onClick={lookup}>Find branch</button>
apps/web/src/features/cashbank/CashBankPage.jsx:345:        <Can do="cashbank:write"><button className="btn btn-primary" onClick={() => setForm({})}><Plus size={16} /> Add Bank Account</button></Can>
apps/web/src/features/cashbank/CashBankPage.jsx:359:                <button className="btn btn-secondary" style={small} onClick={() => setForm({ ...b, openingBalance: String(b.openingBalance) })}>Edit</button>
apps/web/src/features/cashbank/CashBankPage.jsx:360:                <button className="icon-btn icon-btn-red" aria-label={`Delete ${b.label}`} onClick={() => remove(b)}><Trash2 size={14} /></button>
apps/web/src/features/cashbank/CashBankPage.jsx:386:      <button className="btn btn-secondary" style={{ marginBottom: 8 }} onClick={onBack}><ArrowLeft size={14} /> Bank accounts</button>
apps/web/src/features/cashbank/CashBankPage.jsx:393:            <button className="btn btn-secondary" style={small} onClick={() => setModal('deposit')}>Deposit</button>
apps/web/src/features/cashbank/CashBankPage.jsx:394:            <button className="btn btn-secondary" style={small} onClick={() => setModal('withdraw')}>Withdraw</button>
apps/web/src/features/cashbank/CashBankPage.jsx:395:            <button className="btn btn-secondary" style={small} onClick={() => setModal('transfer')}>Transfer</button>
apps/web/src/features/cashbank/CashBankPage.jsx:396:            <button className="btn btn-secondary" style={small} onClick={() => setModal('adjust')}>Adjust</button>
apps/web/src/features/cashbank/CashBankPage.jsx:442:            <button className="btn btn-secondary" style={small} onClick={() => setModal('adjust')}>Adjust Cash</button>
apps/web/src/features/cashbank/CashBankPage.jsx:443:            <button className="btn btn-secondary" style={small} onClick={() => setModal('count')}>Day-end count</button>
apps/web/src/features/cashbank/CashBankPage.jsx:506:      <div style={{ marginBottom: '0.75rem' }}><Can do="cashbank:write"><button className="btn btn-primary" onClick={() => setForm({})}><Plus size={16} /> Transfer Money</button></Can></div>
apps/web/src/features/cashbank/CashBankPage.jsx:513:                <td style={{ whiteSpace: 'nowrap' }}><Can do="cashbank:write"><button className="btn btn-secondary" style={small} onClick={() => setForm(t)}>Edit</button><button className="icon-btn icon-btn-red" aria-label="Delete transfer" onClick={() => remove(t)}><Trash2 size={14} /></button></Can></td></tr>
apps/web/src/features/cashbank/CashBankPage.jsx:562:        <span style={{ marginLeft: 'auto' }}><Can do="cashbank:write"><button className="btn btn-primary" onClick={() => setAdd({ partyId: '', number: '', amount: '', chequeDate: localToday(), receivedDate: localToday(), bankAccountId: '', reminderDays: 3, notes: '', autoAllocate: true })}><Plus size={16} /> Add Cheque</button></Can></span>
apps/web/src/features/cashbank/CashBankPage.jsx:579:                        <Can do="cashbank:write"> <button className="btn btn-secondary" style={small} onClick={() => setNotice({ cheque: c, date: c.noticeServedOn || localToday() })}>{c.noticeServedOn ? `Notice served ${c.noticeServedOn}` : 'Notice served…'}</button></Can>
apps/web/src/features/cashbank/CashBankPage.jsx:584:                    <button key={b.action} className={`btn btn-${b.tone === 'danger' ? 'secondary' : b.tone}`} style={{ ...small, marginRight: 4, ...(b.tone === 'danger' ? { color: '#dc2626' } : {}) }} onClick={() => setAct({ cheque: c, action: b.action, date: localToday(), bankAccountId: c.bankAccountId || '', charges: '', chargeTo: 'party', note: '' })}>{b.label}</button>
apps/web/src/features/cashbank/CashBankPage.jsx:660:      <div style={{ marginBottom: '0.75rem' }}><Can do="cashbank:write"><button className="btn btn-primary" onClick={() => setForm(blankLoan())}><Plus size={16} /> Add Loan</button></Can></div>
apps/web/src/features/cashbank/CashBankPage.jsx:756:      <button className="btn btn-secondary" style={{ marginBottom: 8 }} onClick={onBack}><ArrowLeft size={14} /> Loan accounts</button>
apps/web/src/features/cashbank/CashBankPage.jsx:762:            {loan.status === 'active' && <button className="btn btn-primary" onClick={() => startPay('emi')}>Make Payment</button>}
apps/web/src/features/cashbank/CashBankPage.jsx:763:            <button className="btn btn-secondary" onClick={() => startPay('topup')}>Increase Loan</button>
apps/web/src/features/cashbank/CashBankPage.jsx:764:            {loan.status === 'active' && <button className="btn btn-secondary" onClick={() => setCredit({ date: fyEndOf(localToday()), amount: String(loan.nextDue?.interest || ''), notes: '' })}>Credit interest</button>}
apps/web/src/features/cashbank/CashBankPage.jsx:765:            {loan.payments.length === 0 && <button className="icon-btn icon-btn-red" aria-label={`Delete ${loan.name}`} onClick={removeLoan}><Trash2 size={14} /></button>}
apps/web/src/features/cashbank/CashBankPage.jsx:767:          <button className="btn btn-secondary" onClick={() => (statement ? setStatement(null) : showStatement())}>{statement ? 'Schedule' : 'Statement'}</button>
apps/web/src/features/cashbank/CashBankPage.jsx:796:                <td><Can do="cashbank:write"><button className="icon-btn icon-btn-red" aria-label="Delete interest credit" onClick={() => removeCredit(cr)}><Trash2 size={14} /></button></Can></td></tr>
apps/web/src/features/cashbank/CashBankPage.jsx:818:                <td><Can do="cashbank:write"><button className="icon-btn icon-btn-red" aria-label="Delete payment" onClick={() => removePayment(p)}><Trash2 size={14} /></button></Can></td></tr>
apps/web/src/features/cashbank/CashBankPage.jsx:962:          <Can do="cashbank:write"><button className="btn btn-primary" onClick={finish} disabled={balance === '' || (difference !== 0 && !reason.trim())}>Finish reconciliation</button></Can>
apps/web/src/features/items/BomDialog.jsx:104:                <button type="button" className="icon-btn icon-btn-red" title="Remove component" onClick={() => setLines((cur) => (cur.length > 1 ? cur.filter((_, j) => j !== i) : [blankLine()]))}>
apps/web/src/features/items/BomDialog.jsx:110:          <button className="btn btn-secondary" onClick={() => setLines((cur) => [...cur, blankLine()])}>
apps/web/src/features/items/InventoryView.jsx:292:          <button className="btn btn-secondary" onClick={() => downloadCsv(PRODUCT_TEMPLATE, 'Products-import-template.csv')}
apps/web/src/features/items/InventoryView.jsx:296:          <button className="btn btn-secondary" onClick={() => csvInputRef.current?.click()}>
apps/web/src/features/items/InventoryView.jsx:299:          <button className="btn btn-secondary" onClick={() => setBulkEdit(true)} disabled={!products.length || bulkEdit || hideCost}
apps/web/src/features/items/InventoryView.jsx:303:          <button className="btn btn-primary" onClick={openAdd}>
apps/web/src/features/items/InventoryView.jsx:316:          {search && <button className="icon-btn" onClick={() => setSearch('')} title="Clear search" aria-label="Clear search"><X size={14} /></button>}
apps/web/src/features/items/InventoryView.jsx:480:                      <button type="button" className="btn btn-secondary" onClick={() => updateField('image', '')}>Remove</button>
apps/web/src/features/items/InventoryView.jsx:498:                      <button type="button" className="icon-btn icon-btn-red" aria-label="Remove batch"
apps/web/src/features/items/InventoryView.jsx:502:                  <button type="button" className="btn btn-secondary"
apps/web/src/features/items/InventoryView.jsx:530:              <button className="btn btn-secondary" onClick={closeForm}>Cancel</button>
apps/web/src/features/items/InventoryView.jsx:531:              <button className="btn btn-primary" onClick={handleSave}>
apps/web/src/features/items/InventoryView.jsx:556:              <button className="btn btn-primary" onClick={openAdd}><Plus size={18} /> Add Product</button>
apps/web/src/features/items/InventoryView.jsx:598:                          <button className="icon-btn icon-btn-blue" title="Bill of materials — what one unit is made of"
apps/web/src/features/items/InventoryView.jsx:604:                          <button className="icon-btn icon-btn-blue" title="Assemble — make from the bill of materials"
apps/web/src/features/items/InventoryView.jsx:609:                        <button className="icon-btn icon-btn-blue" onClick={() => openEdit(product)} title="Edit">
apps/web/src/features/items/InventoryView.jsx:612:                        <button className="icon-btn icon-btn-red" onClick={() => handleDelete(product.id)} title="Delete">
apps/web/src/features/items/ProductBulkEdit.jsx:66:          <button type="button" className="btn btn-secondary" onClick={() => onDone(false)} disabled={saving}><X size={15} /> Cancel</button>
apps/web/src/features/items/ProductBulkEdit.jsx:67:          <button type="button" className="btn btn-primary" onClick={saveAll} disabled={saving || !changedIds.length}>
apps/web/src/features/assets/AssetsPage.jsx:134:                  <button type="button" className="btn btn-secondary" onClick={() => setForm({ ...a })}>
apps/web/src/features/assets/AssetsPage.jsx:138:                    <button type="button" className="btn btn-secondary" onClick={() => clearSale(a)}>
apps/web/src/features/assets/AssetsPage.jsx:142:                    <button type="button" className="btn btn-secondary" onClick={() => setSale({ id: a.id, name: a.name, date: localToday(), proceeds: null, expenses: null })}>
apps/web/src/features/assets/AssetsPage.jsx:146:                  <button type="button" className="btn btn-secondary" onClick={() => remove(a)}>
apps/web/src/features/assets/AssetsPage.jsx:169:          <button type="button" className="btn btn-primary" onClick={saveSale}>
apps/web/src/features/assets/AssetsPage.jsx:172:          <button type="button" className="btn btn-secondary" onClick={() => setSale(null)}>
apps/web/src/features/assets/AssetsPage.jsx:204:          <button type="button" className="btn btn-primary" onClick={save}>
apps/web/src/features/assets/AssetsPage.jsx:207:          <button type="button" className="btn btn-secondary" onClick={() => setForm(null)}>
apps/web/src/features/assets/AssetsPage.jsx:212:        <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => setForm({ ...BLANK })}>
apps/web/src/features/assets/AssetsPage.jsx:338:      <button type="button" className="btn btn-primary" onClick={post} disabled={busy}>
apps/web/src/features/assets/AssetsPage.jsx:402:      <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={save}>
apps/web/src/features/billing/SubscriptionInvoice.jsx:23:        <button type="button" className="btn btn-ghost" onClick={onBack}><ArrowLeft size={16} /> All invoices</button>
apps/web/src/features/billing/SubscriptionInvoice.jsx:24:        <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button>
apps/web/src/features/billing/PlanMatrix.jsx:29:                    <button type="button" className="btn btn-primary" disabled={!choosable || !!busy} onClick={() => onChoose(p.id)}>
apps/web/src/features/billing/BillingPage.jsx:76:        {owner && current.status === 'active' && <button type="button" className="btn btn-ghost" style={{ marginTop: 12 }} onClick={cancel}>Cancel plan</button>}
apps/web/src/features/billing/BillingPage.jsx:81:          <button key={v} type="button" role="radio" aria-checked={interval === v} className={`btn ${interval === v ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setInterval(v)}>{l}</button>
apps/web/src/features/billing/BillingPage.jsx:100:                    <td><button type="button" className="btn btn-ghost" onClick={() => setOpen(i.id)}>View</button></td>
apps/web/src/features/billing/PlanChip.jsx:29:      <button type="button" className={`plan-chip plan-chip-${s.tone}`} title={s.chip} aria-label={`Your plan: ${s.chip}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)} title="Your plan">
apps/web/src/features/billing/PlanChip.jsx:42:            {s.action !== 'manage' && <button type="button" className="btn btn-primary" onClick={go}>{s.action === 'choose' ? 'Choose a plan' : 'Upgrade'}</button>}
apps/web/src/features/billing/PlanChip.jsx:43:            <button type="button" className="btn btn-secondary" onClick={go}>Plan details</button>
apps/web/src/features/onboarding/FirstInvoiceGuide.jsx:58:            <div className="auth-actions"><button type="button" className="auth-link" onClick={() => setStep(1)}>Skip</button><button type="button" className="btn btn-primary" disabled={busy} onClick={saveCustomer}>{busy ? 'Saving…' : 'Save and continue'}</button></div>
apps/web/src/features/onboarding/FirstInvoiceGuide.jsx:70:            <div className="auth-actions"><button type="button" className="auth-link" onClick={() => setStep(2)}>Skip</button><button type="button" className="btn btn-primary" disabled={busy} onClick={saveItem}>{busy ? 'Saving…' : 'Save and continue'}</button></div>
apps/web/src/features/onboarding/FirstInvoiceGuide.jsx:80:            <div className="auth-actions"><button type="button" className="auth-link" onClick={() => onFinish(false)}>Take me to the app</button><button type="button" className="btn btn-primary" onClick={() => onFinish(true)}>Create the invoice</button></div>
apps/web/src/features/onboarding/WelcomeGuide.jsx:149:                    <button key={opt.id} type="button"
apps/web/src/features/onboarding/WelcomeGuide.jsx:270:                    <button type="button" className="btn btn-secondary" onClick={() => handleFileUpload('logo')}
apps/web/src/features/onboarding/WelcomeGuide.jsx:279:                    <button type="button" className="btn btn-secondary" onClick={() => handleFileUpload('signature')}
apps/web/src/features/onboarding/WelcomeGuide.jsx:333:                <button className="btn btn-secondary" onClick={handleSkip} style={{ fontSize: '0.85rem' }}>
apps/web/src/features/onboarding/WelcomeGuide.jsx:338:                <button className="btn btn-secondary" onClick={() => setStep(step - 1)}>
apps/web/src/features/onboarding/WelcomeGuide.jsx:346:                <button className="btn btn-primary" onClick={() => setStep(step + 1)} disabled={!canProceed()}>
apps/web/src/features/onboarding/WelcomeGuide.jsx:351:                <button className="btn btn-secondary" onClick={() => setStep(3)} style={{ fontSize: '0.85rem' }}>
apps/web/src/features/onboarding/WelcomeGuide.jsx:356:                <button className="btn btn-primary" onClick={handleFinish} disabled={saving}>
apps/web/src/features/onboarding/SetupWizard.jsx:107:          <button type="button" className="icon-btn" onClick={skip} title="Skip setup — I'll configure later"><X size={18} /></button>
apps/web/src/features/onboarding/SetupWizard.jsx:128:                <button key={key} type="button"
apps/web/src/features/onboarding/SetupWizard.jsx:154:              <button type="button" className="btn btn-secondary" style={{ fontSize: '0.82rem' }}
apps/web/src/features/onboarding/SetupWizard.jsx:182:                <button key={key} type="button" onClick={() => setPaperSize(key)}
apps/web/src/features/onboarding/SetupWizard.jsx:204:                <button key={key} type="button" onClick={() => setLanguage(key)}
apps/web/src/features/onboarding/SetupWizard.jsx:252:          <button type="button" className="btn btn-secondary" onClick={skip} style={{ fontSize: '0.82rem' }}>
apps/web/src/features/onboarding/SetupWizard.jsx:257:              <button type="button" className="btn btn-secondary" onClick={() => setStep(step - 1)}>
apps/web/src/features/onboarding/SetupWizard.jsx:262:              <button type="button" className="btn btn-primary" onClick={() => setStep(step + 1)}>
apps/web/src/features/onboarding/SetupWizard.jsx:266:              <button type="button" className="btn btn-primary" onClick={finish}
apps/web/src/features/recurring/RecurringInvoices.jsx:238:        <button className="btn btn-primary" onClick={openAdd}><Plus size={18} /> New Template</button>
apps/web/src/features/recurring/RecurringInvoices.jsx:254:              <button key={tpl.id} className="btn btn-primary" style={{ fontSize: '0.8rem', padding: '0.4rem 0.75rem' }}
apps/web/src/features/recurring/RecurringInvoices.jsx:275:                    <button key={cli.id} className="client-picker-item" onClick={() => selectClient(cli)}>
apps/web/src/features/recurring/RecurringInvoices.jsx:360:                    <button className="icon-btn icon-btn-red" onClick={() => removeItem(idx)} title="Remove item" aria-label="Remove item"><X size={14} /></button>
apps/web/src/features/recurring/RecurringInvoices.jsx:365:            <button className="btn btn-secondary" onClick={addItem} style={{ fontSize: '0.8rem', marginBottom: '1rem' }}>
apps/web/src/features/recurring/RecurringInvoices.jsx:370:              <button className="btn btn-secondary" onClick={closeForm}>Cancel</button>
apps/web/src/features/recurring/RecurringInvoices.jsx:371:              <button className="btn btn-primary" onClick={handleSave}><Save size={16} /> {editingId ? 'Update' : 'Save'}</button>
apps/web/src/features/recurring/RecurringInvoices.jsx:384:            <button className="btn btn-primary" onClick={openAdd}><Plus size={18} /> Create Template</button>
apps/web/src/features/recurring/RecurringInvoices.jsx:424:                          <button className="icon-btn icon-btn-green" onClick={() => generateNow(tpl)} title="Generate Now"><Play size={15} /></button>
apps/web/src/features/recurring/RecurringInvoices.jsx:425:                          <button className="icon-btn icon-btn-blue" onClick={() => toggleActive(tpl)} title={tpl.active !== false ? 'Pause' : 'Activate'}>
apps/web/src/features/recurring/RecurringInvoices.jsx:428:                          <button className="icon-btn icon-btn-blue" onClick={() => openEdit(tpl)} title="Edit"><Edit3 size={15} /></button>
apps/web/src/features/recurring/RecurringInvoices.jsx:429:                          <button className="icon-btn icon-btn-red" onClick={() => handleDelete(tpl.id)} title="Delete"><Trash2 size={15} /></button>
apps/web/src/features/reports/ReportTools.jsx:175:            <button className="btn btn-secondary" onClick={() => setDlg(null)}>
apps/web/src/features/reports/ReportTools.jsx:273:        <button className="btn btn-primary" disabled={!emails.length} onClick={create}>
apps/web/src/features/reports/ReportsView.jsx:753:                <button className="icon-btn" onClick={() => setAgingSearch('')}>
apps/web/src/components/ui/DataTable.jsx:198:            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={onClearFilters}>
apps/web/src/components/ui/DataTable.jsx:226:                      <button type="button" className="ui-sort" onClick={() => clickSort(c)}>
apps/web/src/components/ui/DataTable.jsx:275:            <button type="button" className="ui-icon-btn" aria-label="Previous page" disabled={!pagination.onPrev || pagination.hasPrev === false} onClick={pagination.onPrev}>
apps/web/src/components/ui/DataTable.jsx:278:            <button type="button" className="ui-icon-btn" aria-label="Next page" disabled={!pagination.cursor || !pagination.onNext} onClick={() => pagination.onNext(pagination.cursor)}>
apps/web/src/components/ui/UpgradeSheet.tsx:16:        <button className="icon-btn" style={{ float: 'right' }} onClick={() => setInfo(null)} title="Close"><X size={18} /></button>
apps/web/src/components/ui/UpgradeSheet.tsx:20:          <button className="btn btn-primary" onClick={() => { setInfo(null); window.location.assign('/settings/billing'); }}>See plans</button>
apps/web/src/components/ui/UpgradeSheet.tsx:21:          <button className="btn btn-secondary" onClick={() => setInfo(null)}>Not now</button>
apps/web/src/components/ui/LinesGrid.jsx:151:                  <button type="button" className="ui-icon-btn" aria-label={`Remove line ${row + 1}`} tabIndex={-1} onClick={() => removeRow(row)}>
apps/web/src/components/ui/LinesGrid.jsx:160:      <button type="button" className="ui-btn ui-btn-ghost ui-lines-add" onClick={() => addRow()}>
apps/web/src/components/ui/AttachmentField.jsx:29:            <button type="button" className="btn btn-secondary" style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}
apps/web/src/components/ui/AttachmentField.jsx:33:            <button type="button" className="icon-btn icon-btn-red" aria-label="Remove attachment" onClick={() => onChange(null)}><X size={14} /></button>
apps/web/src/components/ui/AttachmentField.jsx:36:          <button type="button" className="btn btn-secondary" style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }} disabled={busy}
apps/web/src/components/ui/Toast.jsx:70:              <button className="toast-action" onClick={() => { dismiss(t.id); t.action.onClick?.(); }}>
apps/web/src/components/ui/Toast.jsx:74:            <button className="toast-close" onClick={() => dismiss(t.id)}>
apps/web/src/components/ui/Modal.jsx:70:            <button type="button" className="ui-icon-btn ui-modal-x" onClick={requestClose} aria-label="Close">
apps/web/src/components/ui/Modal.jsx:95:          <button type="button" className="ui-icon-btn ui-modal-x" onClick={requestClose} aria-label="Close">
apps/web/src/components/ui/States.jsx:43:      {onRetry && <button type="button" className="btn btn-secondary" onClick={onRetry}>Try again</button>}
apps/web/src/components/ui/HelpButton.jsx:31:      <button type="button" className="icon-btn" title="How to use this section"
apps/web/src/components/ui/HelpButton.jsx:43:              <button className="icon-btn" onClick={() => setOpen(false)} title="Close (Esc)"><X size={18} /></button>
apps/web/src/components/ui/ActionBar.jsx:59:    <button type="button" className={`ui-btn ui-btn-${variant}`} {...rest} disabled={busy || rest.disabled} aria-busy={busy || undefined}>
apps/web/src/components/ui/LivePreview.jsx:45:          <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" aria-pressed={on} onClick={toggle}>
apps/web/src/components/ui/ConfirmModal.jsx:190:          <button type="button" className="btn btn-secondary" onClick={cancel}
apps/web/src/components/ui/ConfirmModal.jsx:194:          <button type="button"
apps/web/src/components/ui/DateInput.jsx:30:        <button type="button" className="ui-icon-btn" onClick={() => move(-1)} aria-label="Previous month">
apps/web/src/components/ui/DateInput.jsx:36:        <button type="button" className="ui-icon-btn" onClick={() => move(1)} aria-label="Next month">
apps/web/src/components/ui/DateInput.jsx:131:        <button type="button" className="ui-icon-btn" aria-label="Open calendar" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
apps/web/src/App.jsx:871:          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
apps/web/src/App.jsx:1316:      <button className="pwa-install-btn" onClick={handleInstallPWA}>
```

## Appendix E. Vyapar-to-SaaS comparison and implementation decisions

Evidence boundary: observations are from the desktop UI under an expired free plan, not Vyapar server internals. Creation of parties and sales, expenses, accounting, reminders and growth was paywalled; no transactions, sync, imports or messages were committed. Project evidence is static at `6c67d94`, not proof of runtime parity. The companion comparison and investigation documents contain the fuller observed details.

- Plans and provisioning: Vyapar displayed Gold/Retail Pro feature gates. This project has subscription/webhook logic in `apps/api/src/modules/billing.ts` and a read-only platform overview in `platform.ts` and `AdminPage.jsx`. PROPOSED: define versioned plans and server-enforced entitlements, trial/grace/suspension transitions and reconciliation; expose operator changes only with authorization, reason, audit and provider consistency. Do not copy prices or infer a competitor's back office.
- Sales and purchasing: Vyapar exposed invoice, quotation, proforma, payment, order, challan and return lists; order/challan empty states mention conversion. This project has navigation declarations and invoice cancellation, payment allocation, stock and ledger synchronization code. PROPOSED: preserve document identities and lineage across conversion, support partial payments/returns, prevent duplicate conversion, keep atomic stock/ledger effects and show status, totals, filters and failure states. A listed menu is not evidence the whole lifecycle works.
- Parties and items: Vyapar showed party balances and an item form with product/service, HSN, unit, pricing, tax, opening stock, minimum stock and location. Project schema and feature directories contain parties and inventory concepts. PROPOSED: map each field to a tenant-scoped contract, validate units/tax and opening-balance semantics, retain historical transaction snapshots, and enforce uniqueness and permissions without losing existing records.
- Cash and bank: Vyapar showed bank accounts, cash adjustment and cheques; its cash adjustment form had amount, date, description, preview and Save/Cancel. Project has cash/bank and accounting features. PROPOSED: model adjustments as auditable ledger transactions rather than silently overwriting balances; validate business/date, handle reversals and reconcile bank/cheque states.
- Reports: Vyapar showed transaction, party, GST, stock, business status and tax reports, with filters and export/print. Project report code and scheduled-report runner exist. PROPOSED: define source-of-truth formulas and tenant filters for each report, paginated exports and consistent as-of periods; decouple long jobs, use idempotent delivery and recovery, and reconcile aggregates against transaction/ledger records. Named reports alone do not establish equivalent results.
- Configuration and communications: Vyapar showed transaction, print, tax, item, party and messaging settings, with preview and automatic-message choices. Project has settings, print and messaging code. PROPOSED: store configuration per business, validate dependencies and permissions, version templates, preview before use, record consent and delivery status, and avoid exposing merchant data in logs. Paid or untested settings remain unknown.
- Sync and recovery: Vyapar displayed Enable Sync and computer/Drive backup choices; sync and restore were not run. Project snapshot/restore logic is not evidence of database point-in-time recovery. PROPOSED: explicitly decide offline/sync scope and conflict rules; provide encrypted, independently retained database and attachment backups, tested restores, RPO/RTO and operator-visible job status. Do not promise offline parity based on old README claims.
- Utilities and growth: Vyapar exposed import sample/upload/review, setup, barcode, bulk update, Tally export and financial-year close; growth tools were paywalled. PROPOSED: validate imports in a dry run with row errors and idempotent commit, audit bulk edits, enforce closed periods on all write paths and gate optional growth/integration work behind explicit product and provider decisions.
- Platform operations: Vyapar's operator console and server architecture were not observed. The super-admin scope in this plan is a proposed SaaS control plane, not a claim of competitor parity. Prioritize tenant isolation, least privilege and audit before support tooling, entitlement changes and commercial operations.

## Appendix F. Additional static flow and API inventory

`apps/web/src/features/sales/salesFlow` supplies the imported navigation collection omitted by the label-only index: Quotations, Sales Orders, Delivery Challans, Invoices, Proforma and Credit Notes. Its `NEXT_STEPS` declarations include quotation to sales order or invoice; sales order to delivery challan or invoice; challan and proforma to invoice; invoice to credit note (link-only). Its labels and copy are source configuration, not proof of working conversion, stock or ledger behavior. Verify the backend conversion contract and document lineage before changing this flow.
The index below lists lines starting with `method:` or `path:` in `apps/api/src/modules`. Adjacent entries in the same file often form endpoint declarations; entries can also be non-route configuration and must not be paired across declarations. It excludes app-level auth/health and routes declared differently, request/response schemas, middleware and authorization. Treat it as a source lookup, not a live endpoint or security verification. Follow each path to its handler, contract, guards and tests.

```text
apps/api/src/modules/messaging.ts:150:    method: 'get',
apps/api/src/modules/messaging.ts:151:    path: '/v1/messaging/status',
apps/api/src/modules/messaging.ts:170:    method: 'get',
apps/api/src/modules/messaging.ts:171:    path: '/v1/messaging/templates',
apps/api/src/modules/messaging.ts:200:    method: 'put',
apps/api/src/modules/messaging.ts:201:    path: '/v1/messaging/templates',
apps/api/src/modules/messaging.ts:217:            path: 'body',
apps/api/src/modules/messaging.ts:248:    method: 'post',
apps/api/src/modules/messaging.ts:249:    path: '/v1/messaging/templates/reset',
apps/api/src/modules/messaging.ts:291:    method: 'post',
apps/api/src/modules/messaging.ts:292:    path: '/v1/messaging/preview',
apps/api/src/modules/messaging.ts:328:    method: 'post',
apps/api/src/modules/messaging.ts:329:    path: '/v1/messages/send',
apps/api/src/modules/messaging.ts:358:              path: 'to',
apps/api/src/modules/messaging.ts:410:    method: 'get',
apps/api/src/modules/messaging.ts:411:    path: '/v1/messages',
apps/api/src/modules/messaging.ts:435:    method: 'post',
apps/api/src/modules/messaging.ts:436:    path: '/v1/messages/:id/retry',
apps/api/src/modules/messaging.ts:464:    method: 'post',
apps/api/src/modules/messaging.ts:465:    path: '/v1/messages/:id/opened',
apps/api/src/modules/messaging.ts:480:    method: 'post',
apps/api/src/modules/messaging.ts:481:    path: '/v1/document-links',
apps/api/src/modules/messaging.ts:500:    method: 'get',
apps/api/src/modules/messaging.ts:501:    path: '/v1/document-links',
apps/api/src/modules/messaging.ts:523:    method: 'delete',
apps/api/src/modules/messaging.ts:524:    path: '/v1/document-links/:id',
apps/api/src/modules/messaging.ts:544:    method: 'get',
apps/api/src/modules/messaging.ts:545:    path: '/v1/reminders',
apps/api/src/modules/messaging.ts:625:    method: 'post',
apps/api/src/modules/messaging.ts:626:    path: '/v1/reminders/send',
apps/api/src/modules/messaging.ts:760:    method: 'get',
apps/api/src/modules/messaging.ts:761:    path: '/v1/service-reminders',
apps/api/src/modules/messaging.ts:787:    method: 'post',
apps/api/src/modules/messaging.ts:788:    path: '/v1/service-reminders',
apps/api/src/modules/messaging.ts:815:    method: 'patch',
apps/api/src/modules/messaging.ts:816:    path: '/v1/service-reminders/:id',
apps/api/src/modules/messaging.ts:834:    method: 'delete',
apps/api/src/modules/messaging.ts:835:    path: '/v1/service-reminders/:id',
apps/api/src/modules/messaging.ts:851:    method: 'post',
apps/api/src/modules/messaging.ts:852:    path: '/v1/service-reminders/:id/done',
apps/api/src/modules/messaging.ts:874:    method: 'post',
apps/api/src/modules/messaging.ts:875:    path: '/v1/service-reminders/:id/snooze',
apps/api/src/modules/messaging.ts:936:    method: 'get',
apps/api/src/modules/messaging.ts:937:    path: '/v1/visits/consent',
apps/api/src/modules/messaging.ts:958:    method: 'post',
apps/api/src/modules/messaging.ts:959:    path: '/v1/visits/consent',
apps/api/src/modules/messaging.ts:997:    method: 'post',
apps/api/src/modules/messaging.ts:998:    path: '/v1/visits/consent/withdraw',
apps/api/src/modules/messaging.ts:1024:    method: 'post',
apps/api/src/modules/messaging.ts:1025:    path: '/v1/visits',
apps/api/src/modules/messaging.ts:1060:    method: 'get',
apps/api/src/modules/messaging.ts:1061:    path: '/v1/staff/:id/visits',
apps/api/src/modules/account.ts:100:    method: 'get',
apps/api/src/modules/account.ts:101:    path: '/v1/me',
apps/api/src/modules/account.ts:110:    method: 'post',
apps/api/src/modules/account.ts:111:    path: '/v1/me/organization',
apps/api/src/modules/account.ts:135:    method: 'get',
apps/api/src/modules/account.ts:136:    path: '/v1/sessions',
apps/api/src/modules/account.ts:163:    method: 'delete',
apps/api/src/modules/account.ts:164:    path: '/v1/sessions/:id',
apps/api/src/modules/account.ts:181:    method: 'post',
apps/api/src/modules/account.ts:182:    path: '/v1/sessions/revoke-all',
apps/api/src/modules/account.ts:199:    method: 'get',
apps/api/src/modules/account.ts:200:    path: '/v1/audit',
apps/api/src/modules/privacy.ts:12:    method: 'post',
apps/api/src/modules/privacy.ts:13:    path: '/v1/privacy/consent',
apps/api/src/modules/privacy.ts:28:    method: 'post',
apps/api/src/modules/privacy.ts:29:    path: '/v1/privacy/requests',
apps/api/src/modules/gsp.ts:37:    method: 'get',
apps/api/src/modules/gsp.ts:38:    path: '/v1/gsp/status',
apps/api/src/modules/gsp.ts:50:    method: 'post',
apps/api/src/modules/gsp.ts:51:    path: '/v1/gsp/einvoice/generate',
apps/api/src/modules/gsp.ts:70:    method: 'post',
apps/api/src/modules/gsp.ts:71:    path: '/v1/gsp/einvoice/cancel',
apps/api/src/modules/gsp.ts:128:    method: 'post',
apps/api/src/modules/gsp.ts:129:    path: '/v1/gsp/eway/generate',
apps/api/src/modules/gsp.ts:153:    method: 'post',
apps/api/src/modules/gsp.ts:154:    path: '/v1/gsp/eway/vehicle',
apps/api/src/modules/gsp.ts:187:    method: 'post',
apps/api/src/modules/gsp.ts:188:    path: '/v1/gsp/eway/cancel',
apps/api/src/modules/gsp.ts:209:    method: 'post',
apps/api/src/modules/gsp.ts:210:    path: '/v1/gsp/gstn/:id/upload',
apps/api/src/modules/gsp.ts:256:    method: 'post',
apps/api/src/modules/gsp.ts:257:    path: '/v1/gsp/gstn/:id/status',
apps/api/src/modules/gsp.ts:291:    method: 'get',
apps/api/src/modules/gsp.ts:292:    path: '/v1/gsp/gstr2b',
apps/api/src/modules/items.ts:62:    method: 'get',
apps/api/src/modules/items.ts:63:    path: '/v1/items',
apps/api/src/modules/items.ts:85:    method: 'get',
apps/api/src/modules/items.ts:86:    path: '/v1/items/:id',
apps/api/src/modules/items.ts:102:    method: 'post',
apps/api/src/modules/items.ts:103:    path: '/v1/items',
apps/api/src/modules/items.ts:126:    method: 'patch',
apps/api/src/modules/items.ts:127:    path: '/v1/items/:id',
apps/api/src/modules/items.ts:152:    method: 'delete',
apps/api/src/modules/items.ts:153:    path: '/v1/items/:id',
apps/api/src/modules/items.ts:171:    method: 'post',
apps/api/src/modules/items.ts:172:    path: '/v1/items/:id/stock',
apps/api/src/modules/items.ts:197:    method: 'get',
apps/api/src/modules/items.ts:198:    path: '/v1/items/:id/movements',
apps/api/src/modules/items.ts:226:    method: 'get',
apps/api/src/modules/items.ts:227:    path: '/v1/units',
apps/api/src/modules/items.ts:238:    method: 'post',
apps/api/src/modules/items.ts:239:    path: '/v1/units',
apps/api/src/modules/utilities.ts:717:    method: 'prefix' | 'new-year';
apps/api/src/modules/utilities.ts:735:    method: q.method,
apps/api/src/modules/utilities.ts:785:    method: 'post',
apps/api/src/modules/utilities.ts:786:    path: '/v1/utilities/barcodes/assign',
apps/api/src/modules/utilities.ts:819:    method: 'post',
apps/api/src/modules/utilities.ts:820:    path: '/v1/utilities/barcodes/import',
apps/api/src/modules/utilities.ts:973:    method: 'get',
apps/api/src/modules/utilities.ts:974:    path: '/v1/utilities/tally/config',
apps/api/src/modules/utilities.ts:984:    method: 'put',
apps/api/src/modules/utilities.ts:985:    path: '/v1/utilities/tally/config',
apps/api/src/modules/utilities.ts:1013:    method: 'get',
apps/api/src/modules/utilities.ts:1014:    path: '/v1/utilities/tally/preview',
apps/api/src/modules/utilities.ts:1031:    method: 'get',
apps/api/src/modules/utilities.ts:1032:    path: '/v1/utilities/tally/export',
apps/api/src/modules/utilities.ts:1066:    method: 'get',
apps/api/src/modules/utilities.ts:1067:    path: '/v1/utilities/fy-close/preview',
apps/api/src/modules/utilities.ts:1093:    method: 'post',
apps/api/src/modules/utilities.ts:1094:    path: '/v1/utilities/fy-close',
apps/api/src/modules/utilities.ts:1157:        method: body.method,
apps/api/src/modules/utilities.ts:1173:        method: body.method,
apps/api/src/modules/utilities.ts:1178:    method: 'post',
apps/api/src/modules/utilities.ts:1179:    path: '/v1/utilities/fy-reopen',
apps/api/src/modules/utilities.ts:1222:    method: 'get',
apps/api/src/modules/utilities.ts:1223:    path: '/v1/utilities/fy-close/history',
apps/api/src/modules/utilities.ts:1245:          method: r.method,
apps/api/src/modules/cashbank.ts:216:    method: 'get',
apps/api/src/modules/cashbank.ts:217:    path: '/v1/cashbank/settings',
apps/api/src/modules/cashbank.ts:229:    method: 'put',
apps/api/src/modules/cashbank.ts:230:    path: '/v1/cashbank/settings',
apps/api/src/modules/cashbank.ts:245:    method: 'get',
apps/api/src/modules/cashbank.ts:246:    path: '/v1/cashbank/accounts',
apps/api/src/modules/cashbank.ts:259:    method: 'get',
apps/api/src/modules/cashbank.ts:260:    path: '/v1/bank-accounts',
apps/api/src/modules/cashbank.ts:292:    method: 'post',
apps/api/src/modules/cashbank.ts:293:    path: '/v1/bank-accounts',
apps/api/src/modules/cashbank.ts:327:    method: 'get',
apps/api/src/modules/cashbank.ts:328:    path: '/v1/bank-accounts/:id',
apps/api/src/modules/cashbank.ts:346:    method: 'patch',
apps/api/src/modules/cashbank.ts:347:    path: '/v1/bank-accounts/:id',
apps/api/src/modules/cashbank.ts:404:    method: 'delete',
apps/api/src/modules/cashbank.ts:405:    path: '/v1/bank-accounts/:id',
apps/api/src/modules/cashbank.ts:432:    method: 'get',
apps/api/src/modules/cashbank.ts:433:    path: '/v1/bank-accounts/:id/transactions',
apps/api/src/modules/cashbank.ts:466:    method: 'get',
apps/api/src/modules/cashbank.ts:467:    path: '/v1/cash/transactions',
apps/api/src/modules/cashbank.ts:492:    method: 'get',
apps/api/src/modules/cashbank.ts:493:    path: '/v1/cash/entries',
apps/api/src/modules/cashbank.ts:516:    method: 'post',
apps/api/src/modules/cashbank.ts:517:    path: '/v1/cash/entries',
apps/api/src/modules/cashbank.ts:584:    method: 'delete',
apps/api/src/modules/cashbank.ts:585:    path: '/v1/cash/entries/:id',
apps/api/src/modules/cashbank.ts:608:    method: 'post',
apps/api/src/modules/cashbank.ts:609:    path: '/v1/cash/count',
apps/api/src/modules/cashbank.ts:654:    method: 'get',
apps/api/src/modules/cashbank.ts:655:    path: '/v1/transfers',
apps/api/src/modules/cashbank.ts:674:    method: 'post',
apps/api/src/modules/cashbank.ts:675:    path: '/v1/transfers',
apps/api/src/modules/cashbank.ts:706:    method: 'put',
apps/api/src/modules/cashbank.ts:707:    path: '/v1/transfers/:id',
apps/api/src/modules/cashbank.ts:741:    method: 'delete',
apps/api/src/modules/cashbank.ts:742:    path: '/v1/transfers/:id',
apps/api/src/modules/cashbank.ts:835:    method: 'post',
apps/api/src/modules/cashbank.ts:836:    path: '/v1/bank-accounts/:id/reconcile/match',
apps/api/src/modules/cashbank.ts:892:    method: 'post',
apps/api/src/modules/cashbank.ts:893:    path: '/v1/bank-accounts/:id/reconcile',
apps/api/src/modules/cashbank.ts:942:    method: 'post',
apps/api/src/modules/cashbank.ts:943:    path: '/v1/bank-accounts/:id/reconcile/ignore',
apps/api/src/modules/cashbank.ts:992:    method: 'delete',
apps/api/src/modules/cashbank.ts:993:    path: '/v1/bank-accounts/:id/reconcile/:entryId',
apps/api/src/modules/cashbank.ts:1021:    method: 'get',
apps/api/src/modules/cashbank.ts:1022:    path: '/v1/cashbank/summary',
apps/api/src/modules/ifsc.ts:71:    method: 'get',
apps/api/src/modules/ifsc.ts:72:    path: '/v1/ifsc/:code',
apps/api/src/modules/verify.ts:331:    method: 'get',
apps/api/src/modules/verify.ts:332:    path: '/v1/verify',
apps/api/src/modules/verify.ts:344:    method: 'post',
apps/api/src/modules/verify.ts:345:    path: '/v1/verify/:checkId/fix',
apps/api/src/modules/verify.ts:379:    method: 'get',
apps/api/src/modules/verify.ts:380:    path: '/v1/tds',
apps/api/src/modules/verify.ts:412:    method: 'post',
apps/api/src/modules/verify.ts:413:    path: '/v1/tds/:id/deposit',
apps/api/src/modules/invoices.ts:614:    method: 'get',
apps/api/src/modules/invoices.ts:615:    path: '/v1/invoices',
apps/api/src/modules/invoices.ts:650:    method: 'get',
apps/api/src/modules/invoices.ts:651:    path: '/v1/invoices/:id',
apps/api/src/modules/invoices.ts:664:    method: 'post',
apps/api/src/modules/invoices.ts:665:    path: '/v1/invoices',
apps/api/src/modules/invoices.ts:679:    method: 'put',
apps/api/src/modules/invoices.ts:680:    path: '/v1/invoices/:id',
apps/api/src/modules/invoices.ts:783:    method: 'post',
apps/api/src/modules/invoices.ts:784:    path: '/v1/invoices/:id/cancel',
apps/api/src/modules/invoices.ts:855:    method: 'get',
apps/api/src/modules/invoices.ts:856:    path: '/v1/invoices/:id/returnable',
apps/api/src/modules/invoices.ts:885:    method: 'get',
apps/api/src/modules/invoices.ts:886:    path: '/v1/invoices/:id/progress',
apps/api/src/modules/invoices.ts:901:    method: 'post',
apps/api/src/modules/invoices.ts:902:    path: '/v1/invoices/:id/convert',
apps/api/src/modules/invoices.ts:1001:    method: 'delete',
apps/api/src/modules/invoices.ts:1002:    path: '/v1/invoices/:id',
apps/api/src/modules/invoices.ts:1025:    method: 'get',
apps/api/src/modules/invoices.ts:1026:    path: '/v1/number-series',
apps/api/src/modules/invoices.ts:1047:    method: 'get',
apps/api/src/modules/invoices.ts:1048:    path: '/v1/number-series/next',
apps/api/src/modules/invoices.ts:1079:    method: 'put',
apps/api/src/modules/invoices.ts:1080:    path: '/v1/number-series',
apps/api/src/modules/reports.ts:149:    method: 'get',
apps/api/src/modules/reports.ts:150:    path: '/v1/reports',
apps/api/src/modules/reports.ts:171:    method: 'get',
apps/api/src/modules/reports.ts:172:    path: '/v1/reports/prefs',
apps/api/src/modules/reports.ts:179:    method: 'put',
apps/api/src/modules/reports.ts:180:    path: '/v1/reports/prefs/favourites',
apps/api/src/modules/reports.ts:195:    method: 'post',
apps/api/src/modules/reports.ts:196:    path: '/v1/reports/prefs/recent',
apps/api/src/modules/reports.ts:210:    method: 'post',
apps/api/src/modules/reports.ts:211:    path: '/v1/reports/prefs/views',
apps/api/src/modules/reports.ts:245:    method: 'delete',
apps/api/src/modules/reports.ts:246:    path: '/v1/reports/prefs/views/:id',
apps/api/src/modules/reports.ts:276:    method: 'get',
apps/api/src/modules/reports.ts:277:    path: '/v1/reports/schedules',
apps/api/src/modules/reports.ts:294:    method: 'post',
apps/api/src/modules/reports.ts:295:    path: '/v1/reports/schedules',
apps/api/src/modules/reports.ts:348:    method: 'patch',
apps/api/src/modules/reports.ts:349:    path: '/v1/reports/schedules/:id',
apps/api/src/modules/reports.ts:371:    method: 'delete',
apps/api/src/modules/reports.ts:372:    path: '/v1/reports/schedules/:id',
apps/api/src/modules/reports.ts:392:    method: 'post',
apps/api/src/modules/reports.ts:393:    path: '/v1/reports/schedules/run-due',
apps/api/src/modules/reports.ts:404:    method: 'put',
apps/api/src/modules/reports.ts:405:    path: '/v1/eway-bills/:id',
apps/api/src/modules/reports.ts:449:    method: 'get',
apps/api/src/modules/reports.ts:450:    path: '/v1/reports/:id/export',
apps/api/src/modules/reports.ts:485:    method: 'get',
apps/api/src/modules/reports.ts:486:    path: '/v1/reports/:id',
apps/api/src/modules/settings.ts:46:    method: 'get',
apps/api/src/modules/settings.ts:47:    path: '/v1/settings/gstin-usage',
apps/api/src/modules/settings.ts:63:    method: 'get',
apps/api/src/modules/settings.ts:64:    path: '/v1/settings',
apps/api/src/modules/settings.ts:76:    method: 'patch',
apps/api/src/modules/settings.ts:77:    path: '/v1/settings',
apps/api/src/modules/settings.ts:133:                path: `acct.defaultAccounts.${role}`,
apps/api/src/modules/workspace/routes.ts:80:    method: 'get',
apps/api/src/modules/workspace/routes.ts:81:    path: '/v1/workspace/collections/:collection',
apps/api/src/modules/workspace/routes.ts:123:    method: 'post',
apps/api/src/modules/workspace/routes.ts:124:    path: '/v1/workspace/collections/:collection',
apps/api/src/modules/workspace/routes.ts:181:    method: 'delete',
apps/api/src/modules/workspace/routes.ts:182:    path: '/v1/workspace/collections/:collection/:id',
apps/api/src/modules/workspace/routes.ts:255:    method: 'get',
apps/api/src/modules/workspace/routes.ts:256:    path: '/v1/workspace/search',
apps/api/src/modules/workspace/routes.ts:298:    method: 'get',
apps/api/src/modules/workspace/routes.ts:299:    path: '/v1/workspace/notifications',
apps/api/src/modules/workspace/routes.ts:368:    method: 'get',
apps/api/src/modules/workspace/routes.ts:369:    path: '/v1/workspace/profile',
apps/api/src/modules/workspace/routes.ts:376:    method: 'post',
apps/api/src/modules/workspace/routes.ts:377:    path: '/v1/workspace/profile',
apps/api/src/modules/workspace/routes.ts:393:    method: 'get',
apps/api/src/modules/workspace/routes.ts:394:    path: '/v1/workspace/meta/:key',
apps/api/src/modules/workspace/routes.ts:402:    method: 'post',
apps/api/src/modules/workspace/routes.ts:403:    path: '/v1/workspace/meta/:key',
apps/api/src/modules/workspace/routes.ts:415:    method: 'post',
apps/api/src/modules/workspace/routes.ts:416:    path: '/v1/workspace/meta/:key/increment',
apps/api/src/modules/workspace/routes.ts:431:    method: 'get',
apps/api/src/modules/workspace/routes.ts:432:    path: '/v1/workspace/local-prefs',
apps/api/src/modules/workspace/routes.ts:441:    method: 'post',
apps/api/src/modules/workspace/routes.ts:442:    path: '/v1/workspace/local-prefs',
apps/api/src/modules/workspace/routes.ts:461:    method: 'post',
apps/api/src/modules/workspace/routes.ts:462:    path: '/v1/workspace/number-series/rename',
apps/api/src/modules/workspace/routes.ts:493:    method: 'get',
apps/api/src/modules/workspace/routes.ts:494:    path: '/v1/workspace/trash',
apps/api/src/modules/workspace/routes.ts:505:    method: 'post',
apps/api/src/modules/workspace/routes.ts:506:    path: '/v1/workspace/trash/:id/restore',
apps/api/src/modules/workspace/routes.ts:535:    method: 'delete',
apps/api/src/modules/workspace/routes.ts:536:    path: '/v1/workspace/trash/:id',
apps/api/src/modules/workspace/routes.ts:558:    method: 'post',
apps/api/src/modules/workspace/routes.ts:559:    path: '/v1/workspace/recurring/:id/generate',
apps/api/src/modules/workspace/routes.ts:578:    method: 'get',
apps/api/src/modules/workspace/routes.ts:579:    path: '/v1/workspace/export',
apps/api/src/modules/workspace/routes.ts:600:    method: 'post',
apps/api/src/modules/workspace/routes.ts:601:    path: '/v1/workspace/import',
apps/api/src/modules/tdsDeductor.ts:26:    method: 'get',
apps/api/src/modules/tdsDeductor.ts:27:    path: '/v1/tds/statement',
apps/api/src/modules/tdsDeductor.ts:77:    method: 'get',
apps/api/src/modules/tdsDeductor.ts:78:    path: '/v1/tds/compute',
apps/api/src/modules/assets.ts:105:    method: 'get',
apps/api/src/modules/assets.ts:106:    path: '/v1/fixed-assets',
apps/api/src/modules/assets.ts:132:    method: 'post',
apps/api/src/modules/assets.ts:133:    path: '/v1/fixed-assets',
apps/api/src/modules/assets.ts:167:    method: 'patch',
apps/api/src/modules/assets.ts:168:    path: '/v1/fixed-assets/:id',
apps/api/src/modules/assets.ts:216:    method: 'delete',
apps/api/src/modules/assets.ts:217:    path: '/v1/fixed-assets/:id',
apps/api/src/modules/assets.ts:238:    method: 'get',
apps/api/src/modules/assets.ts:239:    path: '/v1/asset-block-openings',
apps/api/src/modules/assets.ts:252:    method: 'put',
apps/api/src/modules/assets.ts:253:    path: '/v1/asset-block-openings',
apps/api/src/modules/assets.ts:288:    method: 'get',
apps/api/src/modules/assets.ts:289:    path: '/v1/asset-schedule',
apps/api/src/modules/assets.ts:333:    method: 'post',
apps/api/src/modules/assets.ts:334:    path: '/v1/fixed-assets/post-depreciation',
apps/api/src/modules/lots.ts:282:    method: 'get',
apps/api/src/modules/lots.ts:283:    path: '/v1/items/:id/lots',
apps/api/src/modules/loans.ts:298:    method: 'get',
apps/api/src/modules/loans.ts:299:    path: '/v1/loans',
apps/api/src/modules/loans.ts:318:    method: 'get',
apps/api/src/modules/loans.ts:319:    path: '/v1/loans/tax-summary',
apps/api/src/modules/loans.ts:367:    method: 'get',
apps/api/src/modules/loans.ts:368:    path: '/v1/loans/:id',
apps/api/src/modules/loans.ts:381:    method: 'post',
apps/api/src/modules/loans.ts:382:    path: '/v1/loans',
apps/api/src/modules/loans.ts:447:    method: 'patch',
apps/api/src/modules/loans.ts:448:    path: '/v1/loans/:id',
apps/api/src/modules/loans.ts:478:    method: 'delete',
apps/api/src/modules/loans.ts:479:    path: '/v1/loans/:id',
apps/api/src/modules/loans.ts:513:    method: 'post',
apps/api/src/modules/loans.ts:514:    path: '/v1/loans/:id/payments',
apps/api/src/modules/loans.ts:616:    method: 'delete',
apps/api/src/modules/loans.ts:617:    path: '/v1/loans/:id/payments/:paymentId',
apps/api/src/modules/loans.ts:667:    method: 'get',
apps/api/src/modules/loans.ts:668:    path: '/v1/loans/:id/statement',
apps/api/src/modules/loans.ts:696:    method: 'post',
apps/api/src/modules/loans.ts:697:    path: '/v1/loans/:id/interest-credits',
apps/api/src/modules/loans.ts:752:    method: 'delete',
apps/api/src/modules/loans.ts:753:    path: '/v1/loans/:id/interest-credits/:creditId',
apps/api/src/modules/setup.ts:94:    method: 'get',
apps/api/src/modules/setup.ts:95:    path: '/v1/setup/checklist',
apps/api/src/modules/setup.ts:111:    method: 'post',
apps/api/src/modules/setup.ts:112:    path: '/v1/setup/dismiss',
apps/api/src/modules/saleRules.ts:233:        path: e.row < 0 ? 'payments' : `payments.${e.row}`,
apps/api/src/modules/godowns.ts:196:    method: 'get',
apps/api/src/modules/godowns.ts:197:    path: '/v1/godowns',
apps/api/src/modules/godowns.ts:213:    method: 'post',
apps/api/src/modules/godowns.ts:214:    path: '/v1/godowns',
apps/api/src/modules/godowns.ts:250:    method: 'patch',
apps/api/src/modules/godowns.ts:251:    path: '/v1/godowns/:id',
apps/api/src/modules/godowns.ts:286:    method: 'delete',
apps/api/src/modules/godowns.ts:287:    path: '/v1/godowns/:id',
apps/api/src/modules/godowns.ts:327:    method: 'get',
apps/api/src/modules/godowns.ts:328:    path: '/v1/godowns/stock',
apps/api/src/modules/godowns.ts:369:    method: 'get',
apps/api/src/modules/godowns.ts:370:    path: '/v1/godowns/transfers',
apps/api/src/modules/godowns.ts:436:    method: 'post',
apps/api/src/modules/godowns.ts:437:    path: '/v1/godowns/transfers',
apps/api/src/modules/godowns.ts:520:    method: 'delete',
apps/api/src/modules/godowns.ts:521:    path: '/v1/godowns/transfers/:id',
apps/api/src/modules/godowns.ts:559:    method: 'get',
apps/api/src/modules/godowns.ts:560:    path: '/v1/items/:id/bom',
apps/api/src/modules/godowns.ts:605:    method: 'put',
apps/api/src/modules/godowns.ts:606:    path: '/v1/items/:id/bom',
apps/api/src/modules/godowns.ts:664:    method: 'get',
apps/api/src/modules/godowns.ts:665:    path: '/v1/godowns/manufacture',
apps/api/src/modules/godowns.ts:704:    method: 'post',
apps/api/src/modules/godowns.ts:705:    path: '/v1/godowns/manufacture',
apps/api/src/modules/templates.ts:20:    method: 'get',
apps/api/src/modules/templates.ts:21:    path: '/v1/templates',
apps/api/src/modules/templates.ts:36:    method: 'post',
apps/api/src/modules/templates.ts:37:    path: '/v1/templates',
apps/api/src/modules/templates.ts:59:    method: 'put',
apps/api/src/modules/templates.ts:60:    path: '/v1/templates/:id',
apps/api/src/modules/templates.ts:84:    method: 'delete',
apps/api/src/modules/templates.ts:85:    path: '/v1/templates/:id',
apps/api/src/modules/transfer.ts:577:    method: 'post',
apps/api/src/modules/transfer.ts:578:    path: '/v1/import/legacy',
apps/api/src/modules/transfer.ts:591:    method: 'post',
apps/api/src/modules/transfer.ts:592:    path: '/v1/export',
apps/api/src/modules/transfer.ts:603:    method: 'get',
apps/api/src/modules/transfer.ts:604:    path: '/v1/jobs/:id',
apps/api/src/modules/trash.ts:190:    method: 'get',
apps/api/src/modules/trash.ts:191:    path: '/v1/trash',
apps/api/src/modules/trash.ts:220:    method: 'post',
apps/api/src/modules/trash.ts:221:    path: '/v1/trash/:id/restore',
apps/api/src/modules/trash.ts:234:    method: 'post',
apps/api/src/modules/trash.ts:235:    path: '/v1/trash/restore',
apps/api/src/modules/trash.ts:261:    method: 'delete',
apps/api/src/modules/trash.ts:262:    path: '/v1/trash/:id',
apps/api/src/modules/trash.ts:283:    method: 'post',
apps/api/src/modules/trash.ts:284:    path: '/v1/trash/purge',
apps/api/src/modules/platform.ts:30:    method: 'get',
apps/api/src/modules/platform.ts:31:    path: '/v1/platform/overview',
apps/api/src/modules/editLog.ts:119:    method: 'get',
apps/api/src/modules/editLog.ts:120:    path: '/v1/edit-log',
apps/api/src/modules/editLog.ts:137:    method: 'get',
apps/api/src/modules/editLog.ts:138:    path: '/v1/edit-log/export',
apps/api/src/modules/businesses.ts:73:    method: 'get',
apps/api/src/modules/businesses.ts:74:    path: '/v1/businesses',
apps/api/src/modules/businesses.ts:82:    method: 'post',
apps/api/src/modules/businesses.ts:83:    path: '/v1/businesses',
apps/api/src/modules/businesses.ts:102:    method: 'get',
apps/api/src/modules/businesses.ts:103:    path: '/v1/businesses/:id',
apps/api/src/modules/businesses.ts:112:    method: 'patch',
apps/api/src/modules/businesses.ts:113:    path: '/v1/businesses/:id',
apps/api/src/modules/businesses.ts:133:    method: 'delete',
apps/api/src/modules/businesses.ts:134:    path: '/v1/businesses/:id',
apps/api/src/modules/businesses.ts:158:    method: 'get',
apps/api/src/modules/businesses.ts:159:    path: '/v1/businesses/:id/settings',
apps/api/src/modules/businesses.ts:182:    method: 'put',
apps/api/src/modules/businesses.ts:183:    path: '/v1/businesses/:id/settings',
apps/api/src/modules/businesses.ts:221:    method: 'get',
apps/api/src/modules/businesses.ts:222:    path: '/v1/businesses/:id/payment-accounts',
apps/api/src/modules/businesses.ts:239:    method: 'post',
apps/api/src/modules/businesses.ts:240:    path: '/v1/businesses/:id/payment-accounts',
apps/api/src/modules/businesses.ts:269:    method: 'delete',
apps/api/src/modules/businesses.ts:270:    path: '/v1/payment-accounts/:id',
apps/api/src/modules/ledger.ts:150:    method: 'get',
apps/api/src/modules/ledger.ts:151:    path: '/v1/accounting/status',
apps/api/src/modules/ledger.ts:182:    method: 'post',
apps/api/src/modules/ledger.ts:183:    path: '/v1/accounting/backfill',
apps/api/src/modules/ledger.ts:214:    method: 'get',
apps/api/src/modules/ledger.ts:215:    path: '/v1/accounts',
apps/api/src/modules/ledger.ts:259:    method: 'post',
apps/api/src/modules/ledger.ts:260:    path: '/v1/accounts',
apps/api/src/modules/ledger.ts:339:    method: 'patch',
apps/api/src/modules/ledger.ts:340:    path: '/v1/accounts/:id',
apps/api/src/modules/ledger.ts:367:    method: 'delete',
apps/api/src/modules/ledger.ts:368:    path: '/v1/accounts/:id',
apps/api/src/modules/ledger.ts:390:    method: 'get',
apps/api/src/modules/ledger.ts:391:    path: '/v1/ledger/trial-balance',
apps/api/src/modules/ledger.ts:407:    method: 'get',
apps/api/src/modules/ledger.ts:408:    path: '/v1/ledger/:accountId',
apps/api/src/modules/ledger.ts:549:    method: 'get',
apps/api/src/modules/ledger.ts:550:    path: '/v1/journals',
apps/api/src/modules/ledger.ts:574:    method: 'post',
apps/api/src/modules/ledger.ts:575:    path: '/v1/journals',
apps/api/src/modules/ledger.ts:603:    method: 'put',
apps/api/src/modules/ledger.ts:604:    path: '/v1/journals/:id',
apps/api/src/modules/ledger.ts:632:    method: 'delete',
apps/api/src/modules/ledger.ts:633:    path: '/v1/journals/:id',
apps/api/src/modules/ledger.ts:664:    method: 'get',
apps/api/src/modules/ledger.ts:665:    path: '/v1/financial-years',
apps/api/src/modules/ledger.ts:686:      method: 'post',
apps/api/src/modules/ledger.ts:687:      path: `/v1/financial-years/:id/${action}`,
apps/api/src/modules/ledger.ts:739:    method: 'get',
apps/api/src/modules/ledger.ts:740:    path: '/v1/accounting/lock',
apps/api/src/modules/ledger.ts:761:    method: 'put',
apps/api/src/modules/ledger.ts:762:    path: '/v1/accounting/lock',
apps/api/src/modules/purchases.ts:578:    method: 'get',
apps/api/src/modules/purchases.ts:579:    path: '/v1/purchases',
apps/api/src/modules/purchases.ts:600:    method: 'get',
apps/api/src/modules/purchases.ts:601:    path: '/v1/purchases/duplicate-check',
apps/api/src/modules/purchases.ts:622:    method: 'get',
apps/api/src/modules/purchases.ts:623:    path: '/v1/purchases/itc-at-risk',
apps/api/src/modules/purchases.ts:634:    method: 'get',
apps/api/src/modules/purchases.ts:635:    path: '/v1/purchases/:id',
apps/api/src/modules/purchases.ts:647:    method: 'get',
apps/api/src/modules/purchases.ts:648:    path: '/v1/purchases/:id/returnable',
apps/api/src/modules/purchases.ts:674:    method: 'post',
apps/api/src/modules/purchases.ts:675:    path: '/v1/purchases',
apps/api/src/modules/purchases.ts:696:    method: 'put',
apps/api/src/modules/purchases.ts:697:    path: '/v1/purchases/:id',
apps/api/src/modules/purchases.ts:714:    method: 'delete',
apps/api/src/modules/purchases.ts:715:    path: '/v1/purchases/:id',
apps/api/src/modules/purchases.ts:781:    method: 'get',
apps/api/src/modules/purchases.ts:782:    path: '/v1/suppliers/:id/statement',
apps/api/src/modules/purchases.ts:843:    method: 'get',
apps/api/src/modules/purchases.ts:844:    path: '/v1/expenses',
apps/api/src/modules/purchases.ts:860:    method: 'post',
apps/api/src/modules/purchases.ts:861:    path: '/v1/expenses',
apps/api/src/modules/purchases.ts:906:    method: 'put',
apps/api/src/modules/purchases.ts:907:    path: '/v1/expenses/:id',
apps/api/src/modules/purchases.ts:935:    method: 'delete',
apps/api/src/modules/purchases.ts:936:    path: '/v1/expenses/:id',
apps/api/src/modules/purchases.ts:968:    method: 'get',
apps/api/src/modules/purchases.ts:969:    path: '/v1/expense-categories',
apps/api/src/modules/purchases.ts:1009:    method: 'post',
apps/api/src/modules/purchases.ts:1010:    path: '/v1/expense-categories',
apps/api/src/modules/purchases.ts:1039:    method: 'get',
apps/api/src/modules/purchases.ts:1040:    path: '/v1/expense-items',
apps/api/src/modules/purchases.ts:1055:    method: 'post',
apps/api/src/modules/purchases.ts:1056:    path: '/v1/expense-items',
apps/api/src/modules/purchases.ts:1073:    method: 'delete',
apps/api/src/modules/purchases.ts:1074:    path: '/v1/expense-items/:id',
apps/api/src/modules/filing.ts:512:    method: 'get',
apps/api/src/modules/filing.ts:513:    path: '/v1/filing-packs',
apps/api/src/modules/filing.ts:541:    method: 'get',
apps/api/src/modules/filing.ts:542:    path: '/v1/filing-packs/:id',
apps/api/src/modules/filing.ts:598:    method: 'get',
apps/api/src/modules/filing.ts:599:    path: '/v1/filing-packs/:id/download',
apps/api/src/modules/filing.ts:617:    method: 'post',
apps/api/src/modules/filing.ts:618:    path: '/v1/filing-packs',
apps/api/src/modules/filing.ts:685:            path: '',
apps/api/src/modules/filing.ts:789:    method: 'post',
apps/api/src/modules/filing.ts:790:    path: '/v1/filing-packs/:id/acknowledge',
apps/api/src/modules/filing.ts:825:    path: string,
apps/api/src/modules/filing.ts:832:      method: 'post',
apps/api/src/modules/filing.ts:833:      path: `/v1/filing-packs/:id/${path}`,
apps/api/src/modules/filing.ts:893:    method: 'post',
apps/api/src/modules/filing.ts:894:    path: '/v1/filing-packs/:id/comments',
apps/api/src/modules/filing.ts:909:    method: 'post',
apps/api/src/modules/filing.ts:910:    path: '/v1/filing-packs/:id/record-filed',
apps/api/src/modules/filing.ts:922:    method: 'post',
apps/api/src/modules/filing.ts:923:    path: '/v1/filing-packs/:id/reopen',
apps/api/src/modules/filing.ts:967:    method: 'post',
apps/api/src/modules/filing.ts:968:    path: '/v1/filing-packs/build/gst',
apps/api/src/modules/filing.ts:1021:    method: 'post',
apps/api/src/modules/filing.ts:1022:    path: '/v1/filing-packs/build/gstr4',
apps/api/src/modules/filing.ts:1051:    method: 'post',
apps/api/src/modules/filing.ts:1052:    path: '/v1/filing-packs/build/gstr9c',
apps/api/src/modules/filing.ts:1101:    method: 'post',
apps/api/src/modules/filing.ts:1102:    path: '/v1/filing-packs/:id/compare-portal',
apps/api/src/modules/filing.ts:1138:    method: 'post',
apps/api/src/modules/filing.ts:1139:    path: '/v1/filing-packs/build/gstr1a',
apps/api/src/modules/filing.ts:1157:    method: 'post',
apps/api/src/modules/filing.ts:1158:    path: '/v1/filing-packs/build/gstr9',
apps/api/src/modules/filing.ts:1196:    method: 'post',
apps/api/src/modules/filing.ts:1197:    path: '/v1/filing-packs/build/cmp08',
apps/api/src/modules/filing.ts:1221:    method: 'put',
apps/api/src/modules/filing.ts:1222:    path: '/v1/filing-calendar/track-from',
apps/api/src/modules/filing.ts:1254:    method: 'get',
apps/api/src/modules/filing.ts:1255:    path: '/v1/filing-calendar',
apps/api/src/modules/filing.ts:1265:    method: 'get',
apps/api/src/modules/filing.ts:1266:    path: '/v1/practice/clients',
apps/api/src/modules/incomeTax.ts:271:    method: 'get',
apps/api/src/modules/incomeTax.ts:272:    path: '/v1/taxpayer-profile',
apps/api/src/modules/incomeTax.ts:286:    method: 'put',
apps/api/src/modules/incomeTax.ts:287:    path: '/v1/taxpayer-profile',
apps/api/src/modules/incomeTax.ts:384:    method: 'get',
apps/api/src/modules/incomeTax.ts:385:    path: '/v1/itr-drafts',
apps/api/src/modules/incomeTax.ts:411:    method: 'put',
apps/api/src/modules/incomeTax.ts:412:    path: '/v1/itr-drafts',
apps/api/src/modules/incomeTax.ts:448:    method: 'get',
apps/api/src/modules/incomeTax.ts:449:    path: '/v1/itr-books',
apps/api/src/modules/incomeTax.ts:464:    method: 'get',
apps/api/src/modules/incomeTax.ts:465:    path: '/v1/tax-challans',
apps/api/src/modules/incomeTax.ts:508:    method: 'post',
apps/api/src/modules/incomeTax.ts:509:    path: '/v1/tax-challans',
apps/api/src/modules/incomeTax.ts:550:    method: 'patch',
apps/api/src/modules/incomeTax.ts:551:    path: '/v1/tax-challans/:id',
apps/api/src/modules/incomeTax.ts:587:    method: 'delete',
apps/api/src/modules/incomeTax.ts:588:    path: '/v1/tax-challans/:id',
apps/api/src/modules/incomeTax.ts:609:    method: 'get',
apps/api/src/modules/incomeTax.ts:610:    path: '/v1/advance-tax',
apps/api/src/modules/incomeTax.ts:682:    method: 'post',
apps/api/src/modules/incomeTax.ts:683:    path: '/v1/ais-imports/preview',
apps/api/src/modules/incomeTax.ts:695:    method: 'post',
apps/api/src/modules/incomeTax.ts:696:    path: '/v1/ais-imports/format-report',
apps/api/src/modules/incomeTax.ts:711:    method: 'post',
apps/api/src/modules/incomeTax.ts:712:    path: '/v1/ais-imports',
apps/api/src/modules/incomeTax.ts:753:    method: 'get',
apps/api/src/modules/incomeTax.ts:754:    path: '/v1/ais-imports',
apps/api/src/modules/incomeTax.ts:786:    method: 'get',
apps/api/src/modules/incomeTax.ts:787:    path: '/v1/ais-imports/reconcile',
apps/api/src/modules/incomeTax.ts:835:    method: 'delete',
apps/api/src/modules/incomeTax.ts:836:    path: '/v1/ais-imports/:id',
apps/api/src/modules/incomeTax.ts:857:    method: 'post',
apps/api/src/modules/incomeTax.ts:858:    path: '/v1/filing-packs/build/itr4',
apps/api/src/modules/incomeTax.ts:877:              path: 'profile',
apps/api/src/modules/incomeTax.ts:931:          path: 'taxpayer.bankAccounts',
apps/api/src/modules/incomeTax.ts:947:          path: 'CreationInfo',
apps/api/src/modules/incomeTax.ts:955:          path: '',
apps/api/src/modules/incomeTax.ts:971:    method: 'post',
apps/api/src/modules/incomeTax.ts:972:    path: '/v1/filing-packs/build/itr3',
apps/api/src/modules/incomeTax.ts:996:            path: 'profile',
apps/api/src/modules/incomeTax.ts:1009:            path: 'itr3',
apps/api/src/modules/incomeTax.ts:1037:          method: d3.business.method,
apps/api/src/modules/incomeTax.ts:1071:          path: 'books',
apps/api/src/modules/incomeTax.ts:1080:          path: 'taxpayer.bankAccounts',
apps/api/src/modules/incomeTax.ts:1099:          path: '',
apps/api/src/modules/incomeTax.ts:1108:          path: 'CreationInfo',
apps/api/src/modules/incomeTax.ts:1125:    method: 'get',
apps/api/src/modules/incomeTax.ts:1126:    path: '/v1/income-tax-calendar',
apps/api/src/modules/members.ts:37:    method: 'get',
apps/api/src/modules/members.ts:38:    path: '/v1/members',
apps/api/src/modules/members.ts:71:    method: 'patch',
apps/api/src/modules/members.ts:72:    path: '/v1/members/:id',
apps/api/src/modules/members.ts:136:    method: 'delete',
apps/api/src/modules/members.ts:137:    path: '/v1/members/:id',
apps/api/src/modules/members.ts:190:    method: 'get',
apps/api/src/modules/members.ts:191:    path: '/v1/invitations',
apps/api/src/modules/members.ts:206:    method: 'post',
apps/api/src/modules/members.ts:207:    path: '/v1/invitations',
apps/api/src/modules/members.ts:293:    method: 'delete',
apps/api/src/modules/members.ts:294:    path: '/v1/invitations/:id',
apps/api/src/modules/members.ts:332:    method: 'get',
apps/api/src/modules/members.ts:333:    path: '/v1/invitations/:id',
apps/api/src/modules/members.ts:372:    method: 'post',
apps/api/src/modules/members.ts:373:    path: '/v1/invitations/:id/accept',
apps/api/src/modules/partyGroups.ts:88:    method: 'get',
apps/api/src/modules/partyGroups.ts:89:    path: '/v1/party-groups',
apps/api/src/modules/partyGroups.ts:104:    method: 'post',
apps/api/src/modules/partyGroups.ts:105:    path: '/v1/party-groups',
apps/api/src/modules/partyGroups.ts:123:    method: 'patch',
apps/api/src/modules/partyGroups.ts:124:    path: '/v1/party-groups/:id',
apps/api/src/modules/partyGroups.ts:146:    method: 'delete',
apps/api/src/modules/partyGroups.ts:147:    path: '/v1/party-groups/:id',
apps/api/src/modules/roles.ts:44:    method: 'get',
apps/api/src/modules/roles.ts:45:    path: '/v1/roles',
apps/api/src/modules/roles.ts:81:    method: 'post',
apps/api/src/modules/roles.ts:82:    path: '/v1/roles',
apps/api/src/modules/roles.ts:121:    method: 'put',
apps/api/src/modules/roles.ts:122:    path: '/v1/roles/:role',
apps/api/src/modules/roles.ts:161:    method: 'delete',
apps/api/src/modules/roles.ts:162:    path: '/v1/roles/:role',
apps/api/src/modules/purchaseOrders.ts:88:    method: 'get',
apps/api/src/modules/purchaseOrders.ts:89:    path: '/v1/purchase-orders',
apps/api/src/modules/purchaseOrders.ts:113:    method: 'get',
apps/api/src/modules/purchaseOrders.ts:114:    path: '/v1/purchase-orders/:id',
apps/api/src/modules/purchaseOrders.ts:123:    method: 'post',
apps/api/src/modules/purchaseOrders.ts:124:    path: '/v1/purchase-orders',
apps/api/src/modules/purchaseOrders.ts:211:    method: 'post',
apps/api/src/modules/purchaseOrders.ts:212:    path: '/v1/purchase-orders/:id/convert',
apps/api/src/modules/purchaseOrders.ts:279:    method: 'post',
apps/api/src/modules/purchaseOrders.ts:280:    path: '/v1/purchase-orders/:id/cancel',
apps/api/src/modules/purchaseOrders.ts:301:    method: 'delete',
apps/api/src/modules/purchaseOrders.ts:302:    path: '/v1/purchase-orders/:id',
apps/api/src/modules/recurring.ts:85:    method: 'get',
apps/api/src/modules/recurring.ts:86:    path: '/v1/recurring',
apps/api/src/modules/recurring.ts:101:    method: 'post',
apps/api/src/modules/recurring.ts:102:    path: '/v1/recurring',
apps/api/src/modules/recurring.ts:120:    method: 'patch',
apps/api/src/modules/recurring.ts:121:    path: '/v1/recurring/:id',
apps/api/src/modules/recurring.ts:140:    method: 'delete',
apps/api/src/modules/recurring.ts:141:    path: '/v1/recurring/:id',
apps/api/src/modules/recurring.ts:159:    method: 'post',
apps/api/src/modules/recurring.ts:160:    path: '/v1/recurring/:id/generate',
apps/api/src/modules/billing.ts:50:    method: 'get',
apps/api/src/modules/billing.ts:51:    path: '/v1/billing',
apps/api/src/modules/billing.ts:82:    method: 'post',
apps/api/src/modules/billing.ts:83:    path: '/v1/billing/trial',
apps/api/src/modules/billing.ts:131:    method: 'post',
apps/api/src/modules/billing.ts:132:    path: '/v1/billing/free',
apps/api/src/modules/billing.ts:169:    method: 'post',
apps/api/src/modules/billing.ts:170:    path: '/v1/billing/checkout',
apps/api/src/modules/billing.ts:221:    method: 'get',
apps/api/src/modules/billing.ts:222:    path: '/v1/billing/invoices',
apps/api/src/modules/billing.ts:239:    method: 'get',
apps/api/src/modules/billing.ts:240:    path: '/v1/billing/invoices/:id',
apps/api/src/modules/billing.ts:259:    method: 'post',
apps/api/src/modules/billing.ts:260:    path: '/v1/billing/cancel',
apps/api/src/modules/staff.ts:65:    method: 'get',
apps/api/src/modules/staff.ts:66:    path: '/v1/staff',
apps/api/src/modules/staff.ts:87:    method: 'get',
apps/api/src/modules/staff.ts:88:    path: '/v1/staff/:id',
apps/api/src/modules/staff.ts:97:    method: 'post',
apps/api/src/modules/staff.ts:98:    path: '/v1/staff',
apps/api/src/modules/staff.ts:116:    method: 'patch',
apps/api/src/modules/staff.ts:117:    path: '/v1/staff/:id',
apps/api/src/modules/staff.ts:137:    method: 'delete',
apps/api/src/modules/staff.ts:138:    path: '/v1/staff/:id',
apps/api/src/modules/staff.ts:152:    method: 'get',
apps/api/src/modules/staff.ts:153:    path: '/v1/staff/:id/performance',
apps/api/src/modules/payments.ts:350:    method: 'get',
apps/api/src/modules/payments.ts:351:    path: '/v1/payments',
apps/api/src/modules/payments.ts:377:    method: 'get',
apps/api/src/modules/payments.ts:378:    path: '/v1/payments/:id',
apps/api/src/modules/payments.ts:394:    method: 'post',
apps/api/src/modules/payments.ts:395:    path: '/v1/payments',
apps/api/src/modules/payments.ts:419:    method: 'put',
apps/api/src/modules/payments.ts:420:    path: '/v1/payments/:id',
apps/api/src/modules/payments.ts:478:    method: 'delete',
apps/api/src/modules/payments.ts:479:    path: '/v1/payments/:id',
apps/api/src/modules/cheques.ts:92:    method: 'get',
apps/api/src/modules/cheques.ts:93:    path: '/v1/cheques',
apps/api/src/modules/cheques.ts:120:    method: 'get',
apps/api/src/modules/cheques.ts:121:    path: '/v1/cheques/:id',
apps/api/src/modules/cheques.ts:134:    method: 'post',
apps/api/src/modules/cheques.ts:135:    path: '/v1/cheques',
apps/api/src/modules/cheques.ts:184:    method: 'post',
apps/api/src/modules/cheques.ts:185:    path: '/v1/cheques/:id/actions',
apps/api/src/modules/cheques.ts:269:    method: 'patch',
apps/api/src/modules/cheques.ts:270:    path: '/v1/cheques/:id',
apps/api/src/modules/backups.ts:63:    method: 'get',
apps/api/src/modules/backups.ts:64:    path: '/v1/backups',
apps/api/src/modules/backups.ts:109:    method: 'post',
apps/api/src/modules/backups.ts:110:    path: '/v1/backups',
apps/api/src/modules/backups.ts:133:    method: 'get',
apps/api/src/modules/backups.ts:134:    path: '/v1/backups/:id/download',
apps/api/src/modules/backups.ts:156:    method: 'delete',
apps/api/src/modules/backups.ts:157:    path: '/v1/backups/:id',
apps/api/src/modules/backups.ts:172:    method: 'put',
apps/api/src/modules/backups.ts:173:    path: '/v1/backups/settings',
apps/api/src/modules/backups.ts:201:    method: 'post',
apps/api/src/modules/backups.ts:202:    path: '/v1/backups/run-due',
apps/api/src/modules/backups.ts:211:    method: 'post',
apps/api/src/modules/backups.ts:212:    path: '/v1/backups/restore',
apps/api/src/modules/backups.ts:256:    method: 'get',
apps/api/src/modules/backups.ts:257:    path: '/v1/backups/drive/connect',
apps/api/src/modules/backups.ts:273:    method: 'get',
apps/api/src/modules/backups.ts:274:    path: '/v1/backups/drive/callback',
apps/api/src/modules/backups.ts:332:    method: 'delete',
apps/api/src/modules/backups.ts:333:    path: '/v1/backups/drive/connection',
apps/api/src/modules/files.ts:40:    method: 'post',
apps/api/src/modules/files.ts:41:    path: '/v1/files/upload-url',
apps/api/src/modules/files.ts:67:    method: 'post',
apps/api/src/modules/files.ts:68:    path: '/v1/files/:id/complete',
apps/api/src/modules/files.ts:108:    method: 'get',
apps/api/src/modules/files.ts:109:    path: '/v1/files/:id',
apps/api/src/modules/files.ts:125:    method: 'get',
apps/api/src/modules/files.ts:126:    path: '/v1/files/:id/download-url',
apps/api/src/modules/files.ts:145:    method: 'delete',
apps/api/src/modules/files.ts:146:    path: '/v1/files/:id',
apps/api/src/modules/onboarding/routes.ts:42:    method: 'get',
apps/api/src/modules/onboarding/routes.ts:43:    path: '/v1/onboarding',
apps/api/src/modules/onboarding/routes.ts:51:    method: 'post',
apps/api/src/modules/onboarding/routes.ts:52:    path: '/v1/onboarding/business',
apps/api/src/modules/onboarding/routes.ts:68:              path: 'gstin',
apps/api/src/modules/pos.ts:89:    method: 'get',
apps/api/src/modules/pos.ts:90:    path: '/v1/pos/settings',
apps/api/src/modules/pos.ts:102:    method: 'put',
apps/api/src/modules/pos.ts:103:    path: '/v1/pos/settings',
apps/api/src/modules/pos.ts:138:    method: 'get',
apps/api/src/modules/pos.ts:139:    path: '/v1/pos/items',
apps/api/src/modules/pos.ts:196:    method: 'get',
apps/api/src/modules/pos.ts:197:    path: '/v1/pos/customers',
apps/api/src/modules/pos.ts:252:    method: 'post',
apps/api/src/modules/pos.ts:253:    path: '/v1/pos/sales',
apps/api/src/modules/parties.ts:84:    method: 'get',
apps/api/src/modules/parties.ts:85:    path: '/v1/parties',
apps/api/src/modules/parties.ts:108:    method: 'get',
apps/api/src/modules/parties.ts:109:    path: '/v1/parties/:id',
apps/api/src/modules/parties.ts:125:    method: 'post',
apps/api/src/modules/parties.ts:126:    path: '/v1/parties',
apps/api/src/modules/parties.ts:145:    method: 'patch',
apps/api/src/modules/parties.ts:146:    path: '/v1/parties/:id',
apps/api/src/modules/parties.ts:174:    method: 'delete',
apps/api/src/modules/parties.ts:175:    path: '/v1/parties/:id',
apps/api/src/modules/parties.ts:193:    method: 'get',
apps/api/src/modules/parties.ts:194:    path: '/v1/parties/:id/balance',
apps/api/src/modules/bootstrap.ts:14:    method: 'get',
apps/api/src/modules/bootstrap.ts:15:    path: '/v1/bootstrap',
apps/api/src/modules/catalog.ts:20:    method: 'get',
apps/api/src/modules/catalog.ts:21:    path: '/v1/catalog',
apps/api/src/modules/catalog.ts:35:    method: 'put',
apps/api/src/modules/catalog.ts:36:    path: '/v1/catalog',
apps/api/src/modules/catalog.ts:60:    method: 'get',
apps/api/src/modules/catalog.ts:61:    path: '/v1/public/catalog/:slug',
```

## Appendix G. Static UI labels and table-header source index

Matching lines from `apps/web/src` containing `<th`, `<label`, `placeholder=`, `aria-label=` or `title=` follow, with paths and line numbers. This complements the button index and exposes many existing table headings, field labels, hints and accessible names. It also includes expressions and unrelated `title` props; it does not resolve generated columns, child text on other lines, localization, conditional state, validation messages or all custom components. It is a source index, not a rendered inventory or tested behavior.

```text
apps/web/src/app/OpenAnything.jsx:55:      placeholder="Open anything: a screen, party, item, invoice number or setting…"
apps/web/src/app/BusinessNameField.jsx:31:        <button type="button" className="vy-biz-dot" onClick={onSetup} aria-label="Finish setting up your business profile" title="Finish setting up your business profile" />
apps/web/src/app/BusinessNameField.jsx:34:        <button type="button" className="vy-biz-name" onClick={onEdit} title="Edit business profile">
apps/web/src/app/BusinessNameField.jsx:41:          aria-label="Business name"
apps/web/src/app/BusinessNameField.jsx:42:          placeholder="Enter Business Name"
apps/web/src/app/CompanySwitcher.jsx:47:        <div className="vy-company-menu" role="menu" aria-label="Switch business">
apps/web/src/app/CompanySwitcher.jsx:71:      <button type="button" className="vy-company-btn" aria-haspopup="menu" aria-expanded={open} title={name} onClick={() => setOpen((o) => !o)}>
apps/web/src/app/Sidebar.jsx:108:          aria-label="Open menu"
apps/web/src/app/Sidebar.jsx:134:            aria-label="Auto-hide menu"
apps/web/src/app/Sidebar.jsx:135:            title={
apps/web/src/app/Sidebar.jsx:150:          <div className="account-bar" title={me.user.email || me.user.phoneNumber || ''}>
apps/web/src/app/Sidebar.jsx:158:                  title="Switch organization"
apps/web/src/app/Sidebar.jsx:159:                  aria-label="Switch organization"
apps/web/src/app/Sidebar.jsx:178:              title="Log out of this account"
apps/web/src/app/Sidebar.jsx:210:              title={darkMode ? 'Light Mode' : 'Dark Mode'}
apps/web/src/app/UpdateReloadButton.jsx:107:      title={`Load the newest version of the app (this build: v${pkg.version})`}
apps/web/src/app/VyTopBar.jsx:54:      <button type="button" className="ui-icon-btn vy-topbar-menu" onClick={onOpenMenu} aria-label="Open menu">
apps/web/src/app/VyTopBar.jsx:59:        <div className="vy-crumb" aria-label="You are here">
apps/web/src/app/VyTopBar.jsx:73:          <button type="button" className="ui-btn ui-btn-primary ui-btn-sm" onClick={onNew} title={`${newLabel} (Alt+N)`}>
apps/web/src/app/VyTopBar.jsx:80:          <button type="button" className="ui-icon-btn" onClick={onBell} aria-label={notifTotal ? `Notifications, ${notifTotal} new` : 'Notifications'} title="Notifications">
apps/web/src/app/VyTopBar.jsx:85:        <button type="button" className="ui-icon-btn" onClick={() => onGo('/settings')} aria-label="Settings" title="Settings">
apps/web/src/app/VyTopBar.jsx:88:        <span className="vy-icon-wrap" title={`${who}${me?.organization ? ` · ${me.organization.name} · ${me.role}` : ''} — ${STATUS_TEXT[serverStatus] || ''}`}>
apps/web/src/app/VyTopBar.jsx:95:          <span className="vy-status-dot" data-status={serverStatus} aria-label={STATUS_TEXT[serverStatus]} role="img" />
apps/web/src/app/TopBar.jsx:33:            title={
apps/web/src/app/TopBar.jsx:54:            title="Edit business profile"
apps/web/src/app/TopBar.jsx:74:                title={`${b.state || ''}${b.gstin ? ` · ${b.gstin}` : ''} — no details saved on this computer yet`}
apps/web/src/app/TopBar.jsx:112:          title="Jump to any screen or action"
apps/web/src/app/CommandPalette.jsx:66:            placeholder={placeholder}
apps/web/src/app/ShortcutsHelp.jsx:33:          <button className="icon-btn" onClick={() => onClose()} title="Close">
apps/web/src/app/FYSwitcher.jsx:11:    <select className="ui-select vy-fy" aria-label="Financial year" title="Financial year" value={selected} onChange={(e) => setSelectedFy(Number(e.target.value))}>
apps/web/src/app/nav/VySidebar.jsx:50:      <aside className={`vy-sidebar${drawerOpen ? ' vy-open' : ''}`} aria-label="Main menu">
apps/web/src/app/nav/VySidebar.jsx:63:            aria-label={rail ? 'Keep the menu open (Alt+B)' : 'Shrink the menu to icons (Alt+B)'}
apps/web/src/app/nav/VySidebar.jsx:64:            title={rail ? 'Keep the menu open (Alt+B)' : 'Shrink the menu to icons (Alt+B)'}
apps/web/src/app/nav/VySidebar.jsx:70:        <button type="button" className="vy-search" onClick={onOpenAnything} title="Open Anything (Ctrl+F)">
apps/web/src/app/nav/NavItem.jsx:18:  <Lock size={13} className="vy-item-lock" role="img" aria-label={`Needs the ${minPlanFor(feature).name} plan`} />
apps/web/src/app/nav/NavItem.jsx:33:      title={lockedFeature ? `${label} (needs the ${minPlanFor(lockedFeature).name} plan)` : label}
apps/web/src/app/nav/NavItem.jsx:39:      {badge ? <span className="vy-item-dot" aria-label={`${badge} need attention`} /> : null}
apps/web/src/app/nav/NavItem.jsx:56:      <button type="button" className="vy-item" aria-expanded={open} aria-controls={`nav-${entry.id}`} title={label} onClick={() => onToggle(entry.id)}>
apps/web/src/app/nav/NavItem.jsx:60:        {badge ? <span className="vy-item-dot" aria-label={`${badge} need attention`} /> : null}
apps/web/src/app/nav/NavItem.jsx:66:            aria-label={`Add ${entry.label}`}
apps/web/src/app/ScreenBoundary.jsx:23:        title="This screen could not be shown"
apps/web/src/app/NotificationBell.jsx:44:                title="Clear these notifications. They return if something new happens."
apps/web/src/app/NotificationBell.jsx:49:            <button className="icon-btn" onClick={() => onClose()} title="Close">
apps/web/src/app/NotificationBell.jsx:205:      title="Notifications"
apps/web/src/features/accounting/VerifyData.jsx:73:                    <thead><tr>{Object.keys(c.rows[0] || {}).map((k) => <th key={k}>{k}</th>)}</tr></thead>
apps/web/src/features/accounting/AccountingPage.jsx:56:  if (!businesses.length) return <EmptyState title="No business yet" hint="Create a business first." />;
apps/web/src/features/accounting/AccountingPage.jsx:63:        title="Accounting"
apps/web/src/features/accounting/AccountingPage.jsx:64:        subtitle="Ledger, trial balance and journals, built from your invoices, purchases, payments and expenses"
apps/web/src/features/accounting/AccountingPage.jsx:68:              <select className="filter-select" value={businessId} onChange={(e) => { setBusinessId(e.target.value); setStatus(null); }} aria-label="Business">
apps/web/src/features/accounting/AccountingPage.jsx:80:          <EmptyState title="The ledger is off" hint="Turn it on in Ledger setup to see accounts, the ledger, the trial balance and journals." action={<button className="btn btn-primary" onClick={() => navigate('/accounting/setup')}>Go to Ledger setup</button>} />
apps/web/src/features/accounting/AccountingPage.jsx:161:                  <thead><tr><th>Party</th><th style={{ textAlign: 'right' }}>Ledger</th><th style={{ textAlign: 'right' }}>Documents</th></tr></thead>
apps/web/src/features/accounting/AccountingPage.jsx:175:            <label>Freeze transactions on or before{' '}
apps/web/src/features/accounting/AccountingPage.jsx:178:            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
apps/web/src/features/accounting/AccountingPage.jsx:190:          <thead><tr><th>Year</th><th>From</th><th>To</th><th>Status</th><th /></tr></thead>
apps/web/src/features/accounting/AccountingPage.jsx:232:        <input className="search-input" style={{ flex: 1, minWidth: 180 }} placeholder="Search code or name" value={search} onChange={(e) => setSearch(e.target.value)} />
apps/web/src/features/accounting/AccountingPage.jsx:233:        <select className="filter-select" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind"><option value="">All kinds</option>{['asset', 'liability', 'income', 'expense', 'equity'].map((k) => <option key={k} value={k}>{k}</option>)}</select>
apps/web/src/features/accounting/AccountingPage.jsx:234:        <label style={{ display: 'flex', gap: 6 }}><input type="checkbox" checked={showSystem} onChange={(e) => setShowSystem(e.target.checked)} /> Show system accounts</label>
apps/web/src/features/accounting/AccountingPage.jsx:240:            <thead><tr><th>Code</th><th>Name</th><th>Group</th><th>Kind</th><th style={{ textAlign: 'right' }}>Balance</th><th /></tr></thead>
apps/web/src/features/accounting/AccountingPage.jsx:244:                  <td>{a.code}</td><td>{a.name}{a.system && <Lock size={11} style={{ marginLeft: 6 }} aria-label="System account" />}</td><td>{a.group}</td><td>{a.kind}</td>
apps/web/src/features/accounting/AccountingPage.jsx:249:                      {!a.system && <button className="icon-btn icon-btn-red" aria-label={`Delete ${a.name}`} onClick={() => remove(a)}><Trash2 size={14} /></button>}
apps/web/src/features/accounting/AccountingPage.jsx:260:          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }} role="dialog" aria-label="Add account">
apps/web/src/features/accounting/AccountingPage.jsx:263:              <div className="form-group"><label className="form-label">Name *</label><input className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
apps/web/src/features/accounting/AccountingPage.jsx:264:              <div className="form-group"><label className="form-label">Code</label><input className="form-input" placeholder="Next free" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\D/g, '') })} /></div>
apps/web/src/features/accounting/AccountingPage.jsx:265:              <div className="form-group"><label className="form-label">Group *</label><select className="form-input" value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })}>{GROUPS.map((g) => <option key={g}>{g}</option>)}</select></div>
apps/web/src/features/accounting/AccountingPage.jsx:266:              {form.group === 'Duties & taxes' && <div className="form-group"><label className="form-label">Kind *</label><select className="form-input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="asset">Asset (credit you claim)</option><option value="liability">Liability (tax you owe)</option></select></div>}
apps/web/src/features/accounting/AccountingPage.jsx:267:              <div className="form-group"><label className="form-label">Opening balance</label><div style={{ display: 'flex', gap: 6 }}><input type="number" min="0" className="form-input" value={form.opening} onChange={(e) => setForm({ ...form, opening: e.target.value })} /><select className="form-input" style={{ width: 80 }} value={form.side} onChange={(e) => setForm({ ...form, side: e.target.value })} aria-label="Dr or Cr"><option>Dr</option><option>Cr</option></select></div></div>
apps/web/src/features/accounting/AccountingPage.jsx:268:              <div className="form-group"><label className="form-label">As of</label><input type="date" className="form-input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
apps/web/src/features/accounting/AccountingPage.jsx:297:        <select className="filter-select" style={{ minWidth: 220 }} value={accountId} onChange={(e) => setAccountId(e.target.value)} aria-label="Account">
apps/web/src/features/accounting/AccountingPage.jsx:300:        <input className="filter-select" style={{ width: 110 }} placeholder="FY e.g. 2026-27" value={fy} onChange={(e) => setFy(e.target.value)} aria-label="Financial year" />
apps/web/src/features/accounting/AccountingPage.jsx:301:        <label style={{ display: 'flex', gap: 6 }}><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show reversals</label>
apps/web/src/features/accounting/AccountingPage.jsx:309:          {data.entries.length === 0 ? <EmptyState title="No entries" hint="Nothing has been posted to this account in this range." /> : (
apps/web/src/features/accounting/AccountingPage.jsx:312:                <thead><tr><th>Date</th><th>Narration</th><th>Ref</th><th style={{ textAlign: 'right' }}>Debit</th><th style={{ textAlign: 'right' }}>Credit</th><th style={{ textAlign: 'right' }}>Balance</th></tr></thead>
apps/web/src/features/accounting/AccountingPage.jsx:343:        <label>As of <input type="date" className="form-input" style={{ width: 170, display: 'inline-block' }} value={asOf} onChange={(e) => setAsOf(e.target.value)} /></label>
apps/web/src/features/accounting/AccountingPage.jsx:348:          <thead><tr><th>Code</th><th>Account</th><th>Kind</th><th style={{ textAlign: 'right' }}>Debit</th><th style={{ textAlign: 'right' }}>Credit</th></tr></thead>
apps/web/src/features/accounting/AccountingPage.jsx:385:        {list.length === 0 ? <EmptyState title="No journal vouchers" hint="Use a journal for entries that are not a sale, purchase, payment or expense, like depreciation." /> : (
apps/web/src/features/accounting/AccountingPage.jsx:387:            <thead><tr><th>No</th><th>Date</th><th>Narration</th><th>Entries</th><th style={{ textAlign: 'right' }}>Amount</th><th /></tr></thead>
apps/web/src/features/accounting/AccountingPage.jsx:397:                      <button className="icon-btn icon-btn-red" aria-label={`Delete ${j.number}`} onClick={() => remove(j)}><Trash2 size={14} /></button>
apps/web/src/features/accounting/AccountingPage.jsx:408:          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 760 }} role="dialog" aria-label="Journal voucher">
apps/web/src/features/accounting/AccountingPage.jsx:411:              <div className="form-group"><label className="form-label">Date</label><input type="date" className="form-input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
apps/web/src/features/accounting/AccountingPage.jsx:412:              <div className="form-group"><label className="form-label">Narration</label><input className="form-input" value={form.narration} onChange={(e) => setForm({ ...form, narration: e.target.value })} placeholder="e.g. Depreciation on laptop" /></div>
apps/web/src/features/accounting/AccountingPage.jsx:415:              <thead><tr><th>Account</th><th style={{ width: 130 }}>Debit</th><th style={{ width: 130 }}>Credit</th><th style={{ width: 36 }} /></tr></thead>
apps/web/src/features/accounting/AccountingPage.jsx:419:                    <td><select className="form-input" value={r.accountId} onChange={(e) => setRow(i, { accountId: e.target.value })} aria-label={`Account, row ${i + 1}`}><option value="">Select account</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></td>
apps/web/src/features/accounting/AccountingPage.jsx:420:                    <td><input type="number" min="0" step="any" className="form-input" value={r.debit} onChange={(e) => setRow(i, { debit: e.target.value, credit: e.target.value ? '' : r.credit })} aria-label={`Debit, row ${i + 1}`} /></td>
apps/web/src/features/accounting/AccountingPage.jsx:421:                    <td><input type="number" min="0" step="any" className="form-input" value={r.credit} onChange={(e) => setRow(i, { credit: e.target.value, debit: e.target.value ? '' : r.debit })} aria-label={`Credit, row ${i + 1}`} /></td>
apps/web/src/features/accounting/AccountingPage.jsx:422:                    <td>{form.rows.length > 2 && <button className="icon-btn icon-btn-red" aria-label={`Remove row ${i + 1}`} onClick={() => setForm({ ...form, rows: form.rows.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>}</td>
apps/web/src/features/settings/SettingsLayout.jsx:23:      <nav className="settings-side" aria-label="Settings">
apps/web/src/features/settings/SettingsLayout.jsx:25:          <NavLink key={id} to={`/settings/${id}`} title={hint} className={link}>{label}</NavLink>
apps/web/src/features/settings/SettingsLayout.jsx:28:          <NavLink key={id} to={`/settings/${id}`} title={hint} className={link}>{label}</NavLink>
apps/web/src/features/settings/SettingsDataTab.jsx:117:                <label key={p.id} className="cbx-row">
apps/web/src/features/settings/SettingsDataTab.jsx:162:                  <label key={p.id} className={`cbx-row${count === 0 ? ' is-disabled' : ''}`}>
apps/web/src/features/settings/SettingsCompanySection.jsx:31:                <label className="form-label">Business Name *</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:35:                <label className="form-label">Country</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:45:                <label className="form-label">Address</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:49:                <label className="form-label">City</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:50:                <input type="text" name="city" className="form-input" value={profile.city || ''} onChange={handleChange} placeholder="e.g. Mumbai" />
apps/web/src/features/settings/SettingsCompanySection.jsx:53:                <label className="form-label">{cc.postalLabel}</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:54:                <input type="text" name="pin" className="form-input" value={profile.pin || ''} onChange={handleChange} placeholder={cc.postalLabel} />
apps/web/src/features/settings/SettingsCompanySection.jsx:57:                <label className="form-label">{cc.stateLabel}</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:66:                    <input type="text" name="state" className="form-input" value={profile.state || ''} onChange={handleChange} placeholder={cc.stateLabel} />
apps/web/src/features/settings/SettingsCompanySection.jsx:71:                <label className="form-label">{cc.taxIdLabel}</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:77:                  placeholder={cc.taxIdPlaceholder} maxLength={20} />
apps/web/src/features/settings/SettingsCompanySection.jsx:81:                <label className="form-label">Email</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:85:                <label className="form-label">Phone</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:94:                  <label className="form-label" style={{ marginBottom: 6 }}>GSTR filing details (used only for GSTR-1 / GSTR-3B JSON export)</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:99:                    <label htmlFor="aato-above-5cr" style={{ fontSize: '0.82rem', margin: 0 }}>
apps/web/src/features/settings/SettingsCompanySection.jsx:108:                      <label className="form-label" style={{ fontSize: '0.72rem' }}>Previous FY aggregate turnover (₹) — sets JSON <code>gt</code></label>
apps/web/src/features/settings/SettingsCompanySection.jsx:112:                        placeholder="e.g. 5000000" />
apps/web/src/features/settings/SettingsCompanySection.jsx:115:                      <label className="form-label" style={{ fontSize: '0.72rem' }}>Current FY turnover so far (₹) — sets JSON <code>cur_gt</code></label>
apps/web/src/features/settings/SettingsCompanySection.jsx:119:                        placeholder="e.g. 1200000" />
apps/web/src/features/settings/SettingsCompanySection.jsx:328:                          {a.isDefault && <span title="Default account" style={{ fontSize: '0.95rem' }}>⭐</span>}
apps/web/src/features/settings/SettingsCompanySection.jsx:342:                          <button type="button" className="icon-btn" onClick={() => markDefault(a)} title="Set as default">⭐</button>
apps/web/src/features/settings/SettingsCompanySection.jsx:344:                        <button type="button" className="icon-btn" onClick={() => moveAccountIdx(idx, -1)} disabled={idx === 0} title="Move up">↑</button>
apps/web/src/features/settings/SettingsCompanySection.jsx:345:                        <button type="button" className="icon-btn" onClick={() => moveAccountIdx(idx, 1)} disabled={idx === accounts.length - 1} title="Move down">↓</button>
apps/web/src/features/settings/SettingsCompanySection.jsx:346:                        <button type="button" className="icon-btn" onClick={() => toggleAccountActive(a)} title={a.isActive === false ? 'Activate' : 'Deactivate'}>
apps/web/src/features/settings/SettingsCompanySection.jsx:349:                        <button type="button" className="icon-btn icon-btn-blue" onClick={() => openEditAccount(a)} title="Edit"><Edit3 size={15} /></button>
apps/web/src/features/settings/SettingsCompanySection.jsx:350:                        <button type="button" className="icon-btn icon-btn-red" onClick={() => removeAccount(a)} title="Delete"><Trash2 size={15} /></button>
apps/web/src/features/settings/SettingsCompanySection.jsx:360:                  <label className="form-label">PAN Number (business-level)</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:361:                  <input type="text" name="pan" className="form-input" value={profile.pan || ''} onChange={handleChange} placeholder="e.g. AAAAA1234A" maxLength={10} />
apps/web/src/features/settings/SettingsCompanySection.jsx:372:                        <label className="form-label">Label (shown in the dropdown)</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:375:                          placeholder="e.g. HDFC Current — 1234" />
apps/web/src/features/settings/SettingsCompanySection.jsx:385:                        <label className="form-label">Account Holder Name <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.72rem' }}>(name printed on the cheque / registered with the bank)</span></label>
apps/web/src/features/settings/SettingsCompanySection.jsx:388:                          placeholder={`Leave blank to use "${profile.businessName || 'Business Name'}"`} />
apps/web/src/features/settings/SettingsCompanySection.jsx:391:                        <label className="form-label">Bank Name</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:396:                        <label className="form-label">Account Type <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.72rem' }}>(optional)</span></label>
apps/web/src/features/settings/SettingsCompanySection.jsx:409:                        <label className="form-label">Account Number {!isIndia && '/ IBAN'}</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:414:                        <label className="form-label">{bankCC.bankLabel || 'IFSC Code'}</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:417:                          placeholder={bankCC.bankLabel} />
apps/web/src/features/settings/SettingsCompanySection.jsx:420:                        <label className="form-label">SWIFT / BIC (optional)</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:423:                          placeholder="e.g. HDFCINBB" />
apps/web/src/features/settings/SettingsCompanySection.jsx:426:                        <label className="form-label">UPI ID (optional — drives the QR for this account)</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:435:                          placeholder="e.g. yourbusiness@hdfcbank" />
apps/web/src/features/settings/SettingsCompanySection.jsx:439:                        <label className="form-label">Internal notes (not printed on the PDF)</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:442:                          placeholder="e.g. Use for export clients only" />
apps/web/src/features/settings/SettingsCompanySection.jsx:445:                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
apps/web/src/features/settings/SettingsCompanySection.jsx:564:            <label className="form-label">Business Logo</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:573:                    <label className="form-label" style={{ fontSize: '0.75rem', marginBottom: '0.25rem' }}>Logo Size on Invoice</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:592:            <label className="form-label">Signature</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:601:                    <label className="form-label" style={{ fontSize: '0.75rem', marginBottom: '0.25rem' }}>Signature Size on Invoice</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:620:            <label className="form-label">Company Stamp / Seal</label>
apps/web/src/features/settings/SettingsCompanySection.jsx:629:                    <label className="form-label" style={{ fontSize: '0.75rem', marginBottom: '0.25rem' }}>Stamp Size on Invoice</label>
apps/web/src/features/settings/security/SecurityPage.jsx:49:      <PageHeader icon={<ShieldCheck size={22} />} title="Security" subtitle="Protect your account and see where it is signed in." />
apps/web/src/features/settings/security/SecurityPage.jsx:56:            <div className="form-group" style={{ maxWidth: 320 }}><label className="form-label" htmlFor="sec-pw">Your password</label>
apps/web/src/features/settings/security/SecurityPage.jsx:67:            <div className="form-group" style={{ maxWidth: 200 }}><input className="form-input" aria-label="6-digit code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} /></div>
apps/web/src/features/settings/security/SecurityPage.jsx:79:            <div className="form-group" style={{ maxWidth: 320 }}><label className="form-label" htmlFor="sec-pw2">Password to turn it off</label>
apps/web/src/features/settings/security/SecurityPage.jsx:92:        {sessions.isError && <ErrorState title="Could not load your devices" message={sessions.error.message} onRetry={() => sessions.refetch()} />}
apps/web/src/features/settings/SettingsBusinessTab.jsx:92:                    <button className="icon-btn icon-btn-red" onClick={() => handleDeleteProfile(bp.id)} title="Delete">
apps/web/src/features/settings/SettingsBusinessTab.jsx:151:              <label className="form-label">Template Name</label>
apps/web/src/features/settings/SettingsBusinessTab.jsx:154:                placeholder="e.g. Standard Terms, Export Terms" />
apps/web/src/features/settings/SettingsBusinessTab.jsx:157:              <label className="form-label">Content (paste your terms here)</label>
apps/web/src/features/settings/SettingsBusinessTab.jsx:160:                placeholder="Paste or type your terms & conditions..." />
apps/web/src/features/settings/SettingsBusinessTab.jsx:178:                    <button className="icon-btn icon-btn-blue" onClick={() => setEditingTemplate({ ...tpl })} title="Edit"><EditIcon size={14} /></button>
apps/web/src/features/settings/SettingsBusinessTab.jsx:179:                    <button className="icon-btn icon-btn-red" onClick={() => handleDeleteTemplate(tpl.id)} title="Delete"><Trash2 size={14} /></button>
apps/web/src/features/settings/PrivacyRequests.jsx:36:        <label>
apps/web/src/features/settings/PrivacyRequests.jsx:42:        <label>
apps/web/src/features/settings/team/TeamPage.jsx:57:      <PageHeader icon={<Users size={22} />} title="Team" subtitle="Who can use this business, and what they can do." meta={members.data ? `${members.data.data.length} member${members.data.data.length === 1 ? '' : 's'}` : ''} />
apps/web/src/features/settings/team/TeamPage.jsx:62:        {members.isError && <ErrorState title="Could not load the team" message={members.error.message} onRetry={() => members.refetch()} />}
apps/web/src/features/settings/team/TeamPage.jsx:66:              <thead><tr><th>Name</th><th>Contact</th><th>Role</th><th>Businesses</th><th /></tr></thead>
apps/web/src/features/settings/team/TeamPage.jsx:73:                      <select className="form-input" value={m.role} disabled={!manage} aria-label={`Role of ${m.name}`} onChange={(e) => patch.mutate({ id: m.id, body: { role: e.target.value } })}>
apps/web/src/features/settings/team/TeamPage.jsx:82:                            <label key={b.id} style={{ display: 'block', fontSize: '0.85rem' }}>
apps/web/src/features/settings/team/TeamPage.jsx:111:            <div className="form-group"><label className="form-label" htmlFor="inv-to">E-mail or phone</label>
apps/web/src/features/settings/team/TeamPage.jsx:112:              <input id="inv-to" className="form-input" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} placeholder="name@example.com or +919876543210" required /></div>
apps/web/src/features/settings/team/TeamPage.jsx:113:            <div className="form-group"><label className="form-label" htmlFor="inv-role">Role</label>
apps/web/src/features/settings/team/TeamPage.jsx:123:                <label className="form-label">Can see from<input className="form-input" type="date" value={form.dataFrom} onChange={(e) => setForm({ ...form, dataFrom: e.target.value })} /></label>
apps/web/src/features/settings/team/TeamPage.jsx:124:                <label className="form-label">Can see until<input className="form-input" type="date" value={form.dataTo} onChange={(e) => setForm({ ...form, dataTo: e.target.value })} /></label>
apps/web/src/features/settings/team/TeamPage.jsx:125:                <label className="form-label">Link works for (days)<input className="form-input" type="number" min="1" max="30" value={form.expiresInDays} onChange={(e) => setForm({ ...form, expiresInDays: e.target.value })} /></label>
apps/web/src/features/settings/team/TeamPage.jsx:131:              {bizList.map((b) => (<label key={b.id} style={{ marginRight: '1rem' }}><input type="checkbox" checked={form.businessIds.includes(b.id)} onChange={() => setForm({ ...form, businessIds: toggleBiz(form.businessIds, b.id) })} /> {b.name}</label>))}
apps/web/src/features/settings/team/TeamPage.jsx:143:                <button type="button" className="btn btn-secondary" title="Copy the invitation link" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/accept-invite/${i.id}`); toast('Link copied', 'success'); }}><Copy size={14} /></button>
apps/web/src/features/settings/team/TeamPage.jsx:144:                <button type="button" className="btn btn-secondary" title="Withdraw" onClick={() => revoke.mutate(i.id)}><X size={14} /></button>
apps/web/src/features/settings/team/RolesPage.jsx:79:      <PageHeader icon={<ShieldCheck size={22} />} title="Account Access" subtitle="What each role can see and do. Changes apply to everyone with that role." />
apps/web/src/features/settings/team/RolesPage.jsx:82:          <label className="form-label" htmlFor="role-pick" style={{ margin: 0 }}>Role</label>
apps/web/src/features/settings/team/RolesPage.jsx:92:          <label style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0' }}>
apps/web/src/features/settings/team/RolesPage.jsx:96:          <label style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0' }}>
apps/web/src/features/settings/team/RolesPage.jsx:106:                <label key={p.key} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0' }}>
apps/web/src/features/settings/BranchModal.jsx:52:          <button type="button" className="icon-btn" onClick={onClose} disabled={busy} aria-label="Close">
apps/web/src/features/settings/BranchModal.jsx:62:            <label className="form-label" htmlFor="br-name">Branch name</label>
apps/web/src/features/settings/BranchModal.jsx:64:              aria-invalid={!!fieldErrors.name} placeholder="e.g. Anna Nagar outlet" />
apps/web/src/features/settings/BranchModal.jsx:69:              <label className="form-label" htmlFor="br-gstin">GSTIN (optional)</label>
apps/web/src/features/settings/BranchModal.jsx:71:                placeholder="33AAxxxxxxx1Z5" aria-invalid={!!fieldErrors.gstin} />
apps/web/src/features/settings/BranchModal.jsx:75:              <label className="form-label" htmlFor="br-state">State</label>
apps/web/src/features/settings/BranchModal.jsx:85:            <label className="form-label" htmlFor="br-address">Address</label>
apps/web/src/features/settings/BranchModal.jsx:92:              <label className="form-label" htmlFor="br-city">City</label>
apps/web/src/features/settings/BranchModal.jsx:96:              <label className="form-label" htmlFor="br-pin">PIN code</label>
apps/web/src/features/settings/BranchModal.jsx:102:              <label className="form-label" htmlFor="br-phone">Business phone</label>
apps/web/src/features/settings/BranchModal.jsx:106:              <label className="form-label" htmlFor="br-email">Business e-mail</label>
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:187:          <label className="form-label">Numbering for {businessName || 'this business'}</label>
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:219:          <label className="form-label">Format Style</label>
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:239:            <label className="form-label" htmlFor="inv-own-prefix">Prefix for this business</label>
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:241:              placeholder="e.g. KS" onChange={(e) => change('brandPrefix', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:248:            <label className="form-label" htmlFor="inv-start-number">Start numbering from</label>
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:269:              <label className="form-label">Brand Prefix</label>
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:272:                placeholder="e.g. ACME, BK (leave empty for INV/QUO/EST/BOS/COMP/CN/DC)" maxLength={10} />
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:277:            <label className="form-label">Separator</label>
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:292:                <label className="form-label">Include Financial Year</label>
apps/web/src/features/settings/numbering/InvoiceNumberSettings.jsx:303:                <label className="form-label">Number Padding</label>
apps/web/src/features/settings/registry/BusinessProfile.jsx:65:    <SettingsSection title="Business profile">
apps/web/src/features/settings/registry/SettingsTabPage.jsx:62:        <label key={r.role} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
apps/web/src/features/settings/registry/SettingsTabPage.jsx:91:              <label key={c.k} className="ui-help" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
apps/web/src/features/settings/registry/SettingsTabPage.jsx:95:              <input key={c.k} className="ui-input" style={{ width: c.type === 'number' ? 80 : 160 }} aria-label={`${c.label} ${i + 1}`} placeholder={c.label} type={c.type || 'text'} disabled={disabled}
apps/web/src/features/settings/registry/SettingsTabPage.jsx:99:          <button type="button" className="btn btn-ghost" disabled={disabled} aria-label={`Remove row ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>
apps/web/src/features/settings/registry/SettingsTabPage.jsx:124:          <label key={o.value} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
apps/web/src/features/settings/registry/SettingsTabPage.jsx:158:            {def.ownerOnly && <span title="Owner only" aria-label="Owner only" style={{ marginLeft: 6 }}><Lock size={12} /></span>}
apps/web/src/features/settings/registry/SettingsTabPage.jsx:159:            {!def.live && <span style={soon} title="The screens do not use this yet">{comingSoonLabel(k)}</span>}
apps/web/src/features/settings/registry/SettingsTabPage.jsx:160:            {needsPlan && <span style={soon} title="Not in your plan"><Link to="/settings/billing">Upgrade to use</Link></span>}
apps/web/src/features/settings/registry/SettingsTabPage.jsx:221:      <PageHeader icon="⚙️" title={info.label} subtitle={info.hint} />
apps/web/src/features/settings/registry/SettingsTabPage.jsx:224:          <input className="ui-input" type="search" placeholder="Search settings…" aria-label="Search settings" value={q} onChange={(e) => setQ(e.target.value)} />
apps/web/src/features/settings/registry/SettingsTabPage.jsx:226:            <ul role="listbox" aria-label="Matching settings" className="ui-card" style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, margin: '4px 0 0', padding: 4, listStyle: 'none', maxHeight: 280, overflow: 'auto' }}>
apps/web/src/features/settings/registry/SettingsTabPage.jsx:240:          <select className="ui-select" aria-label="Business" value={businessId} onChange={(e) => setBusinessId(e.target.value)}>
apps/web/src/features/settings/registry/SettingsTabPage.jsx:249:        <SettingsSection key={s.title} title={s.title}>
apps/web/src/features/settings/registry/SettingsTabPage.jsx:257:        <SettingsSection key={p.title} title={p.title}>
apps/web/src/features/settings/SettingsFeatureTab.jsx:41:          <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', cursor: 'pointer', fontSize: '0.88rem', fontWeight: 600 }}>
apps/web/src/features/settings/SettingsFeatureTab.jsx:58:              <label style={{ fontSize: '0.85rem', fontWeight: 600 }}>Threshold</label>
apps/web/src/features/settings/SettingsFeatureTab.jsx:74:                    title={p.hint}
apps/web/src/features/settings/SettingsFeatureTab.jsx:147:                    <label key={mod.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.78rem', cursor: mod.core ? 'not-allowed' : 'pointer', opacity: mod.core ? 0.55 : 1 }}>
apps/web/src/features/settings/SettingsFeatureTab.jsx:154:                        {mod.indiaOnly && <span style={{ fontSize: '0.65rem', color: '#94a3b8', marginLeft: '0.4rem' }} title="India-only feature">🇮🇳</span>}
apps/web/src/features/settings/SettingsFeatureTab.jsx:187:              title={opt.desc}
apps/web/src/features/settings/SettingsView.jsx:429:          <HelpButton title="Settings — how to use" doc="settings">
apps/web/src/features/settings/SettingsView.jsx:461:        <nav className="settings-jumpnav" aria-label="Settings sections" style={{
apps/web/src/features/settings/SettingsView.jsx:591:          title="Bank accounts, Features, Region and Print & PDF save as you change them.">
apps/web/src/features/landing/Landing.jsx:33:    <figure className="lp-proof" aria-label={title}>
apps/web/src/features/landing/Landing.jsx:50:    <ol className="lp-flow" aria-label="From invoices to your return">
apps/web/src/features/landing/Landing.jsx:64:    <span className={`lp-mark lp-mark-${value}`} title={label}>
apps/web/src/features/landing/Landing.jsx:86:        <div role="radiogroup" aria-label="Billing period" className="lp-toggle">
apps/web/src/features/landing/Landing.jsx:129:          <nav aria-label="Sections">
apps/web/src/features/landing/Landing.jsx:159:            <figure className="lp-hero-card" aria-label="A return being checked">
apps/web/src/features/landing/Landing.jsx:177:        <section className="lp-stats" aria-label="At a glance">
apps/web/src/features/landing/Landing.jsx:219:                  <div className="lp-trust" aria-label="Security">
apps/web/src/features/landing/Landing.jsx:250:            <div className="lp-table-wrap" role="region" aria-label="Comparison table" tabIndex={0}>
apps/web/src/features/landing/Landing.jsx:252:                <thead>
apps/web/src/features/landing/Landing.jsx:254:                    <th scope="col"><span className="sr-only">Capability</span></th>
apps/web/src/features/landing/Landing.jsx:256:                      <th key={c.id} scope="col" className={c.id === 'us' ? 'lp-us' : ''}>
apps/web/src/features/landing/Landing.jsx:265:                      <th scope="row">{label}</th>
apps/web/src/features/landing/Landing.jsx:305:          <nav aria-label="Product">
apps/web/src/features/landing/Landing.jsx:309:          <nav aria-label="Company">
apps/web/src/features/payments/PaymentVoucher.jsx:199:          <HelpButton title="Payment Out — how to use">
apps/web/src/features/payments/PaymentVoucher.jsx:227:          <input className="search-input" placeholder="Search supplier, voucher or reference" value={search} onChange={(e) => setSearch(e.target.value)} />
apps/web/src/features/payments/PaymentVoucher.jsx:233:          <EmptyState title="No payments out yet" hint="Record what you pay suppliers and it settles their purchase bills." action={<button className="btn btn-primary" onClick={startNew}><Plus size={16} /> Add Payment Out</button>} />
apps/web/src/features/payments/PaymentVoucher.jsx:237:              <thead><tr><th>Date</th><th>Voucher</th><th>Supplier</th><th>Mode</th><th style={{ textAlign: 'right' }}>Paid</th><th style={{ textAlign: 'right' }}>TDS</th><th>Bills</th><th /></tr></thead>
apps/web/src/features/payments/PaymentVoucher.jsx:248:                    <td><button className="icon-btn icon-btn-red" onClick={() => remove(v)} aria-label={`Delete ${v.voucherNo}`}><Trash2 size={15} /></button></td>
apps/web/src/features/payments/PaymentVoucher.jsx:259:          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 820 }} role="dialog" aria-label="Payment Out">
apps/web/src/features/payments/PaymentVoucher.jsx:263:                <label className="form-label">Supplier *</label>
apps/web/src/features/payments/PaymentVoucher.jsx:265:                  onChange={(e) => set({ supplierName: e.target.value, allocations: {} })} placeholder="Supplier name" />
apps/web/src/features/payments/PaymentVoucher.jsx:270:                <label className="form-label">Voucher No</label>
apps/web/src/features/payments/PaymentVoucher.jsx:274:                <label className="form-label">Date</label>
apps/web/src/features/payments/PaymentVoucher.jsx:278:                <label className="form-label">Mode</label>
apps/web/src/features/payments/PaymentVoucher.jsx:284:                <label className="form-label">Reference</label>
apps/web/src/features/payments/PaymentVoucher.jsx:285:                <input className="form-input" value={form.reference} onChange={(e) => set({ reference: e.target.value })} placeholder={form.mode === 'Cheque' ? 'Cheque no.' : 'UTR / ref'} />
apps/web/src/features/payments/PaymentVoucher.jsx:289:                  <label className="form-label">Cheque date *</label>
apps/web/src/features/payments/PaymentVoucher.jsx:294:                <label className="form-label">Amount paid *</label>
apps/web/src/features/payments/PaymentVoucher.jsx:298:                <label className="form-label">Discount received</label>
apps/web/src/features/payments/PaymentVoucher.jsx:302:                <label className="form-label">TDS section</label>
apps/web/src/features/payments/PaymentVoucher.jsx:308:                  <label className="field-hint" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
apps/web/src/features/payments/PaymentVoucher.jsx:315:                <label className="form-label">TDS deducted</label>
apps/web/src/features/payments/PaymentVoucher.jsx:320:                    <button type="button" className="btn btn-secondary" title="Use the suggested amount" disabled={!form.tdsSection}
apps/web/src/features/payments/PaymentVoucher.jsx:341:                <label className="field-hint" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
apps/web/src/features/payments/PaymentVoucher.jsx:351:                  <thead><tr><th>Bill</th><th>Date</th><th style={{ textAlign: 'right' }}>Pending</th><th style={{ textAlign: 'right' }}>Settle</th></tr></thead>
apps/web/src/features/payments/PaymentVoucher.jsx:363:                                value={form.allocations[bill.id] ?? ''} aria-label={`Settle ${bill.invoiceNumber}`}
apps/web/src/features/payments/PaymentVoucher.jsx:383:                <label className="form-label">Notes</label>
apps/web/src/features/payments/PaymentVoucher.jsx:425:        <select className="filter-select" value={quarter.q} onChange={(e) => onQuarter({ ...quarter, q: e.target.value })} aria-label="Quarter">
apps/web/src/features/payments/PaymentVoucher.jsx:428:        <input className="filter-select" style={{ width: 100 }} value={quarter.fy} onChange={(e) => onQuarter({ ...quarter, fy: e.target.value })} aria-label="Financial year" />
apps/web/src/features/payments/PaymentVoucher.jsx:436:            <thead><tr><th>Deductee</th><th>PAN</th><th>Section</th><th style={{ textAlign: 'right' }}>Paid</th><th style={{ textAlign: 'right' }}>TDS</th><th>Due</th><th>Status</th></tr></thead>
apps/web/src/features/payments/PaymentVoucher.jsx:441:                  <td>{r.pan || <span style={{ color: '#d97706', fontWeight: 600 }} title="Without a PAN, TDS is deducted at a higher rate (up to 20%)">PAN missing</span>}</td>
apps/web/src/features/payments/PaymentVoucher.jsx:451:                      ? <span title={`BSR ${r.challan.bsr}, ${r.challan.date}`}>Deposited · {r.challan.no}</span>
apps/web/src/features/payments/PaymentVoucher.jsx:465:            <input className="form-input" style={{ width: 160 }} placeholder="Challan serial no." value={challan.no} onChange={(e) => setChallan({ ...challan, no: e.target.value })} aria-label="Challan serial number" />
apps/web/src/features/payments/PaymentVoucher.jsx:466:            <input className="form-input" style={{ width: 140 }} placeholder="BSR code (7 digits)" maxLength={7} value={challan.bsr} onChange={(e) => setChallan({ ...challan, bsr: e.target.value.replace(/\D/g, '') })} aria-label="BSR code" />
apps/web/src/features/payments/PaymentVoucher.jsx:467:            <input type="date" className="form-input" style={{ width: 160 }} value={challan.date} onChange={(e) => setChallan({ ...challan, date: e.target.value })} aria-label="Challan date" />
apps/web/src/features/payments/ReceiptVoucher.jsx:407:          <HelpButton title="Receipts — how to use" doc="receipts">
apps/web/src/features/payments/ReceiptVoucher.jsx:434:                <label className="form-label">Quick Select — Unpaid Invoices</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:464:                <label className="form-label">Receipt No</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:468:                <label className="form-label">Date</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:472:                <label className="form-label">Received From (Client Name) *</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:476:                <label className="form-label">Amount *</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:482:                    <label className="form-label" htmlFor="rcp-discount">Discount given</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:486:                    <label className="form-label" htmlFor="rcp-tds">TDS deducted</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:498:                <label className="form-label">Payment Mode</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:505:                  <label className="form-label" htmlFor="rcp-cheque-date">Cheque date *</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:510:                <label className="form-label">Reference / Transaction No</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:514:                <label className="form-label">Against Invoice</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:515:                <input type="text" className="form-input" value={form.againstInvoice} onChange={e => updateField('againstInvoice', e.target.value)} placeholder="e.g. INV/2025-26/0001" />
apps/web/src/features/payments/ReceiptVoucher.jsx:519:                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
apps/web/src/features/payments/ReceiptVoucher.jsx:529:                          <label className="form-label" htmlFor="rcp-adv-rate">GST rate</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:535:                          <label className="form-label" htmlFor="rcp-adv-pos">Place of supply</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:550:                <label className="form-label">Note (optional)</label>
apps/web/src/features/payments/ReceiptVoucher.jsx:595:          <input type="text" placeholder="Search receipts..." value={search}
apps/web/src/features/payments/ReceiptVoucher.jsx:612:              <thead>
apps/web/src/features/payments/ReceiptVoucher.jsx:614:                  <th>Date</th>
apps/web/src/features/payments/ReceiptVoucher.jsx:615:                  <th>Receipt No</th>
apps/web/src/features/payments/ReceiptVoucher.jsx:616:                  <th>Client</th>
apps/web/src/features/payments/ReceiptVoucher.jsx:617:                  <th>Against Invoice</th>
apps/web/src/features/payments/ReceiptVoucher.jsx:618:                  <th style={{ textAlign: 'right' }}>Amount</th>
apps/web/src/features/payments/ReceiptVoucher.jsx:619:                  <th>Mode</th>
apps/web/src/features/payments/ReceiptVoucher.jsx:620:                  <th className="col-center">Actions</th>
apps/web/src/features/payments/ReceiptVoucher.jsx:634:                        <button className="icon-btn icon-btn-blue" onClick={() => printReceipt(rcp)} title="Print"><Printer size={15} /></button>
apps/web/src/features/payments/ReceiptVoucher.jsx:635:                        <button className="icon-btn" onClick={() => openEdit(rcp)} title="Edit"><Pencil size={15} /></button>
apps/web/src/features/payments/ReceiptVoucher.jsx:638:                            <button className="btn btn-ghost" style={{ fontSize: '0.75rem' }} onClick={() => adjustAdvance(rcp, 'invoice')} title="Set this advance off against an invoice">Adjust</button>
apps/web/src/features/payments/ReceiptVoucher.jsx:639:                            <button className="btn btn-ghost" style={{ fontSize: '0.75rem' }} onClick={() => adjustAdvance(rcp, 'refund')} title="Record money paid back with no supply">Refund</button>
apps/web/src/features/payments/ReceiptVoucher.jsx:642:                        <button className="icon-btn icon-btn-red" onClick={() => handleDelete(rcp.id)} title="Delete"><Trash2 size={15} /></button>
apps/web/src/features/purchases/DebitNotes.jsx:179:          <HelpButton title="Debit notes — how to use">
apps/web/src/features/purchases/DebitNotes.jsx:193:          <input className="search-input" placeholder="Search DN no, supplier or bill" value={search} onChange={(e) => setSearch(e.target.value)} />
apps/web/src/features/purchases/DebitNotes.jsx:199:          <EmptyState title="No debit notes yet" hint="Record goods you send back to a supplier." action={<button className="btn btn-primary" onClick={startNew}><Plus size={16} /> Add Debit Note</button>} />
apps/web/src/features/purchases/DebitNotes.jsx:203:              <thead><tr><th>DN No</th><th>Date</th><th>Supplier</th><th>Against bill</th><th>Reason</th><th>Settled by</th><th style={{ textAlign: 'right' }}>Total</th><th /></tr></thead>
apps/web/src/features/purchases/DebitNotes.jsx:215:                      <button className="icon-btn" title="Download PDF" aria-label={`PDF of ${n.number}`} onClick={() => purchaseDocPdf(n, { title: 'DEBIT NOTE' })}><FileDown size={15} /></button>
apps/web/src/features/purchases/DebitNotes.jsx:216:                      <button className="icon-btn icon-btn-red" aria-label={`Delete ${n.number}`} onClick={() => remove(n)}><Trash2 size={15} /></button>
apps/web/src/features/purchases/DebitNotes.jsx:228:          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 920 }} role="dialog" aria-label="Debit note">
apps/web/src/features/purchases/DebitNotes.jsx:232:                <label className="form-label">Supplier *</label>
apps/web/src/features/purchases/DebitNotes.jsx:238:                <label className="form-label">Return No</label>
apps/web/src/features/purchases/DebitNotes.jsx:242:                <label className="form-label">Date</label>
apps/web/src/features/purchases/DebitNotes.jsx:246:                <label className="form-label">Against bill</label>
apps/web/src/features/purchases/DebitNotes.jsx:253:                <label className="form-label">Reason</label>
apps/web/src/features/purchases/DebitNotes.jsx:259:                <label className="form-label">Refund</label>
apps/web/src/features/purchases/DebitNotes.jsx:277:              <label className="form-label">Note</label>
apps/web/src/features/purchases/BillOCR.jsx:477:          <button className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
apps/web/src/features/purchases/BillOCR.jsx:576:                            placeholder="Product / description"
apps/web/src/features/purchases/BillOCR.jsx:579:                            onClick={() => removeItem(idx)} title="Remove row" aria-label="Remove row"
apps/web/src/features/purchases/BillOCR.jsx:592:                            <label style={{ fontSize: '0.62rem', color: 'var(--text-muted)', display: 'block' }}>HSN/SAC</label>
apps/web/src/features/purchases/BillOCR.jsx:595:                              placeholder="e.g. 4802"
apps/web/src/features/purchases/BillOCR.jsx:599:                            <label style={{ fontSize: '0.62rem', color: 'var(--text-muted)', display: 'block' }}>Qty</label>
apps/web/src/features/purchases/BillOCR.jsx:605:                            <label style={{ fontSize: '0.62rem', color: 'var(--text-muted)', display: 'block' }}>Rate ₹</label>
apps/web/src/features/purchases/BillOCR.jsx:611:                            <label style={{ fontSize: '0.62rem', color: 'var(--text-muted)', display: 'block' }}>GST%</label>
apps/web/src/features/purchases/BillOCR.jsx:617:                            <label style={{ fontSize: '0.62rem', color: 'var(--text-muted)', display: 'block' }}>Amount ₹</label>
apps/web/src/features/purchases/BillOCR.jsx:647:      <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>{label}</label>
apps/web/src/features/purchases/SupplierStatement.jsx:32:      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 820 }} role="dialog" aria-label="Supplier statement">
apps/web/src/features/purchases/SupplierStatement.jsx:35:          <select className="form-input" value={supplier} onChange={(e) => setSupplier(e.target.value)} aria-label="Supplier" style={{ flex: 1 }}>
apps/web/src/features/purchases/SupplierStatement.jsx:46:                <thead><tr><th>Date</th><th>Entry</th><th>Reference</th><th style={{ textAlign: 'right' }}>Amount</th><th style={{ textAlign: 'right' }}>Balance payable</th></tr></thead>
apps/web/src/features/purchases/PurchaseOrders.jsx:149:          <HelpButton title="Purchase orders — how to use">
apps/web/src/features/purchases/PurchaseOrders.jsx:163:          <input className="search-input" placeholder="Search PO no or supplier" value={search} onChange={(e) => setSearch(e.target.value)} />
apps/web/src/features/purchases/PurchaseOrders.jsx:165:        <select className="filter-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Status">
apps/web/src/features/purchases/PurchaseOrders.jsx:173:          <EmptyState title={orders.length ? 'No orders match' : 'No purchase orders yet'} hint="Order goods from a supplier, then receive them on a purchase bill." action={<button className="btn btn-primary" onClick={startNew}><Plus size={16} /> Add Purchase Order</button>} />
apps/web/src/features/purchases/PurchaseOrders.jsx:177:              <thead><tr><th>PO No</th><th>Date</th><th>Supplier</th><th>Expected</th><th>Status</th><th style={{ textAlign: 'right' }}>Total</th><th style={{ textAlign: 'right' }}>Advance</th><th style={{ textAlign: 'right' }}>Pending value</th><th /></tr></thead>
apps/web/src/features/purchases/PurchaseOrders.jsx:192:                          <button className="icon-btn" title="Receive goods on a purchase bill" aria-label={`Receive goods for ${o.number}`} onClick={() => receive(o)}><PackageCheck size={15} /></button>
apps/web/src/features/purchases/PurchaseOrders.jsx:193:                          <button className="icon-btn" title="Cancel order" aria-label={`Cancel ${o.number}`} onClick={() => cancel(o)}><Ban size={15} /></button>
apps/web/src/features/purchases/PurchaseOrders.jsx:196:                      <button className="icon-btn" title="Download PDF" aria-label={`PDF of ${o.number}`} onClick={() => purchaseDocPdf({ ...o, status }, { title: 'PURCHASE ORDER' })}><FileDown size={15} /></button>
apps/web/src/features/purchases/PurchaseOrders.jsx:197:                      <button className="icon-btn icon-btn-red" title="Delete" aria-label={`Delete ${o.number}`} onClick={() => remove(o, status)}><Trash2 size={15} /></button>
apps/web/src/features/purchases/PurchaseOrders.jsx:209:          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 920 }} role="dialog" aria-label="Purchase order">
apps/web/src/features/purchases/PurchaseOrders.jsx:213:                <label className="form-label">Supplier *</label>
apps/web/src/features/purchases/PurchaseOrders.jsx:218:                <label className="form-label">PO No *</label>
apps/web/src/features/purchases/PurchaseOrders.jsx:222:                <label className="form-label">Order date</label>
apps/web/src/features/purchases/PurchaseOrders.jsx:226:                <label className="form-label">Expected delivery</label>
apps/web/src/features/purchases/PurchaseOrders.jsx:233:                <label className="form-label">Advance paid</label>
apps/web/src/features/purchases/PurchaseOrders.jsx:236:                  <select className="form-input" value={form.advanceMode} onChange={(e) => set({ advanceMode: e.target.value })} aria-label="Advance mode">
apps/web/src/features/purchases/PurchaseOrders.jsx:242:                <label className="form-label">Notes</label>
apps/web/src/features/purchases/PurchaseBills.jsx:832:          <HelpButton title="Purchase Bills — how to use" doc="purchases">
apps/web/src/features/purchases/PurchaseBills.jsx:844:            <button className="btn btn-secondary" onClick={() => setShowOCR(true)} title="Extract fields from a bill photo/scan">
apps/web/src/features/purchases/PurchaseBills.jsx:870:                <button className="icon-btn" onClick={() => setViewPurchase(null)} title="Close"><X size={18} /></button>
apps/web/src/features/purchases/PurchaseBills.jsx:885:                  <thead>
apps/web/src/features/purchases/PurchaseBills.jsx:887:                      <th>#</th>
apps/web/src/features/purchases/PurchaseBills.jsx:888:                      <th>Description</th>
apps/web/src/features/purchases/PurchaseBills.jsx:889:                      <th>HSN</th>
apps/web/src/features/purchases/PurchaseBills.jsx:890:                      <th style={{ textAlign: 'right' }}>Qty</th>
apps/web/src/features/purchases/PurchaseBills.jsx:891:                      <th style={{ textAlign: 'right' }}>Rate</th>
apps/web/src/features/purchases/PurchaseBills.jsx:892:                      <th style={{ textAlign: 'right' }}>GST%</th>
apps/web/src/features/purchases/PurchaseBills.jsx:893:                      <th style={{ textAlign: 'right' }}>Amount</th>
apps/web/src/features/purchases/PurchaseBills.jsx:977:            <input type="text" placeholder="Search supplier, invoice..." value={search}
apps/web/src/features/purchases/PurchaseBills.jsx:986:            <button className="icon-btn icon-btn-red" onClick={() => setSearch('')} title="Clear search" aria-label="Clear search"><X size={15} /></button>
apps/web/src/features/purchases/PurchaseBills.jsx:1000:                <label className="form-label">Date *</label>
apps/web/src/features/purchases/PurchaseBills.jsx:1004:                <label className="form-label">Payment Status</label>
apps/web/src/features/purchases/PurchaseBills.jsx:1010:                <label className="form-label">Supplier Name *</label>
apps/web/src/features/purchases/PurchaseBills.jsx:1019:                  placeholder={supplierHistory.length ? 'Type or pick a previous supplier' : 'Vendor / Supplier name'} />
apps/web/src/features/purchases/PurchaseBills.jsx:1033:                <label className="form-label">Supplier GSTIN</label>
apps/web/src/features/purchases/PurchaseBills.jsx:1035:                  onChange={e => updateSupplierGstin(e.target.value)} placeholder="15-digit GSTIN" maxLength={15} />
apps/web/src/features/purchases/PurchaseBills.jsx:1039:                <label className="form-label">Supplier Address (optional)</label>
apps/web/src/features/purchases/PurchaseBills.jsx:1042:                  placeholder="Street, City, State — printed on the Purchase Bill PDF" />
apps/web/src/features/purchases/PurchaseBills.jsx:1045:                <label className="form-label">Invoice Number *</label>
apps/web/src/features/purchases/PurchaseBills.jsx:1047:                  onChange={e => updateField('invoiceNumber', e.target.value)} placeholder="Supplier invoice no." />
apps/web/src/features/purchases/PurchaseBills.jsx:1050:                <label className="form-label">Note (optional)</label>
apps/web/src/features/purchases/PurchaseBills.jsx:1052:                  onChange={e => updateField('note', e.target.value)} placeholder="Any note..." />
apps/web/src/features/purchases/PurchaseBills.jsx:1058:                <label className="form-label">Due date</label>
apps/web/src/features/purchases/PurchaseBills.jsx:1063:                <label className="form-label">Place of supply</label>
apps/web/src/features/purchases/PurchaseBills.jsx:1070:                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
apps/web/src/features/purchases/PurchaseBills.jsx:1083:                <label className="form-label" htmlFor="pur-import">Import</label>
apps/web/src/features/purchases/PurchaseBills.jsx:1094:                  <div className="form-group"><label className="form-label" htmlFor="pur-boe">Bill of entry number</label><input id="pur-boe" className="form-input" value={form.boeNumber || ''} onChange={e => updateField('boeNumber', e.target.value)} /></div>
apps/web/src/features/purchases/PurchaseBills.jsx:1095:                  <div className="form-group"><label className="form-label" htmlFor="pur-boe-date">Bill of entry date</label><input id="pur-boe-date" type="date" className="form-input" value={form.boeDate || ''} onChange={e => updateField('boeDate', e.target.value)} /></div>
apps/web/src/features/purchases/PurchaseBills.jsx:1096:                  <div className="form-group"><label className="form-label" htmlFor="pur-port">Port code</label><input id="pur-port" className="form-input" maxLength={6} value={form.portCode || ''} onChange={e => updateField('portCode', e.target.value)} placeholder="INMAA1" /></div>
apps/web/src/features/purchases/PurchaseBills.jsx:1101:                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
apps/web/src/features/purchases/PurchaseBills.jsx:1127:                  {idx === 0 && <label className="form-label">Name</label>}
apps/web/src/features/purchases/PurchaseBills.jsx:1135:                    placeholder={itemHistory.length ? 'Type or pick a previous item' : 'Item name'} />
apps/web/src/features/purchases/PurchaseBills.jsx:1138:                  {idx === 0 && <label className="form-label">HSN</label>}
apps/web/src/features/purchases/PurchaseBills.jsx:1140:                    onChange={e => updateItem(idx, 'hsn', e.target.value)} placeholder="HSN" />
apps/web/src/features/purchases/PurchaseBills.jsx:1143:                  {idx === 0 && <label className="form-label">Qty</label>}
apps/web/src/features/purchases/PurchaseBills.jsx:1154:                  {idx === 0 && <label className="form-label">Rate</label>}
apps/web/src/features/purchases/PurchaseBills.jsx:1160:                  {idx === 0 && <label className="form-label">Tax %</label>}
apps/web/src/features/purchases/PurchaseBills.jsx:1194:                  {idx === 0 && <label className="form-label" title="Compensation Cess — for tobacco, aerated, motor vehicles, coal, etc.">Cess %</label>}
apps/web/src/features/purchases/PurchaseBills.jsx:1200:                  {idx === 0 && <label className="form-label" title="How much of this line's GST you can claim as input tax credit">ITC</label>}
apps/web/src/features/purchases/PurchaseBills.jsx:1201:                  <select className="form-input" value={item.itcStatus || 'eligible'} aria-label={`Line ${idx + 1} ITC`}
apps/web/src/features/purchases/PurchaseBills.jsx:1210:                    {idx === 0 && <label className="form-label">Godown</label>}
apps/web/src/features/purchases/PurchaseBills.jsx:1211:                    <select className="form-input" value={item.godownId || ''} aria-label={`Line ${idx + 1} godown`}
apps/web/src/features/purchases/PurchaseBills.jsx:1212:                      title="Which godown these goods arrive into; empty uses the default godown"
apps/web/src/features/purchases/PurchaseBills.jsx:1220:                    <button className="icon-btn icon-btn-red" onClick={() => removeItem(idx)} title="Remove"><Trash2 size={15} /></button>
apps/web/src/features/purchases/PurchaseBills.jsx:1254:              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', marginTop: '0.6rem', color: '#475569', flexWrap: 'wrap' }}>
apps/web/src/features/purchases/PurchaseBills.jsx:1257:                  value={form.tds194QPercent || ''} placeholder="0" onFocus={e => e.target.select()}
apps/web/src/features/purchases/PurchaseBills.jsx:1258:                  onChange={e => updateField('tds194QPercent', e.target.value)} aria-label="TDS 194Q percent" />
apps/web/src/features/purchases/PurchaseBills.jsx:1261:              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', cursor: 'pointer', marginTop: '0.6rem', color: '#475569' }}>
apps/web/src/features/purchases/PurchaseBills.jsx:1294:              <thead><tr><th>Bill</th><th>Supplier</th><th>Bill date</th><th style={{ textAlign: 'right' }}>Unpaid</th><th style={{ textAlign: 'right' }}>ITC</th><th>Days left</th><th /></tr></thead>
apps/web/src/features/purchases/PurchaseBills.jsx:1316:          <TableExport title="Purchase register" filename="Purchases" landscape
apps/web/src/features/purchases/PurchaseBills.jsx:1317:            subtitle={ownerProfile?.businessName || ''}
apps/web/src/features/purchases/PurchaseBills.jsx:1330:              <thead>
apps/web/src/features/purchases/PurchaseBills.jsx:1332:                  <th>Date</th>
apps/web/src/features/purchases/PurchaseBills.jsx:1333:                  <th>Supplier</th>
apps/web/src/features/purchases/PurchaseBills.jsx:1334:                  <th>GSTIN</th>
apps/web/src/features/purchases/PurchaseBills.jsx:1335:                  <th>Invoice No</th>
apps/web/src/features/purchases/PurchaseBills.jsx:1336:                  <th style={{ textAlign: 'right' }}>Taxable</th>
apps/web/src/features/purchases/PurchaseBills.jsx:1337:                  <th style={{ textAlign: 'right' }}>Tax</th>
apps/web/src/features/purchases/PurchaseBills.jsx:1338:                  <th style={{ textAlign: 'right' }}>Total</th>
apps/web/src/features/purchases/PurchaseBills.jsx:1339:                  <th>Status</th>
apps/web/src/features/purchases/PurchaseBills.jsx:1340:                  <th className="col-center">Actions</th>
apps/web/src/features/purchases/PurchaseBills.jsx:1358:                            <span title={late ? 'The supplier was not paid within 180 days: the credit is reversed in GSTR-3B 4(B)(2)' : 'Pay the supplier before the 180 days run out to keep the credit'}
apps/web/src/features/purchases/PurchaseBills.jsx:1386:                          <button className="icon-btn" onClick={() => setViewPurchase(p)} title="View details (no download)"><Eye size={15} /></button>
apps/web/src/features/purchases/PurchaseBills.jsx:1387:                          <button className="icon-btn icon-btn-blue" onClick={() => openEdit(p)} title="Edit"><Edit3 size={15} /></button>
apps/web/src/features/purchases/PurchaseBills.jsx:1388:                          <button className="icon-btn icon-btn-red" onClick={() => handleDelete(p.id)} title="Delete"><Trash2 size={15} /></button>
apps/web/src/features/income-tax/IncomeTax.jsx:227:          <HelpButton title="Income tax — how to use" doc="income-tax">
apps/web/src/features/income-tax/IncomeTax.jsx:279:              title={t.help}>
apps/web/src/features/income-tax/IncomeTax.jsx:517:            <label style={{ fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
apps/web/src/features/income-tax/IncomeTax.jsx:549:              <thead>
apps/web/src/features/income-tax/IncomeTax.jsx:551:                  <th>Installment</th>
apps/web/src/features/income-tax/IncomeTax.jsx:552:                  <th>Due Date</th>
apps/web/src/features/income-tax/IncomeTax.jsx:553:                  <th style={{ textAlign: 'right' }}>% cumulative</th>
apps/web/src/features/income-tax/IncomeTax.jsx:554:                  <th style={{ textAlign: 'right' }}>This installment</th>
apps/web/src/features/income-tax/IncomeTax.jsx:555:                  <th style={{ textAlign: 'right' }}>Paid by due date</th>
apps/web/src/features/income-tax/IncomeTax.jsx:556:                  <th style={{ textAlign: 'right' }}>Shortfall</th>
apps/web/src/features/income-tax/IncomeTax.jsx:585:                    value={p.amount || ''} placeholder="Amount"
apps/web/src/features/income-tax/IncomeTax.jsx:587:                  <button className="icon-btn icon-btn-red" onClick={() => removePayment(i)} title="Remove"><X size={14} /></button>
apps/web/src/features/income-tax/IncomeTax.jsx:645:          <label className="form-label" style={{ marginBottom: 0 }}>Your age on 31 March
apps/web/src/features/income-tax/IncomeTax.jsx:653:          <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
apps/web/src/features/income-tax/IncomeTax.jsx:657:          <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
apps/web/src/features/income-tax/IncomeTax.jsx:701:          <RegimeCard title="Old Regime" result={comparison.old} highlighted={comparison.recommended === 'old'} color="#8b5cf6" />
apps/web/src/features/income-tax/IncomeTax.jsx:702:          <RegimeCard title="New Regime" result={comparison.new} highlighted={comparison.recommended === 'new'} color="#059669" />
apps/web/src/features/income-tax/IncomeTax.jsx:766:      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 2 }}>{label}</label>
apps/web/src/features/income-tax/IncomeTax.jsx:771:        placeholder="0" />
apps/web/src/features/income-tax/IncomeTax.jsx:894:          <thead>
apps/web/src/features/income-tax/IncomeTax.jsx:896:              <th>Date</th>
apps/web/src/features/income-tax/IncomeTax.jsx:897:              <th>Description</th>
apps/web/src/features/income-tax/IncomeTax.jsx:898:              <th style={{ textAlign: 'right' }}>Debit</th>
apps/web/src/features/income-tax/IncomeTax.jsx:899:              <th style={{ textAlign: 'right' }}>Credit</th>
apps/web/src/features/income-tax/IncomeTax.jsx:900:              <th>Category</th>
apps/web/src/features/income-tax/IncomeTax.jsx:907:                <td style={{ maxWidth: '350px', fontSize: '0.78rem' }} title={row.description}>{row.description}</td>
apps/web/src/features/income-tax/BooksItr3Tab.jsx:63:          <thead><tr><th>ITR-3 field</th><th>Where</th><th style={{ textAlign: 'right' }}>Amount</th></tr></thead>
apps/web/src/features/income-tax/BooksItr3Tab.jsx:77:        <label>
apps/web/src/features/income-tax/LoanDeductions.jsx:32:    <div className="glass-panel p-4" style={{ margin: '0.5rem 0 0.75rem', fontSize: '0.82rem' }} aria-label="From your loan accounts">
apps/web/src/features/sales/SalesOverview.jsx:62:      <PageHeader compact title="Sales" meta={`${bills.length} document${bills.length === 1 ? '' : 's'}`}>
apps/web/src/features/sales/SalesOverview.jsx:63:        <HelpButton title="Sales — how the flow works" doc="dashboard">
apps/web/src/features/sales/SalesOverview.jsx:77:      <div className="flow-board" aria-label="Sales flow">
apps/web/src/features/sales/SalesOverview.jsx:91:              <button type="button" className="flow-stage-new" onClick={() => onNew(st.newType)} title={`New ${INVOICE_TYPES[st.newType].label}`}>
apps/web/src/features/sales/SalesOverview.jsx:149:              <thead><tr><th>Document</th><th>Client</th><th>Date</th><th style={{ textAlign: 'right' }}>Amount</th><th /></tr></thead>
apps/web/src/features/sales/SalesOverview.jsx:156:                      <td className="td-client" title={b.clientName}>{b.clientName}</td>
apps/web/src/features/sales/LocationCard.jsx:37:    <section className="ui-card ui-card-pad" aria-label="Location check-ins" style={{ marginBottom: 16 }}>
apps/web/src/features/sales/LocationCard.jsx:47:            <input className="ui-input" style={{ flex: 1 }} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
apps/web/src/features/sales/SalesmenView.jsx:112:        title="Salesman"
apps/web/src/features/sales/SalesmenView.jsx:113:        subtitle="Targets, sales, collections and commission this month"
apps/web/src/features/sales/SalesmenView.jsx:130:        empty={<EmptyState title="No salesmen yet" hint="Add a salesman to credit invoices to them and track their commission." />}
apps/web/src/features/sales/SalesmenView.jsx:190:      title={form.id ? `Edit ${initial.name}` : 'Add Salesman'}
apps/web/src/features/sales/SalesmenView.jsx:205:        <Select value={form.userId || ''} onChange={set('userId')} options={userOptions} placeholder="None" />
apps/web/src/features/sales/DocFlowTracker.jsx:11:    <div className="doc-flow" aria-label="Sales flow">
apps/web/src/features/invoices/list/ActionsMenu.jsx:56:      <button ref={btn} type="button" className="icon-btn" onClick={toggle} title={label}
apps/web/src/features/invoices/list/ActionsMenu.jsx:57:        aria-label={label} aria-haspopup="menu" aria-expanded={!!pos}>
apps/web/src/features/invoices/list/ActionsMenu.jsx:70:              <button key={item.label} type="button" role="menuitem" title={item.title || item.label}
apps/web/src/features/invoices/list/InvoiceTable.jsx:27:              <input type="text" placeholder="Search client or invoice..." value={search}
apps/web/src/features/invoices/list/InvoiceTable.jsx:52:            <input type="date" className="filter-date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} title="From" />
apps/web/src/features/invoices/list/InvoiceTable.jsx:53:            <input type="date" className="filter-date" value={dateTo} onChange={e => setDateTo(e.target.value)} title="To" />
apps/web/src/features/invoices/list/InvoiceTable.jsx:54:            {hasFilters && <button className="icon-btn icon-btn-red" onClick={clearFilters} title="Clear" aria-label="Clear filters"><X size={15} /></button>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:56:              title="Choose which columns to show" aria-label="Column picker"
apps/web/src/features/invoices/list/InvoiceTable.jsx:78:                  <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', cursor: 'pointer' }}>
apps/web/src/features/invoices/list/InvoiceTable.jsx:102:              title="Combine all filtered invoices into one PDF">
apps/web/src/features/invoices/list/InvoiceTable.jsx:109:              title="Only invoices marked Unpaid (not Partial or Overdue)">
apps/web/src/features/invoices/list/InvoiceTable.jsx:146:                style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }} title="Combine selected invoices into one multi-page PDF — CAs love this for filing archives"><Download size={13} /> Bulk PDF</button>
apps/web/src/features/invoices/list/InvoiceTable.jsx:156:                  title="Stop the bulk export after the current invoice — partial results still get saved."><X size={13} /> Cancel</button>
apps/web/src/features/invoices/list/InvoiceTable.jsx:162:              <button type="button" className="icon-btn" onClick={clearSelection} title="Clear selection" style={{ marginLeft: 'auto' }}>
apps/web/src/features/invoices/list/InvoiceTable.jsx:177:                <thead>
apps/web/src/features/invoices/list/InvoiceTable.jsx:179:                    <th style={{ width: '32px', padding: '0.5rem 0.25rem 0.5rem 0.75rem' }}>
apps/web/src/features/invoices/list/InvoiceTable.jsx:183:                        title="Select all visible"
apps/web/src/features/invoices/list/InvoiceTable.jsx:186:                    {visibleColumns.date && <th>Date</th>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:187:                    {visibleColumns.invoice && <th>Invoice No.</th>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:188:                    {visibleColumns.type && <th className="col-center">Type</th>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:189:                    {visibleColumns.client && <th>Client</th>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:190:                    {visibleColumns.amount && <th>Amount</th>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:191:                    {visibleColumns.currency && <th>Currency</th>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:192:                    {visibleColumns.dueDate && <th>Due Date</th>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:193:                    {visibleColumns.printed && <th>Printed</th>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:194:                    <th className="col-center">Paid</th>
apps/web/src/features/invoices/list/InvoiceTable.jsx:195:                    {visibleColumns.status && <th className="col-center">Status</th>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:196:                    {visibleColumns.actions && <th className="col-center">Actions</th>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:225:                          {einvoiceLocked(bill) && <span className="invoice-badge" title="E-invoice IRN generated" style={{ marginLeft: 4, background: '#ecfdf5', color: '#047857' }}>IRN</span>}
apps/web/src/features/invoices/list/InvoiceTable.jsx:228:                            <span className="flow-ref" title={`Raised from ${INVOICE_TYPES[bill.data.sourceDoc.type]?.label || 'document'} ${bill.data.sourceDoc.number}`}>
apps/web/src/features/invoices/list/InvoiceTable.jsx:234:                        {visibleColumns.client && <td className="font-medium td-client" title={bill.clientName}>
apps/web/src/features/invoices/list/InvoiceTable.jsx:237:                            <span title={bill.data.internalNote} style={{ marginLeft: 4, cursor: 'help', verticalAlign: 'middle' }}>
apps/web/src/features/invoices/list/InvoiceTable.jsx:257:                              <span className="type-badge" title={bill.convertedTo ? `Converted to ${bill.convertedTo}` : ''}>
apps/web/src/features/invoices/list/InvoiceTable.jsx:279:                              <button className="icon-btn icon-btn-blue" onClick={() => setViewBill(bill)} title="View"
apps/web/src/features/invoices/list/InvoiceTable.jsx:280:                                aria-label={`View ${bill.invoiceNumber}`}><Eye size={15} /></button>
apps/web/src/features/invoices/list/InvoiceTable.jsx:283:                              <button className="icon-btn icon-btn-blue" onClick={() => handleView(bill)} title="Edit"><Edit3 size={15} /></button>
apps/web/src/features/invoices/list/InvoiceTable.jsx:286:                              <button className="icon-btn icon-btn-blue" onClick={() => undoCancel(bill)} title="Undo cancel" aria-label={`Undo cancel of ${bill.invoiceNumber}`}>
apps/web/src/features/invoices/list/InvoiceTable.jsx:294:                                title={tracksPayment && !readOnly ? 'Payment' : 'Payment history'}><IndianRupee size={15} /></button>
apps/web/src/features/invoices/list/InvoiceTable.jsx:298:                              <button className="icon-btn icon-btn-green" onClick={() => onConvert(bill, primaryStep)} title={primaryStep.label}
apps/web/src/features/invoices/list/InvoiceTable.jsx:299:                                aria-label={`${primaryStep.label} from ${bill.invoiceNumber}`}><ArrowRightCircle size={15} /></button>
apps/web/src/features/invoices/list/EinvoiceDialog.jsx:85:    <Modal open title={`E-invoice ${bill.invoiceNumber}`} onClose={onClose} size="lg">
apps/web/src/features/invoices/list/EinvoiceDialog.jsx:101:            <section aria-label="Generate online">
apps/web/src/features/invoices/list/EinvoiceDialog.jsx:126:                <label key={k} style={{ gridColumn: span }}>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:39:                    title={isIssuedInvoice ? 'The type cannot change once an invoice is saved. Duplicate it to make a different document.' : val.description}
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:66:                  title={opt.desc}
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:82:                  <label className="form-label">Invoice Title</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:85:                    placeholder={typeConfig?.title || 'TAX INVOICE'} />
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:90:                  <label className="form-label">Currency</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:102:                    <label className="form-label">Exchange Rate (optional, snapshot)</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:106:                      placeholder={`1 ${invoiceOptions.currency} = ? INR`} />
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:147:                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:158:                            <label className="form-label">Frequency</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:168:                            <label className="form-label">Every N (interval)</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:174:                            <label className="form-label">Next invoice date</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:179:                            <label className="form-label">End condition</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:189:                              <label className="form-label">Stop generating after this date</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:196:                              <label className="form-label">Stop after this many invoices have been generated</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:200:                                placeholder="e.g. 12 for a 1-year monthly contract" />
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:218:                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:249:                          placeholder="Rate %" />
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:258:                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:278:                          placeholder="Rate %" />
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:293:                      <label className="form-label">Payment account on this invoice</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:325:                  <label className="form-label">PDF Style</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:331:                        title={s.desc}>{s.label}</button>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:336:                  <label className="form-label">Accent Color</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:338:                    <button type="button" title="Auto (match invoice type)"
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:344:                      <button key={p.color} type="button" title={p.label}
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:439:                              <label style={{ fontSize: '0.72rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>Width (mm)</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:446:                              <label style={{ fontSize: '0.72rem', fontWeight: 600, display: 'block', marginBottom: 3 }}>Height (mm)</label>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:468:                                  title={`Set to ${p.label} roll (${p.w}mm printable × auto height)`}>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:486:                            <label style={{ display: 'block', fontSize: '0.78rem', marginBottom: '0.35rem' }}>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:498:                            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem', fontSize: '0.78rem', marginTop: '0.5rem', cursor: 'pointer' }}>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:510:                            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem', fontSize: '0.78rem', marginTop: '0.4rem', cursor: 'pointer' }}>
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:536:                            <label key={key} className="option-toggle">
apps/web/src/features/invoices/editor/InvoiceTypePanel.jsx:548:                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Declaration text</label>
apps/web/src/features/invoices/editor/LineItemsGrid.jsx:19:                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer', userSelect: 'none' }}>
apps/web/src/features/invoices/editor/LineItemsGrid.jsx:29:                <input className="form-input" style={{ maxWidth: 320 }} placeholder="Scan a barcode" aria-label="Scan a barcode" value={scan} autoComplete="off"
apps/web/src/features/invoices/editor/LineItemsGrid.jsx:70:                  title="Adds a 'Delivery charges' line, taxed at the goods' GST rate (composite supply)">
apps/web/src/features/invoices/editor/ChargeRows.jsx:34:            <TextInput value={c.name} onChange={(v) => pickName(i, v)} list="sale-charge-presets" maxLength={80} aria-label={`Charge ${i + 1} name`} />
apps/web/src/features/invoices/editor/ChargeRows.jsx:37:            <MoneyInput value={c.amount} onChange={(v) => set(i, { amount: v })} aria-label={`Charge ${i + 1} amount`} />
apps/web/src/features/invoices/editor/ChargeRows.jsx:41:              <Select value={String(c.gstRate ?? 0)} onChange={(v) => set(i, { gstRate: Number(v) })} options={rateOptions} aria-label={`Charge ${i + 1} GST rate`} />
apps/web/src/features/invoices/editor/ChargeRows.jsx:45:            <TextInput value={c.hsn} onChange={(v) => set(i, { hsn: v.replace(/\D/g, '').slice(0, 8) })} inputMode="numeric" aria-label={`Charge ${i + 1} SAC`} />
apps/web/src/features/invoices/editor/ChargeRows.jsx:47:          <button type="button" className="ui-btn ui-btn-ghost" onClick={() => onChange(charges.filter((_, j) => j !== i))} aria-label={`Remove charge ${i + 1}`}>
apps/web/src/features/invoices/editor/DiscountControls.jsx:29:              <label style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Discount on total (whole bill)</label>
apps/web/src/features/invoices/editor/DiscountControls.jsx:34:                style={{ width: 100 }} placeholder="0" />
apps/web/src/features/invoices/editor/DiscountControls.jsx:48:                <label htmlFor="offer-code" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Offer code</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:20:                <label className="form-label">{copy.number}</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:25:                <label className="form-label">{copy.date}</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:31:                  <label className="form-label">Billing name</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:33:                    placeholder="Name to print on the bill, if different from the party"
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:39:                  <label className="form-label">{copy.due}</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:48:                    <label className="form-label">Place of Supply</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:57:                        onChange={(e) => setDetails({ ...details, placeOfSupply: e.target.value })} placeholder="State / Region" />
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:64:                  <label className="form-label">Original Invoice Reference</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:66:                    onChange={(e) => setDetails({ ...details, originalInvoiceRef: e.target.value })} placeholder="e.g. INV/2025-26/0001" />
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:75:                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', userSelect: 'none', fontSize: '0.88rem' }}>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:84:                      <label className="form-label" style={{ fontSize: '0.78rem' }}>Shipping Address</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:87:                        placeholder="Delivery address / warehouse / consignee location" />
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:90:                      <label className="form-label" style={{ fontSize: '0.78rem' }}>Shipping City</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:95:                      <label className="form-label" style={{ fontSize: '0.78rem' }}>Shipping PIN</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:98:                        placeholder="6-digit PIN" maxLength={6} />
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:101:                      <label className="form-label" style={{ fontSize: '0.78rem' }}>Shipping State</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:113:                            placeholder="Delivery state / region" />
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:137:                          <label className="form-label" style={{ fontSize: '0.78rem' }}>{f.label}</label>
apps/web/src/features/invoices/editor/InvoiceDetailsPanel.jsx:139:                            placeholder={f.placeholder || ''}
apps/web/src/features/invoices/editor/PaymentBlock.jsx:34:          <div className="sale-type-toggle" role="radiogroup" aria-label={out ? 'Purchase type' : 'Sale type'}>
apps/web/src/features/invoices/editor/PaymentBlock.jsx:36:              <label key={t} className={`sale-type-opt${saleType === t ? ' active' : ''}`}>
apps/web/src/features/invoices/editor/PaymentBlock.jsx:55:            <Select value={r.mode} onChange={(v) => set(i, { mode: v })} options={PAYMENT_MODE_OPTIONS} aria-label={`Payment ${i + 1} mode`} />
apps/web/src/features/invoices/editor/PaymentBlock.jsx:58:            <MoneyInput value={r.amount} onChange={(v) => set(i, { amount: v })} aria-label={`Payment ${i + 1} amount`} />
apps/web/src/features/invoices/editor/PaymentBlock.jsx:62:              placeholder={r.mode === 'cheque' ? 'Cheque no.' : r.mode === 'upi' ? 'UPI ref' : ''} aria-label={`Payment ${i + 1} reference`} />
apps/web/src/features/invoices/editor/PaymentBlock.jsx:67:                <input type="date" className="ui-input" value={r.chequeDate || ''} onChange={(e) => set(i, { chequeDate: e.target.value })} aria-label={`Payment ${i + 1} cheque date`} />
apps/web/src/features/invoices/editor/PaymentBlock.jsx:74:          <button type="button" className="ui-btn ui-btn-ghost" onClick={() => onRowsChange(rows.filter((_, j) => j !== i))} aria-label={`Remove payment ${i + 1}`}>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:451:        <button type="button" className="canvas-back" onClick={handleBack} title="Back" aria-label="Back"><ArrowLeft size={18} /></button>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:471:        <HelpButton title="Invoice Generator — how to use" doc="invoices">
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:498:          <article className="canvas-sheet" aria-label={`${typeConfig?.label || 'Invoice'} sheet`}>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:687:        role={previewCollapsed ? undefined : 'dialog'} aria-label="Document preview"
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:694:            <button type="button" title="Zoom out" onClick={() => setPreviewZoom(z => Math.max(50, z - 10))}>−</button>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:696:            <button type="button" title="Zoom in" onClick={() => setPreviewZoom(z => Math.min(200, z + 10))}>+</button>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:698:          <button type="button" className="canvas-fit" title="Fit preview to the drawer width" onClick={handleFitToWidth}>Fit</button>
apps/web/src/features/invoices/editor/InvoiceEditorPage.jsx:699:          <button type="button" className="canvas-drawer-close" title="Close preview (Esc)" aria-label="Close preview" onClick={() => setPreviewCollapsed(true)}>
apps/web/src/features/invoices/editor/ExtraSectionsPanel.jsx:28:                      placeholder="Section title (e.g. Scope of Work, Delivery Timeline)" style={{ flex: 1 }} />
apps/web/src/features/invoices/editor/ExtraSectionsPanel.jsx:31:                    }} title="Move up" disabled={idx === 0}><ChevronUp size={14} /></button>
apps/web/src/features/invoices/editor/ExtraSectionsPanel.jsx:34:                    }} title="Move down" disabled={idx === extraSections.length - 1}><ChevronDown size={14} /></button>
apps/web/src/features/invoices/editor/ExtraSectionsPanel.jsx:35:                    <button className="icon-btn icon-btn-red" onClick={() => setExtraSections(prev => prev.filter(s => s.id !== section.id))} title="Remove"><Trash2 size={14} /></button>
apps/web/src/features/invoices/editor/ExtraSectionsPanel.jsx:41:                      placeholder="Type or paste formatted content here (supports bold, lists, tables from Word/Docs)..." />
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:95:      <thead>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:97:          <th style={th} rowSpan={2}>HSN/SAC</th>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:98:          <th style={th} rowSpan={2}>Taxable Value</th>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:99:          {intra ? (<><th style={th} colSpan={2}>CGST</th><th style={th} colSpan={2}>{sgstName}</th></>)
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:100:            : <th style={th} colSpan={2}>{isIndia ? 'IGST' : taxLabel}</th>}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:101:          <th style={th} rowSpan={2}>Total Tax Amount</th>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:104:          <th style={th}>Rate</th><th style={th}>Amount</th>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:105:          {intra && (<><th style={th}>Rate</th><th style={th}>Amount</th></>)}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:282:        <thead>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:284:            <th style={{ ...th, width: 28 }}>Sl No.</th>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:285:            <th style={th}>Description of {ctx.isServices ? 'Services' : 'Goods'}</th>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:286:            {t.hsn && <th style={th}>HSN/SAC</th>}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:287:            {t.itemQty && <th style={th}>Quantity</th>}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:288:            {t.rate && <th style={th}>Rate</th>}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:289:            {t.rate && <th style={th}>per</th>}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:290:            {ctx.hasAnyDiscount && <th style={th}>Disc.</th>}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:291:            <th style={th}>Amount</th>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:365:          <RichBlock title="Terms & Conditions" html={ctx.termsHtml} className={ctx.termsClassMod} />
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:366:          <RichBlock title="Notes" html={ctx.notesHtml} className={ctx.termsClassMod} />
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:452:          <thead>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:454:              <th style={{ ...th, borderLeft: 'none', width: 30 }}>SI</th>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:455:              <th style={th}>Description</th>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:456:              {t.hsn && <th style={th}>{ctx.isServices ? 'SAC' : 'HSN/SAC'}</th>}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:457:              {t.itemQty && <th style={th}>UNIT</th>}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:458:              {t.itemQty && <th style={th}>QTY</th>}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:459:              {t.rate && <th style={th}>Rate</th>}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:460:              {ctx.hasAnyDiscount && <th style={th}>Disc.</th>}
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:461:              <th style={{ ...th, borderRight: 'none' }}>Amount</th>
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:523:            <RichBlock title="Terms & Conditions:" html={ctx.termsHtml} className={ctx.termsClassMod} />
apps/web/src/features/invoices/editor/InvoiceGridLayout.jsx:524:            <RichBlock title="Notes:" html={ctx.notesHtml} className={ctx.termsClassMod} />
apps/web/src/features/invoices/editor/TermsPanel.jsx:37:                      title={mode.hint}
apps/web/src/features/invoices/editor/TermsPanel.jsx:56:                <label className="form-label">Insert preset (by business type)</label>
apps/web/src/features/invoices/editor/TermsPanel.jsx:91:                  <label className="form-label">Load saved template</label>
apps/web/src/features/invoices/editor/TermsPanel.jsx:100:              <label className="form-label">Terms (appears on invoice — supports rich formatting)</label>
apps/web/src/features/invoices/editor/TermsPanel.jsx:103:                placeholder="Enter or paste your terms & conditions..." />
apps/web/src/features/invoices/editor/TermsPanel.jsx:106:              <label className="form-label">Notes / Remarks (optional)</label>
apps/web/src/features/invoices/editor/TermsPanel.jsx:109:                placeholder="Project details, special instructions, additional notes..." />
apps/web/src/features/invoices/editor/TermsPanel.jsx:112:              <label className="form-label" style={{ color: '#92400e', fontSize: '0.78rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
apps/web/src/features/invoices/editor/TermsPanel.jsx:119:                placeholder="e.g. Client asked for 15-day credit, follow up on 20th, referred by Ravi..." />
apps/web/src/features/invoices/editor/SaleExtraPanels.jsx:39:          <label className="ui-check">
apps/web/src/features/invoices/editor/SaleExtraPanels.jsx:58:        <thead><tr><th>Item</th><th style={{ textAlign: 'right' }}>Ordered</th><th style={{ textAlign: 'right' }}>Invoiced</th><th style={{ textAlign: 'right' }}>Pending</th></tr></thead>
apps/web/src/features/invoices/editor/PartyPicker.jsx:36:                      value={creditToApply || ''} placeholder="0"
apps/web/src/features/invoices/editor/PartyPicker.jsx:63:                <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
apps/web/src/features/invoices/editor/PartyPicker.jsx:73:                <label className="form-label">Client Name</label>
apps/web/src/features/invoices/editor/PartyPicker.jsx:107:                    placeholder="Type client name to search or add new" autoComplete="off" />
apps/web/src/features/invoices/editor/PartyPicker.jsx:109:                    <button type="button" className="btn-client-edit" onClick={() => openEditClientModal(savedClients.find(c => c.id === selectedClientId))} title="Edit saved client">
apps/web/src/features/invoices/editor/PartyPicker.jsx:128:                        <button type="button" className="client-suggestion-edit" onClick={() => { openEditClientModal(cli); setShowClientSuggestions(false); }} title="Edit client">
apps/web/src/features/invoices/editor/PartyPicker.jsx:145:                <label className="form-label">Billing Address</label>
apps/web/src/features/invoices/editor/PartyPicker.jsx:147:                  onChange={(e) => setClient({ ...client, address: e.target.value })} placeholder="Street address, locality" />
apps/web/src/features/invoices/editor/PartyPicker.jsx:150:                <label className="form-label">Country</label>
apps/web/src/features/invoices/editor/PartyPicker.jsx:165:                <label className="form-label">City</label>
apps/web/src/features/invoices/editor/PartyPicker.jsx:167:                  onChange={(e) => setClient({ ...client, city: e.target.value })} placeholder="e.g. Mumbai" />
apps/web/src/features/invoices/editor/PartyPicker.jsx:170:                {(() => { const cc = getCountryConfig(client.country || profile?.country); return <label className="form-label">{cc.postalLabel}</label>; })()}
apps/web/src/features/invoices/editor/PartyPicker.jsx:172:                  onChange={(e) => setClient({ ...client, pin: e.target.value })} placeholder="Postal / PIN code" />
apps/web/src/features/invoices/editor/PartyPicker.jsx:179:                    <label className="form-label">{cc.stateLabel}</label>
apps/web/src/features/invoices/editor/PartyPicker.jsx:187:                        onChange={(e) => setClient({ ...client, state: e.target.value })} placeholder={cc.stateLabel} />
apps/web/src/features/invoices/editor/PartyPicker.jsx:196:                    <label className="form-label">{cc.taxIdLabel}</label>
apps/web/src/features/invoices/editor/PartyPicker.jsx:200:                      onBlur={handleClientGstinBlur} placeholder="Optional" maxLength={20} />
apps/web/src/features/invoices/editor/SalesmanPicker.jsx:25:        placeholder="None"
apps/web/src/features/invoices/editor/InvoiceRail.jsx:58:      title={isDraft ? 'Click to focus the first missing field' : label}>
apps/web/src/features/invoices/editor/InvoiceRail.jsx:77:    <aside className="canvas-rail" aria-label="Total and actions">
apps/web/src/features/invoices/editor/InvoiceRail.jsx:103:          title="Save without downloading (Ctrl+S)">
apps/web/src/features/invoices/editor/InvoiceRail.jsx:109:              title="Save, then start a blank one of the same type">
apps/web/src/features/invoices/editor/InvoiceRail.jsx:113:          <button type="button" className="rail-btn" onClick={generatePDF} disabled={saving} title="Save + download the PDF">
apps/web/src/features/invoices/editor/InvoiceRail.jsx:119:            title={thermal ? 'Send directly to your thermal printer' : 'Open the print dialog (no PDF download)'}>
apps/web/src/features/invoices/editor/InvoiceRail.jsx:122:          <button type="button" className="rail-icon rail-icon-wa" onClick={shareWhatsApp} disabled={saving} title="Share on WhatsApp">
apps/web/src/features/invoices/editor/InvoiceRail.jsx:126:            <button type="button" className="rail-icon" onClick={exportEWayBill} disabled={saving} title="Download E-Way Bill JSON for NIC portal upload">
apps/web/src/features/invoices/editor/InvoiceRail.jsx:133:      <ol className="rail-outline" aria-label="Sections">
apps/web/src/features/invoices/editor/InvoiceRail.jsx:146:          title="Open the printed document in a drawer">
apps/web/src/features/invoices/editor/InvoiceRail.jsx:150:          title="Choose columns, sections, paper size and PDF style">
apps/web/src/features/invoices/editor/RichEditor.jsx:45:          <button type="button" onClick={() => applyFormat('bold')}        title="Bold (Ctrl+B)"      style={{ ...btnStyle, fontWeight: 700 }}>B</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:46:          <button type="button" onClick={() => applyFormat('italic')}      title="Italic (Ctrl+I)"    style={{ ...btnStyle, fontStyle: 'italic' }}>I</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:47:          <button type="button" onClick={() => applyFormat('underline')}   title="Underline (Ctrl+U)" style={{ ...btnStyle, textDecoration: 'underline' }}>U</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:49:          <button type="button" onClick={() => applyFormat('insertUnorderedList')} title="Bullet list"  style={btnStyle}>•&nbsp;List</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:50:          <button type="button" onClick={() => applyFormat('insertOrderedList')}   title="Numbered list" style={btnStyle}>1.&nbsp;List</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:52:          <button type="button" onClick={() => applyFormat('formatBlock', '<h4>')}  title="Heading"   style={{ ...btnStyle, fontWeight: 700, fontSize: '0.85rem' }}>H</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:53:          <button type="button" onClick={() => applyFormat('formatBlock', '<p>')}   title="Paragraph" style={btnStyle}>¶</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:62:          }} title="Insert link" style={btnStyle}>🔗</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:64:          <button type="button" onClick={() => applyFormat('removeFormat')} title="Clear formatting" style={btnStyle}>✕</button>
apps/web/src/features/invoices/editor/RichEditor.jsx:71:        data-placeholder={placeholder} />
apps/web/src/features/invoices/editor/LineItemRow.jsx:49:        placeholder="Item"
apps/web/src/features/invoices/editor/LineItemRow.jsx:107:        <label className="form-label">Item</label>
apps/web/src/features/invoices/editor/LineItemRow.jsx:125:          <label className="form-label">HSN/SAC</label>
apps/web/src/features/invoices/editor/LineItemRow.jsx:145:                title={`${s.label} — suggested ${s.rate}% GST`}>
apps/web/src/features/invoices/editor/LineItemRow.jsx:153:        <label className="form-label">Qty</label>
apps/web/src/features/invoices/editor/LineItemRow.jsx:159:        <label className="form-label">Unit</label>
apps/web/src/features/invoices/editor/LineItemRow.jsx:189:        <label className="form-label">Rate</label>
apps/web/src/features/invoices/editor/LineItemRow.jsx:196:          <label className="form-label">Discount</label>
apps/web/src/features/invoices/editor/LineItemRow.jsx:213:              title="Discount mode: fixed amount or percent of line">
apps/web/src/features/invoices/editor/LineItemRow.jsx:225:                title="What the ₹ discount applies to. Net = qty×rate (default). Unit = ₹X off each unit. WithTax = ₹X off tax-inclusive total.">
apps/web/src/features/invoices/editor/LineItemRow.jsx:236:          <label className="form-label">{taxLabel} %</label>
apps/web/src/features/invoices/editor/LineItemRow.jsx:281:          <label className="form-label" title="GST Compensation Cess (tobacco / auto / coal etc.)">Cess %</label>
apps/web/src/features/invoices/editor/LineItemRow.jsx:289:          <label className="form-label">MRP</label>
apps/web/src/features/invoices/editor/LineItemRow.jsx:293:            title={Number(item.mrp) > 0 && Number(item.rate) > Number(item.mrp) ? 'The rate is above the MRP' : 'Maximum retail price'} />
apps/web/src/features/invoices/editor/LineItemRow.jsx:300:          <label className="form-label">Godown</label>
apps/web/src/features/invoices/editor/LineItemRow.jsx:301:          <select className="form-input" value={item.godownId || ''} aria-label="Godown"
apps/web/src/features/invoices/editor/LineItemRow.jsx:302:            title="Which godown this line sells from; empty uses the default godown"
apps/web/src/features/invoices/editor/LineItemRow.jsx:311:          disabled={isOnlyRow} title={isOnlyRow ? 'An invoice needs at least one line' : 'Remove'}><Trash2 size={16} /></button>
apps/web/src/features/invoices/editor/LineItemRow.jsx:321:            <span title="What you paid; not printed">Bought at {formatCurrency(product.purchasePrice, currency || 'INR')}</span>
apps/web/src/features/invoices/editor/LineItemRow.jsx:324:            <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>Batch
apps/web/src/features/invoices/editor/LineItemRow.jsx:346:          <textarea className="form-input" rows={1} aria-label="Serial numbers" style={{ fontSize: '0.82rem' }}
apps/web/src/features/invoices/editor/LineItemRow.jsx:347:            placeholder={`Serial numbers (${Number(item.quantity) || 0} needed). In stock: ${serialStock.slice(0, 4).join(', ')}${serialStock.length > 4 ? '…' : ''}`}
apps/web/src/features/invoices/editor/LineItemRow.jsx:357:            placeholder="Description (optional, shown under this line in the PDF)"
apps/web/src/features/invoices/editor/LineItemRow.jsx:365:            title="Add a description that will show under this line in the PDF">
apps/web/src/features/auth/PlansScreen.jsx:48:        <div role="radiogroup" aria-label="Billing period" className="plans-interval">
apps/web/src/features/auth/LoginScreen.jsx:13:      <label className="form-label" htmlFor={id}>{label}</label>
apps/web/src/features/auth/LoginScreen.jsx:137:      <aside className="auth-hero" aria-label="About Ledgora">
apps/web/src/features/auth/LoginScreen.jsx:151:          <select className="form-input" style={{ width: 'auto', padding: '0.2rem 1.6rem 0.2rem 0.6rem', fontSize: '0.8rem' }} aria-label="Language" value={lang} onChange={(e) => setLocalLang(e.target.value)}>
apps/web/src/features/auth/LoginScreen.jsx:183:            <label className="auth-consent">
apps/web/src/features/auth/LoginScreen.jsx:196:            <Field f={f} set={set} id="phone" label="Mobile number" type="tel" autoComplete="tel" placeholder="+919876543210" disabled={codeSent} />
apps/web/src/features/auth/BusinessSetup.jsx:15:      <label className="form-label" htmlFor={`bs-${id}`}>{label}</label>
apps/web/src/features/auth/BusinessSetup.jsx:90:        <ol className="setup-steps" aria-label="Setup steps">
apps/web/src/features/auth/BusinessSetup.jsx:111:              <Field f={f} set={set} errors={errors} id="gstin" label={`GSTIN${f.regType === 'unregistered' ? ' (optional)' : ' *'}`} value={f.gstin} onChange={onGstin} maxLength={15} placeholder="33AAAAA0000A1Z5"
apps/web/src/features/auth/BusinessSetup.jsx:129:              <Field f={f} set={set} errors={errors} id="bizCategory" label="What you sell (optional)" placeholder="e.g. Mobile phones" maxLength={60} />
apps/web/src/features/auth/BusinessSetup.jsx:157:              <Field f={f} set={set} errors={errors} id="upiId" label="UPI id" placeholder="name@bank" />
apps/web/src/features/auth/BusinessSetup.jsx:174:                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
apps/web/src/features/godowns/GodownsPage.jsx:59:        title="Godowns"
apps/web/src/features/godowns/GodownsPage.jsx:60:        subtitle="Where your stock sits: the default godown, the others you add, and the stock moving between them"
apps/web/src/features/godowns/GodownsPage.jsx:62:          <HelpButton title="Godowns — how to use" doc="godowns">
apps/web/src/features/godowns/GodownsPage.jsx:169:          <EmptyState title="No godowns yet" hint="Add your first godown — the first one becomes the default." />
apps/web/src/features/godowns/GodownsPage.jsx:173:              <thead><tr><th>Name</th><th>Code</th><th>Address</th><th>Actions</th></tr></thead>
apps/web/src/features/godowns/GodownsPage.jsx:186:                          <button className="icon-btn icon-btn-blue" title="Make the default godown" onClick={() => makeDefault(g)}>
apps/web/src/features/godowns/GodownsPage.jsx:190:                        <button className="icon-btn icon-btn-blue" title="Edit" onClick={() => openEdit(g)}>
apps/web/src/features/godowns/GodownsPage.jsx:193:                        <button className="icon-btn icon-btn-red" title="Delete" onClick={() => remove(g)}>
apps/web/src/features/godowns/GodownsPage.jsx:206:        <Dialog title={dialog.editing ? `Edit ${dialog.editing.name}` : 'Add godown'} onClose={() => setDialog(null)}>
apps/web/src/features/godowns/GodownsPage.jsx:211:                onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Main shop" />
apps/web/src/features/godowns/GodownsPage.jsx:215:                onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="e.g. GD-01" />
apps/web/src/features/godowns/GodownsPage.jsx:218:              <label className="form-label">Address</label>
apps/web/src/features/godowns/GodownsPage.jsx:220:                onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Where this godown physically is" />
apps/web/src/features/godowns/GodownsPage.jsx:223:              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
apps/web/src/features/godowns/GodownsPage.jsx:260:        <select className="filter-select" value={godownId} onChange={(e) => setGodownId(e.target.value)} aria-label="Godown">
apps/web/src/features/godowns/GodownsPage.jsx:273:        <EmptyState title="No stock here" hint={picked?.isDefault ? 'Nothing in stock yet — it fills as invoices and purchases are saved.' : 'This godown is empty — transfer stock into it or name it on a purchase line.'} />
apps/web/src/features/godowns/GodownsPage.jsx:277:            <thead><tr><th>Item</th><th style={{ textAlign: 'right' }}>Quantity</th></tr></thead>
apps/web/src/features/godowns/godownParts.jsx:9:      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: width }} role="dialog" aria-label={title}>
apps/web/src/features/godowns/godownParts.jsx:19:    <label className="form-label" title={title}>{label}</label>
apps/web/src/features/godowns/ManufactureRuns.jsx:36:          <EmptyState title="No manufacture runs yet" hint="Make an item from its bill of materials with New run." />
apps/web/src/features/godowns/ManufactureRuns.jsx:40:              <thead>
apps/web/src/features/godowns/ManufactureRuns.jsx:42:                  <th>Number</th><th>Date</th><th>Product</th>
apps/web/src/features/godowns/ManufactureRuns.jsx:43:                  <th style={{ textAlign: 'right' }}>Quantity</th>
apps/web/src/features/godowns/ManufactureRuns.jsx:44:                  <th style={{ textAlign: 'right' }}>Unit cost</th>
apps/web/src/features/godowns/ManufactureRuns.jsx:45:                  <th style={{ textAlign: 'right' }}>Total</th>
apps/web/src/features/godowns/ManufactureRuns.jsx:46:                  <th>Made in</th>
apps/web/src/features/godowns/Transfers.jsx:37:          <EmptyState title="No transfers yet" hint="Move stock between godowns with New transfer." />
apps/web/src/features/godowns/Transfers.jsx:41:              <thead><tr><th>Number</th><th>Date</th><th>From → To</th><th>Lines</th><th>Note</th><th className="col-center">Actions</th></tr></thead>
apps/web/src/features/godowns/Transfers.jsx:56:                        <button className="icon-btn icon-btn-red" title="Delete — the stock goes back"
apps/web/src/features/godowns/Transfers.jsx:115:    <Dialog title="New stock transfer" onClose={onClose} width={720}>
apps/web/src/features/godowns/Transfers.jsx:172:          <label className="form-label">Item {index === 0 ? '*' : ''}</label>
apps/web/src/features/godowns/Transfers.jsx:179:          <label className="form-label">Qty {index === 0 ? '*' : ''}</label>
apps/web/src/features/godowns/Transfers.jsx:183:          <button type="button" className="icon-btn icon-btn-red" title="Remove line"
apps/web/src/features/godowns/Transfers.jsx:192:            <label className="form-label">Batch *</label>
apps/web/src/features/godowns/Transfers.jsx:193:            <input className="form-input" value={line.batchNo} placeholder="Batch no. to move" onChange={(e) => onChange(index, { batchNo: e.target.value })} />
apps/web/src/features/godowns/Transfers.jsx:197:              <label className="form-label" title="Batches the from-godown holds right now">In stock</label>
apps/web/src/features/godowns/Transfers.jsx:208:            <label className="form-label">Expires on</label>
apps/web/src/features/godowns/AssembleDialog.jsx:68:    <Dialog title="Make from bill of materials" onClose={onClose} width={620}>
apps/web/src/features/godowns/AssembleDialog.jsx:77:          <Field label="Product" title="The item this bill of materials makes">
apps/web/src/features/godowns/AssembleDialog.jsx:81:          <Field label="Product *" title="Every item that tracks stock; pick one that has a bill of materials">
apps/web/src/features/godowns/AssembleDialog.jsx:94:        <Field label="Made in" title="Left empty, the run is produced into the default godown">
apps/web/src/features/godowns/AssembleDialog.jsx:116:                <thead><tr><th>Component</th><th>Per unit</th><th>With scrap</th><th style={{ textAlign: 'right' }}>Cost</th></tr></thead>
apps/web/src/features/expenses/ExpenseTracker.jsx:320:          <HelpButton title="Expenses — how to use" doc="expenses">
apps/web/src/features/expenses/ExpenseTracker.jsx:365:              <thead><tr><th>Category</th><th>P&amp;L</th><th style={{ textAlign: 'right' }}>Booked here</th><th style={{ textAlign: 'right' }}>With sub-categories</th></tr></thead>
apps/web/src/features/expenses/ExpenseTracker.jsx:390:            <input type="text" placeholder="Search expenses..." value={search}
apps/web/src/features/expenses/ExpenseTracker.jsx:404:            <button className="icon-btn icon-btn-red" onClick={() => { setSearch(''); setCategoryFilter('all'); setFyFilter(defaultFy); }} title="Clear filters" aria-label="Clear filters"><X size={15} /></button>
apps/web/src/features/expenses/ExpenseTracker.jsx:416:                <label className="form-label">Date *</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:420:                <label className="form-label">Category</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:428:                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
apps/web/src/features/expenses/ExpenseTracker.jsx:451:                <label className="form-label">Description *</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:453:                  onChange={e => updateField('description', e.target.value)} placeholder="e.g. AWS Hosting - March" />
apps/web/src/features/expenses/ExpenseTracker.jsx:458:                    <label className="form-label">Amount (incl. GST) *</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:461:                      placeholder="0.00" min="0" />
apps/web/src/features/expenses/ExpenseTracker.jsx:464:                    <label className="form-label">{income ? 'GST % charged' : 'GST % (for ITC)'}</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:466:                      onChange={e => updateAmountOrGST('gstPercent', e.target.value)} placeholder="18" min="0" max="100" />
apps/web/src/features/expenses/ExpenseTracker.jsx:472:                <label className="form-label">{income ? 'Received now' : 'Paid now'}</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:474:                  onChange={e => updateField('paidAmount', e.target.value)} placeholder="All of it" />
apps/web/src/features/expenses/ExpenseTracker.jsx:478:                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
apps/web/src/features/expenses/ExpenseTracker.jsx:494:                <label className="form-label">{income ? 'Received from' : 'Vendor Name'}</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:496:                  onChange={e => updateField('vendorName', e.target.value)} placeholder="Optional" />
apps/web/src/features/expenses/ExpenseTracker.jsx:499:                <label className="form-label">{income ? 'Payer GSTIN' : 'Vendor GSTIN'}</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:501:                  onChange={e => updateField('vendorGstin', e.target.value)} placeholder="For ITC claim" maxLength={15} />
apps/web/src/features/expenses/ExpenseTracker.jsx:504:                <label className="form-label">Invoice / Bill No</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:506:                  onChange={e => updateField('invoiceNo', e.target.value)} placeholder="Optional" />
apps/web/src/features/expenses/ExpenseTracker.jsx:509:                <label className="form-label">Payment Mode</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:515:                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
apps/web/src/features/expenses/ExpenseTracker.jsx:530:                    <label className="form-label">SAC</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:532:                      onChange={e => updateField('sac', e.target.value.replace(/\D/g, ''))} placeholder="e.g. 9971" />
apps/web/src/features/expenses/ExpenseTracker.jsx:535:                    <label className="form-label">Place of supply</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:546:                <label className="form-label">Note (optional)</label>
apps/web/src/features/expenses/ExpenseTracker.jsx:548:                  onChange={e => updateField('note', e.target.value)} placeholder="Any additional note..." />
apps/web/src/features/expenses/ExpenseTracker.jsx:563:          <TableExport title="Expense statement" filename={`Expenses-${statementPeriod}`} landscape
apps/web/src/features/expenses/ExpenseTracker.jsx:564:            subtitle={[ownerProfile?.businessName, statementPeriod].filter(Boolean).join(', ')}
apps/web/src/features/expenses/ExpenseTracker.jsx:577:              <thead>
apps/web/src/features/expenses/ExpenseTracker.jsx:579:                  <th>Date</th>
apps/web/src/features/expenses/ExpenseTracker.jsx:580:                  <th>Description</th>
apps/web/src/features/expenses/ExpenseTracker.jsx:581:                  <th>Category</th>
apps/web/src/features/expenses/ExpenseTracker.jsx:582:                  <th>Vendor</th>
apps/web/src/features/expenses/ExpenseTracker.jsx:583:                  <th style={{ textAlign: 'right' }}>Amount</th>
apps/web/src/features/expenses/ExpenseTracker.jsx:584:                  <th style={{ textAlign: 'right' }}>GST</th>
apps/web/src/features/expenses/ExpenseTracker.jsx:585:                  <th>Mode</th>
apps/web/src/features/expenses/ExpenseTracker.jsx:586:                  <th className="col-center">Actions</th>
apps/web/src/features/expenses/ExpenseTracker.jsx:601:                        <button className="icon-btn icon-btn-blue" onClick={() => openEdit(exp)} title="Edit"><Edit3 size={15} /></button>
apps/web/src/features/expenses/ExpenseTracker.jsx:602:                        <button className="icon-btn icon-btn-red" onClick={() => handleDelete(exp.id)} title="Delete"><Trash2 size={15} /></button>
apps/web/src/features/expenses/ExpenseTracker.jsx:644:      <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '720px' }} role="dialog" aria-label="Categories">
apps/web/src/features/expenses/ExpenseTracker.jsx:652:            <button type="button" className="icon-btn icon-btn-red" aria-label={`Remove ${c.name}`} onClick={() => onSave({ ...setup, categories: removeCategory(setup.categories, c.name) })}><Trash2 size={14} /></button>
apps/web/src/features/expenses/ExpenseTracker.jsx:656:          <input className="form-input" style={{ flex: 2, minWidth: 140 }} placeholder="New category" value={cat.name} onChange={e => setCat({ ...cat, name: e.target.value })} aria-label="Category name" />
apps/web/src/features/expenses/ExpenseTracker.jsx:657:          <select className="form-input" style={{ flex: 2, minWidth: 140 }} value={cat.parent} onChange={e => setCat({ ...cat, parent: e.target.value })} aria-label="Parent category">
apps/web/src/features/expenses/ExpenseTracker.jsx:662:            <select className="form-input" style={{ flex: 1, minWidth: 110 }} value={cat.kind} onChange={e => setCat({ ...cat, kind: e.target.value })} aria-label="P&L placement">
apps/web/src/features/expenses/ExpenseTracker.jsx:676:                <button type="button" className="icon-btn icon-btn-red" aria-label={`Remove ${i.name}`} onClick={() => onSave({ ...setup, items: setup.items.filter(x => x.name !== i.name) })}><Trash2 size={14} /></button>
apps/web/src/features/expenses/ExpenseTracker.jsx:680:              <input className="form-input" style={{ flex: 2, minWidth: 130 }} placeholder="Item (e.g. Office rent)" value={item.name} onChange={e => setItem({ ...item, name: e.target.value })} aria-label="Expense item name" />
apps/web/src/features/expenses/ExpenseTracker.jsx:681:              <input className="form-input" style={{ width: 90 }} placeholder="SAC" value={item.sac} onChange={e => setItem({ ...item, sac: e.target.value.replace(/\D/g, '') })} aria-label="SAC" />
apps/web/src/features/expenses/ExpenseTracker.jsx:682:              <input className="form-input" style={{ width: 100 }} type="number" min="0" placeholder="Rate" value={item.defaultRate} onChange={e => setItem({ ...item, defaultRate: e.target.value })} aria-label="Default rate" />
apps/web/src/features/expenses/ExpenseTracker.jsx:683:              <input className="form-input" style={{ width: 80 }} type="number" min="0" max="100" placeholder="GST %" value={item.gstRate} onChange={e => setItem({ ...item, gstRate: e.target.value })} aria-label="GST rate" />
apps/web/src/features/expenses/ExpenseTracker.jsx:684:              <select className="form-input" style={{ flex: 1, minWidth: 120 }} value={item.category} onChange={e => setItem({ ...item, category: e.target.value })} aria-label="Default category">
apps/web/src/features/catalog/CatalogSettingsPage.jsx:47:      <PageHeader icon={<Store size={22} />} title="Online catalog" subtitle="A page anyone can open to see what you sell and ask on WhatsApp" />
apps/web/src/features/catalog/CatalogSettingsPage.jsx:50:        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
apps/web/src/features/catalog/CatalogSettingsPage.jsx:53:        <div className="form-group"><label className="form-label" htmlFor="cat-slug">Address</label>
apps/web/src/features/catalog/CatalogSettingsPage.jsx:56:        <div className="form-group"><label className="form-label" htmlFor="cat-title">Title</label><input id="cat-title" className="form-input" value={f.title} maxLength={80} onChange={set('title')} disabled={!editable} /></div>
apps/web/src/features/catalog/CatalogSettingsPage.jsx:57:        <div className="form-group"><label className="form-label" htmlFor="cat-wa">WhatsApp number for enquiries</label><input id="cat-wa" className="form-input" value={f.whatsapp} placeholder="+919876543210" onChange={set('whatsapp')} disabled={!editable} /></div>
apps/web/src/features/catalog/CatalogSettingsPage.jsx:58:        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={f.showPrice} onChange={set('showPrice')} disabled={!editable} /> Show prices</label>
apps/web/src/features/catalog/CatalogSettingsPage.jsx:59:        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={f.showStock} onChange={set('showStock')} disabled={!editable} /> Show "in stock" / "out of stock"</label>
apps/web/src/features/catalog/PublicCatalogPage.jsx:25:        <input className="pc-search" type="search" placeholder="Search" aria-label="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
apps/web/src/features/admin/AdminPage.jsx:68:      <PageHeader icon="🛡" title="Platform admin" subtitle="Every business registered, and every subscriber with plan and e-mail"
apps/web/src/features/admin/AdminPage.jsx:70:      <section className="adm-cards" aria-label="Totals">
apps/web/src/features/admin/AdminPage.jsx:75:          <div role="group" aria-label="Show" className="adm-filters">
apps/web/src/features/admin/AdminPage.jsx:78:          <input className="form-input adm-search" type="search" placeholder="Search e-mail, name, business or GSTIN" aria-label="Search subscribers" value={q} onChange={(e) => setQ(e.target.value)} />
apps/web/src/features/admin/AdminPage.jsx:82:            <thead><tr><th>Owner e-mail</th><th>Account</th><th className="num">Businesses</th><th>Plan</th><th>Status</th><th>Signed up</th><th>Trial ends</th><th>Paid until</th><th className="num">Invoices</th><th className="num">Paid</th></tr></thead>
apps/web/src/features/admin/AdminPage.jsx:92:                  <td className="num" title={r.businesses.map((b) => `${b.name}${b.gstin ? ` · ${b.gstin}` : ''}${b.state ? ` · ${b.state}` : ''}`).join('\n')}>{r.businessCount}{r.businesses.length > 0 && <div className="ui-help adm-biz">{r.businesses.map((b) => b.name).join(', ')}</div>}</td>
apps/web/src/features/grow/RemindersPage.jsx:57:        <select className="ui-select" aria-label="Channel" value={channel} onChange={(e) => setChannel(e.target.value)}>
apps/web/src/features/grow/RemindersPage.jsx:76:      {data.data.length === 0 ? <EmptyState title="Nothing is overdue" hint="Unpaid invoices past their due date show here." /> : (
apps/web/src/features/grow/RemindersPage.jsx:78:          <thead><tr><th /><th>Party</th><th>Invoice</th><th>Due</th><th>Days late</th><th>Pending</th><th>Last reminder</th><th /></tr></thead>
apps/web/src/features/grow/RemindersPage.jsx:82:                <td><input type="checkbox" aria-label={`Select ${r.number}`} disabled={r.optedOut} checked={picked.has(r.invoiceId)} onChange={() => toggle(r.invoiceId)} /></td>
apps/web/src/features/grow/RemindersPage.jsx:106:        <Field label="Name"><input className="ui-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="AC annual service" /></Field>
apps/web/src/features/grow/RemindersPage.jsx:112:      {rows.length === 0 ? <EmptyState title="No service reminders" hint="Add one for something you service on a schedule." /> : (
apps/web/src/features/grow/RemindersPage.jsx:114:          <thead><tr><th>Name</th><th>Party</th><th>Every</th><th>Next due</th><th>In</th><th /></tr></thead>
apps/web/src/features/grow/RemindersPage.jsx:140:  if (!rows.length) return <EmptyState title="No messages yet" hint="Shared documents and reminders are logged here." />;
apps/web/src/features/grow/RemindersPage.jsx:144:      <thead><tr><th>When</th><th>Channel</th><th>To</th><th>Event</th><th>Status</th><th /></tr></thead>
apps/web/src/features/grow/RemindersPage.jsx:174:        <select className="ui-select" aria-label="Event" value={sel.event} onChange={(e) => setSel({ ...sel, event: e.target.value })}>{[...new Set(rows.map((r) => r.event))].map((e) => <option key={e}>{e}</option>)}</select>
apps/web/src/features/grow/RemindersPage.jsx:175:        <select className="ui-select" aria-label="Channel" value={sel.channel} onChange={(e) => setSel({ ...sel, channel: e.target.value })}><option>whatsapp</option><option>email</option><option>sms</option></select>
apps/web/src/features/grow/RemindersPage.jsx:204:      <PageHeader icon="🔔" title="Reminders" subtitle="Collect faster: payment reminders, service reminders and your messages" />
apps/web/src/features/grow/RemindersPage.jsx:206:        <select className="ui-select" aria-label="Business" value={businessId} onChange={(e) => { setStatus(null); setBusinessId(e.target.value); }} style={{ marginBottom: 12 }}>
apps/web/src/features/grow/RemindersPage.jsx:211:        <EmptyState title="Messaging is off" hint="The owner can turn it on in Settings > Txn Message. Nothing is sent or queued while it is off." action={<Link className="btn btn-primary" to="/settings/message?focus=msg.enabled">Open settings</Link>} />
apps/web/src/features/grow/ShareDialog.jsx:57:    <Modal open title={`Share ${invoice.number}`} onClose={onClose}>
apps/web/src/features/grow/ShareDialog.jsx:58:      <div role="radiogroup" aria-label="Channel" style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
apps/web/src/features/grow/ShareDialog.jsx:60:          <label key={v}><input type="radio" name="share-ch" checked={channel === v} onChange={() => setChannel(v)} /> {l}</label>
apps/web/src/features/grow/ShareDialog.jsx:66:            <input className="ui-input" value={to} onChange={(e) => setTo(e.target.value)} placeholder={preview?.to || ''} />
apps/web/src/features/tds/TdsDeductedPage.jsx:45:    <section className="glass-panel p-4" aria-label="What to deduct">
apps/web/src/features/tds/TdsDeductedPage.jsx:51:        <Field label="Party"><Select value={f.partyId} onChange={set('partyId')} placeholder="Not on the list" options={parties.map((p) => ({ value: p.id, label: p.name }))} /></Field>
apps/web/src/features/tds/TdsDeductedPage.jsx:77:      <TextInput aria-label="Challan number" placeholder="Challan no." value={f.challanNo} onChange={(v) => setF((s) => ({ ...s, challanNo: v }))} />
apps/web/src/features/tds/TdsDeductedPage.jsx:78:      <TextInput aria-label="BSR code" placeholder="BSR code (7 digits)" value={f.bsrCode} onChange={(v) => setF((s) => ({ ...s, bsrCode: v }))} maxLength={7} />
apps/web/src/features/tds/TdsDeductedPage.jsx:79:      <TextInput aria-label="Deposited on" type="date" value={f.challanDate} onChange={(v) => setF((s) => ({ ...s, challanDate: v }))} />
apps/web/src/features/tds/TdsDeductedPage.jsx:104:    <section aria-label="Quarter register">
apps/web/src/features/tds/TdsDeductedPage.jsx:106:        <Select value={String(fy)} onChange={(v) => setFy(Number(v))} aria-label="Financial year" options={years.map((y) => ({ value: String(y), label: `FY ${y}-${String(y + 1).slice(2)}` }))} />
apps/web/src/features/tds/TdsDeductedPage.jsx:107:        <div role="group" aria-label="Quarter" className="tds-quarters">
apps/web/src/features/tds/TdsDeductedPage.jsx:110:        <label className="tds-filed">Statement filed on <TextInput type="date" aria-label="Statement filed on" value={filedOn} onChange={setFiledOn} /></label>
apps/web/src/features/tds/TdsDeductedPage.jsx:121:          {data.issues.length > 0 && <ul className="tds-issues" aria-label="Things to fix">{data.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
apps/web/src/features/tds/TdsDeductedPage.jsx:127:                <thead><tr><th>Date</th><th>Deductee</th><th>PAN</th><th>Section</th><th className="num">Paid</th><th className="num">Rate</th><th className="num">TDS</th><th>Status</th><th className="num">Interest</th><th /></tr></thead>
apps/web/src/features/tds/TdsDeductedPage.jsx:146:              <div className="table-scroll"><table className="ui-table"><thead><tr><th>Deductee</th><th>PAN</th><th>Section</th><th className="num">Payments</th><th className="num">TDS</th></tr></thead>
apps/web/src/features/tds/TdsDeductedPage.jsx:151:              <div className="table-scroll"><table className="ui-table"><thead><tr><th>Challan</th><th>BSR</th><th>Date</th><th className="num">Deductions</th><th className="num">TDS</th></tr></thead>
apps/web/src/features/tds/TdsDeductedPage.jsx:174:      <PageHeader icon={<ReceiptText size={22} />} title="TDS Deducted" subtitle="Tax you deduct when you pay others: how much, when to deposit it, and the quarter's register" />
apps/web/src/features/print/designStyleSection.jsx:62:              title={preset.description}
apps/web/src/features/print/PrintSettings.jsx:164:              <HelpButton title="Print & PDF settings — how to use" doc="print-settings" size={16}>
apps/web/src/features/print/PrintSettings.jsx:185:            title="Show the first-run wizard again">
apps/web/src/features/print/sheetItemsTable.jsx:26:      <thead>
apps/web/src/features/print/sheetItemsTable.jsx:31:                <th className="inv-th" rowSpan="2">#</th>
apps/web/src/features/print/sheetItemsTable.jsx:32:                <th className="inv-th" rowSpan="2">Description</th>
apps/web/src/features/print/sheetItemsTable.jsx:33:                {showHSN && <th className="inv-th inv-th-center" rowSpan="2">HSN/SAC</th>}
apps/web/src/features/print/sheetItemsTable.jsx:34:                {showItemQty && <th className="inv-th inv-th-center" rowSpan="2">Qty</th>}
apps/web/src/features/print/sheetItemsTable.jsx:35:                {showRateColumn && <th className="inv-th inv-th-right" rowSpan="2">Rate</th>}
apps/web/src/features/print/sheetItemsTable.jsx:36:                {hasAnyDiscount && <th className="inv-th inv-th-right" rowSpan="2">Disc.</th>}
apps/web/src/features/print/sheetItemsTable.jsx:37:                <th className="inv-th inv-th-center" colSpan="2" style={{ borderBottom: '1px solid #cbd5e1' }}>IGST</th>
apps/web/src/features/print/sheetItemsTable.jsx:38:                <th className="inv-th inv-th-right" rowSpan="2">Amount</th>
apps/web/src/features/print/sheetItemsTable.jsx:41:                <th className="inv-th inv-th-center">%</th>
apps/web/src/features/print/sheetItemsTable.jsx:42:                <th className="inv-th inv-th-right">Amt</th>
apps/web/src/features/print/sheetItemsTable.jsx:48:                <th className="inv-th" rowSpan="2">#</th>
apps/web/src/features/print/sheetItemsTable.jsx:49:                <th className="inv-th" rowSpan="2">Description</th>
apps/web/src/features/print/sheetItemsTable.jsx:50:                {showHSN && <th className="inv-th inv-th-center" rowSpan="2">HSN/SAC</th>}
apps/web/src/features/print/sheetItemsTable.jsx:51:                {showItemQty && <th className="inv-th inv-th-center" rowSpan="2">Qty</th>}
apps/web/src/features/print/sheetItemsTable.jsx:52:                {showRateColumn && <th className="inv-th inv-th-right" rowSpan="2">Rate</th>}
apps/web/src/features/print/sheetItemsTable.jsx:53:                {hasAnyDiscount && <th className="inv-th inv-th-right" rowSpan="2">Disc.</th>}
apps/web/src/features/print/sheetItemsTable.jsx:54:                <th className="inv-th inv-th-center" colSpan="2" style={{ borderBottom: '1px solid #cbd5e1' }}>CGST</th>
apps/web/src/features/print/sheetItemsTable.jsx:55:                <th className="inv-th inv-th-center" colSpan="2" style={{ borderBottom: '1px solid #cbd5e1' }}>{totals.isIntraUT ? 'UTGST' : 'SGST'}</th>
apps/web/src/features/print/sheetItemsTable.jsx:56:                <th className="inv-th inv-th-right" rowSpan="2">Amount</th>
apps/web/src/features/print/sheetItemsTable.jsx:59:                <th className="inv-th inv-th-center">%</th>
apps/web/src/features/print/sheetItemsTable.jsx:60:                <th className="inv-th inv-th-right">Amt</th>
apps/web/src/features/print/sheetItemsTable.jsx:61:                <th className="inv-th inv-th-center">%</th>
apps/web/src/features/print/sheetItemsTable.jsx:62:                <th className="inv-th inv-th-right">Amt</th>
apps/web/src/features/print/sheetItemsTable.jsx:69:                <th className="inv-th" rowSpan="2">#</th>
apps/web/src/features/print/sheetItemsTable.jsx:70:                <th className="inv-th" rowSpan="2">Description</th>
apps/web/src/features/print/sheetItemsTable.jsx:71:                {showHSN && <th className="inv-th inv-th-center" rowSpan="2">HSN/SAC</th>}
apps/web/src/features/print/sheetItemsTable.jsx:72:                {showItemQty && <th className="inv-th inv-th-center" rowSpan="2">Qty</th>}
apps/web/src/features/print/sheetItemsTable.jsx:73:                {showRateColumn && <th className="inv-th inv-th-right" rowSpan="2">Rate</th>}
apps/web/src/features/print/sheetItemsTable.jsx:74:                {hasAnyDiscount && <th className="inv-th inv-th-right" rowSpan="2">Disc.</th>}
apps/web/src/features/print/sheetItemsTable.jsx:75:                <th className="inv-th inv-th-center" colSpan="2" style={{ borderBottom: '1px solid #cbd5e1' }}>{taxLabel}</th>
apps/web/src/features/print/sheetItemsTable.jsx:76:                <th className="inv-th inv-th-right" rowSpan="2">Amount</th>
apps/web/src/features/print/sheetItemsTable.jsx:79:                <th className="inv-th inv-th-center">%</th>
apps/web/src/features/print/sheetItemsTable.jsx:80:                <th className="inv-th inv-th-right">Amt</th>
apps/web/src/features/print/sheetItemsTable.jsx:86:            <th className="inv-th">#</th>
apps/web/src/features/print/sheetItemsTable.jsx:87:            <th className="inv-th">Description</th>
apps/web/src/features/print/sheetItemsTable.jsx:88:            {showHSN && <th className="inv-th inv-th-center">HSN/SAC</th>}
apps/web/src/features/print/sheetItemsTable.jsx:89:            {showItemQty && <th className="inv-th inv-th-center">Qty</th>}
apps/web/src/features/print/sheetItemsTable.jsx:90:            {showRateColumn && <th className="inv-th inv-th-right">Rate</th>}
apps/web/src/features/print/sheetItemsTable.jsx:91:            {hasAnyDiscount && <th className="inv-th inv-th-right">Disc.</th>}
apps/web/src/features/print/sheetItemsTable.jsx:92:            <th className="inv-th inv-th-right">Amount</th>
apps/web/src/features/print/PrintPreviewModal.jsx:128:            title="Close (Esc)" aria-label="Close">
apps/web/src/features/print/PrintPreviewModal.jsx:175:            title="Zoom only changes this preview; the print is always full size on the selected paper">
apps/web/src/features/print/PrintPreviewModal.jsx:176:            <button type="button" className="icon-btn" onClick={() => stepZoom(-10)} aria-label="Zoom out" title="Zoom out">
apps/web/src/features/print/PrintPreviewModal.jsx:181:              aria-label="Preview zoom" aria-valuetext={`${zoomPct}%`} style={{ width: 120 }} />
apps/web/src/features/print/PrintPreviewModal.jsx:182:            <button type="button" className="icon-btn" onClick={() => stepZoom(10)} aria-label="Zoom in" title="Zoom in">
apps/web/src/features/print/PrintPreviewModal.jsx:185:            <button type="button" onClick={() => setZoom(null)} title="Back to the default size"
apps/web/src/features/print/PrintPreviewModal.jsx:194:              title="Save as PDF instead">
apps/web/src/features/print/generalSections.jsx:76:          placeholder={LABEL_PRESETS[settings.labelLanguage]?.billTo || LABEL_PRESETS.en.billTo} />
apps/web/src/features/print/generalSections.jsx:78:          placeholder={LABEL_PRESETS[settings.labelLanguage]?.placeOfSupply || LABEL_PRESETS.en.placeOfSupply} />
apps/web/src/features/print/generalSections.jsx:80:          placeholder={LABEL_PRESETS[settings.labelLanguage]?.bankDetails || LABEL_PRESETS.en.bankDetails} />
apps/web/src/features/print/generalSections.jsx:82:          placeholder={LABEL_PRESETS[settings.labelLanguage]?.amountInWords || LABEL_PRESETS.en.amountInWords} />
apps/web/src/features/print/generalSections.jsx:84:          placeholder={LABEL_PRESETS[settings.labelLanguage]?.terms || LABEL_PRESETS.en.terms} />
apps/web/src/features/print/generalSections.jsx:86:          placeholder={LABEL_PRESETS[settings.labelLanguage]?.notes || LABEL_PRESETS.en.notes} />
apps/web/src/features/print/generalSections.jsx:159:        placeholder="e.g. 3, 0.25, 7.5"
apps/web/src/features/print/pdfFeaturesSection.jsx:26:        <SettingGroup title="Auto-print">
apps/web/src/features/print/pdfFeaturesSection.jsx:39:        <SettingGroup title="Watermark">
apps/web/src/features/print/pdfFeaturesSection.jsx:50:                  placeholder="e.g. FOR INTERNAL USE" />
apps/web/src/features/print/pdfFeaturesSection.jsx:69:        <SettingGroup title="Multi-copy (GST rule 48)">
apps/web/src/features/print/pdfFeaturesSection.jsx:81:        <SettingGroup title="Multi-page invoices">
apps/web/src/features/print/pdfFeaturesSection.jsx:90:        <SettingGroup title="Print margins (mm)">
apps/web/src/features/print/pdfFeaturesSection.jsx:103:        <SettingGroup title="Verification codes">
apps/web/src/features/print/pdfFeaturesSection.jsx:109:              placeholder="https://mycompany.com/verify/{invoice_number}"
apps/web/src/features/print/pdfFeaturesSection.jsx:121:        <SettingGroup title="Customer feedback QR">
apps/web/src/features/print/pdfFeaturesSection.jsx:128:                placeholder="e.g. https://g.page/r/YOUR_ID/review" />
apps/web/src/features/print/pdfFeaturesSection.jsx:130:                placeholder="Rate us · Give feedback" />
apps/web/src/features/print/pdfFeaturesSection.jsx:137:        <SettingGroup title="Digital signature">
apps/web/src/features/print/pdfFeaturesSection.jsx:153:                  <label style={{ fontSize: '0.78rem', display: 'block', marginBottom: 3 }}>Upload signature (PNG / JPG)</label>
apps/web/src/features/print/pdfFeaturesSection.jsx:167:                placeholder="e.g. Rakesh Kumar · Director"
apps/web/src/features/print/pdfFeaturesSection.jsx:174:        <SettingGroup title="Terms &amp; Conditions">
apps/web/src/features/print/pdfFeaturesSection.jsx:180:        <SettingGroup title="PDF font family">
apps/web/src/features/print/pdfFeaturesSection.jsx:191:        <SettingGroup title="Layout &amp; printer compatibility">
apps/web/src/features/print/pdfFeaturesSection.jsx:211:        <SettingGroup title="Custom prefix per invoice type">
apps/web/src/features/print/pdfFeaturesSection.jsx:230:                placeholder={def} maxLength={8}
apps/web/src/features/print/pdfFeaturesSection.jsx:240:        <SettingGroup title="Reprint tracking">
apps/web/src/features/print/pdfFeaturesSection.jsx:248:        <SettingGroup title="PDF quality vs file size">
apps/web/src/features/print/pdfFeaturesSection.jsx:263:        <SettingGroup title="Dual currency display">
apps/web/src/features/print/pdfFeaturesSection.jsx:287:        <SettingGroup title="Company letterhead">
apps/web/src/features/print/pdfFeaturesSection.jsx:312:                  <label style={{ fontSize: '0.78rem', display: 'block', marginBottom: 3 }}>Upload letterhead (PNG / JPG, A4 recommended)</label>
apps/web/src/features/print/pdfFeaturesSection.jsx:332:        <SettingGroup title="PDF template style (visual design)">
apps/web/src/features/print/pdfFeaturesSection.jsx:347:        <SettingGroup title="Print darkness">
apps/web/src/features/print/pdfFeaturesSection.jsx:353:        <SettingGroup title="PDF font scale">
apps/web/src/features/print/pdfFeaturesSection.jsx:354:          <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 4 }}>
apps/web/src/features/print/thermalSettingsSection.jsx:23:          <SettingGroup title="Typography (Thermal receipts)">
apps/web/src/features/print/thermalSettingsSection.jsx:49:          <SettingGroup title="Layout">
apps/web/src/features/print/thermalSettingsSection.jsx:77:          <SettingGroup title="Content">
apps/web/src/features/print/thermalSettingsSection.jsx:96:          <SettingGroup title="Footer">
apps/web/src/features/print/thermalSettingsSection.jsx:98:              placeholder="Thank you for your business!"
apps/web/src/features/print/thermalSettingsSection.jsx:109:                placeholder="e.g. Fresh & Local Since 2010" />
apps/web/src/features/print/settingControls.jsx:68:    <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer', fontSize: '0.82rem' }}>
apps/web/src/features/print/settingControls.jsx:90:      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 3 }}>{label}</label>
apps/web/src/features/print/settingControls.jsx:115:          placeholder={placeholder}
apps/web/src/features/print/settingControls.jsx:145:            title="Remove"><Trash2 size={14} /></button>
apps/web/src/features/print/settingControls.jsx:151:            placeholder="e.g. PO Reference"
apps/web/src/features/print/settingControls.jsx:180:          placeholder="Template name (e.g. Retail v1)"
apps/web/src/features/print/settingControls.jsx:199:      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 4 }}>{label}</label>
apps/web/src/features/print/settingControls.jsx:205:          placeholder="#000000" />
apps/web/src/features/print/settingControls.jsx:215:      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 2 }}>{label}</label>
apps/web/src/features/print/settingControls.jsx:227:      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 3 }}>{label}</label>
apps/web/src/features/print/settingControls.jsx:229:        value={value || ''} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
apps/web/src/features/print/businessTypeSection.jsx:75:        title="Clear business type to see every option regardless of relevance">
apps/web/src/features/dashboard/HomePanel.jsx:33:            <button type="button" className="btn-link" title="Hide this"
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:65:            <span className="ad-bars-name" title={r.name}>{r.name}</span>
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:118:  if (failed) return <div className="ad"><ErrorState title="Could not load your invoices" message="Check your connection and try again." onRetry={retry} /></div>;
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:144:          <div className="ad-seg" role="group" aria-label="Time period">
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:150:            <select className="ad-select" aria-label="Currency" value={currency} onChange={(e) => setPickedCurrency(e.target.value)}>
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:154:          <HelpButton title="Overview — how to read it" doc="dashboard">
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:171:        <ul className="ad-attn" aria-label="Needs your attention">
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:190:          <section className="ad-panel ad-hero" aria-label="Revenue">
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:216:            <Panel title="Receivables by age" note="Unpaid today">
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:223:                  <div className="ad-stack" role="img" aria-label={a.aging.map((g) => `${g.label}: ${money(g.amount)}`).join(', ')}>
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:240:            <Panel title="How invoices are being paid" note={`${statusTotal} invoice${statusTotal === 1 ? '' : 's'} this period`}>
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:247:                  <div className="ad-stack" role="img" aria-label={Object.entries(a.statusCount).map(([k, n]) => `${STATUS_CONFIG[k].label}: ${n}`).join(', ')}>
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:261:            <Panel title="Top customers" note="By sales in period">
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:264:            <Panel title="Top products" note="By taxable value">
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:269:          <Panel title="Recent activity" action={<button type="button" className="ad-link" onClick={() => navigate('/invoices')}>All invoices<ChevronRight size={14} aria-hidden="true" /></button>} className="ad-recent">
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:272:                <thead>
apps/web/src/features/dashboard/AnalyticsDashboard.jsx:273:                  <tr><th>Invoice</th><th>Customer</th><th>Date</th><th>Status</th><th className="ad-num">Amount</th></tr>
apps/web/src/features/dashboard/Dashboard.jsx:486:        title={scope ? scope.label : mode === 'invoices' ? 'All documents' : 'Dashboard'}
apps/web/src/features/dashboard/Dashboard.jsx:487:        subtitle={scope ? scope.blurb : mode === 'invoices' ? 'Every invoice, quotation and credit note' : 'Overview of your invoices'}
apps/web/src/features/dashboard/Dashboard.jsx:489:        <HelpButton title="Dashboard — how to use" doc="dashboard">
apps/web/src/features/dashboard/LowStockTicker.jsx:44:              title={onOpenProducts ? `Open Products to restock ${p.name}` : undefined}
apps/web/src/features/dashboard/PaymentModals.jsx:47:                <label className="form-label">Amount Received</label>
apps/web/src/features/dashboard/PaymentModals.jsx:50:                  placeholder={String(Math.max(0, Math.round((amountDue(paymentModal) - (paymentModal.paidAmount || 0)) * 100) / 100))} min="0" />
apps/web/src/features/dashboard/PaymentModals.jsx:53:                <label className="form-label">Payment Date</label>
apps/web/src/features/dashboard/PaymentModals.jsx:58:                <label className="form-label">Payment Mode</label>
apps/web/src/features/dashboard/PaymentModals.jsx:65:                <label className="form-label">Note (optional)</label>
apps/web/src/features/dashboard/PaymentModals.jsx:68:                  placeholder="Transaction ID, ref..." />
apps/web/src/features/dashboard/PaymentModals.jsx:73:                <label className="form-label">Payment History</label>
apps/web/src/features/dashboard/PaymentModals.jsx:87:                          title="View / Print receipt for this payment"><Receipt size={12} /> Receipt</button>
apps/web/src/features/dashboard/PaymentModals.jsx:90:                          title="Edit amount / date / mode / note"><Edit3 size={12} /></button>
apps/web/src/features/dashboard/PaymentModals.jsx:93:                          title="Delete this payment"><Trash2 size={12} /></button>
apps/web/src/features/dashboard/PaymentModals.jsx:116:              <button className="icon-btn" onClick={() => setEditPaymentModal(null)} title="Close"><X size={18} /></button>
apps/web/src/features/dashboard/PaymentModals.jsx:124:                <label className="form-label">Amount</label>
apps/web/src/features/dashboard/PaymentModals.jsx:130:                <label className="form-label">Date</label>
apps/web/src/features/dashboard/PaymentModals.jsx:135:                <label className="form-label">Mode</label>
apps/web/src/features/dashboard/PaymentModals.jsx:147:                <label className="form-label">Note / reference</label>
apps/web/src/features/dashboard/PaymentModals.jsx:150:                  placeholder="Transaction ID, ref..." />
apps/web/src/features/dashboard/ReceiptModal.jsx:51:          <button className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
apps/web/src/features/dashboard/charts.jsx:71:        aria-label={`Revenue over time. Use the left and right arrow keys to read each point.`}
apps/web/src/features/utilities/BackupPage.jsx:98:      <PageHeader icon={<DatabaseBackup size={22} />} title="Backup & Restore" subtitle="A copy of your books you can keep, and bring back." />
apps/web/src/features/utilities/BackupPage.jsx:102:        <label><input type="checkbox" checked={encrypt} onChange={(e) => setEncrypt(e.target.checked)} /> Encrypt with a password</label>
apps/web/src/features/utilities/BackupPage.jsx:103:        {encrypt && <div><input className="form-input" type="password" style={{ maxWidth: 280 }} aria-label="Backup password" placeholder="Password (8 or more characters)" value={password} onChange={(e) => setPassword(e.target.value)} /><div className="field-hint">Keep this password safe. It can not be recovered.</div></div>}
apps/web/src/features/utilities/BackupPage.jsx:104:        {data.drive.connected && <label><input type="checkbox" checked={toDrive} onChange={(e) => setToDrive(e.target.checked)} /> Also save to Google Drive ({data.drive.email || 'connected'})</label>}
apps/web/src/features/utilities/BackupPage.jsx:108:      <div className="glass-panel p-4 mt-4" aria-label="Google Drive">
apps/web/src/features/utilities/BackupPage.jsx:126:          <label className="form-label">How often<select className="form-input" value={s.frequency} onChange={(e) => saveSettings({ frequency: e.target.value })}>{CHOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
apps/web/src/features/utilities/BackupPage.jsx:127:          <label className="form-label">At (hour, IST)<input className="form-input" type="number" min="0" max="23" style={{ width: 90 }} value={s.hour} onChange={(e) => saveSettings({ hour: Math.min(23, Math.max(0, Number(e.target.value) || 0)) })} /></label>
apps/web/src/features/utilities/BackupPage.jsx:128:          <label className="form-label">Keep the last<input className="form-input" type="number" min="1" max="60" style={{ width: 90 }} value={s.keepLast} onChange={(e) => saveSettings({ keepLast: Math.min(60, Math.max(1, Number(e.target.value) || 1)) })} /></label>
apps/web/src/features/utilities/BackupPage.jsx:129:          <label><input type="checkbox" checked={s.remind} onChange={(e) => saveSettings({ remind: e.target.checked })} /> Remind me every <input className="form-input" type="number" min="1" max="90" style={{ width: 70, display: 'inline-block' }} value={s.remindDays} onChange={(e) => saveSettings({ remindDays: Math.min(90, Math.max(1, Number(e.target.value) || 1)) })} /> days</label>
apps/web/src/features/utilities/BackupPage.jsx:137:        <input className="file-input" type="file" accept=".ledgora" aria-label="Choose a backup file" onChange={(e) => choose(e.target.files?.[0])} />
apps/web/src/features/utilities/BackupPage.jsx:142:        <table className="data-table"><thead><tr><th>Date</th><th>Kind</th><th>Size</th><th>Encrypted</th><th>Drive</th><th>Invoices</th><th /></tr></thead>
apps/web/src/features/utilities/BackupPage.jsx:156:        <Dialog title={`Restore ${restore.name}`} onClose={() => !busy && setRestore(null)} width={560}>
apps/web/src/features/utilities/BackupPage.jsx:166:                <div><input className="form-input" type="password" aria-label="Backup password" placeholder="This backup is protected: enter its password" value={restore.password} onChange={(e) => setRestore({ ...restore, password: e.target.value })} />
apps/web/src/features/utilities/BackupPage.jsx:175:                    <label className="form-label">Type RESTORE to continue<input className="form-input" style={{ maxWidth: 200 }} value={restore.confirm} onChange={(e) => setRestore({ ...restore, confirm: e.target.value })} /></label>
apps/web/src/features/utilities/SetupPage.jsx:26:    <Link className="ui-icon-btn" to="/utilities/setup" title={`Setup your business: ${checklist.done} of ${checklist.total} done`} aria-label={`Setup your business, ${checklist.done} of ${checklist.total} done`} style={{ position: 'relative' }}>
apps/web/src/features/utilities/SetupPage.jsx:46:      <PageHeader icon={<ListChecks size={22} />} title="Setup your business" subtitle={`${c.done} of ${c.total} done`} />
apps/web/src/features/utilities/SetupPage.jsx:54:              {r.done ? <Check size={18} color="var(--primary)" aria-label="Done" /> : <Circle size={18} aria-label="Not done" />}
apps/web/src/features/utilities/TallyPage.jsx:59:  if (off) return <div className="dashboard-container"><PageHeader icon={<FileCode2 size={22} />} title="Export to Tally" /><EnableAccounting what="Export to Tally" message={off} /></div>;
apps/web/src/features/utilities/TallyPage.jsx:65:      <PageHeader icon={<FileCode2 size={22} />} title="Export to Tally" subtitle="Vouchers, party ledgers and stock items for Tally Prime, from the books." />
apps/web/src/features/utilities/TallyPage.jsx:67:        <section aria-label="Step 1 period">
apps/web/src/features/utilities/TallyPage.jsx:70:            <label className="form-label">From<input className="form-input" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPre(null); }} /></label>
apps/web/src/features/utilities/TallyPage.jsx:71:            <label className="form-label">To<input className="form-input" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPre(null); }} /></label>
apps/web/src/features/utilities/TallyPage.jsx:74:        <section aria-label="Step 2 data">
apps/web/src/features/utilities/TallyPage.jsx:77:            {INCLUDE.map(([k, l]) => <label key={k}><input type="checkbox" checked={!!cfg.include[k]} onChange={(e) => change({ include: { ...cfg.include, [k]: e.target.checked } })} /> {l}</label>)}
apps/web/src/features/utilities/TallyPage.jsx:81:            {EXTRAS.map(([k, l]) => <label key={k}><input type="checkbox" checked={!!cfg.include[k]} onChange={(e) => change({ include: { ...cfg.include, [k]: e.target.checked } })} /> {l}</label>)}
apps/web/src/features/utilities/TallyPage.jsx:83:          <label style={{ display: 'block', marginTop: 6 }}><input type="checkbox" checked={!!cfg.include.screens} onChange={(e) => change({ include: { ...cfg.include, screens: e.target.checked } })} /> Also include what the billing screens saved (bills, purchases, receipts, expenses), not only the books</label>
apps/web/src/features/utilities/TallyPage.jsx:85:        <section aria-label="Step 3 ledger mapping">
apps/web/src/features/utilities/TallyPage.jsx:90:              <label key={k} className="form-label">{l}
apps/web/src/features/utilities/TallyPage.jsx:91:                <input className="form-input" value={cfg.mapping[k] ?? ''} placeholder={DEFAULT_TALLY_MAPPING[k]} onChange={(e) => change({ mapping: { ...cfg.mapping, [k]: e.target.value } })} />
apps/web/src/features/utilities/TallyPage.jsx:96:        <section aria-label="Step 4 preview">
apps/web/src/features/utilities/shared.jsx:40:      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: width }} role="dialog" aria-label={title}>
apps/web/src/features/utilities/CloseFyPage.jsx:73:  if (off) return <div className="dashboard-container"><PageHeader icon={<CalendarCheck2 size={22} />} title="Close Financial Year" /><EnableAccounting what="Closing a financial year" message={off} /></div>;
apps/web/src/features/utilities/CloseFyPage.jsx:82:        <PageHeader icon={<CalendarCheck2 size={22} />} title={`${result.year.label} is closed`} subtitle="The new year opens on these balances." />
apps/web/src/features/utilities/CloseFyPage.jsx:105:      <PageHeader icon={<CalendarCheck2 size={22} />} title="Close Financial Year" subtitle="Lock a finished year and start the next on its balances." />
apps/web/src/features/utilities/CloseFyPage.jsx:107:        <label className="form-label">Financial year to close
apps/web/src/features/utilities/CloseFyPage.jsx:112:        <ol aria-label="Steps" style={{ display: 'flex', gap: 14, listStyle: 'none', padding: 0, margin: 0 }}>
apps/web/src/features/utilities/CloseFyPage.jsx:124:            <label style={{ display: 'block' }}><input type="radio" name="fym" checked={method === 'prefix'} onChange={() => setMethod('prefix')} /> Change prefix only: numbering restarts at 1 with a new prefix
apps/web/src/features/utilities/CloseFyPage.jsx:125:              {method === 'prefix' && <input className="form-input" style={{ maxWidth: 220, marginLeft: 8 }} aria-label="New prefix" placeholder="e.g. 2026-27/" value={prefix} onChange={(e) => setPrefix(e.target.value)} />}</label>
apps/web/src/features/utilities/CloseFyPage.jsx:126:            <label style={{ display: 'block', marginTop: 6 }}><input type="radio" name="fym" checked={method === 'new-year'} onChange={() => setMethod('new-year')} /> Start new year: numbering restarts at 1 each year, the year's profit moves to Retained Earnings</label>
apps/web/src/features/utilities/CloseFyPage.jsx:135:            <label className="form-label">Type {year?.label} to confirm<input className="form-input" style={{ maxWidth: 200 }} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} /></label>
apps/web/src/features/utilities/CloseFyPage.jsx:149:          <table className="data-table"><thead><tr><th>Year</th><th>Method</th><th className="text-right">Profit moved</th><th>Closed</th><th /></tr></thead>
apps/web/src/features/utilities/TrashPage.jsx:50:      <PageHeader icon={<Trash2 size={22} />} title="Trash" subtitle="Deleted records stay here for 30 days." />
apps/web/src/features/utilities/TrashPage.jsx:53:          <label className="form-label" style={{ margin: 0 }}>Type <select className="form-input" style={{ width: 'auto' }} value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
apps/web/src/features/utilities/TrashPage.jsx:58:        <table className="data-table"><thead><tr><th><input type="checkbox" aria-label="Select all" checked={rows.length > 0 && picked.size === rows.length} onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /></th><th>What</th><th>Type</th><th>Deleted</th><th>Removed for good</th><th /></tr></thead>
apps/web/src/features/utilities/TrashPage.jsx:61:              <tr key={r.id}><td><input type="checkbox" aria-label={`Select ${r.label}`} checked={picked.has(r.id)} onChange={() => toggle(r.id)} /></td><td>{r.label}</td><td>{r.entityType}</td><td>{fmtDate(r.deletedAt)}</td><td>{r.purgeAt.slice(0, 10)}</td>
apps/web/src/features/utilities/BarcodePage.jsx:96:      <PageHeader icon={<ScanBarcode size={22} />} title="Barcode Generator" subtitle="Print barcode labels for your items on a label sheet or a roll. Items without a barcode get one." />
apps/web/src/features/utilities/BarcodePage.jsx:100:            <label className="form-label" htmlFor="bc-q">Items ({picked.size} selected)</label>
apps/web/src/features/utilities/BarcodePage.jsx:101:            <input id="bc-q" className="form-input" placeholder="Search name, code or barcode" value={q} onChange={(e) => setQ(e.target.value)} />
apps/web/src/features/utilities/BarcodePage.jsx:103:              <label style={{ display: 'flex', gap: 8, padding: '4px 8px', borderBottom: '1px solid var(--border-color)' }}>
apps/web/src/features/utilities/BarcodePage.jsx:104:                <input type="checkbox" aria-label="Select all shown" checked={shown.length > 0 && shown.every((i) => picked.has(i.id))} onChange={(e) => setPicked((p) => { const n = new Set(p); shown.forEach((i) => (e.target.checked ? n.add(i.id) : n.delete(i.id))); return n; })} /> Select all shown
apps/web/src/features/utilities/BarcodePage.jsx:107:                <label key={i.id} style={{ display: 'flex', gap: 8, padding: '4px 8px', alignItems: 'center' }}>
apps/web/src/features/utilities/BarcodePage.jsx:116:          <label className="form-label">Label size
apps/web/src/features/utilities/BarcodePage.jsx:125:                <label key={k} className="form-label" style={{ fontSize: '0.72rem' }}>{l}<input className="form-input" type="number" step="0.1" value={custom[k]} onChange={num(k)} /></label>
apps/web/src/features/utilities/BarcodePage.jsx:130:          <div role="radiogroup" aria-label="Barcode type" style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
apps/web/src/features/utilities/BarcodePage.jsx:132:            {[['ean13', 'EAN-13'], ['code128', 'Code 128'], ['qr', 'QR']].map(([v, l]) => <label key={v}><input type="radio" name="bctype" checked={type === v} onChange={() => setType(v)} /> {l}</label>)}
apps/web/src/features/utilities/BarcodePage.jsx:135:            <label className="form-label" style={{ flex: 1 }}>Copies per item<input className="form-input" type="number" min="1" max="1000" disabled={byStock} value={copies} onChange={(e) => setCopies(e.target.value)} /></label>
apps/web/src/features/utilities/BarcodePage.jsx:136:            <label style={{ paddingBottom: 8 }}><input type="checkbox" checked={byStock} onChange={(e) => setByStock(e.target.checked)} /> = stock qty</label>
apps/web/src/features/utilities/BarcodePage.jsx:140:            {Object.entries(SHOW_LABELS).map(([k, l]) => <label key={k}><input type="checkbox" checked={!!show[k]} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} /> {l}</label>)}
apps/web/src/features/utilities/BarcodePage.jsx:142:          <label className="form-label">Start at label<input className="form-input" type="number" min="1" disabled={sheet.cols * sheet.rows === 1} value={startAt} onChange={(e) => setStartAt(Math.max(1, Number(e.target.value) || 1))} />
apps/web/src/features/utilities/BarcodePage.jsx:152:        <div className="glass-panel p-4" aria-label="Preview">
apps/web/src/features/import-export/BulkCsvImport.jsx:133:        title={`Import ${sales ? 'invoices' : 'purchase bills'} from a CSV file, or export them as CSV`}>
apps/web/src/features/import-export/BulkCsvImport.jsx:141:              <button type="button" className="icon-btn" onClick={close} title="Close"><X size={16} /></button>
apps/web/src/features/import-export/BulkCsvImport.jsx:154:              <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
apps/web/src/features/import-export/BulkCsvImport.jsx:161:                <label><input type="checkbox" checked={adjustStock} onChange={(e) => { setAdjustStock(e.target.checked); if (fileText) preview(fileText, plan?.fileName, e.target.checked); }} /> Take sold quantities out of product stock (leave off for old invoices)</label>
apps/web/src/features/import-export/BulkCsvImport.jsx:162:                <label><input type="checkbox" checked={addClients} onChange={(e) => setAddClients(e.target.checked)} /> Add new clients to Clients</label>
apps/web/src/features/import-export/tableExportActions.js:45:      <table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>
apps/web/src/features/import-export/TableExport.jsx:16:      <button type="button" className="btn btn-secondary" onClick={print} title="Print, or Save as PDF"><Printer size={15} /> Print / PDF</button>
apps/web/src/features/import-export/TableExport.jsx:17:      <button type="button" className="btn btn-secondary" onClick={excel} title="Excel (.xlsx)"><FileSpreadsheet size={15} /> Excel</button>
apps/web/src/features/import-export/TableExport.jsx:18:      <button type="button" className="btn btn-secondary" onClick={csv} title="CSV"><Download size={15} /> CSV</button>
apps/web/src/features/pos/PosPage.jsx:47:      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: width }} role="dialog" aria-label={title}>
apps/web/src/features/pos/PosPage.jsx:65:    <input className="form-input q" type="number" min="0" step="any" value={text} aria-label="Quantity"
apps/web/src/features/pos/PosPage.jsx:329:  if (!ctx.biz) return <EmptyState title="No business yet" hint="Create a business first." />;
apps/web/src/features/pos/PosPage.jsx:334:    <div className="pos" aria-label="Point of sale">
apps/web/src/features/pos/PosPage.jsx:335:      <div className="pos-tabs" role="tablist" aria-label="Bills">
apps/web/src/features/pos/PosPage.jsx:340:            {bills.length > 1 && <button className="x" aria-label={`Close bill ${i + 1}`} onClick={(e) => { e.stopPropagation(); setHeld((h) => closeTab(h.bills, h.active, i)); }}><X size={12} /></button>}
apps/web/src/features/pos/PosPage.jsx:345:        <button className="icon-btn" title="Recent bills (Ctrl+H)" aria-label="Recent bills" onClick={actions.recent}><Printer size={16} /></button>
apps/web/src/features/pos/PosPage.jsx:346:        <button className="icon-btn" title="Full screen" aria-label="Full screen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}><Maximize2 size={16} /></button>
apps/web/src/features/pos/PosPage.jsx:347:        <button className="icon-btn" title="POS settings" aria-label="POS settings" onClick={() => setDrawer(true)}><Settings size={16} /></button>
apps/web/src/features/pos/PosPage.jsx:354:              placeholder="Scan or search by item code, barcode or item name" aria-label="Scan or search an item" autoComplete="off" />
apps/web/src/features/pos/PosPage.jsx:369:              <thead><tr><th>#</th><th>Item Code</th><th>Item Name</th><th className="n">Qty</th><th>Unit</th><th className="n">Price/Unit (₹) Without Tax</th><th className="n">Discount (₹)</th><th className="n">Tax Applied (₹)</th><th className="n">Total (₹)</th></tr></thead>
apps/web/src/features/pos/PosPage.jsx:374:                    <tr key={l.key} aria-selected={l.key === bill.selected} className={stockWarn(l) ? 'warn' : ''} onClick={() => patch({ selected: l.key })} title={stockWarn(l) ? `Only ${l.stock} in stock` : undefined}>
apps/web/src/features/pos/PosPage.jsx:379:                              ? <select aria-label={`Batch of ${l.name}`} value={l.batchNo} onClick={(e) => e.stopPropagation()} onChange={(e) => patch((b) => ({ lines: b.lines.map((x) => (x.key === l.key ? { ...x, batchNo: e.target.value } : x)) }))}>
apps/web/src/features/pos/PosPage.jsx:407:            <div className="pos-row"><label className="form-label" style={{ margin: 0 }}>Date</label><input type="date" className="form-input" style={{ width: 'auto' }} value={bill.date || todayIso()} onChange={(e) => patch({ date: e.target.value })} /></div>
apps/web/src/features/pos/PosPage.jsx:427:                <div className="pos-row"><label className="form-label" style={{ margin: 0 }} htmlFor="pos-mode">Payment Mode</label>
apps/web/src/features/pos/PosPage.jsx:431:                <div className="pos-row"><label className="form-label" style={{ margin: 0 }} htmlFor="pos-recv">Amount Received</label>
apps/web/src/features/pos/PosPage.jsx:432:                  <input id="pos-recv" className="form-input" style={{ width: 130, textAlign: 'right' }} type="number" min="0" placeholder={String(T.total)} value={bill.pay.received} onChange={(e) => patch({ pay: { ...bill.pay, received: e.target.value } })} /></div>
apps/web/src/features/pos/PosPage.jsx:454:        <Dialog title="POS keyboard shortcuts" onClose={() => setDlg(null)} width={560}>
apps/web/src/features/pos/PosPage.jsx:474:    <Dialog title="Full breakup" onClose={onClose} width={420}>
apps/web/src/features/pos/PosPage.jsx:485:    <Dialog title={`Unit of ${line.name}`} onClose={onClose} width={380}>
apps/web/src/features/pos/PosPage.jsx:500:    <Dialog title="Additional charges" onClose={onClose}>
apps/web/src/features/pos/PosPage.jsx:504:          <input className="form-input" placeholder="Name" value={r.name} onChange={(e) => set(i, 'name', e.target.value)} />
apps/web/src/features/pos/PosPage.jsx:505:          <input className="form-input" style={{ width: 100 }} type="number" min="0" placeholder="Amount" value={r.amount} onChange={(e) => set(i, 'amount', e.target.value)} />
apps/web/src/features/pos/PosPage.jsx:507:          <button className="icon-btn" aria-label="Remove charge" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><X size={14} /></button>
apps/web/src/features/pos/PosPage.jsx:524:    <Dialog title="Other / Credit payments" onClose={onClose}>
apps/web/src/features/pos/PosPage.jsx:529:          <input className="form-input" type="number" min="0" value={r.amount} onChange={(e) => set(i, 'amount', e.target.value)} aria-label="Amount" />
apps/web/src/features/pos/PosPage.jsx:530:          <button className="icon-btn" aria-label="Remove row" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><X size={14} /></button>
apps/web/src/features/pos/PosPage.jsx:561:    <Dialog title="Customer" onClose={onClose} width={560}>
apps/web/src/features/pos/PosPage.jsx:562:      <input className="form-input" autoFocus placeholder="Search by name or phone" value={q} onChange={(e) => setQ(e.target.value)}
apps/web/src/features/pos/PosPage.jsx:573:        <div className="pos-row"><input className="form-input" placeholder="Name" value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} /><input className="form-input" placeholder="Phone" value={add.phone} onChange={(e) => setAdd({ ...add, phone: e.target.value })} /><button className="btn btn-primary" disabled={!add.name.trim()} onClick={create}>Add</button></div>
apps/web/src/features/pos/PosPage.jsx:594:    <Dialog title="Recent bills" onClose={onClose} width={640}>
apps/web/src/features/pos/PosPage.jsx:596:        <table className="pos-table"><thead><tr><th>Bill</th><th>Date</th><th className="n">Total</th><th>Status</th><th /></tr></thead>
apps/web/src/features/pos/PosPage.jsx:618:  const field = (label, k, props = {}) => <label className="form-label">{label}<input className="form-input" value={f[k]} onChange={(e) => set(k, e.target.value)} {...props} /></label>;
apps/web/src/features/pos/PosPage.jsx:620:    <Dialog title="Add an item" onClose={onClose}>
apps/web/src/features/pos/PosPage.jsx:623:      <label className="pos-row" style={{ justifyContent: 'flex-start' }}><input type="checkbox" checked={f.inclTax} onChange={(e) => set('inclTax', e.target.checked)} /> Sale price includes GST</label>
apps/web/src/features/pos/PosPage.jsx:655:    <Dialog title="Import my products and customers" onClose={onClose} width={460}>
apps/web/src/features/pos/PosSettingsDrawer.jsx:21:  <label className="pos-row" style={{ cursor: disabled ? 'default' : 'pointer', alignItems: 'flex-start' }}>
apps/web/src/features/pos/PosSettingsDrawer.jsx:61:      title="POS settings"
apps/web/src/features/pos/PosSettingsDrawer.jsx:70:      <Section title="General">
apps/web/src/features/pos/PosSettingsDrawer.jsx:77:            <label className="form-label">Points per ₹100<input className="form-input" type="number" min="0" value={s.loyalty.earnPer100} onChange={(e) => loy('earnPer100', num(e.target.value))} /></label>
apps/web/src/features/pos/PosSettingsDrawer.jsx:78:            <label className="form-label">₹ per point<input className="form-input" type="number" min="0" step="0.01" value={s.loyalty.pointValue} onChange={(e) => loy('pointValue', num(e.target.value))} /></label>
apps/web/src/features/pos/PosSettingsDrawer.jsx:79:            <label className="form-label">Minimum bill (₹)<input className="form-input" type="number" min="0" value={s.loyalty.minBill} onChange={(e) => loy('minBill', num(e.target.value))} /></label>
apps/web/src/features/pos/PosSettingsDrawer.jsx:80:            <label className="form-label">Max % payable by points<input className="form-input" type="number" min="0" max="100" value={s.loyalty.maxRedeemPercent} onChange={(e) => loy('maxRedeemPercent', num(e.target.value))} /></label>
apps/web/src/features/pos/PosSettingsDrawer.jsx:83:        <label className="form-label">Round off total
apps/web/src/features/pos/PosSettingsDrawer.jsx:93:      <Section title="PoS settings">
apps/web/src/features/pos/PosSettingsDrawer.jsx:96:        <label className="form-label">Primary action for bill
apps/web/src/features/pos/PosSettingsDrawer.jsx:102:        <label className="form-label">Pricing
apps/web/src/features/pos/PosSettingsDrawer.jsx:108:        <label className="form-label">Receipt paper
apps/web/src/features/pos/PosSettingsDrawer.jsx:115:        <label className="form-label">Receipt footer
apps/web/src/features/pos/PosSettingsDrawer.jsx:120:      <Section title="Payment modes">
apps/web/src/features/pos/PosSettingsDrawer.jsx:125:              <select className="form-input" style={{ margin: '0 0 0.4rem' }} aria-label={`${label} is received into`} value={s.modeAccounts[id] || ''}
apps/web/src/features/public/PublicPages.jsx:39:        <nav aria-label="Public pages">
apps/web/src/features/public/PublicPages.jsx:68:    <Frame path="/pricing" title="Simple pricing"
apps/web/src/features/public/PublicPages.jsx:70:      <div role="radiogroup" aria-label="Billing period" className="pub-interval">
apps/web/src/features/public/PublicPages.jsx:85:    <Frame path="/privacy" title="Privacy policy"
apps/web/src/features/public/PublicPages.jsx:113:    <Frame path="/terms" title="Terms of use"
apps/web/src/features/public/PublicPages.jsx:168:      <Frame path="/switch" title="Switch to Ledgora" intro="Moving from another app takes an afternoon, not a project. Pick where you are coming from.">
apps/web/src/features/public/PublicPages.jsx:177:    <Frame path="/switch" title={`Switch from ${g.name} to Ledgora`}
apps/web/src/features/public/PublicPages.jsx:188:    <Frame path="/security" title="Security and your data"
apps/web/src/features/public/PublicPages.jsx:211:    <Frame path="/contact" title="Contact" intro="Questions before you start, help while you use it, or a request about your data.">
apps/web/src/features/gst-returns/GSTReturns.jsx:454:        <HelpButton title="GST Returns — how to use" doc="gst-returns">
apps/web/src/features/gst-returns/GSTReturns.jsx:464:        <div className="gr-controls" role="group" aria-label="Return period">
apps/web/src/features/gst-returns/GSTReturns.jsx:494:        <div className="gr-status" role="group" aria-label="Filing status">
apps/web/src/features/gst-returns/GSTReturns.jsx:499:            title={periodFiling.gstr1 ? 'Click to mark as pending' : 'Click to mark as filed'}
apps/web/src/features/gst-returns/GSTReturns.jsx:504:            title={periodFiling.gstr3b ? 'Click to mark as pending' : 'Click to mark as filed'}
apps/web/src/features/gst-returns/GSTReturns.jsx:511:            <Link className="btn btn-secondary btn-sm" to="/filing" title="Every return of the year: packs, CA review, ARNs">
apps/web/src/features/gst-returns/GSTReturns.jsx:569:      <div className="gr-tabs" role="tablist" aria-label="Returns">
apps/web/src/features/gst-returns/Gstr1Page.jsx:17:              <button className="btn btn-secondary" onClick={onSaveAmend} disabled={savingPack} title="After GSTR-1 is filed and before GSTR-3B: what changed since, as GSTR-1A" style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}>GSTR-1A</button>
apps/web/src/features/gst-returns/Gstr1Page.jsx:20:              <button className="btn btn-primary" onClick={onSavePack} disabled={savingPack} title="Check the return and keep it for review and filing (Return Register)" style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><ClipboardCheck size={13} /> {savingPack ? 'Saving…' : 'Save filing pack'}</button>
apps/web/src/features/gst-returns/Gstr1Page.jsx:45:                  <thead><tr>
apps/web/src/features/gst-returns/Gstr1Page.jsx:46:                    <th>GSTIN</th><th>Client</th><th>Invoice No</th><th>Date</th><th>POS</th><th>Type</th>
apps/web/src/features/gst-returns/Gstr1Page.jsx:47:                    <th style={{ textAlign: 'right' }}>Taxable</th><th style={{ textAlign: 'right' }}>CGST</th>
apps/web/src/features/gst-returns/Gstr1Page.jsx:48:                    <th style={{ textAlign: 'right' }}>SGST</th><th style={{ textAlign: 'right' }}>IGST</th>
apps/web/src/features/gst-returns/Gstr1Page.jsx:49:                    <th style={{ textAlign: 'right' }}>Total</th>
apps/web/src/features/gst-returns/Gstr1Page.jsx:92:                  <thead><tr><th>GSTIN</th><th>Client</th><th>Note No</th><th>Date</th><th style={{ textAlign: 'right' }}>Taxable</th><th style={{ textAlign: 'right' }}>Tax</th><th style={{ textAlign: 'right' }}>Total</th></tr></thead>
apps/web/src/features/gst-returns/Gstr1Page.jsx:129:                  <thead><tr><th>Type</th><th>Place of supply</th><th>Rate %</th><th style={{ textAlign: 'right' }}>Taxable</th><th style={{ textAlign: 'right' }}>CGST</th><th style={{ textAlign: 'right' }}>SGST</th><th style={{ textAlign: 'right' }}>IGST</th><th style={{ textAlign: 'right' }}>Total</th></tr></thead>
apps/web/src/features/gst-returns/Gstr1Page.jsx:147:                        <tr key={bill.id} title="B2C Large (Table 5): an inter-state sale to an unregistered buyer above the limit is reported invoice by invoice">
apps/web/src/features/gst-returns/Gstr1Page.jsx:184:                  <thead><tr><th>HSN</th><th>Description</th><th style={{ textAlign: 'right' }}>Qty</th><th style={{ textAlign: 'right' }}>Taxable</th><th style={{ textAlign: 'right' }}>CGST</th><th style={{ textAlign: 'right' }}>SGST</th><th style={{ textAlign: 'right' }}>IGST</th><th style={{ textAlign: 'right' }}>Total Tax</th></tr></thead>
apps/web/src/features/gst-returns/Gstr1Page.jsx:220:                  <thead><tr><th>Supplies to</th><th style={{ textAlign: 'right' }}>Exempted</th></tr></thead>
apps/web/src/features/gst-returns/Gstr1Page.jsx:256:                  <thead><tr><th>Document Type</th><th>From</th><th>To</th><th style={{ textAlign: 'right' }}>Total Issued</th><th style={{ textAlign: 'right' }}>Cancelled</th></tr></thead>
apps/web/src/features/gst-returns/Gstr1Page.jsx:278:                <thead><tr><th>Category</th><th style={{ textAlign: 'right' }}>Taxable</th><th style={{ textAlign: 'right' }}>CGST</th><th style={{ textAlign: 'right' }}>SGST</th><th style={{ textAlign: 'right' }}>IGST</th><th style={{ textAlign: 'right' }}>Total</th></tr></thead>
apps/web/src/features/gst-returns/Gstr1Page.jsx:304:                    <thead><tr><th>POS</th><th>Rate</th><th style={{ textAlign: 'right' }}>Gross advance</th><th style={{ textAlign: 'right' }}>Taxable</th><th style={{ textAlign: 'right' }}>IGST</th><th style={{ textAlign: 'right' }}>CGST</th><th style={{ textAlign: 'right' }}>SGST</th><th style={{ textAlign: 'right' }}>Cess</th></tr></thead>
apps/web/src/features/gst-returns/FilingGuidePage.jsx:40:                    <StepList steps={GSTR1_STEPS} title="GSTR-1 — Sales Return (File This First)" />
apps/web/src/features/gst-returns/FilingGuidePage.jsx:53:                    <StepList steps={GSTR3B_STEPS} title="GSTR-3B — Summary Return + Tax Payment (File After GSTR-1)" />
apps/web/src/features/gst-returns/FilingGuidePage.jsx:85:                    <StepList steps={NIL_GSTR1_STEPS} title="NIL GSTR-1 — File First (Even with Zero Sales)" />
apps/web/src/features/gst-returns/FilingGuidePage.jsx:86:                    <StepList steps={NIL_GSTR3B_STEPS} title="NIL GSTR-3B — File After NIL GSTR-1" />
apps/web/src/features/gst-returns/Gstr2bPage.jsx:65:                title="A small GSTR-2B in the portal's format, to see the layout or try the reconciliation"
apps/web/src/features/gst-returns/Gstr2bPage.jsx:72:                    <button className="btn btn-primary" onClick={onSaveIms} disabled={savingPack} title="What to accept, reject or keep pending in IMS, from this reconciliation" style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:127:                    <thead>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:129:                        <th>Status</th>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:130:                        <th>Supplier</th>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:131:                        <th>Invoice No.</th>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:132:                        <th>Date</th>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:133:                        <th style={{ textAlign: 'right' }}>2B Value</th>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:134:                        <th style={{ textAlign: 'right' }}>Books Value</th>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:135:                        <th style={{ textAlign: 'right' }}>Diff</th>
apps/web/src/features/gst-returns/Gstr2bPage.jsx:136:                        <th>ITC</th>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:18:              <button className="btn btn-primary" onClick={onSavePack} disabled={savingPack} title="Check the return and keep it for review and filing (Return Register)" style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}><ClipboardCheck size={13} /> {savingPack ? 'Saving…' : 'Save filing pack'}</button>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:32:                <thead><tr><th>Nature of Supplies</th><th style={{ textAlign: 'right' }}>Taxable Value</th><th style={{ textAlign: 'right' }}>IGST</th><th style={{ textAlign: 'right' }}>CGST</th><th style={{ textAlign: 'right' }}>SGST</th></tr></thead>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:68:                    <thead><tr><th>Place of Supply</th><th style={{ textAlign: 'right' }}>Taxable Value</th><th style={{ textAlign: 'right' }}>IGST</th></tr></thead>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:102:                    <thead><tr><th>Details</th><th style={{ textAlign: 'right' }}>IGST</th><th style={{ textAlign: 'right' }}>CGST</th><th style={{ textAlign: 'right' }}>SGST</th></tr></thead>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:138:                      <thead><tr><th>Place of supply</th><th style={{ textAlign: 'right' }}>Taxable value</th><th style={{ textAlign: 'right' }}>IGST</th></tr></thead>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:150:                      <thead><tr><th>Nature</th><th style={{ textAlign: 'right' }}>Inter-state</th><th style={{ textAlign: 'right' }}>Intra-state</th></tr></thead>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:168:                  <thead><tr><th>Bill</th><th>Supplier</th><th>Date</th><th style={{ textAlign: 'right' }}>Taxable</th><th style={{ textAlign: 'right' }}>IGST / CGST / SGST</th><th>Status</th></tr></thead>
apps/web/src/features/gst-returns/Gstr3bPage.jsx:192:                <thead><tr><th>Description</th><th style={{ textAlign: 'right' }}>IGST</th><th style={{ textAlign: 'right' }}>CGST</th><th style={{ textAlign: 'right' }}>SGST</th><th style={{ textAlign: 'right' }}>Total</th></tr></thead>
apps/web/src/features/gst-returns/TdsPage.jsx:133:                    <thead>
apps/web/src/features/gst-returns/TdsPage.jsx:134:                      <tr><th>Quarter</th><th>Section</th><th>Invoices</th><th style={{ textAlign: 'right' }}>Taxable</th><th style={{ textAlign: 'right' }}>TDS</th></tr>
apps/web/src/features/gst-returns/TdsPage.jsx:186:                    <thead>
apps/web/src/features/gst-returns/TdsPage.jsx:187:                      <tr><th>Quarter</th><th>Section</th><th>Invoices</th><th style={{ textAlign: 'right' }}>Taxable</th><th style={{ textAlign: 'right' }}>TCS</th></tr>
apps/web/src/features/gst-returns/Tds26ASPanel.jsx:35:        <label className="btn btn-secondary" style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem', cursor: 'pointer' }}>
apps/web/src/features/gst-returns/Tds26ASPanel.jsx:50:            <thead><tr><th>Deductor</th><th>TAN</th><th style={{ textAlign: 'right' }}>Books</th><th style={{ textAlign: 'right' }}>26AS</th><th style={{ textAlign: 'right' }}>Difference</th><th>Status</th></tr></thead>
apps/web/src/features/dev/UiGallery.jsx:111:        title="Component gallery"
apps/web/src/features/dev/UiGallery.jsx:128:      <Section title="Buttons, chips, badges">
apps/web/src/features/dev/UiGallery.jsx:152:      <Section title="Filter bar and summary chips">
apps/web/src/features/dev/UiGallery.jsx:155:          <Select aria-label="Status" value={sel} onChange={setSel} options={[{ value: 'b2b', label: 'All parties' }, { value: 'b2c', label: 'Customers' }]} />
apps/web/src/features/dev/UiGallery.jsx:162:      <Section title="DataTable">
apps/web/src/features/dev/UiGallery.jsx:177:          empty={<EmptyState title="No invoices yet" hint="Your first sale shows up here." illustration={<FileSpreadsheet size={32} />} action={<button type="button" className="ui-btn ui-btn-primary">+ Add Sale</button>} secondary={<button type="button" className="ui-btn ui-btn-secondary">Import from Excel</button>} />}
apps/web/src/features/dev/UiGallery.jsx:192:      <Section title="Form primitives">
apps/web/src/features/dev/UiGallery.jsx:234:      <Section title="Option cards (Import method)">
apps/web/src/features/dev/UiGallery.jsx:236:          <OptionCard name="method" value="barcode" checked={method === 'barcode'} onChange={setMethod} badge="RECOMMENDED" icon={<Barcode size={36} />} title="Import From Barcode" text="Scan items to add them with their details." />
apps/web/src/features/dev/UiGallery.jsx:237:          <OptionCard name="method" value="excel" checked={method === 'excel'} onChange={setMethod} icon={<FileSpreadsheet size={36} />} title="Import From Excel" text="Upload a sheet of items." />
apps/web/src/features/dev/UiGallery.jsx:238:          <OptionCard name="method" value="library" checked={method === 'library'} onChange={setMethod} icon={<Library size={36} />} title="Import From Library" text="Pick from a ready list." />
apps/web/src/features/dev/UiGallery.jsx:242:      <Section title="Tabs, stepper, menu, promo, skeleton">
apps/web/src/features/dev/UiGallery.jsx:251:          <PromoCard icon={<Users size={24} />} title="Invite your accountant" text="Give your CA read-only access to reports." action={<button type="button" className="ui-btn ui-btn-primary ui-btn-sm">Invite</button>} />
apps/web/src/features/dev/UiGallery.jsx:255:      <Section title="Overlays">
apps/web/src/features/dev/UiGallery.jsx:262:        <Modal open={modal} onClose={() => setModal(false)} title="Add Party" footer={<><button type="button" className="ui-btn ui-btn-secondary" onClick={() => setModal(false)}>Cancel</button><button type="button" className="ui-btn ui-btn-primary" onClick={() => setModal(false)}>Save</button></>}>
apps/web/src/features/dev/UiGallery.jsx:267:        <Modal open={dirtyModal} onClose={() => setDirtyModal(false)} dirty title="Edit Item" size="sm">
apps/web/src/features/dev/UiGallery.jsx:270:        <Drawer open={drawer} onClose={() => setDrawer(false)} title="Ravi Traders">
apps/web/src/features/dev/UiGallery.jsx:276:      <Section title="LinesGrid with LivePreview">
apps/web/src/features/dev/UiGallery.jsx:299:      <Section title="Settings rows">
apps/web/src/features/dev/UiGallery.jsx:300:        <SettingsSection title="Invoice">
apps/web/src/features/dev/UiGallery.jsx:310:      <Section title="ReportShell">
apps/web/src/features/parties/PartyGroupsModal.jsx:141:            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => startRename(g)} aria-label={`Rename ${g.name}`}>
apps/web/src/features/parties/PartyGroupsModal.jsx:144:            <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => remove(g)} disabled={saving} aria-label={`Delete ${g.name}`}>
apps/web/src/features/parties/PartyGroupsModal.jsx:157:    <Modal open onClose={onClose} title="Party Groups" size="lg" dirty={dirty}>
apps/web/src/features/parties/PartyGroupsModal.jsx:165:          <SearchInput value={search} onChange={setSearch} placeholder="Search group" label="Search group" />
apps/web/src/features/parties/PartyGroupsModal.jsx:183:            title={search ? 'No group matches' : 'No party groups yet'}
apps/web/src/features/parties/PartyGroupsModal.jsx:190:        <div className="ui-card ui-card-pad" role="alertdialog" aria-label={`Delete ${removing.group.name}`} style={{ marginTop: 'var(--s-4)' }}>
apps/web/src/features/parties/PartyGroupsModal.jsx:196:              placeholder="Choose a group"
apps/web/src/features/parties/PartyGroupsModal.jsx:237:                placeholder="None"
apps/web/src/features/parties/ClientModal.jsx:122:          <button type="button" className="icon-btn" onClick={onClose} title="Close"><X size={18} /></button>
apps/web/src/features/parties/ClientModal.jsx:126:            <label className="form-label">Client / Business Name *</label>
apps/web/src/features/parties/ClientModal.jsx:127:            <input type="text" className="form-input" value={form.name} onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))} placeholder="e.g. Acme Corp" />
apps/web/src/features/parties/ClientModal.jsx:137:            <label className="form-label">Address</label>
apps/web/src/features/parties/ClientModal.jsx:138:            <input type="text" className="form-input" value={form.address} onChange={e => setForm(prev => ({ ...prev, address: e.target.value }))} placeholder="Street address, locality" />
apps/web/src/features/parties/ClientModal.jsx:141:            <label className="form-label">Country</label>
apps/web/src/features/parties/ClientModal.jsx:154:            <label className="form-label">City</label>
apps/web/src/features/parties/ClientModal.jsx:155:            <input type="text" className="form-input" value={form.city} onChange={e => setForm(prev => ({ ...prev, city: e.target.value }))} placeholder="e.g. Mumbai" />
apps/web/src/features/parties/ClientModal.jsx:158:            <label className="form-label">{cc.postalLabel}</label>
apps/web/src/features/parties/ClientModal.jsx:159:            <input type="text" className="form-input" value={form.pin} onChange={e => setForm(prev => ({ ...prev, pin: e.target.value }))} placeholder={cc.postalLabel} />
apps/web/src/features/parties/ClientModal.jsx:162:            <label className="form-label">{cc.stateLabel}</label>
apps/web/src/features/parties/ClientModal.jsx:169:              <input type="text" className="form-input" value={form.state} onChange={e => setForm(prev => ({ ...prev, state: e.target.value }))} placeholder={cc.stateLabel} />
apps/web/src/features/parties/ClientModal.jsx:173:            <label className="form-label">{cc.taxIdLabel}</label>
apps/web/src/features/parties/ClientModal.jsx:179:              placeholder={cc.taxIdPlaceholder} maxLength={20} />
apps/web/src/features/parties/ClientModal.jsx:183:            <label className="form-label">Email</label>
apps/web/src/features/parties/ClientModal.jsx:184:            <input type="email" className="form-input" value={form.email} onChange={e => setForm(prev => ({ ...prev, email: e.target.value }))} placeholder="client@example.com" />
apps/web/src/features/parties/ClientModal.jsx:187:            <label className="form-label">Phone</label>
apps/web/src/features/parties/ClientModal.jsx:188:            <input type="tel" className="form-input" value={form.phone} onChange={e => setForm(prev => ({ ...prev, phone: e.target.value }))} placeholder="+91 98765 43210" />
apps/web/src/features/parties/ClientModal.jsx:194:                <label className="form-label" htmlFor="client-credit-limit">Credit limit (₹)</label>
apps/web/src/features/parties/ClientModal.jsx:201:                  }))} placeholder="No limit" />
apps/web/src/features/parties/ClientModal.jsx:204:                <label className="form-label" htmlFor="client-credit-mode">When over the limit</label>
apps/web/src/features/parties/ClientModal.jsx:218:            <label className="form-label" htmlFor="client-kind">Party type</label>
apps/web/src/features/parties/ClientModal.jsx:226:            <label className="form-label" htmlFor="client-opening">Opening balance{appSettings['party.openingRequired'] && !isEditing ? ' *' : ''}</label>
apps/web/src/features/parties/ClientModal.jsx:227:            <input id="client-opening" type="number" step="any" className="form-input" value={form.openingBalance} placeholder="0.00"
apps/web/src/features/parties/ClientModal.jsx:230:              title="What this party owed you before you started (positive). It counts in Party outstanding." />
apps/web/src/features/parties/ClientModal.jsx:235:              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
apps/web/src/features/parties/ClientModal.jsx:238:              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
apps/web/src/features/parties/ClientModal.jsx:246:              <label className="form-label">Rates for this party</label>
apps/web/src/features/parties/ClientModal.jsx:250:                  <input type="number" min="0" step="any" className="form-input" style={{ flex: 1 }} value={rate} aria-label="Rate"
apps/web/src/features/parties/ClientModal.jsx:252:                  <button type="button" className="icon-btn icon-btn-red" aria-label="Remove rate"
apps/web/src/features/parties/ClientModal.jsx:256:              <select className="form-input" value="" aria-label="Add an item rate"
apps/web/src/features/parties/ClientModal.jsx:266:              <label className="form-label">{f.label}</label>
apps/web/src/features/parties/ClientModal.jsx:273:              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
apps/web/src/features/parties/ClientModal.jsx:294:                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 3 }}>Preferred paper size</label>
apps/web/src/features/parties/ClientModal.jsx:305:                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 3 }}>Preferred currency</label>
apps/web/src/features/parties/ClientModal.jsx:319:              <label style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', cursor: 'pointer', marginTop: '0.2rem' }}>
apps/web/src/features/parties/ClientsView.jsx:735:          <HelpButton title="Clients — how to use" doc="clients">
apps/web/src/features/parties/ClientsView.jsx:748:          <button className="btn btn-secondary" onClick={() => downloadCsv(CLIENT_TEMPLATE, 'Clients-import-template.csv')} title="A CSV with the columns Import CSV reads, and two example rows">
apps/web/src/features/parties/ClientsView.jsx:774:          <input type="text" placeholder="Search clients..." value={search}
apps/web/src/features/parties/ClientsView.jsx:778:        <select className="form-input" style={{ width: 'auto', marginTop: 8 }} aria-label="Party type" value={kindFilter} onChange={e => setKindFilter(e.target.value)}>
apps/web/src/features/parties/ClientsView.jsx:864:                        title="Account statement: every invoice, credit note, payment, and running balance in one PDF">
apps/web/src/features/parties/ClientsView.jsx:870:                        title="Aging report: outstanding invoices bucketed by how overdue they are">
apps/web/src/features/parties/ClientsView.jsx:921:                          <thead>
apps/web/src/features/parties/ClientsView.jsx:923:                              <th>Date</th>
apps/web/src/features/parties/ClientsView.jsx:924:                              <th>Invoice No.</th>
apps/web/src/features/parties/ClientsView.jsx:925:                              <th>Type</th>
apps/web/src/features/parties/ClientsView.jsx:926:                              <th style={{ textAlign: 'right' }}>Amount</th>
apps/web/src/features/parties/ClientsView.jsx:927:                              <th>Status</th>
apps/web/src/features/parties/ClientsView.jsx:928:                              <th className="col-center">Actions</th>
apps/web/src/features/parties/ClientsView.jsx:949:                                      title={cancelled ? 'Undo the cancel from the Dashboard' : undefined}>
apps/web/src/features/parties/ClientsView.jsx:959:                                        <button className="icon-btn icon-btn-blue" onClick={() => onEdit(bill)} title="Edit Invoice">
apps/web/src/features/parties/ClientsView.jsx:963:                                      <button className="icon-btn icon-btn-blue" onClick={() => onDuplicate(bill)} title="Duplicate Invoice">
apps/web/src/features/parties/ClientsView.jsx:966:                                      <button className="icon-btn icon-btn-green" onClick={() => shareWhatsApp(bill)} title="WhatsApp">
apps/web/src/features/parties/ClientsView.jsx:969:                                      <button className="icon-btn icon-btn-blue" onClick={() => shareEmail(bill)} title="Email">
apps/web/src/features/parties/ClientsView.jsx:972:                                      <button className="icon-btn icon-btn-red" onClick={() => handleDeleteBill(bill.id)} title="Delete Invoice">
apps/web/src/features/parties/PartyGroupPicker.jsx:61:      placeholder="No group"
apps/web/src/features/parties/PartyOutstandingReport.jsx:48:          <select className="form-input" style={{ width: 'auto' }} value={mode} aria-label="Months"
apps/web/src/features/parties/PartyOutstandingReport.jsx:53:          <select className="form-input" style={{ width: 'auto' }} value={year} aria-label="Year" onChange={(e) => setYear(Number(e.target.value))}>
apps/web/src/features/parties/PartyOutstandingReport.jsx:57:            <select className="form-input" style={{ width: 'auto' }} value={cur} aria-label="Currency" onChange={(e) => setCurrency(e.target.value)}>
apps/web/src/features/parties/PartyOutstandingReport.jsx:61:          <TableExport title={`Party outstanding ${periodLabel}`} filename={`Party-Outstanding-${periodLabel}`} landscape
apps/web/src/features/parties/PartyOutstandingReport.jsx:62:            subtitle={`${businessName ? `${businessName}, ` : ''}party outstanding, ${periodLabel} (${cur}), unpaid as on ${new Date().toLocaleDateString('en-IN')}`}
apps/web/src/features/parties/PartyOutstandingReport.jsx:74:            <thead>
apps/web/src/features/parties/PartyOutstandingReport.jsx:75:              <tr>{heads.map((h, i) => <th key={h} style={i === 0 ? pin('left') : i === last + 1 ? { ...num, ...pin('right') } : num}>{i === last + 1 ? `Total (${cur})` : h}</th>)}</tr>
apps/web/src/features/filing/Itr4Page.jsx:129:    <section className="glass-panel p-4" aria-label="Taxpayer details">
apps/web/src/features/filing/Itr4Page.jsx:301:    <section className="glass-panel p-4" aria-label="Return inputs">
apps/web/src/features/filing/Itr4Page.jsx:464:              <thead>
apps/web/src/features/filing/Itr4Page.jsx:466:                  <th>Due</th>
apps/web/src/features/filing/Itr4Page.jsx:467:                  <th>Cumulative</th>
apps/web/src/features/filing/Itr4Page.jsx:468:                  <th>Paid by then</th>
apps/web/src/features/filing/Itr4Page.jsx:469:                  <th>Short</th>
apps/web/src/features/filing/Itr4Page.jsx:470:                  <th />
apps/web/src/features/filing/Itr4Page.jsx:517:            <thead>
apps/web/src/features/filing/Itr4Page.jsx:519:                <th>Date</th>
apps/web/src/features/filing/Itr4Page.jsx:520:                <th>BSR</th>
apps/web/src/features/filing/Itr4Page.jsx:521:                <th>Serial</th>
apps/web/src/features/filing/Itr4Page.jsx:522:                <th>Amount</th>
apps/web/src/features/filing/Itr4Page.jsx:523:                <th>Kind</th>
apps/web/src/features/filing/Itr4Page.jsx:524:                <th />
apps/web/src/features/filing/Itr4Page.jsx:630:    <section className="glass-panel p-4" aria-label="AIS and TIS">
apps/web/src/features/filing/Itr4Page.jsx:636:      <input type="file" accept=".csv,.json,.txt" onChange={pick} aria-label="AIS or TIS file" />
apps/web/src/features/filing/Itr4Page.jsx:763:    <section className="glass-panel p-4" aria-label="Build the file">
apps/web/src/features/filing/Itr4Page.jsx:866:        title="ITR-4 (Sugam)"
apps/web/src/features/filing/Itr4Page.jsx:867:        subtitle={
apps/web/src/features/filing/Itr4Page.jsx:877:              aria-label="Financial year"
apps/web/src/features/filing/EditLogPage.jsx:64:        title="Edit Log"
apps/web/src/features/filing/EditLogPage.jsx:65:        subtitle="Every change to your books with who made it and when. It is kept by the database and can not be edited, deleted or switched off (Companies Act audit trail)."
apps/web/src/features/filing/EditLogPage.jsx:69:        <select className="ui-select" style={{ width: 'auto' }} aria-label="Record" value={filter.table} onChange={set('table')}>
apps/web/src/features/filing/EditLogPage.jsx:73:        <select className="ui-select" style={{ width: 'auto' }} aria-label="Action" value={filter.action} onChange={set('action')}>
apps/web/src/features/filing/EditLogPage.jsx:79:        <label className="ui-help" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>From <input className="ui-input" type="date" value={filter.from} onChange={set('from')} /></label>
apps/web/src/features/filing/EditLogPage.jsx:80:        <label className="ui-help" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>To <input className="ui-input" type="date" value={filter.to} onChange={set('to')} /></label>
apps/web/src/features/filing/EditLogPage.jsx:84:        : rows.length === 0 ? <EmptyState title="Nothing in this range" hint="Change the filters, or the dates." />
apps/web/src/features/filing/EditLogPage.jsx:89:                <thead><tr><th>When</th><th>Record</th><th>What</th><th>By</th><th>Details</th></tr></thead>
apps/web/src/features/filing/ReturnRegister.jsx:140:      title="Return Register"
apps/web/src/features/filing/ReturnRegister.jsx:141:      subtitle="Every return of the year, ready to upload, with the CA's review and the ARN once filed"
apps/web/src/features/filing/ReturnRegister.jsx:145:            <select className="ui-select" aria-label="Business" value={businessId} onChange={(e) => setBusinessId(e.target.value)}>
apps/web/src/features/filing/ReturnRegister.jsx:149:          <select className="ui-select" aria-label="Financial year" value={fy} onChange={(e) => setFy(Number(e.target.value))}>
apps/web/src/features/filing/ReturnRegister.jsx:157:              <button type="button" className="btn btn-secondary" disabled={!!building || !businessId} onClick={prepareGstr9} title="The annual return, worked out from this year's filed GSTR-1 and GSTR-3B">
apps/web/src/features/filing/ReturnRegister.jsx:160:              <button type="button" className="btn btn-secondary" disabled={!!building || !businessId} onClick={prepareGstr9c} title="Reconcile the year's books with GSTR-9 (self-certified)">
apps/web/src/features/filing/ReturnRegister.jsx:172:  if (!businessId) return <div className="dashboard-container">{header}<EmptyState title="No business yet" hint="Set up your business first." /></div>;
apps/web/src/features/filing/ReturnRegister.jsx:177:        <EmptyState title="Add your GSTIN" hint="Returns are prepared for a GST registration. Add the GSTIN in Settings › Business." action={<Link className="btn btn-primary" to="/settings/business">Open business settings</Link>} />
apps/web/src/features/filing/ReturnRegister.jsx:184:      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }} aria-label="Summary">
apps/web/src/features/filing/ReturnRegister.jsx:204:          <thead>
apps/web/src/features/filing/ReturnRegister.jsx:206:              <th>Return</th>
apps/web/src/features/filing/ReturnRegister.jsx:207:              <th>Due</th>
apps/web/src/features/filing/ReturnRegister.jsx:208:              <th>Status</th>
apps/web/src/features/filing/ReturnRegister.jsx:209:              <th>ARN / filed on</th>
apps/web/src/features/filing/ReturnRegister.jsx:210:              <th aria-label="Action" />
apps/web/src/features/filing/ReturnRegister.jsx:224:                      {r.lateFee?.fee > 0 && <div className="ui-help" title={`${r.lateFee.days} days late; capped at ₹${r.lateFee.cap}. Interest at 18% a year is extra on tax paid late in cash.`}>Late fee about ₹{r.lateFee.fee}</div>}
apps/web/src/features/filing/ReturnRegister.jsx:236:                      <button type="button" className="btn btn-secondary" style={{ padding: '0.25rem 0.6rem', fontSize: '0.8rem' }} disabled={!!building || !can('filing:prepare')} onClick={() => prepareGst(r)} title="Build it from your books on the server">
apps/web/src/features/filing/Itr3Page.jsx:124:    <section className="glass-panel p-4" aria-label="Business and return">
apps/web/src/features/filing/Itr3Page.jsx:147:            placeholder="Choose the nearest"
apps/web/src/features/filing/Itr3Page.jsx:413:      <section className="glass-panel p-4" aria-label="Books">
apps/web/src/features/filing/Itr3Page.jsx:421:    <section className="glass-panel p-4" aria-label="Books">
apps/web/src/features/filing/Itr3Page.jsx:538:    <section className="glass-panel p-4" aria-label="Build the file">
apps/web/src/features/filing/Itr3Page.jsx:629:        title="ITR-3 (business income)"
apps/web/src/features/filing/Itr3Page.jsx:630:        subtitle={
apps/web/src/features/filing/Itr3Page.jsx:643:              aria-label="Financial year"
apps/web/src/features/filing/FilingPackPage.jsx:109:      title={needsArn ? 'Record as filed' : 'Record IMS actions as done'}
apps/web/src/features/filing/FilingPackPage.jsx:123:          <input className="ui-input" value={arn} onChange={(e) => setArn(e.target.value)} maxLength={15} autoFocus placeholder="AA3310261234567" style={{ textTransform: 'uppercase', fontFamily: 'monospace' }} />
apps/web/src/features/filing/FilingPackPage.jsx:234:        title={title}
apps/web/src/features/filing/FilingPackPage.jsx:269:              <button className="btn btn-secondary" onClick={comparePortal} disabled={busy} title="Check the pack against the figures the portal auto-filled">Compare with portal</button>
apps/web/src/features/filing/FilingPackPage.jsx:295:        <StepList steps={steps} title="Upload it on the portal" />
apps/web/src/features/filing/FilingPackPage.jsx:319:                    <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
apps/web/src/features/filing/FilingPackPage.jsx:355:            <textarea className="ui-input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Comment for the owner, the accountant or the CA" aria-label="Comment" style={{ flex: 1 }} />
apps/web/src/features/filing/PracticePage.jsx:75:      title="CA Dashboard"
apps/web/src/features/filing/PracticePage.jsx:76:      subtitle="Every client where you are the CA: returns to review, to file, and overdue"
apps/web/src/features/filing/PracticePage.jsx:86:          title="No clients yet"
apps/web/src/features/filing/PracticePage.jsx:104:        <select className="ui-select" style={{ width: 'auto' }} aria-label="Show" value={filter} onChange={(e) => setFilter(e.target.value)}>
apps/web/src/features/filing/PracticePage.jsx:107:        <input className="ui-input" style={{ maxWidth: 280 }} placeholder="Search client, business or GSTIN" aria-label="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />
apps/web/src/features/filing/PracticePage.jsx:112:          <section key={c.orgId} className="glass-panel p-4" aria-label={c.orgName}>
apps/web/src/features/cashbank/CashBankWidgets.jsx:34:    <section aria-label="Cash and bank" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem', margin: '0.75rem 0' }}>
apps/web/src/features/cashbank/CashBankPage.jsx:45:      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: width }} role="dialog" aria-label={title}>
apps/web/src/features/cashbank/CashBankPage.jsx:52:const Field = ({ label, children }) => <div className="form-group"><label className="form-label">{label}</label>{children}</div>;
apps/web/src/features/cashbank/CashBankPage.jsx:73:      <input className="form-input" placeholder="Type why (recorded in the audit log)" value={value} onChange={(e) => onChange(e.target.value)} />
apps/web/src/features/cashbank/CashBankPage.jsx:98:  if (!businesses.length) return <EmptyState title="No business yet" hint="Create a business first." />;
apps/web/src/features/cashbank/CashBankPage.jsx:108:        title="Cash & Bank"
apps/web/src/features/cashbank/CashBankPage.jsx:109:        subtitle="Bank accounts, cash in hand, transfers, cheques and loans, straight from the books"
apps/web/src/features/cashbank/CashBankPage.jsx:113:              <select className="filter-select" value={businessId} onChange={(e) => { setBusinessId(e.target.value); setStatus(null); }} aria-label="Business">
apps/web/src/features/cashbank/CashBankPage.jsx:118:              <select className="filter-select" value="" onChange={(e) => e.target.value && navigate(`/reports/${e.target.value}`)} aria-label="Reports">
apps/web/src/features/cashbank/CashBankPage.jsx:128:        <EmptyState title="Cash & Bank needs the accounting ledger" hint="Balances come from the ledger. Turn it on in Accounting › Ledger setup first." action={<button className="btn btn-primary" onClick={() => navigate('/accounting/setup')}>Go to Ledger setup</button>} />
apps/web/src/features/cashbank/CashBankPage.jsx:152:              <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
apps/web/src/features/cashbank/CashBankPage.jsx:178:          <input type="date" className="form-input" style={{ width: 150 }} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} aria-label="From" />
apps/web/src/features/cashbank/CashBankPage.jsx:179:          <input type="date" className="form-input" style={{ width: 150 }} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} aria-label="To" />
apps/web/src/features/cashbank/CashBankPage.jsx:183:      {data.rows.length === 0 ? <EmptyState title="No transactions" hint="Nothing has gone in or out in this range." /> : (
apps/web/src/features/cashbank/CashBankPage.jsx:186:            <thead><tr><th>Date</th><th>Description</th><th>Party</th><th>Type</th><th style={right}>{data.account.kind === 'cash' ? 'Cash in' : 'Deposit'}</th><th style={right}>{data.account.kind === 'cash' ? 'Cash out' : 'Withdrawal'}</th><th style={right}>Running balance</th>{data.account.kind === 'bank' && <th>Rec</th>}</tr></thead>
apps/web/src/features/cashbank/CashBankPage.jsx:231:    <Dialog title={title} onClose={onClose}>
apps/web/src/features/cashbank/CashBankPage.jsx:236:              <label><input type="radio" checked={f.direction === 'increase'} onChange={() => setF({ ...f, direction: 'increase' })} /> Add money</label>
apps/web/src/features/cashbank/CashBankPage.jsx:237:              <label><input type="radio" checked={f.direction === 'reduce'} onChange={() => setF({ ...f, direction: 'reduce' })} /> Reduce money</label>
apps/web/src/features/cashbank/CashBankPage.jsx:263:        {kind === 'adjust' && <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={f.countAsIncome} onChange={(e) => setF({ ...f, countAsIncome: e.target.checked })} /> Count as income / loss (not an opening correction)</label>}
apps/web/src/features/cashbank/CashBankPage.jsx:294:    <Dialog title={initial?.id ? `Edit ${initial.label}` : 'Add Bank Account'} onClose={onClose} width={640}>
apps/web/src/features/cashbank/CashBankPage.jsx:296:        <Field label="Account display name *"><input className="form-input" value={f.label} onChange={(e) => set({ label: e.target.value })} placeholder="HDFC Current" /></Field>
apps/web/src/features/cashbank/CashBankPage.jsx:298:        <Field label="Bank name"><input className="form-input" value={f.bankName} placeholder={lookedUp} onChange={(e) => set({ bankName: e.target.value })} /></Field>
apps/web/src/features/cashbank/CashBankPage.jsx:303:            <input className="form-input" value={f.ifsc} onChange={(e) => { set({ ifsc: e.target.value.toUpperCase() }); setIfscInfo(null); }} placeholder="HDFC0000123" />
apps/web/src/features/cashbank/CashBankPage.jsx:310:        <Field label="UPI ID"><input className="form-input" value={f.upiId} onChange={(e) => set({ upiId: e.target.value })} placeholder="shop@hdfc" /></Field>
apps/web/src/features/cashbank/CashBankPage.jsx:315:        <label><input type="checkbox" checked={f.printOnInvoice} onChange={(e) => set({ printOnInvoice: e.target.checked })} /> Print bank details on invoices</label>
apps/web/src/features/cashbank/CashBankPage.jsx:316:        <label><input type="checkbox" checked={f.isDefault} onChange={(e) => set({ isDefault: e.target.checked })} /> Default for invoices</label>
apps/web/src/features/cashbank/CashBankPage.jsx:317:        <label><input type="checkbox" checked={f.isActive} onChange={(e) => set({ isActive: e.target.checked })} /> Active</label>
apps/web/src/features/cashbank/CashBankPage.jsx:346:        <label style={{ display: 'flex', gap: 6 }}><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show switched-off accounts</label>
apps/web/src/features/cashbank/CashBankPage.jsx:360:                <button className="icon-btn icon-btn-red" aria-label={`Delete ${b.label}`} onClick={() => remove(b)}><Trash2 size={14} /></button>
apps/web/src/features/cashbank/CashBankPage.jsx:373:      {rows.length === 0 && <EmptyState title="No bank accounts" hint="Add your bank accounts with their opening balance to see real balances." />}
apps/web/src/features/cashbank/CashBankPage.jsx:449:        <Dialog title="Day-end count" onClose={() => setModal(null)}>
apps/web/src/features/cashbank/CashBankPage.jsx:478:    <Dialog title={editing ? 'Edit transfer' : 'Transfer Money'} onClose={onClose}>
apps/web/src/features/cashbank/CashBankPage.jsx:508:        {rows.length === 0 ? <EmptyState title="No transfers" hint="Move money between Cash in Hand and your banks, like an ATM withdrawal or a cash deposit." /> : (
apps/web/src/features/cashbank/CashBankPage.jsx:510:            <thead><tr><th>Date</th><th>From</th><th>To</th><th>Reference</th><th style={right}>Amount</th><th style={right}>Charges</th><th /></tr></thead>
apps/web/src/features/cashbank/CashBankPage.jsx:513:                <td style={{ whiteSpace: 'nowrap' }}><Can do="cashbank:write"><button className="btn btn-secondary" style={small} onClick={() => setForm(t)}>Edit</button><button className="icon-btn icon-btn-red" aria-label="Delete transfer" onClick={() => remove(t)}><Trash2 size={14} /></button></Can></td></tr>
apps/web/src/features/cashbank/CashBankPage.jsx:560:        <select className="filter-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">All statuses</option>{Object.keys(CHEQUE_STATUS_TONE).map((s) => <option key={s} value={s}>{s}</option>)}</select>
apps/web/src/features/cashbank/CashBankPage.jsx:565:        {!rows ? <LoadingState /> : rows.length === 0 ? <EmptyState title="No cheques" hint="Cheques you receive or issue, from Add Cheque or a payment by cheque, appear here." /> : (
apps/web/src/features/cashbank/CashBankPage.jsx:568:              <thead><tr><th>Cheque no</th><th>Party</th><th>Bank account</th><th style={right}>Amount</th><th>Cheque date</th><th>Status</th><th>Action</th></tr></thead>
apps/web/src/features/cashbank/CashBankPage.jsx:572:                  <td title={`Valid till ${c.validTill}`}>{c.chequeDate}{c.postDated && <span className="field-hint"> (post-dated)</span>}{c.due && ' ⚠'}</td>
apps/web/src/features/cashbank/CashBankPage.jsx:593:        <Dialog title={direction === 'received' ? 'Add received cheque' : 'Add issued cheque'} onClose={() => setAdd(null)} width={640}>
apps/web/src/features/cashbank/CashBankPage.jsx:604:          <label style={{ display: 'flex', gap: 6, marginTop: 8 }}><input type="checkbox" checked={add.autoAllocate} onChange={(e) => setAdd({ ...add, autoAllocate: e.target.checked })} /> Apply to the oldest open {direction === 'received' ? 'invoices' : 'bills'} of this party</label>
apps/web/src/features/cashbank/CashBankPage.jsx:609:        <Dialog title={`§138 notice · cheque ${notice.cheque.number}`} onClose={() => setNotice(null)}>
apps/web/src/features/cashbank/CashBankPage.jsx:617:        <Dialog title={`${chequeButtons(act.cheque).find((b) => b.action === act.action)?.label} · cheque ${act.cheque.number}`} onClose={() => setAct(null)}>
apps/web/src/features/cashbank/CashBankPage.jsx:662:        {rows.length === 0 ? <EmptyState title="No loans" hint="Add a loan to see its schedule, pay EMIs and keep its balance in the books." /> : (
apps/web/src/features/cashbank/CashBankPage.jsx:664:            <thead><tr><th>Loan</th><th>Lender</th><th>Type</th><th style={right}>Principal</th><th style={right}>Rate</th><th style={right}>EMI</th><th style={right}>Outstanding</th><th>Next due</th><th /></tr></thead>
apps/web/src/features/cashbank/CashBankPage.jsx:676:        <Dialog title="Add Loan" onClose={() => setForm(null)} width={720}>
apps/web/src/features/cashbank/CashBankPage.jsx:678:            <Field label="Account name *"><input className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Term loan A" /></Field>
apps/web/src/features/cashbank/CashBankPage.jsx:685:            <Field label="Interest type"><div style={{ display: 'flex', gap: 12 }}><label><input type="radio" checked={form.interestType === 'reducing'} onChange={() => setForm({ ...form, interestType: 'reducing' })} /> Reducing</label><label><input type="radio" checked={form.interestType === 'flat'} onChange={() => setForm({ ...form, interestType: 'flat' })} /> Flat</label></div></Field>
apps/web/src/features/cashbank/CashBankPage.jsx:693:            {form.lenderType !== 'bank' && <Field label="Lender PAN"><input className="form-input" value={form.lenderPan} onChange={(e) => setForm({ ...form, lenderPan: e.target.value.toUpperCase() })} placeholder="ABCDE1234F" maxLength={10} /></Field>}
apps/web/src/features/cashbank/CashBankPage.jsx:698:              <label><input type="checkbox" checked={form.tdsExempt} onChange={(e) => setForm({ ...form, tdsExempt: e.target.checked })} /> No TDS on this loan (Form 15G / 15H received, or we are not required to deduct)</label>
apps/web/src/features/cashbank/CashBankPage.jsx:765:            {loan.payments.length === 0 && <button className="icon-btn icon-btn-red" aria-label={`Delete ${loan.name}`} onClick={removeLoan}><Trash2 size={14} /></button>}
apps/web/src/features/cashbank/CashBankPage.jsx:773:            <thead><tr><th>Date</th><th>Particulars</th><th style={right}>Borrowed</th><th style={right}>Repaid</th><th style={right}>Outstanding</th></tr></thead>
apps/web/src/features/cashbank/CashBankPage.jsx:782:            <thead><tr><th>#</th><th>Due date</th><th style={right}>EMI</th><th style={right}>Principal</th><th style={right}>Interest</th><th style={right}>Balance</th><th>Status</th></tr></thead>
apps/web/src/features/cashbank/CashBankPage.jsx:793:            <thead><tr><th>Interest credited on</th><th style={right}>Interest</th><th style={right}>TDS kept</th><th>Notes</th><th /></tr></thead>
apps/web/src/features/cashbank/CashBankPage.jsx:796:                <td><Can do="cashbank:write"><button className="icon-btn icon-btn-red" aria-label="Delete interest credit" onClick={() => removeCredit(cr)}><Trash2 size={14} /></button></Can></td></tr>
apps/web/src/features/cashbank/CashBankPage.jsx:802:        <Dialog title="Credit interest" onClose={() => setCredit(null)}>
apps/web/src/features/cashbank/CashBankPage.jsx:807:            <Field label="Notes"><input className="form-input" value={credit.notes} onChange={(e) => setCredit({ ...credit, notes: e.target.value })} placeholder="FY interest" /></Field>
apps/web/src/features/cashbank/CashBankPage.jsx:815:            <thead><tr><th>Date</th><th>Type</th><th style={right}>Principal</th><th style={right}>Interest</th><th style={right}>Charges</th><th style={right}>TDS</th><th /></tr></thead>
apps/web/src/features/cashbank/CashBankPage.jsx:818:                <td><Can do="cashbank:write"><button className="icon-btn icon-btn-red" aria-label="Delete payment" onClick={() => removePayment(p)}><Trash2 size={14} /></button></Can></td></tr>
apps/web/src/features/cashbank/CashBankPage.jsx:824:        <Dialog title={topup ? 'Increase Loan' : 'Make Payment'} onClose={() => setPay(null)}>
apps/web/src/features/cashbank/CashBankPage.jsx:905:  if (!banks.length) return <EmptyState title="No bank accounts" hint="Add a bank account first." />;
apps/web/src/features/cashbank/CashBankPage.jsx:911:        <select className="filter-select" value={bankId} onChange={(e) => { setBankId(e.target.value); setResult(null); setStmt(null); }} aria-label="Bank account">{banks.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</select>
apps/web/src/features/cashbank/CashBankPage.jsx:913:          <label className="btn btn-secondary" style={{ cursor: 'pointer' }}><Upload size={14} /> Upload statement (CSV / Excel)<input type="file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>
apps/web/src/features/cashbank/CashBankPage.jsx:915:        {result && <span style={{ marginLeft: 'auto' }}>Statement bal <input type="number" step="any" className="form-input" style={{ width: 140, display: 'inline-block' }} value={balance} onChange={(e) => setBalance(e.target.value)} aria-label="Statement balance" /> · Book bal <strong>{money(result.bookBalance)}</strong></span>}
apps/web/src/features/cashbank/CashBankPage.jsx:917:      {!result && <EmptyState title="Reconcile a statement" hint="Upload your bank's statement as CSV or Excel (.xlsx). Rows are matched to the books by amount and date (±3 days); a payment or cheque number in the description matches first. Bank charges, interest and cash deposits can be recorded straight from here." />}
apps/web/src/features/cashbank/CashBankPage.jsx:928:                    <td>{st === 'matched' && <input type="checkbox" checked={!!ticked[i]} onChange={(e) => setTicked({ ...ticked, [i]: e.target.checked })} aria-label={`Match row ${i + 1}`} />}</td>
apps/web/src/features/cashbank/CashBankPage.jsx:932:                        <select className="filter-select" style={{ maxWidth: 170 }} value="" aria-label={`Record row ${i + 1} as`} onChange={(e) => {
apps/web/src/features/cashbank/CashBankPage.jsx:961:          {difference !== 0 && <input className="form-input" style={{ flex: 1, minWidth: 220 }} placeholder="Reason to finish with a difference (required)" value={reason} onChange={(e) => setReason(e.target.value)} />}
apps/web/src/features/items/BomDialog.jsx:67:    <Dialog title={`Bill of materials — ${item.name}`} onClose={onClose} width={680}>
apps/web/src/features/items/BomDialog.jsx:84:                <label className="form-label">Component {i === 0 ? '*' : ''}</label>
apps/web/src/features/items/BomDialog.jsx:92:                <label className="form-label">Qty {i === 0 ? '*' : ''}</label>
apps/web/src/features/items/BomDialog.jsx:96:                <label className="form-label" title="Extra material allowed for wastage, as a percent">Scrap %</label>
apps/web/src/features/items/BomDialog.jsx:100:                <label className="form-label">Note</label>
apps/web/src/features/items/BomDialog.jsx:104:                <button type="button" className="icon-btn icon-btn-red" title="Remove component" onClick={() => setLines((cur) => (cur.length > 1 ? cur.filter((_, j) => j !== i) : [blankLine()]))}>
apps/web/src/features/items/InventoryView.jsx:281:          <HelpButton title="Products — how to use" doc="products">
apps/web/src/features/items/InventoryView.jsx:293:            title="A CSV with the columns Import CSV reads, and two example rows">
apps/web/src/features/items/InventoryView.jsx:300:            title="Edit name, HSN, prices, GST %, unit and stock of many products at once">
apps/web/src/features/items/InventoryView.jsx:313:          <input type="text" placeholder="Search by name or HSN..." value={search}
apps/web/src/features/items/InventoryView.jsx:315:            title={bulkEdit ? 'Save or cancel the bulk edit first' : undefined} />
apps/web/src/features/items/InventoryView.jsx:316:          {search && <button className="icon-btn" onClick={() => setSearch('')} title="Clear search" aria-label="Clear search"><X size={14} /></button>}
apps/web/src/features/items/InventoryView.jsx:327:                <label className="form-label">Product / Service Name *</label>
apps/web/src/features/items/InventoryView.jsx:329:                  onChange={e => updateField('name', e.target.value)} placeholder="e.g. Web Development" />
apps/web/src/features/items/InventoryView.jsx:333:                  <label className="form-label">Type</label>
apps/web/src/features/items/InventoryView.jsx:342:                  <label className="form-label">Category</label>
apps/web/src/features/items/InventoryView.jsx:344:                    onChange={e => updateField('category', e.target.value)} placeholder="e.g. Electronics" />
apps/web/src/features/items/InventoryView.jsx:349:                  <label className="form-label">HSN / SAC Code</label>
apps/web/src/features/items/InventoryView.jsx:351:                    onChange={e => updateField('hsn', e.target.value)} placeholder="e.g. 998314" />
apps/web/src/features/items/InventoryView.jsx:359:                <label className="form-label">Purchase Price</label>
apps/web/src/features/items/InventoryView.jsx:362:                  placeholder="0.00" min="0" step="any"
apps/web/src/features/items/InventoryView.jsx:363:                  title="What you pay the supplier. Auto-fills on new Purchase Bills." />
apps/web/src/features/items/InventoryView.jsx:366:                <label className="form-label">Selling Price</label>
apps/web/src/features/items/InventoryView.jsx:369:                  placeholder="0.00" min="0" step="any"
apps/web/src/features/items/InventoryView.jsx:370:                  title="What you charge the customer. Auto-fills on new Invoices." />
apps/web/src/features/items/InventoryView.jsx:374:                  <label className="form-label">GST %</label>
apps/web/src/features/items/InventoryView.jsx:376:                    onChange={e => updateField('taxPercent', e.target.value)} placeholder="18" min="0" max="100" />
apps/web/src/features/items/InventoryView.jsx:380:                <label className="form-label">Unit</label>
apps/web/src/features/items/InventoryView.jsx:391:                  <label className="form-label">Stock Quantity</label>
apps/web/src/features/items/InventoryView.jsx:393:                    onChange={e => updateField('stock', e.target.value)} placeholder="0" min="0" />
apps/web/src/features/items/InventoryView.jsx:398:                  <label className="form-label">Minimum stock</label>
apps/web/src/features/items/InventoryView.jsx:400:                    onChange={e => updateField('minStock', e.target.value)} placeholder="Alert at or below"
apps/web/src/features/items/InventoryView.jsx:401:                    title="This product shows as low at or below this level. Empty uses the shared alert level." />
apps/web/src/features/items/InventoryView.jsx:406:                  <label className="form-label">Description (optional)</label>
apps/web/src/features/items/InventoryView.jsx:408:                    onChange={e => updateField('description', e.target.value)} placeholder="Brief description..." />
apps/web/src/features/items/InventoryView.jsx:413:                  <label className="form-label">MRP</label>
apps/web/src/features/items/InventoryView.jsx:414:                  <input type="number" className="form-input" value={form.mrp} min="0" step="any" placeholder="0.00"
apps/web/src/features/items/InventoryView.jsx:415:                    onChange={e => updateField('mrp', e.target.value)} title="Maximum retail price printed on the pack" />
apps/web/src/features/items/InventoryView.jsx:421:                    <label className="form-label">Wholesale price</label>
apps/web/src/features/items/InventoryView.jsx:422:                    <input type="number" className="form-input" value={form.wholesalePrice} min="0" step="any" placeholder="0.00"
apps/web/src/features/items/InventoryView.jsx:426:                    <label className="form-label">Wholesale from quantity</label>
apps/web/src/features/items/InventoryView.jsx:427:                    <input type="number" className="form-input" value={form.wholesaleMinQty} min="0" step="any" placeholder="e.g. 10"
apps/web/src/features/items/InventoryView.jsx:429:                      title="A sale line at or above this quantity starts at the wholesale price" />
apps/web/src/features/items/InventoryView.jsx:435:                  <label className="form-label">Discount %</label>
apps/web/src/features/items/InventoryView.jsx:436:                  <input type="number" className="form-input" value={form.discountPercent} min="0" max="100" step="any" placeholder="0"
apps/web/src/features/items/InventoryView.jsx:437:                    onChange={e => updateField('discountPercent', e.target.value)} title="A new sale line for this item starts with this discount" />
apps/web/src/features/items/InventoryView.jsx:443:                    <label className="form-label">Secondary unit</label>
apps/web/src/features/items/InventoryView.jsx:451:                      <label className="form-label">1 {form.unit || 'unit'} = how many {form.altUnit}?</label>
apps/web/src/features/items/InventoryView.jsx:452:                      <input type="number" className="form-input" value={form.altFactor} min="0" step="any" placeholder="e.g. 12"
apps/web/src/features/items/InventoryView.jsx:460:                  <label className="form-label">Barcode</label>
apps/web/src/features/items/InventoryView.jsx:461:                  <input type="text" className="form-input" value={form.barcode} maxLength={40} placeholder="Scan or type"
apps/web/src/features/items/InventoryView.jsx:467:                  <label className="form-label">Name in a second language</label>
apps/web/src/features/items/InventoryView.jsx:469:                    onChange={e => updateField('regionalName', e.target.value)} title="Printed under the item name when Regional item names is on" />
apps/web/src/features/items/InventoryView.jsx:474:                  <label className="form-label">Picture</label>
apps/web/src/features/items/InventoryView.jsx:487:                  <label className="form-label">Opening batches</label>
apps/web/src/features/items/InventoryView.jsx:490:                      <input className="form-input" style={{ flex: 2, minWidth: 90 }} placeholder="Batch no." value={b.batchNo || ''} aria-label="Batch number"
apps/web/src/features/items/InventoryView.jsx:492:                      <input type="date" className="form-input" style={{ flex: 2, minWidth: 120 }} value={b.mfgDate || ''} aria-label="Manufactured on" title="Manufactured on"
apps/web/src/features/items/InventoryView.jsx:494:                      <input type="date" className="form-input" style={{ flex: 2, minWidth: 120 }} value={b.expDate || ''} aria-label="Expires on" title="Expires on"
apps/web/src/features/items/InventoryView.jsx:496:                      <input type="number" className="form-input" style={{ flex: 1, minWidth: 70 }} placeholder="Qty" min="0" step="any" value={b.qty ?? ''} aria-label="Batch quantity"
apps/web/src/features/items/InventoryView.jsx:498:                      <button type="button" className="icon-btn icon-btn-red" aria-label="Remove batch"
apps/web/src/features/items/InventoryView.jsx:510:                  <label className="form-label">Opening serial numbers</label>
apps/web/src/features/items/InventoryView.jsx:511:                  <textarea className="form-input" rows={3} value={form.serialsText} placeholder="One per line, or separated by commas"
apps/web/src/features/items/InventoryView.jsx:517:                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
apps/web/src/features/items/InventoryView.jsx:523:                  <label className="form-label">{f.label}</label>
apps/web/src/features/items/InventoryView.jsx:544:            <TableExport title="Products" filename="Products"
apps/web/src/features/items/InventoryView.jsx:562:              <thead>
apps/web/src/features/items/InventoryView.jsx:564:                  <th>Name</th>
apps/web/src/features/items/InventoryView.jsx:565:                  {show.hsn && <th>HSN/SAC</th>}
apps/web/src/features/items/InventoryView.jsx:566:                  <th>Rate</th>
apps/web/src/features/items/InventoryView.jsx:567:                  {extra.mrp && <th>MRP</th>}
apps/web/src/features/items/InventoryView.jsx:568:                  {show.tax && <th>GST %</th>}
apps/web/src/features/items/InventoryView.jsx:569:                  <th>Unit</th>
apps/web/src/features/items/InventoryView.jsx:570:                  {show.stock && <th>Stock</th>}
apps/web/src/features/items/InventoryView.jsx:571:                  <th className="col-center">Actions</th>
apps/web/src/features/items/InventoryView.jsx:577:                    <td className="font-medium" title={product.description || ''}>
apps/web/src/features/items/InventoryView.jsx:598:                          <button className="icon-btn icon-btn-blue" title="Bill of materials — what one unit is made of"
apps/web/src/features/items/InventoryView.jsx:604:                          <button className="icon-btn icon-btn-blue" title="Assemble — make from the bill of materials"
apps/web/src/features/items/InventoryView.jsx:609:                        <button className="icon-btn icon-btn-blue" onClick={() => openEdit(product)} title="Edit">
apps/web/src/features/items/InventoryView.jsx:612:                        <button className="icon-btn icon-btn-red" onClick={() => handleDelete(product.id)} title="Delete">
apps/web/src/features/items/StockReport.jsx:61:          <select className="form-input" style={{ width: 'auto' }} value={month} aria-label="Month" onChange={(e) => setMonth(e.target.value)}>
apps/web/src/features/items/StockReport.jsx:64:          <TableExport title={`Closing stock ${asOfLabel}`} filename={`Closing-stock-${asOf}`}
apps/web/src/features/items/StockReport.jsx:65:            subtitle={`${businessName ? `${businessName}, ` : ''}closing stock as on ${asOfLabel}, valued at purchase price`}
apps/web/src/features/items/StockReport.jsx:77:            <thead>
apps/web/src/features/items/StockReport.jsx:78:              <tr><th>Product</th><th>HSN/SAC</th><th>Unit</th><th style={num}>Closing qty</th><th style={num}>Rate</th><th style={num}>Value</th></tr>
apps/web/src/features/items/StockReport.jsx:87:                  <td style={num} title={r.atCost ? 'Purchase price' : 'No purchase price, so selling price'}>{amt(r.price)}{r.atCost ? '' : ' *'}</td>
apps/web/src/features/items/ProductBulkEdit.jsx:74:          <thead><tr>{FIELDS.map(([k, label]) => <th key={k}>{label}</th>)}</tr></thead>
apps/web/src/features/items/ProductBulkEdit.jsx:83:                        <select className="form-input" style={{ width: w, padding: '0.3rem' }} value={v || 'Nos'} aria-label={`${label} of ${p.name}`}
apps/web/src/features/items/ProductBulkEdit.jsx:89:                          aria-label={`${label} of ${p.name}`} onChange={(e) => setCell(p, k, e.target.value)} />
apps/web/src/features/assets/AssetsPage.jsx:98:    <section className="glass-panel p-4" aria-label="Asset register">
apps/web/src/features/assets/AssetsPage.jsx:107:          <thead>
apps/web/src/features/assets/AssetsPage.jsx:109:              <th>Asset</th>
apps/web/src/features/assets/AssetsPage.jsx:110:              <th>Income-tax block</th>
apps/web/src/features/assets/AssetsPage.jsx:111:              <th>Cost</th>
apps/web/src/features/assets/AssetsPage.jsx:112:              <th>Put to use</th>
apps/web/src/features/assets/AssetsPage.jsx:113:              <th>Status</th>
apps/web/src/features/assets/AssetsPage.jsx:114:              <th />
apps/web/src/features/assets/AssetsPage.jsx:156:        <div style={{ marginTop: 16 }} role="group" aria-label={`Sale of ${sale.name}`}>
apps/web/src/features/assets/AssetsPage.jsx:178:        <div style={{ marginTop: 16 }} role="group" aria-label="Asset details">
apps/web/src/features/assets/AssetsPage.jsx:246:    <section className="glass-panel p-4" aria-label="Depreciation">
apps/web/src/features/assets/AssetsPage.jsx:257:            <thead>
apps/web/src/features/assets/AssetsPage.jsx:259:                <th>Block</th>
apps/web/src/features/assets/AssetsPage.jsx:260:                <th>Opening</th>
apps/web/src/features/assets/AssetsPage.jsx:261:                <th>Added (180+ days)</th>
apps/web/src/features/assets/AssetsPage.jsx:262:                <th>Added (under 180)</th>
apps/web/src/features/assets/AssetsPage.jsx:263:                <th>Sold</th>
apps/web/src/features/assets/AssetsPage.jsx:264:                <th>Depreciation</th>
apps/web/src/features/assets/AssetsPage.jsx:265:                <th>Closing</th>
apps/web/src/features/assets/AssetsPage.jsx:266:                <th>Gain / loss on sale</th>
apps/web/src/features/assets/AssetsPage.jsx:304:          <thead>
apps/web/src/features/assets/AssetsPage.jsx:306:              <th>Asset</th>
apps/web/src/features/assets/AssetsPage.jsx:307:              <th>Charged this year</th>
apps/web/src/features/assets/AssetsPage.jsx:308:              <th>Charged to date</th>
apps/web/src/features/assets/AssetsPage.jsx:309:              <th>Net block</th>
apps/web/src/features/assets/AssetsPage.jsx:364:    <section className="glass-panel p-4" aria-label="Opening balances">
apps/web/src/features/assets/AssetsPage.jsx:371:          <thead>
apps/web/src/features/assets/AssetsPage.jsx:373:              <th>Year</th>
apps/web/src/features/assets/AssetsPage.jsx:374:              <th>Block</th>
apps/web/src/features/assets/AssetsPage.jsx:375:              <th>Written-down value</th>
apps/web/src/features/assets/AssetsPage.jsx:429:        title="Fixed Assets"
apps/web/src/features/assets/AssetsPage.jsx:430:        subtitle="Assets, their depreciation for the return and for the books"
apps/web/src/features/assets/AssetsPage.jsx:436:              aria-label="Financial year"
apps/web/src/features/billing/SubscriptionInvoice.jsx:26:      <article className="sub-invoice" aria-label={`Invoice ${inv.number}`}>
apps/web/src/features/billing/SubscriptionInvoice.jsx:40:        <section aria-label="Billed to">
apps/web/src/features/billing/SubscriptionInvoice.jsx:47:          <thead><tr><th>Description</th><th className="num">Taxable value</th></tr></thead>
apps/web/src/features/billing/PlanMatrix.jsx:18:        <thead>
apps/web/src/features/billing/PlanMatrix.jsx:20:            <th scope="col"><span className="sr-only">Feature</span></th>
apps/web/src/features/billing/PlanMatrix.jsx:24:                <th key={p.id} scope="col" className={currentPlan === p.id ? 'is-current' : ''}>
apps/web/src/features/billing/PlanMatrix.jsx:40:            <tr key={label}><th scope="row">{label}</th>{plans.map((p) => <td key={p.id}>{get(p)}</td>)}</tr>
apps/web/src/features/billing/PlanMatrix.jsx:43:            <tr key={label}><th scope="row">{label}</th>{plans.map((p) => <td key={p.id}><Check size={16} aria-label="Included" className="pm-yes" /></td>)}</tr>
apps/web/src/features/billing/PlanMatrix.jsx:47:              <th scope="row">{f.label}</th>
apps/web/src/features/billing/PlanMatrix.jsx:49:                ? <td key={p.id}><Check size={16} aria-label="Included" className="pm-yes" /></td>
apps/web/src/features/billing/PlanMatrix.jsx:50:                : <td key={p.id}><Minus size={16} aria-label="Not included" className="pm-no" /></td>))}
apps/web/src/features/billing/BillingPage.jsx:57:      <PageHeader icon="💳" title="Plan & billing" subtitle="Your plan, trial and usage" />
apps/web/src/features/billing/BillingPage.jsx:79:      <div role="radiogroup" aria-label="Billing period" style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
apps/web/src/features/billing/BillingPage.jsx:93:              <thead><tr><th>Invoice</th><th>Date</th><th>Plan</th><th className="num">Total</th><th /></tr></thead>
apps/web/src/features/billing/PlanChip.jsx:29:      <button type="button" className={`plan-chip plan-chip-${s.tone}`} title={s.chip} aria-label={`Your plan: ${s.chip}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)} title="Your plan">
apps/web/src/features/billing/PlanChip.jsx:33:        <div className="plan-pop" role="dialog" aria-label="Your plan">
apps/web/src/features/onboarding/FirstInvoiceGuide.jsx:42:        <ol className="setup-steps" aria-label="First invoice steps">
apps/web/src/features/onboarding/FirstInvoiceGuide.jsx:55:              <div className="form-group"><label className="form-label" htmlFor="fg-cname">Customer name</label><input id="fg-cname" className="form-input" autoFocus value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></div>
apps/web/src/features/onboarding/FirstInvoiceGuide.jsx:56:              <div className="form-group"><label className="form-label" htmlFor="fg-cphone">Phone (optional)</label><input id="fg-cphone" className="form-input" type="tel" value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} /></div>
apps/web/src/features/onboarding/FirstInvoiceGuide.jsx:66:              <div className="form-group auth-span2"><label className="form-label" htmlFor="fg-iname">Item or service name</label><input id="fg-iname" className="form-input" autoFocus value={i.name} onChange={(e) => setI({ ...i, name: e.target.value })} /></div>
apps/web/src/features/onboarding/FirstInvoiceGuide.jsx:67:              <div className="form-group"><label className="form-label" htmlFor="fg-iprice">Selling price (₹)</label><input id="fg-iprice" className="form-input" type="number" min="0" step="any" value={i.sellingPrice} onChange={(e) => setI({ ...i, sellingPrice: e.target.value })} /></div>
apps/web/src/features/onboarding/FirstInvoiceGuide.jsx:68:              <div className="form-group"><label className="form-label" htmlFor="fg-igst">GST %</label><input id="fg-igst" className="form-input" type="number" min="0" max="100" step="any" value={i.taxPercent} onChange={(e) => setI({ ...i, taxPercent: e.target.value })} /></div>
apps/web/src/features/onboarding/WelcomeGuide.jsx:177:                  <label className="form-label">Business Name *</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:179:                    placeholder="e.g. Sharma Consultants Pvt. Ltd." />
apps/web/src/features/onboarding/WelcomeGuide.jsx:183:                  <label className="form-label">Address</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:185:                    placeholder="e.g. 42, MG Road, Sector 15, Gurugram 122001" />
apps/web/src/features/onboarding/WelcomeGuide.jsx:190:                    <label className="form-label">{cc.stateLabel}</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:197:                      <input type="text" name="state" className="form-input" value={profile.state} onChange={handleChange} placeholder={cc.stateLabel} />
apps/web/src/features/onboarding/WelcomeGuide.jsx:202:                    <label className="form-label">{cc.taxIdLabel}</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:204:                      placeholder={cc.taxIdPlaceholder} maxLength={20} style={{ textTransform: 'uppercase' }} />
apps/web/src/features/onboarding/WelcomeGuide.jsx:211:                    <label className="form-label">PAN</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:213:                      placeholder="AAAAA1234A" maxLength={10} style={{ textTransform: 'uppercase' }} />
apps/web/src/features/onboarding/WelcomeGuide.jsx:216:                    <label className="form-label">Phone</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:218:                      placeholder="+91 98765 43210" />
apps/web/src/features/onboarding/WelcomeGuide.jsx:223:                  <label className="form-label">Email</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:225:                    placeholder="billing@yourbusiness.com" />
apps/web/src/features/onboarding/WelcomeGuide.jsx:242:                    <label className="form-label">Bank Name</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:244:                      placeholder="e.g. HDFC Bank" />
apps/web/src/features/onboarding/WelcomeGuide.jsx:247:                    <label className="form-label">Account Number</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:249:                      placeholder="e.g. 12345678901234" />
apps/web/src/features/onboarding/WelcomeGuide.jsx:255:                    <label className="form-label">{cc.bankLabel || 'IFSC Code'}</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:257:                      placeholder="e.g. HDFC0001234" style={{ textTransform: 'uppercase' }} />
apps/web/src/features/onboarding/WelcomeGuide.jsx:260:                    <label className="form-label">UPI ID</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:262:                      placeholder="e.g. business@upi" />
apps/web/src/features/onboarding/WelcomeGuide.jsx:269:                    <label className="form-label">Business Logo</label>
apps/web/src/features/onboarding/WelcomeGuide.jsx:278:                    <label className="form-label">Digital Signature</label>
apps/web/src/features/onboarding/SetupWizard.jsx:107:          <button type="button" className="icon-btn" onClick={skip} title="Skip setup — I'll configure later"><X size={18} /></button>
apps/web/src/features/onboarding/SetupWizard.jsx:174:            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: 6 }}>Paper size</label>
apps/web/src/features/onboarding/SetupWizard.jsx:198:            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: 6 }}>Section label language</label>
apps/web/src/features/onboarding/SetupWizard.jsx:241:              <input type="file" accept=".json,application/json" aria-label="Backup file to import" onChange={importFile} disabled={importing} />
apps/web/src/features/onboarding/SetupWizard.jsx:268:                title={canFinish ? '' : 'Pick a business type, paper size, or language first — or use Skip.'}>
apps/web/src/features/recurring/RecurringInvoices.jsx:230:          <HelpButton title="Recurring invoices — how to use" doc="recurring">
apps/web/src/features/recurring/RecurringInvoices.jsx:272:                <label className="form-label">Quick Select Client</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:286:                <label className="form-label">Client Name *</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:290:                <label className="form-label">Client GSTIN</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:294:                <label className="form-label">Frequency</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:300:                <label className="form-label">Every</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:303:                  title="1 = every period. Monthly with 3 = every three months." />
apps/web/src/features/recurring/RecurringInvoices.jsx:306:                <label className="form-label">Next Due Date</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:310:                <label className="form-label">Stop</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:319:                  <label className="form-label">Stop after this date</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:325:                  <label className="form-label">Number of invoices</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:326:                  <input type="number" min="1" className="form-input" value={form.maxOccurrences} placeholder="e.g. 12"
apps/web/src/features/recurring/RecurringInvoices.jsx:331:                <label className="form-label">Invoice Type</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:343:                  <label className="form-label">Description</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:347:                  <label className="form-label">Qty</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:351:                  <label className="form-label">Rate</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:355:                  <label className="form-label">GST%</label>
apps/web/src/features/recurring/RecurringInvoices.jsx:360:                    <button className="icon-btn icon-btn-red" onClick={() => removeItem(idx)} title="Remove item" aria-label="Remove item"><X size={14} /></button>
apps/web/src/features/recurring/RecurringInvoices.jsx:389:              <thead>
apps/web/src/features/recurring/RecurringInvoices.jsx:391:                  <th>Client</th>
apps/web/src/features/recurring/RecurringInvoices.jsx:392:                  <th>Frequency</th>
apps/web/src/features/recurring/RecurringInvoices.jsx:393:                  <th>Type</th>
apps/web/src/features/recurring/RecurringInvoices.jsx:394:                  <th style={{ textAlign: 'right' }}>Amount</th>
apps/web/src/features/recurring/RecurringInvoices.jsx:395:                  <th>Next Due</th>
apps/web/src/features/recurring/RecurringInvoices.jsx:396:                  <th>Status</th>
apps/web/src/features/recurring/RecurringInvoices.jsx:397:                  <th className="col-center">Actions</th>
apps/web/src/features/recurring/RecurringInvoices.jsx:424:                          <button className="icon-btn icon-btn-green" onClick={() => generateNow(tpl)} title="Generate Now"><Play size={15} /></button>
apps/web/src/features/recurring/RecurringInvoices.jsx:425:                          <button className="icon-btn icon-btn-blue" onClick={() => toggleActive(tpl)} title={tpl.active !== false ? 'Pause' : 'Activate'}>
apps/web/src/features/recurring/RecurringInvoices.jsx:428:                          <button className="icon-btn icon-btn-blue" onClick={() => openEdit(tpl)} title="Edit"><Edit3 size={15} /></button>
apps/web/src/features/recurring/RecurringInvoices.jsx:429:                          <button className="icon-btn icon-btn-red" onClick={() => handleDelete(tpl.id)} title="Delete"><Trash2 size={15} /></button>
apps/web/src/features/reports/ReportPage.jsx:113:  if (state.kind === 'empty') return <EmptyState title={state.title} hint={state.hint} />;
apps/web/src/features/reports/ReportTools.jsx:31:        aria-label={title}
apps/web/src/features/reports/ReportTools.jsx:82:        aria-label={starred ? 'Remove from favourites' : 'Add to favourites'}
apps/web/src/features/reports/ReportTools.jsx:83:        title={starred ? 'Starred' : 'Star this report'}
apps/web/src/features/reports/ReportTools.jsx:91:          aria-label="Saved views"
apps/web/src/features/reports/ReportTools.jsx:121:              title="Every row, from the server"
apps/web/src/features/reports/ReportTools.jsx:137:        <Dialog title="Save this view" onClose={() => setDlg(null)}>
apps/web/src/features/reports/ReportTools.jsx:145:            placeholder="Name, e.g. Asha — this year"
apps/web/src/features/reports/ReportTools.jsx:159:                    aria-label={`Delete view ${v.name}`}
apps/web/src/features/reports/ReportTools.jsx:245:    <Dialog title="E-mail this report" onClose={onClose}>
apps/web/src/features/reports/ReportTools.jsx:252:          <label className="form-label">How often</label>
apps/web/src/features/reports/ReportTools.jsx:263:          <label className="form-label">To (e-mail addresses)</label>
apps/web/src/features/reports/ReportTools.jsx:268:            placeholder="owner@shop.in, ca@firm.in"
apps/web/src/features/reports/ReportTools.jsx:279:          <thead>
apps/web/src/features/reports/ReportTools.jsx:281:              <th>When</th>
apps/web/src/features/reports/ReportTools.jsx:282:              <th>To</th>
apps/web/src/features/reports/ReportTools.jsx:283:              <th>Last sent</th>
apps/web/src/features/reports/ReportTools.jsx:284:              <th />
apps/web/src/features/reports/ReportTools.jsx:313:                    aria-label="Delete schedule"
apps/web/src/features/reports/ReportsHub.jsx:90:        title="Reports"
apps/web/src/features/reports/ReportsHub.jsx:91:        subtitle="From the ledger and your documents. Every report filters, totals and exports to PDF, Excel and CSV."
apps/web/src/features/reports/ReportsHub.jsx:96:        placeholder="Search reports…"
apps/web/src/features/reports/ReportsHub.jsx:99:        aria-label="Search reports"
apps/web/src/features/reports/ReportsHub.jsx:105:              aria-label="Favourites"
apps/web/src/features/reports/ReportsHub.jsx:114:              aria-label="Recent"
apps/web/src/features/reports/ReportsHub.jsx:130:          <section key={g.id} className="glass-panel p-4" aria-label={g.label}>
apps/web/src/features/reports/ReportsHub.jsx:142:                        <span style={{ opacity: 0.55, flex: 1 }} title={why}>
apps/web/src/features/reports/ReportsHub.jsx:157:                          aria-label={`${starred ? 'Unstar' : 'Star'} ${r.title}`}
apps/web/src/features/reports/ReportsHub.jsx:171:        <section className="glass-panel p-4" aria-label="Analytics">
apps/web/src/features/reports/EwayRecorder.jsx:48:      <label style={{ minWidth: 220 }}>
apps/web/src/features/reports/EwayRecorder.jsx:63:      <label>
apps/web/src/features/reports/EwayRecorder.jsx:72:      <label>
apps/web/src/features/reports/EwayRecorder.jsx:79:          placeholder="TN09AB1234"
apps/web/src/features/reports/EwayRecorder.jsx:82:      <label>
apps/web/src/features/reports/EwayRecorder.jsx:91:      <label>
apps/web/src/features/reports/ReportsView.jsx:243:          <HelpButton title="Reports — how to use" doc="reports">
apps/web/src/features/reports/ReportsView.jsx:329:              <label className="form-label">Filter By</label>
apps/web/src/features/reports/ReportsView.jsx:341:                <label className="form-label">Fiscal Year</label>
apps/web/src/features/reports/ReportsView.jsx:357:                  <label className="form-label">Month</label>
apps/web/src/features/reports/ReportsView.jsx:371:                  <label className="form-label">Year</label>
apps/web/src/features/reports/ReportsView.jsx:388:                <label className="form-label">Currency</label>
apps/web/src/features/reports/ReportsView.jsx:584:                  title="Profit and loss by month"
apps/web/src/features/reports/ReportsView.jsx:586:                  subtitle={exportSubtitle('before tax, GST left out')}
apps/web/src/features/reports/ReportsView.jsx:605:                  <thead>
apps/web/src/features/reports/ReportsView.jsx:607:                      <th>Month</th>
apps/web/src/features/reports/ReportsView.jsx:608:                      <th style={{ textAlign: 'right' }}>Revenue</th>
apps/web/src/features/reports/ReportsView.jsx:609:                      <th style={{ textAlign: 'right' }}>Expenses</th>
apps/web/src/features/reports/ReportsView.jsx:610:                      <th style={{ textAlign: 'right' }}>Profit/Loss</th>
apps/web/src/features/reports/ReportsView.jsx:747:                placeholder="Filter by client name..."
apps/web/src/features/reports/ReportsView.jsx:765:                title="Outstanding receivables"
apps/web/src/features/reports/ReportsView.jsx:768:                subtitle={[businessName, `unpaid as on ${today.toLocaleDateString('en-IN')}`]
apps/web/src/features/reports/ReportsView.jsx:803:                  <thead>
apps/web/src/features/reports/ReportsView.jsx:805:                      <th>Client</th>
apps/web/src/features/reports/ReportsView.jsx:806:                      <th>Invoice No</th>
apps/web/src/features/reports/ReportsView.jsx:807:                      <th>Date</th>
apps/web/src/features/reports/ReportsView.jsx:808:                      <th>Due Date</th>
apps/web/src/features/reports/ReportsView.jsx:809:                      <th style={{ textAlign: 'right' }}>Amount</th>
apps/web/src/features/reports/ReportsView.jsx:810:                      <th style={{ textAlign: 'right' }}>Paid</th>
apps/web/src/features/reports/ReportsView.jsx:811:                      <th style={{ textAlign: 'right' }}>Outstanding</th>
apps/web/src/features/reports/ReportsView.jsx:812:                      <th style={{ textAlign: 'right' }}>Days Overdue</th>
apps/web/src/features/reports/ReportsView.jsx:939:                    <thead>
apps/web/src/features/reports/ReportsView.jsx:941:                        <th>Client</th>
apps/web/src/features/reports/ReportsView.jsx:942:                        <th style={{ textAlign: 'right' }}>Revenue</th>
apps/web/src/features/reports/ReportsView.jsx:943:                        <th style={{ textAlign: 'right' }}>Invoices</th>
apps/web/src/features/reports/ReportsView.jsx:969:                    <thead>
apps/web/src/features/reports/ReportsView.jsx:971:                        <th>Client</th>
apps/web/src/features/reports/ReportsView.jsx:972:                        <th style={{ textAlign: 'right' }}>Outstanding</th>
apps/web/src/features/reports/ReportsView.jsx:973:                        <th style={{ textAlign: 'right' }}>% Unpaid</th>
apps/web/src/features/reports/ReportsView.jsx:1010:                    title="Client analytics"
apps/web/src/features/reports/ReportsView.jsx:1012:                    subtitle={exportSubtitle()}
apps/web/src/features/reports/ReportsView.jsx:1035:                    <thead>
apps/web/src/features/reports/ReportsView.jsx:1037:                        <th>Client</th>
apps/web/src/features/reports/ReportsView.jsx:1038:                        <th style={{ textAlign: 'right' }}>Invoices</th>
apps/web/src/features/reports/ReportsView.jsx:1039:                        <th style={{ textAlign: 'right' }}>Revenue</th>
apps/web/src/features/reports/ReportsView.jsx:1040:                        <th style={{ textAlign: 'right' }}>Paid</th>
apps/web/src/features/reports/ReportsView.jsx:1041:                        <th style={{ textAlign: 'right' }}>Outstanding</th>
apps/web/src/features/reports/ReportsView.jsx:1042:                        <th>Last Invoice</th>
apps/web/src/features/reports/ReportsView.jsx:1144:                    <thead>
apps/web/src/features/reports/ReportsView.jsx:1146:                        <th>Product</th>
apps/web/src/features/reports/ReportsView.jsx:1147:                        <th style={{ textAlign: 'right' }}>Revenue</th>
apps/web/src/features/reports/ReportsView.jsx:1148:                        <th style={{ textAlign: 'right' }}>Qty sold</th>
apps/web/src/features/reports/ReportsView.jsx:1154:                          <td className="font-medium" title={p.hsn ? `HSN ${p.hsn}` : ''}>
apps/web/src/features/reports/ReportsView.jsx:1174:                    <thead>
apps/web/src/features/reports/ReportsView.jsx:1176:                        <th>Product</th>
apps/web/src/features/reports/ReportsView.jsx:1177:                        <th style={{ textAlign: 'right' }}>Qty sold</th>
apps/web/src/features/reports/ReportsView.jsx:1178:                        <th style={{ textAlign: 'right' }}>Txns</th>
apps/web/src/features/reports/ReportsView.jsx:1211:                    title="Product performance"
apps/web/src/features/reports/ReportsView.jsx:1213:                    subtitle={exportSubtitle('revenue before tax')}
apps/web/src/features/reports/ReportsView.jsx:1238:                    <thead>
apps/web/src/features/reports/ReportsView.jsx:1240:                        <th>Product</th>
apps/web/src/features/reports/ReportsView.jsx:1241:                        <th>HSN</th>
apps/web/src/features/reports/ReportsView.jsx:1242:                        <th style={{ textAlign: 'right' }}>Qty sold</th>
apps/web/src/features/reports/ReportsView.jsx:1243:                        <th style={{ textAlign: 'right' }}>Revenue</th>
apps/web/src/features/reports/ReportsView.jsx:1244:                        <th style={{ textAlign: 'right' }}>Avg rate</th>
apps/web/src/features/reports/ReportsView.jsx:1245:                        <th style={{ textAlign: 'right' }}>Txns</th>
apps/web/src/features/reports/ReportsView.jsx:1246:                        <th>Last sold</th>
apps/web/src/index.css:1663:   virtual page instead. Also repeat <thead> on each page via
apps/web/src/index.css:2600:   Replaces 5+ duplicated inline-styled <label> blocks. */
apps/web/src/components/ui/Menu.jsx:56:        aria-label={trigger && !triggerClassName ? undefined : label}
apps/web/src/components/ui/DataTable.jsx:108:        <td colSpan={colSpan}>{empty || <EmptyState title="Nothing here yet" />}</td>
apps/web/src/components/ui/DataTable.jsx:127:                aria-label="Select row"
apps/web/src/components/ui/DataTable.jsx:183:                aria-label={density === 'compact' ? 'Comfortable rows' : 'Compact rows'}
apps/web/src/components/ui/DataTable.jsx:184:                title={density === 'compact' ? 'Comfortable rows' : 'Compact rows'}
apps/web/src/components/ui/DataTable.jsx:190:            {exportable && <ExportMenu title={exportable.title || exportable.filename} filename={exportable.filename} headers={shown.map((c) => (typeof c.header === 'string' ? c.header : c.id))} getRows={exportRows} />}
apps/web/src/components/ui/DataTable.jsx:207:          <thead>
apps/web/src/components/ui/DataTable.jsx:210:                <th scope="col" className="ui-col-check">
apps/web/src/components/ui/DataTable.jsx:213:                    aria-label="Select all rows"
apps/web/src/components/ui/DataTable.jsx:224:                  <th key={c.id} scope="col" className={alignClass(c)} aria-sort={ariaSort} style={c.width ? { width: c.width } : undefined}>
apps/web/src/components/ui/DataTable.jsx:237:                <th scope="col" className="ui-col-menu">
apps/web/src/components/ui/DataTable.jsx:264:              <label className="ui-help">
apps/web/src/components/ui/DataTable.jsx:275:            <button type="button" className="ui-icon-btn" aria-label="Previous page" disabled={!pagination.onPrev || pagination.hasPrev === false} onClick={pagination.onPrev}>
apps/web/src/components/ui/DataTable.jsx:278:            <button type="button" className="ui-icon-btn" aria-label="Next page" disabled={!pagination.cursor || !pagination.onNext} onClick={() => pagination.onNext(pagination.cursor)}>
apps/web/src/components/ui/UpgradeSheet.tsx:15:      <div className="modal-content glass-panel" role="dialog" aria-label={info.locked ? 'Choose a plan' : 'Upgrade your plan'} onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420, padding: '1.5rem' }}>
apps/web/src/components/ui/UpgradeSheet.tsx:16:        <button className="icon-btn" style={{ float: 'right' }} onClick={() => setInfo(null)} title="Close"><X size={18} /></button>
apps/web/src/components/ui/Display.jsx:35:    <span className="ui-badge" data-tone={tone} aria-label={label}>
apps/web/src/components/ui/Display.jsx:89:    <label className="ui-option-card" data-checked={checked}>
apps/web/src/components/ui/LinesGrid.jsx:122:          <thead>
apps/web/src/components/ui/LinesGrid.jsx:124:              <th scope="col" style={{ width: 36 }}>
apps/web/src/components/ui/LinesGrid.jsx:128:                <th key={c} scope="col" style={{ textAlign: NUMERIC.has(c) || c === 'amount' ? 'right' : undefined, width: c === 'item' ? undefined : c === 'itc' ? 48 : 96 }}>
apps/web/src/components/ui/LinesGrid.jsx:132:              <th scope="col" style={{ width: 40 }}>
apps/web/src/components/ui/LinesGrid.jsx:151:                  <button type="button" className="ui-icon-btn" aria-label={`Remove line ${row + 1}`} tabIndex={-1} onClick={() => removeRow(row)}>
apps/web/src/components/ui/AttachmentField.jsx:25:      <label className="form-label">{label}</label>
apps/web/src/components/ui/AttachmentField.jsx:33:            <button type="button" className="icon-btn icon-btn-red" aria-label="Remove attachment" onClick={() => onChange(null)}><X size={14} /></button>
apps/web/src/components/ui/AttachmentField.jsx:41:        <input ref={input} type="file" accept={accept} hidden onChange={pick} aria-label={label} />
apps/web/src/components/ui/Can.tsx:25:    <span className="can-locked" title={`Your role (${role ?? 'viewer'}) can not do this`} aria-disabled="true">
apps/web/src/components/ui/Modal.jsx:70:            <button type="button" className="ui-icon-btn ui-modal-x" onClick={requestClose} aria-label="Close">
apps/web/src/components/ui/Modal.jsx:95:          <button type="button" className="ui-icon-btn ui-modal-x" onClick={requestClose} aria-label="Close">
apps/web/src/components/ui/ReportShell.jsx:130:        title={def.title}
apps/web/src/components/ui/ReportShell.jsx:137:                title={def.title}
apps/web/src/components/ui/ReportShell.jsx:138:                subtitle={subtitle}
apps/web/src/components/ui/ReportShell.jsx:168:                aria-label={f.label}
apps/web/src/components/ui/LockedFeature.jsx:16:      <div className="glass-panel p-6" role="region" aria-label={`${label} is locked`} style={{ textAlign: 'center' }}>
apps/web/src/components/ui/Tabs.jsx:19:    <div className="ui-tabs" role="tablist" aria-label={ariaLabel}>
apps/web/src/components/ui/Tabs.jsx:70:            <span className="ui-step-num">{state === 'done' ? <Check size={14} aria-label="done" /> : i + 1}</span>
apps/web/src/components/ui/IndiaInputs.jsx:71:            title={onLookup ? 'Fill name and address from the GST portal' : 'Lookup is not set up yet'}
apps/web/src/components/ui/HelpButton.jsx:31:      <button type="button" className="icon-btn" title="How to use this section"
apps/web/src/components/ui/HelpButton.jsx:43:              <button className="icon-btn" onClick={() => setOpen(false)} title="Close (Esc)"><X size={18} /></button>
apps/web/src/components/ui/ActionBar.jsx:8:    <div className="ui-action-bar" role="toolbar" aria-label="Form actions">
apps/web/src/components/ui/Combobox.jsx:101:        placeholder={placeholder}
apps/web/src/components/ui/LivePreview.jsx:52:        <aside className="ui-preview" aria-label={title}>
apps/web/src/components/ui/ConfirmModal.jsx:182:                  placeholder={modal.placeholder || ''}
apps/web/src/components/ui/DateInput.jsx:28:    <div className="ui-pop ui-cal" role="dialog" aria-label="Choose a date">
apps/web/src/components/ui/DateInput.jsx:30:        <button type="button" className="ui-icon-btn" onClick={() => move(-1)} aria-label="Previous month">
apps/web/src/components/ui/DateInput.jsx:36:        <button type="button" className="ui-icon-btn" onClick={() => move(1)} aria-label="Next month">
apps/web/src/components/ui/DateInput.jsx:57:              aria-label={isoToDisplay(iso)}
apps/web/src/components/ui/DateInput.jsx:113:        placeholder="dd-mm-yyyy"
apps/web/src/components/ui/DateInput.jsx:131:        <button type="button" className="ui-icon-btn" aria-label="Open calendar" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
apps/web/src/components/ui/FilterBar.jsx:24:      <input type="search" className="ui-input" aria-label={label} placeholder={placeholder} value={value ?? ''} onChange={(e) => onChange?.(e.target.value)} />
apps/web/src/components/ui/FilterBar.jsx:41:      <select className="ui-select" aria-label={label} value={current} onChange={(e) => pick(e.target.value)}>
apps/web/src/components/ui/FilterBar.jsx:51:            aria-label="From"
apps/web/src/components/ui/FilterBar.jsx:60:            aria-label="To"
apps/web/src/components/ui/FilterBar.jsx:79:        <div key={c.label} className="ui-chip" data-tone={c.tone} title={c.hint}>
apps/web/src/components/ui/SettingRow.jsx:18:          <label className="ui-setting-label" htmlFor={htmlFor}>
apps/web/src/components/ui/PageHeader.jsx:28:    <nav className="ui-crumbs" aria-label="Breadcrumb">
apps/web/src/components/ui/Field.jsx:23:        <label className="ui-label" htmlFor={fieldId}>
apps/web/src/components/ui/Field.jsx:131:    <label className="ui-check">
apps/web/src/components/ui/Field.jsx:140:    <label className="ui-switch">
apps/web/src/components/ui/Field.jsx:152:    <div className="ui-radio-cards" role="radiogroup" aria-label={ariaLabel}>
apps/web/src/components/ui/Field.jsx:154:        <label key={o.value} className="ui-radio-card" data-checked={value === o.value}>
apps/web/src/App.jsx:960:      title="Come back to the setup wizard — pick a business type, paper size, and language."
apps/web/src/App.jsx:1322:        title="Remind me later (re-shows in 14 days)"
apps/web/src/utils.js:496:// `<div title="a>b">`.
```
