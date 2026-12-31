import { Inject, Injectable } from '@nestjs/common';
import type {
  CompleteReviewRequest,
  HabitsView,
  ReviewAdjustment,
} from '@two-cents/shared/contracts';
import {
  addDays,
  adjustedAmount,
  isReviewable,
} from '@two-cents/shared/domain';
import {
  BudgetAccess,
  type BudgetAccessGrant,
} from '../../../budgets/application/services/budget-access';
import {
  MEMBERSHIP_REPOSITORY,
  type MembershipRepository,
} from '../../../budgets/domain/ports/repositories';
import { GetDashboard } from '../../../dashboard/application/use-cases/get-dashboard';
import type { AuthContext } from '../../../identity/application/services/authenticator';
import { contributingMembers } from '../../../planning/application/services/plan-mapping';
import { Lines } from '../../../planning/application/use-cases/lines';
import { CreateMonth } from '../../../planning/application/use-cases/months';
import { ChangeMonthStatus } from '../../../planning/application/use-cases/status-and-history';
import {
  LINE_REPOSITORY,
  type LineRepository,
  MONTH_REPOSITORY,
  type MonthRepository,
} from '../../../planning/domain/ports/repositories';
import {
  CLOCK,
  type Clock,
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../shared-kernel/application/ports';
import { DomainError } from '../../../shared-kernel/domain/domain-error';
import {
  HABITS_REPOSITORY,
  type HabitsRepository,
} from '../../domain/ports/repositories';
import { Habits } from './habits';

/**
 * US2: the end of the monthly review (FR-013–FR-017, research R5). Next month's amounts, the closing
 * and the badge happen together or not at all: the spec 003 use cases below join this transaction.
 */
@Injectable()
export class CompleteReview {
  constructor(
    private readonly access: BudgetAccess,
    private readonly dashboard: GetDashboard,
    private readonly createMonth: CreateMonth,
    private readonly editLines: Lines,
    private readonly changeStatus: ChangeMonthStatus,
    private readonly view: Habits,
    @Inject(MEMBERSHIP_REPOSITORY)
    private readonly memberships: MembershipRepository,
    @Inject(MONTH_REPOSITORY) private readonly months: MonthRepository,
    @Inject(LINE_REPOSITORY) private readonly lines: LineRepository,
    @Inject(HABITS_REPOSITORY) private readonly habits: HabitsRepository,
    @Inject(TRANSACTION_RUNNER) private readonly tx: TransactionRunner,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  execute(
    auth: AuthContext,
    budgetId: string,
    monthStart: string,
    input: CompleteReviewRequest,
  ): Promise<HabitsView> {
    return this.tx.run(async () => {
      // Budget, then months in order: the same lock order as every other write.
      const grant = await this.access.require(
        budgetId,
        auth.userId,
        'months.close',
        { forUpdate: true },
      );
      const month = await this.months.findByStart(budgetId, monthStart, {
        forUpdate: true,
      });
      if (!month) throw new DomainError('MONTH_NOT_FOUND');
      month.assertWritable();
      const now = this.clock.now();
      if (!isReviewable(month, grant.budget.today(now)))
        throw new DomainError('REVIEW_NOT_AVAILABLE');

      // Nobody closes a month on figures they did not see.
      const nextStart = addDays(month.periodEnd, 1);
      const [tag, nextRevision] = [
        await this.dashboard.tag(auth, budgetId, monthStart),
        await this.months.revisionOf(budgetId, nextStart),
      ];
      if (
        tag !== input.tag ||
        (nextRevision?.toString() ?? null) !== input.nextRevision
      )
        throw new DomainError('STALE_STATE');

      if (input.adjustments.length > 0)
        await this.adjust(
          auth,
          grant,
          monthStart,
          nextStart,
          input.adjustments,
        );
      await this.changeStatus.execute(auth, budgetId, monthStart, 'close');
      await this.habits.saveReview(month.id, now);
      return this.view.view(grant);
    });
  }

  private async adjust(
    auth: AuthContext,
    { budget, membership: me }: BudgetAccessGrant,
    monthStart: string,
    nextStart: string,
    adjustments: readonly ReviewAdjustment[],
  ): Promise<void> {
    let next = await this.months.findByStart(budget.id, nextStart);
    next?.assertWritable();
    if (!next || !(await this.lines.existsForMonth(next.id))) {
      await this.createMonth.execute(auth, budget.id, nextStart, {
        kind: 'month',
        monthStart,
        includeOneOff: false,
      });
      next = (await this.months.findByStart(budget.id, nextStart))!;
    }
    const people = await this.memberships.listByBudget(budget.id);
    const order = contributingMembers(budget, people, next.period).map(
      (m) => m.id,
    );
    const lines = await this.lines.listForMonth(next.id);
    for (const a of adjustments) {
      const line = lines.find((l) => l.seriesId === a.seriesId);
      // Private lines are never on the shared screen (FR-016), even for their owner.
      if (!line || line.isPrivate) throw new DomainError('NOT_FOUND');
      if (line.group === 'personal' && line.ownerMembershipId !== me.id)
        throw new DomainError('NOT_LINE_OWNER');
      const total = BigInt(a.totalMinor);
      if (total === line.totalMinor) continue;
      await this.editLines.update(auth, budget.id, nextStart, line.id, {
        expectedVersion: line.version,
        amount: adjustedAmount(line, total, order),
        scope: a.scope,
      });
    }
  }
}
