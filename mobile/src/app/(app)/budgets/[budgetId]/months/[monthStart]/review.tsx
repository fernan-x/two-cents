import { addDays } from '@two-cents/shared/domain';
import { type Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Switch, View } from 'react-native';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Card, IconBubble, IconLabel } from '@/components/ui';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { formatMinor } from '@/features/budgets/format';
import { REVIEW_STEPS, useReview } from '@/features/habits/use-review';
import { useHabits } from '@/features/habits/use-habits';
import { AmountField, amountInputText } from '@/features/planning/amount-field';
import { monthTitle } from '@/features/planning/month-label';
import { useIsOnline } from '@/features/planning/online';
import { useTheme } from '@/hooks/use-theme';

/**
 * The monthly review (spec 006 US2): what went well, what moved, next month's amounts, then one
 * confirmation. Nothing changes before it, and it is made to be read by both people on one phone.
 */
export default function ReviewScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const online = useIsOnline();
  const { budgetId, monthStart } = useLocalSearchParams<{ budgetId: string; monthStart: string }>();
  const review = useReview(budgetId, monthStart);
  const habits = useHabits(budgetId).data;
  const [showAll, setShowAll] = useState(false);
  const { d, summary } = review;

  if (!d || !summary || !review.ready)
    return (
      <Page>
        {review.error ? (
          <>
            <ErrorBanner message={errorMessage(t, review.error)} />
            <Button label={t('common.retry')} onPress={() => void review.refetch()} />
          </>
        ) : (
          <ActivityIndicator accessibilityLabel={t('common.loading')} />
        )}
      </Page>
    );

  const money = (minor: string) => formatMinor(minor, d.currency, i18n.language);
  const thisMonth = monthTitle({ start: d.monthStart, end: d.monthEnd }, i18n.language);
  const nextMonth = monthTitle({ start: review.nextStart!, end: addDays(review.nextStart!, 27) }, i18n.language);

  if (review.complete.isSuccess)
    return (
      <Page>
        <Card>
          <View style={styles.done} accessibilityLiveRegion="polite">
            <IconBubble icon="trophy" tone="success" size={64} />
            <ThemedText type="subtitle" accessibilityRole="header" style={styles.center}>
              {t('habits.review.done.title')}
            </ThemedText>
            <ThemedText style={styles.center}>{t('habits.review.done.body', { month: thisMonth })}</ThemedText>
          </View>
        </Card>
        <Button label={t('habits.review.done.action')} onPress={() => router.dismissTo(`/budgets/${budgetId}` as Href)} />
      </Page>
    );
  // Closed meanwhile, on this phone or the other.
  if (d.status !== 'active')
    return (
      <Page>
        <ThemedText>{d.status === 'closed' ? t('habits.review.done.body', { month: thisMonth }) : t('habits.review.unavailable')}</ThemedText>
      </Page>
    );

  const index = Math.min(review.draft.step, REVIEW_STEPS.length - 1);
  const step = REVIEW_STEPS[index];
  const title = {
    well: t('habits.review.well.title'),
    drifted: t('habits.review.drifted.title'),
    adjust: t('habits.review.adjust.title', { month: nextMonth }),
    confirm: t('habits.review.confirm.title'),
  }[step];
  const saved = d.household.savedMinor;
  const streak = habits?.preferences.streak ? habits.streak.current : 0;
  const lines = review.lines.filter((l) => showAll || l.drifted || review.draft.amounts[l.seriesId]);

  return (
    <Page>
      <View style={styles.heading}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('habits.review.step', { step: index + 1, total: REVIEW_STEPS.length })}
        </ThemedText>
        <ThemedText type="subtitle" accessibilityRole="header">
          {title}
        </ThemedText>
      </View>

      {step === 'well' ? (
        <Card>
          {summary.wentWell.map((e) => (
            <IconLabel
              key={e.lineId}
              icon="check"
              label={
                e.leftMinor === '0'
                  ? t('habits.review.well.exact', { label: e.label })
                  : t('habits.review.well.left', { label: e.label, amount: money(e.leftMinor) })
              }
            />
          ))}
          {BigInt(saved) > 0n ? <IconLabel icon="check" label={t('habits.review.well.saved', { amount: money(saved) })} /> : null}
          {streak > 0 ? <IconLabel icon="flame" label={t('habits.streak.days', { count: streak })} /> : null}
          {summary.wentWell.length === 0 && BigInt(saved) <= 0n && streak === 0 ? <ThemedText>{t('habits.review.well.none')}</ThemedText> : null}
          {review.privateMinor !== '0' ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t('habits.review.private', { amount: money(review.privateMinor) })}
            </ThemedText>
          ) : null}
        </Card>
      ) : null}

      {step === 'drifted' ? (
        <Card>
          {summary.drifted.length === 0 ? <ThemedText>{t('habits.review.drifted.none')}</ThemedText> : null}
          {summary.drifted.map((x) => (
            <View key={`${x.kind}-${x.id}`} style={styles.item}>
              <ThemedText>
                {t(x.kind === 'envelope' ? 'habits.review.drifted.over' : 'habits.review.drifted.unplanned', {
                  label: x.label,
                  amount: money(x.amountMinor),
                })}
              </ThemedText>
              {x.kind === 'envelope' && review.adjustable.has(x.id) ? (
                <Button
                  variant="link"
                  label={t('habits.review.drifted.adjust', { label: x.label, month: nextMonth })}
                  onPress={() => review.setStep(index + 1)}
                />
              ) : null}
            </View>
          ))}
          {summary.drifted.some((x) => x.kind === 'unplanned') ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t('habits.review.drifted.unplannedHint')}
            </ThemedText>
          ) : null}
        </Card>
      ) : null}

      {step === 'adjust' ? (
        <>
          <ThemedText themeColor="textSecondary">
            {review.lines.length ? t('habits.review.adjust.hint') : t('habits.review.adjust.none')}
          </ThemedText>
          {lines.map((l) => {
            const base = amountInputText(l.baseMinor, i18n.language);
            const typed = review.draft.amounts[l.seriesId];
            return (
              <Card key={l.seriesId}>
                <AmountField
                  label={l.label}
                  currency={d.currency}
                  value={typed?.text ?? base}
                  onChange={(text, minor) => review.setAmount(l, { text, minor }, base)}
                />
                <View style={styles.row}>
                  <ThemedText style={styles.flex}>{t('habits.review.adjust.only', { month: nextMonth })}</ThemedText>
                  <Switch
                    accessibilityLabel={t('habits.review.adjust.onlyFor', { label: l.label, month: nextMonth })}
                    value={typed?.only ?? false}
                    onValueChange={(only) => review.setAmount(l, { only }, base)}
                    trackColor={{ true: theme.primary, false: theme.track }}
                  />
                </View>
              </Card>
            );
          })}
          {lines.length < review.lines.length ? (
            <Button variant="link" label={t('habits.review.adjust.all')} onPress={() => setShowAll(true)} />
          ) : null}
        </>
      ) : null}

      {step === 'confirm' ? (
        <>
          <Card>
            {review.adjustments.map((a) => (
              <ThemedText key={a.seriesId}>
                {t(a.only ? 'habits.review.confirm.only' : 'habits.review.confirm.from', {
                  label: a.label,
                  before: money(a.fromMinor),
                  after: money(a.totalMinor),
                  month: nextMonth,
                })}
              </ThemedText>
            ))}
            {review.adjustments.length > 0 && review.createsNext ? (
              <ThemedText>{t('habits.review.confirm.creates', { month: nextMonth })}</ThemedText>
            ) : null}
            <ThemedText>{t('habits.review.confirm.closes', { month: thisMonth })}</ThemedText>
            {habits?.preferences.badges ? <IconLabel icon="trophy" label={t('habits.review.confirm.badge')} /> : null}
          </Card>
          {!online ? (
            <ThemedText type="small">{t('habits.review.confirm.offline')}</ThemedText>
          ) : review.pending ? (
            <ThemedText type="small">{t('habits.review.confirm.pending')}</ThemedText>
          ) : null}
          {review.changed ? (
            <Card>
              <ThemedText accessibilityLiveRegion="polite">{t('habits.review.confirm.changed')}</ThemedText>
              <Button variant="secondary" label={t('habits.review.confirm.restart')} onPress={review.restart} />
            </Card>
          ) : (
            <ErrorBanner message={review.complete.error ? errorMessage(t, review.complete.error) : null} />
          )}
          <Button
            label={t('habits.review.confirm.action')}
            disabled={!online || review.pending || review.invalid || review.changed}
            loading={review.complete.isPending}
            onPress={() => review.complete.mutate(review.adjustments)}
          />
        </>
      ) : (
        <Button label={t('habits.review.next')} disabled={step === 'adjust' && review.invalid} onPress={() => review.setStep(index + 1)} />
      )}
      {index > 0 ? (
        <Button
          variant="link"
          label={t('habits.review.previous')}
          disabled={review.complete.isPending}
          onPress={() => review.setStep(index - 1)}
        />
      ) : null}
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <FormScreen>
      <Stack.Screen options={{ title: t('habits.review.title') }} />
      {children}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: Spacing.one },
  item: { gap: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: MinTouchTarget },
  flex: { flex: 1 },
  done: { alignItems: 'center', gap: Spacing.three },
  center: { textAlign: 'center' },
});
