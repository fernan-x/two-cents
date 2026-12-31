import { addDays } from '../budget-month';
import { permille } from '../tracking/actuals';
import type { LineTracking } from '../tracking/types';
import type { Figures } from './figures';
import type { Alert, DashboardInput } from './types';

/** FR-016: days after the expected one before a missing payment is reported. */
const GRACE_DAYS = 3;

/** FR-014: most important first. */
const ORDER: Alert['type'][] = ['negative_plan', 'envelope_over', 'payment_missing', 'unplanned_high', 'envelope_warning', 'balance'];

const idOf = (a: Alert): string => {
  if (a.type === 'negative_plan') return a.membershipId;
  if (a.type === 'balance') return `${a.from}:${a.to}`;
  return 'lineId' in a ? a.lineId : '';
};

/**
 * Every alert of the month, sorted by the documented order, then amount descending, then id
 * (research R7). A Closed month keeps only its open balances (FR-017).
 */
export function computeAlerts(
  input: DashboardInput,
  figures: Figures,
  tracking: readonly LineTracking[],
  unplanned: bigint,
): Alert[] {
  const alerts: Alert[] = input.balances.map((b) => ({ type: 'balance', from: b.from, to: b.to, amount: b.amount }));
  if (input.status !== 'closed') {
    for (const m of figures.members)
      if (m.whatsLeft < 0n) alerts.push({ type: 'negative_plan', membershipId: m.membershipId, amount: -m.whatsLeft });

    const byId = new Map(tracking.map((l) => [l.lineId, l]));
    for (const l of tracking) {
      if (l.envelope?.level === 'over')
        alerts.push({ type: 'envelope_over', lineId: l.lineId, amount: l.envelope.over, permille: l.envelope.progressPermille });
      else if (l.envelope?.level === 'warning')
        alerts.push({ type: 'envelope_warning', lineId: l.lineId, amount: l.envelope.spent, permille: l.envelope.progressPermille });
    }

    for (const e of input.expected) {
      const line = byId.get(e.lineId);
      if (line && line.actual === null && input.today > addDays(e.expectedOn, GRACE_DAYS))
        alerts.push({ type: 'payment_missing', lineId: e.lineId, amount: line.planned, expectedOn: e.expectedOn });
    }

    // FR-015: strictly more than 10 % of the household's counted income.
    const income = figures.household.countedIncome;
    if (income > 0n && unplanned * 10n > income)
      alerts.push({ type: 'unplanned_high', amount: unplanned, permille: permille(unplanned, income)! });
  }
  return alerts.sort((a, b) => {
    if (a.type !== b.type) return ORDER.indexOf(a.type) - ORDER.indexOf(b.type);
    if (a.amount !== b.amount) return a.amount > b.amount ? -1 : 1;
    return idOf(a) < idOf(b) ? -1 : 1;
  });
}
