import { Inject, Injectable } from '@nestjs/common';
import {
  chooseNudge,
  localDateIn,
  localHourIn,
  type Nudge,
  type NudgeBudget,
} from '@two-cents/shared/domain';
import {
  BUDGET_REPOSITORY,
  type BudgetRepository,
  PUSH_DEVICE_REPOSITORY,
  type PushDeviceRepository,
} from '../../../budgets/domain/ports/repositories';
import { GetDashboard } from '../../../dashboard/application/use-cases/get-dashboard';
import {
  CLOCK,
  type Clock,
  PUSH_SENDER,
  type PushSender,
} from '../../../shared-kernel/application/ports';
import {
  NUDGE_REPOSITORY,
  type NudgeCandidate,
  type NudgeRepository,
  type SentNudge,
} from '../../domain/ports/repositories';
import { HabitsStates } from '../services/habits-state';

/**
 * Push texts (French, like every push). Never an amount, a label or a member's name; the dog's name
 * is the one exception (FR-028).
 */
export const nudgePush = (
  nudge: Nudge,
  latePayments: number,
  mascotName: string | null,
) => ({
  title: 'Two Cents',
  body:
    `🐾 ${mascotName ? `${mascotName} : ` : ''}` +
    (nudge.kind === 'review'
      ? 'Le bilan du mois vous attend'
      : latePayments === 0
        ? 'Une dépense à noter, ou rien aujourd’hui ?'
        : `${latePayments} transaction${latePayments > 1 ? 's' : ''} à noter aujourd’hui`),
  data: { url: `/budgets/${nudge.budgetId}` },
});

/** US4: at most one gentle push a day and per person, at the hour they chose (FR-026–FR-028). */
@Injectable()
export class SendNudges {
  constructor(
    private readonly states: HabitsStates,
    private readonly dashboard: GetDashboard,
    @Inject(NUDGE_REPOSITORY) private readonly nudges: NudgeRepository,
    @Inject(BUDGET_REPOSITORY) private readonly budgets: BudgetRepository,
    @Inject(PUSH_DEVICE_REPOSITORY)
    private readonly devices: PushDeviceRepository,
    @Inject(PUSH_SENDER) private readonly push: PushSender,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Runs every hour; answers how many people were nudged. `onError` gets one person's failure. */
  async runDue(onError: (error: unknown) => void): Promise<number> {
    const now = this.clock.now();
    const due = new Map<string, NudgeCandidate[]>();
    for (const c of await this.nudges.candidates())
      if (localHourIn(now, c.timeZone) === c.hour)
        due.set(c.userId, [...(due.get(c.userId) ?? []), c]);
    let sent = 0;
    for (const [userId, candidates] of due) {
      try {
        if (await this.nudge(userId, candidates, now)) sent++;
      } catch (error) {
        onError(error);
      }
    }
    return sent;
  }

  private async nudge(
    userId: string,
    candidates: NudgeCandidate[],
    now: Date,
  ): Promise<boolean> {
    const today = localDateIn(now, candidates[0].timeZone);
    const history = await this.nudges.sentTo(userId);
    if (history.some((n) => n.sentOn === today)) return false;
    const recap = await this.nudges.lastRecapAt(userId);
    if (recap && localDateIn(recap, candidates[0].timeZone) === today)
      return false;

    const budgets: NudgeBudget[] = [];
    for (const c of candidates) {
      const facts = await this.facts(c, history, now);
      if (facts) budgets.push(facts);
    }
    const nudge = chooseNudge(budgets, today);
    if (!nudge) return false;

    const late =
      nudge.kind === 'check_in'
        ? await this.latePayments(userId, nudge.budgetId, now)
        : 0;
    // Written first: a crash or a second instance can only send less, never twice.
    const claimed = await this.nudges.claim(userId, {
      sentOn: today,
      budgetId: nudge.budgetId,
      kind: nudge.kind,
      monthId: nudge.kind === 'review' ? nudge.monthId : null,
    });
    if (!claimed) return false;
    const { mascotName } = candidates.find(
      (c) => c.budgetId === nudge.budgetId,
    )!;
    const to = await this.devices.targetsForUsers([userId]);
    if (to.length > 0)
      await this.push.send([{ to, ...nudgePush(nudge, late, mascotName) }]);
    return true;
  }

  private async facts(
    c: NudgeCandidate,
    history: readonly SentNudge[],
    now: Date,
  ): Promise<NudgeBudget | null> {
    const budget = await this.budgets.findById(c.budgetId);
    if (!budget || budget.isDeleted) return null;
    const state = await this.states.of(budget, now);
    const lastDay = state.lastCheckIn ?? '';
    const checkIns = history.filter(
      (n) => n.kind === 'check_in' && n.budgetId === c.budgetId,
    );
    return {
      budgetId: c.budgetId,
      review: state.review && {
        monthId: state.review.id,
        nudgesSent: history.filter((n) => n.monthId === state.review!.id)
          .length,
      },
      checkedInToday: state.streak.checkedInToday,
      streakShown: c.streak,
      checkInNudgesSinceLastCheckIn: checkIns.filter((n) => n.sentOn > lastDay)
        .length,
      lastCheckInNudgeOn: checkIns[0]?.sentOn ?? null,
    };
  }

  /** Late recurring payments this person can see (spec 005 FR-016): others' private lines are left out. */
  private async latePayments(
    userId: string,
    budgetId: string,
    now: Date,
  ): Promise<number> {
    const budget = (await this.budgets.findById(budgetId))!;
    const view = await this.dashboard.execute(
      { userId },
      budgetId,
      budget.currentMonth(now).start,
    );
    return view.state === 'ready'
      ? view.alerts.filter((a) => a.type === 'payment_missing').length
      : 0;
  }
}
