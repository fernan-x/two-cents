import type { Dashboard, MonthDetail } from '@two-cents/shared/contracts';
import {
  type Balance,
  computeBalances,
  computeDashboard,
  dashboardFiguresView,
  type DashboardInput,
  type DashTx,
  privateFiguresFrom,
} from '@two-cents/shared/domain';

import { toTx } from '@/features/tracking/local-tracking';
import type { LocalTransaction } from '@/features/tracking/local-transaction';

const dashTx = (row: LocalTransaction): DashTx[] => {
  const tx = toTx(row);
  return tx && !row.private ? [{ ...tx, label: row.label }] : [];
};

/**
 * The input of the shared dashboard functions, from what this device already holds: the month's plan,
 * its transactions (those waiting to sync included) and, from the server, what only it knows — the
 * other members' private totals, expected payments, transfers and balances.
 */
export function dashboardInput(
  month: MonthDetail,
  rows: readonly LocalTransaction[],
  server: Dashboard,
  today: string,
): DashboardInput {
  const contributing = new Set(server.members.map((m) => m.membershipId));
  const members = month.members
    .filter((m) => contributing.has(m.membershipId))
    .map((m) => ({ membershipId: m.membershipId, order: m.order }));
  const lines: DashboardInput['lines'] = month.lines.map((l) => ({
    id: l.id,
    seriesId: l.seriesId,
    label: l.label,
    kind: l.kind,
    categoryId: l.categoryId,
    group: l.group,
    planned: BigInt(l.totalMinor),
    isEnvelope: l.isEnvelope,
    ownerMembershipId: l.ownerMembershipId,
    isPrivate: l.isPrivate,
    subItems: l.subItems.map((s) => ({ id: s.id, amount: s.amountMinor === null ? null : BigInt(s.amountMinor) })),
    shares: Object.fromEntries(l.shares.map((s) => [s.membershipId, BigInt(s.amountMinor)])),
  }));
  return {
    status: month.month.status,
    today,
    members,
    incomes: month.incomes.map((i) => ({
      id: i.id,
      label: i.label,
      membershipId: i.membershipId,
      amount: BigInt(i.amountMinor),
      counts: i.countsTowardHousehold,
    })),
    lines,
    privates: server.privates.map(privateFiguresFrom),
    txns: rows.flatMap(dashTx),
    balances: balancesWith(server, rows.filter((r) => r._pending), members, lines),
    transfers: server.members.flatMap(({ membershipId, transfer }) =>
      transfer.doneMinor !== null && transfer.doneAt !== null
        ? [{ membershipId, amount: BigInt(transfer.doneMinor), markedAt: transfer.doneAt }]
        : [],
    ),
    expected: server.expected,
  };
}

/**
 * Who owes whom, once the waiting transactions are counted. The server's balances already hold the
 * other members' hidden transactions, so they are the starting point: "A owes B" is what a payment
 * from B to A would leave.
 */
function balancesWith(
  server: Dashboard,
  pending: readonly LocalTransaction[],
  members: DashboardInput['members'],
  lines: DashboardInput['lines'],
): readonly Balance[] {
  const known = server.alerts.flatMap((a) => (a.type === 'balance' ? [{ from: a.from, to: a.to, amount: BigInt(a.amountMinor) }] : []));
  if (pending.length === 0) return known;
  return computeBalances({
    members,
    txns: pending.flatMap(dashTx),
    lines: Object.fromEntries(lines.map((l) => [l.id, { group: l.group, shares: l.shares }])),
    settlements: known.map((b) => ({ from: b.to, to: b.from, amount: b.amount })),
  });
}

/** The dashboard recomputed on the device, in the server's shape (FR-006). */
export function localDashboard(month: MonthDetail, rows: readonly LocalTransaction[], server: Dashboard, today: string): Dashboard {
  const input = dashboardInput(month, rows, server, today);
  return { ...server, asOf: today, ...dashboardFiguresView(computeDashboard(input), input) };
}
