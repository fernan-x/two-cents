export const ROLES = ['owner', 'admin', 'member', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'budget.read',
  'budget.settings.edit',
  'budget.delete',
  'budget.restore',
  'invitations.manage',
  'members.manage',
  'ownership.transfer',
  'entries.write',
  /** Spec 008: anyone's incomes, despite the name. Whose: {@link canEditItem}. */
  'income.write.own',
  'membership.leave',
  'months.create',
  'months.activate',
  'months.close',
  'months.reopen',
  'transactions.read',
  'transactions.write',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ALLOWED: Record<Permission, readonly Role[]> = {
  'budget.read': ['owner', 'admin', 'member', 'viewer'],
  'budget.settings.edit': ['owner', 'admin'],
  'budget.delete': ['owner'],
  'budget.restore': ['owner'],
  'invitations.manage': ['owner', 'admin'],
  'members.manage': ['owner', 'admin'],
  'ownership.transfer': ['owner'],
  'entries.write': ['owner', 'admin', 'member'],
  'income.write.own': ['owner', 'admin', 'member'],
  'membership.leave': ['admin', 'member', 'viewer'],
  'months.create': ['owner', 'admin', 'member'],
  'months.activate': ['owner', 'admin', 'member'],
  'months.close': ['owner', 'admin', 'member'],
  'months.reopen': ['owner', 'admin'],
  'transactions.read': ['owner', 'admin', 'member', 'viewer'],
  'transactions.write': ['owner', 'admin', 'member'],
};

/** The permission matrix (FR-026, data-model.md), used by the API guard and to hide controls in the app. */
export function can(role: Role, permission: Permission): boolean {
  return ALLOWED[permission].includes(role);
}

/**
 * Whether `me` may change an income, a line or an expense (spec 008 FR-001 to FR-004, FR-013): every
 * editor may, except someone else's private item and anything of a person who is not, or no longer,
 * an active member. `ownerId` is null for shared items. A closed month is checked apart.
 */
export function canEditItem(role: Role, me: string, item: { ownerId: string | null; isPrivate: boolean }, activeMemberIds: readonly string[]): boolean {
  if (!can(role, 'entries.write')) return false;
  if (item.ownerId === null || item.ownerId === me) return true;
  return !item.isPrivate && activeMemberIds.includes(item.ownerId);
}

/** Whether `actor` may change the role of, or remove, `target` (FR-027, FR-029): never the owner. */
export function canManageTarget(actor: Role, target: Role): boolean {
  return target !== 'owner' && can(actor, 'members.manage');
}
