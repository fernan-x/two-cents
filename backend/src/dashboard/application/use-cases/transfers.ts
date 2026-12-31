import { Inject, Injectable } from '@nestjs/common';
import type { TransferMarkResponse } from '@two-cents/shared/contracts';
import { computeMonthSummary } from '@two-cents/shared/domain';
import type { AuthContext } from '../../../identity/application/services/authenticator';
import {
  type MonthContext,
  MonthWriter,
} from '../../../planning/application/services/month-writer';
import {
  toPlanIncomes,
  toPlanLine,
} from '../../../planning/application/services/plan-mapping';
import { DomainError } from '../../../shared-kernel/domain/domain-error';
import {
  TRANSFER_MARK_REPOSITORY,
  type TransferMarkRepository,
} from '../../domain/ports/repositories';

/** US4: a member ticks their own transfer to the joint account (FR-012, FR-013). No money moves. */
@Injectable()
export class Transfers {
  constructor(
    private readonly writer: MonthWriter,
    @Inject(TRANSFER_MARK_REPOSITORY)
    private readonly marks: TransferMarkRepository,
  ) {}

  /** `amount` is the planned transfer the member saw; refused when it has changed since. */
  mark(
    auth: AuthContext,
    budgetId: string,
    monthStart: string,
    amount: bigint,
  ): Promise<TransferMarkResponse> {
    return this.writer.run(
      auth,
      budgetId,
      monthStart,
      'entries.write',
      async (ctx) => {
        const before = await this.current(ctx);
        const planned = computeMonthSummary({
          members: ctx.planMembers,
          incomes: toPlanIncomes(ctx.incomes),
          lines: ctx.lines.map(toPlanLine),
          privateAggregates: [],
        }).members.find((m) => m.membershipId === ctx.me.id)!.transfer;
        if (planned !== amount) throw new DomainError('STALE_STATE');
        await this.marks.save({
          monthId: ctx.month.id,
          membershipId: ctx.me.id,
          amountMinor: amount,
          markedAt: ctx.now,
        });
        await this.record(ctx, before, amount);
        return {
          doneMinor: amount.toString(),
          doneAt: ctx.now.toISOString(),
        };
      },
    );
  }

  unmark(
    auth: AuthContext,
    budgetId: string,
    monthStart: string,
  ): Promise<void> {
    return this.writer.run(
      auth,
      budgetId,
      monthStart,
      'entries.write',
      async (ctx) => {
        const before = await this.current(ctx);
        if (before === null) return;
        await this.marks.delete(ctx.month.id, ctx.me.id);
        await this.record(ctx, before, null);
      },
    );
  }

  private async current(ctx: MonthContext): Promise<bigint | null> {
    if (!ctx.members.some((m) => m.id === ctx.me.id))
      throw new DomainError('NOT_CONTRIBUTING');
    const marks = await this.marks.listForMonth(ctx.month.id);
    return marks.find((m) => m.membershipId === ctx.me.id)?.amountMinor ?? null;
  }

  private record(
    ctx: MonthContext,
    before: bigint | null,
    after: bigint | null,
  ): Promise<void> {
    return ctx.record({
      entity: 'month',
      entityId: ctx.month.id,
      action: 'updated',
      isPrivate: false,
      ownerMembershipId: null,
      labelSnapshot: null,
      changes: [
        {
          field: 'transferDone',
          old: before === null ? null : before.toString(),
          new: after === null ? null : after.toString(),
        },
      ],
    });
  }
}
