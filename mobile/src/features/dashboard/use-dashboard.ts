import { type QueryKey, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Dashboard, DashboardResponse, MonthDetail, NoPlan, TrendsView } from '@two-cents/shared/contracts';
import { localDateIn } from '@two-cents/shared/domain';
import { useIsFocused } from 'expo-router';
import { useMemo, useState } from 'react';

import { useBudget } from '@/features/budgets/use-can';
import { planningKeys } from '@/features/planning/query-keys';
import { useAppActive, useMonth } from '@/features/planning/use-month';
import type { LocalTransaction } from '@/features/tracking/mutations';
import { trackingKeys } from '@/features/tracking/query-keys';
import { useMonthTransactions } from '@/features/tracking/use-tracking';

import { dashboardApi } from './api';
import { localDashboard } from './local-dashboard';
import { dashboardKeys } from './query-keys';

/** Same cadence as the month and tracking screens (research R4). */
export const DASHBOARD_POLL_MS = 2000;

type Conditional<T> = { notModified: true } | { notModified: false; data: T };

/** A conditional GET on the cached tag; an unchanged answer keeps the cached object. */
function useTagged<T extends { tag: string }>(
  key: QueryKey,
  get: (etag: string | null) => Promise<Conditional<T>>,
  options: { poll: boolean; onChange?: () => void; enabled?: boolean },
) {
  const client = useQueryClient();
  return useQuery({
    queryKey: key,
    enabled: options.enabled ?? true,
    queryFn: async (): Promise<T> => {
      const cached = client.getQueryData<T>(key);
      const result = await get(cached ? `"${cached.tag}"` : null);
      if (result.notModified) {
        if (!cached) throw new Error('304 without cached data');
        return cached;
      }
      if (cached) options.onChange?.();
      return result.data;
    },
    refetchInterval: options.poll ? DASHBOARD_POLL_MS : false,
    refetchIntervalInBackground: false,
  });
}

export interface DashboardData {
  data: Dashboard | NoPlan | undefined;
  /** What the figures are made of, for drill-downs. */
  month: MonthDetail | undefined;
  rows: readonly LocalTransaction[];
  today: string;
  /** Some transactions are not on the server yet; the figures already count them. */
  pending: boolean;
  isPending: boolean;
  error: unknown;
  /** When the server last confirmed the figures (ms), for "updated at". */
  updatedAt: number;
  refetch: () => Promise<unknown>;
}

/**
 * One month's dashboard: the saved one at once, refreshed every 2 s while shown. While transactions
 * wait to sync, the same figures are recomputed on the device with the shared functions.
 *
 * The plan and the transactions are not polled: a new dashboard tag says when to fetch them again.
 */
export function useDashboard(budgetId: string, monthStart: string): DashboardData {
  const client = useQueryClient();
  const focused = useIsFocused();
  const active = useAppActive();
  const timeZone = useBudget(budgetId).data?.timeZone ?? 'Europe/Paris';
  const today = localDateIn(new Date(), timeZone);

  const server = useTagged<DashboardResponse>(
    dashboardKeys.month(budgetId, monthStart),
    (etag) => dashboardApi.month(budgetId, monthStart, etag),
    {
      poll: focused && active,
      onChange: () => {
        for (const queryKey of [
          planningKeys.month(budgetId, monthStart),
          trackingKeys.transactions(budgetId, monthStart),
          dashboardKeys.trends(budgetId, monthStart),
        ])
          void client.invalidateQueries({ queryKey });
      },
    },
  );
  const ready = server.data?.state === 'ready' ? server.data : null;
  const month = useMonth(budgetId, monthStart, { poll: false, enabled: !!ready }).data;
  const rows = useMonthTransactions(budgetId, monthStart, { poll: false, enabled: !!ready }).data?.transactions;

  const pending = !!rows?.some((r) => r._pending);
  // Once sent, a transaction is no longer pending but the dashboard on hand predates it: keep the
  // device's figures until the tag moves, so an amount never drops and comes back.
  const [pendingTag, setPendingTag] = useState<string | null>(null);
  if (pending && ready && ready.tag !== pendingTag) setPendingTag(ready.tag);
  const local = pending || (ready !== null && ready.tag === pendingTag);

  const data = useMemo(
    () => (local && ready && month && rows ? localDashboard(month, rows, ready, today) : server.data),
    [local, ready, month, rows, today, server.data],
  );
  return {
    data,
    month,
    rows: rows ?? [],
    today,
    pending,
    isPending: server.isPending,
    error: server.error,
    updatedAt: server.dataUpdatedAt,
    refetch: server.refetch,
  };
}

/** Six months of figures: fetched when shown and when the dashboard changes, never polled (R4). */
export function useTrends(budgetId: string, monthStart: string, enabled: boolean) {
  return useTagged<TrendsView>(
    dashboardKeys.trends(budgetId, monthStart),
    (etag) => dashboardApi.trends(budgetId, monthStart, etag),
    { poll: false, enabled },
  );
}
