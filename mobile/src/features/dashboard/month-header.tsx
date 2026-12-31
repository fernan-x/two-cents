import { useInfiniteQuery } from '@tanstack/react-query';
import type { MonthStatus } from '@two-cents/shared/contracts';
import * as Haptics from 'expo-haptics';
import { type Href, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { CircleIconButton } from '@/components/ui';
import { FontFamily, MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { planningApi } from '@/features/planning/api';
import { monthTitle } from '@/features/planning/month-label';
import { planningKeys } from '@/features/planning/query-keys';
import { useTheme } from '@/hooks/use-theme';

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

/** Which month, where it stands, and moving to another one (FR-002, FR-004). */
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
  const router = useRouter();
  const { previous, next } = useNeighbours(budgetId, period.start, currentStart);
  const title = monthTitle(period, i18n.language);
  const days = daysText(t, period, status, today, i18n.language);
  return (
    <View style={styles.header}>
      <View style={styles.row}>
        {previous ? (
          <CircleIconButton icon="arrowL" accessibilityLabel={t('dashboard.months.previous')} onPress={() => onMonth(previous)} />
        ) : (
          <View style={styles.side} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('dashboard.months.all', { month: title })}
          onPress={() => router.push(`/budgets/${budgetId}/months` as Href)}
          style={styles.center}>
          <ThemedText style={styles.title} maxFontSizeMultiplier={1.5}>{title}</ThemedText>
        </Pressable>
        {next ? (
          <CircleIconButton icon="arrowR" accessibilityLabel={t('dashboard.months.next')} onPress={() => onMonth(next)} />
        ) : (
          <View style={styles.side} />
        )}
      </View>
      <ThemedText themeColor="textSecondary" type="small" style={styles.status}>
        {status ? `${t(`planning.status.${status}`)} · ${days}` : days}
      </ThemedText>
      {period.start !== currentStart ? (
        <Button variant="link" label={t('dashboard.months.current')} onPress={() => onMonth(currentStart)} />
      ) : null}
    </View>
  );
}

/** "Us" or one member (FR-003). The view shown is also written out, never only highlighted. */
export function ViewSwitch({
  members,
  who,
  onChange,
}: {
  members: { membershipId: string; name: string }[];
  who: string | null;
  onChange: (who: string | null) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const options = [{ id: null as string | null, label: t('dashboard.view.household') }, ...members.map((m) => ({ id: m.membershipId, label: m.name }))];
  const selected = members.find((m) => m.membershipId === who);
  return (
    <View style={styles.switch}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('dashboard.view.label')} style={styles.options}>
        {options.map((o) => {
          const on = o.id === who;
          return (
            <Pressable
              key={o.id ?? 'us'}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ checked: on, selected: on }}
              onPress={() => {
                void Haptics.selectionAsync();
                onChange(o.id);
              }}
              style={[styles.option, { backgroundColor: on ? theme.primary : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }]}>
              <ThemedText type="smallBold" style={{ color: on ? theme.onPrimary : theme.text }}>
                {o.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
        {selected ? t('dashboard.view.showing', { name: selected.name }) : t('dashboard.view.showingHousehold')}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  side: { width: MinTouchTarget },
  center: { flex: 1, minHeight: MinTouchTarget, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, lineHeight: 30, fontFamily: FontFamily.bold, letterSpacing: -0.48, textAlign: 'center' },
  status: { textAlign: 'center' },
  switch: { gap: Spacing.one },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  option: { minHeight: MinTouchTarget, paddingHorizontal: Spacing.three, borderRadius: Radius.full, borderWidth: 1, justifyContent: 'center' },
});
