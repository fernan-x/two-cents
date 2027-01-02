import type { BudgetDetail, MemberView, Role } from '@two-cents/shared/contracts';

export const BUDGET_ID = '00000000-0000-7000-8000-0000000000b1';

export function member(overrides: Partial<MemberView> = {}): MemberView {
  return {
    membershipId: '00000000-0000-7000-8000-000000000001',
    userId: '00000000-0000-7000-8000-0000000000a1',
    displayName: 'Fabien',
    avatarKey: 'initials',
    colorKey: 'blue',
    role: 'owner',
    joinedAt: '2026-11-01T10:00:00.000Z',
    isMe: false,
    currentMonthIncome: null,
    ...overrides,
  };
}

export function budgetDetail(myRole: Role, overrides: Partial<BudgetDetail> = {}): BudgetDetail {
  return {
    id: BUDGET_ID,
    name: 'Maison Maëlle & Fabien',
    currency: 'EUR',
    myRole,
    memberCount: 2,
    lastOpenedAt: null,
    monthStartDay: 1,
    timeZone: 'Europe/Paris',
    currentMonth: { start: '2026-11-01', end: '2026-11-30' },
    pendingMonthStartDay: null,
    members: [member()],
    myIncomeMissing: myRole !== 'viewer',
    currencyLocked: false,
    ...overrides,
  };
}
