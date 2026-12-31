import type {
  DashIncome,
  DashLine,
  DashTx,
  FiguresInput,
} from '@two-cents/shared/domain';
import type { Budget } from '../../../budgets/domain/entities/budget';
import type { Membership } from '../../../budgets/domain/entities/membership';
import {
  contributingMembers,
  toPlanMembers,
} from '../../../planning/application/services/plan-mapping';
import type { BudgetLine } from '../../../planning/domain/entities/budget-line';
import type { BudgetMonth } from '../../../planning/domain/entities/budget-month';
import type { IncomeLine } from '../../../planning/domain/entities/income-line';
import { toTrackLine } from '../../../tracking/application/services/tracking-views';
import {
  toTx,
  type TxnRecord,
} from '../../../tracking/domain/entities/transaction';

const toDashLine = (l: BudgetLine): DashLine => ({
  ...toTrackLine(l),
  label: l.label,
  seriesId: l.seriesId,
  kind: l.kind,
  categoryId: l.categoryId,
});

const toDashIncome = (i: IncomeLine): DashIncome => {
  const p = i.toPersistence();
  return {
    id: p.id,
    label: p.label,
    membershipId: p.membershipId,
    amount: p.amountMinor,
    counts: p.countsTowardHousehold,
  };
};

const toDashTx = (t: TxnRecord): DashTx => ({ ...toTx(t), label: t.label });

/** A complete month, private lines included: callers must hide them before answering. */
export function figuresInput(
  budget: Budget,
  people: readonly Membership[],
  month: BudgetMonth,
  data: {
    lines: readonly BudgetLine[];
    incomes: readonly IncomeLine[];
    txns: readonly TxnRecord[];
  },
): FiguresInput {
  return {
    status: month.status,
    members: toPlanMembers(contributingMembers(budget, people, month.period)),
    incomes: data.incomes.map(toDashIncome),
    lines: data.lines.map(toDashLine),
    privates: [],
    txns: data.txns.map(toDashTx),
  };
}
