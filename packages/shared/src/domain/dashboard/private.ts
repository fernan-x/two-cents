import { lineActuals } from '../tracking/actuals';
import type { DashboardInput, DashLine, DashStatus, DashTx, FiguresInput, OtherPart, PrivateFigures } from './types';

/**
 * What a line counts for in the projection (FR-008): the larger of planned and actual, or, once the
 * month is Closed, the actual when tracked and the planned amount otherwise.
 */
export function projectedOf(status: DashStatus, planned: bigint, actual: bigint | null): bigint {
  if (status === 'closed') return actual ?? planned;
  return actual !== null && actual > planned ? actual : planned;
}

function summarize(status: DashStatus, owner: string, lines: readonly DashLine[], txns: readonly DashTx[]): PrivateFigures {
  const own = new Set(lines.map((l) => l.id));
  const { byLine } = lineActuals(txns);
  const f: PrivateFigures = {
    membershipId: owner,
    planned: 0n,
    plannedTracked: 0n,
    actual: null,
    projected: 0n,
    saved: 0n,
    plannedSavings: 0n,
    expenseActual: 0n,
    spentAll: 0n,
    unplanned: 0n,
    lineCount: lines.length,
    notTrackedCount: 0,
    savingsNotTrackedCount: 0,
    otherParts: [],
  };
  for (const l of lines) {
    const actual = byLine.get(l.id)?.actual ?? null;
    f.planned += l.planned;
    f.projected += projectedOf(status, l.planned, actual);
    if (l.kind === 'savings') f.plannedSavings += l.planned;
    if (actual === null) {
      f.notTrackedCount += 1;
      if (l.kind === 'savings') f.savingsNotTrackedCount += 1;
      continue;
    }
    f.plannedTracked += l.planned;
    f.actual = (f.actual ?? 0n) + actual;
    if (l.kind === 'savings') f.saved += actual;
    else f.expenseActual += actual;
  }
  const others = new Map<string, OtherPart>();
  for (const t of txns) {
    f.spentAll += t.amount;
    if (!t.isPlanned) f.unplanned += t.amount;
    for (const p of t.parts) {
      if (p.lineId !== null && own.has(p.lineId)) continue;
      const personalOf = p.lineId === null && !t.isShared && t.payer.kind === 'member' ? t.payer.membershipId : null;
      const key = `${p.lineId ?? ''}|${personalOf ?? ''}`;
      const entry = others.get(key) ?? { lineId: p.lineId, amount: 0n, personalOf };
      entry.amount += p.amount;
      others.set(key, entry);
    }
  }
  f.otherParts = [...others.values()];
  return f;
}

/**
 * The input as `viewer` may see it: every other member's private lines, and every transaction with a
 * part on one, become {@link PrivateFigures}. `null` hides everyone's, for a shared summary (FR-028).
 * Figures computed from the result are identical to those of the full input.
 */
export function hidePrivate<T extends FiguresInput>(input: T, viewer: string | null): T {
  const hidden = input.lines.filter((l) => l.isPrivate && l.ownerMembershipId !== null && l.ownerMembershipId !== viewer);
  if (hidden.length === 0) return input;
  const ownerOf = new Map(hidden.map((l) => [l.id, l.ownerMembershipId!]));
  const txnsOf = new Map<string, DashTx[]>();
  const txns: DashTx[] = [];
  for (const t of input.txns) {
    const part = t.parts.find((p) => p.lineId !== null && ownerOf.has(p.lineId));
    if (!part) {
      txns.push(t);
      continue;
    }
    const owner = ownerOf.get(part.lineId!)!;
    txnsOf.set(owner, [...(txnsOf.get(owner) ?? []), t]);
  }
  const owners = [...new Set(ownerOf.values())];
  const result = {
    ...input,
    lines: input.lines.filter((l) => !ownerOf.has(l.id)),
    txns,
    privates: [
      ...input.privates,
      ...owners.map((o) =>
        summarize(
          input.status,
          o,
          hidden.filter((l) => l.ownerMembershipId === o),
          txnsOf.get(o) ?? [],
        ),
      ),
    ],
  };
  const expected = (input as Partial<DashboardInput>).expected;
  return expected ? { ...result, expected: expected.filter((e) => !ownerOf.has(e.lineId)) } : result;
}

/**
 * Transactions for line and unassigned totals: the visible ones, plus a stand-in for each part of a
 * hidden transaction that sits outside its private line. Never use it to list transactions.
 */
export function countedTxns(input: FiguresInput): DashTx[] {
  const standIns = input.privates.flatMap((f) =>
    f.otherParts.map(
      (p, i): DashTx => ({
        id: `private:${f.membershipId}:${i}`,
        label: '',
        date: '',
        amount: p.amount,
        payer: p.personalOf ? { kind: 'member', membershipId: p.personalOf } : { kind: 'joint' },
        method: 'transfer',
        isPlanned: true,
        isShared: p.personalOf === null,
        parts: p.lineId === null ? [] : [{ lineId: p.lineId, subItemId: null, amount: p.amount }],
      }),
    ),
  );
  return standIns.length ? [...input.txns, ...standIns] : [...input.txns];
}

/** Unassigned amounts paid by a member for themselves (FR-010), per member. */
export function personalUnassigned(txns: readonly DashTx[]): Map<string, bigint> {
  const out = new Map<string, bigint>();
  for (const t of txns) {
    if (t.isShared || t.payer.kind !== 'member') continue;
    const amount = t.parts.length === 0 ? t.amount : t.parts.reduce((s, p) => (p.lineId === null ? s + p.amount : s), 0n);
    if (amount !== 0n) out.set(t.payer.membershipId, (out.get(t.payer.membershipId) ?? 0n) + amount);
  }
  return out;
}
