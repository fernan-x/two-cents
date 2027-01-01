import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { BudgetDetail, Dashboard, MonthDetail, TransactionView } from '@two-cents/shared/contracts';
import {
  computeDashboard,
  dashboardFiguresView,
  type DashboardInput,
  type DashLine,
  type DashTx,
  hidePrivate,
} from '@two-cents/shared/domain';
import { createMemoryRouter, type RouteObject, RouterProvider } from 'react-router';

import { DialogsProvider } from '@/components/dialogs';
import { budgetKeys } from '@/features/budgets/query-keys';
import { BUDGET_ID, budgetDetail, member } from '@/features/budgets/test-utils';
import { planningKeys } from '@/features/planning/query-keys';
import type { ListData, LocalTransaction } from '@/features/tracking/local-transaction';
import { trackingKeys } from '@/features/tracking/query-keys';
import i18n from '@/i18n';

import { dashboardKeys } from './query-keys';

export { BUDGET_ID };
export const START = '2026-11-01';
export const END = '2026-11-30';
export const MAELLE = 'maelle';
export const FABIEN = 'fabien';

const line = (id: string, planned: bigint, over: Partial<DashLine> = {}): DashLine => ({
  id,
  seriesId: id,
  label: id,
  kind: 'expense',
  categoryId: null,
  group: 'recurring_shared',
  planned,
  isEnvelope: false,
  ownerMembershipId: null,
  isPrivate: false,
  subItems: [],
  shares: over.ownerMembershipId ? { [over.ownerMembershipId]: planned } : { [MAELLE]: planned / 2n, [FABIEN]: planned / 2n },
  ...over,
});

export const txn = (id: string, amount: bigint, lineId: string | null, over: Partial<DashTx> = {}): DashTx => ({
  id,
  label: id,
  date: '2026-11-10',
  amount,
  payer: { kind: 'joint' },
  method: 'joint_card',
  isPlanned: lineId !== null,
  isShared: false,
  parts: lineId ? [{ lineId, subItemId: null, amount }] : [],
  ...over,
});

/**
 * Novembre 2026 on the 12th, small enough to check by hand. Maëlle (the viewer) has 1 050,00 € left,
 * Fabien 1 445,00 €. Courses is over by 20,00 €, Essence at 85 %. Fabien has one private line.
 */
export const november = (over: Partial<DashboardInput> = {}): DashboardInput => ({
  status: 'active',
  today: '2026-11-12',
  members: [
    { membershipId: MAELLE, order: 0 },
    { membershipId: FABIEN, order: 1 },
  ],
  incomes: [
    { id: 'i1', label: 'Salaire', membershipId: MAELLE, amount: 200000n, counts: true },
    { id: 'i2', label: 'Salaire', membershipId: FABIEN, amount: 250000n, counts: true },
    { id: 'i3', label: 'Tickets', membershipId: FABIEN, amount: 10000n, counts: false },
  ],
  lines: [
    line('Loyer', 100000n, { categoryId: 'housing' }),
    line('Courses', 40000n, { isEnvelope: true, categoryId: 'food' }),
    line('Essence', 20000n, { isEnvelope: true }),
    line('Livret', 30000n, { kind: 'savings', categoryId: 'savings' }),
    line('Escalade', 5500n, { group: 'personal', ownerMembershipId: FABIEN }),
    line('Surprise', 5000n, { group: 'personal', ownerMembershipId: FABIEN, isPrivate: true }),
  ],
  privates: [],
  txns: [
    txn('Virement loyer', 100000n, 'Loyer', { date: '2026-11-02' }),
    txn('Leclerc', 42000n, 'Courses', { date: '2026-11-03' }),
    txn('Total', 17000n, 'Essence', { date: '2026-11-04' }),
    txn('Restaurant', 3000n, null, { date: '2026-11-05', payer: { kind: 'member', membershipId: MAELLE } }),
    txn('Bijoutier', 1200n, 'Surprise', { date: '2026-11-06', payer: { kind: 'member', membershipId: FABIEN } }),
  ],
  balances: [],
  transfers: [],
  expected: [],
  ...over,
});

const isHidden = (input: DashboardInput, viewer: string) => (id: string | null) =>
  input.lines.some((l) => l.id === id && l.isPrivate && l.ownerMembershipId !== viewer);

/** What the server answers to `viewer`. */
export function serverDashboard(input: DashboardInput, viewer = MAELLE, tag = '1'): Dashboard {
  const seen = hidePrivate(input, viewer);
  return {
    state: 'ready',
    monthStart: START,
    monthEnd: END,
    status: input.status,
    tag,
    asOf: input.today,
    currency: 'EUR',
    planInvite: null,
    ...dashboardFiguresView(computeDashboard(seen), seen),
  };
}

