# Free-GST-Billing-Software vs Vyapar

## Comparison, improvement priorities and production-scale assessment

29 December 2026 | Repository HEAD inspected: `6c67d94` | Status: static review, not a production certification

## Executive verdict

The project has a broad SaaS foundation and meaningful billing, inventory, accounting and tax code, but parity with Vyapar and readiness for 100,000 users are not demonstrated. Pursue a narrow, reliable billing release before adding every Vyapar feature. The highest priorities are transaction correctness, tenant isolation, recoverability, compliance validation and measured capacity. Do not advertise 100,000-user readiness until the gates below pass in a production-like environment.

Vyapar's observed desktop UI exposes a wider, coherent set of transaction, report, print, utility and growth workflows. This is an interface comparison, not a claim that all Vyapar features were tested or that the project lacks each one. The expired Vyapar plan blocked creation of parties, sales, estimates and expenses; many controls were only seen. No transactions, messages or sync were performed.

## Evidence and limits

The project assessment is based on a read-only inventory and targeted inspection of first-party source, tests, configuration and documentation. It is not a line-by-line review of every file. Inventory: API source 111 files, API tests 44, web source 325, web tests 40, contracts 27, DB source 29, migrations 77, tax engine source 70 and tax tests 55. Third-party dependencies, generated artifacts and private records were excluded. No install, build, test suite, load test, deployed environment or real GST portal submission was run. Test names show intended coverage, not passing results.

Sources labelled "code" below are static observations; "UI" means a visible Vyapar control or description, not verified end-to-end behavior. Project docs are claims or plans, not implementation proof. The separate `Vyapar Desktop Investigation.txt` documents the read-only UI review and local metadata inspection in more detail. Vyapar's paid creation flows and server behavior remain unknown.

## Comparison by workflow

- **Sales and payments.** Vyapar UI lists invoices, quotations, proforma, payment-in, orders, challans, returns and POS; order/challan screens describe conversion to sale. The project has sales, invoices, payments and POS feature areas and API modules. `apps/api/src/modules/invoices.ts` includes cancellation handling for payment allocation, stock and ledger; `apps/api/test/sale.test.ts` names conversion, allocation, return, cash-limit and closed-period cases. Code and test names are not proof of parity or atomicity. Run the same create/edit/cancel/return/conversion and print scenarios on both products, including failure and concurrency cases.
- **Purchases and expenses.** Vyapar UI exposes purchase bills, payment-out, expenses, purchase orders and debit notes; add-expense was paywalled. Project purchase and expense areas and `purchases.ts` / `purchaseOrders.ts` exist. Validate purchase-to-stock-to-ledger, partial payments, returns and conversions; do not infer equality from module names.
- **Parties, items and stock.** Vyapar's visible item form includes product/service, HSN, unit, pricing, discounts and opening/minimum stock. Settings expose categories, barcode, batch, expiry and serial/IMEI options. Project has parties, items, catalog and godown areas, with API modules for items, lots and transfers. Field-level support, validation and stock behavior must be mapped and tested, especially negative stock, concurrent updates and imports.
- **Cash, bank and loans.** Vyapar shows bank, cash, cheque and loan sections, including a cash adjustment form and an EMI description. Project has cashbank, loans and payments modules. Compare reconciliation, adjustments, cheque lifecycle and loan schedules with real expected ledger balances; visible controls alone do not establish Vyapar's calculations.
- **Reports and compliance.** Vyapar lists transaction, party, stock, GST, tax, expense and loan reports. Project has reports, GST returns, filing, TDS and income-tax areas and a tax engine. Report feature directories are not evidence of complete coverage. `docs/FEATURE_GAPS_2026-11.md` says some returns are worksheets and real portal upload was not demonstrated. Reconcile reports against ledger and source transactions, and obtain accountant and portal acceptance before calling a return filing-ready.
- **Print and settings.** Vyapar shows regular and thermal layouts, header, item-table, tax and footer options, plus transaction, party and item settings. Project has print and settings areas. Test PDF/thermal output, rounding, tax breakup, multilingual text and representative printers; make high-frequency settings discoverable without copying every toggle blindly.
- **Growth and integrations.** Vyapar UI lists Google Profile Manager, marketing, WhatsApp marketing and online store; access was paywalled and delivery was not tested. The project's `apps/web/src/features/grow` contains reminders and sharing components; a limited text search did not find those three Vyapar labels in web/API source. This is not proof the capabilities are absent. Prioritize integrations only after validating merchant demand, consent, reliability and provider limits.
- **Sync and deployment.** Vyapar visibly offers device sync, backup and restore; none was exercised. The project README identifies a Phase 0 SaaS migration and removed legacy installers/updater, while older marketing text still claims offline-first and installers. Treat offline/device sync as unverified for the current tree. `docs/DEPLOY_RAILWAY.md` describes one API/web service plus Postgres; this is a deployment recipe, not observed production topology.

