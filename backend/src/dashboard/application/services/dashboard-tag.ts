import { createHash } from 'node:crypto';
import type { Membership } from '../../../budgets/domain/entities/membership';

/** Raise it when the same data gives a different response, so no device keeps the old one. */
const FORMAT = 1;

/**
 * An opaque tag for a response that depends on `state`, the people of the budget (roles and dates
 * decide who contributes), the budget's local date (days left, late payments) and the caller, whose
 * private lines only they see (research R4).
 */
export function dashboardTag(
  me: Membership,
  people: readonly Membership[],
  today: string,
  state: unknown,
): string {
  const members = people
    .map((m) => [m.id, m.role, m.joinedAt.getTime(), m.leftAt?.getTime() ?? 0])
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return createHash('sha256')
    .update(JSON.stringify([FORMAT, me.id, today, members, state]))
    .digest('base64url')
    .slice(0, 27);
}
