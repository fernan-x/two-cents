import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LineView, MonthDetail } from '@two-cents/shared/contracts';
import { addDays, reviewSummary, type ReviewSummary } from '@two-cents/shared/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/auth/api-client';
import { dashboardKeys } from '@/features/dashboard/query-keys';
import { useDashboard } from '@/features/dashboard/use-dashboard';
import { planningApi } from '@/features/planning/api';
import { ownedLabel } from '@/features/planning/plan-sections';
import { planningKeys } from '@/features/planning/query-keys';

import { habitsApi } from './api';
import { habitsKeys } from './query-keys';

export const REVIEW_STEPS = ['well', 'drifted', 'adjust', 'confirm'] as const;

/** What the couple typed so far; nothing is sent before they confirm (FR-015). */
interface Draft {
  step: number;
  /** The dashboard tag when the review started: the figures the couple talked about. */
  tag?: string;
  /** By line series. `minor` is null while the text is not an amount. */
  amounts: Record<string, { text: string; minor: string | null; only: boolean }>;
}

export interface AdjustableLine {
  seriesId: string;
  label: string;
  /** Next month's amount if nothing changes. */
  baseMinor: string;
  drifted: boolean;
}

export interface Adjustment {
  seriesId: string;
  label: string;
  fromMinor: string;
  totalMinor: string;
  only: boolean;
}

/** What a line will be next month: the copy of a month drops its one-time amounts (spec 003). */
const upcoming = (l: LineView, copied: boolean) => (copied ? (l.usualTotalMinor ?? l.totalMinor) : l.totalMinor);

/** Everything the review screen shows and does (spec 006 US2). */
export function useReview(budgetId: string, monthStart: string) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { data, month, rows, pending, error, refetch } = useDashboard(budgetId, monthStart);
  const d = data?.state === 'ready' ? data : null;
  const nextStart = d ? addDays(d.monthEnd, 1) : null;

  const nextKey = habitsKeys.next(budgetId, nextStart ?? '');
  const next = useQuery({
    queryKey: nextKey,
    enabled: nextStart !== null,
    queryFn: async (): Promise<{ month: MonthDetail | null }> => {
      try {
        const result = await planningApi.month(budgetId, nextStart!, null);
        return { month: result.notModified ? null : result.data };
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return { month: null };
        throw e;
      }
    },
    refetchOnMount: 'always',
  });

  const draftKey = habitsKeys.draft(budgetId, monthStart);
  const [draft, setDraft] = useState<Draft>(() => client.getQueryData<Draft>(draftKey) ?? { step: 0, amounts: {} });
  const update = (change: Partial<Draft>) => {
    const value = { ...draft, ...change };
    setDraft(value);
    // The saved cache keeps it, so a review left halfway is resumed even after a reload.
    client.setQueryData(draftKey, value);
  };

  const complete = useMutation({
    mutationFn: (adjustments: Adjustment[]) =>
      habitsApi.completeReview(budgetId, monthStart, {
        tag: draft.tag!,
        nextRevision: next.data?.month?.month.revision ?? null,
        adjustments: adjustments.map((a) => ({
          seriesId: a.seriesId,
          totalMinor: a.totalMinor,
          scope: a.only ? 'this_month_only' : 'from_this_month_on',
        })),
      }),
    onSuccess: (view) => {
      client.setQueryData(habitsKeys.view(budgetId), view);
      client.removeQueries({ queryKey: draftKey });
    },
    // Closed, or refused because figures changed: both ways what is shown must be read again.
    onSettled: () => {
      for (const queryKey of [dashboardKeys.all(budgetId), planningKeys.months(budgetId), planningKeys.month(budgetId, monthStart), nextKey])
        void client.invalidateQueries({ queryKey });
    },
  });

  let summary: ReviewSummary | null = null;
  let privateMinor = 0n;
  let lines: AdjustableLine[] = [];
  /** Lines of this month over plan whose next amount can be changed here. */
  let adjustable = new Set<string>();
  if (d && month) {
    const own = month.lines.filter((l) => l.isPrivate);
    const privateLineIds = new Set(own.map((l) => l.id));
    // Both people look at this screen: my private lines are counted with the others' (FR-016).
    privateMinor =
      own.reduce((sum, l) => sum + BigInt(l.totalMinor), 0n) + d.privates.reduce((sum, p) => sum + BigInt(p.plannedMinor), 0n);
    const lineOf = (txnId: string) => {
      const row = rows.find((r) => r.id === txnId);
      return row && !row.private ? row.parts : null;
    };
    summary = reviewSummary({
      envelopes: d.envelopes.map((e) => ({ lineId: e.lineId, label: e.label, plannedMinor: e.plannedMinor, spentMinor: e.spent })),
      unplanned: d.unplanned.top
        // Not on the device yet: it might be private, so it is left out.
        .filter((x) => lineOf(x.id)?.every((p) => p.lineId === null || !privateLineIds.has(p.lineId)))
        .map((x) => ({ id: x.id, label: x.label, amountMinor: x.amountMinor, lineId: x.lineId })),
      privateLineIds,
    });

    const copied = !next.data?.month?.lines.length;
    const drifted = new Set(summary.drifted.map((x) => month.lines.find((l) => l.id === x.id)?.seriesId));
    lines = (copied ? month.lines : next.data!.month!.lines)
      .filter((l) => l.group !== 'one_off_shared' && !l.isPrivate && l.editable)
      .map((l) => ({ seriesId: l.seriesId, label: ownedLabel(t, month, l), baseMinor: upcoming(l, copied), drifted: drifted.has(l.seriesId) }))
      .sort((a, b) => Number(b.drifted) - Number(a.drifted));
    const offered = new Set(lines.map((l) => l.seriesId));
    adjustable = new Set(month.lines.filter((l) => offered.has(l.seriesId)).map((l) => l.id));
  }

  const adjustments = lines.flatMap((l): Adjustment[] => {
    const typed = draft.amounts[l.seriesId];
    if (!typed?.minor || typed.minor === l.baseMinor) return [];
    return [{ seriesId: l.seriesId, label: l.label, fromMinor: l.baseMinor, totalMinor: typed.minor, only: typed.only }];
  });
  return {
    d,
    ready: summary !== null && next.data !== undefined,
    error: error ?? next.error,
    refetch: () => Promise.all([refetch(), next.refetch()]),
    pending,
    summary,
    privateMinor: privateMinor.toString(),
    nextStart,
    createsNext: !next.data?.month?.lines.length,
    lines,
    adjustable,
    adjustments,
    invalid: lines.some((l) => draft.amounts[l.seriesId]?.text && draft.amounts[l.seriesId].minor === null),
    draft,
    /** The partner, or a late sync, changed the month during the review. */
    changed: d !== null && draft.tag !== undefined && draft.tag !== d.tag,
    // Leaving the first step fixes the figures being discussed.
    setStep: (step: number) => update(draft.step === 0 ? { step, tag: d?.tag } : { step }),
    restart: () => update({ step: 0, tag: undefined }),
    setAmount: (line: AdjustableLine, value: Partial<Draft['amounts'][string]>, baseText: string) =>
      update({
        amounts: {
          ...draft.amounts,
          [line.seriesId]: { ...(draft.amounts[line.seriesId] ?? { text: baseText, minor: line.baseMinor, only: false }), ...value },
        },
      }),
    complete,
  };
}
