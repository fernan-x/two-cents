import type { Group } from '../planning/types';
import { lineActuals } from '../tracking/actuals';
import type { CategoryKind } from './analysis';
import { splitActual } from './figures';
import { countedTxns, projectedOf } from './private';
import type { DashLine, DashTx, FiguresInput, PrivateFigures } from './types';

type Side = 'planned' | 'actual';

/** A tappable amount of the dashboard (FR-011). */
export type Figure =
  | { type: 'income' }
  | { type: 'other_income' }
  | { type: 'planned' }
  | { type: 'spent' }
  | { type: 'left_over' }
  | { type: 'whats_left'; membershipId: string }
  | { type: 'transfer'; membershipId: string }
  | { type: 'personal_spent'; membershipId: string }
  | { type: 'group'; group: Group; side: Side }
  | { type: 'category'; kind: CategoryKind; categoryId: string | null; side: Side }
  | { type: 'unplanned' }
  | { type: 'savings'; side: 'planned' | 'saved'; membershipId: string | null };

export type BreakdownRow =
  | { kind: 'income'; id: string; label: string | null; membershipId: string; amount: bigint }
  | { kind: 'line'; id: string; label: string; ownerMembershipId: string | null; amount: bigint; basis: Side }
  | { kind: 'transaction'; id: string; label: string; date: string; amount: bigint }
  | { kind: 'private'; id: string; label: null; membershipId: string; amount: bigint };

export interface Breakdown {
  rows: BreakdownRow[];
  total: bigint;
}

/** The rows behind a figure; they add up to it exactly (SC-004). */
export function figureBreakdown(figure: Figure, input: FiguresInput): Breakdown {
  const { byLine } = lineActuals(countedTxns(input));
  const actualOf = (l: DashLine) => byLine.get(l.id)?.actual ?? null;
  const rows: BreakdownRow[] = [];

  const line = (l: DashLine, amount: bigint, basis: Side) =>
    rows.push({ kind: 'line', id: l.id, label: l.label, ownerMembershipId: l.ownerMembershipId, amount, basis });
  const incomes = (counts: boolean, membershipId?: string) => {
    for (const i of input.incomes)
      if (i.counts === counts && (membershipId === undefined || i.membershipId === membershipId))
        rows.push({ kind: 'income', id: i.id, label: i.label, membershipId: i.membershipId, amount: i.amount });
  };
  const hidden = (amountOf: (p: PrivateFigures) => bigint, membershipId?: string) => {
    for (const p of input.privates) {
      const amount = membershipId === undefined || p.membershipId === membershipId ? amountOf(p) : 0n;
      if (amount !== 0n)
        rows.push({ kind: 'private', id: `private:${p.membershipId}`, label: null, membershipId: p.membershipId, amount });
    }
  };
  const transaction = (t: DashTx, amount: bigint) => {
    if (amount !== 0n) rows.push({ kind: 'transaction', id: t.id, label: t.label, date: t.date, amount });
  };
  /** The part of a transaction on no line. */
  const loose = (t: DashTx) =>
    t.parts.length === 0 ? t.amount : t.parts.reduce((s, p) => (p.lineId === null ? s + p.amount : s), 0n);
  const looseHidden = (p: PrivateFigures) => p.otherParts.reduce((s, o) => (o.lineId === null ? s + o.amount : s), 0n);
  const actualLines = (keep: (l: DashLine) => boolean) => {
    for (const l of input.lines) {
      const actual = keep(l) ? actualOf(l) : null;
      if (actual !== null) line(l, actual, 'actual');
    }
  };
  const plannedLines = (keep: (l: DashLine) => boolean) => {
    for (const l of input.lines) if (keep(l)) line(l, l.planned, 'planned');
  };
  const shares = (membershipId: string, sign: bigint, keep: (l: DashLine) => boolean) => {
    for (const l of input.lines) {
      const share = keep(l) ? (l.shares[membershipId] ?? 0n) : 0n;
      if (share !== 0n) line(l, sign * share, 'planned');
    }
  };

  switch (figure.type) {
    case 'income':
      incomes(true);
      break;
    case 'other_income':
      incomes(false);
      break;
    case 'planned':
      plannedLines(() => true);
      hidden((p) => p.planned);
      break;
    case 'spent':
      actualLines(() => true);
      for (const t of input.txns) transaction(t, loose(t));
      hidden((p) => (p.actual ?? 0n) + looseHidden(p));
      break;
    case 'left_over':
      incomes(true);
      for (const l of input.lines) {
        const actual = actualOf(l);
        const amount = projectedOf(input.status, l.planned, actual);
        const usesActual = actual !== null && (input.status === 'closed' || actual > l.planned);
        line(l, -amount, usesActual ? 'actual' : 'planned');
      }
      for (const t of input.txns) transaction(t, -loose(t));
      hidden((p) => -p.projected - looseHidden(p));
      break;
    case 'whats_left':
      incomes(true, figure.membershipId);
      shares(figure.membershipId, -1n, () => true);
      hidden((p) => -p.planned, figure.membershipId);
      break;
    case 'transfer':
      shares(figure.membershipId, 1n, (l) => l.group !== 'personal');
      break;
    case 'personal_spent': {
      const id = figure.membershipId;
      actualLines((l) => l.ownerMembershipId === id && l.kind === 'expense');
      for (const t of input.txns) if (!t.isShared && t.payer.kind === 'member' && t.payer.membershipId === id) transaction(t, loose(t));
      // Another member's hidden transaction can hold a part that is this member's own spending.
      hidden(
        (p) =>
          (p.membershipId === id ? p.expenseActual : 0n) +
          p.otherParts.reduce((s, o) => (o.lineId === null && o.personalOf === id ? s + o.amount : s), 0n),
      );
      break;
    }
    case 'group': {
      const keep = (l: DashLine) => l.group === figure.group;
      if (figure.side === 'planned') plannedLines(keep);
      else actualLines(keep);
      if (figure.group === 'personal') hidden((p) => (figure.side === 'planned' ? p.planned : (p.actual ?? 0n)));
      break;
    }
    case 'category':
      if (figure.kind === 'private') hidden((p) => (figure.side === 'planned' ? p.planned : (p.actual ?? 0n)));
      else if (figure.kind === 'unassigned') {
        if (figure.side === 'planned') break;
        for (const t of input.txns) transaction(t, loose(t));
        hidden(looseHidden);
      } else {
        const keep = (l: DashLine) => l.categoryId === figure.categoryId;
        if (figure.side === 'planned') plannedLines(keep);
        else actualLines(keep);
      }
      break;
    case 'unplanned':
      for (const t of input.txns) if (!t.isPlanned) transaction(t, t.amount);
      hidden((p) => p.unplanned);
      break;
    case 'savings': {
      const id = figure.membershipId;
      const savings = (l: DashLine) => l.kind === 'savings';
      if (figure.side === 'planned') {
        if (id === null) plannedLines(savings);
        else shares(id, 1n, savings);
        hidden((p) => p.plannedSavings, id ?? undefined);
        break;
      }
      if (id === null) actualLines(savings);
      else
        for (const l of input.lines) {
          const actual = savings(l) ? actualOf(l) : null;
          if (actual === null) continue;
          const part = l.ownerMembershipId ? (l.ownerMembershipId === id ? actual : 0n) : (splitActual(actual, l.shares, input.members).get(id) ?? 0n);
          if (part !== 0n) line(l, part, 'actual');
        }
      hidden((p) => p.saved, id ?? undefined);
      break;
    }
  }
  return { rows, total: rows.reduce((s, r) => s + r.amount, 0n) };
}
