import { createHmac, randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withTenant } from '@ledgora/db';
import { line, makeHarness, type Tenant } from './helpers.ts';
import type { BillingProvider } from '../src/billing/provider.ts';

let failCancel = false;
const fakeBilling: BillingProvider = {
  configured: true,
  async createSubscription({ plan, interval }) {
    return {
      id: `sub_${plan}_${interval}_${randomUUID().slice(0, 8)}`,
      checkoutUrl: 'https://rzp.io/i/stage0',
    };
  },
  async cancelSubscription() {
    if (failCancel) throw new Error('provider down');
  },
};

const h = makeHarness({ billing: fakeBilling });
const WHSEC = 'whsec_stage0_test';
h.env.RAZORPAY_WEBHOOK_SECRET = WHSEC;

const webhook = (body: unknown, eventId?: string) => {
  const raw = JSON.stringify(body);
  return h.app.request('/v1/billing/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-razorpay-signature': createHmac('sha256', WHSEC).update(raw).digest('hex'),
      ...(eventId ? { 'x-razorpay-event-id': eventId } : {}),
    },
    body: raw,
  });
};

let owner: Tenant;
let other: Tenant;
let customer: Tenant;

beforeAll(async () => {
  owner = await h.newTenant();
  other = await h.newTenant();
  customer = await h.newTenant();
  h.env.REQUIRE_EMAIL_VERIFICATION = true;
  h.env.PLATFORM_ADMIN_EMAILS = owner.email;
  await h.sql`update "user" set email_verified = true where email in (${owner.email}, ${other.email}, ${customer.email})`;
  await customer.call('POST', '/v1/billing/trial', { choice: 'trial' });
});
afterAll(() => h.close());

describe('Stage 0: isolation & security regressions', () => {
  it('blocks app_user from reading or writing public_catalogs', async () => {
    let causeMsg = '';
    try {
      await h.db.transaction(async (tx) => {
        await tx.execute(sql`set local role app_user`);
        return tx.execute(sql`select * from public_catalogs limit 1`);
      });
    } catch (e: any) {
      causeMsg = String(e?.cause?.message ?? e?.message ?? '');
    }
    expect(causeMsg).toMatch(/permission denied/i);
  });

  it('keeps audit_log append-only via trigger and app_user revocation', async () => {
    const rows = await withTenant(h.db, customer.orgId, (tx) =>
      tx.execute(sql`select id from audit_log limit 1`),
    );
    const id = (rows as unknown as { id: string }[])[0]?.id;
    expect(id).toBeTruthy();
    // Even the owner connection with tenant context hits the append-only trigger.
    let ownerErr = '';
    try {
      await h.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.org_id', ${customer.orgId}, true)`);
        await tx.execute(sql`update audit_log set action = 'tampered' where id = ${id}`);
      });
    } catch (e: any) {
      ownerErr = String(e?.cause?.message ?? e?.message ?? '');
    }
    expect(ownerErr).toMatch(/append-only/i);
    // app_user has UPDATE/DELETE revoked.
    let appErr = '';
    try {
      await withTenant(h.db, customer.orgId, (tx) =>
        tx.execute(sql`delete from audit_log where id = ${id}`),
      );
    } catch (e: any) {
      appErr = String(e?.cause?.message ?? e?.message ?? '');
    }
    expect(appErr).toMatch(/permission denied/i);
  });

  it('rejects files/upload-url pointing at another tenant ownerId', async () => {
    const res = await other.call('POST', '/v1/files/upload-url', {
      kind: 'logo',
      fileName: 'steal.png',
      contentType: 'image/png',
      sizeBytes: 100,
      ownerType: 'business',
      ownerId: customer.businessId,
    });
    expect(res.status).toBe(404);
  });

  it('rejects staff.userId referencing a user outside the organization', async () => {
    const me = (await other.call('GET', '/v1/me')).body;
    const res = await customer.call('POST', '/v1/staff', {
      name: 'Outside User',
      userId: me.user.id,
    });
    expect(res.status).toBe(422);
  });

  it('replays cached response for matching Idempotency-Key', async () => {
    const key = `idem-${randomUUID()}`;
    const first = await customer.call(
      'POST',
      '/v1/parties',
      { name: 'Idem Party', state: 'Tamil Nadu' },
      { 'idempotency-key': key },
    );
    const second = await customer.call(
      'POST',
      '/v1/parties',
      { name: 'Idem Party', state: 'Tamil Nadu' },
      { 'idempotency-key': key },
    );
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.id).toBe(first.body.id);
  });
});

