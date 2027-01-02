import { useInfiniteQuery } from '@tanstack/react-query';
import type { MonthStatus } from '@two-cents/shared/contracts';
import { useEffect, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Button } from '@/components/form';
import { PageTitle } from '@/components/page-title';
import { Text } from '@/components/text';
import { CircleIconButton } from '@/components/ui';
import { planningApi } from '@/features/planning/api';
import { monthTitle } from '@/features/planning/month-label';
import { planningKeys } from '@/features/planning/query-keys';

import { daysText } from './month-dates';

/** The existing months just before and after `start`; the current month is reachable without a plan. */
function useNeighbours(budgetId: string, start: string, current: string) {
  const { data, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: planningKeys.months(budgetId),
    queryFn: ({ pageParam }) => planningApi.months(budgetId, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  // Newest first.
  const starts = [...new Set([...(data?.pages.flatMap((p) => p.months.map((m) => m.start)) ?? []), current])].sort().reverse();
  const previous = starts.find((s) => s < start) ?? null;
  const next = starts.filter((s) => s > start).at(-1) ?? null;
  useEffect(() => {
    if (!previous && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [previous, hasNextPage, isFetchingNextPage, fetchNextPage]);
  return { previous, next };
}

/** Which month, where it stands, and moving to another one (spec 005 FR-002, FR-004). */
export function MonthHeader({
  budgetId,
  period,
  status,
  today,
  currentStart,
  onMonth,
}: {
  budgetId: string;
  period: { start: string; end: string };
  /** Null when the month has no plan. */
  status: MonthStatus | null;
  today: string;
  currentStart: string;
  onMonth: (start: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const { previous, next } = useNeighbours(budgetId, period.start, currentStart);
  const title = monthTitle(period, i18n.language);
  const days = daysText(t, period, status, today, i18n.language);
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex w-full max-w-120 items-center gap-2 large-text:flex-wrap large-text:justify-between">
        {previous ? <CircleIconButton icon="arrowL" label={t('dashboard.months.previous')} onClick={() => onMonth(previous)} /> : <span className="size-11" />}
        <PageTitle name={title} className="flex flex-1 justify-center large-text:order-first large-text:basis-full">
          <Link
            to={`/budgets/${budgetId}/months`}
            aria-label={t('dashboard.months.all', { month: title })}
            className="inline-flex min-h-11 items-center rounded-sm px-2 text-center text-2xl/[1.25] font-bold tracking-tight hover:underline">
            {title}
          </Link>
        </PageTitle>
        {next ? <CircleIconButton icon="arrowR" label={t('dashboard.months.next')} onClick={() => onMonth(next)} /> : <span className="size-11" />}
      </div>
      <Text as="p" type="small" color="muted" className="text-center" aria-live="polite">
        {status ? `${t(`planning.status.${status}`)} · ${days}` : days}
      </Text>
      {period.start !== currentStart ? <Button variant="link" label={t('dashboard.months.current')} onClick={() => onMonth(currentStart)} /> : null}
    </div>
  );
}

/** "Us" or one member (spec 005 FR-003). The view shown is also written out, never only highlighted. */
export function ViewSwitch({ members, who, onChange }: { members: { membershipId: string; name: string }[]; who: string | null; onChange: (who: string | null) => void }) {
  const { t } = useTranslation();
  const group = useId();
  const options = [{ id: null as string | null, label: t('dashboard.view.household') }, ...members.map((m) => ({ id: m.membershipId, label: m.name }))];
  const selected = members.find((m) => m.membershipId === who);
  return (
    <div className="flex flex-col gap-1">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{t('dashboard.view.label')}</legend>
        {options.map((o) => (
          <label
            key={o.id ?? 'us'}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-full border bg-background-element px-4 text-sm/5 font-bold text-text has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-text">
            <input type="radio" name={group} checked={o.id === who} onChange={() => onChange(o.id)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </fieldset>
      <Text as="p" type="small" color="muted" aria-live="polite">
        {selected ? t('dashboard.view.showing', { name: selected.name }) : t('dashboard.view.showingHousehold')}
      </Text>
    </div>
  );
}