export function serverMonth(input: DashboardInput, viewer = MAELLE): MonthDetail {
  const hidden = isHidden(input, viewer);
  return {
    month: { start: START, end: END, status: input.status, revision: '1', createdFrom: 'scratch', activatedAt: null, closedAt: null },
    currency: 'EUR',
    members: [
      { membershipId: MAELLE, displayName: 'Maëlle', formerMember: false, isMe: viewer === MAELLE, order: 0 },
      { membershipId: FABIEN, displayName: 'Fabien', formerMember: false, isMe: viewer === FABIEN, order: 1 },
    ],
    incomes: input.incomes.map((i, position) => ({
      id: i.id,
      membershipId: i.membershipId,
      label: i.label,
      amountMinor: String(i.amount),
      countsTowardHousehold: i.counts,
      isMealVoucher: false,
      toConfirm: false,
      isPrimary: true,
      position,
      version: 1,
      editable: false,
    })),
    lines: input.lines
      .filter((l) => !hidden(l.id))
      .map((l, position) => ({
        id: l.id,
        seriesId: l.seriesId,
        group: l.group,
        kind: l.kind,
        label: l.label,
        categoryId: l.categoryId,
        isEnvelope: l.isEnvelope,
        subItems: [],
        ownerMembershipId: l.ownerMembershipId,
        isPrivate: l.isPrivate,
        splitMode: l.ownerMembershipId ? null : 'custom',
        payerMembershipId: null,
        totalMinor: String(l.planned),
        shares: Object.entries(l.shares).map(([membershipId, a]) => ({ membershipId, amountMinor: String(a) })),
        formula: null,
        position,
        version: 1,
        isException: false,
        usualTotalMinor: null,
        needsReview: false,
        needsIncome: false,
        editable: true,
      })),
    privateAggregates: [],
    summary: {} as MonthDetail['summary'],
    actuals: null,
    flags: { incomesToConfirm: [], linesNeedReview: [], linesNeedIncome: [] },
    can: { editShared: true, changeStatus: [] },
  };
}

export function serverRows(input: DashboardInput, viewer = MAELLE): LocalTransaction[] {
  const hidden = isHidden(input, viewer);
  return input.txns.map((t): TransactionView => {
    if (t.parts.some((p) => hidden(p.lineId)))
      return { private: true, id: t.id, monthStart: START, date: t.date, ownerMembershipId: FABIEN } as TransactionView;
    return {
      private: false,
      id: t.id,
      monthStart: START,
      date: t.date,
      amountMinor: String(t.amount),
      currency: 'EUR',
      isRefund: false,
      label: t.label,
      payer: t.payer,
      paymentMethod: t.method,
      isPlanned: t.isPlanned,
      isShared: t.isShared,
      note: null,
      parts: t.parts.map((p, i) => ({ id: `${t.id}-${i}`, lineId: p.lineId, subItemId: null, amountMinor: String(p.amount), needsReview: false })),
      receipts: [],
      origin: 'quick_add',
      recurringRuleId: null,
      version: 1,
      createdAt: '2026-11-10T10:00:00.000Z',
      createdBy: null,
      updatedAt: '2026-11-10T10:00:00.000Z',
      updatedBy: null,
      can: { edit: true, delete: true },
    } as TransactionView;
  });
}

export const household = (over: Partial<BudgetDetail> = {}) =>
  budgetDetail('member', {
    myIncomeMissing: false,
    members: [
      member({ membershipId: MAELLE, displayName: 'Maëlle', role: 'member', isMe: true }),
      member({ membershipId: FABIEN, displayName: 'Fabien', role: 'owner' }),
    ],
    ...over,
  });

const category = (id: string, position: number) => ({ id, systemKey: id, name: null, position });

/** Cache entries of a month as it is after a first successful load. */
export const loaded = (input: DashboardInput, over: Partial<Dashboard> = {}): [readonly unknown[], unknown][] => [
  [dashboardKeys.month(BUDGET_ID, START), { ...serverDashboard(input), ...over }],
  [planningKeys.month(BUDGET_ID, START), serverMonth(input)],
  [trackingKeys.transactions(BUDGET_ID, START), { monthStart: START, revision: '1', transactions: serverRows(input) } satisfies ListData],
  [planningKeys.categories(BUDGET_ID), { categories: [category('housing', 0), category('food', 1), category('savings', 2)] }],
];

/** Opens `address` with a query cache already holding the budget. */
export async function renderAt(routes: RouteObject[], address: string, cache: [readonly unknown[], unknown][], detail: BudgetDetail = household()) {
  await i18n.changeLanguage('fr');
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  client.setQueryData(budgetKeys.detail(BUDGET_ID), detail);
  for (const [key, value] of cache) client.setQueryData(key, value);
  const router = createMemoryRouter(routes, { initialEntries: [address] });
  render(
    <QueryClientProvider client={client}>
      <DialogsProvider>
        <RouterProvider router={router} />
      </DialogsProvider>
    </QueryClientProvider>,
  );
  return { client, router };
}

/** Freezes the date only; timers and promises run normally. */
export const freeze = (iso: string) => vi.useFakeTimers({ now: new Date(iso), toFake: ['Date'] });