describe('Stage 0: billing webhook & checkout regressions', () => {
  it('deduplicates billing_events and ignores out-of-order stale events', async () => {
    const t = await h.newTenant();
    await t.call('POST', '/v1/billing/trial', { choice: 'trial' });
    const co = await t.call('POST', '/v1/billing/checkout', { plan: 'silver', interval: 'month' });
    expect(co.status, co.text).toBe(200);
    const [sub] = await withTenant(
      h.db,
      t.orgId,
      (tx) =>
        tx.execute(sql`select provider_subscription_id from subscriptions limit 1`) as Promise<any>,
    );
    const subId = sub.provider_subscription_id;
    const baseTime = Math.floor(Date.now() / 1000);

    const ev1 = await webhook(
      {
        event: 'subscription.activated',
        created_at: baseTime,
        payload: {
          subscription: {
            entity: {
              id: subId,
              current_end: baseTime + 86400 * 30,
              notes: { orgId: t.orgId, plan: 'silver', interval: 'month' },
            },
          },
        },
      },
      `evt_${randomUUID()}`,
    );
    expect(ev1.status).toBe(200);
    expect((await ev1.json()).applied).toBe(true);

    // Duplicate event id is dropped.
    const dupId = `evt_dup_${randomUUID()}`;
    const d1 = await webhook(
      {
        event: 'subscription.charged',
        created_at: baseTime + 10,
        payload: {
          subscription: {
            entity: { id: subId, notes: { orgId: t.orgId, plan: 'silver', interval: 'month' } },
          },
          payment: { entity: { id: `pay_${randomUUID()}`, amount: 29900 } },
        },
      },
      dupId,
    );
    const d2 = await webhook(
      {
        event: 'subscription.charged',
        created_at: baseTime + 10,
        payload: {
          subscription: {
            entity: { id: subId, notes: { orgId: t.orgId, plan: 'silver', interval: 'month' } },
          },
          payment: { entity: { id: `pay_${randomUUID()}`, amount: 29900 } },
        },
      },
      dupId,
    );
    expect(d1.status).toBe(200);
    expect((await d2.json()).duplicate).toBe(true);

    // Older halted event MUST NOT regress active subscription.
    const stale = await webhook(
      {
        event: 'subscription.halted',
        created_at: baseTime - 60,
        payload: {
          subscription: {
            entity: { id: subId, notes: { orgId: t.orgId, plan: 'silver', interval: 'month' } },
          },
        },
      },
      `evt_stale_${randomUUID()}`,
    );
    expect((await stale.json()).applied).toBe(false);
    expect((await t.call('GET', '/v1/billing')).body.current.status).toBe('active');
  });

  it('preserves active providerSubscriptionId on unpaid checkout and keeps replacesSubscriptionId if old cancel fails', async () => {
    const t = await h.newTenant();
    await t.call('POST', '/v1/billing/trial', { choice: 'trial' });
    await t.call('POST', '/v1/billing/checkout', { plan: 'silver', interval: 'month' });
    const [s1] = await withTenant(
      h.db,
      t.orgId,
      (tx) =>
        tx.execute(sql`select provider_subscription_id from subscriptions limit 1`) as Promise<any>,
    );
    const activeId = s1.provider_subscription_id;
    await webhook(
      {
        event: 'subscription.activated',
        created_at: Math.floor(Date.now() / 1000),
        payload: {
          subscription: {
            entity: { id: activeId, notes: { orgId: t.orgId, plan: 'silver', interval: 'month' } },
          },
        },
      },
      `evt_act_${randomUUID()}`,
    );

    // Start upgrade checkout — must NOT overwrite provider_subscription_id yet.
    const up = await t.call('POST', '/v1/billing/checkout', { plan: 'gold', interval: 'year' });
    expect(up.status).toBe(200);
    const [s2] = await withTenant(
      h.db,
      t.orgId,
      (tx) =>
        tx.execute(
          sql`select provider_subscription_id, pending_provider_subscription_id, replaces_subscription_id from subscriptions limit 1`,
        ) as Promise<any>,
    );
    expect(s2.provider_subscription_id).toBe(activeId);
    expect(s2.pending_provider_subscription_id).toBeTruthy();
    expect(s2.replaces_subscription_id).toBe(activeId);

    // When old cancel fails during activation, replaces_subscription_id stays intact for retry.
    failCancel = true;
    try {
      await webhook(
        {
          event: 'subscription.activated',
          created_at: Math.floor(Date.now() / 1000) + 5,
          payload: {
            subscription: {
              entity: {
                id: s2.pending_provider_subscription_id,
                notes: { orgId: t.orgId, plan: 'gold', interval: 'year' },
              },
            },
          },
        },
        `evt_up_${randomUUID()}`,
      );
      const [s3] = await withTenant(
        h.db,
        t.orgId,
        (tx) =>
          tx.execute(
            sql`select provider_subscription_id, pending_provider_subscription_id, replaces_subscription_id from subscriptions limit 1`,
          ) as Promise<any>,
      );
      expect(s3.provider_subscription_id).toBe(s2.pending_provider_subscription_id);
      expect(s3.pending_provider_subscription_id).toBeNull();
      expect(s3.replaces_subscription_id).toBe(activeId);
    } finally {
      failCancel = false;
    }
  });
});

