import { useTranslation } from 'react-i18next';

import { Button } from '@/components/form';
import { Text } from '@/components/text';
import { Card, IconBubble, IconLabel } from '@/components/ui';
import { formatDay } from '@/features/budgets/format';
import { recordChange } from '@/features/tracking/mutations';

import { useHabits } from './use-habits';

/** The household's shared streak (spec 006 FR-008 to FR-011). It never says who recorded what (FR-001). */
export function StreakCard({ budgetId, canWrite }: { budgetId: string; canWrite: boolean }) {
  const { t, i18n } = useTranslation();
  const { data } = useHabits(budgetId);
  if (!data?.preferences.streak) return null;
  const { streak, correctableDay, today } = data;
  // Queued like a transaction: works offline, and a refusal waits in "To resolve".
  const confirm = (day: string) => void recordChange('nothingSpent', { budgetId, day });
  return (
    <Card>
      <div className="flex items-center gap-3">
        <IconBubble icon="flame" tone={streak.current > 0 ? 'warning' : 'primary'} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Text type="smallBold">{streak.current > 0 ? t('habits.streak.days', { count: streak.current }) : t('habits.streak.start')}</Text>
          {streak.best > 0 ? (
            <Text type="small" color="muted">
              {t('habits.streak.best', { count: streak.best })}
            </Text>
          ) : null}
          <Text type="small" color="muted">
            {streak.passUsedOn ? t('habits.streak.passUsed', { date: formatDay(streak.passUsedOn, i18n.language) }) : t('habits.streak.passFree')}
          </Text>
        </div>
      </div>
      <div role="status" className="empty:hidden">
        {streak.checkedInToday ? <IconLabel icon="check" label={t('habits.streak.today')} /> : null}
      </div>
      {/* With the dog on, brushing it is this button (FR-022). */}
      {!streak.checkedInToday && canWrite && !data.preferences.mascot ? <Button variant="secondary" label={t('habits.streak.nothing')} onClick={() => confirm(today)} /> : null}
      {correctableDay && canWrite ? (
        <>
          <Text type="small">{t('habits.streak.correct')}</Text>
          <Button variant="link" label={t('habits.streak.nothingOn', { date: formatDay(correctableDay, i18n.language) })} onClick={() => confirm(correctableDay)} />
        </>
      ) : null}
    </Card>
  );
}
