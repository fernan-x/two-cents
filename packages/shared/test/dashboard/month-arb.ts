import fc from 'fast-check';
import type { DashboardInput, DashLine, DashTx } from '../../src/domain/dashboard/types';
import type { Group, Kind } from '../../src/domain/planning/types';

/** Random months for the dashboard properties: 1–6 members, 0–80 lines, 0–300 transactions. */
const cents = (max: number) => fc.integer({ min: 1, max }).map(BigInt);

export const monthArb = fc.record({
  closed: fc.boolean(),
  memberCount: fc.integer({ min: 1, max: 6 }),
  lines: fc.array(
    fc.record({
      group: fc.constantFrom<Group>('personal', 'recurring_shared', 'one_off_shared'),
      kind: fc.constantFrom<Kind>('expense', 'expense', 'savings'),
      planned: fc.oneof(fc.constant(0n), cents(1_000_000)),
      owner: fc.nat(5),
      isPrivate: fc.boolean(),
      envelope: fc.boolean(),
      category: fc.integer({ min: -1, max: 5 }),
      weights: fc.array(fc.integer({ min: 0, max: 5_000 }), { minLength: 6, maxLength: 6 }),
    }),
    { maxLength: 80 },
  ),
  txns: fc.array(
    fc.record({
      amount: cents(100_000),
      refund: fc.boolean(),
      payer: fc.integer({ min: -1, max: 5 }),
      shared: fc.boolean(),
      planned: fc.boolean(),
      day: fc.integer({ min: 1, max: 30 }),
      targets: fc.array(fc.integer({ min: -1, max: 200 }), { maxLength: 3 }),
    }),
    { maxLength: 300 },
  ),
  incomes: fc.array(fc.record({ who: fc.nat(5), amount: cents(1_000_000), counts: fc.boolean() }), { maxLength: 8 }),
});
export type RawMonth = typeof monthArb extends fc.Arbitrary<infer T> ? T : never;

export function buildMonth(raw: RawMonth): DashboardInput {
  const members = Array.from({ length: raw.memberCount }, (_, order) => ({ membershipId: `m${order}`, order }));
  const pick = (n: number) => members[n % members.length].membershipId;
  const lines: DashLine[] = raw.lines.map((l, i) => {
    const owner = l.group === 'personal' ? pick(l.owner) : null;
    const shares: Record<string, bigint> = {};
    if (owner) shares[owner] = l.planned;
    else {
      // Any split adding up to the planned total; the last member takes what is left.
      let left = l.planned;
      members.forEach((m, k) => {
        const v = k === members.length - 1 ? left : (left * BigInt(l.weights[k])) / 5_000n;
        shares[m.membershipId] = v;
        left -= v;
      });
    }
    return {
      id: `l${i}`,
      seriesId: `s${i}`,
      label: `SECRET-${i}`,
      kind: l.kind,
      group: l.group,
      planned: l.planned,
      shares,
      ownerMembershipId: owner,
      isPrivate: owner !== null && l.isPrivate,
      isEnvelope: l.envelope,
      subItems: [],
      categoryId: l.category < 0 ? null : `c${l.category}`,
    };
  });
  const txns: DashTx[] = raw.txns.map((t, i) => {
    const sign = t.refund ? -1n : 1n;
    // −1 = an unassigned part; personal parts of two owners never mix (spec 004 rule).
    let owner: string | null = null;
    const targets: (string | null)[] = [];
    for (const n of t.targets) {
      const line = n < 0 || lines.length === 0 ? null : lines[n % lines.length];
      if (line && targets.includes(line.id)) continue;
      if (line?.ownerMembershipId) {
        if (owner && owner !== line.ownerMembershipId) continue;
        owner = line.ownerMembershipId;
      }
      targets.push(line?.id ?? null);
    }
    const each = t.amount / BigInt(targets.length || 1);
    const usable = each > 0n ? targets : targets.slice(0, 1);
    const parts = usable.map((lineId, k) => ({
      lineId,
      subItemId: null,
      amount: sign * (k === 0 ? t.amount - (usable.length > 1 ? each * BigInt(usable.length - 1) : 0n) : each),
    }));
    return {
      id: `t${String(i).padStart(3, '0')}`,
      label: `SECRET-T${i}`,
      date: `2026-11-${String(t.day).padStart(2, '0')}`,
      amount: sign * t.amount,
      payer: t.payer < 0 ? { kind: 'joint' } : { kind: 'member', membershipId: pick(t.payer) },
      method: t.payer < 0 ? 'joint_card' : 'personal_card',
      isPlanned: t.planned,
      isShared: t.shared,
      parts,
    };
  });
  return {
    status: raw.closed ? 'closed' : 'active',
    today: '2026-11-16',
    members,
    incomes: raw.incomes.map((i, n) => ({ id: `i${n}`, label: null, membershipId: pick(i.who), amount: i.amount, counts: i.counts })),
    lines,
    privates: [],
    txns,
    balances: [],
    transfers: [],
    expected: [],
  };
}