## Current engineering signals

1. **Isolation design exists, but enforcement needs proof.** `packages/db/src/tenant.ts` uses a transaction-scoped `app_user` role and org/business/actor context with UUID validation. `apps/api/test/isolation.test.ts` names tenant and pooled-connection scenarios. Verify all routes, files, jobs, migrations and production roles, including denial across organizations and after pooled connection reuse. RLS design and test names are not a security audit.
2. **Background execution needs replica/failure testing.** `apps/api/src/server.ts` starts report, backup, trial-mail and messaging schedulers in the API process. A replica starts these too; this alone does not prove duplicate execution. `apps/api/src/reports/schedules.ts` locks the schedule row and rechecks its last period, a useful guard, but sends mail before recording the period while holding the transaction. A crash or partial recipient failure can cause retries after delivery, and slow network calls prolong the lock. Test this explicitly; use durable jobs/outbox, per-recipient idempotency, bounded retries and monitoring where appropriate.
3. **Some pagination is present.** Current `invoices.ts` uses `pageQuery/listPage`, a next cursor and filters. `workspacePaging.test.ts` and `indexes.test.ts` name cursor/filter and 50,000-invoice index scenarios, but were not run. The older `docs/AUDIT_2026-11.md` reported 36-44 calls per page and full collection loads at commit `b101b30`; that historical finding predates this HEAD and must be remeasured, not asserted as current throughout the app.
4. **Operations primitives are not a recovery plan.** `apps/api/src/app.ts` includes a DB-checking health endpoint, slow-request logging, compression and auth integration. `apps/api/src/modules/backups.ts` describes organization snapshots and owner restore with a safety snapshot. These do not establish alerting, production database point-in-time recovery, off-site copies, attachment coverage or a successful restore drill.
5. **Quality automation is configured, not verified here.** `.github/workflows/ci.yml` and `nightly.yml` list format, lint, typecheck, tests, build and Firefox browser scripts with Postgres. Check actual runs and branch protection; this review did not execute them. `docs/RELEASE_CHECKLIST.md` and parts of README refer to removed legacy distribution, so reconcile documentation with the current deployment.

## Prioritized plan

### P0 - Release blockers: before any real-money production pilot

- Define the supported product promise and pilot scope. Remove contradictory offline/installer claims, identify unsupported worksheets, and maintain a feature/status matrix with an owner and evidence link for each workflow.
- Prove accounting invariants: invoice totals and tax rounding, payment allocations, stock movement and balanced ledger must agree after create, edit, cancel, return and conversion. Add integration tests for rollback after each side effect, duplicate requests, concurrent edits and closed periods. Gate release on zero unexplained discrepancies in representative fixtures.
- Run cross-tenant authorization tests across API, reports, export, files, jobs and restore under the actual deployment DB role. Review auth/session expiry, role changes and revocation, secrets handling, dependency vulnerabilities and audit logs. Obtain an independent security review before scaling.
- Validate GST rules with a qualified Indian tax professional and current official specifications. Use versioned rules and golden fixtures for intra/inter-state, inclusive/exclusive, cess, returns, rounding and corrections. Demonstrate each claimed filing format against a current portal or approved sandbox; label unverified outputs as worksheets.
- Establish encrypted, independent database and attachment backups, point-in-time recovery, retention and access controls. Set RPO/RTO with business owners; restore to an isolated environment, reconcile invoices/ledger/files and time the drill. Application snapshots alone are not a substitute.
- Inspect real CI results, run tests/build on a clean environment, test migrations on a production-sized copy and rollback/forward-recovery path. Keep migration ownership single and deploys backwards-compatible. Verify no customer data is used in test fixtures.

### P1 - Controlled pilot and scaling foundation

