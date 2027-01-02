import { can, canEditItem, canManageTarget, PERMISSIONS, type Permission, type Role } from '../src/domain/permissions';

// The matrix from data-model.md, row by row: owner, admin, member, viewer.
const MATRIX: Record<Permission, [boolean, boolean, boolean, boolean]> = {
  'budget.read': [true, true, true, true],
  'budget.settings.edit': [true, true, false, false],
  'budget.delete': [true, false, false, false],
  'budget.restore': [true, false, false, false],
  'invitations.manage': [true, true, false, false],
  'members.manage': [true, true, false, false],
  'ownership.transfer': [true, false, false, false],
  'entries.write': [true, true, true, false],
  'income.write.own': [true, true, true, false],
  'membership.leave': [false, true, true, true],
  'months.create': [true, true, true, false],
  'months.activate': [true, true, true, false],
  'months.close': [true, true, true, false],
  'months.reopen': [true, true, false, false],
  'transactions.read': [true, true, true, true],
  'transactions.write': [true, true, true, false],
};
const ROLES: Role[] = ['owner', 'admin', 'member', 'viewer'];

describe('can (FR-026)', () => {
  it('covers every permission', () => {
    expect([...PERMISSIONS].sort()).toEqual(Object.keys(MATRIX).sort());
  });

  for (const [permission, row] of Object.entries(MATRIX)) {
    ROLES.forEach((role, i) => {
      it(`${role} ${row[i] ? 'can' : 'cannot'} ${permission}`, () => {
        expect(can(role, permission as Permission)).toBe(row[i]);
      });
    });
  }
});

describe('canManageTarget (FR-027, FR-029)', () => {
  it('never lets anyone change or remove the owner', () => {
    expect(canManageTarget('owner', 'owner')).toBe(false);
    expect(canManageTarget('admin', 'owner')).toBe(false);
  });

  it('lets an owner or admin manage admins, members and viewers', () => {
    for (const actor of ['owner', 'admin'] as const) {
      for (const target of ['admin', 'member', 'viewer'] as const) {
        expect(canManageTarget(actor, target)).toBe(true);
      }
    }
  });

  it('never lets a member or viewer manage anyone', () => {
    expect(canManageTarget('member', 'viewer')).toBe(false);
    expect(canManageTarget('viewer', 'member')).toBe(false);
  });
});

describe('canEditItem (spec 008 FR-001 to FR-004, FR-013)', () => {
  const ACTIVE = ['me', 'maelle'];
  const edit = (role: Role, ownerId: string | null, isPrivate = false) => canEditItem(role, 'me', { ownerId, isPrivate }, ACTIVE);

  for (const role of ['owner', 'admin', 'member'] as const) {
    it(`${role} changes shared items, their own, and other people's that are not private`, () => {
      expect(edit(role, null)).toBe(true);
      expect(edit(role, 'me')).toBe(true);
      expect(edit(role, 'me', true)).toBe(true);
      expect(edit(role, 'maelle')).toBe(true);
    });

    it(`${role} never changes someone else's private item, or a former member's`, () => {
      expect(edit(role, 'maelle', true)).toBe(false);
      expect(edit(role, 'gone')).toBe(false);
      expect(edit(role, 'gone', true)).toBe(false);
    });
  }

  it('a viewer changes nothing', () => {
    for (const ownerId of [null, 'me', 'maelle', 'gone']) expect(edit('viewer', ownerId)).toBe(false);
  });
});
