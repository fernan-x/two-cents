import { computeDashboard, type DashboardResult } from './dashboard';
import { hidePrivate } from './private';
import type { DashboardInput } from './types';

/** All a shared image or PDF may contain (FR-027). No transaction, category or alert. */
export interface SharedSummary extends Pick<DashboardResult, 'figures' | 'groups' | 'envelopes'> {
  /** Every private line summed, the sharer's own included (FR-028); null when there is none. */
  private: { planned: bigint; spent: bigint } | null;
}

/**
 * What leaves the app when a month is shared. The figures are computed from an input that no longer
 * holds any private line, so a private label cannot reach the picture; every total stays the same.
 */
export function forSharing(input: DashboardInput): SharedSummary {
  const hidden = hidePrivate(input, null);
  const { figures, groups, envelopes } = computeDashboard(hidden);
  return {
    figures,
    groups,
    envelopes,
    private: hidden.privates.length
      ? {
          planned: hidden.privates.reduce((s, p) => s + p.planned, 0n),
          spent: hidden.privates.reduce((s, p) => s + (p.actual ?? 0n), 0n),
        }
      : null,
  };
}
