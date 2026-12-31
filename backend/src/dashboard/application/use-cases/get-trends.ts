import { Inject, Injectable } from '@nestjs/common';
import type { TrendsView } from '@two-cents/shared/contracts';
import {
  addDays,
  computeTrends,
  trendsFiguresView,
} from '@two-cents/shared/domain';
import { BudgetAccess } from '../../../budgets/application/services/budget-access';
import {
  MEMBERSHIP_REPOSITORY,
  type MembershipRepository,
} from '../../../budgets/domain/ports/repositories';
import type { AuthContext } from '../../../identity/application/services/authenticator';
import {
  INCOME_LINE_REPOSITORY,
  type IncomeLineRepository,
  LINE_REPOSITORY,
  type LineRepository,
  MONTH_REPOSITORY,
  type MonthRepository,
} from '../../../planning/domain/ports/repositories';
import { CLOCK, type Clock } from '../../../shared-kernel/application/ports';
import { DomainError } from '../../../shared-kernel/domain/domain-error';
import {
  TRANSACTION_REPOSITORY,
  type TransactionRepository,
} from '../../../tracking/domain/ports/repositories';
import { figuresInput } from '../services/dashboard-input';
import { dashboardTag } from '../services/dashboard-tag';

const MONTHS = 6;

function groupByMonth<T>(
  rows: readonly T[],
  monthOf: (row: T) => string,
): (monthId: string) => T[] {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const list = map.get(monthOf(row));
    if (list) list.push(row);
    else map.set(monthOf(row), [row]);
  }
  return (monthId) => map.get(monthId) ?? [];
}

/** US7: up to 6 months ending with the one shown (FR-024, FR-025). */
@Injectable()
export class GetTrends {
  constructor(
    private readonly access: BudgetAccess,
    @Inject(MEMBERSHIP_REPOSITORY)
    private readonly memberships: MembershipRepository,
    @Inject(MONTH_REPOSITORY) private readonly months: MonthRepository,
    @Inject(LINE_REPOSITORY) private readonly lines: LineRepository,
    @Inject(INCOME_LINE_REPOSITORY)
    private readonly incomes: IncomeLineRepository,
    @Inject(TRANSACTION_REPOSITORY)
    private readonly txns: TransactionRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async tag(
    auth: AuthContext,
    budgetId: string,
    monthStart: string,
  ): Promise<string> {
    return (await this.prepare(auth, budgetId, monthStart)).tag;
  }

  async execute(
    auth: AuthContext,
    budgetId: string,
    monthStart: string,
  ): Promise<TrendsView> {
    const { budget, me, people, months, today, tag } = await this.prepare(
      auth,
      budgetId,
      monthStart,
    );
    const ids = months.map((m) => m.id);
    const [lines, incomes, txns] = await Promise.all([
      this.lines.listForMonths(ids),
      this.incomes.listForMonths(ids),
      this.txns.listForMonths(ids),
    ]);
    const linesOf = groupByMonth(lines, (l) => l.monthId);
    const incomesOf = groupByMonth(incomes, (i) => i.toPersistence().monthId);
    const txnsOf = groupByMonth(txns, (t) => t.monthId);
    const trends = computeTrends(
      months.map((m) => ({
        period: m.period,
        ...figuresInput(budget, people, m, {
          lines: linesOf(m.id),
          incomes: incomesOf(m.id),
          txns: txnsOf(m.id),
        }),
      })),
      today,
      me.id,
    );
    return { tag, ...trendsFiguresView(trends) };
  }

  private async prepare(
    auth: AuthContext,
    budgetId: string,
    monthStart: string,
  ) {
    const { budget, membership: me } = await this.access.require(
      budgetId,
      auth.userId,
      'transactions.read',
    );
    const [people, newestFirst] = await Promise.all([
      this.memberships.listByBudget(budgetId),
      this.months.list(budgetId, addDays(monthStart, 1), MONTHS),
    ]);
    if (newestFirst[0]?.periodStart !== monthStart)
      throw new DomainError('MONTH_NOT_FOUND');
    const months = [...newestFirst].reverse();
    const today = budget.today(this.clock.now());
    const tag = dashboardTag(
      me,
      people,
      today,
      months.map((m) => [m.id, m.revision.toString()]),
    );
    return { budget, me, people, months, today, tag };
  }
}
