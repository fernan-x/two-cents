import { forSharing } from '@two-cents/shared/domain';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { View } from 'react-native';

import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { useNames } from '@/features/dashboard/context';
import { dashboardInput } from '@/features/dashboard/local-dashboard';
import { type ShareFormat, shareSummary, SharingUnavailable } from '@/features/dashboard/share-files';
import { SummaryCard } from '@/features/dashboard/summary-card';
import { useDashboard } from '@/features/dashboard/use-dashboard';
import { monthTitle } from '@/features/planning/month-label';

/** US8: preview the month's summary, then share it. Nothing leaves the device before a tap (FR-027). */
export default function ShareScreen() {
  const { t, i18n } = useTranslation();
  const { budgetId, month: monthStart } = useLocalSearchParams<{ budgetId: string; month: string }>();
  const { data, month, rows, today } = useDashboard(budgetId, monthStart);
  const { nameOf } = useNames(budgetId, month);
  const card = useRef<ComponentRef<typeof View>>(null);
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [busy, setBusy] = useState<ShareFormat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = data?.state === 'ready' ? data : null;
  const summary = useMemo(() => (ready && month ? forSharing(dashboardInput(month, rows, ready, today)) : null), [ready, month, rows, today]);

  if (!ready || !summary)
    return (
      <FormScreen>
        <ThemedText themeColor="textSecondary">{t('dashboard.breakdown.unavailable')}</ThemedText>
      </FormScreen>
    );

  const period = { start: ready.monthStart, end: ready.monthEnd };
  const share = async (format: ShareFormat) => {
    setBusy(format);
    setError(null);
    try {
      await shareSummary(card, format, { title: monthTitle(period, i18n.language), size });
      void Haptics.selectionAsync();
    } catch (e) {
      setError(t(e instanceof SharingUnavailable ? 'dashboard.share.unavailable' : 'dashboard.share.failed'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <FormScreen>
      <Stack.Screen options={{ title: t('dashboard.share.title') }} />
      <ThemedText type="small" themeColor="textSecondary">
        {t('dashboard.share.intro')}
      </ThemedText>
      <SummaryCard
        ref={card}
        summary={summary}
        period={period}
        status={ready.status}
        today={today}
        currency={ready.currency}
        nameOf={nameOf}
        onSize={setSize}
      />
      <ErrorBanner message={error} />
      <Button label={t('dashboard.share.image')} loading={busy === 'image'} disabled={busy !== null} onPress={() => void share('image')} />
      <Button variant="secondary" label={t('dashboard.share.pdf')} loading={busy === 'pdf'} disabled={busy !== null} onPress={() => void share('pdf')} />
    </FormScreen>
  );
}
