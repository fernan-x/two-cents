import { canEditItem } from '@two-cents/shared/domain';
import type { MonthContext } from './month-writer';

/**
 * Whether the caller may change what belongs to `ownerId` in this month (spec 008 FR-001): the
 * shared rule, with the people who count in the month and are still in the budget as active.
 */
export function mayEdit(
  ctx: Pick<MonthContext, 'me' | 'members'>,
  ownerId: string | null,
  isPrivate = false,
): boolean {
  return canEditItem(
    ctx.me.role,
    ctx.me.id,
    { ownerId, isPrivate },
    ctx.members.filter((m) => m.isCurrent).map((m) => m.id),
  );
}
