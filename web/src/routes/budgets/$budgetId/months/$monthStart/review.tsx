import { addDays } from '@two-cents/shared/domain';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { Card, IconBubble, IconLabel } from '@/components/ui';
import { SwitchRow } from '@/components/ui/switch';
import { formatMinor } from '@/features/budgets/format';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { useHabits } from '@/features/habits/use-habits';
import { REVIEW_STEPS, useReview } from '@/features/habits/use-review';
import { AmountField, amountInputText } from '@/features/planning/amount-field';
import { monthTitle } from '@/features/planning/month-label';
import { useIsOnline } from '@/features/planning/online';

/**
 * The monthly review (spec 006 US2): what went well, what moved, next month's amounts, then one
 * confirmation. Nothing changes before it, and it is made to be read by both people on one screen.
 */
export default function ReviewPage() {
  const { budgetId, monthStart } = useParams() as { budgetId: string; monthStart: string };
  const budget = useBudget(budgetId).data;
  const canClose = useCan(budgetId, 'months.close');
  if (!budget) return <Loading />;
  if (!canClose) return <Navigate to={`/budgets/${budgetId}/months/${monthStart}`} replace />;
  return <Review key={monthStart} budgetId={budgetId} monthStart={monthStart} />;
}

function Review({ budgetId, monthStart }: { budgetId: string; monthStart: string }) {
  const { t, i18n } = useTranslation();
  const online = useIsOnline();
  const review = useReview(budgetId, monthStart);
  const habits = useHabits(budgetId).data;
  const [showAll, setShowAll] = useState(false);
  const { d, summary } = review;
  const home = `/budgets/${budgetId}`;

  // Each step starts at its title, for eyes and for screen readers.
  const heading = useRef<HTMLHeadingElement>(null);
  const place = review.complete.isSuccess ? 'done' : review.draft.step;
  const shown = useRef(place);
  useEffect(() => {
    if (shown.current === place) return;
    shown.current = place;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo?.(0, 0);
  }, [place]);

  const page = (children: ReactNode) => (
    <FormScreen title={t('habits.review.title')} back={home}>
      {children}
    </FormScreen>
  );
  if (!d || !summary || !review.ready)
    return page(
      review.error ? (
        <>
          <ErrorBanner message={errorMessage(t, review.error)} />
          <Button label={t('common.retry')} onClick={() => void review.refetch()} />
        </>
      ) : (
        <Loading />
      ),
    );

  const money = (minor: string) => formatMinor(minor, d.currency, i18n.language);
  const thisMonth = monthTitle({ start: d.monthStart, end: d.monthEnd }, i18n.language);
  const nextMonth = monthTitle({ start: review.nextStart!, end: addDays(review.nextStart!, 27) }, i18n.language);
  const titled = (text: string, className?: string) => (
    <Text as="h2" type="section" className={className} {...{ ref: heading, tabIndex: -1 }}>
      {text}
    </Text>
  );

  if (review.complete.isSuccess)
    return page(
      <>
        <Card className="items-center text-center">
          <IconBubble icon="trophy" tone="success" size={64} />
          {titled(t('habits.review.done.title'), 'outline-none')}
          <Text>{t('habits.review.done.body', { month: thisMonth })}</Text>
        </Card>
        <ButtonLink label={t('habits.review.done.action')} to={home} />
      </>,
    );
  // Closed meanwhile, in this browser or elsewhere.
  if (d.status !== 'active') return page(<Text>{d.status === 'closed' ? t('habits.review.done.body', { month: thisMonth }) : t('habits.review.unavailable')}</Text>);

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
  return page(
    <>
      <div className="flex flex-col gap-1">
        <Text type="small" color="muted">
          {t('habits.review.step', { step: index + 1, total: REVIEW_STEPS.length })}
        </Text>
        {titled(title, 'outline-none')}
      </div>

      {step === 'well' ? (
        <Card>
          {summary.wentWell.map((e) => (
            <IconLabel key={e.lineId} icon="check" label={e.leftMinor === '0' ? t('habits.review.well.exact', { label: e.label }) : t('habits.review.well.left', { label: e.label, amount: money(e.leftMinor) })} />
          ))}
          {BigInt(saved) > 0n ? <IconLabel icon="check" label={t('habits.review.well.saved', { amount: money(saved) })} /> : null}
          {streak > 0 ? <IconLabel icon="flame" label={t('habits.streak.days', { count: streak })} /> : null}
          {summary.wentWell.length === 0 && BigInt(saved) <= 0n && streak === 0 ? <Text>{t('habits.review.well.none')}</Text> : null}
          {review.privateMinor !== '0' ? (
            <Text type="small" color="muted">
              {t('habits.review.private', { amount: money(review.privateMinor) })}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {step === 'drifted' ? (
        <Card>
          {summary.drifted.length === 0 ? <Text>{t('habits.review.drifted.none')}</Text> : null}
          {summary.drifted.map((x) => (
            <div key={`${x.kind}-${x.id}`} className="flex flex-col items-start gap-1">
              <Text>{t(x.kind === 'envelope' ? 'habits.review.drifted.over' : 'habits.review.drifted.unplanned', { label: x.label, amount: money(x.amountMinor) })}</Text>
              {x.kind === 'envelope' && review.adjustable.has(x.id) ? (
                <Button variant="link" className="-ml-4 text-left" label={t('habits.review.drifted.adjust', { label: x.label, month: nextMonth })} onClick={() => review.setStep(index + 1)} />
              ) : null}
            </div>
          ))}
          {summary.drifted.some((x) => x.kind === 'unplanned') ? (
            <Text type="small" color="muted">
              {t('habits.review.drifted.unplannedHint')}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {step === 'adjust' ? (
        <>
          <Text color="muted">{review.lines.length ? t('habits.review.adjust.hint') : t('habits.review.adjust.none')}</Text>
          {lines.map((l) => {
            const base = amountInputText(l.baseMinor, i18n.language);
            const typed = review.draft.amounts[l.seriesId];
            return (
              <Card key={l.seriesId} role="group" aria-label={l.label}>
                <AmountField label={l.label} currency={d.currency} value={typed?.text ?? base} onChange={(text, minor) => review.setAmount(l, { text, minor }, base)} />
                <SwitchRow label={t('habits.review.adjust.only', { month: nextMonth })} checked={typed?.only ?? false} onChange={(only) => review.setAmount(l, { only }, base)} />
              </Card>
            );
          })}
          {lines.length < review.lines.length ? <Button variant="link" label={t('habits.review.adjust.all')} onClick={() => setShowAll(true)} /> : null}
        </>
      ) : null}

      {step === 'confirm' ? (
        <>
          <Card>
            {review.adjustments.map((a) => (
              <Text key={a.seriesId}>{t(a.only ? 'habits.review.confirm.only' : 'habits.review.confirm.from', { label: a.label, before: money(a.fromMinor), after: money(a.totalMinor), month: nextMonth })}</Text>
            ))}
            {review.adjustments.length > 0 && review.createsNext ? <Text>{t('habits.review.confirm.creates', { month: nextMonth })}</Text> : null}
            <Text>{t('habits.review.confirm.closes', { month: thisMonth })}</Text>
            {habits?.preferences.badges ? <IconLabel icon="trophy" label={t('habits.review.confirm.badge')} /> : null}
          </Card>
          <div role="status" className="flex flex-col gap-3 empty:hidden">
            {!online ? <Text type="small">{t('habits.review.confirm.offline')}</Text> : review.pending ? <Text type="small">{t('habits.review.confirm.pending')}</Text> : null}
            {review.changed ? (
              <Card>
                <Text>{t('habits.review.confirm.changed')}</Text>
                <Button variant="secondary" label={t('habits.review.confirm.restart')} onClick={review.restart} />
              </Card>
            ) : null}
          </div>
          <ErrorBanner message={review.complete.error && !review.changed ? errorMessage(t, review.complete.error) : null} />
          <Button label={t('habits.review.confirm.action')} disabled={!online || review.pending || review.invalid || review.changed} loading={review.complete.isPending} onClick={() => review.complete.mutate(review.adjustments)} />
        </>
      ) : (
        <Button label={t('habits.review.next')} disabled={step === 'adjust' && review.invalid} onClick={() => review.setStep(index + 1)} />
      )}
      {index > 0 ? <Button variant="link" label={t('habits.review.previous')} disabled={review.complete.isPending} onClick={() => review.setStep(index - 1)} /> : null}
    </>,
  );
}
