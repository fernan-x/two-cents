import type { GoalView } from '@two-cents/shared/contracts';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/text';
import { formatMinor } from '@/features/budgets/format';
import { PanelLink } from '@/features/dashboard/panel';
import { formatPermille } from '@/features/tracking/tracking-cards';
import { cn } from '@/lib/cn';

import { goalMonth } from './target-month';

const JAR = 'M14 16 Q6 20 6 30 V66 Q6 76 16 76 H48 Q58 76 58 66 V30 Q58 20 50 16 Z';
const TOP = 16;
const BOTTOM = 76;

/** A jar filled to `permille`. Decorative: the figures are always written beside it. */
export function Jar({ permille }: { permille: number }) {
  const clip = useId();
  const height = ((BOTTOM - TOP) * Math.min(permille, 1000)) / 1000;
  return (
    <svg aria-hidden width={56} height={70} viewBox="0 0 64 80" className="shrink-0">
      <clipPath id={clip}>
        <path d={JAR} />
      </clipPath>
      <path d={JAR} className="fill-track" />
      <rect data-testid="jar-fill" x={0} y={BOTTOM - height} width={64} height={height} clipPath={`url(#${clip})`} className={permille >= 1000 ? 'fill-success' : 'fill-primary-light'} />
      <path d={JAR} fill="none" strokeWidth={2.5} className="stroke-text-secondary" />
      <rect x={12} y={6} width={40} height={9} rx={3} className="fill-text-secondary" />
    </svg>
  );
}

/** One goal: its jar and the household's total, never anyone's part (spec 006 FR-001). */
export function GoalRow({ goal, currency, to }: { goal: GoalView; currency: string; to?: string }) {
  const { t, i18n } = useTranslation();
  const money = (minor: string) => formatMinor(minor, currency, i18n.language);
  const className = 'flex items-center gap-4';
  const content = (
    <>
      <Jar permille={goal.permille} />
      <span className="flex min-w-0 flex-1 flex-col">
        <Text type="smallBold" className="break-words">
          {goal.name}
        </Text>
        <Text type="small">{t('goals.savedOf', { saved: money(goal.savedMinor), target: money(goal.targetMinor) })}</Text>
        {goal.targetDate ? (
          <Text type="small" color="muted">
            {t('goals.by', { month: goalMonth(goal.targetDate, i18n.language) })}
          </Text>
        ) : null}
      </span>
      <Text type="smallBold">{formatPermille(goal.permille, i18n.language)}</Text>
    </>
  );
  return to ? (
    <PanelLink to={to} className={cn(className, '-m-2 rounded-md p-2 hover:bg-background-selected')}>
      {content}
    </PanelLink>
  ) : (
    <div className={className}>{content}</div>
  );
}
