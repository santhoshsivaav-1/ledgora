import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { schema, type Tx } from '@ledgora/db';
import {
  idParam,
  page,
  pageQuery,
  okBody,
  party,
  partyInput,
  partyListQuery,
  partyPatch,
  type Party,
} from '@ledgora/contracts';
import { descendantIds } from '@ledgora/tax-engine';
import { audit } from '../audit.ts';
import { AppError, notFound } from '../errors.ts';
import { listPage, stamps, type Registrar } from '../http.ts';
import { partyOutstanding } from './saleRules.ts';

const { parties, partyGroups, payments, paymentAllocations } = schema;

export const toParty = (r: typeof parties.$inferSelect): Party => ({
  id: r.id,
  kind: r.kind as Party['kind'],
  name: r.name,
  gstin: r.gstin,
  pan: r.pan,
  address: r.address,
  city: r.city,
  pin: r.pin,
  state: r.state,
  country: r.country,
  email: r.email,
  phone: r.phone,
  isSez: r.isSez,
  openingBalance: r.openingBalance,
  groupId: r.groupId,
  creditLimit: r.creditLimit,
  creditMode: r.creditMode as Party['creditMode'],
  doNotMessage: r.doNotMessage,
  msme: r.msme,
  msmeAgreedDays: r.msmeAgreedDays,
  extra: r.extra as Record<string, unknown>,
  ...stamps(r),
});

const values = <T extends { gstin?: string | null }>(i: T) => ({
  ...i,
  gstin: i.gstin === '' ? null : i.gstin,
});

/** The composite FK keeps a party inside its own organization's groups; this also keeps it out of trashed ones. */
async function checkGroup(tx: Tx, groupId: string | null | undefined) {
  if (!groupId) return;
  const [g] = await tx
    .select({ id: partyGroups.id })
    .from(partyGroups)
    .where(and(eq(partyGroups.id, groupId), isNull(partyGroups.deletedAt)));
  if (!g)
    throw new AppError('unprocessable', 'Party group not found', [
      { path: 'groupId', message: 'Party group not found' },
    ]);
}

/** P2-S4: a credit mode other than none needs a limit to check against. */
function checkCredit(mode: string | undefined, limit: number | null | undefined) {
  if (mode && mode !== 'none' && !(Number(limit) > 0))
    throw new AppError('unprocessable', 'Set a credit limit above zero for this credit mode', [
      { path: 'creditLimit', message: 'Set a credit limit above zero' },
    ]);
}

/** A group filter takes in its child groups too ("Retail" lists Retail > Chennai). */
async function groupAndChildren(tx: Tx, groupId: string) {
  const all = await tx
    .select({ id: partyGroups.id, name: partyGroups.name, parentId: partyGroups.parentId })
    .from(partyGroups)
    .where(isNull(partyGroups.deletedAt));
  return [groupId, ...descendantIds(all, groupId)];
}

