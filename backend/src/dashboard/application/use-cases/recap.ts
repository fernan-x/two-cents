import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { RecapPreference } from '@two-cents/shared/contracts';
import { BudgetAccess } from '../../../budgets/application/services/budget-access';
import type { AuthContext } from '../../../identity/application/services/authenticator';
import { PlanningHooks } from '../../../planning/application/services/planning-hooks';
import {
  CLOCK,
  type Clock,
  EVENT_PUBLISHER,
  type EventPublisher,
} from '../../../shared-kernel/application/ports';
import {
  RECAP_PREFERENCE_REPOSITORY,
  type RecapPreferenceRepository,
} from '../../domain/ports/repositories';

/** US9: the recap of a closed month, for those who asked for it (FR-029, FR-030). */
@Injectable()
export class Recap implements OnModuleInit {
  constructor(
    private readonly access: BudgetAccess,
    private readonly hooks: PlanningHooks,
    @Inject(RECAP_PREFERENCE_REPOSITORY)
    private readonly preferences: RecapPreferenceRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: EventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.hooks.register({
      monthClosed: async ({ budget, month }) => {
        const recipientUserIds = await this.preferences.recipients(budget.id);
        if (recipientUserIds.length === 0) return;
        await this.events.publish('month.closed', {
          budgetId: budget.id,
          monthStart: month.periodStart,
          monthEnd: month.periodEnd,
          recipientUserIds,
        });
      },
    });
  }

  async get(auth: AuthContext, budgetId: string): Promise<RecapPreference> {
    const { membership } = await this.access.require(
      budgetId,
      auth.userId,
      'budget.read',
    );
    return { enabled: await this.preferences.isEnabled(membership.id) };
  }

  async set(
    auth: AuthContext,
    budgetId: string,
    enabled: boolean,
  ): Promise<RecapPreference> {
    const { membership } = await this.access.require(
      budgetId,
      auth.userId,
      'budget.read',
    );
    await this.preferences.set(membership.id, enabled, this.clock.now());
    return { enabled };
  }
}
