import { Inject, Injectable } from '@nestjs/common';
import type {
  DashboardResponse,
  PlanInvite,
} from '@two-cents/shared/contracts';
import {
  addDays,
  can,
  computeDashboard,
  type DashboardInput,
  dashboardFiguresView,
  type ExpectedPayment,
  expectedPayments,
  hidePrivate,
} from '@two-cents/shared/domain';
import { BudgetAccess } from '../../../budgets/application/services/budget-access';
import type { Budget } from '../../../budgets/domain/entities/budget';
import type { Membership } from '../../../budgets/domain/entities/membership';
import {
  MEMBERSHIP_REPOSITORY,
  type MembershipRepository,
} from '../../../budgets/domain/ports/repositories';
import type { AuthContext } from '../../../identity/application/services/authenticator';
import type { BudgetLine } from '../../../planning/domain/entities/budget-line';
import type { BudgetMonth } from '../../../planning/domain/entities/budget-month';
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
import { TrackingViews } from '../../../tracking/application/services/tracking-views';
import {
  RECURRING_RULE_REPOSITORY,
  type RecurringRuleRepository,
  SETTLEMENT_REPOSITORY,
  type SettlementRepository,
  TRANSACTION_REPOSITORY,
  type TransactionRepository,
} from '../../../tracking/domain/ports/repositories';
import {
  DASHBOARD_STATE_READER,
  type DashboardStateReader,
  type MonthState,
  TRANSFER_MARK_REPOSITORY,
  type TransferMarkRepository,
} from '../../domain/ports/repositories';
import { figuresInput } from '../services/dashboard-input';
import { dashboardTag } from '../services/dashboard-tag';

/** Only who asks matters: spec 006's nudge job asks on a member's behalf. */
type Caller = Pick<AuthContext, 'userId'>;

interface Prepared {
  budget: Budget;
  me: Membership;
  people: Membership[];
  state: MonthState;
  today: string;
  tag: string;
}

/**
 * US1–US7: one month for one person. Everything is computed by the shared dashboard functions on the
 * complete month; other members' private lines are summed before anything is written out (R2).
 */
@Injectable()
export class GetDashboard {
  constructor(
    private readonly access: BudgetAccess,
    private readonly tracking: TrackingViews,
    @Inject(MEMBERSHIP_REPOSITORY)
    private readonly memberships: MembershipRepository,
    @Inject(MONTH_REPOSITORY) private readonly months: MonthRepository,
    @Inject(LINE_REPOSITORY) private readonly lines: LineRepository,
    @Inject(INCOME_LINE_REPOSITORY)
    private readonly incomes: IncomeLineRepository,
    @Inject(TRANSACTION_REPOSITORY)
    private readonly txns: TransactionRepository,
    @Inject(SETTLEMENT_REPOSITORY)
    private readonly settlements: SettlementRepository,
    @Inject(RECURRING_RULE_REPOSITORY)
    private readonly rules: RecurringRuleRepository,
    @Inject(TRANSFER_MARK_REPOSITORY)
    private readonly transfers: TransferMarkRepository,
    @Inject(DASHBOARD_STATE_READER)
    private readonly states: DashboardStateReader,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async tag(
    auth: Caller,
    budgetId: string,
    monthStart: string,
  ): Promise<string> {
    return (await this.prepare(auth, budgetId, monthStart)).tag;
  }

  async execute(
    auth: Caller,
    budgetId: string,
    monthStart: string,
  ): Promise<DashboardResponse> {
    // The tag is read first: data that changes meanwhile only causes one more refresh.
    const p = await this.prepare(auth, budgetId, monthStart);
    const month = await this.months.findByStart(budgetId, monthStart);
    if (!month) {
      const period = p.budget.monthOf(monthStart);
      if (period.start !== monthStart) throw new DomainError('MONTH_NOT_FOUND');
      return {
        state: 'no_plan',
        monthStart,
        monthEnd: period.end,
        tag: p.tag,
        invite: this.invite(p, monthStart),
      };
    }

    const [lines, incomes, txns, settlements, transfers] = await Promise.all([
      this.lines.listForMonth(month.id),
      this.incomes.listForMonth(month.id),
      this.txns.listForMonth(month.id),
      this.settlements.listForMonth(month.id),
      this.transfers.listForMonth(month.id),
    ]);
    const full: DashboardInput = {
      ...figuresInput(p.budget, p.people, month, { lines, incomes, txns }),
      today: p.today,
      balances: this.tracking.balances(
        p.budget,
        p.people,
        month,
        lines,
        txns,
        settlements,
      ),
      transfers: transfers.map((t) => ({
        membershipId: t.membershipId,
        amount: t.amountMinor,
        markedAt: t.markedAt.toISOString(),
      })),
      expected: await this.expected(month, lines),
    };
    const seen = hidePrivate(full, p.me.id);
    return {
      state: 'ready',
      monthStart: month.periodStart,
      monthEnd: month.periodEnd,
      status: month.status,
      tag: p.tag,
      asOf: p.today,
      currency: p.budget.currency,
      planInvite:
        lines.length === 0 && month.status !== 'closed'
          ? this.invite(p, monthStart)
          : null,
      ...dashboardFiguresView(computeDashboard(seen), seen),
    };
  }

  private async prepare(
    auth: Caller,
    budgetId: string,
    monthStart: string,
  ): Promise<Prepared> {
    const { budget, membership: me } = await this.access.require(
      budgetId,
      auth.userId,
      'transactions.read',
    );
    const [people, state] = await Promise.all([
      this.memberships.listByBudget(budgetId),
      this.states.month(budgetId, monthStart),
    ]);
    const today = budget.today(this.clock.now());
    const tag = dashboardTag(me, people, today, [monthStart, state]);
    return { budget, me, people, state, today, tag };
  }

  /** Months can be planned up to the next one (spec 003). */
  private invite(p: Prepared, monthStart: string): PlanInvite {
    const next = p.budget.monthOf(
      addDays(p.budget.currentMonth(this.clock.now()).end, 1),
    );
    return {
      copyFrom: p.state.copyFrom,
      canCreate: can(p.me.role, 'months.create') && monthStart <= next.start,
    };
  }

  /** FR-016. A Closed month reports no missing payment (FR-017). */
  private async expected(
    month: BudgetMonth,
    lines: readonly BudgetLine[],
  ): Promise<ExpectedPayment[]> {
    if (month.status === 'closed') return [];
    const [rules, previous] = await Promise.all([
      this.rules.list(month.budgetId),
      this.months.findLatestBefore(month.budgetId, month.periodStart),
    ]);
    const adjacent =
      previous && addDays(previous.periodEnd, 1) === month.periodStart
        ? previous
        : null;
    const [previousLines, previousTxns] = adjacent
      ? await Promise.all([
          this.lines.listForMonth(adjacent.id),
          this.txns.listForMonth(adjacent.id),
        ])
      : [[], []];
    return expectedPayments({
      period: month.period,
      lines,
      rules,
      previousLines,
      previousTxns: previousTxns.map((t) => ({
        date: t.date,
        amount: t.amountMinor,
        parts: t.parts.map((x) => ({
          lineId: x.lineId,
          subItemId: x.subItemId,
          amount: x.amountMinor,
        })),
      })),
    });
  }
}
