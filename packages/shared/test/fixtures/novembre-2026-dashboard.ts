import type { DashboardInput, DashIncome, DashLine, DashTx } from '../../src/domain/dashboard/types';
import { incomes, lines, members, FABIEN, MAELLE } from './novembre-2026';

export { FABIEN, MAELLE };

/** `Loyer` → `line:Loyer`; personal lines carry their owner: `line:Forfait mobile:maelle`. */
export const dashLines: DashLine[] = lines.map((l) => {
  const owner = l.group === 'personal' ? Object.keys(l.shares)[0] : null;
  const id = owner ? `line:${l.label}:${owner}` : `line:${l.label}`;
  return {
    id,
    seriesId: `series:${id}`,
    label: l.label,
    kind: l.kind,
    group: l.group,
    planned: l.total,
    shares: l.shares,
    ownerMembershipId: owner,
    isPrivate: false,
    isEnvelope: false,
    subItems: [],
    categoryId: null,
  };
});

export const dashIncomes: DashIncome[] = incomes.map((i, n) => ({ ...i, id: `income:${n}`, label: null }));

export const tx = (over: Partial<DashTx> & Pick<DashTx, 'id' | 'amount'>): DashTx => ({
  date: '2026-11-10',
  label: over.id,
  payer: { kind: 'joint' },
  method: 'joint_card',
  isPlanned: (over.parts ?? []).length > 0,
  isShared: false,
  parts: [],
  ...over,
});

/** A transaction fully on one line. */
export const on = (lineId: string, id: string, amount: bigint, over: Partial<DashTx> = {}): DashTx =>
  tx({ id, amount, parts: [{ lineId, subItemId: null, amount }], ...over });

/** Novembre 2026 (spec 003 example) viewed on 12 November, Active. */
export const november = (over: Partial<DashboardInput> = {}): DashboardInput => ({
  status: 'active',
  today: '2026-11-12',
  members,
  incomes: dashIncomes,
  lines: dashLines,
  privates: [],
  txns: [],
  balances: [],
  transfers: [],
  expected: [],
  ...over,
});

export const withLine = (id: string, change: Partial<DashLine>): DashLine[] =>
  dashLines.map((l) => (l.id === id ? { ...l, ...change } : l));
