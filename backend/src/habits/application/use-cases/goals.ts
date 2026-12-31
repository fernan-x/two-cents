import { Inject, Injectable } from '@nestjs/common';
import type {
  CreateGoalRequest,
  GoalChangeView,
  GoalHistoryResponse,
  GoalsView,
  UpdateGoalRequest,
} from '@two-cents/shared/contracts';
import { goalFigures } from '@two-cents/shared/domain';
import {
  BudgetAccess,
  type BudgetAccessGrant,
} from '../../../budgets/application/services/budget-access';
import type { AuthContext } from '../../../identity/application/services/authenticator';
import {
  CLOCK,
  type Clock,
  ID_GENERATOR,
  type IdGenerator,
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../shared-kernel/application/ports';
import { DomainError } from '../../../shared-kernel/domain/domain-error';
import {
  type Goal,
  GOAL_REPOSITORY,
  type GoalRepository,
} from '../../domain/ports/goal-repository';

const HISTORY_LIMIT = 100;

/** What the history compares (FR-029). Links are listed by label when they change. */
const snapshot = (g: Goal): Record<string, string | null> => ({
  name: g.name,
  targetMinor: g.targetMinor.toString(),
  targetDate: g.targetDate,
  startingMinor: g.startingMinor.toString(),
  archived: g.archivedAt ? 'true' : 'false',
});

const changesBetween = (
  before: Record<string, string | null> | null,
  after: Record<string, string | null> | null,
): GoalChangeView['changes'] =>
  Object.keys((before ?? after)!)
    .map((field) => ({
      field,
      old: before?.[field] ?? null,
      new: after?.[field] ?? null,
    }))
    .filter((c) => c.old !== c.new);

/** US5: shared savings goals. The amount saved always follows the linked lines (FR-031). */
@Injectable()
export class Goals {
  constructor(
    private readonly access: BudgetAccess,
    @Inject(GOAL_REPOSITORY) private readonly goals: GoalRepository,
    @Inject(TRANSACTION_RUNNER) private readonly tx: TransactionRunner,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
  ) {}

  async list(auth: AuthContext, budgetId: string): Promise<GoalsView> {
    return this.view(
      await this.access.require(budgetId, auth.userId, 'budget.read'),
    );
  }

  async history(
    auth: AuthContext,
    budgetId: string,
  ): Promise<GoalHistoryResponse> {
    await this.access.require(budgetId, auth.userId, 'budget.read');
    return { changes: await this.goals.history(budgetId, HISTORY_LIMIT) };
  }

  create(
    auth: AuthContext,
    budgetId: string,
    input: CreateGoalRequest,
  ): Promise<GoalsView> {
    return this.write(auth, budgetId, async (grant, now) => {
      const goal: Goal = {
        id: this.ids.next(),
        budgetId,
        name: input.name,
        targetMinor: BigInt(input.targetMinor),
        targetDate: input.targetDate ?? null,
        startingMinor: BigInt(input.startingMinor ?? '0'),
        archivedAt: null,
        version: 1,
        createdAt: now,
        updatedAt: now,
      };
      await this.goals.save(goal);
      const links = await this.relink(grant, goal.id, input.lineSeriesIds);
      await this.record(grant, goal, 'created', now, [
        ...changesBetween(null, snapshot(goal)),
        ...links,
      ]);
    });
  }

  update(
    auth: AuthContext,
    budgetId: string,
    goalId: string,
    input: UpdateGoalRequest,
  ): Promise<GoalsView> {
    return this.write(auth, budgetId, async (grant, now) => {
      const before = await this.find(budgetId, goalId, input.expectedVersion);
      const goal: Goal = {
        ...before,
        name: input.name ?? before.name,
        targetMinor:
          input.targetMinor !== undefined
            ? BigInt(input.targetMinor)
            : before.targetMinor,
        targetDate:
          input.targetDate !== undefined ? input.targetDate : before.targetDate,
        startingMinor:
          input.startingMinor !== undefined
            ? BigInt(input.startingMinor)
            : before.startingMinor,
        archivedAt:
          input.archived === undefined
            ? before.archivedAt
            : input.archived
              ? (before.archivedAt ?? now)
              : null,
        version: before.version + 1,
        updatedAt: now,
      };
      const changes = [
        ...changesBetween(snapshot(before), snapshot(goal)),
        ...(await this.relink(grant, goalId, input.lineSeriesIds)),
      ];
      if (changes.length === 0) return;
      await this.goals.save(goal);
      await this.record(grant, goal, 'updated', now, changes);
    });
  }

  /** Lines and transactions stay: only the goal and its links go (FR-032). */
  remove(
    auth: AuthContext,
    budgetId: string,
    goalId: string,
    expectedVersion: number,
  ): Promise<GoalsView> {
    return this.write(auth, budgetId, async (grant, now) => {
      const goal = await this.find(budgetId, goalId, expectedVersion);
      await this.goals.delete(goalId);
      await this.record(
        grant,
        goal,
        'deleted',
        now,
        changesBetween(snapshot(goal), null),
      );
    });
  }

  private write(
    auth: AuthContext,
    budgetId: string,
    work: (grant: BudgetAccessGrant, now: Date) => Promise<void>,
  ): Promise<GoalsView> {
    return this.tx.run(async () => {
      // The budget lock keeps two people from linking one line to two goals.
      const grant = await this.access.require(
        budgetId,
        auth.userId,
        'entries.write',
        { forUpdate: true },
      );
      await work(grant, this.clock.now());
      return this.view(grant);
    });
  }

  private async find(
    budgetId: string,
    goalId: string,
    expectedVersion: number,
  ): Promise<Goal> {
    const goal = (await this.goals.list(budgetId)).find((g) => g.id === goalId);
    if (!goal) throw new DomainError('NOT_FOUND');
    if (goal.version !== expectedVersion) throw new DomainError('STALE_STATE');
    return goal;
  }

  /** Links exactly `wanted` to the goal; the caller may only touch lines they can edit (FR-030). */
  private async relink(
    { budget, membership }: BudgetAccessGrant,
    goalId: string,
    wanted: readonly string[] | undefined,
  ): Promise<GoalChangeView['changes']> {
    if (wanted === undefined) return [];
    const lines = await this.goals.linkable(budget.id);
    const links = await this.goals.links(budget.id);
    const changes: GoalChangeView['changes'] = [];
    const editable = (seriesId: string) => {
      const line = lines.find((l) => l.seriesId === seriesId);
      if (!line) throw new DomainError('NOT_FOUND');
      if (line.ownerMembershipId && line.ownerMembershipId !== membership.id)
        throw new DomainError('NOT_LINE_OWNER');
      return line;
    };
    for (const { seriesId } of links.filter((l) => l.goalId === goalId)) {
      if (wanted.includes(seriesId)) continue;
      // A line since deleted or made private is not listed: it stays linked, and counts for nothing.
      if (!lines.some((l) => l.seriesId === seriesId)) continue;
      const line = editable(seriesId);
      await this.goals.unlink(budget.id, seriesId);
      changes.push({ field: 'line', old: line.label, new: null });
    }
    for (const seriesId of wanted) {
      const current = links.find((l) => l.seriesId === seriesId);
      if (current?.goalId === goalId) continue;
      const line = editable(seriesId);
      if (current)
        throw new DomainError('VALIDATION_FAILED', {
          issues: [
            { path: ['lineSeriesIds'], message: 'already linked to a goal' },
          ],
        });
      await this.goals.link(budget.id, seriesId, goalId);
      changes.push({ field: 'line', old: null, new: line.label });
    }
    return changes;
  }

  private record(
    { budget, membership }: BudgetAccessGrant,
    goal: Goal,
    action: GoalChangeView['action'],
    now: Date,
    changes: GoalChangeView['changes'],
  ): Promise<void> {
    return this.goals.record({
      id: this.ids.next(),
      budgetId: budget.id,
      goalId: goal.id,
      goalName: goal.name,
      actorMembershipId: membership.id,
      action,
      changes,
      createdAt: now.toISOString(),
    });
  }

  private async view({
    budget,
    membership,
  }: BudgetAccessGrant): Promise<GoalsView> {
    const goals = await this.goals.list(budget.id);
    const contributed = await this.goals.contributed(budget.id);
    const links = await this.goals.links(budget.id);
    const lines = await this.goals.linkable(budget.id);
    const listed = new Set(lines.map((l) => l.seriesId));
    return {
      currency: budget.currency,
      goals: goals.map((g) => {
        const { saved, permille } = goalFigures({
          target: g.targetMinor,
          starting: g.startingMinor,
          contributed: contributed.get(g.id) ?? 0n,
        });
        return {
          id: g.id,
          name: g.name,
          targetMinor: g.targetMinor.toString(),
          targetDate: g.targetDate,
          startingMinor: g.startingMinor.toString(),
          savedMinor: saved.toString(),
          permille,
          archived: g.archivedAt !== null,
          version: g.version,
          lineSeriesIds: links
            .filter((l) => l.goalId === g.id && listed.has(l.seriesId))
            .map((l) => l.seriesId),
        };
      }),
      lines: lines.map((l) => ({
        seriesId: l.seriesId,
        label: l.label,
        goalId: links.find((x) => x.seriesId === l.seriesId)?.goalId ?? null,
        editable:
          l.ownerMembershipId === null || l.ownerMembershipId === membership.id,
      })),
    };
  }
}
