import type { Group } from '../planning/types';
import { computeTracking } from '../tracking/actuals';
import type { EnvelopeState, Totals } from '../tracking/types';
import { computeAlerts } from './alerts';
import { type CategoryTotals, categoryTotals, groupTotals, recentFor, type UnplannedShare, unplannedShare } from './analysis';
import { computeFigures, type Figures } from './figures';
import { countedTxns } from './private';
import type { Alert, DashboardInput, DashTx, TransferMark } from './types';

export interface DashEnvelope extends EnvelopeState {
  lineId: string;
  label: string;
  planned: bigint;
}

export interface DashboardResult {
  figures: Figures;
  members: { membershipId: string; transfer: TransferMark | null; recent: DashTx[] }[];
  alerts: Alert[];
  envelopes: DashEnvelope[];
  envelopesWithinBudget: number;
  groups: { group: Group; totals: Totals }[];
  categories: CategoryTotals[];
  unplanned: UnplannedShare;
  recent: DashTx[];
}

/** Every figure of the month dashboard (FR-006). Pure: same input, same cents, on both sides. */
export function computeDashboard(input: DashboardInput): DashboardResult {
  const figures = computeFigures(input);
  const tracking = computeTracking({ lines: input.lines, txns: countedTxns(input) });
  const labels = new Map(input.lines.map((l) => [l.id, l.label]));
  const unplanned = unplannedShare(input);
  const envelopes = tracking.lines.flatMap((l): DashEnvelope[] => {
    if (!l.envelope) return [];
    const { spent, remaining, over, progressPermille, level } = l.envelope;
    return [{ lineId: l.lineId, label: labels.get(l.lineId)!, planned: l.planned, spent, remaining, over, progressPermille, level }];
  });
  return {
    figures,
    members: figures.members.map((m) => ({
      membershipId: m.membershipId,
      transfer: input.transfers.find((t) => t.membershipId === m.membershipId) ?? null,
      recent: recentFor(input.txns, input.lines, m.membershipId),
    })),
    alerts: computeAlerts(input, figures, tracking.lines, unplanned.amount),
    envelopes,
    envelopesWithinBudget: envelopes.filter((e) => e.level !== 'over').length,
    groups: groupTotals(input, tracking),
    categories: categoryTotals(input),
    unplanned,
    recent: recentFor(input.txns, input.lines, null),
  };
}
