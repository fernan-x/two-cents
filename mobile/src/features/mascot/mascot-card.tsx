import { useQueryClient } from '@tanstack/react-query';
import type { Celebration, Dashboard, MonthDetail } from '@two-cents/shared/contracts';
import { fluffLevel, mascotMood, worstOverrun } from '@two-cents/shared/domain';
import * as Haptics from 'expo-haptics';
import { type Href, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { asOf } from '@/features/habits/check-in';
import { useHabits } from '@/features/habits/use-habits';
import { monthTitle } from '@/features/planning/month-label';
import { runTrackingMutation } from '@/features/tracking/mutations';

import { Dog } from './dog';
import { useCelebration } from './use-celebration';
import { useDogName } from './use-mascot';

const DOG = 120;
/** How far a finger slides over the coat before it counts as a stroke of the brush. */
const STROKE = 60;

/**
 * The household's Samoyed (US3): how the month feels, in one pose and one sentence. `d` is the
 * current month, or null without a plan.
 */
export function MascotCard({
  budgetId,
  today,
  d,
  month,
  canWrite,
}: {
  budgetId: string;
  today: string;
  d: Dashboard | null;
  month: MonthDetail | undefined;
  canWrite: boolean;
}) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const client = useQueryClient();
  const { data } = useHabits(budgetId);
  const shown = data?.preferences.mascot ? data : null;
  const name = useDogName(shown?.mascot.name);
  const { current: celebrations, end } = useCelebration(budgetId, shown?.celebrations ?? NONE);
  const [brushed, setBrushed] = useState(0);

  const view = shown ? asOf(shown, today) : null;
  const checkedIn = view?.streak.checkedInToday ?? false;
  const brush = () => {
    void Haptics.selectionAsync();
    setBrushed((n) => n + 1);
    // FR-022: only a day without any check-in is confirmed; it is queued offline like a transaction.
    if (!checkedIn) void runTrackingMutation(client, 'nothingSpent', { budgetId, day: today }).catch(() => undefined);
  };
  const strokes = useBrush(brush, canWrite);
  if (!view) return null;

  const planned = d?.planInvite === null ? d : null;
  // Until the plan is loaded, whether a line is private is unknown: it then counts as private.
  const open = new Set(month?.lines.filter((l) => !l.isPrivate).map((l) => l.id));
  const hidden = new Set(planned?.envelopes.map((e) => e.lineId).filter((id) => !open.has(id)));
  const over = planned ? worstOverrun(planned.envelopes, hidden) : null;
  const mood = mascotMood({
    today,
    celebrating: celebrations.length > 0,
    lastCheckIn: view.lastCheckIn,
    overrun: over !== null,
    leftOver: planned ? BigInt(planned.household.leftOverMinor) : null,
  });

  const celebrationText = (c: Celebration) =>
    c.type === 'month'
      ? t('mascot.celebration.month', { month: monthTitle({ start: c.monthStart, end: c.monthEnd }, i18n.language) })
      : c.type === 'streak'
        ? t('mascot.celebration.streak', { count: c.days })
        : t('mascot.celebration.goal', { goal: c.goalName, percent: c.percent });
  const go = (path: string) => router.push(`/budgets/${budgetId}${path}` as Href);
  const overLabel = planned?.envelopes.find((e) => e.lineId === over)?.label;
  const action =
    mood === 'zoomies'
      ? { label: t('mascot.celebration.close'), run: end }
      : mood === 'asleep' && canWrite
        ? { label: t('mascot.wake', { name }), run: () => go('/transactions/new') }
        : mood === 'puppy_eyes' && planned
          ? { label: t('mascot.look', { label: overLabel }), run: () => go(`/months/${planned.monthStart}/envelope/${over}`) }
          : null;
  const dog = <Dog mood={mood} fluff={fluffLevel(view.streak.current)} collar={view.mascot.collar} size={DOG} play={brushed} />;

  return (
    <Card>
      <View style={styles.row}>
        <View {...strokes.panHandlers}>
          {/* The same action is written out beside it, so screen readers skip the picture. */}
          {action ? (
            <Pressable testID="mascot-tap" accessible={false} onPress={action.run}>
              {dog}
            </Pressable>
          ) : (
            dog
          )}
        </View>
        <View style={styles.flex}>
          <View accessibilityLiveRegion="polite">
            <ThemedText type="smallBold">{t(`mascot.mood.${mood}`, { name })}</ThemedText>
            {celebrations.map((c) => (
              <ThemedText key={c.key} type="small">
                {celebrationText(c)}
              </ThemedText>
            ))}
            {brushed > 0 && mood !== 'zoomies' ? (
              <ThemedText type="small" themeColor="textSecondary">
                {t('mascot.brushed')}
              </ThemedText>
            ) : null}
          </View>
          {action ? (
            <Pressable accessibilityRole="button" accessibilityLabel={action.label} onPress={action.run} style={styles.action}>
              <ThemedText type="smallBold" themeColor="primary">
                {action.label}
              </ThemedText>
            </Pressable>
          ) : null}
        </View>
      </View>
      {canWrite ? (
        <Button variant={checkedIn ? 'link' : 'secondary'} label={t(checkedIn ? 'mascot.brush' : 'mascot.brushNothing', { name })} onPress={brush} />
      ) : null}
      {canWrite && view.mascot.name === null ? (
        <Button variant="link" label={t('mascot.giveName')} onPress={() => go('/mascot')} />
      ) : null}
    </Card>
  );
}

const NONE: readonly Celebration[] = [];

/** Sideways strokes over the dog. Up and down stays with the page, which keeps scrolling. */
function useBrush(onBrush: () => void, enabled: boolean) {
  return useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_e, g) => enabled && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_e, g) => {
          if (Math.abs(g.dx) >= STROKE) onBrush();
        },
      }),
    [enabled, onBrush],
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1 },
  action: { minHeight: MinTouchTarget, justifyContent: 'center' },
});