describe('Stage 0: platform operator RBAC, plans, suspension & support grants', () => {
  it('enforces operator role matrix, logs denials, handles suspend/restore conflicts & write-blocks', async () => {
    const sup = await h.newTenant();
    await h.sql`update "user" set email_verified = true where email = ${sup.email}`;
    const grant = await owner.call('POST', '/v1/platform/operators', {
      email: sup.email,
      role: 'support',
      reason: 'Stage 0 test',
    });
    expect(grant.status, grant.text).toBe(200);
    expect((await sup.call('GET', '/v1/me')).body.platformAdmin).toBe(true);

    // Support CANNOT create plans or suspend customers (403 + denial audit).
    expect(
      (
        await sup.call('POST', '/v1/platform/plans', {
          id: 'denied_plan',
          name: 'Denied',
          interval: 'month',
          priceMinor: 1000,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await sup.call('POST', `/v1/platform/customers/${customer.orgId}/suspend`, {
          reason: 'Not allowed',
        })
      ).status,
    ).toBe(403);

    // Owner creates draft plan, publishes it, cannot republish, can archive.
    const planId = `stage0_${randomUUID().slice(0, 6)}`;
    const pc = await owner.call('POST', '/v1/platform/plans', {
      id: planId,
      name: 'Stage0 Plan',
      interval: 'month',
      priceMinor: 19900,
      trialDays: 7,
    });
    expect(pc.status, pc.text).toBe(201);
    const verId = pc.body.version.id;
    expect(
      (await owner.call('POST', `/v1/platform/plans/versions/${verId}/publish`, {})).status,
    ).toBe(200);
    expect(
      (await owner.call('POST', `/v1/platform/plans/versions/${verId}/publish`, {})).status,
    ).toBe(409);
    expect(
      (await owner.call('POST', `/v1/platform/plans/versions/${verId}/archive`, {})).status,
    ).toBe(200);

    // Support opens case and requests access — stays 'requested' (never active without consent).
    const sc = await sup.call('POST', '/v1/platform/support', {
      orgId: customer.orgId,
      category: 'billing',
      subject: 'Invoice check',
    });
    expect(sc.status, sc.text).toBe(201);
    const req = await sup.call('POST', `/v1/platform/support/${sc.body.id}/request-access`, {
      scope: ['billing:read'],
      reason: 'Verify charge',
      hours: 2,
    });
    expect(req.status, req.text).toBe(200);
    expect(req.body.grant.state).toBe('requested');
    expect(
      (await sup.call('POST', `/v1/platform/support/${sc.body.id}/end-access`, {})).status,
    ).toBe(200);

    // Owner suspends customer with version check; writes are blocked with 403; stale version conflicts.
    const target = await h.newTenant();
    await target.call('POST', '/v1/billing/trial', { choice: 'trial' });
    const susp = await owner.call('POST', `/v1/platform/customers/${target.orgId}/suspend`, {
      reason: 'Chargeback review',
      version: 1,
    });
    expect(susp.status, susp.text).toBe(200);
    expect(
      (
        await owner.call('POST', `/v1/platform/customers/${target.orgId}/suspend`, {
          reason: 'Stale write',
          version: 1,
        })
      ).status,
    ).toBe(409);
    // Suspended customer write is blocked.
    const blocked = await target.call('POST', '/v1/parties', { name: 'Blocked Party' });
    expect(blocked.status).toBe(403);
    // Restore with new version.
    const rest = await owner.call('POST', `/v1/platform/customers/${target.orgId}/restore`, {
      reason: 'Cleared review',
      version: susp.body.version,
    });
    expect(rest.status, rest.text).toBe(200);
    expect((await target.call('POST', '/v1/parties', { name: 'Allowed Again' })).status).toBe(201);

    // Audit log recorded denials and mutations.
    const audit = await owner.call('GET', '/v1/platform/audit?limit=50');
    expect(audit.status).toBe(200);
    expect(audit.body.data.some((e: any) => e.outcome === 'denied')).toBe(true);
    expect(audit.body.data.some((e: any) => e.action === 'customer.suspend')).toBe(true);
  });
});

describe('Stage 0: financial core & godown regressions', () => {
  it('deducts invoice stock from selected non-default godown', async () => {
    const t = await h.newTenant();
    await t.call('POST', '/v1/billing/trial', { choice: 'trial' });
    const main = (await t.call('POST', '/v1/godowns', { name: 'Main WH', isDefault: true })).body;
    const alt = (await t.call('POST', '/v1/godowns', { name: 'Branch WH', isDefault: false })).body;
    const item = (await t.call('POST', '/v1/items', { name: 'Gadget', openingStock: 20 })).body;
    const tr = await t.call('POST', '/v1/godowns/transfers', {
      transferDate: '2026-10-01',
      fromGodownId: main.id,
      toGodownId: alt.id,
      lines: [{ itemId: item.id, quantity: 10 }],
    });
    expect(tr.status, tr.text).toBe(200);
    const inv = await t.call('POST', '/v1/invoices', {
      businessId: t.businessId,
      invoiceDate: '2026-10-02',
      items: [line({ itemId: item.id, quantity: 4, godownId: alt.id })],
    });
    expect(inv.status, inv.text).toBe(201);
    const altStock = (await t.call('GET', `/v1/godowns/stock?godownId=${alt.id}`)).body;
    const mainStock = (await t.call('GET', `/v1/godowns/stock?godownId=${main.id}`)).body;
    expect(altStock.find((r: any) => r.itemId === item.id).quantity).toBe(6);
    expect(mainStock.find((r: any) => r.itemId === item.id).quantity).toBe(10);
  });

  it('rejects cancelling an invoice in a locked period and hides cost on item PATCH/stock', async () => {
    const t = await h.newTenant();
    await t.call('POST', '/v1/billing/trial', { choice: 'trial' });
    const item = (
      await t.call('POST', '/v1/items', {
        name: 'Secret Cost',
        purchasePrice: 750,
        openingStock: 5,
      })
    ).body;
    const viewer = await h.addMember(t, 'biller');
    await t.call('PUT', '/v1/roles/biller', {
      permissions: ['item:read', 'item:write', 'stock:adjust'],
      hideCost: true,
    });
    const patched = await viewer.call('PATCH', `/v1/items/${item.id}`, { name: 'Renamed' });
    expect(patched.status, patched.text).toBe(200);
    expect(patched.body.purchasePrice).toBe(0);
    const stocked = await viewer.call('POST', `/v1/items/${item.id}/stock`, { quantity: 1 });
    expect(stocked.status, stocked.text).toBe(200);
    expect(stocked.body.purchasePrice).toBe(0);

    // Closed FY blocks invoice cancel.
    const inv = (
      await t.call('POST', '/v1/invoices', {
        businessId: t.businessId,
        invoiceDate: '2026-06-15',
        items: [line()],
      })
    ).body;
    const fy = (
      await t.call('GET', `/v1/financial-years?businessId=${t.businessId}`)
    ).body.data.find((y: any) => y.startDate <= '2026-06-15' && y.endDate >= '2026-06-15');
    if (fy) {
      await t.call('POST', `/v1/financial-years/${fy.id}/close`, {});
      const cancel = await t.call('POST', `/v1/invoices/${inv.id}/cancel`, { reason: 'Late' });
      expect(cancel.status).toBe(409);
    }
  });

  it('prevents concurrent duplicate POS clientKey invoices', async () => {
    const t = await h.newTenant();
    await t.call('POST', '/v1/billing/trial', { choice: 'trial' });
    const item = (await t.call('POST', '/v1/items', { name: 'POS Item', salePrice: 100 })).body;
    const clientKey = `pos-${randomUUID()}`;
    const body = {
      businessId: t.businessId,
      clientKey,
      lines: [{ itemId: item.id, name: item.name, quantity: 1, rate: 100, taxPercent: 0 }],
      tenders: [{ mode: 'cash', amount: 100 }],
    };
    const [r1, r2] = await Promise.all([
      t.call('POST', '/v1/pos/sales', body),
      t.call('POST', '/v1/pos/sales', body),
    ]);
    const okCount = [r1, r2].filter((r) => r.status === 200 || r.status === 201).length;
    expect(okCount).toBeGreaterThanOrEqual(1);
    const list = (await t.call('GET', `/v1/invoices?businessId=${t.businessId}`)).body.data;
    const matching = list.filter((x: any) => x.total === 100);
    expect(matching.length).toBe(1);
  });

  it('blocks non-owners from permanent trash deletion', async () => {
    const t = await h.newTenant();
    await t.call('POST', '/v1/billing/trial', { choice: 'trial' });
    const p = (await t.call('POST', '/v1/parties', { name: 'Temp Party' })).body;
    await t.call('DELETE', `/v1/parties/${p.id}`);
    const admin = await h.addMember(t, 'admin');
    expect((await admin.call('DELETE', `/v1/trash/${p.id}`)).status).toBe(403);
    expect((await t.call('DELETE', `/v1/trash/${p.id}`)).status).toBe(200);
  });
});
