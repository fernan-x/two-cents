import { Inject, Injectable } from '@nestjs/common';
import type { HabitPreferences, HabitsView } from '@two-cents/shared/contracts';
import { resolveConfirmedDay } from '@two-cents/shared/domain';
import {
  BudgetAccess,
  type BudgetAccessGrant,
} from '../../../budgets/application/services/budget-access';
import type { AuthContext } from '../../../identity/application/services/authenticator';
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
import { HabitsStates } from '../services/habits-state';

/** US1 and US4: the shared streak and each member's own preferences. */
@Injectable()
export class Habits {
  constructor(
    private readonly access: BudgetAccess,
    private readonly states: HabitsStates,
    @Inject(HABITS_REPOSITORY) private readonly habits: HabitsRepository,
    @Inject(TRANSACTION_RUNNER) private readonly tx: TransactionRunner,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async get(auth: AuthContext, budgetId: string): Promise<HabitsView> {
    return this.view(
      await this.access.require(budgetId, auth.userId, 'budget.read'),
    );
  }

  /** "Nothing spent" (FR-009, FR-010); does nothing when the day already counts. */
  confirm(
    auth: AuthContext,
    budgetId: string,
    day: string,
  ): Promise<HabitsView> {
    return this.tx.run(async () => {
      const grant = await this.access.require(
        budgetId,
        auth.userId,
        'entries.write',
      );
      const now = this.clock.now();
      const state = await this.states.of(grant.budget, now);
      const counted = resolveConfirmedDay(day, state.today, state.correctable);
      if (counted === null)
        throw new DomainError('VALIDATION_FAILED', {
          issues: [{ path: ['day'], message: 'this day has not come yet' }],
        });
      if (!state.days.has(counted))
        await this.habits.confirmDay(budgetId, counted, now);
      return this.view(grant);
    });
  }

  async setPreferences(
    auth: AuthContext,
    budgetId: string,
    preferences: HabitPreferences,
  ): Promise<HabitPreferences> {
    const { membership } = await this.access.require(
      budgetId,
      auth.userId,
      'budget.read',
    );
    await this.habits.savePreferences(
      membership.id,
      preferences,
      this.clock.now(),
    );
    return preferences;
  }

  async view({ budget, membership }: BudgetAccessGrant): Promise<HabitsView> {
    const state = await this.states.of(budget, this.clock.now());
    const reviewedMonths = await this.habits.reviewedMonths(budget.id);
    const preferences = await this.habits.preferences(membership.id);
    return {
      today: state.today,
      streak: state.streak,
      correctableDay: state.correctable[0] ?? null,
      review: state.review && {
        monthStart: state.review.periodStart,
        monthEnd: state.review.periodEnd,
      },
      reviewedMonths,
      preferences,
    };
  }
}