- Instrument request counts, p50/p95/p99 latency, error rates, query timings, DB connections/locks, queue age, job retries, storage and business invariants. Add trace correlation, dashboards, alerts, runbooks and on-call ownership; avoid logging personal data or secrets.
- Profile every high-traffic list and dashboard with realistic tenant sizes. Apply cursor pagination, tenant-leading indexes where justified by query plans, bounded payloads and batched/aggregate queries. Confirm stable ordering and permissions; measure before and after. Do not assume the historical audit still applies.
- Separate or coordinate scheduled work across replicas. Make jobs durable and idempotent; test duplicate delivery, worker crash, retry, poison jobs, provider outage and backpressure. Avoid long network calls inside DB locks. Verify cache invalidation across instances and bound connection pools per replica.
- Build a merchant-focused parity checklist: onboarding, item/party import, sale and purchase, payment, return, stock, reporting, print and recovery. Run usability sessions against Vyapar's observable flows, including keyboard operation, accessibility, error messages and low-bandwidth behavior. Measure task completion and time, not just screen count.
- Roll out to a small opt-in cohort with support, incident response, feature flags, monitoring and an explicit rollback plan. Reconcile daily totals and investigate all dropped or duplicate transactions. Expand only after agreed error budgets and support targets are met.

### P2 - Differentiation after reliability

Add only demand-backed parity gaps such as advanced print controls, reports, bulk import, device workflows and integrations. For messaging/store integrations, test consent, delivery status, retries, rate limits and data access. Decide explicitly whether offline operation is a requirement; if so, design conflict resolution and recovery rather than reviving old README claims.

## 100,000-user capacity: make the target testable

"100,000 users" is ambiguous: registered accounts, monthly active users and simultaneous users require very different capacity. Agree on organizations, active users, peak concurrency, transaction mix, data retention, tenant skew and geography first. As an illustrative planning assumption only: 100,000 registered accounts, 10% simultaneously active at peak, and one API request per active user every 30 seconds imply about 333 requests/second on average at peak; a 3x burst is about 1,000 requests/second. Neither figure is measured capacity. If 100,000 simultaneous users is the requirement, model and test it separately.

Create synthetic, anonymized datasets with many small tenants and a few very large tenants, years of invoices, attachments and skewed hot accounts. Use a production-like multi-replica topology and realistic mix of login, list/search, invoice write, payment, report, export and jobs. Run baseline, ramp, burst, sustained soak, large-tenant, recovery and dependency-failure tests. Record environment, dataset, workload, versions, cost, errors, p95/p99 latency, saturation and query plans. Check ledger/stock/payment invariants after every run; a fast but incorrect system fails.

Proposed pilot targets for stakeholder agreement, not observed results: 99.9% monthly availability for core billing; p95 under 500 ms for ordinary API reads and under 1 s for invoice writes at the agreed peak, excluding large reports; less than 0.1% server errors; zero cross-tenant leaks or unexplained duplicate/lost financial transactions. Define separate asynchronous report/export targets, RPO/RTO and recovery time. Repeat tests with headroom, one replica unavailable and a database failover; document bottlenecks and cost per active tenant. A single 50,000-row test is not a 100,000-user capacity test.

## Decision gates and next actions

1. **Now:** agree pilot scope and the meaning of 100,000; assign owners to P0 gates. Capture a reproducible current build and CI result.
2. **Before pilot:** pass core financial, isolation, tax, backup/restore and migration gates; document remaining limitations and support escalation. A qualified reviewer signs off tax claims and an independent reviewer signs off security.
3. **Before broad rollout:** complete the workload tests and failure drills above, set and meet SLOs over the pilot, demonstrate safe multi-replica jobs and recovery, and publish a capacity/cost report. If any gate fails, fix and rerun rather than extrapolating.
4. **For parity:** obtain authorized access to Vyapar's currently blocked workflows and execute a shared fixture-based comparison. Track each item as observed, implemented, tested or missing; do not mark a feature complete based on a menu or filename.

## Evidence index

- Product and architecture: `README.md`, `docs/DEVELOPMENT.md`, `docs/DEPLOY_RAILWAY.md`; planning context only: `docs/VYAPAR_IMPLEMENTATION_PHASES.md`.
- Historical context, not current proof: `docs/AUDIT_2026-11.md` (commit `b101b30`); `docs/FEATURE_GAPS_2026-11.md`; `docs/RELEASE_CHECKLIST.md`.
- Static code: `apps/api/src/modules/invoices.ts`, `apps/api/src/server.ts`, `apps/api/src/reports/schedules.ts`, `apps/api/src/app.ts`, `apps/api/src/modules/backups.ts`, `packages/db/src/tenant.ts`, and feature directories under `apps/web/src/features`.
- Intended test and automation coverage: `apps/api/test/sale.test.ts`, `isolation.test.ts`, `workspacePaging.test.ts`, `indexes.test.ts`; `.github/workflows/ci.yml`, `.github/workflows/nightly.yml`. None was executed during this review.
- Vyapar: local desktop UI inspection on an expired plan and the separate Desktop investigation document. No source or server architecture inferred from local SQLite metadata.
