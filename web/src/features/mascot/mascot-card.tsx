import type { Celebration, Dashboard, MonthDetail } from '@two-cents/shared/contracts';
import { fluffLevel, mascotMood, worstOverrun } from '@two-cents/shared/domain';
import { type PointerEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { Button, ButtonLink } from '@/components/form';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { useHabits } from '@/features/habits/use-habits';
import { monthTitle } from '@/features/planning/month-label';
import { recordChange } from '@/features/tracking/mutations';
import { cn } from '@/lib/cn';

import { Dog } from './dog';
import { useCelebration } from './use-celebration';
import { useDogName } from './use-mascot';

const DOG = 120;
/** How far a finger or the mouse slides over the coat before it counts as a stroke of the brush. */
const STROKE = 60;
const NONE: readonly Celebration[] = [];

/**
 * The household's Samoyed (spec 006 US3): how the month feels, in one pose and one sentence. `d` is
 * the current month, or null without a plan.
 */
export function MascotCard({ budgetId, d, month, canWrite }: { budgetId: string; d: Dashboard | null; month: MonthDetail | undefined; canWrite: boolean }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { data } = useHabits(budgetId);
  const view = data?.preferences.mascot ? data : null;
  const name = useDogName(view?.mascot.name);
  const { current: celebrations, end } = useCelebration(budgetId, view?.celebrations ?? NONE);
  const [brushed, setBrushed] = useState(0);
  const pressed = useRef<{ x: number; y: number } | null>(null);
  const stroked = useRef(false);
  if (!view) return null;

  const checkedIn = view.streak.checkedInToday;
  const brush = () => {
    setBrushed((n) => n + 1);
    // FR-022: only a day without any check-in is confirmed; it is queued offline like a transaction.
    if (!checkedIn) void recordChange('nothingSpent', { budgetId, day: view.today });
  };
  const released = (e: PointerEvent) => {
    const from = pressed.current;
    pressed.current = null;
    if (!from || !canWrite) return;
    const dx = Math.abs(e.clientX - from.x);
    stroked.current = dx >= STROKE && dx > Math.abs(e.clientY - from.y) * 1.5;
    if (stroked.current) brush();
  };

  const planned = d?.planInvite === null ? d : null;
  // Until the plan is loaded, whether a line is private is unknown: it then counts as private.
  const open = new Set(month?.lines.filter((l) => !l.isPrivate).map((l) => l.id));
  const hidden = new Set(planned?.envelopes.map((e) => e.lineId).filter((id) => !open.has(id)));
  const over = planned ? worstOverrun(planned.envelopes, hidden) : null;
  const mood = mascotMood({
    today: view.today,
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

  const root = `/budgets/${budgetId}`;
  const overLabel = planned?.envelopes.find((e) => e.lineId === over)?.label;
  const action: { label: string; to?: string } | null =
    mood === 'zoomies'
      ? { label: t('mascot.celebration.close') }
      : mood === 'asleep' && canWrite
        ? { label: t('mascot.wake', { name }), to: `${root}?add=1` }
        : mood === 'puppy_eyes' && planned
          ? { label: t('mascot.look', { label: overLabel }), to: `${root}/months/${planned.monthStart}/envelope/${over}` }
          : null;
  const tap = () => {
    if (stroked.current) stroked.current = false;
    else if (action?.to) void navigate(action.to);
    else if (action) end();
  };
  return (
    <Card>
      <div className="flex items-center gap-4">
        {/* The same actions are written out beside it, so keyboards and screen readers skip the picture. */}
        <div
          aria-hidden
          data-testid="mascot-tap"
          className={cn('touch-pan-y', action && 'cursor-pointer')}
          onPointerDown={(e) => (pressed.current = { x: e.clientX, y: e.clientY })}
          onPointerUp={released}
          onPointerCancel={() => (pressed.current = null)}
          onClick={tap}>
          <Dog mood={mood} fluff={fluffLevel(view.streak.current)} collar={view.mascot.collar} size={DOG} play={brushed} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-start">
          <div role="status" className="flex flex-col">
            <Text type="smallBold">{t(`mascot.mood.${mood}`, { name })}</Text>
            {celebrations.map((c) => (
              <Text key={c.key} type="small">
                {celebrationText(c)}
              </Text>
            ))}
            {brushed > 0 && mood !== 'zoomies' ? (
              <Text type="small" color="muted">
                {t('mascot.brushed')}
              </Text>
            ) : null}
          </div>
          {action?.to ? (
            <ButtonLink variant="link" label={action.label} to={action.to} className="-ml-4 text-left text-sm/5" />
          ) : action ? (
            <Button variant="link" label={action.label} onClick={end} className="-ml-4 text-left text-sm/5" />
          ) : null}
        </div>
      </div>
      {canWrite ? <Button variant={checkedIn ? 'link' : 'secondary'} label={t(checkedIn ? 'mascot.brush' : 'mascot.brushNothing', { name })} onClick={brush} /> : null}
      {canWrite && view.mascot.name === null ? <ButtonLink variant="link" label={t('mascot.giveName')} to={`${root}/mascot`} /> : null}
    </Card>
  );
}