export function partiesModule({ route }: Registrar) {
  route({
    method: 'get',
    path: '/v1/parties',
    tag: 'Parties',
    summary: 'List or search customers and suppliers',
    query: pageQuery.extend(partyListQuery.shape),
    response: page(party),
    handler: async ({ tx, query }) => {
      const res = await listPage(tx, parties, {
        ...query,
        searchColumns: [parties.name, parties.gstin, parties.phone, parties.email],
        where: and(
          query.kind
            ? inArray(parties.kind, query.kind === 'both' ? ['both'] : [query.kind, 'both'])
            : undefined,
          query.groupId
            ? inArray(parties.groupId, await groupAndChildren(tx, query.groupId))
            : undefined,
        ),
      });
      return { data: res.data.map(toParty), nextCursor: res.nextCursor };
    },
  });

  route({
    method: 'get',
    path: '/v1/parties/:id',
    tag: 'Parties',
    summary: 'One party',
    params: idParam,
    response: party,
    handler: async ({ tx, params }) => {
      const [row] = await tx
        .select()
        .from(parties)
        .where(and(eq(parties.id, params.id), isNull(parties.deletedAt)));
      if (!row) throw notFound('Party');
      return toParty(row);
    },
  });

  route({
    method: 'post',
    path: '/v1/parties',
    tag: 'Parties',
    summary: 'Create a party',
    body: partyInput,
    response: party,
    status: 201,
    handler: async ({ tx, orgId, body }) => {
      await checkGroup(tx, body.groupId);
      checkCredit(body.creditMode, body.creditLimit);
      const [row] = await tx
        .insert(parties)
        .values({ ...values(body), orgId })
        .returning();
      await audit(tx, orgId, 'party.create', 'party', row.id, { after: row });
      return toParty(row);
    },
  });

  route({
    method: 'patch',
    path: '/v1/parties/:id',
    tag: 'Parties',
    summary: 'Change a party',
    params: idParam,
    body: partyPatch,
    response: party,
    handler: async ({ tx, orgId, params, body }) => {
      const [before] = await tx
        .select()
        .from(parties)
        .where(and(eq(parties.id, params.id), isNull(parties.deletedAt)));
      if (!before) throw notFound('Party');
      await checkGroup(tx, body.groupId);
      checkCredit(
        body.creditMode ?? before.creditMode,
        body.creditLimit !== undefined ? body.creditLimit : before.creditLimit,
      );
      const [row] = await tx
        .update(parties)
        .set({ ...values(body), updatedAt: new Date() })
        .where(eq(parties.id, params.id))
        .returning();
      await audit(tx, orgId, 'party.update', 'party', row.id, { before, after: row });
      return toParty(row);
    },
  });

  route({
    method: 'delete',
    path: '/v1/parties/:id',
    tag: 'Parties',
    summary: 'Move a party to the trash',
    params: idParam,
    response: okBody,
    handler: async ({ tx, orgId, params }) => {
      const [row] = await tx
        .update(parties)
        .set({ deletedAt: new Date() })
        .where(and(eq(parties.id, params.id), isNull(parties.deletedAt)))
        .returning();
      if (!row) throw notFound('Party');
      await audit(tx, orgId, 'party.delete', 'party', row.id, { before: row });
      return { ok: true };
    },
  });

  route({
    method: 'get',
    path: '/v1/parties/:id/balance',
    tag: 'Parties',
    summary: 'What the party owes, and the credit it holds',
    params: idParam,
    response: z.object({ outstanding: z.number(), credit: z.number() }),
    handler: async ({ tx, params }) => {
      const [p] = await tx
        .select({ id: parties.id })
        .from(parties)
        .where(and(eq(parties.id, params.id), isNull(parties.deletedAt)));
      if (!p) throw notFound('Party');
      const netOutstanding = await partyOutstanding(tx, params.id);
      const [paid] = await tx
        .select({
          v: sql<number>`coalesce(sum(${payments.amount} + ${payments.discountAmount} + ${payments.tdsAmount}), 0)::float8`,
        })
        .from(payments)
        .where(
          and(
            eq(payments.partyId, params.id),
            eq(payments.direction, 'in'),
            isNull(payments.deletedAt),
          ),
        );
      const [alloc] = await tx
        .select({ v: sql<number>`coalesce(sum(${paymentAllocations.amount}), 0)::float8` })
        .from(paymentAllocations)
        .innerJoin(payments, eq(payments.id, paymentAllocations.paymentId))
        .where(
          and(
            eq(payments.partyId, params.id),
            eq(payments.direction, 'in'),
            isNull(payments.deletedAt),
            isNull(paymentAllocations.deletedAt),
          ),
        );
      const credit = Math.max(0, Math.round((paid.v - alloc.v) * 100) / 100);
      // Report gross unpaid outstanding and unapplied credit separately (so net = outstanding - credit === partyOutstanding).
      return {
        outstanding: Math.max(0, Math.round((netOutstanding + credit) * 100) / 100),
        credit,
      };
    },
  });
}
